// KYUBI world: one renderer, three places (village, room, hall), driven by the page
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import gsap from 'gsap';
import { Assets, U, lerp, clamp, sm } from './kit.js';
import { createVillage } from './village.js';
import { createRoom, PER } from './rooms.js';
import { createHall } from './hall.js';
import { createFox } from './fox.js';
export { PER };
gsap.ticker.lagSmoothing(0); // fades and camera moves keep real time on slow devices instead of stretching
export async function createWorld({ canvas, base, mobile, night, reduced, onLabels, onEnter, onProduct, onLost, onSlow }) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: mobile, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false });
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.shadowMap.autoUpdate = false;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stop(); onLost && onLost() });
  U.night.value = night ? 1 : 0; const A = new Assets(base, mobile, gl), cam = new THREE.PerspectiveCamera(50, 1, .08, 420), look = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const S = { place: 'none', p: 0, tp: 0, mx: 0, my: 0, tx: 0, ty: 0, fly: 0, w: 1, h: 1, dim: 0, hall: false }, black = document.createElement('div'); black.className = 'w3-fade'; canvas.after(black); let village, room, hall, fox, token = 0, running = false, raf = 0, last = 0, busy = false, lastList = null, foxing = false;
  let q = mobile ? Math.min(devicePixelRatio || 1, 1.4) : Math.min(devicePixelRatio || 1, 1.5), comp = null, bloom = null, rp = null;
  if (!mobile) { comp = new EffectComposer(gl, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })); rp = new RenderPass(new THREE.Scene(), cam); bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .4, .65, .92); comp.addPass(rp); comp.addPass(bloom); comp.addPass(new OutputPass()) }
  const portrait = () => S.w / S.h < .95;
  function resize(w, h) { S.w = w; S.h = h; gl.setPixelRatio(q); gl.setSize(w, h, false); if (comp) { comp.setPixelRatio(q); comp.setSize(w, h) } cam.aspect = w / h; cam.fov = portrait() ? 66 : clamp(58 - (w / h - 1) * 8, 46, 58); cam.updateProjectionMatrix() }
  const place = () => ({ village, room, hall })[S.place], scene = () => place() && place().scene;
  // light the fox like its surroundings
  const L = { dir: new THREE.Vector3(), key: new THREE.Color(), sky: new THREE.Color(), gnd: new THREE.Color(), warm: new THREE.Color(), warmP: new THREE.Vector3(), fog: new THREE.Color(), fogD: .01 }, mixC = (c, a, b, n) => c.setRGB(lerp(a[0], b[0], n), lerp(a[1], b[1], n), lerp(a[2], b[2], n));
  function foxLight() { const n = U.night.value; if (S.place === 'village') { const k = village.sky; L.dir.copy(k.dir); L.key.copy(k.key.color).multiplyScalar(k.key.intensity * .3); mixC(L.sky, [.42, .47, .56], [.34, .27, .3], n); mixC(L.gnd, [.2, .2, .15], [.12, .055, .055], n); mixC(L.warm, [0, 0, 0], [1.6, .72, .34], n); let b = null, d = 1e9; for (const l of village.info.lanterns) { const e = Math.hypot(l[0] - fox.st.x, -l[1] - fox.st.z); if (e < d) { d = e; b = l } } if (b) L.warmP.lerp(tmp.set(b[0], b[2] - .3, -b[1]), .08) } else { L.dir.set(.25, .9, .35).normalize(); mixC(L.key, [.55, .52, .47], [.46, .33, .28], n); mixC(L.sky, [.42, .41, .4], [.24, .165, .15], n); mixC(L.gnd, [.2, .17, .14], [.09, .05, .04], n); mixC(L.warm, [0, 0, 0], [.5, .28, .16], n); L.warmP.set(0, 3, fox.st.z) } const f = scene().fog; L.fog.copy(f.color); L.fogD = f.density; return L }
  const foxGround = (x, z) => { if (S.place !== 'village') return .0; const p = village.pathAt(-z); return Math.abs(x - p[0]) < 1.7 ? p[2] + .07 : village.height(x, -z) + .03 };
  const foxGoal = () => { if (S.place === 'village') { const cy = -cam.position.z, a = clamp(cy + (portrait() ? 5.6 : 6.4), -4, 90), p = village.pathAt(a); let sx = portrait() ? .35 : -.9; for (const h of village.info.houses) { const k = Math.exp(-(((cy - h.pos[1] + 9.2) / 3.4) ** 2)); sx = lerp(sx, h.side * 1.15, k) } return tmp2.set(p[0] + sx, 0, -a) } const d = Math.min(room.D - 2.2, -cam.position.z + 4.6); return tmp2.set(room.count === 1 ? (portrait() ? 1.0 : 1.95) : .75, 0, room.count === 1 ? Math.max(-9.3, -d) : -d) };
  function moveFox(dt) { if (!fox || S.place !== 'room') return; const g = foxGoal(), far = Math.hypot(g.x - fox.st.x, g.z - fox.st.z); const close = S.place === 'room' && fox.st.z > cam.position.z - 1.9; /* beside or behind the visitor */ if (!fox.st.init || far > 17 || close) { const back = g.z > fox.st.z ? -4 : 5; const x = g.x, z = g.z + (S.place === 'room' ? .5 : fox.st.init ? back * -.6 : -2.5); fox.place(x, foxGround(x, z), z, Math.atan2(cam.position.x - x, cam.position.z - z) + .7) } fox.update(dt, { x: g.x, z: g.z }, foxGround, tmp.copy(cam.position), foxLight()) }
  function labels() { if (!onLabels) return; const out = []; const pr = (v, id, near, far) => { tmp.copy(v); const d = tmp.distanceTo(cam.position); tmp.project(cam); if (tmp.z < 1 && Math.abs(tmp.x) < 1.15 && Math.abs(tmp.y) < 1.2) out.push({ id, x: (tmp.x * .5 + .5) * S.w, y: (-tmp.y * .5 + .5) * S.h, a: sm((far - d) / (far - near)), d }) }; if (S.fly < .02) { if (S.place === 'village') village.houses.forEach(h => pr(h.label, h.id, 13, 21)); else if (S.place === 'room') room.items().forEach(i => pr(i.label, i.id, 4.4, 7)) } onLabels(S.place, out) }
  function frame(dt, still) {
    const P = place(); if (!P) return; U.time.value += still ? 0 : dt; const k = still ? 1 : 1 - Math.exp(-dt * 3.4); S.mx = lerp(S.mx, S.tx, k); S.my = lerp(S.my, S.ty, k);
    if (!S.fly) P.pose(S.p, cam.position, look, portrait()); else { const f = S.flyTo; P.pose(S.p, cam.position, look, portrait()); cam.position.lerp(f.pos, S.fly); look.lerp(f.look, Math.min(1, S.fly * 1.5)) }
    if (!still && S.place === 'village') { cam.position.y += Math.sin(U.time.value * .6) * .012; cam.position.x += Math.sin(U.time.value * .43) * .015 }
    if (api._close && fox) { const c = api._close; cam.position.set(fox.st.x + c[0], fox.st.y + c[1], fox.st.z + c[2]); look.set(fox.st.x, fox.st.y + c[3], fox.st.z) }
    cam.up.set(0, 1, 0); cam.lookAt(look); cam.rotateY(-S.mx * (S.place === 'hall' ? .05 : .11)); cam.rotateX(-S.my * .045); cam.updateMatrixWorld();
    if (S.place === 'village') { tmp.copy(look).sub(cam.position).setY(0).normalize().multiplyScalar(mobile ? 14 : 19).add(cam.position); village.sky.update(cam, tmp); village.update(cam) } else P.update(cam, dt, still); if (S.place !== 'village') gl.shadowMap.needsUpdate = true;
    moveFox(still ? .016 : dt); if (comp) { const n = U.night.value; bloom.strength = S.place === 'village' ? lerp(.12, .5, n) : S.place === 'room' ? lerp(.1, .34, n) : .3; bloom.threshold = lerp(1.15, .85, n); rp.scene = P.scene; comp.render(dt) } else gl.render(P.scene, cam); labels();
  }
  let slow = 0, cnt = 0, skip = 0; const tick = now => { raf = requestAnimationFrame(tick); const el = now - last; if (S.dim > .97 && ++skip % 4) return; if (mobile && el < 24) return; last = now; const dt = Math.min(.06, el / 1000); frame(dt); if (S.dim > .9 || busy) { slow = 0; return } slow = lerp(slow, el, .06); if (++cnt % 80 === 0 && slow > (mobile ? 46 : 27)) { if (q > .72) { q = Math.max(.7, q * .82); resize(S.w, S.h) } else if (bloom && bloom.enabled) bloom.enabled = false; else if (slow > 140) onSlow && onSlow() } };
  function start() { if (running || reduced) return; running = true; last = performance.now(); raf = requestAnimationFrame(tick) } function stop() { running = false; cancelAnimationFrame(raf) }
  const still = () => { if (place()) { S.p = S.tp; S.mx = S.my = 0; frame(.016, true) } };
  const fade = (o, d = .45) => new Promise(r => gsap.to(black, { opacity: o, duration: reduced ? 0 : d, ease: o ? 'power2.in' : 'power2.out', onComplete: r }));
  async function go(name, data = {}) {
    const my = ++token; busy = true; if (S.place !== 'none') await fade(1, S.fly ? .22 : .4); else black.style.opacity = 1; if (my !== token) return false;
    if (name === 'village' && !village) village = await createVillage(A, gl, mobile); if (name === 'room' && (!room || room.cat !== data.cat)) { const r = await createRoom(A, data.cat, mobile); if (my !== token) return false; if (room) room.dispose(); room = r } if (name === 'hall' && !hall) hall = await createHall(A, mobile); if (my !== token) return false;
    if (name === 'room') { room.fill(data.products, data.page); lastList = data } if (name === 'hall') await Promise.race([hall.set(data.product), new Promise(r => setTimeout(r, 6000))]); if (my !== token) return false;
    S.place = name; S.fly = 0; S.p = S.tp = data.progress || 0; gsap.killTweensOf(S, 'p,fly'); if (name === 'village') { village.sky.lastN = -1 } if (fox) { fox.group.removeFromParent(); if (name === 'room') { scene().add(fox.group); fox.st.init = false } }
    if (gl.extensions.has('KHR_parallel_shader_compile')) try { place().pose(S.p, cam.position, look, portrait()); if (comp) gl.setRenderTarget(comp.readBuffer); const c = gl.compileAsync(scene(), cam); gl.setRenderTarget(null); await Promise.race([c, new Promise(r => setTimeout(r, 8000))]) } catch (e) { } if (my !== token) return false; // shaders compile without freezing the page
    gl.shadowMap.needsUpdate = true; frame(.016, reduced); if (fox && name === 'room') for (let i = 0; i < 3; i++) frame(.016, reduced); if (!reduced) start(); busy = false; if (name === 'room') api.loadFox().catch(e => console.warn('fox:', e)); await fade(0, .8); return true;
  }
  const pick = (x, y) => { mouse.set(x / S.w * 2 - 1, -(y / S.h) * 2 + 1); ray.setFromCamera(mouse, cam); if (S.place === 'village') { let b = null, d = 1e9; for (const h of village.houses) { const box = new THREE.Box3().setFromCenterAndSize(tmp.copy(h.pos).setY(h.pos.y + 2.8), tmp2.set(8.5, 5.6, 8.5)), hit = ray.ray.intersectBox(box, new THREE.Vector3()); if (hit) { const e = hit.distanceTo(cam.position); if (e < d && e < 26) { d = e; b = h.id } } } return b && { house: b } } if (S.place === 'room') { const h = ray.intersectObjects(room.items().map(i => i.hit), false)[0]; return h && { product: h.object.userData.id } } return null };
  const api = {
    go, start, stop, resize, still, pick, place: () => S.place, stops: () => village ? village.STOP : { '3d': 3 / 11, art: 5 / 11, custom: 7 / 11, design: 9 / 11 },
    // the fox lives inside the houses only: it is fetched on the first visit to one, never for the village
    async loadFox() { if (fox || foxing || S.place !== 'room') return; foxing = true; try { fox = await createFox(A, mobile); if (S.place === 'room') { scene().add(fox.group); fox.st.init = false } if (reduced) still() } finally { foxing = false } }, async preload() { try { await createHallOnce() } catch (e) { } },
    progress(p) { S.tp = p; if (reduced) { S.p = p; return } gsap.to(S, { p, duration: 1.15, ease: 'power3.out', overwrite: 'auto' }) }, pointer(x, y) { S.tx = x; S.ty = y }, dim(d) { S.dim = d },
    light(n, instant) { if (instant || reduced) { U.night.value = n ? 1 : 0; still() } else gsap.to(U.night, { value: n ? 1 : 0, duration: 4.2, ease: 'sine.inOut', overwrite: true }) }, night: () => U.night.value,
    enter(id) { const h = village && village.houses.find(x => x.id === id); if (!h || reduced) return Promise.resolve(); const f = new THREE.Vector3(Math.sin(h.yaw), 0, Math.cos(h.yaw)); S.flyTo = { pos: h.door.clone().addScaledVector(f, .4).setY(h.pos.y + 2.1), look: h.door.clone().addScaledVector(f, -6).setY(h.pos.y + 2) }; return new Promise(r => gsap.to(S, { fly: 1, duration: 1.5, ease: 'power2.inOut', onComplete: r })) },
    update(data) { if (S.place === 'room' && room.cat === data.cat) { const a = JSON.stringify([lastList.products, lastList.page]), b = JSON.stringify([data.products, data.page]); if (a !== b) { lastList = data; room.fill(data.products, data.page); if (reduced) still() } } },
    drag(dx) { hall && hall.drag(dx) }, dragging(b) { if (hall) hall.st.drag = b }, image(u) { hall && hall.image(u); if (reduced) setTimeout(still, 400) }, hasModel: () => hall && hall.hasModel(), reduce(b) { reduced = b; if (b) { stop(); still() } else start() }, info: () => ({ q, place: S.place, calls: gl.info.render.calls, tris: gl.info.render.triangles, gap: slow, fox: fox && { ...fox.st, look: 0 } }), _S: S, _cam: cam, _look: look
  };
  const createHallOnce = async () => { if (!hall) hall = await createHall(A, mobile) };
  return api;
}
