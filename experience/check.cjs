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
 await p.waitForSelector('#still',{state:'hidden',timeout:8000})
 async function snap(t){
   await p.evaluate(t=>scrollTo(0,t*(document.documentElement.scrollHeight-innerHeight)/17.4),t)
   await p.waitForTimeout(280)
   return p.screenshot({path:'node_modules/ref'+width+'-'+t+'.png'})
 }
 for(const t of [0,2,3.5,4,4.5,5,5.25,5.65,7,8,9.8,11.9,13.7,15.5,17.4])await snap(t)
 const midpoint=await snap(5)
 await snap(3.5)
 assert.ok(midpoint.equals(await snap(5)),'Reversed frame does not match')
 assert.deepEqual(errors,[])
 console.log(width,'passed')
 await p.close()
}
}finally{await browser.close()}
})()
