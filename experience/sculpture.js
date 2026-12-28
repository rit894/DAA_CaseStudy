import {garden} from './crystals.js'
import {bone,opal} from './opal.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {createPanel} from '../gallery/panel.js'

export const chapters=[
  ['The puzzle','Pair each tree with one tent in a neighboring square.'],
  ['Placement rules','Tents cannot touch, even diagonally. Match the row and column totals.'],
  ['Walkthrough','Try a placement, spot a conflict and undo the move.']
]
export function buildGallery(scene){
  const root=new T.Group(), sculpture=new T.Group()
  root.position.y=-22
  scene.add(root)
  root.add(sculpture)
  const crystal=opal()
  const templates=[0,1,2].map(bone)
  const bones=[]
  for(let i=0;i<32;i++){
    const g=templates[i%3].clone()
    const scale=.89+.13*Math.sin(i*.41)
    g.scale(scale,.92,scale).rotateY(.24*Math.sin(i*.34)).rotateZ(.10*Math.cos(i*.48))
    bones.push(g.translate(.16*Math.sin(i*.42),-i*.426,.21*Math.cos(i*.31)))
  }
  sculpture.add(new T.Mesh(mergeGeometries(bones),crystal))
  const crystals=garden(root)
  // Mount all panels once. Only the parent turns, with a matching vertical
  // camera move per angular step. No scroll-based visibility or scale changes.
  const spiral=new T.Group()
  root.add(spiral)
  const radius=2.78,pitch=1.18,spacing=1.48,first=2.75
  const panels=chapters.map(([title,subtitle],i)=>{
    const panel=createPanel({title,subtitle})
    const angle=i*spacing
    panel.group.position.set(radius*Math.sin(angle),-first-i*pitch,radius*Math.cos(angle))
    panel.group.rotation.set(0,angle,-.028,'YXZ')
    for(const layer of panel.group.children){
      if(layer.renderOrder===0)layer.visible=false
      if(layer.renderOrder===1){
        const mat=layer.material
        mat.side=T.DoubleSide
        mat.forceSinglePass=true
        mat.uniforms.glassColor={value:new T.Color([0x63829e,0x843855,0x397e72][i])}
        mat.fragmentShader='uniform vec3 glassColor;\n'+mat.fragmentShader.replace(
          'gl_FragColor = vec4(baseCol, alpha);',`
          float haze=.5+.5*sin(4.*vLocalPos.y+3.*vLocalPos.x+uPhase+uTime*.25);
          vec3 film=mix(baseCol,glassColor,.25+.18*haze);
          gl_FragColor=vec4(film,alpha*.72);
        `)
      }
    }
    spiral.add(panel.group)
    return panel
  })
  const sparks=[],colors=[]
  let seed=557
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  for(let i=0;i<6300;i++){
    const t=rand()*14,a=t*2.1+rand()**3*4+i%2*Math.PI
    const r=.52+rand()**2*1.28
    sparks.push(Math.cos(a)*r,-t,Math.sin(a)*r)
    colors.push(...new T.Color([0xe683bf,0x815bd3,0x4ab8ce,0xe6acca][Math.floor(t*1.6+rand())%4]).toArray())
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(sparks,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const dust=new T.Points(geo,new T.ShaderMaterial({
    vertexColors:true, transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 hue;
      void main(){
        hue=color;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        float s=fract(abs(position.x*132.));
        gl_PointSize=(7.+49.*pow(s,5.))/max(1.,-mv.z);
      }`,
    fragmentShader:`
      varying vec3 hue;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float r=length(q);
        gl_FragColor=vec4(hue*(.45+1.5*max(0.,-q.y)),.76*(1.-smoothstep(.28,.5,r)));
        #include <colorspace_fragment>
      }`
  }))
  root.add(dust)
  return (q,camera,time,solo,drag,pointer)=>{
    root.visible=q>0
    if(!root.visible)return
    const enter=Math.min(1,q)
    // Match both angular and vertical velocity at the first card.
    const joinHeight=.94
    const approach=1-(1-enter)**3
    const descent=approach+pitch/(joinHeight+first)*enter*enter*(enter-1)
    const rotation=enter*(1.25+enter*((.75-1/.68)+enter*(1/.68-1)))
    const startZ=camera.position.z
    // Move the crown to the underside of the ring over the first part of the
    // descent. The first glass panel already occupies the space below it.
    const join=T.MathUtils.smoothstep(q,0,.21)
    const gap=T.MathUtils.lerp(startZ*.35,joinHeight,join)
    root.position.y=-16-gap
    const orbit=q<1 ? -.68*(1-rotation) : q-1
    camera.position.y-=(joinHeight+first)*descent+Math.max(0,orbit)*pitch
    camera.position.z=T.MathUtils.lerp(startZ,Math.max(8.85,radius+5.9/camera.aspect),approach)
    camera.position.x+=pointer*.25*approach
    const yaw=-spacing*orbit
    sculpture.rotation.y=.6+yaw*.48+drag+.038*Math.sin(time*.43)
    crystals.rotation.y=yaw*.76+drag+time*.025
    crystals.position.y=.038*Math.sin(time*.63)
    dust.visible=!solo
    dust.rotation.y=crystals.rotation.y
    spiral.visible=!solo
    spiral.rotation.y=yaw
    panels.forEach(({group,update},i)=>{
      const a=spacing*(i-orbit)
      // Tip the faces slightly inward so the neighbor reads in perspective.
      group.rotation.y=spacing*i-.56*Math.sin(a)-.085
      group.renderOrder=100+Math.round(Math.cos(a)*40)
      update({time,focus:Math.max(0,Math.cos(a)),hover:0})
    })
  }
}
