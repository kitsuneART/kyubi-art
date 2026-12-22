// The village: static geometry with baked light, sakura, lanterns, grass, mist, petals, and the camera walk
import * as THREE from 'three';
import { U, baked, glowing, foliage, v3, lerp, clamp, sm } from './kit.js';
import { Sky } from './sky.js';
const rnd = (s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 1 | 0, ((s ^ s >>> 13) >>> 0) / 4294967296))(77);
const TEXT = { wood: ['wood', [1.5, 1.4, 1.3], .75], planks: ['planks', [.62, .52, .45], .85], plaster: ['plaster', [1.3, 1.22, 1.1], .95], stone: ['stone', [.8, .8, .78], .95], rock: ['rock', [.75, .75, .7], .95], hinoki: ['hinoki', [.72, .58, .46], .75], roof: ['kawara', [1.15, 1.15, 1.2], .6], path: ['path', [1.2, 1.15, 1.1], .8], ground: ['ground', [.42, .5, .3], 1], bark: ['bark', [.6, .5, .47], .95] };
const PLAIN = { red: [[.5, .032, .02], .42], roofcap: [[.052, .056, .064], .5], lattice: [[.045, .024, .015], .7], metal: [[.35, .26, .1], .4, .8] };

export async function createVillage(A, gl, mobile) {
  const scene = new THREE.Scene(), g = new THREE.Group(); scene.add(g);
  const [glb, info, lm, sky, moon] = await Promise.all([A.glb('village.glb'), A.json('village.json'), A.json('lm.json'), A.tex('sky.webp', { small: true }), A.tex('moon.webp', { srgb: true, repeat: false, small: false })]);
  const maps = {}; await Promise.all(Object.values(TEXT).map(async ([f]) => { maps[f] = await Promise.all([A.tex(f + '_d.webp', { srgb: true, flip: false }), A.tex(f + '_n.webp', { flip: false })]) }));
  const LM = {}; await Promise.all(['land', 'build'].map(async p => { LM[p] = await A.tex(`${p}_night.webp`, { repeat: false, ch: 1, flip: false }) }));
  const S = new Sky(scene, gl, sky, moon, mobile), mats = {}, trees = [];
  const mk = n => { if (mats[n]) return mats[n]; if (n === 'shoji') return mats[n] = glowing({ k: 1.35 }); if (n === 'glow') return mats[n] = glowing({ col: [1, .4, .12], k: 2.6, flicker: .1 });
    const p = n === 'ground' || n === 'path' ? 'land' : 'build', lit = { amb: p === 'land' ? [.11, .045, .04] : [.075, .034, .034], lm: LM[p], k: lm[p + '_night'] * (p === 'land' ? 3.5 : 1.5) };
    if (TEXT[n]) { const [f, color, rough] = TEXT[n]; return mats[n] = baked({ map: maps[f][0], normal: maps[f][1], ns: n === 'roof' ? 1.2 : 1, color, rough, ground: n === 'ground', wet: n === 'path' ? 1 : 0, ...(n === 'bark' ? {} : lit) }) }
    const [color, rough, metal] = PLAIN[n]; return mats[n] = baked({ color, rough, metal, ...(n === 'red' ? lit : {}) }) };
  const src = glb.scene.clone(true); src.updateMatrixWorld(true);
  src.children.slice().forEach(o => { if (/^tree\d/.test(o.name)) { trees[+o.name[4]] = o.isMesh ? o : o.children[0]; return } const m = o.isMesh ? o : o.children[0], n = o.name.split('.')[0]; m.material = mk(n); m.castShadow = n !== 'ground' && n !== 'path' && n !== 'glow' && n !== 'lattice'; m.receiveShadow = true; m.matrixAutoUpdate = false; g.add(o) });

  // sakura
  const bl = await A.tex('blossom.webp', { srgb: true, repeat: false }), blM = foliage({ map: bl, amb: [.062, .03, .038], sway: .05, cut: .42, trans: .16, col: [1, .78, .84] }), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const quad = new THREE.BufferGeometry(); { const P = [], N = [], T = [], I = []; for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => { P.push(x * c * .5, y * .5, x * s * .5); N.push(0, 1, 0); T.push(x * .5 + .5, y * .5 + .5) }); I.push(...[0, 1, 2, 0, 2, 3].map(i => i + k * 4)) } quad.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); quad.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); quad.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); quad.setIndex(I) }
  const every = mobile ? 3 : 1, cardGeo = info.cards.map(cs => { // one merged blossom crown per tree model
    const P = [], N = [], T = [], I = []; let n = 0; const mid = new THREE.Vector3(); cs.forEach(c => mid.add(v3(c))); mid.divideScalar(cs.length);
    cs.forEach((c, i) => { if (i % every) return; const p = v3(c), s = c[3] * (mobile ? 1.5 : 1.02), o = p.clone().sub(mid).normalize(); q.setFromEuler(e.set(rnd() * 3, rnd() * 6.3, rnd() * 3)); const u0 = (rnd() * 2 | 0) * .5, v0 = (rnd() * 2 | 0) * .5;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const w = new THREE.Vector3(x * s * .5, y * s * .5, 0).applyQuaternion(q).add(p); P.push(w.x, w.y, w.z); N.push(o.x, o.y + .35, o.z); T.push(u0 + (x * .5 + .5) * .5, v0 + (y * .5 + .5) * .5) } I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4 });
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); G.setIndex(I); return G });
  for (let k = 0; k < 3; k++) { const L = info.trees.filter(t => t.k === k), a = new THREE.InstancedMesh(trees[k].geometry, mk('bark'), L.length), b = new THREE.InstancedMesh(cardGeo[k], blM, L.length); L.forEach((t, i) => { M.compose(v3(t.p), q.setFromEuler(e.set(0, t.r, 0)), new THREE.Vector3(t.s, t.s, t.s)); a.setMatrixAt(i, M); b.setMatrixAt(i, M) }); trees[k].updateMatrix(); a.castShadow = b.castShadow = true; b.receiveShadow = a.receiveShadow = true; a.frustumCulled = b.frustumCulled = false; g.add(a, b) }

  // distant conifers
  const fir = await A.tex('fir.webp', { srgb: true, repeat: false }), fg = quad.clone(); fg.translate(0, .5, 0); { const nn = fg.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, .8, .6) }
  const fm = new THREE.InstancedMesh(fg, foliage({ map: fir, amb: [.022, .013, .016], sway: .015, cut: .35, trans: .15 }), info.fir.length); info.fir.forEach((f, i) => { M.compose(v3(f), q.setFromEuler(e.set(0, rnd() * 3, 0)), new THREE.Vector3(f[3] * .62, f[3], f[3] * .62)); fm.setMatrixAt(i, M) }); fm.frustumCulled = false; g.add(fm);

  // grass along the path and round the houses
  const ray = new THREE.Raycaster(), ground = g.children.find(o => o.name === 'ground'), pathAt = y => { const P = info.path, i = clamp((y + 14) / 2, 0, P.length - 1.001), a = i | 0; return [lerp(P[a][0], P[a + 1][0], i - a), y, lerp(P[a][2], P[a + 1][2], i - a)] };
  const gp = ground.isMesh ? ground : ground.children[0], pos = gp.geometry.attributes.position, V = new THREE.Vector3(), NU = 111, H = (x, y) => { // height lookup on the ground grid (nearest vertices)
    let b = 1e9, z = 0; const row = clamp(Math.round((y + 22)), 0, 150); for (const e2 of rows[row] || []) { const d = Math.abs(e2[0] - x) + Math.abs(e2[1] - y); if (d < b) { b = d; z = e2[2] } } return z }, rows = [];
  for (let i = 0; i < pos.count; i++) { V.fromBufferAttribute(pos, i).applyMatrix4(gp.matrixWorld); (rows[Math.round(-V.z + 22)] ||= []).push([V.x, -V.z, V.y]) }
  { const n = mobile ? 2600 : 11000, B = []; const C = [], I = [], NN = []; for (let b = 0; b < 7; b++) { const a = rnd() * 6.3, r = rnd() * .13, w = .012, h = .13 + rnd() * .2, lx = (rnd() - .5) * .16, lz = (rnd() - .5) * .16, x = Math.cos(a) * r, z = Math.sin(a) * r, i = B.length / 3; B.push(x - w, 0, z, x + w, 0, z, x + lx, h, z + lz); for (let k = 0; k < 3; k++) { const c = k === 2 ? 1 : .35; C.push(.13 * c, .2 * c, .05 * c); NN.push(0, 1, 0) } I.push(i, i + 1, i + 2) }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(B, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); G.setIndex(I);
    const im = new THREE.InstancedMesh(G, foliage({ map: null, amb: [.09, .04, .034], sway: .05, cut: 0, trans: .5, tint: true }), n); let k = 0, guard = 0;
    while (k < n && guard++ < n * 4) { const y = -12 + rnd() * 100, p = pathAt(y), s = rnd() < .5 ? -1 : 1, d = 1.75 + Math.pow(rnd(), 1.7) * 9, x = p[0] + s * d; if (info.houses.some(h => Math.hypot(h.pos[0] - x, h.pos[1] - y) < 5.6 || (Math.abs(h.pos[1] - 1 - y) < 1.8 && (x - p[0]) * h.side > 0))) continue; const sc = .7 + rnd() * .9; M.compose(new THREE.Vector3(x, H(x, y) - .03, -y), q.setFromEuler(e.set(0, rnd() * 6.3, 0)), new THREE.Vector3(sc, sc * (.7 + rnd() * .7), sc)); im.setMatrixAt(k++, M) } im.count = k; im.frustumCulled = false; im.receiveShadow = true; g.add(im) }

  // paper lanterns, gently swinging
  const lp = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = Math.sin(Math.PI * (.12 + .76 * t)); lp.push(new THREE.Vector2(.19 * Math.pow(a, .55) + (i % 2 ? .008 : 0), -.46 * (1 - t))) }
  const cg = new THREE.LatheGeometry(lp, 16), cM = new THREE.ShaderMaterial({ fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), vertexShader: `uniform float uT;varying vec2 u;varying vec3 n;\n#include <fog_pars_vertex>\nvoid main(){u=uv;vec4 w=instanceMatrix*vec4(position,1.);float p=w.x*2.+w.z;float a=sin(uT*1.3+p)*.07;w.x+=a*position.y;w.z+=cos(uT*1.1+p)*.05*position.y;n=normalize(normalMatrix*normal);vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `varying vec2 u;varying vec3 n;\n#include <common>\n#include <fog_pars_fragment>\nvoid main(){float r=.82+.18*sin(u.y*88.);float f=.4+.6*abs(n.z);float c=exp(-pow((u.y-.45)*2.6,2.));vec3 k=mix(vec3(1.5,.13,.05),vec3(3.4,.95,.28),c*f)*r;gl_FragColor=vec4(k,1.);\n#include <fog_fragment>\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  cM.onBeforeCompile = s => { s.uniforms.uT = U.time };
  const lan = new THREE.InstancedMesh(cg, cM, info.lanterns.length), rim = new THREE.InstancedMesh(new THREE.CylinderGeometry(.095, .095, .5, 12, 1).translate(0, -.23, 0), baked({ color: [.03, .02, .018], rough: .5 }), info.lanterns.length);
  info.lanterns.forEach((l, i) => { M.compose(v3(l), q.identity(), new THREE.Vector3(l[3], l[3], l[3])); lan.setMatrixAt(i, M); rim.setMatrixAt(i, M) }); lan.frustumCulled = rim.frustumCulled = false; g.add(lan, rim);

  // house signs and entrance curtains
  const canvasTex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = A.aniso; return t };
  const NAME = { '3d': '3D PRINTING', art: 'ART & DRAWING', custom: 'CUSTOM DESIGNS', design: 'CREATIVE DESIGNS' }, KJ = { '3d': '造形', art: '絵画', custom: '特注', design: '創作' }, serif = 'Cinzel, "Shippori Mincho", "Noto Serif JP", serif', signs = [];
  info.houses.forEach(h => {
    const sg = canvasTex(1024, 192, c => { c.fillStyle = '#1a0e09'; c.fillRect(0, 0, 1024, 192); c.strokeStyle = '#8c6a35'; c.lineWidth = 8; c.strokeRect(12, 12, 1000, 168); c.fillStyle = '#e6c27a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 82px ${serif}`; c.fillText(NAME[h.id], 512, 102, 940) });
    const m = baked({ map: sg, rough: .5, amb: [.95, .45, .22] }), b = new THREE.Mesh(new THREE.BoxGeometry(3.3, .62, .07), [mk('lattice'), mk('lattice'), mk('lattice'), mk('lattice'), m, mk('lattice')]); b.position.copy(v3(h.sign)); b.rotation.set(-.12, h.yaw, 0, 'YXZ'); b.castShadow = true; g.add(b); signs.push(b);
    const w = h.noren[3]; for (const s of [-1, 1]) { const t = canvasTex(256, 384, c => { c.fillStyle = '#7d0f12'; c.fillRect(0, 0, 256, 384); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,140,120'},.035)`; c.fillRect(Math.random() * 256, 0, 1.4, 384) } c.fillStyle = '#efe3cf'; c.font = `700 170px "Shippori Mincho","Noto Serif JP","Yu Mincho",serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(KJ[h.id][s < 0 ? 0 : 1], 128, 200) });
      const n = new THREE.Mesh(new THREE.PlaneGeometry(w / 2 - .03, .95, 6, 6).translate(0, -.475, 0), foliage({ map: t, amb: [.5, .2, .1], sway: .012, cut: 0, trans: .8 })); n.position.copy(v3(h.noren)); n.rotation.y = h.yaw; n.position.add(new THREE.Vector3(s * w / 4, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), h.yaw)); g.add(n) } });

  // drifting petals
  const pn = mobile ? 160 : 520, pg = new THREE.InstancedBufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -.7, 0, 1, -.7, 0, 1.1, .7, .3, -1.1, .7, .3], 3)); pg.setIndex([0, 1, 2, 0, 2, 3]); pg.setAttribute('s', new THREE.InstancedBufferAttribute(new Float32Array(pn * 4).map(() => rnd()), 4)); pg.instanceCount = pn;
  const pM = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Vector3() }, uT: U.time }, vertexShader: `attribute vec4 s;uniform float uT;uniform vec3 c;varying float l;varying vec2 k;void main(){vec3 b=vec3(26.,8.5,30.);float sp=.35+s.w*.5;vec3 p=vec3(s.x*b.x+uT*(.35+.3*s.z)+sin(uT*.7+s.w*20.)*.8,s.y*b.y-uT*sp*.55,s.z*b.z+cos(uT*.5+s.x*20.)*.7);p=mod(p-c,b)-b*vec3(.5,.18,.75)+c;float a=uT*(1.+s.x*2.)+s.y*9.,d=uT*(.8+s.z)+s.x*9.;vec3 q=position*.034;q.yz=mat2(cos(a),-sin(a),sin(a),cos(a))*q.yz;q.xz=mat2(cos(d),-sin(d),sin(d),cos(d))*q.xz;l=.55+.45*abs(sin(a+d));k=position.xy;gl_Position=projectionMatrix*viewMatrix*vec4(p+q,1.);}`,
    fragmentShader: `varying float l;varying vec2 k;void main(){if(dot(k*vec2(.85,1.25),k*vec2(.85,1.25))>1.)discard;gl_FragColor=vec4(vec3(.4,.13,.15)*l,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const petals = new THREE.Mesh(pg, pM); petals.frustumCulled = false; g.add(petals);

  // ground mist and embers
  const mg = new THREE.PlaneGeometry(1, 1), mM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: U.time }, vertexShader: `varying vec2 u;varying float o,f;uniform float uT;void main(){u=uv;vec4 c=instanceMatrix*vec4(0.,0.,0.,1.);o=c.x*.13+c.z*.07;c.x+=sin(uT*.06+o*9.)*4.;float sx=length(instanceMatrix[0].xyz),sy=length(instanceMatrix[1].xyz);vec4 m=viewMatrix*c;f=smoothstep(5.,16.,-m.z);m.xy+=position.xy*vec2(sx,sy);gl_Position=projectionMatrix*m;}`,
    fragmentShader: `uniform float uT;varying vec2 u;varying float o,f;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(h(i),h(i+vec2(1,0)),q.x),mix(h(i+vec2(0,1)),h(i+1.),q.x),q.y);}void main(){vec2 q=u*vec2(4.,2.)+vec2(uT*.03+o*7.,o*3.);float d=n(q)*.6+n(q*2.1+uT*.03)*.3+n(q*4.3)*.15;float e=smoothstep(0.,.35,u.x)*smoothstep(1.,.65,u.x)*smoothstep(0.,.3,u.y)*smoothstep(1.,.3,u.y);float a=smoothstep(.3,.85,d)*e*f*.26;gl_FragColor=vec4(vec3(.19,.055,.052),a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const mn = mobile ? 12 : 30, mist = new THREE.InstancedMesh(mg, mM, mn); for (let i = 0; i < mn; i++) { const y = 6 + i / mn * 92, p = pathAt(Math.min(y, 80)), x = p[0] + (rnd() - .5) * 34; M.compose(new THREE.Vector3(x, p[2] + 1.1 + rnd(), -y), q.identity(), new THREE.Vector3(18 + rnd() * 12, 3.2 + rnd() * 2, 1)); mist.setMatrixAt(i, M) } mist.frustumCulled = false; mist.renderOrder = 5; g.add(mist);

  // camera walk: [y along the path, side shift, height, look y, look side shift, look height]
  const K = [[-13.5, .2, 4.6, 12, 0, 4.4], [-5, 0, 2.6, 14, 0, 3.4], [4, .3, 1.85, 18, -3.2, 2.9], [10.8, 1.0, 1.75, 20.5, -8.2, 2.7], [19, .7, 1.75, 34, 2.6, 2.7], [27.2, -1.0, 1.75, 37.5, 8.4, 2.8], [36.5, -.6, 1.75, 51, -2.8, 2.6], [45, 1.0, 1.75, 55.5, -8.4, 2.8], [54, .6, 1.75, 69, 2.6, 2.7], [62, -1.0, 1.75, 72.5, 8.6, 2.9], [71, 0, 1.9, 92, 0, 5], [78, 0, 2.1, 101, -.6, 8.2]];
  const at = (y, dx, h) => { const p = pathAt(Math.min(y, 94)); return new THREE.Vector3(p[0] + dx, p[2] + h, -y) }, cp = new THREE.CatmullRomCurve3(K.map(k => at(k[0], k[1], k[2])), false, 'centripetal'), cl = new THREE.CatmullRomCurve3(K.map(k => at(k[3], k[4], k[5])), false, 'centripetal');
  const STOP = { '3d': 3 / 11, art: 5 / 11, custom: 7 / 11, design: 9 / 11 };
  return { scene, sky: S, info, pathAt, height: H, STOP, group: g,
    pose(p, cam, look, portrait) { p = clamp(p); cp.getPoint(p, cam); cl.getPoint(p, look); if (portrait) { const s = [...info.houses].sort((a, b) => Math.abs(STOP[a.id] - p) - Math.abs(STOP[b.id] - p))[0], k = sm(1 - Math.abs(STOP[s.id] - p) * 14); cam.x += (cam.x - s.pos[0]) * .12 * k } },
    houses: info.houses.map(h => ({ id: h.id, label: v3(h.sign).add(new THREE.Vector3(0, .55, 0)), door: v3(h.door), pos: v3(h.pos), yaw: h.yaw })), signs,
    update(cam) { pM.uniforms.c.value.copy(cam.position) } };
}
