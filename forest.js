import * as T from './node_modules/three/build/three.module.js'
const renderer=new T.WebGLRenderer({alpha:true,antialias:true}), scene=new T.Scene(), camera=new T.PerspectiveCamera(38,1,.1,90)
const canvas=renderer.domElement
document.body.prepend(canvas)
scene.add(new T.HemisphereLight(0xcaffff,0x453451,1.5))
const sun=new T.DirectionalLight(0x87ffff,3)
sun.position.set(-4,6,-5);scene.add(sun)
let seed=46
const rand=()=> (seed=seed*16807%2147483647)/2147483647
function mesh(g,color,x,y,z,parent=scene,lit=true){
 const m=new T.Mesh(g,lit?new T.MeshStandardMaterial({color,flatShading:true}):new T.MeshBasicMaterial({color}))
 m.position.set(x,y,z);parent.add(m);return m
}
const cylinder=(a,b,h,n=8)=>new T.CylinderGeometry(a,b,h,n)
mesh(cylinder(4,3.8,.35,36),0x215754,0,-.19,0)
mesh(cylinder(3.82,2.6,1.3,24),0x102439,0,-1,0)
for(let i=0;i<60;i++){
 const a=i*2.4,h=.55+rand()*2.4
 mesh(new T.DodecahedronGeometry(.65),i%2?0x13334a:0x142b39,3.27*Math.cos(a),-.55-h*.38,3.27*Math.sin(a)).scale.y=h
}
function pine(x,z,h){
 mesh(cylinder(.035,.085,h),0x67462b,x,h/2,z)
 for(let j=0;j<5;j++){
 const g=cylinder(.01,h*(.22-.028*j),h*.44,10)
 const pos=g.attributes.position
 for(let k=0;k<pos.count;k++)if(pos.getY(k)<0)pos.setY(k,pos.getY(k)-h*.07*(k%2))
 mesh(g,[0x092e35,0x104449,0x14605b,0x248075,0x53a18b][j],x,h*(.36+j*.145),z)
 }
}
pine(0,0,1.85);pine(-2,0,1.35)
for(let i=0;i<18;i++){
 let a=Math.PI*(.94+i/16)
 pine(3.4*Math.cos(a),3.4*Math.sin(a),1+rand()*2.45)
}
for(let i=0;i<85;i++){
 const a=rand()*6.28,r=3+rand()*.9
 mesh(new T.DodecahedronGeometry(.05+rand()*.22),i%2?0x567877:0x284550,r*Math.cos(a),0,r*Math.sin(a))
}
function tent(x,z){
 const group=new T.Group();scene.add(group);group.position.set(x,.06,z)
 const s=new T.Shape();s.moveTo(-.48,0);s.lineTo(0,.78);s.lineTo(.48,0);s.closePath()
 mesh(new T.ExtrudeGeometry(s,{depth:.86,bevelEnabled:false}),0xffaa39,0,0,-.43,group,false)
 mesh(new T.ShapeGeometry(s).scale(.52,.76,1),0x482426,0,0,.445,group,false)
 for(let d of [-1,1])mesh(new T.BoxGeometry(.055,1.01,.99),0xffdd85,d*.24,.39,0,group,false).rotation.z=d*.55
 const lamp=new T.PointLight(0xff9332,4,2.6);lamp.position.set(0,.62,.56);group.add(lamp)
 return group
}
const home=tent(-2,1),candidate=tent(0,0);candidate.visible=false
const grid=new T.GridHelper(5,5,0x87ffed,0x87ffed);grid.position.y=.025;scene.add(grid)
const tiles=[[-1,0],[0,-1],[1,0]].map(([x,z])=>mesh(new T.BoxGeometry(.88,.05,.88),0x58ecd2,x,.04,z,scene,false))
let selected=-1
window.showMove=i=>{
 selected=i;candidate.position.set(tiles[i].position.x,.08,tiles[i].position.z)
 candidate.visible=i>0
}
const dust=[]
for(let i=0;i<4800;i++){
 const a=rand()*6.28,r=4.65+rand()**3*1.3
 dust.push(i<3000?new T.Vector3(r*Math.cos(a),.6*Math.sin(a*2)+rand()**4*.7,r*Math.sin(a)):new T.Vector3(rand()*34-17,rand()*20-10,rand()*28-20))
}
const orbit=new T.Points(new T.BufferGeometry().setFromPoints(dust),new T.PointsMaterial({color:0xffd281,size:.032,transparent:true,blending:T.AdditiveBlending}))
scene.add(orbit)
const ray=new T.Raycaster(),pointer=new T.Vector2()
let yaw=.42,target=.42,down=null
function pick(e){
 pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
 ray.setFromCamera(pointer,camera)
 return ray.intersectObjects(current()?tiles:[home],true)[0]?.object
}
canvas.onpointerdown=e=>{down=[e.clientX,target];canvas.setPointerCapture(e.pointerId)}
canvas.onpointermove=e=>{
 if(down&&!current())target=down[1]-(e.clientX-down[0])*.008
 canvas.style.cursor=pick(e)?'pointer':down?'grabbing':'grab'
}
canvas.onpointercancel=()=>down=null
canvas.onpointerup=e=>{
 if(down&&Math.abs(e.clientX-down[0])<6){
 const hit=pick(e)
 if(hit)current()?choose(tiles.indexOf(hit)):go(1)
 }
 down=null
}
function resize(){
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setSize(innerWidth,innerHeight)
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
}
resize();addEventListener('resize',resize)
let t=0,last=0
renderer.setAnimationLoop(now=>{
 if(!paused)t+=Math.min(now-last,50)*.001
 last=now
 const mobile=innerWidth<=750,p=paused?current():scrollY/chapters[0].offsetHeight,u=Math.min(1,p)
 yaw+=(target-yaw)*(paused?1:.14)
 const a=(yaw+Math.sin(t*.4)*.11+(paused?0:pointer.x*.085))*(1-u)
 const r=(mobile?30:16)-u*(mobile?9:5)
 const elev=.43+u*.99+(paused?0:pointer.y*.04*(1-u))
 camera.position.set(r*Math.cos(elev)*Math.sin(a),r*Math.sin(elev),r*Math.cos(elev)*Math.cos(a))
 camera.lookAt(0,.45*(1-u),0)
 camera.setViewOffset(innerWidth,innerHeight,mobile?0:-innerWidth*.18,mobile?-innerHeight*.115:0,innerWidth,innerHeight)
 orbit.rotation.y=t*.16;orbit.material.opacity=1-u*.9
 grid.visible=u>.45;grid.material.transparent=true;grid.material.opacity=u*.6
 home.scale.setScalar(1.55-.55*u)
 tiles.forEach((m,i)=>{
 m.visible=u>.65
 m.material.color.set(i===selected?(i?0xb8ff67:0xff5040):0x50dfce)
 m.material.transparent=true;m.material.opacity=i===selected?1:.58+.2*Math.sin(t*3+i)
 })
 renderer.render(scene,camera)
})
