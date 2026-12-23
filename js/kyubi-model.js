/* KYUBI ART: prepares the owner's own 3D file for the site, inside the browser. Loaded only in the admin panel.
   .glb  : used exactly as it is (files it points to are packed inside).
   .gltf : packed with its .bin and pictures into one .glb. Shapes, colours and pictures are not changed.
   .stl  : every triangle is kept as it is in the file, at its real size (mm). An STL holds no colour, so the owner chooses it. */
export const MAX = 25 * 1048576; // the storage limit of one file
const enc = new TextEncoder(), ext = n => (/\.([a-z0-9]+)$/i.exec(n) || [, ''])[1].toLowerCase(), base = n => n.split(/[\\/]/).pop().toLowerCase();
export class ModelError extends Error { constructor(code, info = '') { super(code + (info ? ': ' + info : '')); this.code = code; this.info = info } }
const fail = (c, i) => { throw new ModelError(c, i) };

/* one .glb out of its JSON part and its binary pieces */
function glb(json, parts, len) {
  const pad = (4 - len % 4) % 4, j = enc.encode(JSON.stringify(json)), jp = (4 - j.length % 4) % 4, bin = len + pad, total = 20 + j.length + jp + (len ? 8 + bin : 0);
  const u = (...a) => { const v = new DataView(new ArrayBuffer(a.length * 4)); a.forEach((x, i) => v.setUint32(i * 4, x, true)); return v.buffer };
  return new Blob([u(0x46546C67, 2, total, j.length + jp, 0x4E4F534A), j, ' '.repeat(jp), ...(len ? [u(bin, 0x004E4942), ...parts, new Uint8Array(pad)] : [])], { type: 'model/gltf-binary' });
}
const fromData = u => { const i = u.indexOf(','), b = /;base64$/i.test(u.slice(0, i)) ? atob(u.slice(i + 1)) : decodeURIComponent(u.slice(i + 1)), a = new Uint8Array(b.length); for (let k = 0; k < b.length; k++) a[k] = b.charCodeAt(k); return a };
const mime = a => a[0] === 0x89 && a[1] === 0x50 ? 'image/png' : a[0] === 0xFF && a[1] === 0xD8 ? 'image/jpeg' : a[8] === 0x57 && a[9] === 0x45 ? 'image/webp' : fail('picture');

function check(j) {
  if (!j || !j.asset || !/^2\./.test(j.asset.version || '')) fail('version');
  const z = (j.extensionsRequired || []).filter(x => /draco|meshopt|basisu/i.test(x)); if (z.length) fail('packed', z.join(', '));
  if (!(j.meshes || []).length) fail('empty');
}
const outside = j => [...(j.buffers || []), ...(j.images || [])].some(x => x.uri);
async function pack(j, bin, files) {
  const get = async uri => { if (/^data:/i.test(uri)) return fromData(uri); let n = uri; try { n = decodeURIComponent(uri) } catch (e) {} const f = files.find(f => base(f.name) === base(n)); return f ? new Uint8Array(await f.arrayBuffer()) : fail('missing', n) };
  const parts = [], at = []; let len = 0; const add = a => { const p = (4 - len % 4) % 4; if (p) { parts.push(new Uint8Array(p)); len += p } const o = len; parts.push(a); len += a.byteLength; return o };
  for (const b of j.buffers || []) at.push(add(b.uri ? await get(b.uri) : bin || fail('broken')));
  j.bufferViews = (j.bufferViews || []).map(v => ({ ...v, buffer: 0, byteOffset: (v.byteOffset || 0) + at[v.buffer] }));
  for (const m of j.images || []) if (m.uri) { const a = await get(m.uri); m.mimeType = mime(a); m.bufferView = j.bufferViews.push({ buffer: 0, byteOffset: add(a), byteLength: a.byteLength }) - 1; delete m.uri }
  if (!j.bufferViews.length) delete j.bufferViews; j.buffers = [{ byteLength: len }]; return glb(j, parts, len);
}
async function readGlb(f, files) {
  const b = await f.arrayBuffer(), v = new DataView(b); if (b.byteLength < 20 || v.getUint32(0, true) !== 0x46546C67) fail('notglb'); if (v.getUint32(4, true) !== 2) fail('version');
  const n = v.getUint32(12, true); let j; try { j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n))) } catch (e) { fail('broken') } check(j);
  if (!outside(j)) return new Blob([b], { type: 'model/gltf-binary' });
  const o = 20 + n; return pack(j, b.byteLength > o + 8 ? new Uint8Array(b, o + 8, v.getUint32(o, true)) : null, files);
}

