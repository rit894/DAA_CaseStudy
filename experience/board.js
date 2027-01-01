import * as T from 'three'
import {TextGeometry} from 'three/addons/geometries/TextGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {examples,trace} from './beams.mjs'

const shots=examples.map(trace)
const pitch=.176
const point=([x,y])=>new T.Vector3((x-2)*pitch,(2-y)*pitch,.054)

// Attach to the original slab so the grid and ray follow the spiral in both directions.
export function mountBoard(panel,font){
 const board=new T.Object3D()
 board.renderOrder=6
 panel.add(board)
 board.position.set(.79,0,.19)
 board.rotation.x=-.19
 function mesh(geo,color,order,opacity=1){
   const m=new T.Mesh(geo,new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false}))
   m.renderOrder=order
   board.add(m)
   return m
 }
 const tiles=[],ports=[],labels=[]
 for(let i=0;i<5;i++){
   for(let j=0;j<5;j++){
     const v=point([i,j])
     tiles.push(new T.BoxGeometry(.166,.166,.032).translate(v.x,v.y,0))
   }
   for(const [side,x,y] of [['T',i,-1],['B',i,5],['L',-1,i],['R',5,i]]){
     const v=point([x,y])
     ports.push(new T.TorusGeometry(.027,.007,6,20).translate(v.x,v.y,.026))
     const label=new TextGeometry(side+(i+1),{font,size:.051,depth:.003,curveSegments:3})
     labels.push(label.center().translate(v.x+(x<0?-.108:x>4?.108:0),v.y+(y<0?.093:y>4?-.093:0),.03))
   }
 }
 mesh(new T.BoxGeometry(.9,.9,.02),0x347386,6)
 mesh(mergeGeometries(tiles),0x092032,7)
 mesh(mergeGeometries(ports),0x75ffff,8)
 mesh(mergeGeometries(labels),0xe3ffff,8)
 const balls=Array.from({length:3},()=>{
   const ball=new T.Mesh(new T.SphereGeometry(.069,24,16),null)
   ball.renderOrder=12
   board.add(ball)
   ball.material=new T.ShaderMaterial({transparent:true,depthWrite:false,
     vertexShader:`varying vec3 n;void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
     fragmentShader:`varying vec3 n;void main(){
       vec3 v=normalize(n);
       float s=max(0.,dot(v,normalize(vec3(-.5,.65,.7))));
       vec3 c=vec3(1.,.48,.06)*(.42+s+.74*pow(1.-abs(v.z),2.))+vec3(pow(s,24.));
       gl_FragColor=vec4(c,1.);
     }`})
   return ball
 })
 const segments=Array.from({length:6},()=>[mesh(new T.BoxGeometry(1,.052,.01),0x00ffff,9,.32),mesh(new T.BoxGeometry(1,.017,.01),0xbfffff,10)])
 const tip=mesh(new T.SphereGeometry(.032,16,12),0xffffff,13)
 return (index,fraction)=>{
   const shot=shots[index],path=shot.path
   balls.forEach((b,i)=>b.position.copy(point(examples[index].balls[i])))
   const progress=fraction*(path.length-1)
   tip.position.copy(point(path[0]))
   segments.forEach((pair,i)=>{
     const part=T.MathUtils.clamp(progress-i,0,1)
     for(const m of pair)m.visible=part>0&&i<path.length-1
     if(!pair[0].visible)return
     const a=point(path[i]),b=point(path[i+1])
     tip.position.lerpVectors(a,b,part)
     for(const m of pair){
       m.position.lerpVectors(a,tip.position,.5)
       m.rotation.z=Math.atan2(b.y-a.y,b.x-a.x)
       m.scale.x=a.distanceTo(tip.position)
       m.material.color.set(i>0&&shot.outcome==='Reflection'&&i>=path.length/2-.5?0xff9d38:0x87ffff)
     }
   })
   return shot.outcome
 }
}
