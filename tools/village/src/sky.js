// Sky, sun and moon: one moving key light, blended by the shared "night" value (0 day … 1 night)
import * as THREE from 'three';
import { U, lerp, sm, clamp } from './kit.js';
const SUN = new THREE.Vector3(.52, .74, .42).normalize(), MOON = new THREE.Vector3(.1, .3, -1).normalize();
const cDay = new THREE.Color(1, .93, .82), cSet = new THREE.Color(1, .42, .16), cMoon = new THREE.Color(1, .2, .15);
const fDay = new THREE.Color(.6, .69, .79), fSet = new THREE.Color(.45, .2, .14), fNight = new THREE.Color(.052, .012, .016);
export class Sky {
  constructor(scene, gl, tex, moon, mobile) {
    this.scene = scene; this.gl = gl;
    this.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: tex }, uNight: U.night, uT: U.time, uF: { value: new THREE.Color() }, uK: { value: 1 } },
      vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `uniform sampler2D t;uniform float uNight,uT,uK;uniform vec3 uF;varying vec3 d;
        float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
        void main(){vec3 n=normalize(d);float e=n.y;vec2 u=vec2(atan(n.z,n.x)/6.28318+.32+uT*.00012,clamp(acos(clamp(e,-1.,1.))/3.14159/.5391,.0,.985));
          vec3 s=texture2D(t,vec2(u.x,1.-u.y),-.5).rgb;s*=s;float l=dot(s,vec3(.33));float cl=smoothstep(.02,.55,l-.55*(s.b-s.r));
          vec3 day=s*1.25+vec3(.02,.04,.07);
          float m=max(0.,dot(n,normalize(vec3(${MOON.x},${MOON.y},${MOON.z}))));
          vec3 ng=mix(vec3(.05,.008,.012),vec3(.006,.004,.009),smoothstep(-.02,.55,e));ng+=vec3(.5,.05,.035)*(pow(m,26.)*.5+pow(m,220.)*.7);
          vec3 q=floor(n*230.);float st=step(.9972,h(q))*smoothstep(.06,.4,e);ng+=st*vec3(.8,.7,.7)*(.35+.65*sin(uT*1.6+h(q+3.)*40.)*.5+.2)*(1.-cl);
          ng+=cl*vec3(.09,.014,.016)*(.4+5.*pow(m,7.));
          float w=uNight*(1.-uNight)*4.;vec3 c=mix(day,ng,uNight);c+=w*vec3(.55,.18,.06)*exp(-max(e,0.)*4.5);
          c=mix(c,uF,exp(-max(e,0.)*mix(13.,9.,uNight)));gl_FragColor=vec4(c*uK,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(100, 40, 24), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.moon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { t: { value: moon }, a: { value: 1 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D t;uniform float a;varying vec2 u;void main(){vec2 q=(u-.5)*2.6;float r=length(q);vec4 m=texture2D(t,q*.5+.5);float i=step(r,1.)*m.a;vec3 c=mix(vec3(.75,.05,.03),vec3(1.9,.36,.22),m.r*m.r*1.25)*(.35+1.15*m.r);float g=pow(max(0.,1.3-r)/1.3,3.)*.35*(1.-i);gl_FragColor=vec4(c*i+vec3(1.,.12,.06)*g,(i+g)*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.moon.renderOrder = -9; scene.add(this.moon);
    const L = this.key = new THREE.DirectionalLight(0xffffff, 3); L.castShadow = true; L.shadow.mapSize.setScalar(mobile ? 1024 : 2048); const c = L.shadow.camera; const r = mobile ? 26 : 34; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 190; L.shadow.bias = -.0004; L.shadow.normalBias = .05; L.shadow.radius = 3; scene.add(L, L.target);
    scene.fog = new THREE.FogExp2(0, .01); this.dir = new THREE.Vector3(); this.at = new THREE.Vector3(1e9, 0, 0); this.lastN = -1; this.envN = -1;
  }
  env(n) { // reflections: a tiny render of this sky, refreshed when the light has settled
    if (Math.abs(n - this.envN) < .3) return; this.envN = n; const s = new THREE.Scene(), d = this.dome.clone(); d.material = this.mat; s.add(d);
    const p = new THREE.PMREMGenerator(this.gl), r = p.fromScene(s, 0, .1, 200); if (this.rt) this.rt.dispose(); this.rt = r; this.scene.environment = r.texture; p.dispose();
  }
  update(cam, focus) {
    const n = U.night.value, f = this.scene.fog, L = this.key;
    f.color.copy(fDay).lerp(fSet, sm(n * 2)).lerp(fNight, sm(n * 2 - 1)); f.density = lerp(.0062, .0135, n); this.mat.uniforms.uF.value.copy(f.color);
    if (n < .5) { const k = n * 2; this.dir.copy(SUN); this.dir.y = lerp(SUN.y, .06, sm(k)); this.dir.z = lerp(SUN.z, -.1, k); L.color.copy(cDay).lerp(cSet, sm(k * 1.3)); L.intensity = 3.5 * (1 - sm((k - .55) / .45)) }
    else { const k = n * 2 - 1; this.dir.copy(MOON); this.dir.y = lerp(.1, MOON.y + .12, sm(k)); L.color.copy(cMoon); L.intensity = 1.15 * sm(k) }
    this.dir.normalize(); const step = 5, x = Math.round(focus.x / step) * step, z = Math.round(focus.z / step) * step, moved = x !== this.at.x || z !== this.at.z || Math.abs(n - this.lastN) > .004;
    if (moved) { this.at.set(x, focus.y, z); this.lastN = n; L.target.position.copy(this.at); L.position.copy(this.at).addScaledVector(this.dir, 90); L.target.updateMatrixWorld(); this.gl.shadowMap.needsUpdate = true }
    this.dome.position.copy(cam.position); const mk = sm(n * 2 - 1); this.moon.visible = mk > .01; this.moon.material.uniforms.a.value = mk; const D = 88; this.moon.position.set(MOON.x, lerp(.1, MOON.y, mk), MOON.z).normalize().multiplyScalar(D).add(cam.position); this.moon.scale.setScalar(D * .36); this.moon.lookAt(cam.position); this.moon.material.depthTest = true; this.env(n);
  }
}
