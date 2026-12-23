// KYUBI ART: turns a product's 3D model (.glb) inside its picture frame. Loaded only when a visitor asks for it.
import { ACESFilmicToneMapping, Box3, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PMREMGenerator, RingGeometry, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const load = url => { const L = new GLTFLoader(); if (!url.startsWith('data:')) return L.loadAsync(url); // data: links are read here, the page's security rules do not fetch them
  const s = atob(url.slice(url.indexOf(',') + 1)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return L.parseAsync(a.buffer, '') };

export async function openModel({ box, url, reduced = false, red = '#c1121f', onLost }) {
  const gl = new WebGLRenderer({ antialias: true, alpha: true }); gl.outputColorSpace = SRGBColorSpace; gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  let dead = false, raf = 0, ro = null, ctl = null; const scene = new Scene(), cam = new PerspectiveCamera(32, 1, .1, 50);
  const close = () => { if (dead) return; dead = true; cancelAnimationFrame(raf); ro && ro.disconnect(); ctl && ctl.dispose(); scene.traverse(o => { o.geometry && o.geometry.dispose(); [].concat(o.material || []).forEach(m => { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose() }) }); scene.environment && scene.environment.dispose(); gl.dispose(); gl.forceContextLoss(); gl.domElement.remove() };
  try {
    const pm = new PMREMGenerator(gl); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .7; pm.dispose();
    const key = new DirectionalLight(0xfff1e0, 2.2); key.position.set(2, 3, 2.5); const rim = new DirectionalLight(new Color(red), 3); rim.position.set(-2.5, 1.5, -2.5); scene.add(key, rim);
    const o = (await load(url)).scene, b = new Box3().setFromObject(o), s = b.getSize(new Vector3()), c = b.getCenter(new Vector3()), k = 2 / Math.max(s.x, s.y, s.z); if (!isFinite(k)) throw Error('empty model');
    const g = new Group(); o.position.sub(c); g.add(o); g.scale.setScalar(k); scene.add(g);
    const ring = new Mesh(new RingGeometry(1.32, 1.335, 96), new MeshBasicMaterial({ color: red, transparent: true, opacity: .55 })); ring.rotation.x = -Math.PI / 2; ring.position.y = -s.y * k / 2 - .02; scene.add(ring);
    cam.position.set(1.6, 1.1, 5); ctl = new OrbitControls(cam, gl.domElement); Object.assign(ctl, { enableDamping: !reduced, enablePan: false, minDistance: 2.6, maxDistance: 8, autoRotate: !reduced, autoRotateSpeed: 1.4 }); ctl.addEventListener('start', () => { ctl.autoRotate = false });
    const draw = () => gl.render(scene, cam), size = () => { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; gl.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 32 * Math.min(1.35, h / w) : 32; cam.updateProjectionMatrix(); draw() };
    gl.domElement.className = 'v3'; gl.domElement.addEventListener('webglcontextlost', () => { if (!dead) { close(); onLost && onLost() } });
    if (dead) return close; box.append(gl.domElement); ro = new ResizeObserver(size); ro.observe(box); size();
    if (reduced) ctl.addEventListener('change', draw); else { const tick = () => { raf = requestAnimationFrame(tick); if (!document.hidden) { ctl.update(); draw() } }; tick() }
    return close;
  } catch (e) { close(); throw e }
}
