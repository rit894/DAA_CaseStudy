import * as T from 'three'

// A separate depth pass keeps the suspended facets clear of the gallery stencil.
export function chamber(renderer,frame){
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(48,1,.1,50)
  camera.position.z=8
  const halo=new T.Group()
  scene.add(halo)
  const glass=new T.MeshNormalMaterial({transparent:true,flatShading:true,depthWrite:false,blending:T.AdditiveBlending})
  const wire=new T.LineBasicMaterial({color:0xa6ffff,transparent:true,depthWrite:false})
  const gem=new T.OctahedronGeometry(1),edges=new T.EdgesGeometry(gem)
  for(let i=0;i<46;i++){
    const shard=new T.Mesh(gem,glass)
    shard.add(new T.LineSegments(edges,wire))
    const s=.035+.09*(1+Math.sin(i*7.2))
    shard.scale.set(s,s*(2+Math.cos(i)),s)
    halo.add(shard)
  }
  const orbit=new T.LineBasicMaterial({color:0x9adfff,transparent:true,depthWrite:false})
  for(let i=0;i<3;i++){
    const path=new T.EllipseCurve(0,0,4+i*.24,3.8+i*.24).getPoints(180)
    const line=new T.Line(new T.BufferGeometry().setFromPoints(path),orbit)
    line.rotation.set(.25*i,.35,i*.8)
    scene.add(line)
  }
  const points=[]
  for(let i=0;i<1300;i++)points.push(14*Math.sin(i*17),9*Math.cos(i*3.31),-15+22*((i*.618034)%1))
  const dust=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3)),
    new T.PointsMaterial({color:0xbafffa,size:.025,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  scene.add(dust)
  const step=T.MathUtils.smoothstep
  return (t,paused)=>{
    const show=step(t,18.35,20.1)*(1-step(t,21,22.2))
    frame.hidden=show===0
    frame.inert=show<.97
    if(show){
      frame.style.opacity=show
      frame.style.transform=paused?'none':'perspective(1100px) translateY('+((1-show)*(t<21?55:-55))+'vh) rotateX('+((1-show)*32)+'deg) scale('+(.76+.24*show)+')'
    }
    if(t<=17.4||t>=24)return
    const fade=step(t,17.4,19.1)*(1-step(t,22,24))
    const flight=step(t,21,23.95)
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
    halo.scale.x=Math.min(1.65,camera.aspect)
    halo.children.forEach((m,i)=>{
      const a=i*2.4+t*.24,r=3.65+.55*Math.sin(i*41)
      m.position.set(r*Math.cos(a),r*Math.sin(a),.9*Math.cos(i*7)+6*flight)
      m.rotation.set(i+t*.42,i*.78,a+.85)
    })
    glass.opacity=.29*fade
    wire.opacity=.33*fade
    orbit.opacity=.19*fade
    dust.material.opacity=.85*fade
    dust.rotation.z=t*.14
    dust.position.set(0,4*step(t,17.4,20.4),13*flight)
    renderer.clearDepth()
    renderer.render(scene,camera)
  }
}
