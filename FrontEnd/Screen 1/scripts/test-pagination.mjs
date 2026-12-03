import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import vm from 'node:vm'
import ts from 'typescript'

async function loader(fetch) {
  const source=await readFile(new URL('../src/lib/paginatedCollection.ts',import.meta.url),'utf8')
  const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const exports={}
  vm.runInNewContext(compiled,{exports,Error,Set,encodeURIComponent,require:()=>({apiFetch:fetch})})
  return exports.fetchCollection
}
test('collections fetch every bounded page without dropping old lectures',async()=>{
  const calls=[]
  const first=Array.from({length:100},(_,id)=>({id:String(id)}))
  const fetch=await loader(async url=>{calls.push(url);return calls.length===1?first:[{id:'last'}]})
  assert.equal((await fetch('/lectures')).length,101)
  assert.equal(calls[1],'/lectures?limit=100&cursor=99')
})
test('page errors and repeated cursors fail visibly instead of returning a partial library',async()=>{
  const failing=await loader(async()=>{throw Error('Unavailable')})
  await assert.rejects(failing('/notes'),/Unavailable/)
  const repeated=await loader(async()=>Array.from({length:100},(_,id)=>({id:String(id)})))
  await assert.rejects(repeated('/notes'),/Collection changed/)
})
