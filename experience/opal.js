import {glass} from './glass.js'
import * as T from 'three'
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'

// Fuse the body, arch and processes as a single smooth surface per vertebra.
export function bone(variant){
  const n=38
  const volume=new MarchingCubes(n,new T.MeshBasicMaterial(),false,false,12000)
  volume.isolation=0
  const sq=x=>x*x
  const fuse=(a,b)=>Math.min(a,b)-sq(Math.max(0,.095-Math.abs(a-b)))/.38
  const w=.76+.055*variant
  for(let k=0;k<n;k++)for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=Math.abs(2*i/n-1),y=(2*j/n-1)*.52,z=2*k/n-1
    const body=Math.hypot(x/.41,(y+.02)/.193,(z+.34)/.298)-1
    let d=body*.23
    const limb=(ax,ay,az,bx,by,bz,r,s)=>{
      const u=bx-ax,v=by-ay,h=bz-az
      const t=Math.max(0,Math.min(1,((x-ax)*u+(y-ay)*v+(z-az)*h)/(u*u+v*v+h*h)))
      return Math.hypot(x-ax-t*u,y-ay-t*v,z-az-t*h)-r-t*(s-r)
    }
    d=fuse(d,limb(.25,0,-.22,.32,0,.19,.125,.112))
    d=fuse(d,limb(.30,.02,.18,0,.06,.33,.104,.113))
    d=fuse(d,limb(.28,.01,.06,w-.09,.13,.23,.094,.054))
    d=fuse(d,limb(.30,-.115,.08,.38,.145,.13,.072,.081))
    d=fuse(d,limb(0,.035,.32,.015,-.16-.03*variant,.76,.104,.066))
    const grain=.009*Math.sin(23*x+variant)*Math.cos(26*y+z*13)+.006*Math.cos(33*z+12*x)
    volume.field[i+n*(j+n*k)]=grain-d
  }
  volume.update()
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(volume.geometry.attributes.position.array.slice(0,volume.count*3),3))
  g.scale(1,.52,1)
  const smooth=mergeVertices(g)
  smooth.computeVertexNormals()
  volume.material.dispose()
  volume.geometry.dispose()
  return smooth
}

export function opal(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      varying vec3 N,V,P;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        V=-v.xyz; P=position; N=normalMatrix*normal;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec3 N,V,P;
      ${glass}
      void main(){
        float shift=.5+.5*sin(P.y*2.7+P.x*3.1+P.z);
        vec3 tint=mix(vec3(.13,.55,.72),vec3(.65,.25,.68),shift);
        gl_FragColor=glassSurface(normalize(N),normalize(V),tint,0.);
        #include <colorspace_fragment>
      }`
  })
}
