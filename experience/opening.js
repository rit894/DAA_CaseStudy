import {buildGallery,chapters} from './sculpture.js'
import {makeRails} from './rails.js'
import {createPassage,pose} from './passage.js'
import * as T from 'three'
import {FontLoader} from 'three/addons/loaders/FontLoader.js'
import {TextGeometry} from 'three/addons/geometries/TextGeometry.js'

const $=id=>document.getElementById(id)
const main=document.querySelector('main')
function fallback(){
  $('still').hidden=false
  $('help').textContent='Static preview · WebGL unavailable'
  $('motion').hidden=$('view').hidden=true
  document.body.style.height='100svh'
  main.querySelector('canvas')?.remove()
}
async function start(){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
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
 const gallery=buildGallery(scene)
 // Prepare all three cards while the opening is onscreen. Otherwise the first
 // scroll into each panel pays for a texture upload and shader compilation.
 const textures=new Set()
 scene.traverse(object=>{
   const m=object.material
   if(m?.map?.isTexture)textures.add(m.map)
   for(const u of Object.values(m?.uniforms??{})){
     if(u.value?.isTexture) textures.add(u.value)
   }
 })
 const warm=async()=>{
   await renderer.compileAsync(scene,camera)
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
   label()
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
 let paused=reduced.matches,elapsed=paused?3:0,drag=null,offset=0,px=0,py=0,last=0
 let scrollRange=document.documentElement.scrollHeight-innerHeight
 const extent=()=>scrollRange
 addEventListener("resize",()=>{scrollRange=document.documentElement.scrollHeight-innerHeight;label()})
 const progress=()=>T.MathUtils.clamp(scrollY/extent()*4,0,4)
 let playback=null
 const next=()=>Math.floor(progress()+.005)%5
 const actions=['Play transition','Enter gallery','Placement rules','Walkthrough','Return to start']
 const opening=$('heading').innerHTML
 let lastChapter=-1
 function label(){
   const t=progress(),i=next(),inGallery=t>1.42
   const motionText=paused?'Play motion':'Pause motion'
   if($('motion').textContent!==motionText)$('motion').textContent=motionText
   const action=playback?'Stop transition':paused&&i===0?'Skip to puzzle':actions[i]
   if($('view').textContent!==action)$('view').textContent=action
   $('fill').style.transform='scaleX('+t/4+')'
   $('solo').hidden=!inGallery
   document.body.classList.toggle('gallery',inGallery)
   const chapter=inGallery?Math.max(2,Math.round(t)):0
   if(lastChapter!==chapter){
     lastChapter=chapter
     $('chapter').textContent=chapter?'0'+(chapter-1)+'  /  03':'01 / Prologue'
     $('heading').innerHTML=chapter===0?opening:chapters[chapter-2][0]
   }
   const message=chapter>=2&&!solo?chapters[chapter-2][1]:''
   if($('description').textContent!==message)$('description').textContent=message
 }
 function stop(){playback=null;label()}
 $('motion').onclick=()=>{paused=!paused;stop()}
 reduced.onchange=()=>{paused=reduced.matches;stop()}
 $('view').onclick=()=>{
   if(playback){stop();return}
   const from=progress(),to=next()===4?0:next()+1
   if(paused)scrollTo(0,to*extent()/4)
   else playback={from,to,seconds:0,duration:to===0?7:Math.max(.4,(from<1?7:1.75)*Math.abs(to-from))}
   label()
 }
 for(const event of ['wheel','touchstart','keydown','pointerdown']){
   addEventListener(event,e=>{
     if(e.target.closest?.('button') && event!=='wheel')return
     if(playback)stop()
   },{passive:true})
 }
 addEventListener('scroll',label);label()
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,progress()>1?spin:offset,progress()>1];elapsed=Math.max(3,elapsed)}
 canvas.onpointermove=e=>{
   if(drag){
     const turn=drag[1]+(e.clientX-drag[0])*4/innerWidth
     if(drag[2])spin=turn
     else offset=turn
   }
   px=e.clientX/innerWidth-.5;py=e.clientY/innerHeight-.5
 }
 canvas.onpointerup=canvas.onpointercancel=()=>drag=null
 let pitch=0,yaw=0,travel=progress(),follow=travel
 renderer.setAnimationLoop(now=>{
   const dt=Math.max(0,Math.min(.1,(now-last)/1000));last=now
   if(!paused){
     elapsed+=dt;time.value+=dt
     const ease=1-Math.exp(-dt*5)
     pitch+=(py*.3-pitch)*ease;yaw+=(px*.42-yaw)*ease
   }
   if(playback){
     playback.seconds+=dt
     const {from,to,seconds}=playback
     const fraction=Math.min(1,seconds/playback.duration)
     const u=from>=1?T.MathUtils.smoothstep(fraction,0,1):fraction
     scrollTo(0,T.MathUtils.lerp(from,to,u)*extent()/4)
     if(u===1)stop()
   }
   const target=progress()
   // Two short damping stages soften the start and end of each wheel step.
   if(paused || playback || Math.abs(target-travel)<.0001){
     follow=travel=target
   }else{
     const rate=14
     const decay=Math.exp(-rate*dt)
     travel=target+((travel-target)+(follow-target)*rate*dt)*decay
     follow=target+(follow-target)*decay
   }
   const p=Math.min(1,travel),q=Math.max(0,travel-1),intro=Math.pow(Math.max(0,1-elapsed/2.3),3)
   const path=pose(p,camera.aspect)
   const free=1-T.MathUtils.smoothstep(p,0,.21)
   camera.position.set(path.x,path.cameraY,path.z)
   rig.rotation.y=path.angle+free*(offset+intro*1.72+yaw+Math.sin(time.value*.42)*.038)
   rig.rotation.x=free*(pitch+.05*Math.cos(time.value*.45))
   rig.position.y=path.y+free*.045*Math.sin(time.value*.82)
   rig.scale.setScalar((1-intro*.3*free)*(.74+.10*Math.sin(Math.PI*T.MathUtils.smoothstep(p,0,.76))))
   // Switch the inscription while the rim occludes it in profile.
   monogram.rotation.y=Math.cos(rig.rotation.y)<0?Math.PI:0
   rails(p,path.angle)

   dust.rotation.y=time.value*.035+p*.6
   dust.material.opacity=.47*(1-T.MathUtils.smoothstep(p,.3,.68))
   passage(p,canvas.height,solo && q>0,1-T.MathUtils.smoothstep(q,0,.24))
   gallery(q,camera,time.value,solo,spin,yaw)
   rig.visible=q<1
   // Carry the question upward in the same perspective as the emblem and column.
   const join=T.MathUtils.smoothstep(q,0,.21)
   rig.scale.multiplyScalar(1+.26*join)
   const span=2*camera.position.z*Math.tan(camera.fov*Math.PI/360)
   const shift=(camera.position.y+16)/span*100
   const side=camera.aspect>.95?-27*join:0
   $('question').style.transform='translate3d('+side+'vw,'+((1-path.reveal)*6+shift)+'vh,0) scale('+(1-.34*join)+')'
   const reveal=path.reveal*(1-T.MathUtils.smoothstep(q,.035,camera.aspect>.95?.32:.145))
   $('description').style.opacity=T.MathUtils.smoothstep(travel,1.78,1.98)*(1-T.MathUtils.smoothstep(Math.abs(travel-Math.round(travel)),.04,.24))
   $('question').style.opacity=reveal
   $('question').setAttribute('aria-hidden',String(reveal<.5))
   $('help').style.opacity=free
   renderer.render(scene,camera)
 })
 canvas.addEventListener('webglcontextlost',()=>{renderer.setAnimationLoop(null);fallback()})
 $('still').hidden=true
}
start().catch(e=>{console.error(e);fallback()})


