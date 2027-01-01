const assert=require('node:assert/strict')
const {chromium}=require('playwright-core'),fs=require('node:fs')
;(async()=>{
const path=chromium.executablePath()
const browser=await chromium.launch({executablePath:fs.existsSync(path)?path:path.replace('1260','1255'),args:['--enable-unsafe-swiftshader']})
try{
for(const width of [1050,390,320]){
 const page=await browser.newPage({viewport:{width,height:width===320?568:720},hasTouch:width<500,reducedMotion:'reduce'})
 page.setDefaultTimeout(25000)
 const errors=[]
 page.on('pageerror',e=>{console.log(e.message);errors.push(String(e))})
 await page.goto('http://127.0.0.1:8094/experience/#team')
 await page.waitForSelector('#still',{state:'hidden'})

 const heading=t=>page.waitForFunction(title=>document.querySelector('#heading').textContent===title,t)
 await heading('Group 10')
 const y=await page.evaluate(()=>scrollY)
 await page.waitForTimeout(500)
 await page.screenshot({path:'.verification/tests/team'+width+'.png'})
 if(width<500)await page.touchscreen.tap(width/2,page.viewportSize().height/2)
 else{
   await page.mouse.move(width/2,360)
   await page.waitForFunction(()=>document.querySelector('canvas').style.cursor==='pointer')
   await page.mouse.click(width/2,360)
 }
 await page.waitForSelector('#detail[open]')
 await page.screenshot({path:'.verification/tests/detail'+width+'.png'})
 assert.equal(await page.innerText('#detailTitle'),'Group 10')
 const roster=await page.textContent('#detailSummary')
 assert.equal(roster,await page.textContent('#description'))
 assert.deepEqual(roster.split('\n').map(row=>row.split(/ {2,}/)),[
  ['Rithwik VN','CB.SC.U4CSE25361'],['YASHIKA N','CB.SC.U4CSE25365'],
  ['MANASA M','CB.SC.U4CSE25336'],['RITHANYA','CB.SC.U4CSE25345']
 ])
 assert.ok(await page.locator('#detailSummary').evaluate(el=>el.scrollWidth<=el.clientWidth))
 await page.keyboard.press('Escape')
 await page.waitForSelector('#openCard:focus')
 assert.equal(await page.evaluate(()=>scrollY),y)
 await page.keyboard.press('ArrowRight')
 await heading('The board')
 await page.keyboard.press('Enter')
 await page.waitForSelector('#detail[open]')
 assert.equal(await page.innerText('#detailTitle'),'The board')
 await page.click('#closeDetail')
 await page.click('#previousCard')
 await heading('Group 10')
 await page.mouse.move(width/2,360)
 await page.mouse.down()
 await page.mouse.move(width/2+45,360)
 await page.mouse.up()
 assert.equal(await page.isVisible('#detail'),false)
 await page.click('#solo')
 assert.equal(await page.isVisible('#cardNav'),false)
 if(width===320){
   await page.evaluate(()=>document.querySelector('main > canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
   await page.waitForSelector('#recovery')
   await page.evaluate(()=>scrollTo(0,(document.documentElement.scrollHeight-innerHeight)*8/40))
   await page.waitForSelector('#recovery .roster')
   assert.ok((await page.textContent('#recovery p')).includes(roster))
   assert.ok(await page.locator('#recovery').evaluate(el=>el.scrollWidth<=el.clientWidth))
 }
 assert.deepEqual(errors,[])
 console.log(width,'passed')
 await page.close()
}
}finally{await browser.close()}
})()
