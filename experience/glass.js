// Angular highlights shared by the spine and the detached cut petals.
export const glass = `
  vec4 glassSurface(vec3 n,vec3 v,vec3 tint,float petal){
    if(dot(n,v)<0.)n=-n;
    vec3 r=reflect(-v,n);
    vec3 through=refract(-v,n,1./1.49);
    float rim=pow(1.-clamp(dot(n,v),0.,1.),2.4);
    float key=exp(-36.*abs(r.y+.28*r.x-.54));
    float strip=exp(-49.*abs(r.x-.37*r.z+.21));
    float soft=exp(-8.*abs(r.y+.47));
    float caustic=pow(abs(sin(7.*through.x+4.*through.y+2.*through.z)),19.);
    vec3 prism=.5+.5*cos(8.*r.z+vec3(.3,2.,4.6));
    vec3 color=tint*(.055+.21*soft+.36*caustic+.12*prism);
    color+=rim*(.48*tint+.27*prism+vec3(.18,.26,.33));
    color+=key*vec3(.91,1.13,1.27)+strip*vec3(1.17,.91,1.13);
    float alpha=mix(.35,.19,petal)+.61*rim+.67*(key+strip)+.19*caustic+.12*soft;
    return vec4(color,min(.98,alpha));
  }
`
