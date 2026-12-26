/* KYUBI ART: makes one small page for every published product, p/<id>/ (Arabic) and p/<id>/en/ (English).
   Apps that show a preview of a link (WhatsApp, Telegram, Facebook…) do not run scripts, so the name, description and photo
   must be written in a real page. A visitor who opens it goes straight to the product (js/kyubi-go.js).
   It reads only what every visitor can read: the published site (pub/live) with the public key of js/config.js.
   Hidden products and drafts get no page; the page of a product that was hidden or deleted is removed.
   Run:  node tools/share/build.mjs     (.github/workflows/share-pages.yml runs it by itself) */
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'; import { join } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
export const BASE = 'https://kitsuneart.github.io/kyubi-art/';
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), ID = /^[A-Za-z0-9_-]{1,80}$/;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const flat = s => String(s ?? '').replace(/\s+/g, ' ').trim(), cut = (s, n) => { s = flat(s); if (s.length <= n) return s; const t = s.slice(0, n - 1), i = t.lastIndexOf(' '); return (i > n * .6 ? t.slice(0, i) : t) + '…' };
const X = { ar: { d: 'قطعة من أعمال KYUBI ART: طباعة وتصميم ثلاثي الأبعاد.', go: 'افتح صفحة المنتج' }, en: { d: 'A work by KYUBI ART: 3D printing and design.', go: 'Open the product page' } };

/* width and height of a jpeg, png or webp, from its first bytes */
export function size(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.toString('latin1', 0, 4) === 'RIFF') { const k = b.toString('latin1', 12, 16); return k === 'VP8X' ? [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1] : k === 'VP8 ' ? [b.readUInt16LE(26) & 16383, b.readUInt16LE(28) & 16383] : k === 'VP8L' ? (n => [(n & 16383) + 1, (n >> 14 & 16383) + 1])(b.readUInt32LE(21)) : null }
  if (b[0] === 0xFF && b[1] === 0xD8) for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xFF) return null; const m = b[i + 1]; if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2) }
  return null }
async function measure(u) { try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); return r.ok ? size(Buffer.from(await r.arrayBuffer())) : null } catch { return null } }

export function page(p, lang, pic, wh) {
  const L = (a, b) => flat(lang === 'ar' ? a || b : b || a), name = L(p.na, p.ne) || 'KYUBI ART', desc = cut(L(p.da, p.de), 190) || X[lang].d, up = lang === 'ar' ? '../../' : '../../../', ar = `${BASE}p/${p.id}/`, en = ar + 'en/', url = lang === 'ar' ? ar : en, m = (k, v, a = 'property') => `<meta ${a}="${k}" content="${esc(v)}">\n`;
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" prefix="og: https://ogp.me/ns#">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; img-src 'self' https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)} · KYUBI ART</title>
${m('description', desc, 'name')}<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="ar" href="${ar}"><link rel="alternate" hreflang="en" href="${en}">
${m('og:type', 'website')}${m('og:site_name', 'KYUBI ART')}${m('og:title', name)}${m('og:description', desc)}${m('og:url', url)}${m('og:image', pic)}${wh ? m('og:image:width', wh[0]) + m('og:image:height', wh[1]) : ''}${m('og:image:alt', name)}${m('og:locale', lang === 'ar' ? 'ar_AR' : 'en_US')}${m('og:locale:alternate', lang === 'ar' ? 'en_US' : 'ar_AR')}${m('twitter:card', 'summary_large_image', 'name')}${m('twitter:title', name, 'name')}${m('twitter:description', desc, 'name')}${m('twitter:image', pic, 'name')}<script src="${up}js/kyubi-go.js"></script>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:14px;padding:24px;box-sizing:border-box;text-align:center;background:#0a0708;color:#f1e8df;font:16px/1.7 system-ui,sans-serif}img{max-width:min(320px,80vw);max-height:50vh;border-radius:16px}h1{margin:0;font-size:22px}p{margin:0;max-width:460px;color:#c9bdb2}a{color:#e0c27a}</style>
</head>
<body><img src="${esc(pic)}" alt=""><h1>${esc(name)}</h1><p>${esc(desc)}</p><a href="${up}#i-${p.id}">${X[lang].go}</a></body>
</html>
` }

/* writes the pages of `live` into `out`; returns what changed */
export async function build(live, out, dims = measure) {
  if (!live || !Array.isArray(live.items)) throw Error('no published site: nothing is touched');
  const abs = u => /^https:\/\//.test(u || '') ? u : /^img\/[\w./-]+$/.test(u || '') ? BASE + u : '', list = live.items.filter(p => p && p.show !== false && ID.test(p.id)), done = [], gone = [];
  await mkdir(out, { recursive: true });
  for (const p of list) { const first = (p.imgs || []).find(abs), pic = abs((p.sm || {})[first]) || abs(first) || BASE + 'img/logo.png', wh = await dims(pic);
    for (const [lang, dir] of [['ar', join(out, p.id)], ['en', join(out, p.id, 'en')]]) { const f = join(dir, 'index.html'), h = page(p, lang, pic, wh), old = await readFile(f, 'utf8').catch(() => ''); if (old === h || old && !wh && old.replace(/<meta property="og:image:(width|height)"[^\n]*\n/g, '') === h) continue; await mkdir(dir, { recursive: true }); await writeFile(f, h); done.push(p.id + '/' + lang) } }
  const keep = new Set(list.map(p => p.id)); for (const d of await readdir(out, { withFileTypes: true })) if (d.isDirectory() && ID.test(d.name) && !keep.has(d.name)) { await rm(join(out, d.name), { recursive: true }); gone.push(d.name) }
  return { products: list.length, done, gone } }

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cfg = await readFile(join(ROOT, 'js/config.js'), 'utf8'), get = k => cfg.match(new RegExp(`^\\s*${k}:'([^']+)'`, 'm'))[1];
  const r = await fetch(get('supabaseUrl') + '/rest/v1/docs?path=eq.pub/live&select=data', { headers: { apikey: get('supabaseAnonKey') }, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw Error('database answered ' + r.status);
  console.log(JSON.stringify(await build(((await r.json())[0] || {}).data, join(ROOT, 'p')))) }
