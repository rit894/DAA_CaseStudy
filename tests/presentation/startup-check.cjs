const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const {chromium}=require('playwright-core')
const base='http://127.0.0.1:8094/'

async function run(){
 const browser=await chromium.launch({executablePath:chromium.executablePath(),args:['--enable-unsafe-swiftshader']})
 try{
   const errors=[]
   async function load(url,failures=0){
     const page=await browser.newPage({viewport:{width:960,height:620}})
     page.on('pageerror',error=>errors.push(String(error)))
     page.on('requestfailed',r=>{
       if(!failures)errors.push(r.url()+' '+r.failure().errorText)
     })
     let attempts=0
     if(failures)await page.route('**/board.js',route=>++attempts<=failures?route.abort('connectionrefused'):route.continue())
     await page.goto(url,{waitUntil:'commit'})
     await page.waitForSelector('#still[hidden]',{state:'attached'})
     if(failures)assert.equal(attempts,2)
     return page
   }
   const [home,team]=await Promise.all([load(base),load(base+'experience/#team')])
   await team.waitForSelector('#openCard')
   assert.equal(await team.textContent('#heading'),'Group 10')
   await home.click('#skip')
   await home.waitForSelector('#openCard')
   await home.keyboard.press('ArrowRight')
   await home.waitForFunction(()=>document.querySelector('#heading').textContent==='Group 10')
   await home.close()
   await team.close()
   const file=await load(pathToFileURL(path.resolve(__dirname,'../../index.html')).href+'#team')
   await file.waitForSelector('#openCard')
   assert.equal(await file.textContent('#heading'),'Group 10')
   await file.close()
   const retry=await load(base+'experience/#team',1)
   await retry.waitForSelector('#openCard')
   assert.equal(await retry.textContent('#heading'),'Group 10')
   await retry.close()
   const fallback=await load(base+'experience/#team',2)
   assert.equal(await fallback.textContent('#recovery h2'),'Group 10')
   await fallback.click('#view')
   await fallback.waitForFunction(()=>document.querySelector('#recovery h2').textContent==='The board')
   await fallback.click('#recovery button')
   await fallback.waitForSelector('#openCard')
   await fallback.close()
   assert.deepEqual(errors,[])
   console.log('Concurrent previews, direct file, card shortcut, retry and recovery passed')
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
