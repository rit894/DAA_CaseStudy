import {twist} from './rails.js'
import * as T from 'three'

// Stable seeds let a presenter retrace the same clouds in either direction.
export function createPassage(scene, time) {
  const count = innerWidth < 680 ? 18000 : 42000
  let seed = 37
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(
    Float32Array.from({length: count * 3}, random), 3))
  const uniforms = {veilAlpha:{value:1},time, progress:{value:0}, pixels:{value:1}}
  const material = new T.ShaderMaterial({
    uniforms, transparent:true, blending:T.AdditiveBlending, depthWrite:false,
    vertexShader:`
      uniform float time, progress, pixels, veilAlpha;
      varying vec3 hue;
      varying float brightness;
      void main(){
        float p=progress;
        float u=position.x;
        float a=position.y*6.283185;
        float seed=fract(position.z*137.);
        // A vertical column of particles anchored in world space.
        float twist=a+u*16.+time*.055;
        float fold=sin(3.*a+u*17.);
        float spread=pow(position.z,3.);
        float r=2.9+.9*sin(u*26.)+.35*fold+spread*3.;
        vec3 cloud=vec3(r*cos(twist),5.-u*29.,r*sin(twist));
        cloud.x+=.55*sin(u*13.);
        cloud.y+=.8*sin(twist*2.+u*14.);
        vec4 mv=modelViewMatrix*vec4(cloud,1.);
        float d=max(.01,-mv.z);
        float focus=abs(d-9.)*.08;
        float sparkle=pow(seed,10.);
        float extent=(.026+.075*sparkle+.034*focus);
        gl_PointSize=clamp(pixels*extent/d,1.,42.);
        gl_Position=projectionMatrix*mv;
        hue=mix(vec3(.22,.96,.83),vec3(.74,.4,1.),.5+.5*sin(twist+u*7.));
        hue=mix(hue,vec3(1.,.8,.47),smoothstep(.88,.99,fract(seed*13.)));
        brightness=veilAlpha*smoothstep(.03,.33,p)*smoothstep(.4,3.,d)
          *(.42+.72*sparkle)*(.7+.3*sin(time*1.4+seed*92.))
          *(1.-.68*smoothstep(.75,1.,p));
      }`,
    fragmentShader:`
      varying vec3 hue;
      varying float brightness;
      void main(){
        float r=length(gl_PointCoord*2.-1.);
        float core=1.-smoothstep(.0,.54,r);
        float glow=1.-smoothstep(.12,1.,r);
        gl_FragColor=vec4(hue,brightness*(core+.23*glow));
      }`
  })
  const veil=new T.Points(geometry,material)
  veil.frustumCulled=false
  scene.add(veil)
  return (progress, pixels, hidden=false,alpha=1)=>{
    uniforms.veilAlpha.value=alpha
    veil.visible=alpha>0 && !hidden && progress>.18
    uniforms.progress.value=progress
    uniforms.pixels.value=pixels
  }
}

export function pose(p, aspect) {
  const step=(a,b)=>T.MathUtils.smoothstep(p,a,b)
  const start=Math.max(7.9,4.9/aspect)
  // Positive camera Z keeps the lens on the front side of the disc.
  // Both descend along Y. The disc leads slightly as the camera follows.
  const descent=step(0,1)
  const cameraY=-16*descent
  const z=start+4.4*step(0,.65)
  // Move the disc from the upper third to just above center before revealing the question.
  const screenY=.345+.12*step(0,.76)
  const height=2*z*Math.tan(T.MathUtils.degToRad(17.5))
  return {
    z, cameraY,
    // The last half-turn has its own beat, with the rim in profile at 77%.
    angle:twist*(2*step(.02,.65)+step(.64,.90)),
    x:.14*Math.sin(descent*Math.PI*2),
    y:cameraY+(.5-screenY)*height,
    reveal:step(.90,1)
  }
}
