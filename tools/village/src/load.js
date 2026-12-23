// Reads the packed files of the world (written by tools/realism/pack.py): gzip( length, JSON, streams of byte-split differences )
import * as THREE from 'three';
export async function unzip(url) {
  const r = await fetch(url); if (!r.ok) throw Error(url.split('/').pop() + ' ' + r.status); let b = await r.arrayBuffer(); const h = new Uint8Array(b, 0, 2);
  if (h[0] === 0x1f && h[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); return b;
}
const pause = () => new Promise(r => setTimeout(r));
export async function openBin(url) { const b = await unzip(url), n = new DataView(b).getUint32(0, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); return { ...j, d: new Uint8Array(b, 4 + n) } }
function u16(d, o, n, k, out, step) { for (let c = 0; c < k; c++) { const a = o + c * n * 2, b = a + n; let v = 0; for (let i = 0, p = c; i < n; i++, p += step) { const z = d[a + i] | d[b + i] << 8; v = (v + ((z >>> 1) ^ -(z & 1))) & 0xffff; out[p] = v } } return out }
function u8(d, o, n, k, out, step) { for (let c = 0; c < k; c++) { let v = 0; const a = o + c * n; for (let i = 0, p = c; i < n; i++, p += step) { v = (v + d[a + i]) & 255; out[p] = v } } return out }
/** real = true: plain numbers (needed when the piece is placed many times); otherwise 16-bit numbers and a position + scale on the mesh */
export function geometry(f, j, real) {
  const d = f.d, n = j.v, g = new THREE.BufferGeometry(), q = u16(d, j.p, n, 3, new Uint16Array(n * 4), 4); let pos;
  if (real) { const P = new Float32Array(n * 3), s = j.s / 65535; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = j.lo[k] + q[i * 4 + k] * s; pos = new THREE.BufferAttribute(P, 3) } else pos = new THREE.BufferAttribute(q, 4, true);
  g.setAttribute('position', pos); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(u8(d, j.nr, n, 3, new Uint8Array(n * 4), 4).buffer), 4, true));
  const t = u16(d, j.t, n, 2, new Uint16Array(n * 2), 2), T = new Float32Array(n * 2), ts = j.ts / 65535; for (let i = 0; i < n * 2; i++) T[i] = j.tl[i & 1] + t[i] * ts; g.setAttribute('uv', new THREE.BufferAttribute(T, 2));
  g.setAttribute('_tint', new THREE.BufferAttribute(u8(d, j.c, n, 3, new Uint8Array(n * 4), 4), 4, true)); if (j.l !== undefined) g.setAttribute('uv1', new THREE.BufferAttribute(u16(d, j.l, n, 2, new Uint16Array(n * 2), 2), 2, true));
  const m = j.i, I = n > 65535 ? new Uint32Array(m) : new Uint16Array(m); let hw = 0; for (let i = 0, a = j.f, b = a + m, c = b + m; i < m; i++) { const v = hw - (d[a + i] | d[b + i] << 8 | d[c + i] << 16); I[i] = v; if (v >= hw) hw = v + 1 } g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  g.userData = { lo: j.lo, s: j.s };
  if (j.i2) { const f = new THREE.BufferGeometry(), k = j.i2, J = n > 65535 ? new Uint32Array(k) : new Uint16Array(k); for (const q in g.attributes) f.setAttribute(q, g.attributes[q]); for (let i = 0, a = j.f2, b = a + k, c = b + k, v = 0; i < k; i++) { const z = d[a + i] | d[b + i] << 8 | d[c + i] << 16; v += (z >>> 1) ^ -(z & 1); J[i] = v } f.setIndex(new THREE.BufferAttribute(J, 1)); f.boundingSphere = g.boundingSphere; f.boundingBox = g.boundingBox; f.userData = g.userData; g.userData.far = f }
  return g;
}
export function placements(f, j) {
  const d = f.d, n = j.k, p = u16(d, j.p, n, 3, new Uint16Array(n * 3), 3), r = u16(d, j.r, n, 9, new Uint16Array(n * 9), 9), M = new Float32Array(n * 16), tint = u8(d, j.c, n, 3, new Uint8Array(n * 4), 4), s = j.s / 65535, k = j.rs / 32767;
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { for (let w = 0; w < 3; w++) M[i * 16 + c * 4 + w] = (r[i * 9 + w * 3 + c] - 32768) * k; M[i * 16 + 12 + c] = j.lo[c] + p[i * 3 + c] * s } M[i * 16 + 15] = 1 }
  return { M, tint, n };
}
/** light volume: two small 3D textures, colour and direction of the baked lamp light */
export async function volume(url, dim) {
  const b = new Uint8Array(await unzip(url)), n = dim[0] * dim[1] * dim[2], A = new Uint8Array(n * 4), B = new Uint8Array(n * 4);
  [A, B].forEach((T, k) => { for (let c = 0; c < 3; c++) { let v = 0; const o = (k * 3 + c) * n; for (let i = 0; i < n; i++) { v = (v + b[o + i]) & 255; T[i * 4 + c] = v } } for (let i = 3; i < n * 4; i += 4) T[i] = 255 });
  return [A, B].map(T => { const t = new THREE.Data3DTexture(T, ...dim); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t });
}
export async function each(list, f) { let t = performance.now(); for (const x of list) { f(x); if (performance.now() - t > 24) { await pause(); t = performance.now() } } }
