const {chromium}=require('playwright-core')
;(async()=>{
const b=await chromium.launch({executablePath:chromium.executablePath().replace('1260','1255'),args:['--enable-unsafe-swiftshader']})
try{
for(const width of [1280,390]){
const p=await b.newPage({viewport:{width,height:800},reducedMotion:width===390?'reduce':'no-preference'})
p.on('pageerror',console.error)
await p.goto('http://127.0.0.1:8094')
await p.waitForSelector('canvas',{timeout:4000})
await p.screenshot({path:'node_modules/'+width+'.png'})
await p.click('#next')
await p.waitForFunction(()=>current()===1)
await p.waitForTimeout(750)
await p.mouse.click(width*(width===390?.5:.68)-800/(.689*(width===390?21:11)),800*(width===390?.615:.5))
await p.waitForFunction(()=>result.textContent.includes('Too close'),null,{timeout:3000})
await p.click('#choices button:nth-child(2)')
await p.waitForFunction(()=>result.textContent.includes('Correct'))
await p.click('#next')
await p.waitForFunction(()=>current()===2)
await p.frameLocator('iframe').locator('#stepCounter').waitFor({timeout:4000})
await p.waitForTimeout(750)
await p.keyboard.press('ArrowLeft')
await p.waitForFunction(()=>current()===1)
await p.waitForTimeout(750)
await p.keyboard.press('ArrowLeft')
await p.waitForFunction(()=>current()===0)
console.log(width,await p.innerText('#motion'))
await p.close()
}
}finally{await b.close()}
})()


