/** GLSL snippets shared across materials. */
export const noise = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec2 mod289(vec2 x){return x-floor(x*(1.0/289.0))*289.0;}
vec3 permute(vec3 x){return mod289(((x*34.0)+1.0)*x);}
float snoise(vec2 v){
  const vec4 C=vec4(0.211324865405187,0.366025403784439,-0.577350269189626,0.024390243902439);
  vec2 i=floor(v+dot(v,C.yy)); vec2 x0=v-i+dot(i,C.xx);
  vec2 i1=(x0.x>x0.y)?vec2(1.0,0.0):vec2(0.0,1.0);
  vec4 x12=x0.xyxy+C.xxzz; x12.xy-=i1; i=mod289(i);
  vec3 p=permute(permute(i.y+vec3(0.0,i1.y,1.0))+i.x+vec3(0.0,i1.x,1.0));
  vec3 m=max(0.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.0); m=m*m; m=m*m;
  vec3 x=2.0*fract(p*C.www)-1.0; vec3 h=abs(x)-0.5; vec3 ox=floor(x+0.5); vec3 a0=x-ox;
  m*=1.79284291400159-0.85373472095314*(a0*a0+h*h);
  vec3 g; g.x=a0.x*x0.x+h.x*x0.y; g.yz=a0.yz*x12.xz+h.yz*x12.yw;
  return 130.0*dot(m,g);
}
float hash11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float hash21(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
`

/** Wind field: returns horizontal displacement (xz) for a point, scaled by `amp`. */
export const wind = /* glsl */ `
uniform float uTime; uniform vec2 uWindDir; uniform float uWind; uniform float uGust;
vec2 windAt(vec2 p, float phase){
  float t=uTime;
  float big=snoise(p*0.045-uWindDir*t*0.12);
  float small=snoise(p*0.22-uWindDir*t*0.55+phase);
  float sway=sin(t*1.3+phase+dot(p,uWindDir)*0.35)*0.35;
  float s=(0.55+0.45*big+0.25*small+sway)*(0.6+uGust*0.9)*uWind;
  return uWindDir*s+vec2(-uWindDir.y,uWindDir.x)*small*0.18*uWind;
}
`

/**
 * The teal light the pond throws at night onto the banks, grass and reeds around it (`G.uPondLight`: centre
 * and radius). Multiply by the surface's colour: it is light, not paint. Fades out about 2.6 pond radii
 * away and above about 2 m, so the cottage roof and the trees don't pick it up.
 */
export const pondLightPars = /* glsl */ `
uniform vec4 uPondLight;
vec3 pondLight(vec3 w, float night){
  if (uPondLight.w <= 0.0 || night <= 0.0) return vec3(0.0);
  float r = length(w.xz - uPondLight.xz) / uPondLight.w;
  float fall = 1.0 - smoothstep(0.45, 2.6, r);
  float low = 1.0 - smoothstep(0.3, 2.2, w.y - uPondLight.y);
  return vec3(0.10, 0.62, 0.56) * fall * fall * low * night;
}
`

/** Linear fog toward the sky colour (shared uniforms). */
export const fogPars = /* glsl */ `
uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
vec3 applyFog(vec3 col, float dist){ float f=smoothstep(uFogNear,uFogFar,dist); return mix(col,uFogColor,f*0.85); }
`
