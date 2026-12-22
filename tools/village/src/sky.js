// Night sky: clouds, stars, the moon, and the moonlight that casts the shadows
import * as THREE from 'three';
import { U } from './kit.js';
const FOG = new THREE.Color(.032, .0085, .0095), LIGHT = new THREE.Color(1, .42, .33);
export class Sky {
  constructor(scene, gl, tex, moon, mobile) {
    // beside the logo on wide screens, above it on phones
    const MOON = this.moonAt = new THREE.Vector3(...(mobile ? [.1, .4, -1] : [.5, .28, -1])).normalize(); this.scene = scene; this.gl = gl;
    this.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: tex }, uM: { value: MOON }, uT: U.time, uF: { value: new THREE.Color() }, uK: { value: 1 } },
      vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `uniform sampler2D t;uniform float uT,uK;uniform vec3 uF,uM;varying vec3 d;
        float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
        void main(){vec3 n=normalize(d);float e=n.y;vec2 u=vec2(atan(n.z,n.x)/6.28318+.32+uT*.00012,clamp(acos(clamp(e,-1.,1.))/3.14159/.5391,.0,.985));
          vec3 s=texture2D(t,vec2(u.x,1.-u.y),-.5).rgb;s*=s;float l=dot(s,vec3(.33));float cl=smoothstep(.02,.55,l-.55*(s.b-s.r));
          float m=max(0.,dot(n,uM));
          vec3 c=mix(vec3(.03,.0075,.009),vec3(.004,.003,.0055),smoothstep(-.02,.5,e));c+=vec3(.42,.12,.085)*(pow(m,30.)*.22+pow(m,240.)*.55);
          vec3 q=floor(n*230.);float st=step(.9966,h(q))*smoothstep(.06,.4,e);c+=st*vec3(.9,.82,.8)*(.35+.65*sin(uT*1.6+h(q+3.)*40.)*.5+.2)*(1.-cl);
          c+=cl*vec3(.05,.0125,.014)*(.45+6.*pow(m,8.));
          c=mix(c,uF,exp(-max(e,0.)*9.));gl_FragColor=vec4(c*uK,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(100, 40, 24), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.moon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { t: { value: moon } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D t;varying vec2 u;void main(){vec2 q=(u-.5)*2.6;float r=length(q);vec4 m=texture2D(t,q*.5+.5);float i=step(r,1.)*m.a;vec3 c=mix(vec3(.42,.09,.055),vec3(1.65,.86,.62),m.r*m.r*1.25)*(.22+1.05*m.r*m.r)*(1.-.35*r*r*r*r);float g=pow(max(0.,1.3-r)/1.3,3.)*.35*(1.-i);gl_FragColor=vec4(c*i+vec3(1.,.3,.2)*g,i+g);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.moon.renderOrder = -9; scene.add(this.moon);
    const L = this.key = new THREE.DirectionalLight(LIGHT, 1.6); L.castShadow = true; L.shadow.mapSize.setScalar(mobile ? 1024 : 2048); const c = L.shadow.camera; const r = mobile ? 26 : 34; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 190; L.shadow.bias = -.0004; L.shadow.normalBias = .05; L.shadow.radius = 3; scene.add(L, L.target);
    scene.fog = new THREE.FogExp2(FOG, .0125); this.mat.uniforms.uF.value.copy(FOG); this.dir = MOON.clone(); this.dir.y += .14; this.dir.normalize(); this.at = new THREE.Vector3(1e9, 0, 0); this.moon.scale.setScalar(88 * .34); this.env();
  }
  env() { // reflections: one tiny render of this sky
    const s = new THREE.Scene(), d = this.dome.clone(); d.material = this.mat; s.add(d); const p = new THREE.PMREMGenerator(this.gl); this.scene.environment = p.fromScene(s, 0, .1, 200).texture; p.dispose();
  }
  update(cam, focus) {
    const L = this.key, step = 5, x = Math.round(focus.x / step) * step, z = Math.round(focus.z / step) * step;
    if (x !== this.at.x || z !== this.at.z) { this.at.set(x, focus.y, z); L.target.position.copy(this.at); L.position.copy(this.at).addScaledVector(this.dir, 90); L.target.updateMatrixWorld(); this.gl.shadowMap.needsUpdate = true }
    this.dome.position.copy(cam.position); this.moon.position.copy(this.moonAt).multiplyScalar(88).add(cam.position); this.moon.lookAt(cam.position);
  }
}
