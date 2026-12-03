import {test,expect} from '@playwright/test'

test('protected pages require sign-in',async({page})=>{
  await page.goto('/dashboard/upload')
  await expect(page.getByRole('heading',{name:'Welcome back'})).toBeVisible()
})

test('authenticated fixture: upload -> library -> transcript -> notes and failed-read recovery',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  // Exercise the real Firebase client login UI with intercepted test-only provider
  // responses. No production credentials, auth bypass, uploads or AI charges.
  const uid='browser-test-user'
  const token = [
    Buffer.from(JSON.stringify({alg:'none',typ:'JWT'})).toString('base64url'),
    Buffer.from(JSON.stringify({sub:uid,user_id:uid,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,firebase:{sign_in_provider:'password'}})).toString('base64url'),
    'fixture',
  ].join('.')
  await page.route('https://identitytoolkit.googleapis.com/**',async route=>{
    const lookup=route.request().url().includes('accounts:lookup')
    await route.fulfill({json:lookup?{users:[{localId:uid,email:'fixture@example.test',emailVerified:true}]}:
      {localId:uid,email:'fixture@example.test',idToken:token,refreshToken:'fixture-refresh',expiresIn:'3600'}})
  })
  const lecture={id:'fixture-lecture',userId:uid,title:'Transactions — ACID',fileType:'audio',fileUrl:'',status:'completed',source:'upload',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}
  const notes={id:'fixture-notes',lectureId:lecture.id,userId:uid,status:'completed',summary:'### Summary\nTransactions preserve data integrity.\n\n### Key Topics\nAtomicity\n\n### Key Takeaways\nAll or nothing.',keyConcepts:[],importantPoints:[],definitions:[],examples:[],questions:[],mindMap:{root:{id:'root',label:'Transactions'},nodes:[]},examTips:{mostImportant:[],commonMistakes:[],topicsToRevise:[]},createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}
  let failNotes=false
  await page.route('http://127.0.0.1:5000/api/**',async route=>{
    const path=new URL(route.request().url()).pathname
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}})
    let data:unknown=[]
    if(path==='/api/uploads')data={success:true}
    else if(path==='/api/uploads/url')data={fileUrl:'http://127.0.0.1:5000/uploads/lectures/fixture.wav'}
    else if(path==='/api/lectures' && route.request().method()==='POST')data=lecture
    else if(path==='/api/lectures')data=[lecture]
    else if(path===`/api/lectures/${lecture.id}`)data=lecture
    else if(path.endsWith('/processing-status'))data={lectureStatus:'completed',transcriptStatus:'completed',notesStatus:'completed',isProcessing:false,stage:'ready'}
    else if(path==='/api/notes'){
      if(failNotes)return route.fulfill({status:503,json:{error:'Fixture temporary outage'},headers:{'access-control-allow-origin':'*'}})
      data=[notes]
    }
    else if(path===`/api/notes/lecture/${lecture.id}`)data=notes
    else if(path==='/api/transcripts')data=[{lectureId:lecture.id,fullText:'Transactions preserve data integrity.'}]
    else if(path===`/api/transcripts/lecture/${lecture.id}`)data={id:'fixture-transcript',lectureId:lecture.id,userId:uid,fullText:'Transactions preserve data integrity.',status:'completed',segments:[]}
    else if(path.includes('/profiles'))data={userId:uid,displayName:'Fixture Student'}
    else if(path.includes('/user-sync'))return route.fulfill({status:404,json:{error:'Not found'},headers:{'access-control-allow-origin':'*'}})
    await route.fulfill({json:data,headers:{'access-control-allow-origin':'*'}})
  })
  await page.goto('/login')
  await page.getByLabel('Email',{exact:true}).fill('fixture@example.test')
  await page.getByLabel('Password',{exact:true}).fill('fixture-password-not-real')
  await page.getByRole('button',{name:'Log In',exact:true}).click()
  await expect(page).toHaveURL(/\/dashboard/)
  await page.goto('/dashboard/upload')
  const wav=Buffer.alloc(44+16000*2)
  wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8)
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22)
  wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34)
  wav.write('data',36);wav.writeUInt32LE(32000,40)
  await page.locator('input[type=file]').setInputFiles({name:'fixture.wav',mimeType:'audio/wav',buffer:wav})
  await page.getByRole('button',{name:'Upload Lecture',exact:true}).click()
  await expect(page.getByText('Upload complete.',{exact:true})).toBeVisible()
  await page.goto('/dashboard/lectures')
  await expect(page.getByText('Transactions — ACID',{exact:true})).toBeVisible()
  await page.goto(`/transcript/${lecture.id}`)
  await expect(page.getByText('Transactions preserve data integrity.',{exact:true})).toBeVisible()
  await page.goto(`/notes/${lecture.id}`)
  await expect(page.getByText('Transactions preserve data integrity.',{exact:false}).first()).toBeVisible()
  failNotes=true
  await page.goto('/dashboard/notes')
  await expect(page.getByText("Couldn't load smart notes",{exact:true})).toBeVisible()
  failNotes=false
  await page.getByRole('button',{name:/retry|try again/i}).click()
  await expect(page.getByRole('link',{name:'Open Notes',exact:true})).toBeVisible()
  expect(errors).toEqual([])
})