/* ---------- STL ---------- */
function soup(b) { // nine numbers for each triangle
  const v = new DataView(b), n = b.byteLength >= 84 ? v.getUint32(80, true) : 0;
  if (n && b.byteLength >= 84 + n * 50 && (b.byteLength === 84 + n * 50 || !/^\s*solid[\s\S]*facet/i.test(new TextDecoder().decode(new Uint8Array(b, 0, Math.min(2048, b.byteLength)))))) {
    const p = new Float32Array(n * 9); for (let i = 0, o = 96, k = 0; i < n; i++, o += 50) for (let c = 0; c < 9; c++) p[k++] = v.getFloat32(o + c * 4, true); return p }
  const t = new TextDecoder().decode(b), re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi, a = []; for (let m; m = re.exec(t);) a.push(+m[1], +m[2], +m[3]); if (!a.length || a.length % 9) fail('notstl'); return new Float32Array(a);
}
function weld(p) { // the same point of neighbouring triangles becomes one point; its position is never moved
  const n = p.length / 3, bits = new Uint32Array(p.buffer), id = new Uint32Array(n), first = new Uint32Array(n); let size = 1; while (size < n * 2) size *= 2; const tab = new Int32Array(size).fill(-1); let c = 0;
  for (let i = 0; i < p.length; i++) if (p[i] === 0) p[i] = 0; else if (!isFinite(p[i])) fail('broken');
  for (let i = 0; i < n; i++) { const a = bits[i * 3], b = bits[i * 3 + 1], d = bits[i * 3 + 2]; let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(d, 83492791)); h = (h ^ h >>> 15) & size - 1;
    for (; ;) { const k = tab[h]; if (k < 0) { tab[h] = c; first[c] = i; id[i] = c++; break } const o = first[k] * 3; if (bits[o] === a && bits[o + 1] === b && bits[o + 2] === d) { id[i] = k; break } h = h + 1 & size - 1 } }
  return { id, first, count: c };
}
function mesh(p) { // adds the shading directions: smooth on curves, sharp on real edges
  const { id, first, count } = weld(p), T = p.length / 9, fn = new Float32Array(T * 3), ar = new Float32Array(T), cs = Math.cos(35 * Math.PI / 180);
  for (let t = 0, o = 0; t < T; t++, o += 9) { const ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2], bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z); ar[t] = l; if (l) { fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l } }
  const st = new Uint32Array(count + 1), N = T * 3, li = new Uint32Array(N); for (let i = 0; i < N; i++) if (ar[i / 3 | 0]) st[id[i] + 1]++; for (let i = 0; i < count; i++) st[i + 1] += st[i]; const w = st.slice(0, count); for (let i = 0; i < N; i++) if (ar[i / 3 | 0]) li[w[id[i]]++] = i;
  const pos = [], nor = [], ix = new Uint32Array(N); let m = 0;
  for (let v = 0; v < count; v++) { const f = first[v] * 3, m0 = m;
    for (let a = st[v]; a < st[v + 1]; a++) { const c = li[a], t = (c / 3 | 0) * 3; let x = 0, y = 0, z = 0;
      for (let b = st[v]; b < st[v + 1]; b++) { const q = li[b] / 3 | 0, r = q * 3; if (fn[t] * fn[r] + fn[t + 1] * fn[r + 1] + fn[t + 2] * fn[r + 2] >= cs) { x += fn[r] * ar[q]; y += fn[r + 1] * ar[q]; z += fn[r + 2] * ar[q] } }
      const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; let k = m0; while (k < m && nor[k * 3] * x + nor[k * 3 + 1] * y + nor[k * 3 + 2] * z < .9999) k++;
      if (k === m) { pos.push(p[f], p[f + 1], p[f + 2]); nor.push(x, y, z); m++ } ix[c] = k } }
  let k = 0; for (let t = 0; t < T; t++) if (ar[t]) { ix[k++] = ix[t * 3]; ix[k++] = ix[t * 3 + 1]; ix[k++] = ix[t * 3 + 2] } if (!k) fail('empty');
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), ix: ix.slice(0, k) };
}
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const lin = h => [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 });
const hex = c => '#' + c.slice(0, 3).map(v => Math.round((v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) * 255).toString(16).padStart(2, '0')).join('');
const rough = gloss => gloss ? .32 : .78, S = Math.SQRT1_2, GEN = 'KYUBI ART';
function piece(g, rot = [-S, 0, 0, S]) { // STL files stand on Z, the web stands on Y
  const lo = [1 / 0, 1 / 0, 1 / 0], hi = [-1 / 0, -1 / 0, -1 / 0]; for (let i = 0; i < g.pos.length; i++) { const c = i % 3, v = g.pos[i]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v }
  const P = g.pos.byteLength, len = P * 2 + g.ix.byteLength;
  return { size: hi.map((v, i) => v - lo[i]), triangles: g.ix.length / 3,
    turn(axis) { rot = mul([axis === 'x' ? S : 0, axis === 'y' ? S : 0, axis === 'z' ? S : 0, S], rot) },
    look: ({ color, gloss }) => ({ color, rough: rough(gloss), rotation: rot }),
    build: ({ color = '#9a9a9a', gloss = false } = {}) => glb({ asset: { version: '2.0', generator: GEN }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, rotation: rot, scale: [.001, .001, .001] }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }], materials: [{ pbrMetallicRoughness: { baseColorFactor: [...lin(color), 1], metallicFactor: 0, roughnessFactor: rough(gloss) }, doubleSided: true }],
      buffers: [{ byteLength: len }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: P, target: 34962 }, { buffer: 0, byteOffset: P, byteLength: P, target: 34962 }, { buffer: 0, byteOffset: P * 2, byteLength: g.ix.byteLength, target: 34963 }],
      accessors: [{ bufferView: 0, componentType: 5126, count: g.pos.length / 3, type: 'VEC3', min: lo, max: hi }, { bufferView: 1, componentType: 5126, count: g.pos.length / 3, type: 'VEC3' }, { bufferView: 2, componentType: 5125, count: g.ix.length, type: 'SCALAR' }] }, [g.pos, g.nor, g.ix], len) };
}

