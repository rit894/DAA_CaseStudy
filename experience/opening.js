import {descent,hub,chamberZ} from './descent.js'
import {chamber} from './chamber.js'
import {controls} from './controls.js'
import {buildGallery,chapters} from './sculpture.js'
import {makeRails} from './rails.js'
import {sample,compositor,duration,cuts,galleryTrack,smallTurn,largeTurn,firstWipe,secondWipe} from './timeline.js'
import {createPassage} from './passage.js'
import * as T from 'three'
import {FontLoader} from 'three/addons/loaders/FontLoader.js'
import {TextGeometry} from 'three/addons/geometries/TextGeometry.js'

const $=id=>document.getElementById(id)
const main=document.querySelector('main')
// Keep the native scroll track and HTML chapters usable without WebGL.
function fallback(){
  const screen=new AbortController()
  const options={signal:screen.signal}
  const slides=[['Tents & Trees','Scroll to explore the case study.'],
    ['One tent per tree. Where?','Respect the row and column totals. Keep every tent apart, even diagonally.'],
    ...chapters]
  const pane=document.createElement('section')
  pane.id='recovery'
  pane.setAttribute('aria-live','polite')
  const title=document.createElement('h2'),summary=document.createElement('p')
  pane.append(title,summary)
  main.append(pane)
  main.classList.add('recovering')
  const range=()=>Math.max(1,document.documentElement.scrollHeight-innerHeight)
  const index=()=>Math.min(slides.length-1,cuts.filter(t=>t<=scrollY/range()*duration+.02).length-1)
  let last=-1
  function update(){
    const i=index()
    if(i===last)return
    last=i
    title.textContent=slides[i][0]
    summary.textContent=slides[i][1]
    $('view').textContent=i===slides.length-1?'Return to start':'Next scene'
  }
  const previous=$('view').onclick
  $('view').onclick=()=>scrollTo(0,range()*cuts[(index()+1)%slides.length]/duration)
  addEventListener('scroll',update,options)
  addEventListener('resize',update,options)
  update()
  return ()=>{
    screen.abort()
    $('view').onclick=previous
    main.classList.remove('recovering')
    pane.remove()
  }
}
async function start(){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,stencil:true})
 const canvas=renderer.domElement
 main.prepend(canvas)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,60)
 const rig=new T.Group()
 scene.add(rig)
 const time={value:0}
 // A virtual studio of cyan, pearl and violet reflection strips.
 function chrome(tint,base){
  return new T.ShaderMaterial({
   uniforms:{time,tint:{value:new T.Color(tint)},base:{value:base}},
   vertexShader:`
    varying vec3 N,V;
    void main(){
     vec4 p=modelViewMatrix*vec4(position,1.);
     N=normalMatrix*normal; V=-p.xyz;
     gl_Position=projectionMatrix*p;
    }`,
   fragmentShader:`
    varying vec3 N,V;
    uniform float time,base;
    uniform vec3 tint;
    float strip(float d,float width){return exp(-abs(d)*width);}
    void main(){
      vec3 n=normalize(N),v=normalize(V),r=reflect(-v,n);
      float f=pow(1.-abs(dot(n,v)),3.);
      float x=r.x+.32*r.y+.16*sin(time*.63+2.*r.z);
      float y=r.y-.41*r.x+.09*cos(time*.52);
      vec3 c=tint*(base+.18*(.5+.5*sin(y*13.+x*4.)));
      c+=vec3(.15,1.,1.3)*strip(x+.64,12.);
      c+=vec3(.62,.32,1.2)*strip(y+.45,8.);
      c+=vec3(1.,.56,.79)*strip(x-.72,20.);
      c+=vec3(1.6,1.9,2.)*(strip(y-.54,23.)+strip(x+.27,49.));
      c+=vec3(.31,.84,1.)*f*.86;
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  })
 }
 const metal=chrome(0x6493ad,.035),pearl=chrome(0xd6efff,.38),dark=chrome(0x263246,.01)
 function add(g,m,z=0,parent=rig){
   const o=new T.Mesh(g,m);o.position.z=z;parent.add(o);return o
 }
 const profile=[[.84,-.09],[.86,-.13],[.965,-.13],[1,-.082],[1,.078],[.985,.11],[.961,.132],[.93,.138],[.883,.134],[.852,.11],[.84,.08],[.84,-.09]]
 const rim=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),192).rotateX(Math.PI/2)
 add(rim,metal)
 for(const z of [-1,1]){
   for(const [radius,width,depth,mat] of [[1.035,.006,0,metal],[.977,.009,.12,pearl],[.92,.017,.14,dark],[.849,.009,.108,pearl],[.77,.004,.055,metal]]){
     if(!depth&&z<0)continue
     add(new T.TorusGeometry(radius,width,10,192),mat,z*depth)
   }
 }
 const font=await new FontLoader().loadAsync('../node_modules/three/examples/fonts/optimer_bold.typeface.json')
 const letters=new TextGeometry('T&T',{font,size:.42,depth:.105,curveSegments:16,bevelEnabled:true,bevelSize:.012,bevelThickness:.016,bevelSegments:5})
 letters.center();letters.computeBoundingBox()
 letters.scale(1.32/letters.boundingBox.max.x/2,1,1)
 const monogram=add(letters,[pearl,metal])
 const rails=makeRails(rig)
 const dots=[]
 for(let i=0;i<1800;i++){
   const a=i*2.4,r=.55+Math.random()**2*4.8
   dots.push(Math.sin(a)*r,1.3-Math.random()**.48*6,Math.cos(a)*r)
 }
 const particles=new T.BufferGeometry()
 particles.setAttribute('position',new T.Float32BufferAttribute(dots,3))
 const dust=new T.Points(particles,new T.PointsMaterial({color:0x99fbe5,size:.013,transparent:true,opacity:.47,blending:T.AdditiveBlending,depthWrite:false}))
 scene.add(dust)
 const passage=createPassage(scene,time)
 const galleryScene=new T.Scene()
 const {panels,render:gallery}=buildGallery(galleryScene)
 let hovered=-1
 const descend=descent(renderer)
 const room=chamber(renderer,$("console"))
 const compose=compositor(renderer,[scene,galleryScene])
 // Prepare all three cards while the opening is onscreen. Otherwise the first
 // scroll into each panel pays for a texture upload and shader compilation.
 const textures=new Set()
 for(const world of [scene,galleryScene])world.traverse(object=>{
   const m=object.material
   if(m?.map?.isTexture)textures.add(m.map)
   for(const u of Object.values(m?.uniforms??{})){
     if(u.value?.isTexture) textures.add(u.value)
   }
 })
 const warm=async()=>{
   await Promise.all([scene,galleryScene].map(world=>renderer.compileAsync(world,camera)))
   for(const texture of textures){
     await new Promise(resolve=>requestAnimationFrame(resolve))
     renderer.initTexture(texture)
   }
 }
 warm().catch(console.warn)
 let solo=false,spin=0
 $('solo').onclick=()=>{
   solo=!solo
   $('solo').setAttribute('aria-pressed',String(solo))
   $('solo').textContent=solo?'Show gallery':'Sculpture only'
   label(progress())
 }
 function resize(){
   renderer.setPixelRatio(Math.min(devicePixelRatio,1.5,Math.sqrt(2100000/(innerWidth*innerHeight))))
   renderer.setSize(innerWidth,innerHeight)
   camera.aspect=innerWidth/innerHeight
   camera.position.z=Math.max(7.9,4.9/camera.aspect)
   camera.updateProjectionMatrix()
 }
 resize();addEventListener('resize',resize)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let paused=reduced.matches,drag=null,offset=0,px=0,py=0,yaw=0,pitch=0,last=0
 const scrollRange=()=>Math.max(1,document.documentElement.scrollHeight-innerHeight)
 let range=scrollRange()
 const refreshRange=()=>{range=scrollRange()}
 addEventListener('resize',refreshRange)
 addEventListener('pageshow',refreshRange)
 new ResizeObserver(refreshRange).observe(document.body)
 const progress=()=>T.MathUtils.clamp(scrollY/range*duration,0,duration)
 const next=t=>cuts.find(n=>n>t+.015)??0
 const opening=$('heading').innerHTML
 let playback=null,travel=progress(),follow=travel
 const setText=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text}
 const step=T.MathUtils.smoothstep
 function label(t){
   const active=t>=5.48&&t<17.75
   const inside=t>=24.45&&t<28.35
   const invite=step(t,22.45,23.32)*(1-step(t,23.6,24.35))
   $('invite').hidden=invite===0
   $('invite').style.opacity=invite
   $('invite').style.transform='translateY('+((1-invite)*24)+'px)'
   document.body.classList.toggle('descending',t>=17.75&&t<24.45)
   document.body.classList.toggle('inviting',invite>.5)
   document.body.classList.toggle('lab',inside)
   const chapter=Math.min(chapters.length-1,Math.max(0,Math.round(sample(galleryTrack,t))))
   setText('motion',paused?'Play motion':'Pause motion')
   setText('view',playback?'Stop transition':t>=duration-.015?'Return to start':inside?'Return to ring':t>=17.35&&active?'Descend':paused?'Next scene':'Play transition')
   $('fill').style.transform='scaleX('+t/duration+')'
   hovered=cards.update(chapter,active&&!solo)
   $('solo').hidden=!active
   document.body.classList.toggle('gallery',active||t>=17.75&&t<24.45)
   main.style.setProperty('--depth',String(step(t,17.4,19.15)*(1-step(t,23.8,24.45))))
   main.style.setProperty('--labels',String(1-step(t,17.4,17.74)))
   setText('chapter',active?'0'+(chapter+1)+' / 0'+chapters.length:'01 / Prologue')
   if(active)setText('heading',chapters[chapter][0])
   else if($('heading').textContent!=='Tents & Trees')$('heading').innerHTML=opening
   setText('description',active&&!solo?chapters[chapter][1]:'')
 }
 function stop(){playback=null;label(progress())}
 $('motion').onclick=()=>{paused=!paused;stop()}
 reduced.onchange=()=>{paused=reduced.matches;stop()}
 const seek=t=>scrollTo(0,range*t/duration)
 const cards=controls(canvas,camera,panels,seek,stop,()=>paused)
 $('playGame').onclick=()=>{
   if(paused)seek(26.4)
   else playback={from:progress(),start:performance.now(),end:26.4}
 }
 let returnPoint=17.4
 $('backLab').onclick=()=>{
   playback=null
   seek(returnPoint)
   $('view').focus({preventScroll:true})
 }
 $('view').onclick=()=>{
   if(playback){stop();return}
   const from=progress()
   if(from>=17.35&&from<17.75)returnPoint=Math.min(from,17.4)
   if(from>=24.45&&from<28.35){
     if(paused)seek(duration)
     else playback={from,start:performance.now(),end:duration}
   }
   else if(paused)seek(next(from))
   else if(from>=duration-.015)seek(0)
   else playback={from,start:performance.now(),end:from<23.38?23.4:from<26.4?26.4:duration}
 }
 for(const event of ['wheel','touchstart','keydown','pointerdown']){
   addEventListener(event,e=>{
     if(e.target.closest?.('button')&&event!=='wheel')return
     if(playback)stop()
   },{passive:true})
 }
 canvas.onpointerdown=e=>{
   canvas.setPointerCapture(e.pointerId)
   drag=[e.clientX,travel>5?spin:offset,travel>5]
 }
 canvas.onpointermove=e=>{
   if(drag){
     const turn=drag[1]+(e.clientX-drag[0])*4/innerWidth
     if(drag[2])spin=turn
     else offset=turn
   }
   px=e.clientX/innerWidth-.5;py=e.clientY/innerHeight-.5
 }
 canvas.onpointerup=canvas.onpointercancel=()=>drag=null
 const liftKeys=[[4.7,.92],[4.96,.435],[5.26,.218],[5.65,.018],[6,-.025],[6.8,0]]
 const textKeys=[[3.62,62],[4,18],[4.5,1],[4.94,-17],[5.25,-45],[5.54,-82]]
 function renderFrame(now){
   if(cards.dialog.open)return
   const dt=Math.max(0,Math.min(.1,(now-last)/1000));last=now
   if(!paused){
     const ease=1-Math.exp(-dt*5)
     pitch+=(py*.18-pitch)*ease;yaw+=(px*.22-yaw)*ease
   }
   if(playback){
     travel=follow=Math.min(playback.end,playback.from+Math.max(0,now-playback.start)*.001)
     seek(travel)
     if(travel===playback.end)playback=null
   }else{
     const target=progress(),rate=16,decay=Math.exp(-rate*dt)
     if(paused||Math.abs(target-travel)<.0003)travel=follow=target
     else{
       travel=target+((travel-target)+(follow-target)*rate*dt)*decay
       follow=target+(follow-target)*decay
     }
   }
   const pendant=travel>=20.6&&travel<25.8
   const t=pendant||travel>27.9?0:travel
   time.value=t
   label(travel)
   const reveal=step(travel,27.9,30)
   const home=pendant?0:travel>27.9?step(travel,28.8,29.95):1
   const top=(1-sample(firstWipe,t))*100,bottom=(1-sample(secondWipe,t))*100
   $('intro').style.clipPath='polygon(0 '+(top+14)+'%,100% '+(top-14)+'%,100% '+(bottom-14)+'%,0 '+(bottom+14)+'%)'
   $('intro').style.opacity=1-step(t,4.74,5.35)
   $('question').style.transform='translate3d(0,'+sample(textKeys,t)+'vh,0)'
   $('question').setAttribute('aria-hidden',String(t<3.8||t>5.3))
   $('horizon').style.opacity=String(step(t,1.1,3.5))
   $('horizon').style.clipPath='polygon(0 0,100% 0,100% '+(top-14)+'%,0 '+(top+14)+'%)'
   $('heading').parentElement.style.opacity=home*(1-step(t,2.5,3.5)+step(t,5.48,5.85))
   $('horizon').firstElementChild.style.transform='scale('+(1+.42*step(t,2,4.3))+')'
   $('help').style.opacity=home*(1-step(t,0,.68))
   document.querySelector('.brand').style.opacity=1-step(t,4.78,5.1)+step(t,5.52,5.93)
   $('description').style.opacity=step(t,5.3,5.65)*(1-step(Math.abs(sample(galleryTrack,t)-Math.round(sample(galleryTrack,t))),.1,.35))
   if((travel>=20.45&&travel<20.6)||(travel>=25.8&&travel<=27.9))renderer.clear(true,true,true)
   else compose(t,camera,id=>{
     camera.position.set(0,0,8)
     if(id===2){
       camera.position.z=Math.max(8.4,2.88+5.87/camera.aspect)
       const approach=step(t,17.4,19.3)
       camera.position.z+=1.45*approach
       const advance=(hub(t)-hub(17.4))*camera.position.z/9.85
       gallery(sample(galleryTrack,t),camera,t,solo,spin,yaw*(1-approach),sample(liftKeys,t),hovered,advance,
         (hub(t)+2.1)*camera.position.z*Math.tan(17.5*Math.PI/180)/(chamberZ(t,camera.aspect)*Math.tan(20*Math.PI/180)))
       return
     }
     const big=id===1
     dust.visible=!big&&!pendant
     dust.rotation.y=t*.18
     passage(t,canvas.height,!big)
     const angle=sample(big?largeTurn:smallTurn,t)
     const scale=big?Math.min(1.68,1.48*camera.aspect):.59-.155*step(t,0,3.75)
     rig.position.y=pendant?.55-7*(1-step(travel,19.4,23.15))+6*step(travel,23.85,25.4):-.19
     rig.scale.setScalar(pendant?.32*Math.min(1,camera.aspect*1.7):scale*(travel>27.9?reveal:1))
     rig.rotation.y=angle+(pendant?(1-step(travel,20.6,23.15))*Math.PI*2:travel>27.9?(1-reveal)*Math.PI*2:0)+(offset+yaw)*(1-step(t,2,3.6))
     rig.rotation.x=big?-.065:pitch
     monogram.rotation.y=Math.cos(rig.rotation.y)<0?Math.PI:0
     rails(big||pendant?1:.16*t,angle)
   })
   descend(travel)
   room(travel<23.4?0:travel-6,paused)
 }
 let restoreUI=null
 function suspend(){
   if(restoreUI)return
   renderer.setAnimationLoop(null)
   playback=null
   drag=null
   if(cards.dialog.open)cards.dialog.close()
   $('cardNav').hidden=true
   document.body.classList.remove('lab')
   restoreUI=fallback()
 }
 function frame(now){
   try{renderFrame(now)}
   catch(error){console.error(error);suspend()}
 }
 canvas.addEventListener('webglcontextlost',event=>{
   event.preventDefault()
   suspend()
 })
 canvas.addEventListener('webglcontextrestored',()=>{
   // Three.js restores its GL resources before this listener runs.
   if(!restoreUI)return
   restoreUI()
   restoreUI=null
   resize()
   refreshRange()
   travel=follow=progress()
   last=performance.now()
   renderer.setAnimationLoop(frame)
 })
 renderer.setAnimationLoop(frame)
 $('still').hidden=true
}
start().catch(e=>{console.error(e);fallback()})
