const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
async function run(checks){
 const {examples,trace}=await import('./experience/beams.mjs')
 assert.deepEqual(examples.map(e=>trace(e).outcome),['Hit','R2','Reflection','Reflection','B2'])
 assert.deepEqual(trace(examples[1]).path,[[2,-1],[2,0],[2,1],[3,1],[4,1],[5,1]])
 assert.deepEqual(trace(examples[2]).path,[[2,-1],[2,0],[2,1],[2,0],[2,-1]])
 assert.deepEqual(trace(examples[3]).path,[[2,-1],[2,-.5],[2,-1]])
 assert.equal(trace({port:3,balls:[[2,0],[1,0],[3,0]]}).outcome,'Hit')
 assert.equal(trace({port:3,balls:[[3,2],[4,4],[0,4]]}).outcome,'L2')
 console.log('Beam paths and hit priority passed')
 const browser=await chromium.launch({executablePath:chromium.executablePath(),args:['--enable-unsafe-swiftshader']})
 try{
  for(const width of [1000,390]){
   const page=await browser.newPage({viewport:{width,height:width===1000?640:760},hasTouch:width===390,reducedMotion:'reduce'})
   const errors=[]
   page.on('pageerror',e=>{errors.push(String(e));console.error(e)})
   page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}})
   page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
   await page.goto('http://127.0.0.1:8094/')
   await page.waitForSelector('#still',{state:'hidden'})
   await page.waitForSelector('main > canvas')
   assert.equal(await page.textContent('#motion'),'Play motion')
   const go=async t=>{
     await page.evaluate(t=>scrollTo(0,t*(document.documentElement.scrollHeight-innerHeight)/40),t)
     await page.waitForFunction(t=>Math.abs(parseFloat(document.querySelector('#fill').style.transform.slice(7))*40-t)<.01,t)
   }
   for(const check of checks){
     await check(page,go)
     console.log(width,check.name,'passed')
   }
   assert.deepEqual(errors,[])
   await page.close()
  }
 }finally{await browser.close()}
}
module.exports={run}
if(require.main===module)run([require('./experience/gallery-check.cjs'),require('./experience/chamber-check.cjs')]).catch(e=>{console.error(e);process.exitCode=1})
