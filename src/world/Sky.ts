import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three'
import { G } from '../core/globals'
import { noise } from '../shaders/common'

/** Painterly gradient sky with sun, moon, stars and soft drifting bands. */
export class Sky {
  mesh: Mesh
  constructor() {
    const mat = new ShaderMaterial({
      side: BackSide, depthWrite: false, depthTest: false,
      uniforms: {
        uTime: G.uTime, uNight: G.uNight, uSunDir: G.uSunDir, uMoonDir: G.uMoonDir,
        uSkyTop: G.uSkyTop, uSkyHorizon: G.uSkyHorizon, uSkyBelow: G.uSkyBelow,
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uNight; uniform vec3 uSunDir, uMoonDir, uSkyTop, uSkyHorizon, uSkyBelow;
        varying vec3 vDir;
        ${noise}
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          float up = pow(clamp(h*1.15+0.05,0.0,1.0), 0.55);
          vec3 col = mix(uSkyHorizon, uSkyTop, up);
          // the sea of cloud below the horizon: pale, softly lit
          vec3 below = mix(uSkyHorizon*1.03, uSkyBelow, 0.55);
          col = mix(col, below, smoothstep(0.02, -0.22, h));
          // soft painterly bands
          float band = snoise(vec2(atan(d.z,d.x)*2.2 + uTime*0.004, h*7.0));
          col *= 1.0 + band*0.018*(1.0-uNight*0.5);
          // sun
          float sd = max(dot(d, normalize(uSunDir)), 0.0);
          vec3 sunCol = vec3(1.0,0.86,0.66);
          col += sunCol * (pow(sd, 6.0)*0.32 + pow(sd, 60.0)*0.5) * (1.0-uNight);
          col = mix(col, vec3(1.0,0.97,0.9)*1.6, smoothstep(0.9993,0.9996,sd)*(1.0-uNight));
          // moon + halo: a tight lavender halo and only a faint wide glow, so the deep indigo survives around it
          float md = max(dot(d, normalize(uMoonDir)), 0.0);
          col += vec3(0.62,0.62,1.0)*(pow(md,6.0)*0.025 + pow(md,48.0)*0.13 + pow(md,320.0)*0.45)*uNight;
          float moon = smoothstep(0.99955,0.9997,md);
          col = mix(col, vec3(1.0,0.98,0.9)*1.5, moon*uNight);
          // stars
          vec3 sp = d*220.0; vec3 cell = floor(sp); vec3 f = fract(sp)-0.5;
          float r = fract(sin(dot(cell, vec3(12.9898,78.233,37.719)))*43758.5453);
          // the rarest cells get bigger, brighter stars; they start just above the horizon, where the camera looks
          float star = step(0.985, r) * smoothstep(0.14 + (r-0.985)*9.0, 0.0, length(f));
          float tw = 0.6+0.4*sin(uTime*(1.5+r*3.0)+r*40.0);
          col += vec3(1.0,0.95,0.88)*star*tw*uNight*smoothstep(-0.02,0.16,h)*(1.5 + step(0.997, r)*1.2);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    })
    this.mesh = new Mesh(new SphereGeometry(500, 48, 24), mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -10
  }
}
