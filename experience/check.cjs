const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs')
;(async()=>{
 const path=chromium.executablePath()
 const browser=await chromium.launch({executablePath:fs.existsSync(path)?path:path.replace('1260','1255'),args:['--enable-unsafe-swiftshader']})
 try{
 for(const width of [992,390]){
 const page=await browser.newPage({viewport:{width,height:650},reducedMotion:width===390?'reduce':'no-preference'})
 const errors=[]
 page.on('pageerror',e=>errors.push(String(e)))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.goto('http://127.0.0.1:8094/experience/')
 await page.waitForSelector('#still',{state:'hidden',timeout:5000})
 if(width===992){await page.waitForTimeout(2800);await page.click('#motion')}
 assert.equal(await page.innerText('#motion'),'PLAY MOTION')
 const snap=async name=>page.screenshot({path:'node_modules/'+name+width+'.png'})
 const front=await snap('front')
 await page.click('#view')
 await page.waitForTimeout(350)
 assert.notDeepEqual(await snap('side'),front)
 await page.evaluate(()=>scrollTo(0,0))
 await page.waitForTimeout(350)
 assert.equal(await page.evaluate(()=>scrollY),0)
 await page.mouse.move(180,300);await page.mouse.down();await page.mouse.move(310,300);await page.mouse.up()
 await page.waitForTimeout(250)
 assert.notDeepEqual(await page.screenshot(),front)
 async function seek(value){
   await page.evaluate(v=>scrollTo(0,v*(document.documentElement.scrollHeight-innerHeight)/4),value)
   await page.waitForTimeout(300)
   return page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
     const gl=document.querySelector('canvas').getContext('webgl2')
     const data=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4)
     gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,data)
     resolve([scrollY,data.reduce((sum,x)=>sum+x,0)])
   })))
 }
 const follows=await page.evaluate(async()=>{
   const {pose}=await import('./passage.js')
   let previous=pose(0,innerWidth/innerHeight)
   for(let i=1;i<=1000;i++){
     const frame=pose(i/1000,innerWidth/innerHeight)
     if(frame.cameraY>previous.cameraY || frame.y>previous.y ||
        frame.z<2 || frame.angle<previous.angle || frame.angle>3*Math.PI ||
        Math.abs(frame.y-frame.cameraY)+1.04>frame.z*Math.tan(17.5*Math.PI/180))return false
     previous=frame
   }
   return Math.abs(previous.angle-3*Math.PI)<1e-6 &&
     Math.abs(pose(.64,1).angle-2*Math.PI)<.01 &&
     Math.abs(pose(.77,1).angle-2.5*Math.PI)<1e-6 &&
     pose(.90,1).reveal===0
 })
 assert.ok(follows,'camera and rotating disc must descend together')
 const mid=await seek(.49)
 await snap('descent')
 await seek(1)
 await snap('arrival')
 for(const at of [.64,.715,.77,.825,.90]){await seek(at); await snap("turn"+at+"-")}
 const late=await seek(.77)
 await seek(1)
 assert.deepEqual(await seek(.77),late)
 assert.deepEqual(await seek(.49),mid)
 await seek(0)
 if(width===992){
   await page.click('#motion')
   await page.click('#view')
   await page.waitForFunction(()=>document.querySelector('#view').textContent==='Enter gallery')
   assert.equal(await page.getAttribute('#question','aria-hidden'),'false')
 }
 assert.deepEqual(errors,[])
 console.log(width,'passed')
 await page.close()
 }
 }finally{await browser.close()}
})()
