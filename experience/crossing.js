import * as T from 'three'
import {sample} from './timeline.js'

const step=T.MathUtils.smoothstep
const turn=[[20.6,-2.48],[21.03,-1.55],[21.43,0],[21.89,.35],[22.25,1.57],[22.88,3.14],[23.4,3.14]]
export function pendantPose(t,aspect){
 const scale=sample([[20.6,.36],[21.4,.48],[22.35,.5],[23.3,.55]],t)*Math.min(1,aspect*1.55)
 const y=sample([[20.6,-4],[21,-2.38],[21.43,-.68],[22,-.56],[22.8,-.31],[23.5,.32],[23.85,.32],[25.4,6]],t)
 return {scale,y,angle:sample(turn,t)}
}

// The actual chamber framebuffer supplies the highlights reflected in the water.
export function crossing(renderer){
 const target=new T.WebGLRenderTarget(1,1,{stencilBuffer:true,colorSpace:T.SRGBColorSpace})
 // Keep the submerged geometry separate until both sides of the surface are shaded.
 const submerged=new T.WebGLRenderTarget(1,1,{colorSpace:T.SRGBColorSpace})
 const crest={value:0},spread={value:1}
 const size=new T.Vector2(),water=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const clock={value:0},level={value:0}
 water.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms:{source:{value:target.texture},below:{value:submerged.texture},level,crest,spread,t:clock},depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`
  varying vec2 v;
  uniform sampler2D source,below;
  uniform float crest;
  uniform float level,t,spread;
  float wave(vec2 p){
   return sin(p.x*8.+sin(p.y*11.+t*3.))+sin(p.y*15.+p.x*4.-t*2.)+.42*sin(p.y*33.+p.x*19.+t*4.);
  }
  void main(){
   float x=v.x-.5;
   float edge=level+.018*wave(vec2(x,level))+.074*x;
   float d=edge-v.y;
   vec4 original=texture2D(source,v);
   vec2 p=vec2(x*3.,.38/(.14+abs(d)));
   float n=wave(p);
   float fold=wave(p+vec2(n*.036,t*.07));
   vec2 uv=vec2(v.x+.036*n,edge+d*.82+.045*fold);
   vec3 reflection=texture2D(source,clamp(uv,.001,.999)).rgb;
   float sub=smoothstep(.22,.68,level);
   float caustic=pow(max(0.,1.-abs(fold+n*.36)),5.);
   vec3 pool=reflection*.57+vec3(.009,.013,.026)+vec3(.09,.15,.24)*caustic;
   pool+=vec3(.19,.24,.32)*exp(-175.*abs(d));
   vec3 deep=vec3(.002,.004,.009)+vec3(.006,.014,.014)*pow(abs(x)*2.,3.);
   deep=mix(deep,original.rgb+deep*(1.-original.a),smoothstep(20.61,20.98,t));
   pool=mix(pool,deep,sub*smoothstep(.04,.27,d));
   gl_FragColor=mix(original,vec4(pool,1.),smoothstep(-.012,.01,d));
   if(t>19.95){
     // The surface rolls overhead. The same wave bends the upper tiles and
     // their inverted reflection, then eases off across the lettering.
     float dive=smoothstep(20.08,20.48,t);
     float join=min(edge,crest);
     float line=join+spread*(.012*n+.014*sin(x*18.+t*5.));
     float gap=(line-v.y)/spread;
     float contact=exp(-10.*abs(gap));
     float web=wave(vec2(x*4.,v.y*2./spread+t*.23)+.06*fold);
     float lace=pow(max(0.,1.-abs(web)),3.);
     float ceiling=dive*smoothstep(-.07,.08,-gap);
     vec3 shimmer=vec3(.008,.018,.033)+vec3(.028,.064,.099)*lace;
     gl_FragColor=mix(gl_FragColor,vec4(shimmer,1.),ceiling);
     vec2 bend=vec2(.008*fold,.012*n)*contact*spread;
     vec4 panel=texture2D(below,clamp(v+bend,.0,1.));
     vec2 mirror=vec2(v.x,2.*line-v.y)+bend*2.5;
     vec3 echo=texture2D(below,clamp(mirror,.0,1.)).rgb;
     gl_FragColor.rgb+=echo*vec3(.40,.62,.72)*exp(-7.*abs(gap))*ceiling;
     float cover=smoothstep(-.025,.055,gap)*smoothstep(.005,.15,d);
     panel*=cover;
     panel.rgb*=mix(vec3(.52,.85,1.),vec3(1.),smoothstep(.0,.24,gap));
     panel.rgb+=panel.a*contact*(.03+.23*lace)*vec3(.32,.8,1.);
     gl_FragColor=panel+gl_FragColor*(1.-panel.a);
     gl_FragColor.rgb+=vec3(.014,.029,.038)*contact*dive*(.3+lace);
     gl_FragColor=mix(gl_FragColor,original,smoothstep(21.25,21.48,t));
   }
   #include <colorspace_fragment>
  }`
 })))
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,50)
 camera.position.z=8
 const lab=new T.Group()
 scene.add(lab)
 const tile=new T.CylinderGeometry(.065,.069,.09,6)
 tile.rotateX(Math.PI/2)
 const metal=new T.MeshStandardMaterial({metalness:.66,roughness:.28,transparent:true})
 const hex=new T.InstancedMesh(tile,metal,77*21)
 const dummy=new T.Object3D()
 for(let i=0;i<hex.count;i++){
   const row=i%21,col=Math.floor(i/21),a=(col-38+.5*(row%2))*.032
   const r=4+.036*Math.sin(i*13)
   dummy.position.set(r*Math.sin(a),(row-10)*.113,r*Math.cos(a)-4)
   dummy.rotation.set(.16*Math.sin(i),a,.001)
   dummy.updateMatrix()
   hex.setMatrixAt(i,dummy.matrix)
   hex.setColorAt(i,new T.Color().setHSL(.51+.13*Math.sin(i*14),.16,.26+.17*Math.sin(i*71)))
 }
 lab.add(hex)
 const rim=new T.MeshBasicMaterial({color:0xa1c7cf,transparent:true})
 const seal=new T.Group()
 seal.position.set(-2.93,0,-1.02)
 seal.rotation.y=-.8
 lab.add(seal)
 seal.add(new T.Mesh(new T.TorusGeometry(1,.012,6,80),rim))
 for(const ang of [0,Math.PI/2]){
   const cross=new T.Mesh(new T.BoxGeometry(1.6,.03,.025),rim)
   cross.rotation.z=ang
   seal.add(cross)
 }
 const map=document.createElement('canvas')
 map.width=1440;map.height=440
 const ctx=map.getContext('2d')
 const shade=ctx.createRadialGradient(720,220,50,720,220,650)
 shade.addColorStop(0,'#02070bdb');shade.addColorStop(1,'#02070b00')
 ctx.fillStyle=shade;ctx.fillRect(0,0,1440,440)
 ctx.fillStyle=ctx.strokeStyle='#e1faf4'
 ctx.lineWidth=3
 ctx.font='56px monospace'
 ctx.fillText('BEAM',409,211);ctx.fillText('DUEL',409,269)
 ctx.beginPath();ctx.arc(710,220,97,0,Math.PI*2);ctx.stroke()
 ctx.beginPath();ctx.moveTo(670,220);ctx.lineTo(750,220);ctx.moveTo(710,180);ctx.lineTo(710,260);ctx.stroke()
 ctx.font='24px monospace'
 for(const [i,line] of ['SHARE THE CLUES.','GUESS PRIVATELY.','THREE HIDDEN BALLS.'].entries())ctx.fillText(line,869,191+i*35)
 const ink=new T.CanvasTexture(map)
 ink.colorSpace=T.SRGBColorSpace
 const text=new T.Mesh(new T.PlaneGeometry(5,1.53),new T.MeshBasicMaterial({map:ink,transparent:true,depthWrite:false}))
 text.position.z=.16;text.renderOrder=4
 lab.add(text)
 scene.add(new T.HemisphereLight(0xb4c6de,0x292439,.7))
 const lamps=[]
 for(const color of [0xffddb6,0x67ffd0,0x9e68ff]){
   const lamp=new T.PointLight(color,10)
   scene.add(lamp);lamps.push(lamp)
 }
 const bubbles=new T.BufferGeometry(),data=[]
 let seed=142
 const rand=()=> (seed=seed*16807%2147483647)/2147483647
 for(let i=0;i<4100;i++){
   const a=rand()*6.283,r=.55+rand()*3.7
   data.push(Math.sin(a)*r,rand()*2-1,Math.cos(a)*r,rand())
 }
 bubbles.setAttribute('position',new T.Float32BufferAttribute(data,4))
 const cloud=new T.Points(bubbles,new T.RawShaderMaterial({
   uniforms:{t:clock,pixel:{value:1}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:`precision highp float;
   attribute vec4 position;uniform mat4 projectionMatrix,modelViewMatrix;
   uniform float t,pixel; varying float seed,alpha;
   void main(){
    seed=position.w;
    vec3 p=position.xyz;
    float u=t-21.42;
    p.y=p.y*(.31+seed*1.4)+u*(1.5+seed*1.95)+.55+.38*sin(p.x*2.+t*3.+p.z);
    p.x+=.21*sin(seed*56.+t*3.);
    vec4 mv=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(pixel*(1.45+pow(seed,26.)*17.)*7./-mv.z,1.,25.);
    alpha=smoothstep(20.58,21.25,t)*(1.-smoothstep(22.45,23.48,t))*(.33+.67*seed);
   }`,
   fragmentShader:`precision highp float;
   varying float alpha,seed; uniform float t;
   void main(){
    vec2 p=gl_PointCoord*2.-1.;float d=length(p);if(d>1.)discard;
    float rim=exp(-12.*abs(d-.8));
    float glint=exp(-24.*dot(p+vec2(.36,.47),p+vec2(.36,.47)));
    vec3 c=mix(vec3(.32,.09,.65),vec3(.26,.94,.21),smoothstep(21.4,22.34,t+seed*.29));
    gl_FragColor=vec4(c*(rim+.23)+glint,alpha*(.29+.61*rim+glint));
   }`
 }))
 cloud.frustumCulled=false
 scene.add(cloud)
 return {
  begin(t){
   if(t<18.85||t>=21.48)return
   renderer.getDrawingBufferSize(size)
   target.setSize(size.x,size.y)
   renderer.setRenderTarget(target)
  },
  finish(t){
   clock.value=t
   if(t<18.85||t>23.5)return
   const inWater=t<21.48
   if(inWater){
     level.value=sample([[18.85,-.12],[19.36,.105],[19.85,.21],[20.25,.61],[20.58,1.36]],t)
     submerged.setSize(size.x,size.y)
     renderer.setRenderTarget(submerged)
     renderer.clear()
   }
   camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
   lab.visible=t>=19.95&&inWater
   lab.position.y=sample([[19.95,-3.95],[20.26,-1.88],[20.53,-.94],[20.74,-.34],[21.08,1.46],[21.64,5.6]],t)
   lab.rotation.set(-.06,.18*Math.sin((t-20.7)*3),.07*(t-20.5))
   lab.scale.setScalar(Math.min(1.12,.72*camera.aspect))
   const halfHeight=camera.position.z*Math.tan(camera.fov*Math.PI/360)
   spread.value=Math.min(1,Math.max(.32,lab.scale.y))
   crest.value=.5+(lab.position.y+1.2*lab.scale.y)/(2*halfHeight)+.018
   text.scale.setScalar(Math.min(1.65,Math.max(1.22,1.3/camera.aspect)))
   rim.opacity=metal.opacity=text.material.opacity=step(t,19.98,20.29)*(1-step(t,21.13,21.58))
   lamps.forEach((l,i)=>l.position.set(3.5*Math.sin(3*t+i*2),lab.position.y+Math.sin(t*6+i),1.7))
   cloud.material.uniforms.pixel.value=renderer.getPixelRatio()
   if(inWater){
     cloud.visible=false
     if(lab.visible)renderer.render(scene,camera)
     renderer.setRenderTarget(null)
     renderer.clear()
     renderer.render(water,ortho)
   }
   if(t>=20.58){
     cloud.visible=true
     lab.visible=false
     renderer.clearDepth()
     renderer.render(scene,camera)
   }
  }
 }
}
