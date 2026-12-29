import {glass} from './glass.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// A cut marquise with a raised crown, a recessed pavilion and a pointed tip.
function cut(){
  const outline=[[0,0],[.26,.19],[.265,.56],[.16,.82],[0,1],[-.16,.82],[-.265,.56],[-.26,.19]]
  const vertices=[]
  const edge=i=>{
    const [x,y]=outline[i%8]
    return [x,y,.39*y*y]
  }
  const crown=i=>{
    const [x,y]=outline[i%8]
    return [.48*x,.23+.55*y,.125+.24*y]
  }
  for(let i=0;i<8;i++){
    const a=edge(i),b=edge(i+1),c=crown(i),d=crown(i+1)
    vertices.push(...a,...b,...c,...b,...d,...c,...c,...d,0,.51,.305,...b,...a,0,.51,-.06)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.computeVertexNormals()
  return g
}

export function garden(root){
  let seed=291
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const template=cut(),pieces=[]
  const quartz=new T.IcosahedronGeometry(1)
  quartz.deleteAttribute('uv')
  const colors=[], hinges=[], pivots=[]
  function append(g,hue,pivot,axis,delay=0){
    const color=new T.Color(hue)
    for(let i=0;i<g.attributes.position.count;i++){
      colors.push(color.r,color.g,color.b)
      hinges.push(axis?.x??0,axis?.y??0,axis?.z??0,delay)
      pivots.push(pivot?.x??0,pivot?.y??0,pivot?.z??0)
    }
    pieces.push(g)
  }
  const palette=[0x83dfff,0xff83ce,0xaf82ff,0x55ffe8,0xffb9aa]
  // Independent rosettes and chips suspended in two discontinuous banks.
  const originalCount=35, extraCount=23
  const gaps=new Set([3,6,8,11,14,16,17,19,22,24,27,30,32,33,37,39,40,43,45,46,49,51,52,54,55,57])
  for(let i=0;i<originalCount+extraCount;i++){
    const outer=i>=originalCount
    const level=outer?(i-originalCount+.5)*(originalCount-1)/extraCount:i
    const y=-.32-level*.315
    const a=level*1.27+rand()*.45+(outer?Math.PI*.68:0)
    const r=outer?1.96+.25*rand():1.5+.41*rand()
    const center=new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r)
    // Keep the outer ring light and leave room between the larger inner blooms.
    const variation=rand()**2
    const size=outer ? .24+.18*variation : .32+.29*variation
    const orientation=new T.Matrix4().makeRotationFromEuler(new T.Euler(rand()-.5,Math.cos(a)*.73,a))
    orientation.scale(new T.Vector3(size,size,size)).setPosition(center)
    const hue=palette[i%5]
    const chips=outer?12:34
    // Advance the original random sequence even at gaps so neighboring blooms stay put.
    if(gaps.has(i)){
      for(let j=0;j<8+6*chips;j++)rand()
      continue
    }
    for(let j=0;j<15;j++){
      const inner=j>=8
      const k=inner?.67:1
      const angle=inner?(j-8)*Math.PI*2/7+.26:j*Math.PI/4
      const axis=new T.Vector3(Math.cos(angle),Math.sin(angle),0).transformDirection(orientation)
      const tilt=inner?.23:-.24+rand()*.13
      append(template.clone().scale(k*1.12,k,k).rotateX(tilt).rotateZ(angle)
        .applyMatrix4(orientation),inner?0xbadfff:hue,center,axis,(inner?.42:0)+.1*Math.sin(j+i))
    }
    append(quartz.clone().scale(.32,.32,.13).applyMatrix4(orientation),hue)
    append(quartz.clone().scale(.25,.25,.25).translate(0,0,.17).applyMatrix4(orientation),0xffd786)
    for(let j=0;j<chips;j++){
      const s=.008+.044*rand()**3
      const spread=.19+.49*rand()
      append(quartz.clone().scale(s,s*1.4,s).rotateZ(rand()*6).translate(
        center.x+spread*(rand()-.5),y+(rand()-.5)*1.06,center.z+spread*(rand()-.5)),hue)
    }
    // Two loose sprays of tapered crystal shards just beyond the petal tips.
    const savedSeed=seed
    for(let j=0;j<(outer?30:36);j++){
      const angle=a+(j%2)*Math.PI+.92*(rand()-.5)
      const reach=size*(.9+.85*rand())
      const width=.012+.029*rand()**2
      append(quartz.clone().scale(width,width*(1.3+rand()*1.8),width*.8)
        .rotateX(rand()-.5).rotateZ(angle-Math.PI/2)
        .translate(center.x+reach*Math.cos(angle),y+reach*Math.sin(angle),center.z+.42*(rand()-.5)),
        j%4?hue:0xdafaff)
    }
    seed=savedSeed
  }
  const geo=mergeGeometries(pieces)
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('hinge',new T.Float32BufferAttribute(hinges,4))
  geo.setAttribute('pivot',new T.Float32BufferAttribute(pivots,3))
  const material=new T.ShaderMaterial({
    uniforms:{bloomDepth:{value:0}},
    vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      varying vec3 tint,N,V;
      attribute vec4 hinge;
      attribute vec3 pivot;
      uniform float bloomDepth;
      vec3 rotatePetal(vec3 v, vec3 axis,float angle){
        return v*cos(angle)+cross(axis,v)*sin(angle)+axis*dot(axis,v)*(1.-cos(angle));
      }
      void main(){
        float progress=smoothstep(-2.55,-.32,bloomDepth+pivot.y-hinge.w);
        float angle=(1.-progress)*.92*dot(hinge.xyz,hinge.xyz);
        vec3 pos=pivot+rotatePetal(position-pivot,hinge.xyz,angle);
        tint=color; N=normalMatrix*rotatePetal(normal,hinge.xyz,angle);
        vec4 p=modelViewMatrix*vec4(pos,1.);
        V=-p.xyz; gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 tint,N,V;
      ${glass}
      void main(){
        gl_FragColor=glassSurface(normalize(N),normalize(V),tint,1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(geo,material)
  root.add(mesh)
  return mesh
}
