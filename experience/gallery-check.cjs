const assert=require('node:assert/strict')
const {chromium}=require('playwright-core'),fs=require('node:fs')
;(async()=>{
const path=chromium.executablePath()
const browser=await chromium.launch({executablePath:fs.existsSync(path)?path:path.replace('1260','1255'),args:['--enable-unsafe-swiftshader']})
try{
for(const width of [1000,390]){
const page=await browser.newPage({viewport:{width,height:700},reducedMotion:'reduce'})
const errors=[]
page.on('pageerror',e=>errors.push(String(e)))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
await page.goto('http://127.0.0.1:8094/experience/')
await page.waitForSelector('#still',{state:'hidden',timeout:7000})
for(const title of ['Tents & Trees','The puzzle','Placement rules','Walkthrough','Search paths','Backtracking','Pruning','Final pattern']){
  await page.click('#view')
  await page.waitForTimeout(400)
  assert.equal(await page.locator('#heading').textContent(),title)
}
await page.click('#solo')
assert.equal(await page.innerText('#description'),'')
await page.click('#solo')
await page.click('#view')
await page.click('#playGame')
 await page.waitForSelector('#console:not([inert])')
await page.click('#view')
await page.waitForFunction(()=>document.querySelector('#view').textContent==='Return to start')
await page.click('#view')
await page.waitForFunction(()=>scrollY===0)
if(width===1000){
  await page.click('#motion')
  await page.click('#view')
  const start=Date.now()
  await page.waitForFunction(()=>document.querySelector('#invite').style.opacity==='1'&&document.querySelector('#view').textContent!=='Stop transition',null,{timeout:35000})
  console.log('Playback time in ms',Date.now()-start)
  await page.click('#playGame')
  await page.waitForSelector('#console:not([inert])')
}
assert.deepEqual(errors,[])
console.log(width,'gallery passed')
await page.close()
}
}finally{await browser.close()}
})()
