// How a product is shown: a real model when it has one, else its photo as a standing panel or a framed picture
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { canvasTex } from './kit.js';
import { openBin, geometry } from './load.js';
import { Library, lit } from './mat.js';
const TL = new THREE.TextureLoader(), GL = new GLTFLoader(); TL.setCrossOrigin('anonymous');
const cache = new Map(), loadGlb = u => { if (!u.startsWith('data:')) return GL.loadAsync(u); const b = atob(u.slice(u.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return GL.parseAsync(a.buffer, '') };
export const photo = url => { if (!url) return Promise.resolve(null); if (!cache.has(url)) { cache.set(url, TL.loadAsync(url).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }).catch(() => null)); if (cache.size > 60) { const k = cache.keys().next().value; cache.get(k).then(t => t && t.dispose()); cache.delete(k) } } return cache.get(url) };
export const blank = text => canvasTex(640, 800, x => { x.fillStyle = '#1a1214'; x.fillRect(0, 0, 640, 800); x.strokeStyle = '#7d1a1f'; x.lineWidth = 3; x.strokeRect(26, 26, 588, 748); x.fillStyle = '#c9b8a8'; x.textAlign = 'center'; x.font = '600 58px Cinzel,serif'; x.fillText('KYUBI ART', 320, 390); x.font = '34px Cairo,sans-serif'; x.fillStyle = '#8f7f76'; x.fillText(text || '', 320, 460, 540) });
// A photo keeps its own colours: it skips the film look of the scene (alpha 0 tells the last pass to leave it alone)
const pm = t => new THREE.ShaderMaterial({ toneMapped: false, uniforms: { t: { value: t } }, vertexShader: 'varying vec2 u;varying vec3 n,v;void main(){u=uv;vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
  fragmentShader: `uniform sampler2D t;varying vec2 u;varying vec3 n,v;void main(){vec4 q=texture2D(t,u);vec3 c=mix(vec3(.9),q.rgb,q.a);float gl=pow(1.-abs(dot(n,v)),4.)*.10;gl_FragColor=vec4(min(vec3(1.),c*(.90+.10*u.y)+gl),0.);\n#include <colorspace_fragment>\n}` });
/** stands and the picture frame, modelled in Blender: loaded once, shared by all rooms */
export const stands = A => A.stands ||= (async () => { const [F, lib] = await Promise.all([openBin(A.url('stands.bin')), Library.open(A)]), K = {}; await lib.textures([...new Set(F.meshes.map(m => m.m))]); F.meshes.forEach(j => (K[j.n] ||= []).push({ geo: geometry(F, j, true), name: j.m })); return { K, lib,
  async make(n, place, shine) { const g = new THREE.Group(); for (const p of K[n]) { const m = new THREE.Mesh(p.geo, await lib.get(p.name, place, { shine })); m.castShadow = m.receiveShadow = true; m.userData.keep = true; g.add(m) } return g },
  frame(w, h, s) { // four mitred lengths of the moulding round an opening of w × h
    const f = K.frame[0].geo, q = f.attributes.position, nn = f.attributes.normal, uv = f.attributes.uv, tt = f.attributes._tint, P = [], N = [], T = [], C = [], I = [], M = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(); for (let k = 0; k < 4; k++) { const L = k % 2 ? h : w, off = k % 2 ? w : h, o = P.length / 3; M.makeRotationZ(k * Math.PI / 2); for (let i = 0; i < q.count; i++) { const e = q.getX(i) > .5 ? 1 : -1, out = q.getZ(i) * s; a.set(e * (L / 2 + out), -off / 2 - out, q.getY(i) * s).applyMatrix4(M); b.set(nn.getX(i), -nn.getZ(i), nn.getY(i)).applyMatrix4(M); P.push(a.x, a.y, a.z); N.push(b.x, b.y, b.z); T.push(uv.getX(i) * s, uv.getY(i) * L); C.push(tt.getX(i), tt.getY(i), tt.getZ(i), 1) } for (let i = 0; i < f.index.count; i++) I.push(f.index.getX(i) + o) }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); G.setAttribute('_tint', new THREE.Float32BufferAttribute(C, 4)); G.setIndex(I); return G } } })();
