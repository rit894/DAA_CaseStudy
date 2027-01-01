const {chromium}=require('playwright-core')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const [dir,baseline]=process.argv.slice(2)
assert(dir,'Pass a screenshot directory and optionally a baseline directory')
fs.mkdirSync(dir,{recursive:true})
;(async()=>{
 const b=await chromium.launch({executablePath:chromium.executablePath(),args:['--enable-unsafe-swiftshader']})
 const errors=[],changes=[]
 try{
 for(const [width,height] of [[1920,1080],[1366,768],[1280,720],[390,844]]){
  const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('console',m=>{if(m.type()==='error'||/shader error|VALIDATE_STATUS/.test(m.text()))errors.push(m.text())})
  p.on('requestfailed',r=>errors.push(r.url()))
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  // Deterministic dust and flower placement in this browser context only.
  await p.addInitScript(()=>{let s=3967;Math.random=()=> (s=s*16807%2147483647)/2147483647})
  await p.goto(process.env.PREVIEW_URL||'http://127.0.0.1:8094/')
  await p.waitForSelector('main > canvas')
  await p.waitForSelector('#still[hidden]',{state:'attached'})
  const take=async name=>{
   const file=width+'-'+name+'.png'
   const png=await p.screenshot({path:path.join(dir,file)})
   if(baseline&&!png.equals(fs.readFileSync(path.join(baseline,file))))changes.push(file)
  }
  for(const [name,t] of Object.entries({opening:0,strands:2.6,transition:5,spine:5.65,team:8,board:9.8,rules:15.5,review:23.7,flowers:27.4,descent:28.55,water:30.74,pendant:33.4,ending:36.4,reverse:5.65})){
   await p.evaluate(t=>scrollTo(0,t*(document.documentElement.scrollHeight-innerHeight)/40),t)
   await p.waitForFunction(t=>Math.abs(parseFloat(document.querySelector('#fill').style.transform.slice(7))*40-t)<.01,t)
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
   await take(name)
   if(name==='team'){
    await p.keyboard.press('Enter')
    await p.waitForSelector('#detail[open]')
    await take('expanded')
    await p.keyboard.press('Escape')
   }
  }
  console.log(width,height,'15 frames captured',errors)
  await p.close()
 }
 console.log('Changed PNGs',changes)
 assert.deepEqual(errors,[])
 assert.deepEqual(changes,[],'Inspect mismatched frames before accepting a new baseline')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
