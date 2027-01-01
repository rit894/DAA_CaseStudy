const fs=require('node:fs'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
;(async()=>{
const exe=chromium.executablePath()
const browser=await chromium.launch({executablePath:fs.existsSync(exe)?exe:exe.replace('1260','1255'),args:['--enable-unsafe-swiftshader']})
try{
for(const width of [850,390]){
 const p=await browser.newPage({viewport:{width,height:width===850?426:730},reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>{console.log(String(e));errors.push(String(e))})
 p.on('console',m=>{if(m.type()==='error'){console.log(m.text());errors.push(m.text())}})
 await p.goto('http://127.0.0.1:8094/experience/')
 await p.waitForSelector('#still',{state:'hidden',timeout:20000})
 async function snap(t,canvasOnly=false){
   await p.evaluate(t=>scrollTo(0,t*(document.documentElement.scrollHeight-innerHeight)/40),t)
   await p.waitForFunction(t=>Math.abs(Number(document.querySelector('#fill').style.transform.match(/[(](.*)[)]/)[1])*40-t)<.01,t)
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
   if(canvasOnly)return p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(document.querySelector('canvas').toDataURL()))))
   return p.screenshot({path:'.verification/tests/ref'+width+'-'+t+'.png'})
 }
 for(const t of [0,2,3.5,4,4.5,5,5.25,5.65,7,8,9.8,11.9,13.5,15.5,17.5,19.5,21.5,23.7,25.5,27.4])await snap(t)
 for(const at of [29.79,30.28,30.52,30.74,31.43,32.25,33.4]){
   const still=await snap(at,true)
   await snap(at+.31)
   assert.ok(still.length>16000 && still===await snap(at,true),'Canvas mismatch at '+at)
 }
 const descent=await snap(28.55)
 await snap(30.75)
 assert.ok(descent.equals(await snap(28.55)),'Descent changed on reverse')
 const midpoint=await snap(5)
 await snap(3.5)
 assert.ok(midpoint.equals(await snap(5)),'Reversed frame does not match')
 assert.deepEqual(errors,[])
 console.log(width,'passed')
 await p.close()
}
}finally{await browser.close()}
})()
