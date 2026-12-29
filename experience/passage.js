import * as T from 'three'
import {sample} from './timeline.js'

export function createPassage(scene){
  const count=18500
  let seed=37
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(Float32Array.from({length:count*3},rand),3))
  const uniforms={progress:{value:0},pixels:{value:1}}
  const particles=new T.Points(geo,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float progress,pixels;
      varying vec3 hue;
      varying float alpha;
      void main(){
        float t=progress,u=position.x,a=position.y*6.283185,s=position.z;
        float seed=fract(s*131.);
        float diffuse=pow(s,3.);
        float theta=a+t*.38;
        float r=.7+3.55*t+diffuse*1.6;
        float y=-4.9+t*3.55+1.15*diffuse*(u-.5);
        if(u<.62){
          r*=.68+.34*sin(4.*a+u*9.+t*4.)+.28*diffuse;
          y+=u*8.6*t+sin(a*3.+t)*.36;
          theta+=u*2.6;
        }
        vec3 p=vec3(cos(theta)*r,y,sin(theta)*r*.69);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(pixels*(.009+.067*pow(seed,8.))/-mv.z,1.,23.);
        hue=mix(vec3(.49,.68,.17),vec3(.48,.78,.96),smoothstep(.35,.63,fract(a*.76+u*.5)));
        alpha=(.24+.62*seed)*t;
      }`,
    fragmentShader:`
      varying vec3 hue;
      varying float alpha;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float r=dot(q,q);
        if(r>1.)discard;
        vec3 c=hue*(.25+.45*r-.35*q.y)+vec3(exp(-18.*length(q+vec2(.2,.43))));
        gl_FragColor=vec4(c,alpha);
      }`
  }))
  particles.frustumCulled=false
  scene.add(particles)
  return (t,pixels,show)=>{
    particles.visible=show&&t>.85
    uniforms.progress.value=sample([[.85,0],[2,.45],[3.28,.91],[3.85,1]],t)
    uniforms.pixels.value=pixels
  }
}
