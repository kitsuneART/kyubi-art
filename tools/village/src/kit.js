// Shared: asset loading, and materials that blend a day bake and a night bake
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
export const U = { night: { value: 1 }, time: { value: 0 }, wind: { value: 1 }, fogY: { value: 0 } };
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = t => (t = clamp(t), t * t * (3 - 2 * t));
export const v3 = p => new THREE.Vector3(p[0], p[2], -p[1]);          // Blender axes -> Three axes

export class Assets {
  constructor(base, mobile, gl) { this.base = base; this.mobile = mobile; this.aniso = Math.min(mobile ? 2 : 8, gl.capabilities.getMaxAnisotropy()); this.tl = new THREE.TextureLoader(); this.gl = new GLTFLoader(); this.c = new Map() }
  url(f) { return this.base + f }
  tex(f, { srgb = false, repeat = true, ch = 0, small = true, flip = true } = {}) {
    const n = this.mobile && small ? f.replace(/\.webp$/, '_s.webp') : f, k = n + srgb + ch + flip; if (this.c.has(k)) return this.c.get(k);
    const p = this.tl.loadAsync(this.url(n)).then(t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.aniso; t.channel = ch; t.flipY = flip; return t });
    this.c.set(k, p); return p;
  }
  // models are stored gzipped (.glbz): GitHub Pages does not compress .glb files itself, and this cuts the village from 4.9 to 1.9 MB
  async unpack(f) { const r = await fetch(this.url(f + 'z')); if (!r.ok) throw Error(f + ' ' + r.status); let b = await r.arrayBuffer(); const h = new Uint8Array(b, 0, 2); if (h[0] === 0x1f && h[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); return this.gl.parseAsync(b, '') }
  glb(f) { const k = 'g' + f; if (!this.c.has(k)) this.c.set(k, this.unpack(f)); return this.c.get(k) }
  json(f) { return fetch(this.url(f)).then(r => { if (!r.ok) throw Error(f + ' ' + r.status); return r.json() }) }
}

const NOISE = `float kh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float kn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(kh(i),kh(i+vec2(1,0)),f.x),mix(kh(i+vec2(0,1)),kh(i+1.),f.x),f.y);}`;
/** A PBR material lit by two baked light maps (day/night) plus the real-time sun or moon.
 *  o: {map,normal,color,rough,lmD,lmN,kD,kN,ambD,ambN,ground,spec} */
