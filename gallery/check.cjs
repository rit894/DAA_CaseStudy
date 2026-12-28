const {chromium}=require('playwright-core'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
const exe=chromium.executablePath()
const browser=await chromium.launch({executablePath:fs.existsSync(exe)?exe:exe.replace('1260','1255'),args:['--enable-unsafe-swiftshader']})
try{
const page=await browser.newPage({reducedMotion:'reduce'})
const errors=[]
page.on('pageerror',e=>errors.push(String(e)))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
await page.goto('http://127.0.0.1:8094/gallery/')
for(const [width,height] of [[1024,680],[390,844],[320,568]]){
await page.setViewportSize({width,height})
await page.waitForTimeout(650)
await page.screenshot({path:'node_modules/g'+width+'.png'})
}
assert.equal(await page.innerText('#motionBtn'),'ENABLE MOTION')
await page.click('#tab-0')
await page.keyboard.press('ArrowRight')
assert.equal(await page.getAttribute('#tab-1','aria-pressed'),'true')
assert.equal(await page.evaluate(()=>document.activeElement.id),'tab-1')
async function seek(t){
  await page.locator('#timeScrub').evaluate((el,value)=>{
    el.value=value
    for(const event of ['input','change'])el.dispatchEvent(new Event(event))
  },t)
  await page.waitForTimeout(250)
  return page.locator('canvas').screenshot()
}
const original=await seek(-2)
assert.notDeepEqual(await seek(4),original)
assert.deepEqual(await seek(-2),original)
await page.click('#resetTimeBtn')
assert.equal(await page.inputValue('#timeScrub'),'0')
await page.click('#motionBtn')
await page.waitForFunction(()=>Number(document.querySelector('#timeScrub').value)>0)
await page.click('#motionBtn')
const state=await page.evaluate(async()=>{
  const {createPanel}=await import('./panel.js')
  const panel=createPanel({title:'The puzzle',subtitle:'Test'})
  const g=panel.group
  g.position.set(2,3,4)
  g.rotation.y=.8
  g.scale.setScalar(2)
  g.updateMatrix()
  const before=g.matrix.clone()
  panel.update({time:-1,focus:1,hover:1})
  g.updateMatrix()
  panel.dispose()
  panel.dispose()
  return before.equals(g.matrix)&&g.children.length===0
})
assert.ok(state)
assert.deepEqual(errors,[])
await page.addInitScript(()=>{
 const get=HTMLCanvasElement.prototype.getContext
 HTMLCanvasElement.prototype.getContext=function(type,...args){
   return type.startsWith('webgl')?null:get.call(this,type,...args)
 }
})
await page.reload()
await page.waitForSelector('#fallbackNotice',{timeout:3000})
assert.equal(await page.locator('.card-sub:visible').count(),3)
assert.equal(await page.locator('.scrub-bar:visible').count(),0)
console.log('Gallery checks passed')
}finally{await browser.close()}
})()
