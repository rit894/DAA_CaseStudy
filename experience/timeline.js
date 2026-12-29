import {bubbleStream} from './bubbles.js'
import * as T from 'three'

// Keyframes in seconds from c1.mp4. Cubic easing with monotone slopes keeps
// the direction of short holds and changes of speed intact when reversed.
export function sample(keys,t){
  let i=0
  while(i+1<keys.length && t>keys[i+1][0])i++
  if(i===keys.length-1 || t<=keys[i][0])return keys[i][1]
  const slope=k=>(keys[k+1][1]-keys[k][1])/(keys[k+1][0]-keys[k][0])
  function tangent(k){
    if(k===0 || k===keys.length-1)return 0
    const a=slope(k-1),b=slope(k)
    return a*b<=0?0:2*a*b/(a+b)
  }
  const dt=keys[i+1][0]-keys[i][0],u=(t-keys[i][0])/dt
  return T.MathUtils.lerp(keys[i][1],keys[i+1][1],u*u*(3-2*u))+
    dt*u*(1-u)*((1-u)*tangent(i)-u*tangent(i+1))
}
export const duration=30
export const cuts=[0,4.5,5.65,8,9.8,11.9,13.7,15.5,17.4,23.4,26.4,duration]
export const smallTurn=[[0,0],[1,.24],[1.97,1.57],[2.94,3.14],[3.5,3.96],[3.85,4.71]]
export const largeTurn=[[3.67,4.09],[4.22,4.71],[4.52,5.02],[4.96,6.14],[5.25,6.46]]
export const firstWipe=[[3.62,-.22],[3.75,.09],[4,.58],[4.25,.73],[4.49,1.19]]
export const secondWipe=[[4.51,-.36],[4.78,.015],[5,.35],[5.25,.78],[5.69,1.36]]
export const galleryTrack=[[4.75,-.11],[5.25,-.036],[5.55,0],[5.95,.104],[6.94,.51],[7.94,.975],[8.28,1.09],[8.97,1.89],[9.45,2],[10,2.08],[10.9,2.22],[11.9,3],[12.16,3.05],[13.7,4],[13.96,4.05],[15.5,5],[15.76,5.05],[17.4,6]]

// Two sloped wipe planes divide one framebuffer into three depth regions.
export function compositor(renderer,sets){
  const maskScene=new T.Scene(), ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const mask=new T.ShaderMaterial({
    uniforms:{level:{value:0}},depthTest:false,depthWrite:false,colorWrite:false,
    stencilWrite:true,stencilFunc:T.AlwaysStencilFunc,stencilZPass:T.ReplaceStencilOp,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`uniform float level; varying vec2 v;
      void main(){if(v.y>level+.28*(v.x-.5))discard;gl_FragColor=vec4(1.);}`
  })
  maskScene.add(new T.Mesh(new T.PlaneGeometry(2,2),mask))
  const materials=sets.map(scene=>{
    const list=new Set()
    scene.traverse(o=>{
      if(!o.material)return
      for(const m of [].concat(o.material)){
        m.stencilWrite=true
        m.stencilFunc=T.EqualStencilFunc
        m.stencilWriteMask=0
        list.add(m)
      }
    })
    return list
  })
  // Crossfade in a soft moving band instead of cutting through the ring.
  const bubbles=bubbleStream(renderer)
  const size=renderer.getDrawingBufferSize(new T.Vector2())
  const targets=[0,1].map(()=>new T.WebGLRenderTarget(size.x,size.y,{
    stencilBuffer:true,colorSpace:T.SRGBColorSpace
  }))
  const blendScene=new T.Scene()
  const blend=new T.ShaderMaterial({
    depthWrite:false,depthTest:false,
    uniforms:{ring:{value:targets[0].texture},gallery:{value:targets[1].texture},level:{value:0}},
    vertexShader:mask.vertexShader,
    fragmentShader:`
      uniform sampler2D ring,gallery;
      uniform float level;
      varying vec2 v;
      void main(){
        float d=level+.28*(v.x-.5)-v.y;
        d+=.022*sin(v.x*15.+level*5.)+.012*sin(33.*v.x-4.*level);
        float fade=smoothstep(-.17,.17,d);
        vec4 color=mix(texture2D(ring,v),texture2D(gallery,v),fade);
        float mist=.075*exp(-86.*d*d);
        color.rgb+=mist*mix(vec3(.25,.11,.47),vec3(.07,.44,.5),v.x);
        color.a+=mist*(1.-color.a);
        gl_FragColor=color;
        #include <colorspace_fragment>
      }`
  })
  blendScene.add(new T.Mesh(new T.PlaneGeometry(2,2),blend))
  renderer.compile(blendScene,ortho)
  renderer.autoClear=false
  return (t,camera,prepare)=>{
    renderer.clear(true,true,true)
    const a=sample(firstWipe,t),b=sample(secondWipe,t)
    function draw(id,ref){
      const index=id===2?1:0
      prepare(id)
      for(const m of materials[index])m.stencilRef=ref
      renderer.render(sets[index],camera)
    }
    if(a<1.14){
      if(a>-.14){
        mask.stencilRef=1
        mask.uniforms.level.value=a
        renderer.render(maskScene,ortho)
        draw(1,1)
      }
      draw(0,0)
    }else if(b<=-.35)draw(1,0)
    else if(b>=1.35)draw(2,0)
    else{
      renderer.getDrawingBufferSize(size)
      targets.forEach((target,i)=>{
        target.setSize(size.x,size.y)
        renderer.setRenderTarget(target)
        renderer.clear(true,true,true)
        draw(i+1,0)
      })
      renderer.setRenderTarget(null)
      blend.uniforms.level.value=b
      renderer.render(blendScene,ortho)
    }
    bubbles(t,b)
  }
}
