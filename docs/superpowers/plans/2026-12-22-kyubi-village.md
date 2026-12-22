# KYUBI village Implementation Plan

> Executed natively in one session (the owner asked to start). Steps use checkbox syntax.

**Goal:** the home page, category pages and product pages gain a real 3D village, four galleries and a product hall.

**Architecture:** Blender (python) builds geometry and bakes ambient light twice, day and night; Three.js draws it behind the
existing page in one fixed canvas, blends the two bakes, and adds one moving sun/moon with real-time shadows. The page keeps
its HTML; tracks of empty scroll height drive the camera.

**Tech Stack:** Three.js 0.187, GSAP 3, esbuild, Blender 5.3 (bpy), Poly Haven CC0 textures, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-kyubi-village-design.md`

## Global Constraints
- Static files only; CSP stays strict, no `unsafe-eval`/`wasm-unsafe-eval`; every asset self-hosted, licence in `assets/world/CREDITS.md`.
- Category ids `3d`, `art`, `custom`, `design`. Never create demo products. No secret keys.
- Existing routes keep working: `#top #gallery #c-<cat> #i-<id> #profile #admin`.
- No WebGL2, load failure, or "browse normally": the current site, unchanged. Reduced motion: one still frame, no scroll track.
- Day/night choice: `localStorage.kyubi_light` = `day|night`, and the member's own profile document when signed in.

## Review Focus
- Empty category: the room shows "coming soon" and a custom-order button, no error.
- A category with more products than places: all remain reachable (pages in the room, full HTML grid below).
- Product without photo, or a photo that fails to load: neutral placeholder, details still readable.
- Opening `#i-<id>` or `#c-<cat>` directly, and browser Back: right scene, right scroll position.
- WebGL context lost, or an asset 404: falls back to the current site instead of a blank page.

## Files
- `tools/village/`: `fetch.py` (textures), `build_village.py`, `build_rooms.py`, `build_fox.py`, `src/*.js`, `test/world.test.mjs`
- `js/kyubi-world.js` (loader: decides, adds tracks, settings UI), `js/kyubi-world3d.js` (built bundle, loaded on demand)
- `assets/world/` (glb geometry, webp textures and bakes, credits), `css/world.css`
- Modify: `index.html`, `js/app.js` (product GLB field, page hooks), `js/kyubi-scene.js`, `js/kyubi-cinema.js` (stand down when the world runs), `backend/supabase-schema.sql`

## Interfaces
- `createWorld({canvas,mobile,light,onReady,onFail,onEnter}) -> {setScene(name,data), setLight('day'|'night'), setProgress(p), setPointer(x,y), resize(), stop(), start(), still(), labels()}`
- `setScene('village'|'room'|'hall'|'idle', {cat, products:[{id,name,price,img,glb,stock}], product})`
- `window.kyubiWorld = {on, toggle(), light, setLight()}`

## Tasks
- [ ] 1 Village: textures, houses, path, trees, lanterns, bakes; scene, sky, sun/moon, mist; page track. Test: canvas on, no CSP errors, frame not blank.
- [ ] 2 Houses linked: labels near each house, click enters `#c-<cat>`. Test: all four labels route correctly, keyboard too.
- [ ] 3 Rooms: four interiors, products placed from live data. Test: only that category's products; empty state; more than one page.
- [ ] 4 Hall: plinth or hung art, camera by scroll, drag to turn, GLB. Test: price/stock/WhatsApp still in the page; photo-less product.
- [ ] 5 Fox: mesh, fur, nine tails, walk/stand/look, follows the visitor.
- [ ] 6 Day/night: settings control, gradual, stored. Test: persists after reload; differs in every scene.
- [ ] 7 Admin GLB field, SQL, live refresh. Test: new product in the data appears in its room.
- [ ] 8 Desktop, phone, reduced motion, no WebGL, failed asset, old suites (t20, t21).
