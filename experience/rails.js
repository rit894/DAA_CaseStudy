import * as T from 'three'

// One full revolution followed by a separate finishing half-turn.
export const twist = Math.PI
export function makeRails(rig) {
  const pair = new T.Group()
  rig.add(pair)
  const turn = {value:0}, fade = {value:0}
  const geometry = new T.PlaneGeometry(1, 1, 12, 176)
  for (const side of [-1, 1]) {
    const material = new T.ShaderMaterial({
      uniforms: {turn, fade, side: {value:side}},
      transparent:true, depthWrite:false, side:T.DoubleSide,
      vertexShader:`
        uniform float side;
        varying float along, edge;
        vec3 arc(float u) {
          float angle = ${twist} * u;
          return vec3(side*1.015*cos(angle), -.035-5.76*u, -side*.74*sin(angle));
        }
        void main(){
          float u = uv.y;
          along = u;
          vec3 tangent = normalize(arc(u+.002)-arc(u-.002));
          vec3 axis = normalize(cross(tangent,vec3(0.,0.,1.)));
          float a = uv.x*6.2831853;
          vec3 n = axis*cos(a)+cross(tangent,axis)*sin(a);
          float tip = 1.-smoothstep(0.58,1.,u);
          float width = .021*tip;
          vec4 v = modelViewMatrix*vec4(arc(u)+n*width,1.);
          edge = abs(dot(normalMatrix*n, normalize(-v.xyz)));
          gl_Position = projectionMatrix*v;
        }`,
      fragmentShader:`
        uniform float side, turn, fade;
        varying float along, edge;
        void main(){
          float tail = 1.-smoothstep(.62,1.,along);
          float distanceToLight = abs(along-(1.-turn));
          float shine = exp(-distanceToLight*distanceToLight*240.);
          float core = exp(-distanceToLight*distanceToLight*3500.);
          vec3 tint = mix(vec3(.18,.69,.79),vec3(.68,.47,.94),.5+.5*side);
          vec3 c = tint*(.08+.32*edge) + vec3(.26,.34,.42)*pow(edge,8.);
          c += (tint+vec3(.32))*shine + vec3(1.5)*core;
          float alpha = tail*(.74+.26*shine)*(1.-fade);
          gl_FragColor = vec4(c,alpha);
          #include <colorspace_fragment>
        }`
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.frustumCulled = false
    pair.add(mesh)
  }
  return (p,angle) => {
    turn.value = angle/(3*twist)
    fade.value = T.MathUtils.smootherstep(p,.79,.90)
    pair.visible = p < .90
  }
}
