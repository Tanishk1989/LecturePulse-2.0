import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {fencedProcessingClient}=require('../dist/services/processingFence.js')
const {runProcessingStage}=require('../dist/services/processingStages.js')
const {pagination}=require('../dist/utils/pagination.js')
const {createDependencyProbe}=require('../dist/services/dependencyProbe.js')
const lease={lectureId:'lecture',userId:'owner',token:'current-worker'}

test('readiness detects runtime outages, recovers and bounds/coalesces hanging probes',async()=>{
  let unavailable=false,calls=0
  const probe=createDependencyProbe(async()=>{calls++;if(unavailable)throw Error('private connection data')},0)
  assert.equal(await probe(),true)
  unavailable=true;assert.equal(await probe(),false)
  unavailable=false;assert.equal(await probe(),true)
  assert.equal(calls,3)
  let checks=0
  const stuck=createDependencyProbe(()=>{checks++;return new Promise(()=>{})},2000,10)
  assert.deepEqual(await Promise.all([stuck(),stuck(),stuck()]),[false,false,false])
  assert.equal(await stuck(),false)
  assert.equal(checks,1)
})

test('fenced writes lock the lease inside the write transaction and reject stale workers',async()=>{
  const events=[]
  let active=true
  const tx={
    $queryRaw:async(strings,...values)=>{events.push('lock');assert.match(strings.join('?'),/FOR UPDATE/);assert.deepEqual(values,['lecture','owner','current-worker']);return active?[{lecture_id:'lecture'}]:[]},
    lecture:{update:async()=>{events.push('write');return {id:'lecture'}}},
  }
  const db={$transaction:async fn=>{events.push('begin');const result=await fn(tx);events.push('commit');return result},lecture:{update:()=>{throw Error('Unfenced write')}}}
  const fenced=fencedProcessingClient(db,lease)
  await fenced.lecture.update({where:{id:'lecture'},data:{status:'completed'}})
  assert.deepEqual(events,['begin','lock','write','commit'])
  active=false;events.length=0
  await assert.rejects(fenced.lecture.update({}),/lease expired/)
  assert.deepEqual(events,['begin','lock'])
  await assert.rejects(fenced.$transaction(tx=>tx.lecture.update({})),/lease expired/)
})

test('durable stages resume after failure and skip only a completed matching source revision',async()=>{
  let saved, calls=0, fail=true
  const tx={$executeRaw:async(strings,...values)=>{
    const sql=strings.join('?')
    if(sql.includes('INSERT')) saved={state:'running',revision:values[3]}
    else saved.state=sql.includes("state='failed'")?'failed':'completed'
    return 1
  }}
  const db={$queryRaw:async()=>saved?[saved]:[],$transaction:async fn=>fn(tx)}
  const work=async()=>{calls++;if(fail)throw Error('temporary failure')}
  await assert.rejects(runProcessingStage(db,'lecture','owner','rag','source',work))
  assert.equal(saved.state,'failed')
  fail=false
  await runProcessingStage(db,'lecture','owner','rag','source',work)
  await runProcessingStage(db,'lecture','owner','rag','source',work)
  assert.equal(calls,2)
  await runProcessingStage(db,'lecture','owner','rag','changed source',work)
  assert.equal(calls,3)
})

test('pagination bounds response sizes and accepts only safe cursors',()=>{
  assert.equal(pagination({limit:'100000'}).take,100)
  assert.equal(pagination({limit:'-1'}).take,100)
  assert.equal(pagination({limit:'3'}).take,3)
  assert.deepEqual(pagination({cursor:'row-2'}).cursor,{id:'row-2'})
  assert.equal(pagination({cursor:'../secret'}).cursor,undefined)
})

test('chunk progress is owner-scoped and a rejected fenced write stops provider calls',async()=>{
  const storage=require('../dist/config/storage.js')
  const groq=require('../dist/services/groq.js')
  const {transcribeFromUrl}=require('../dist/services/transcribeService.js')
  const originalRead=storage.readFileBufferFromUrl, originalTranscribe=groq.groqTranscribeBuffer
  let providerCalls=0
  const bytes=610*16000*2, wav=Buffer.alloc(44+bytes)
  wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8)
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22)
  wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34)
  wav.write('data',36);wav.writeUInt32LE(bytes,40)
  try {
    storage.readFileBufferFromUrl=async()=>wav
    groq.groqTranscribeBuffer=async()=>{providerCalls++;return {text:'Not called'}}
    const db={transcript:{findFirst:async query=>{assert.deepEqual(query.where,{lectureId:'lecture',userId:'owner'});return {id:'transcript'}},update:async()=>{throw Error('Processing lease expired.')}}}
    await assert.rejects(transcribeFromUrl('https://fixture.invalid/audio.wav',undefined,'lecture',undefined,{db,userId:'owner'}),/lease expired/)
    assert.equal(providerCalls,0)
  } finally {storage.readFileBufferFromUrl=originalRead;groq.groqTranscribeBuffer=originalTranscribe}
})

test('PostgreSQL: replaced/expired owners cannot mutate data through a fenced client',
  {skip:process.env.RUN_PERSISTENCE_DB_TEST!=='true'},async()=>{
  const {prisma}=require('../dist/config/db.js')
  const rollback=new Error('rollback isolated temporary fixture')
  try {
    await assert.rejects(prisma.$transaction(async tx=>{
      await tx.$executeRawUnsafe('SET LOCAL search_path TO pg_temp,public')
      await tx.$executeRawUnsafe('CREATE TEMP TABLE processing_jobs(lecture_id TEXT PRIMARY KEY,user_id TEXT,lease_token TEXT,state TEXT,lease_until TIMESTAMPTZ) ON COMMIT DROP')
      await tx.$executeRawUnsafe('CREATE TEMP TABLE lectures(id TEXT PRIMARY KEY,status TEXT) ON COMMIT DROP')
      await tx.$executeRaw`INSERT INTO processing_jobs VALUES ('lecture','owner','current-worker','running',clock_timestamp()+INTERVAL '30 seconds')`
      await tx.$executeRaw`INSERT INTO lectures VALUES ('lecture','processing')`
      const facade={
        $transaction:fn=>fn({$queryRaw:tx.$queryRaw.bind(tx),lecture:{update:({data})=>tx.$executeRaw`UPDATE lectures SET status=${data.status} WHERE id='lecture'`}}),
        lecture:{update:()=>{throw Error('unfenced call')}},
      }
      const client=fencedProcessingClient(facade,lease)
      await client.lecture.update({data:{status:'completed'}})
      await tx.$executeRaw`UPDATE processing_jobs SET lease_token='replacement' WHERE lecture_id='lecture'`
      await assert.rejects(client.lecture.update({data:{status:'corrupted'}}),/lease expired/)
      assert.equal((await tx.$queryRaw`SELECT status FROM lectures WHERE id='lecture'`)[0].status,'completed')
      throw rollback
    },{timeout:30_000}),error=>error===rollback)
  } finally {await prisma.$disconnect()}
})
