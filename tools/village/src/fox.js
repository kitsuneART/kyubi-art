// The kitsune: a skinned fox with shell fur, nine simulated tails, eyes that glow, and simple company-keeping behaviour
import * as THREE from 'three';
import { U, lerp, clamp, sm } from './kit.js';
const H3 = `float fh(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}float fn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(fh(i),fh(i+vec3(1,0,0)),f.x),mix(fh(i+vec3(0,1,0)),fh(i+vec3(1,1,0)),f.x),f.y),mix(mix(fh(i+vec3(0,0,1)),fh(i+vec3(1,0,1)),f.x),mix(fh(i+vec3(0,1,1)),fh(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const LIGHT = `uniform vec3 uKey,uKeyC,uSky,uGnd,uWarm,uWarmP;uniform float uNight;
  vec3 furLight(vec3 alb,vec3 n,vec3 tg,vec3 w,float sh){vec3 v=normalize(cameraPosition-w);float d=clamp(dot(n,uKey)*.6+.4,0.,1.);d*=d;vec3 a=mix(uGnd,uSky,n.y*.5+.5);vec3 wl=uWarmP-w;float wd=length(wl);vec3 wa=uWarm*clamp(dot(n,wl/wd)*.5+.5,0.,1.)/(1.+wd*wd*.09);
  float th=dot(tg,normalize(uKey+v));float sp=pow(max(0.,1.-th*th),24.)*.16;float back=pow(clamp(dot(-v,uKey),0.,1.),2.)*pow(1.-abs(dot(n,v)),2.)*.7;float rim=pow(1.-clamp(dot(n,v),0.,1.),3.)*.2;float ao=mix(.34,1.,pow(sh,.75));
  return alb*(a+wa+uKeyC*d*.9)*ao+uKeyC*(sp+back*sh)*ao+rim*a*sh;}`;
export async function createFox(A, mobile) {
  const glb = await A.glb('fox.glb'), root = new THREE.Group(), S = .0152, src = glb.scene; let body; src.traverse(o => { if (o.isSkinnedMesh) body = o });
  root.add(src); src.scale.setScalar(S); const bones = {}; body.skeleton.bones.forEach(b => bones[b.name.replace(/_\d+$/, '')] = b);
  const SH = mobile ? 10 : 20, TS = mobile ? 9 : 18;
  const uni = { uNight: U.night, uT: U.time, uKey: { value: new THREE.Vector3(0, 1, 0) }, uKeyC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() }, uWarm: { value: new THREE.Color() }, uWarmP: { value: new THREE.Vector3(0, 99, 0) }, uSwing: { value: new THREE.Vector3() }, uFogC: { value: new THREE.Color() }, uFogD: { value: .01 }, uFade: { value: 1 } };
  const inst = (g, n) => { const i = new THREE.InstancedBufferGeometry(); i.index = g.index; for (const k in g.attributes) i.setAttribute(k, g.attributes[k]); return i };
  const g = inst(body.geometry), sh = new Float32Array(SH).map((_, i) => i / (SH - 1)); g.setAttribute('sh', new THREE.InstancedBufferAttribute(sh, 1)); g.instanceCount = SH;
  const END = `gl_FragColor.rgb=mix(gl_FragColor.rgb,uFogC,1.-exp(-uFogD*uFogD*vD*vD));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>`;
  const fur = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: `attribute float sh;attribute vec4 color;attribute vec4 _comb;uniform float uT;uniform vec3 uSwing;varying vec3 vP,vN,vW,vTg;varying vec4 vC;varying float vS,vD;
      #include <common>
      #include <skinning_pars_vertex>
      void main(){vS=sh;vC=color;vP=position;float L=color.g*3.6*1.5;
        #include <skinbase_vertex>
        mat4 sm4=bindMatrixInverse*(skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW)*bindMatrix;
        vec3 n=normalize(mat3(sm4)*normal),t=normalize(mat3(sm4)*_comb.xyz+1e-4);vec3 p=(sm4*vec4(position,1.)).xyz;
        vec3 dir=normalize(n+t*(.35+1.5*sh)+vec3(sin(uT*1.7+position.z*.12),0.,cos(uT*1.3+position.y*.1))*.12*sh);p+=dir*L*sh;
        vec4 w=modelMatrix*vec4(p,1.);w.xyz+=uSwing*sh*sh*color.g*.02;vW=w.xyz;vN=normalize(mat3(modelMatrix)*normalize(n+t*.25));vTg=normalize(mat3(modelMatrix)*dir);vec4 mv=viewMatrix*w;vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec3 vP,vN,vW,vTg;varying vec4 vC;varying float vS,vD;uniform vec3 uFogC;uniform float uFogD;${H3}${LIGHT}
      void main(){float den=mix(2.6,1.7,smoothstep(3.,9.,vD));vec3 q=vP*den,c=floor(q),f=fract(q)-.5;float r=fh(c),len=.42+.58*r;len*=.72+.5*fn(vP*.35);
        if(vS>.01){float k=vS/len;if(k>1.||length(f)>mix(.92,.16,k*k)+.12*smoothstep(4.,12.,vD))discard;}
        float n1=fn(vP*.16),n2=fn(vP*.9);vec3 a=mix(vec3(.80,.77,.75),vec3(.97,.955,.94),vS*.6+.4*r);a*=.88+.14*n1+.06*n2;a=mix(a,a*vec3(.80,.76,.76),smoothstep(26.,6.,vP.y)*.6);
        a=mix(a,vec3(.56,.02,.025)*(.7+.5*r),vC.r*.9);a=mix(a,vec3(.03,.018,.02),vC.b);a=mix(a,vec3(.5,.24,.24),0.);
        vec3 col=furLight(a,normalize(vN),normalize(vTg),vW,mix(vS,1.,vC.b*.5+.25*(1.-vC.g)));if(vC.b>.7){vec3 v=normalize(cameraPosition-vW);col+=(uSky+uKeyC*.4)*pow(max(0.,dot(normalize(vN),normalize(uKey+v))),40.)*.9;}
        gl_FragColor=vec4(col,1.);${END}}` });
  body.geometry = g; body.material = fur; body.frustumCulled = false; body.castShadow = false;

  // nine tails: one instanced tube, bent along simulated points
  const NT = 9, NP = 7, RS = mobile ? 9 : 14, LS = mobile ? 16 : 26, P = [], I = []; for (let j = 0; j <= LS; j++) for (let i = 0; i <= RS; i++) P.push(i / RS, j / LS, 0); for (let j = 0; j < LS; j++) for (let i = 0; i < RS; i++) { const a = j * (RS + 1) + i; I.push(a, a + 1, a + RS + 2, a, a + RS + 2, a + RS + 1) }
  const tg = new THREE.InstancedBufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); tg.setIndex(I); const id = new Float32Array(NT * TS * 2); let k = 0; for (let s = 0; s < TS; s++) for (let t = 0; t < NT; t++) { id[k++] = t; id[k++] = s / (TS - 1) } tg.setAttribute('id', new THREE.InstancedBufferAttribute(id, 2)); tg.instanceCount = NT * TS;
  const pts = Array.from({ length: NT * NP }, () => new THREE.Vector3()), prev = pts.map(p => p.clone());
  const tails = new THREE.Mesh(tg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...uni, uP: { value: pts } }, vertexShader: `attribute vec2 id;uniform vec3 uP[${NT * NP}];uniform float uT;varying vec3 vN,vW,vTg;varying vec2 vU;varying float vS,vD,vI;
      vec3 pt(int t,int i){return uP[t*${NP}+clamp(i,0,${NP - 1})];}
      vec3 cr(int t,float u){float x=u*${(NP - 1).toFixed(1)};int i=int(floor(x));float f=x-float(i);vec3 a=pt(t,i-1),b=pt(t,i),c=pt(t,i+1),d=pt(t,i+2);return .5*((2.*b)+(-a+c)*f+(2.*a-5.*b+4.*c-d)*f*f+(-a+3.*b-3.*c+d)*f*f*f);}
      void main(){int t=int(id.x+.5);float u=position.y,a=position.x*6.28318,s=id.y;vS=s;vU=vec2(position.x,u);vI=id.x;vec3 c=cr(t,min(u,.999)),T=normalize(cr(t,min(u+.03,1.))-cr(t,max(u-.03,0.))+1e-5),R=normalize(cross(T,vec3(.13,.21,.97))),B=cross(R,T);
        float prof=pow(max(sin(3.14159*pow(clamp(u,0.,1.),.78)),0.),.75)*(1.-.25*u)+.16*(1.-u);float r=prof*.062+.005;vec3 n=cos(a)*R+sin(a)*B;float L=(.032+.085*prof)*(.92+.16*sin(id.x*7.));vec3 dir=normalize(n+T*(.75+1.1*s));
        vec3 p=c+n*r+dir*L*s+vec3(sin(uT*1.6+u*5.+id.x),cos(uT*1.2+u*4.+id.x*2.),0.)*.006*s;vW=p;vN=normalize(n+T*.22);vTg=dir;vec4 mv=viewMatrix*vec4(p,1.);vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec3 vN,vW,vTg;varying vec2 vU;varying float vS,vD,vI;uniform vec3 uFogC;uniform float uFogD;${H3}${LIGHT}
      void main(){vec2 q=vU*mix(vec2(64.,96.),vec2(44.,64.),smoothstep(3.,9.,vD)),c=floor(q),f=fract(q)-.5;c.x=mod(c.x,mix(64.,44.,step(6.,vD)));float r=fh(vec3(c,vI)),cl=fn(vec3(vU*vec2(9.,13.),vI*3.));float len=(.4+.6*r)*(.66+.55*cl);
        if(vS>.01){float k=vS/len;if(k>1.||length(f)>mix(.95,.16,k*k)+.12*smoothstep(4.,12.,vD))discard;}
        vec3 a=mix(vec3(.80,.77,.76),vec3(.98,.96,.95),vS*.6+.4*r)*(.84+.2*cl);float tip=smoothstep(.74,.98,vU.y+.07*(r-.5));a=mix(a,vec3(.62,.03,.035)*(.75+.5*r),tip*.88);
        vec3 col=furLight(a,normalize(vN),normalize(vTg),vW,vS)*mix(.72,1.,smoothstep(0.,.3,vU.y));col+=vec3(.9,.05,.03)*tip*uNight*.22*vS;gl_FragColor=vec4(col,1.);${END}}` })); tails.frustumCulled = false;

  // eyes: glossy dark rim, red iris, slit pupil, soft glow
  const eyeM = new THREE.ShaderMaterial({ uniforms: { uNight: U.night, uB: { value: 1 } }, vertexShader: 'varying vec3 n,v,l;void main(){l=position;n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);v=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform float uNight,uB;varying vec3 n,v,l;void main(){vec3 p=normalize(l);float r=length(p.xy);float ir=smoothstep(.86,.78,r)*step(0.,p.z);float pu=smoothstep(.035,.0,abs(p.x)-.13*sqrt(max(0.,1.-pow(p.y/.66,2.))));float a=atan(p.y,p.x);vec3 c=mix(vec3(.55,.015,.01),vec3(1.5,.16,.05),smoothstep(.75,.2,r))*(.75+.25*sin(a*34.)*sin(a*13.));c*=mix(.9,1.9,uNight);c=mix(vec3(.012),c,ir*(1.-pu));c*=uB;float s=pow(max(0.,dot(reflect(-v,normalize(n)),normalize(vec3(.3,.85,.45)))),60.);c+=s*1.1*uB;gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const head = bones.b_Head, inv = new THREE.Matrix4(); { const i = body.skeleton.bones.indexOf(head); inv.copy(body.skeleton.boneInverses[i]) }
  const put = (o, x, y, z, ry = 0) => { const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).premultiply(inv); m.decompose(o.position, o.quaternion, o.scale); head.add(o) };
  const gl = document.createElement('canvas'); gl.width = gl.height = 64; { const c = gl.getContext('2d'), r = c.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,60,30,1)'); r.addColorStop(.25, 'rgba(255,30,15,.45)'); r.addColorStop(1, 'rgba(255,0,0,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64) }
  const gT = new THREE.CanvasTexture(gl), glows = []; for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(1.3, 24, 18).scale(1, .8, 1), eyeM); put(e, s * 3.4, 63.35, 49.5, s * .66); const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: gT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: .3, fog: false })); put(q, s * 4.5, 63.4, 51.0); q.scale.setScalar(4.4); glows.push(q) }
  const wp = []; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const y = 59.6 - i * .5, z = 57 - i * .5; const a = [s * 2, y, z], b = [s * (6 + i * .5), y + .6 - i * .35, z - 1.2], c = [s * (9.4 + i * .4), y - .2 - i * .6, z - 4]; wp.push(...a, ...b, ...b, ...c) }
  const wh = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)), new THREE.LineBasicMaterial({ color: 0xd8d0cc, transparent: true, opacity: .4 })); put(wh, 0, 0, 0);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, uniforms: { a: { value: .5 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float a;void main(){float d=length((u-.5)*2.);gl_FragColor=vec4(0.,0.,0.,a*pow(max(0.,1.-d),1.4));}' })); blob.scale.set(1.25, 1, 2.3); blob.position.y = .03; root.add(blob);
  const group = new THREE.Group(); group.add(root, tails);

  const mix = new THREE.AnimationMixer(src), act = {}; glb.animations.forEach(c => { act[c.name] = mix.clipAction(c); act[c.name].play(); act[c.name].setEffectiveWeight(c.name === 'Survey' ? 1 : 0) });
  const st = { x: 0, z: 0, y: 0, yaw: 0, v: 0, walk: 0, run: 0, init: false, look: new THREE.Quaternion(), ly: 0, lp: 0, blink: 2 }, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Quaternion(), qi = new THREE.Quaternion(), e = new THREE.Euler(), hip = bones.b_Hip, hipInv = body.skeleton.boneInverses[body.skeleton.bones.indexOf(hip)], mm = new THREE.Matrix4();
  const rest = []; for (let t = 0; t < NT; t++) { const f = (t - 4) / 4, sp = f * 1.12, up = 1.02 - .42 * f * f; const row = []; let p = new THREE.Vector3(f * 2.2, 53.5 - Math.abs(f) * 1.2 + (t % 2) * .8, -36.5), el = -.05 + .25 * (1 - Math.abs(f)), len = (92 - 12 * Math.abs(f)) / (NP - 1); for (let i = 0; i < NP; i++) { row.push(p.clone()); const u = i / (NP - 1), an = el + (up * 1.25 - el) * sm(u * 1.5) + (u > .6 ? (u - .6) * 1.5 : 0), s2 = sp * (.35 + .75 * sm(u * 1.6)); p = p.clone().add(new THREE.Vector3(Math.sin(s2) * Math.cos(an * .55), Math.sin(an) * Math.cos(s2 * .55), -Math.cos(an) * Math.cos(s2)).normalize().multiplyScalar(len)) } rest.push(row) }
  const tail = (dt, snap) => { mm.multiplyMatrices(hip.matrixWorld, hipInv); const T = U.time.value, seg = 90 * S / (NP - 1);
    for (let t = 0; t < NT; t++) for (let i = 0; i < NP; i++) { const n = t * NP + i, u = i / (NP - 1); a.copy(rest[t][i]); const am = 7.5 * u * u; a.x += Math.sin(T * .9 + t * .8 - u * 2.6) * am; a.y += Math.sin(T * .7 + t * 1.3 - u * 2.2) * am * .6 - st.walk * 10 * u * u - st.run * 14 * u; a.z += -st.run * 10 * u; a.applyMatrix4(mm);
      if (i === 0 || snap) { pts[n].copy(a); continue } const k = 1 - Math.exp(-dt * lerp(16, 3.4, u)); pts[n].lerp(a, k); b.copy(pts[n]).sub(pts[n - 1]); const d = b.length(); pts[n].copy(pts[n - 1]).addScaledVector(b, clamp(d, seg * .72, seg * 1.08) / (d || 1)) } };
  return { group, st, uni, setDetail(d) { const n = Math.round(lerp(.45, 1, d) * SH), m = Math.round(lerp(.5, 1, d) * TS); g.instanceCount = SH; tg.instanceCount = NT * TS; void n; void m },
    place(x, y, z, yaw) { Object.assign(st, { x, y, z, yaw, v: 0, init: true }); st.snap = true },
    /** target {x,z}, ground(x,z)->y, lookAt: world point the head turns to */
    update(dt, target, ground, lookAt, L) {
      let dx = target.x - st.x, dz = target.z - st.z, d = Math.hypot(dx, dz); const go = d > (st.v > .1 ? .25 : 1.0), want = go ? clamp(d * .9, .7, 5.2) : 0; st.v = lerp(st.v, want, 1 - Math.exp(-dt * 3.2)); if (st.v < .04 && !go) st.v = 0;
      let ty = go ? Math.atan2(dx, dz) : target.yaw ?? Math.atan2(lookAt.x - st.x, lookAt.z - st.z) + .75, dy = Math.atan2(Math.sin(ty - st.yaw), Math.cos(ty - st.yaw)); const turn = clamp(dy * 3.2, -2.6, 2.6) * dt; st.yaw += Math.abs(turn) > Math.abs(dy) ? dy : turn; const pace = st.v * clamp(1 - Math.abs(dy) * .45, .25, 1), stepT = !go && Math.abs(dy) > .12 ? .45 : 0;
      st.x += Math.sin(st.yaw) * pace * dt; st.z += Math.cos(st.yaw) * pace * dt; st.y = lerp(st.y, ground(st.x, st.z), 1 - Math.exp(-dt * 12));
      const run = sm((st.v - 2) / 1.6), walk = Math.max(sm(st.v / .5), stepT) * (1 - run); st.walk = lerp(st.walk, walk, 1 - Math.exp(-dt * 6)); st.run = lerp(st.run, run, 1 - Math.exp(-dt * 6)); act.Survey && act.Survey.setEffectiveWeight(Math.max(.001, 1 - st.walk - st.run)); act.Walk.setEffectiveWeight(st.walk); act.Run.setEffectiveWeight(st.run); act.Walk.timeScale = Math.max(.55, st.v / 1.25); act.Run.timeScale = clamp(st.v / 4, .7, 1.25); act.Survey && (act.Survey.timeScale = .55);
      mix.update(dt); root.position.set(st.x, st.y, st.z); root.rotation.set(0, st.yaw, 0); root.updateMatrixWorld(true);
      // the head turns toward the visitor, within what a neck can do
      a.copy(lookAt).sub(c.setFromMatrixPosition(head.matrixWorld)); const yw = Math.atan2(a.x, a.z) - st.yaw, wy = Math.atan2(Math.sin(yw), Math.cos(yw)), wp2 = Math.atan2(a.y, Math.hypot(a.x, a.z)), at = Math.abs(wy) < 2 ? 1 - st.run * .7 : 0; st.ly = lerp(st.ly, clamp(wy, -1.15, 1.15) * at, 1 - Math.exp(-dt * 3)); st.lp = lerp(st.lp, clamp(wp2, -.4, .5) * at, 1 - Math.exp(-dt * 3));
      for (const [bn, w] of [[bones.b_Neck, .42], [head, .58]]) { bn.parent.getWorldQuaternion(q); qi.copy(q).invert(); const wq = new THREE.Quaternion().setFromAxisAngle(b.set(0, 1, 0), st.ly * w).multiply(new THREE.Quaternion().setFromAxisAngle(b.set(Math.cos(st.yaw), 0, -Math.sin(st.yaw)), -st.lp * w)); bn.quaternion.premultiply(q).premultiply(wq).premultiply(qi); bn.updateMatrixWorld(true) }
      st.blink -= dt; if (st.blink < -.16) st.blink = 2 + Math.random() * 5; eyeM.uniforms.uB.value = st.blink < 0 ? .12 : 1; const n = U.night.value; glows.forEach(s => s.material.opacity = (st.blink < 0 ? .05 : lerp(.08, .42, n)) * (.9 + .1 * Math.sin(U.time.value * 2)));
      tail(dt, st.snap); st.snap = false; blob.material.uniforms.a.value = lerp(.5, .62, n);
      if (L) { uni.uKey.value.copy(L.dir); uni.uKeyC.value.copy(L.key); uni.uSky.value.copy(L.sky); uni.uGnd.value.copy(L.gnd); uni.uWarm.value.copy(L.warm); uni.uWarmP.value.copy(L.warmP); uni.uFogC.value.copy(L.fog); uni.uFogD.value = L.fogD }
    } };
}
