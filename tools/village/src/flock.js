// Things that are modelled once and stand in many places
import * as THREE from 'three';
const share = (g, tint) => { const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); o.setAttribute('iTint', tint); o.boundingSphere = g.boundingSphere; return o };
const V = new THREE.Vector3(), S = new THREE.Sphere(), M4 = new THREE.Matrix4();
const reachOf = tiers => { let r = 0; tiers[0].forEach(p => { const b = p.geo.boundingSphere; r = Math.max(r, b.center.length() + b.radius) }); return r };
const scaleOf = (M, i) => Math.sqrt(Math.max(M[i] ** 2 + M[i + 1] ** 2 + M[i + 2] ** 2, M[i + 4] ** 2 + M[i + 5] ** 2 + M[i + 6] ** 2, M[i + 8] ** 2 + M[i + 9] ** 2 + M[i + 10] ** 2));
function build(group, parts, matrix, tint, n, opt) { return parts.map(p => { const m = new THREE.InstancedMesh(share(p.geo, tint), p.mat, 0); m.instanceMatrix = matrix; m.count = n; m.castShadow = opt.cast !== false && p.cast !== false; m.receiveShadow = true; m.frustumCulled = true; m.boundingSphere = opt.sphere; m.matrixAutoUpdate = false; m.visible = n > 0; group.add(m); return m }) }
/** a roof's tiles: always together, only the level of detail changes with distance */
export class Roof {
  constructor(group, tiers, P, { cuts, far = 1e9, cast = true }) {
    const box = new THREE.Box3(); for (let i = 0; i < P.n; i++) box.expandByPoint(V.fromArray(P.M, i * 16 + 12)); this.sphere = box.getBoundingSphere(new THREE.Sphere()); this.sphere.radius += reachOf(tiers); const m = new THREE.InstancedBufferAttribute(P.M, 16), t = new THREE.InstancedBufferAttribute(P.tint, 4, true);
    this.t = tiers.map(p => build(group, p, m, t, P.n, { cast, sphere: this.sphere })); this.cuts = cuts; this.far = far; this.group = group; this.tier = -1; this.show(0);
  }
  show(k) { if (k !== this.tier) { this.tier = k; this.t.forEach((L, i) => L.forEach(m => m.visible = i === k)) } }
  dist(c) { return Math.max(0, S.copy(this.sphere).applyMatrix4(this.group.matrixWorld).center.distanceTo(c) - this.sphere.radius) }
  update(c) { const d = this.dist(c); if (d > this.far) return this.show(9); let k = 0; while (k < this.cuts.length && d > this.cuts[k]) k++; this.show(Math.min(k, this.t.length - 1)) }
  shade(at, r) { this.show(this.dist(at) > r ? 9 : this.t.length - 1) }
}
/** plants, trees, stones: every one is checked for being in view and gets its own level of detail */
export class Flock {
  constructor(group, tiers, P, { cuts, far, cast = true }) {
    this.P = P; this.cuts = cuts; this.far = far; this.cast = cast; const r = reachOf(tiers), n = P.n; this.r = new Float32Array(n); const box = new THREE.Box3(); for (let i = 0; i < n; i++) { this.r[i] = r * scaleOf(P.M, i * 16); S.set(V.fromArray(P.M, i * 16 + 12), this.r[i]); box.union(S.getBoundingBox(new THREE.Box3())) } const sphere = box.getBoundingSphere(new THREE.Sphere());
    this.t = tiers.map(p => { const m = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16), c = new THREE.InstancedBufferAttribute(new Uint8Array(n * 4), 4, true); m.setUsage(THREE.DynamicDrawUsage); c.setUsage(THREE.DynamicDrawUsage); return { m, c, n: 0, L: build(group, p, m, c, 0, { cast, sphere }) } });
  }
  put(t, i) { const M = this.P.M, a = t.m.array, o = t.n * 16, q = i * 16; for (let k = 0; k < 16; k++) a[o + k] = M[q + k]; const c = this.P.tint, b = t.c.array; for (let k = 0; k < 4; k++) b[t.n * 4 + k] = c[i * 4 + k]; t.n++ }
  done() { for (const t of this.t) { for (const m of t.L) { m.count = t.n; m.visible = t.n > 0 } if (t.n) { t.m.clearUpdateRanges(); t.m.addUpdateRange(0, t.n * 16); t.m.needsUpdate = true; t.c.clearUpdateRanges(); t.c.addUpdateRange(0, t.n * 4); t.c.needsUpdate = true } } }
  update(c, fr) { const M = this.P.M; this.t.forEach(t => t.n = 0); for (let i = 0; i < this.P.n; i++) { S.center.fromArray(M, i * 16 + 12); S.radius = this.r[i]; const d = S.center.distanceTo(c) - S.radius * .5; if (d > this.far || !fr.intersectsSphere(S)) continue; let k = 0; while (k < this.cuts.length && d > this.cuts[k]) k++; this.put(this.t[Math.min(k, this.t.length - 1)], i) } this.done() }
  shade(at, r) { this.t.forEach(t => t.n = 0); if (this.cast) { const M = this.P.M, t = this.t[this.t.length - 1]; for (let i = 0; i < this.P.n; i++) if (V.fromArray(M, i * 16 + 12).distanceTo(at) < r + this.r[i]) this.put(t, i) } this.done() }
}
