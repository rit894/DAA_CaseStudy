import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// A cut marquise with a raised crown, a recessed pavilion and a pointed tip.
function cut(){
  const outline=[[0,0],[.19,.19],[.245,.56],[.16,.82],[0,1],[-.16,.82],[-.245,.56],[-.19,.19]]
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
  const colors=[]
  function append(g,hue){
    const color=new T.Color(hue)
    for(let i=0;i<g.attributes.position.count;i++)colors.push(color.r,color.g,color.b)
    pieces.push(g)
  }
  const palette=[0xb9dbff,0xf9aee2,0xa77ee3,0x70dfeb,0xf8ceec]
  // Independent rosettes and chips suspended in two discontinuous banks.
  for(let i=0;i<35;i++){
    const y=-.32-i*.315
    const a=i*1.27+rand()*.45
    const r=1.22+.52*rand()
    const center=new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r)
    const size=.115+.26*rand()**2
    const orientation=new T.Matrix4().makeRotationFromEuler(new T.Euler(rand()-.5,Math.cos(a)*.96,a))
    orientation.scale(new T.Vector3(size,size,size)).setPosition(center)
    const hue=palette[i%5]
    for(let j=0;j<13;j++){
      const k=j<8?1:.61
      append(template.clone().scale(k,k,k).rotateX(j<8?.04+rand()*.19:.57).rotateZ(j*2.4)
        .applyMatrix4(orientation),j%4?hue:0xf4eafa)
    }
    append(quartz.clone().scale(.19,.19,.25).translate(0,0,.17).applyMatrix4(orientation),0xe7faff)
    for(let j=0;j<34;j++){
      const s=.008+.044*rand()**3
      const spread=.19+.49*rand()
      append(quartz.clone().scale(s,s*1.4,s).rotateZ(rand()*6).translate(
        center.x+spread*(rand()-.5),y+(rand()-.5)*1.06,center.z+spread*(rand()-.5)),hue)
    }
  }
  const geo=mergeGeometries(pieces)
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const material=new T.ShaderMaterial({
    vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      varying vec3 tint,N,V;
      void main(){
        tint=color; N=normalMatrix*normal;
        vec4 p=modelViewMatrix*vec4(position,1.);
        V=-p.xyz; gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 tint,N,V;
      void main(){
        vec3 n=normalize(N),v=normalize(V);
        vec3 r=reflect(-v,n);
        float edge=pow(1.-abs(dot(n,v)),2.);
        float flare=exp(-17.*abs(r.y+.37*r.x-.4))+exp(-22.*abs(r.x-.51*r.z));
        vec3 prism=.5+.5*cos(7.*r.z+vec3(0.,2.,4.));
        vec3 c=tint*(.07+.5*edge+.22*prism)+flare*vec3(.92,1.,1.1);
        gl_FragColor=vec4(c,clamp(.23+.42*edge+.58*flare,.2,.95));
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(geo,material)
  root.add(mesh)
  return mesh
}
