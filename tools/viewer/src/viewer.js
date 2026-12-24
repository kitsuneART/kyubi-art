// KYUBI ART: shows a product's own 3D model (.glb) from every side. Loaded only when it is opened.
// White light and neutral tone mapping: the colours stay those of the owner's file. Nothing is added but a shadow on the floor.
import { Box3, DirectionalLight, Group, Mesh, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, Spherical, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const load = (url, tell) => { const L = new GLTFLoader(); if (!url.startsWith('data:')) return L.loadAsync(url, e => { if (tell && e.lengthComputable && e.total) tell(Math.min(99, Math.round(e.loaded / e.total * 100))) }); // data: links are read here, the page's security rules do not fetch them
  const s = atob(url.slice(url.indexOf(',') + 1)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return L.parseAsync(a.buffer, '') };

export async function openModel({ box, url, label = '', reduced = false, onLost, onProgress }) {
  const gl = new WebGLRenderer({ antialias: true, alpha: true }); gl.outputColorSpace = SRGBColorSpace; gl.toneMapping = NeutralToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap; gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  let dead = false, raf = 0, ro = null, ctl = null; const scene = new Scene(), cam = new PerspectiveCamera(32, 1, .02, 50);
  const close = () => { if (dead) return; dead = true; cancelAnimationFrame(raf); ro && ro.disconnect(); ctl && ctl.dispose(); scene.traverse(o => { o.geometry && o.geometry.dispose(); [].concat(o.material || []).forEach(m => { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose() }) }); scene.environment && scene.environment.dispose(); gl.dispose(); gl.forceContextLoss(); gl.domElement.remove() };
  try {
    const pm = new PMREMGenerator(gl); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .5; pm.dispose();
    const key = new DirectionalLight(0xffffff, 1.15); key.position.set(1.8, 4, 2.4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.normalBias = .02; Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: .5, far: 9 }); const rim = new DirectionalLight(0xffffff, .7); rim.position.set(-2.5, 1.8, -2.5); scene.add(key, rim);
    const o = (await load(url, onProgress)).scene, g = new Group(); if (dead) return close; o.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true }); g.add(o); scene.add(g);
    const floor = new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial({ opacity: .5 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const fit = () => { g.scale.setScalar(1); o.position.set(0, 0, 0); g.updateMatrixWorld(true); const b = new Box3().setFromObject(o), s = b.getSize(new Vector3()), k = 2 / Math.max(s.x, s.y, s.z); if (!isFinite(k)) throw Error('empty model'); o.position.sub(b.getCenter(new Vector3())); g.scale.setScalar(k); floor.position.y = -s.y * k / 2 - .004 }; fit();
    cam.position.set(1.6, 1.1, 5); let want = 0; const near = 1.15, far = 9; ctl = new OrbitControls(cam, gl.domElement); Object.assign(ctl, { enableDamping: !reduced, enablePan: false, minDistance: near, maxDistance: far, autoRotate: !reduced, autoRotateSpeed: 1.4 }); ctl.addEventListener('start', () => { ctl.autoRotate = false; want = 0 }); ctl.saveState();
    const draw = () => gl.render(scene, cam), size = () => { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; gl.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 32 * Math.min(1.35, h / w) : 32; cam.updateProjectionMatrix(); draw() };
    const zoom = f => { ctl.autoRotate = false; const d = Math.min(far, Math.max(near, (want || cam.position.length()) * f)); if (reduced) { cam.position.setLength(d); ctl.update(); draw() } else want = d };
    const turn = (a, b) => { ctl.autoRotate = false; const p = new Spherical().setFromVector3(cam.position); p.theta += a; p.phi += b; p.makeSafe(); cam.position.setFromSpherical(p); ctl.update(); draw() };
    close.set = ({ color, rough, rotation }) => { o.traverse(m => { if (m.isMesh) { m.material.color.set(color); m.material.roughness = rough } }); o.children[0].quaternion.fromArray(rotation); fit(); draw() }; // admin preview of a converted STL
    close.zoom = zoom; close.reset = () => { want = 0; ctl.reset(); draw() }; gl.domElement.tabIndex = 0; gl.domElement.setAttribute('role', 'img'); gl.domElement.setAttribute('aria-label', label);
    gl.domElement.addEventListener('keydown', e => { const f = { ArrowLeft: () => turn(-.2, 0), ArrowRight: () => turn(.2, 0), ArrowUp: () => turn(0, -.15), ArrowDown: () => turn(0, .15), '+': () => zoom(.8), '=': () => zoom(.8), '-': () => zoom(1.25) }[e.key]; if (f) { e.preventDefault(); f() } });
    gl.domElement.className = 'v3'; gl.domElement.addEventListener('webglcontextlost', () => { if (!dead) { close(); onLost && onLost() } });
    if (dead) return close; box.append(gl.domElement); ro = new ResizeObserver(size); ro.observe(box); size();
    if (reduced) ctl.addEventListener('change', draw); else { const tick = () => { raf = requestAnimationFrame(tick); if (!document.hidden) { if (want) { const d = cam.position.length(), n = d + (want - d) * .14; cam.position.setLength(n); if (Math.abs(n - want) < .004) want = 0 } ctl.update(); draw() } }; tick() }
    return close;
  } catch (e) { close(); throw e }
}