/** art: framed on a wall (faces +z, centre at origin); otherwise a panel or model standing on the origin.  kit: {frame material, dark, mat board} */
export function exhibit(p, kit, { art = false, size = 1.05, label = '' } = {}) {
  const g = new THREE.Group(); g.userData = { p, h: size, w: size * .8, ready: null, model: null, pic: null };
  const add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o };
  const build = t => { const im = t.image, r = im ? im.width / im.height : .8; let h = size, w = h * r; const mw = art ? size * 1.25 : size * 1.12; if (w > mw) { w = mw; h = w / r }
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), pm(t)); g.userData.pic = pic; g.userData.w = w; g.userData.h = h;
    if (art) { const m = .10 * size; add(new THREE.PlaneGeometry(w + m * 2, h + m * 2), kit.board, 0, 0, .012); add(kit.S.frame(w + .012, h + .012, .10 * size), kit.lip, 0, 0, .0105); add(kit.S.frame(w + m * 2, h + m * 2, 1.05 * size), kit.wood, 0, 0, -.002); pic.position.z = .016; g.add(pic) }
    else { // a thick board carrying the photo, held by a slotted wooden foot
      add(new THREE.BoxGeometry(w + .024, h + .024, .026), kit.dark, 0, h / 2 + .055); pic.position.set(0, h / 2 + .055, .0142); const b2 = pic.clone(); b2.rotation.y = Math.PI; b2.position.z = -.0142; g.add(pic, b2); const s = new THREE.Shape(); s.moveTo(-.09, 0); s.lineTo(.09, 0); s.lineTo(.09, .018); s.quadraticCurveTo(.04, .03, .03, .062); s.lineTo(-.03, .062); s.quadraticCurveTo(-.04, .03, -.09, .018); const G = new THREE.ExtrudeGeometry(s, { depth: w * .62, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 2, curveSegments: 8 }); G.translate(0, 0, -w * .31).rotateY(Math.PI / 2); add(G, kit.dark) } };
  const viaPhoto = () => photo(p.img).then(t => build(t || blank(p.name || label)));
  g.userData.ready = (p.glb && !art ? loadGlb(p.glb).then(r => { const o = r.scene, b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), k = size / Math.max(s.y, s.x * .8, s.z * .8, 1e-6), c = b.getCenter(new THREE.Vector3()), w = new THREE.Group(); if (!isFinite(k) || !(s.length() > 0)) throw Error('empty model'); o.position.set(-c.x, -b.min.y, -c.z); w.add(o); w.scale.setScalar(k); o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true } }); g.add(w); g.userData.model = w; g.userData.h = s.y * k; g.userData.w = Math.max(s.x, s.z) * k }).catch(viaPhoto) : viaPhoto()).then(() => g);
  return g;
}
/** materials an exhibit needs, lit by the light of the room it stands in */
export async function exhibitKit(A, place) {
  const S = await stands(A), keep = m => (m.userData.keep = true, m), wood = keep(await S.lib.get('timber', place, { shine: .5 })), plain = (c, r) => keep(lit(new THREE.MeshStandardMaterial({ color: new THREE.Color(...c), roughness: r }), { place, noTint: true, shine: .4 }));
  return { S, wood, lip: plain([.42, .27, .10], .4), dark: plain([.022, .017, .015], .42), board: plain([.80, .77, .71], .95) };
}
export const swap = (g, url) => photo(url).then(t => { const m = g.userData.pic; if (t && m) { m.material.uniforms.t.value = t; const r = t.image.width / t.image.height, r0 = g.userData.w / g.userData.h; m.scale.set(Math.min(1, r / r0), Math.min(1, r0 / r), 1) } });
/** a quiet studio for reflections indoors: warm lamps above, soft paper light at the sides */
export function studio(gl) {
  const s = new THREE.Scene(), box = (c, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m) }; s.background = new THREE.Color(.030, .022, .017); box([5, 3.6, 2.3], 1.2, 1.2, 1.5, 4, 1); box([4, 2.8, 1.7], .8, 3, -4, 1.5, 1.5); box([1.6, 1.3, 1], 1, 4, 4.4, 1.2, 1); box([1.4, .9, .5], 5, .6, 0, 2.2, -4.5); box([.02, .016, .013], 12, 12, 0, -2, 0);
  const p = new THREE.PMREMGenerator(gl), t = p.fromScene(s, .03, .1, 30).texture; p.dispose(); s.traverse(o => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose() }); return t;
}
