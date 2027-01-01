import {pendantPose} from './crossing.js'
import * as T from 'three'
import {sample} from './timeline.js'

// Travel in world coordinates. The lens pulls back as the last panel passes.
const path=[[17.25,0],[17.7,1.36],[18.22,4.98],[18.86,6.19],[19.42,7.04],[20,8.1],[20.8,10.33],[21.65,13.45],[22.7,18]]
export function drop(t,aspect){
 const portrait=T.MathUtils.smoothstep(1-aspect,.08,.52)
 return sample(path,t)*(1-portrait*1.4/6.75)
}
export function depth(t,aspect){
 const start=Math.max(8.4,2.88+5.87/aspect)
 const end=Math.max(10.05,6.35/aspect)
 return T.MathUtils.lerp(start,end,T.MathUtils.smootherstep(t,17.28,19.42))
}
export function descent(renderer,socket){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,60)
 const cage=new T.Group()
 socket.add(cage)
 const alloy=new T.MeshStandardMaterial({color:0x9aa8ba,metalness:.72,roughness:.26})
 const light=new T.MeshBasicMaterial({color:0xcafff5})
 const cable=new T.MeshStandardMaterial({color:0x557486,metalness:.6,transparent:true,depthWrite:false})
 function mesh(parent,geometry,material,x,y,z){
   const m=new T.Mesh(geometry,material)
   parent.add(m)
   m.position.set(x,y,z)
   return m
 }
 function tube(parent,points,r,mat=cable){
   mesh(parent,new T.TubeGeometry(new T.CatmullRomCurve3(points),60,r,6),mat,0,0,0)
 }
 cage.add(new T.HemisphereLight(0xd6ffff,0x69429e,.72))
 for(const [x,y,z,c] of [[3,1,2,0xbbfff9],[-2,-1,1,0x985cff],[0,2,-2,0xffffff]]){
   const lamp=new T.PointLight(c,16)
   cage.add(lamp)
   lamp.position.set(x,y,z)
 }
 const mantle=new T.MeshStandardMaterial({color:0x172032,metalness:.83,roughness:.36})
 mesh(cage,new T.CylinderGeometry(1.04,1.83,.62,72),mantle,0,2.01,0)
 for(const [y,r,h] of [[1.72,1.84,.12],[1.94,1.62,.045],[2.25,1.19,.035],[2.34,1.1,.08],[-1.76,1.87,.17]]){
   mesh(cage,new T.CylinderGeometry(r,r,h,80),alloy,0,y,0)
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
 // Batch the facets so the ring can turn without hundreds of mesh submissions.
 const stone=new T.OctahedronGeometry(1)
 const facets=new T.InstancedMesh(stone,new T.MeshStandardMaterial({
   flatShading:true,metalness:.55,roughness:.14
 }),720)
 const part=new T.Object3D()
 for(let i=0;i<facets.count;i++){
   const a=i*2.39996,p=i*.713,r=.81+.21*Math.cos(p)
   part.position.set(r*Math.cos(a),1.08*r*Math.sin(a),.22*Math.sin(p))
   part.rotation.set(i,p,a)
   const size=.025+.08*Math.sin(i*71)**2
   part.scale.set(size,size*1.55,size*.85)
   part.updateMatrix()
   facets.setMatrixAt(i,part.matrix)
   facets.setColorAt(i,new T.Color([0xc6f6ff,0xdacaff,0x8198ab,0xffffff][i%4]))
 }
 jewel.add(facets)
 // Recessed ribs and a stepped metal deck give the chamber a near and far wall.
 const wall=mantle.clone()
 wall.transparent=true
 const ribs=new T.InstancedMesh(new T.BoxGeometry(.36,5.8,.42),wall,22)
 for(let i=0;i<22;i++){
   const a=i*Math.PI/21
   part.position.set(5.6*Math.cos(a),.76,-5.2*Math.sin(a))
   part.rotation.set(0,a,.12*Math.cos(a))
   part.scale.set(1,1,1)
   part.updateMatrix()
   ribs.setMatrixAt(i,part.matrix)
 }
 cage.add(ribs)
 for(let j=0;j<5;j++){
   const r=2.12+j*.36
   mesh(cage,new T.CylinderGeometry(r,r+.09,.085,80),j%2?alloy:mantle,0,-1.83-j*.085,0)
 }
 // Broken slabs catch the changing light just above the waterline.
 const debris=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),mantle,165)
 for(let i=0;i<debris.count;i++){
   const a=i*2.39996,r=2.05+2.12*Math.abs(Math.sin(i*57))
   part.position.set(Math.sin(a)*r,-1.94+.13*Math.cos(i*3),Math.cos(a)*r)
   part.scale.set(.12+.38*Math.abs(Math.sin(i)),.04+.13*Math.abs(Math.sin(a)),.32)
   part.rotation.set(.25*Math.sin(i),i,.34*Math.cos(i))
   part.updateMatrix()
   debris.setMatrixAt(i,part.matrix)
 }
 cage.add(debris)
 const glints=new T.BufferGeometry()
 const coords=[]
 for(let i=0;i<facets.count;i++){
   part.matrix.fromArray(facets.instanceMatrix.array,i*16)
   coords.push(...new T.Vector3().setFromMatrixPosition(part.matrix).toArray())
 }
 glints.setAttribute('position',new T.Float32BufferAttribute(coords,3))
 const sparks=new T.Points(glints,new T.ShaderMaterial({
   uniforms:{time:{value:0},color:{value:new T.Color()}},transparent:true,depthWrite:false,
   blending:T.AdditiveBlending,
   vertexShader:`uniform float time;varying float glow;
   void main(){
    glow=pow(max(0.,sin(dot(position,vec3(52.,71.,22.))+time*8.)),15.);
    gl_PointSize=1.+glow*5.;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position*1.09,1.);
   }`,
   fragmentShader:`uniform vec3 color;varying float glow;
   void main(){
    vec2 p=gl_PointCoord-.5;
    gl_FragColor=vec4(color,glow*exp(-12.*dot(p,p)));
   }`
 }))
 jewel.add(sparks)
 const threads=new T.Group()
 scene.add(threads)
 for(const side of [-1,1]){
   tube(threads,Array.from({length:65},(_,i)=>{
     const u=i/64
     return new T.Vector3(side*.34*Math.cos(u*6.28),.6+u*4,side*.33*Math.sin(u*6.28))
   }),.012,new T.MeshBasicMaterial({color:side===1?0x548d85:0x776891}))
 }
 return (t,lens)=>{
   const step=T.MathUtils.smoothstep
   if(lens){
     cage.visible=t>15.5
     if(!cage.visible)return
     cage.rotation.y=.12*(t-19)
     cable.opacity=step(t,17.4,18.18)*.9
     wall.opacity=.48*step(t,17.8,18.96)
     const silver=step(t,18.48,19.08)
     const violet=step(t,19.37,19.79)*(1-step(t,19.91,20.32))
     const power=.025+.19*step(t,17.95,18.48)+silver*.78
     light.color.setRGB(.52*power,.84*power,power)
     let i=0
     for(const lamp of cage.children)if(lamp.isPointLight){
       lamp.color.setHex(i===0?0x00bbff:0x4056b8)
         .lerp(new T.Color(i===1?0xffe6db:0xe2faff),silver)
         .lerp(new T.Color(i===0?0xff0088:0x791eff),violet)
       lamp.intensity=power*(i===2?22:38)
       i++
     }
     sparks.material.uniforms.color.value.copy(light.color).multiplyScalar(1.8)
     sparks.material.uniforms.time.value=t
     cage.rotation.z=.013*Math.sin(t*2)
     jewel.rotation.set(.36*Math.sin(t*3),.38*Math.sin((t-19.4)*2.4),t*1.38)
     jewel.position.y=.65*(1-step(t,17.95,19.16))
     jewel.scale.setScalar(.65+.46*step(t,17.97,19.18))
     return
   }
   camera.aspect=innerWidth/innerHeight
   camera.position.z=8
   camera.updateProjectionMatrix()
   const pose=pendantPose(t,camera.aspect)
   const length=.45+step(t,20.98,21.63)
   threads.scale.set(pose.scale/.34,length,pose.scale/.34)
   threads.position.y=pose.y-.6*length
   threads.rotation.y=pose.angle
   renderer.clearDepth()
   renderer.render(scene,camera)
 }
}
