import * as T from 'three'

// A shared layer above both scenes. Positions depend only on timeline time,
// so a reverse scroll takes each bubble back along the same flight path.
export function bubbleStream(renderer){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const geometry=new T.BufferGeometry()
  let seed=948
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  geometry.setAttribute('position',new T.BufferAttribute(Float32Array.from({length:3*1350},random),3))
  const uniforms={seconds:{value:0},level:{value:0},resolution:{value:new T.Vector2()}}
  const mat=new T.ShaderMaterial({
    uniforms,transparent:true,depthTest:false,depthWrite:false,
    vertexShader:`
      uniform float seconds,level;
      uniform vec2 resolution;
      varying float opacity,tint,small;
      void main(){
        float s=position.x,depth=position.y,k=position.z;
        float a=6.283185*s;
        float t=seconds-4.32;
        float aspect=resolution.x/resolution.y;
        float side=step(.5,s)*2.-1.;
        float u=fract(s*2.);
        float spread=pow(k,2.);
        float lift=smoothstep(.26,.98,t);
        float burst=fract(k*149.);
        float w=min(.34,aspect*.31);
        // Two currents leave the rim and sweep around the incoming column.
        float x=side*(w*(.45+.55*sin(u*3.14159))+.28*spread);
        float y=.46+.31*cos(u*3.14159)-.32+(t-.09)*(.33+.5*depth);
        x+=.065*sin(a*3.+t*3.)+.07*(burst-.5);
        y+=spread*(burst-.5)*.68;
        if(depth<.52){
          x=(s-.5)*min(1.6,aspect);
          y=level+.28*x/aspect+(burst-.5)*(.06+.38*spread)+.032*sin(s*16.+t*5.);
        }
        gl_Position=vec4(2.*x/aspect,2.*y-1.,0.,1.);
        float size=.003+.011*depth*depth+.052*pow(fract(k*47.),15.);
        gl_PointSize=clamp(size*resolution.y,1.5,68.);
        small=1.-smoothstep(2.,9.,gl_PointSize);
        tint=fract(k*89.);
        opacity=smoothstep(.01,.45,t)*(1.-smoothstep(1.03,1.85,t))*(.32+.64*depth);
        // Keep the lettering, then the advancing glass panel, readable.
        float panel=(1.-smoothstep(.12,.39,abs(x)))*(1.-smoothstep(.08,.32,abs(y-.45)));
        float copy=smoothstep(.18,.34,abs(x)/aspect)*(1.-smoothstep(.48,.68,abs(x)/aspect));
        opacity*=1.-.84*max(lift*panel,(1.-lift)*copy);
        opacity*=.82+.18*small;
      }`,
    fragmentShader:`
      varying float opacity,tint,small;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float r=length(p);
        if(r>1.) discard;
        float z=sqrt(max(0.,1.-r*r));
        float edge=pow(1.-z,1.45);
        float arc=exp(-90.*pow(abs(r-.79),2.));
        float glint=exp(-38.*dot(p+vec2(.32,.52),p+vec2(.32,.52)));
        vec3 hue=mix(vec3(.39,.94,1.),vec3(.88,.55,1.),tint);
        hue=mix(hue,vec3(1.,.86,.52),smoothstep(.88,1.,tint));
        vec3 rgb=hue*(.45+edge+.5*arc)+glint+.22*vec3(p.y,-p.x,p.x);
        float alpha=.042+.87*edge+.42*arc*abs(p.x+p.y)+glint;
        gl_FragColor=vec4(rgb,opacity*mix(alpha,.92,small)*(1.-smoothstep(.91,1.,r)));
      }`
  })
  const points=new T.Points(geometry,mat)
  points.frustumCulled=false
  scene.add(points)
  renderer.compile(scene,camera)
  return (seconds,level)=>{
    if(seconds<4.32||seconds>6.17)return
    uniforms.seconds.value=seconds
    uniforms.level.value=level
    renderer.getDrawingBufferSize(uniforms.resolution.value)
    renderer.render(scene,camera)
  }
}
