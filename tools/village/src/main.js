// KYUBI world: one renderer, three places (village, room, hall), driven by the page
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import gsap from 'gsap';
import { Assets, U, lerp, clamp, sm } from './kit.js';
import { createVillage } from './village.js';
import { createRoom, PER } from './rooms.js';
import { createHall } from './hall.js';
import { studio } from './show.js';
// Last pass: film look and screen colours. Where alpha is 0 (product photos) the picture passes through with its own colours.
const FILM = { uniforms: { tDiffuse: { value: null }, toneMappingExposure: { value: 1 } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4( position.xy, 0., 1. ); }', fragmentShader: `#define TM
#include <tonemapping_pars_fragment>
uniform sampler2D tDiffuse; varying vec2 u; float rn( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
void main() { vec4 t = max( texture2D( tDiffuse, u ), 0. ); vec3 c = mix( min( t.rgb, 1. ), CustomToneMapping( t.rgb ), clamp( t.a, 0., 1. ) ); gl_FragColor = sRGBTransferOETF( vec4( c, 1. ) ); gl_FragColor.rgb += ( rn( gl_FragCoord.xy ) - .5 ) / 255.; }` };
export { PER };
gsap.ticker.lagSmoothing(0); // fades and camera moves keep real time on slow devices instead of stretching
export async function createWorld({ canvas, base, mobile, reduced, onLabels, onEnter, onProduct, onLost, onSlow }) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: mobile, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false });
  gl.toneMapping = THREE.CustomToneMapping; gl.info.autoReset = false; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.shadowMap.autoUpdate = false;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stop(); onLost && onLost() });
  const A = new Assets(base, mobile, gl), cam = new THREE.PerspectiveCamera(50, 1, .08, 260), look = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const S = { place: 'none', p: 0, tp: 0, mx: 0, my: 0, tx: 0, ty: 0, fly: 0, w: 1, h: 1, dim: 0, hall: false }, black = document.createElement('div'); black.className = 'w3-fade'; canvas.after(black); let village, room, hall, hallJob, token = 0, running = false, raf = 0, last = 0, busy = false, lastList = null;
  let q = mobile ? Math.min(devicePixelRatio || 1, 1.4) : Math.min(devicePixelRatio || 1, 1.5), comp = null, bloom = null, rp = null, film = null, env = null; const indoors = () => env ||= studio(gl);
  if (!mobile) { comp = new EffectComposer(gl, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })); rp = new RenderPass(new THREE.Scene(), cam); bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .10, .6, 1.1); if (bloom.blendMaterial) Object.assign(bloom.blendMaterial, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); film = new ShaderPass(new THREE.ShaderMaterial({ ...FILM, toneMapped: false })); comp.addPass(rp); comp.addPass(bloom); comp.addPass(film) }
  const portrait = () => S.w / S.h < .95;
  function resize(w, h) { S.w = w; S.h = h; gl.setPixelRatio(q); gl.setSize(w, h, false); if (comp) { comp.setPixelRatio(q); comp.setSize(w, h) } cam.aspect = w / h; cam.fov = portrait() ? 66 : clamp(58 - (w / h - 1) * 8, 46, 58); cam.updateProjectionMatrix() }
  const place = () => ({ village, room, hall })[S.place], scene = () => place() && place().scene;
  function labels() { if (!onLabels) return; const out = []; const pr = (v, id, near, far) => { tmp.copy(v); const d = tmp.distanceTo(cam.position); tmp.project(cam); if (tmp.z < 1 && Math.abs(tmp.x) < 1.15 && Math.abs(tmp.y) < 1.2) out.push({ id, x: (tmp.x * .5 + .5) * S.w, y: (-tmp.y * .5 + .5) * S.h, a: sm((far - d) / (far - near)), d }) }; if (S.fly < .02) { if (S.place === 'village') village.houses.forEach(h => pr(h.label, h.id, 13, 21)); else if (S.place === 'room') room.items().forEach(i => pr(i.label, i.id, 4.4, 7)) } onLabels(S.place, out) }
  function frame(dt, still) {
    const P = place(); if (!P) return; U.time.value += still ? 0 : dt; const k = still ? 1 : 1 - Math.exp(-dt * 3.4); S.mx = lerp(S.mx, S.tx, k); S.my = lerp(S.my, S.ty, k);
    if (!S.fly) P.pose(S.p, cam.position, look, portrait()); else { const f = S.flyTo; P.pose(S.p, cam.position, look, portrait()); cam.position.lerp(f.pos, S.fly); look.lerp(f.look, Math.min(1, S.fly * 1.5)) }
    if (!still && S.place === 'village') { cam.position.y += Math.sin(U.time.value * .6) * .012; cam.position.x += Math.sin(U.time.value * .43) * .015 }
    cam.up.set(0, 1, 0); cam.lookAt(look); cam.rotateY(-S.mx * (S.place === 'hall' ? .05 : .11)); cam.rotateX(-S.my * .045); cam.updateMatrixWorld();
    if (S.place === 'village') { gl.info.reset(); village.update(cam, look) } else { gl.info.reset(); if (P.update(cam, dt, still)) gl.shadowMap.needsUpdate = true } gl.toneMappingExposure = P.exposure;
    if (comp) { film.uniforms.toneMappingExposure.value = P.exposure; bloom.strength = S.place === 'village' ? .075 : .05; rp.scene = P.scene; comp.render(dt) } else gl.render(P.scene, cam); labels();
  }
  let slow = 0, cnt = 0, skip = 0; const tick = now => { raf = requestAnimationFrame(tick); const el = now - last; if (S.dim > .97 && ++skip % 4) return; if (mobile && el < 24) return; last = now; const dt = Math.min(.06, el / 1000); frame(dt); if (S.dim > .9 || busy) { slow = 0; return } slow = lerp(slow, el, .06); if (++cnt % 80 === 0 && slow > (mobile ? 46 : 27)) { if (q > .72) { q = Math.max(.7, q * .82); resize(S.w, S.h) } else if (bloom && bloom.enabled) bloom.enabled = false; else if (slow > 140) onSlow && onSlow() } };
  function start() { if (running || reduced) return; running = true; last = performance.now(); raf = requestAnimationFrame(tick) } function stop() { running = false; cancelAnimationFrame(raf) }
  const still = () => { if (place()) { S.p = S.tp; S.mx = S.my = 0; frame(.016, true) } };
  const fade = (o, d = .45) => new Promise(r => gsap.to(black, { opacity: o, duration: reduced ? 0 : d, ease: o ? 'power2.in' : 'power2.out', onComplete: r }));
  async function go(name, data = {}) {
    const my = ++token; busy = true; if (S.place !== 'none') await fade(1, S.fly ? .22 : .4); else black.style.opacity = 1; if (my !== token) return false;
    if (name === 'village' && !village) village = await createVillage(A, gl, mobile); if (name === 'room' && (!room || room.cat !== data.cat)) { const r = await createRoom(A, data.cat, mobile, indoors()); if (my !== token) return false; if (room) room.dispose(); room = r } if (name === 'hall' && !hall) await createHallOnce(); if (my !== token) return false;
    if (name === 'room') { room.fill(data.products, data.page); lastList = data } if (name === 'hall') await Promise.race([hall.set(data.product), new Promise(r => setTimeout(r, 6000))]); if (my !== token) return false;
    S.place = name; S.fly = 0; S.p = S.tp = data.progress || 0; gsap.killTweensOf(S, 'p,fly'); if (name === 'village') village.sky.at.x = 1e9; else if (name === 'room') gl.shadowMap.needsUpdate = true;
    if (gl.extensions.has('KHR_parallel_shader_compile')) try { place().pose(S.p, cam.position, look, portrait()); if (comp) gl.setRenderTarget(comp.readBuffer); const c = gl.compileAsync(scene(), cam); gl.setRenderTarget(null); await Promise.race([c, new Promise(r => setTimeout(r, 8000))]) } catch (e) { } if (my !== token) return false; // shaders compile without freezing the page
    if (S.place === 'room') { const r = room; r.changed = () => { if (reduced && S.place === 'room' && room === r) still() } }
    gl.shadowMap.needsUpdate = true; frame(.016, reduced); if (!reduced) start(); busy = false; await fade(0, .8); return true;
  }
  const pick = (x, y) => { mouse.set(x / S.w * 2 - 1, -(y / S.h) * 2 + 1); ray.setFromCamera(mouse, cam); if (S.place === 'village') { let b = null, d = 1e9; for (const h of village.houses) { const box = new THREE.Box3().setFromCenterAndSize(tmp.copy(h.pos).setY(h.pos.y + 2.8), tmp2.set(8.5, 5.6, 8.5)), hit = ray.ray.intersectBox(box, new THREE.Vector3()); if (hit) { const e = hit.distanceTo(cam.position); if (e < d && e < 26) { d = e; b = h.id } } } return b && { house: b } } if (S.place === 'room') { const h = ray.intersectObjects(room.items().map(i => i.hit), false)[0]; return h && { product: h.object.userData.id } } return null };
  const api = {
    go, start, stop, resize, still, pick, place: () => S.place, stops: () => village ? village.STOP : { '3d': 3 / 11, art: 5 / 11, custom: 7 / 11, design: 9 / 11 },
    async preload() { try { await createHallOnce() } catch (e) { } },
    progress(p) { S.tp = p; if (reduced) { S.p = p; return } gsap.to(S, { p, duration: 1.15, ease: 'power3.out', overwrite: 'auto' }) }, pointer(x, y) { S.tx = x; S.ty = y }, dim(d) { S.dim = d },
    enter(id) { const h = village && village.houses.find(x => x.id === id); if (!h || reduced) return Promise.resolve(); const f = new THREE.Vector3(Math.sin(h.yaw), 0, Math.cos(h.yaw)); S.flyTo = { pos: h.door.clone().addScaledVector(f, .4).setY(h.pos.y + 2.1), look: h.door.clone().addScaledVector(f, -6).setY(h.pos.y + 2) }; return new Promise(r => gsap.to(S, { fly: 1, duration: 1.5, ease: 'power2.inOut', onComplete: r })) },
    update(data) { if (S.place === 'room' && room.cat === data.cat) { const a = JSON.stringify([lastList.products, lastList.page]), b = JSON.stringify([data.products, data.page]); if (a !== b) { lastList = data; room.fill(data.products, data.page); if (reduced) still() } } },
    drag(dx) { hall && hall.drag(dx) }, dragging(b) { if (hall) hall.st.drag = b }, image(u) { hall && hall.image(u); if (reduced) setTimeout(still, 400) }, hasModel: () => hall && hall.hasModel(), reduce(b) { reduced = b; if (b) { stop(); still() } else start() }, info: () => ({ q, place: S.place, calls: gl.info.render.calls, tris: gl.info.render.triangles, gap: slow }), _S: S, _cam: cam, _look: look, _gl: gl, _v: () => village, _r: () => room, _h: () => hall, _T: THREE
  };
  const createHallOnce = async () => { if (!hall) hall = await (hallJob ||= createHall(A, mobile, indoors())) }; 
  return api;
}