export function baked(o) {
  const m = new THREE.MeshStandardMaterial({ map: o.map || null, normalMap: o.normal || null, color: new THREE.Color(...(o.color || [1, 1, 1])), roughness: o.rough ?? .85, metalness: o.metal || 0, side: o.side || THREE.FrontSide });
  if (o.normal) m.normalScale.setScalar(o.ns || 1);
  if (o.lmD) { m.lightMap = o.lmD; m.lightMapIntensity = 1 }
  const u = { uLmN: { value: o.lmN || null }, uKD: { value: o.kD || 1 }, uKN: { value: o.kN || 1 }, uAD: { value: new THREE.Color(...(o.ambD || [.42, .46, .52])) }, uAN: { value: new THREE.Color(...(o.ambN || [.045, .016, .018])) }, uSpec: { value: o.spec ?? 1 }, uNight: U.night, uWet: { value: o.wet || 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 kW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nkW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 kW;uniform sampler2D uLmN;uniform float uKD,uKN,uNight,uSpec,uWet;uniform vec3 uAD,uAN;${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${o.ground ? `float g1=kn(kW.xz*.09),g2=kn(kW.xz*.55),g3=kn(kW.xz*2.3);diffuseColor.rgb*=.62+.55*g1+.28*g2;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.35,1.05,.7),smoothstep(.45,.75,g2*.6+g3*.4));` : `diffuseColor.rgb*=.86+.28*kn(kW.xz*.7+kW.y*.9);`}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness;${o.map ? 'float kl=dot(diffuseColor.rgb,vec3(.33));roughnessFactor=clamp(roughness-.25+kl*.9,.12,1.);' : ''}roughnessFactor=mix(roughnessFactor,roughnessFactor*.72,uWet*uNight*smoothstep(.35,.7,kn(kW.xz*.8)));`)
      .replace('#include <lights_fragment_maps>', `
        ${o.lmD ? `vec3 kd=texture2D(lightMap,vLightMapUv).rgb,kn2=texture2D(uLmN,vLightMapUv).rgb;vec3 klm=mix(kd*kd*uKD,kn2*kn2*uKN+uAN*.25,uNight);` : `vec3 klm=mix(uAD,uAN,uNight)*(.55+.45*(geometryNormal.y*.5+.5));`}
        irradiance+=klm*PI;
        #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
          radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*uSpec*clamp(dot(klm,vec3(.6)),0.,1.)*mix(1.,.45,uNight);
        #endif`);
  };
  m.customProgramCacheKey = () => ['b', !!o.lmD, !!o.ground, !!o.map].join(); m.userData.u = u; return m;
}
/** Paper windows and lamps: plain by day, glowing by night */
export function glowing({ day = [.8, .76, .68], night = [1, .42, .14], k = 2.4, grid = true, flicker = 0 }) {
  return new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uD: { value: new THREE.Color(...day) }, uN: { value: new THREE.Color(...night) }, uK: { value: k }, uF: { value: flicker } }]),
    vertexShader: `varying vec2 vU;varying vec3 vW;\n#include <fog_pars_vertex>\nvoid main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `uniform vec3 uD,uN;uniform float uK,uF,uNight,uT;varying vec2 vU;varying vec3 vW;\n#include <common>\n#include <fog_pars_fragment>\n${NOISE}
      void main(){float g=${grid ? 'exp(-dot((vU-vec2(.5,.42))*vec2(1.5,1.25),(vU-vec2(.5,.42))*vec2(1.5,1.25))*2.2)' : '1.'};float p=.88+.24*kn(vW.xy*9.+vW.z*7.);float fl=1.-uF*(.5+.5*sin(uT*7.+vW.x*3.)*sin(uT*4.3+vW.z));
      gl_FragColor=vec4(mix(uD*p*.8,uN*uK*(.35+.75*g)*p*fl,uNight),1.);\n#include <fog_fragment>\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    onBeforeCompile(s) { s.uniforms.uNight = U.night; s.uniforms.uT = U.time } });
}
/** Leaf / blossom / grass cards that sway in the wind */
export function foliage({ map, day = [1, 1, 1], night = [.2, .06, .08], sway = .05, cut = .4, trans = .5, tint = false, col = [1, 1, 1] }) {
  const m = new THREE.MeshLambertMaterial({ map, alphaTest: cut, side: THREE.DoubleSide, vertexColors: tint, color: new THREE.Color(...col) });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uNight: U.night, uT: U.time, uFD: { value: new THREE.Color(...day) }, uFN: { value: new THREE.Color(...night) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <project_vertex>', `
      vec4 mvPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      mvPosition=instanceMatrix*mvPosition;
      #endif
      vec4 kw=modelMatrix*mvPosition;float kp=kw.x*.35+kw.z*.27;kw.xyz+=vec3(sin(uT*1.1+kp)+.5*sin(uT*2.7+kp*3.1+kw.y),.25*sin(uT*1.9+kp*2.),cos(uT*.9+kp)*.6)*${sway.toFixed(3)}*${tint ? 'position.y*3.' : 'clamp(kw.y*.3-.3,.2,1.5)'};mvPosition=viewMatrix*kw;gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;uniform vec3 uFD,uFN;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*mix(uFD,uFN,uNight);
      #if NUM_DIR_LIGHTS>0
      float back=pow(clamp(dot(-normalize(vViewPosition),directionalLights[0].direction)*.5+.5,0.,1.),3.);reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*${(trans / 3).toFixed(3)}*(.35+back);
      #endif`);
  };
  m.customProgramCacheKey = () => 'f' + sway + trans + tint; return m;
}
export const dispose = o => o.traverse(x => { x.geometry && x.geometry.dispose(); (Array.isArray(x.material) ? x.material : [x.material]).forEach(m => m && m.dispose()) });
