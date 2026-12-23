// Shared helpers: numbers, and one cache for every file the world loads
import * as THREE from 'three';
export const U = { time: { value: 0 } };
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = t => (t = clamp(t), t * t * (3 - 2 * t));
export class Assets {
  constructor(base, mobile, gl) { this.base = base; this.mobile = mobile; this.aniso = Math.min(mobile ? 4 : 8, gl.capabilities.getMaxAnisotropy()); this.c = new Map(); this.il = new THREE.ImageBitmapLoader(); this.il.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) }
  url(f) { return this.base + f }
  /** pictures; phones get the smaller "_s" copy */
  tex(f, { srgb = false, repeat = true, mips = true } = {}) {
    const n = this.mobile ? f.replace(/\.webp$/, '_s.webp') : f; if (this.c.has(n)) return this.c.get(n);
    const p = this.il.loadAsync(this.url(n)).then(i => { const t = new THREE.Texture(i); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = mips ? this.aniso : 1; t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.needsUpdate = true; return t });
    this.c.set(n, p); p.catch(() => this.c.delete(n)); return p;
  }
  json(f) { return fetch(this.url(f)).then(r => { if (!r.ok) throw Error(f + ' ' + r.status); return r.json() }) }
}
export const canvasTex = (w, h, f, aniso = 8) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t };
export const dispose = o => o.traverse(x => { if (x.userData.keep) return; x.geometry && x.geometry.dispose(); (Array.isArray(x.material) ? x.material : [x.material]).forEach(m => m && !m.userData.keep && m.dispose()) });
/** adds light without touching the alpha channel (alpha 0 marks product photos, see main.js) */
export const GLOW = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
