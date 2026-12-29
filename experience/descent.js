import * as T from 'three'
import {sample} from './timeline.js'

export function descent(renderer){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.1,45)
 const cage=new T.Group()
 scene.add(cage)
 const alloy=new T.MeshStandardMaterial({color:0x9aa8ba,metalness:.72,roughness:.26})
 const light=new T.MeshBasicMaterial({color:0xcafff5})
 const cable=new T.MeshStandardMaterial({color:0x557486,metalness:.6})
 function mesh(parent,geometry,material,x,y,z){
   const m=new T.Mesh(geometry,material)
   parent.add(m)
   m.position.set(x,y,z)
   return m
 }
 function tube(parent,points,r,mat=cable){
   mesh(parent,new T.TubeGeometry(new T.CatmullRomCurve3(points),60,r,6),mat,0,0,0)
 }
 scene.add(new T.HemisphereLight(0xd6ffff,0x69429e,1.3))
 for(const [x,y,z,c] of [[3,1,2,0xbbfff9],[-2,-1,1,0x985cff],[0,2,-2,0xffffff]]){
   const lamp=new T.PointLight(c,16)
   cage.add(lamp)
   lamp.position.set(x,y,z)
 }
 for(const y of [-1.65,1.65]){
   for(const [r,w,d,m] of [[1.8,.09,0,alloy],[1.7,.014,.13,light],[1.46,.05,.18,alloy],[1.2,.025,.24,cable]]){
     mesh(cage,new T.TorusGeometry(r,w,10,96),m,0,y+d,0).rotation.x=Math.PI/2
   }
 }
 for(let i=0;i<16;i++){
   const a=i*Math.PI/8,x=Math.cos(a),z=Math.sin(a)
   if(z<.6)mesh(cage,new T.CylinderGeometry(.021,.021,3.3,8),alloy,x*1.76,0,z*1.76)
   tube(cage,[new T.Vector3(x*1.65,1.65,z*1.65),new T.Vector3(x*2.6,.9+Math.sin(i*3),z*2.6),new T.Vector3(x*4.6,3.7,z*4.6)],.012)
 }
 const jewel=new T.Group()
 cage.add(jewel)
 const stone=new T.OctahedronGeometry(.12)
 for(let i=0;i<410;i++){
   const a=i*2.4,r=.87+.16*Math.sin(i*32),p=i*.36
   const m=mesh(jewel,stone,i%13===0?light:alloy,r*Math.cos(a),r*Math.sin(a),.23*Math.sin(p))
   m.rotation.set(i,p,a)
   m.scale.set(.5+Math.sin(i)**2,1.6,.82)
 }
 const grate=new T.ShaderMaterial({side:T.DoubleSide,
 vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec2 v;void main(){
 vec2 p=v-.5;float d=length(p);if(d<.125||d>.48)discard;
 float h=length(fract(v*85.)-.5);if(h<.34)discard;
 vec3 tint=mix(vec3(.07,.05,.13),vec3(.16,.38,.32),v.x);
 gl_FragColor=vec4(tint*(.38+(1.-smoothstep(.34,.41,h))*.7+exp(-110.*abs(d-.14))),1.);
 }`})
 mesh(cage,new T.PlaneGeometry(12,12),grate,0,-2.05,0).rotation.x=-Math.PI/2
 const threads=new T.Group()
 scene.add(threads)
 for(const side of [-1,1]){
   tube(threads,Array.from({length:65},(_,i)=>{
     const u=i/64
     return new T.Vector3(side*.34*Math.cos(u*6.28),.6+u*4,side*.2*Math.sin(u*6.28))
   }),.012,new T.MeshBasicMaterial({color:side===1?0x548d85:0x776891}))
 }
 const geo=new T.BufferGeometry()
 const xyz=[]
 for(let i=0;i<1700;i++)xyz.push(4*Math.sin(i*7.3),8*Math.cos(i*1.15),3*Math.sin(i*3.7))
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 const dust=new T.Points(geo,new T.PointsMaterial({size:.016,color:0x76ffcc,transparent:true,blending:T.AdditiveBlending}))
 scene.add(dust)
 return t=>{
   if(t<=17.4||t>=25.4)return
   const step=T.MathUtils.smoothstep
   camera.aspect=innerWidth/innerHeight
   camera.position.z=Math.max(7.5,4.3/camera.aspect)
   camera.updateProjectionMatrix()
   const k=camera.position.z/7.5
   cage.position.y=sample([[17.4,-7],[18.15,-3.2],[19.12,0],[19.48,.08],[20.6,2.45],[22.65,10]],t)
   cage.rotation.y=.42*(t-19)
   cage.rotation.z=.07*Math.sin(t*2)
   jewel.rotation.set(.39,t*1.7,t*.6)
   threads.visible=t>=20.6
   threads.scale.set(k*Math.min(1,camera.aspect*1.7),k,k)
   threads.position.y=k*1.082*(-5.4*(1-step(t,20.6,23.15))+6*step(t,23.85,25.4))
   dust.rotation.y=t*.25
   dust.position.y=cage.position.y*.76
   dust.material.opacity=step(t,17.4,19)*(1-step(t,23.4,25.4))*.75
   renderer.clearDepth()
   renderer.render(scene,camera)
 }
}