/* a model this page converted earlier from an STL: its colour, finish and position can be changed again */
export async function reopen(blob) {
  const b = await blob.arrayBuffer(), v = new DataView(b), n = v.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n))); if (j.asset.generator !== GEN) fail('own');
  const at = i => b.slice(28 + n + j.bufferViews[i].byteOffset, 28 + n + j.bufferViews[i].byteOffset + j.bufferViews[i].byteLength), m = j.materials[0].pbrMetallicRoughness;
  return { stl: piece({ pos: new Float32Array(at(0)), nor: new Float32Array(at(1)), ix: new Uint32Array(at(2)) }, j.nodes[0].rotation), color: hex(m.baseColorFactor), gloss: m.roughnessFactor < .5 };
}

/* files chosen together → {blob} (ready) or {stl} (the owner still chooses the colour) */
export async function read(list) {
  const files = [...list], one = e => files.find(f => ext(f.name) === e); let f;
  if (f = one('glb')) { const blob = await readGlb(f, files); if (blob.size > MAX) fail('big'); return { blob } }
  if (f = one('gltf')) { let j; try { j = JSON.parse(await f.text()) } catch (e) { fail('broken') } check(j); const blob = await pack(j, null, files); if (blob.size > MAX) fail('big'); return { blob } }
  if (f = one('stl')) { if (f.size > 120 * 1048576) fail('big'); return { stl: piece(mesh(soup(await f.arrayBuffer()))) } }
  fail('kind');
}
