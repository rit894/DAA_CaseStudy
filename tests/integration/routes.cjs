const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const base=process.argv[2]
assert(base?.endsWith('/'),'Pass the combined site URL with its trailing slash')
const errors=[]
async function run(){
 const browser=await chromium.launch({executablePath:chromium.executablePath(),args:['--enable-unsafe-swiftshader']})
 try{
  for(const [width,height] of [[1920,1080],[1366,768],[1280,720],[390,844]]){
   const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'})
   context.on('page',page=>{
     page.on('pageerror',e=>errors.push(String(e)))
     page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
   })
   context.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
   context.on('requestfailed',r=>errors.push(r.url()+' '+r.failure().errorText))
   const page=await context.newPage()
   await page.goto(base+'?preview=combined#ending')
   await page.waitForSelector('#console:not([inert]) a')
   assert.equal(page.url(),base+'experience/?preview=combined#ending')
   await page.click('#console a')
   await page.waitForSelector('#setup[open]')
   assert.equal(page.url(),base+'beam-duel/')
   await page.click('#setup button[value="start"]')
   await page.waitForSelector('canvas')
   await page.screenshot({path:'.verification/routes/'+width+'-game.png'})
   const [lab]=await Promise.all([page.waitForEvent('popup'),page.click('#labLink')])
   await lab.waitForSelector('#pseudocode li')
   assert.equal(new URL(lab.url()).pathname,new URL('beam-duel/lab/',base).pathname)
   await lab.selectOption('#scenario','demo')
   await lab.click('#run')
   await lab.waitForFunction(()=>document.querySelector('#result').textContent.includes('45 candidate arrangements'))
   await lab.screenshot({path:'.verification/routes/'+width+'-lab.png'})
   assert.deepEqual(errors,[])
   console.log(width,'presentation → game → Lab → 45 candidates')
   await context.close()
  }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e,errors);process.exitCode=1})
