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
await page.click('#view')
await page.waitForFunction(()=>document.querySelector('#view').textContent==='Enter gallery')
for(const t of [2,3,4]){
await page.click('#view')
await page.waitForFunction(t=>document.querySelector('#heading').textContent===t,['The puzzle','Placement rules','Walkthrough'][t-2])
await page.waitForTimeout(400)
await page.screenshot({path:'node_modules/s'+width+'-'+t+'.png'})
}
for(const at of [1.12,1.29,1.52,1.75,2.5,3.5,2.5]){
await page.evaluate(t=>scrollTo(0,(document.documentElement.scrollHeight-innerHeight)*t/4),at)
await page.waitForTimeout(260)
await page.screenshot({path:'node_modules/bridge'+width+'-'+at+'.png'})
assert.equal(await page.locator('canvas').count(),1)
}
await page.click('#solo')
await page.waitForTimeout(400)
await page.screenshot({path:'node_modules/s'+width+'-solo.png'})
assert.equal(await page.innerText('#description'),'')
await page.click('#solo')
await page.evaluate(()=>scrollTo(0,(document.documentElement.scrollHeight-innerHeight)*.5))
await page.waitForFunction(()=>document.querySelector('#heading').textContent==='The puzzle')
await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight))
await page.waitForFunction(()=>document.querySelector('#view').textContent==='Return to start')
await page.click('#view')
await page.waitForFunction(()=>scrollY===0)
assert.deepEqual(errors,[])
console.log(width,'gallery passed')
await page.close()
}
}finally{await browser.close()}
})()
