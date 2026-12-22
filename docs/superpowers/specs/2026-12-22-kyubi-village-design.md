# KYUBI village: a realistic 3D Japanese world as the home page

Approved by the owner on 2026-12-22 ("ابدأ وابنِ الثعلب").

## Intent
The home page becomes a cinematic Japanese village. Each of four houses is the gallery of one existing product
category. A white nine-tailed fox lives there. Everything still runs on the current data, accounts and admin panel.

## Goals
- Village: traditional houses, stone path, sakura, red moon, lanterns, light mist, natural motion, smooth 3D camera.
- Houses (category id): 3D Printing (`3d`), Art & Drawing (`art`), Custom Designs (`custom`), Creative Designs (`design`).
  Name shows when near; click enters; only that category's products inside.
- Interiors: plinths with lighting for objects; framed, lit wall pieces for `art`.
- Product hall: black, cinematic; plinth or hung artwork; camera approaches with scroll; 360° turn when the product has a
  GLB; price, stock, reviews, favourite and WhatsApp stay as real HTML.
- Fox: a real rigged 3D model (white, nine tails, fur, softly glowing red eyes) that walks, stands, turns its head to the
  visitor and accompanies them.
- Day/Night: "Lighting" setting (sun/moon), gradual, changes sky, light, shadows and mist in every scene. Saved on the
  device, and in the account when signed in.

## Non-goals and anti-goals
- No demo products. An empty house says "coming soon" with a custom-order button.
- No change to product data, images, sign-in rules, or admin rights. No secret keys in public files.
- No scroll hijacking. Text sections (about, custom order, contact, search) stay as HTML.

## Constraints
- Static GitHub Pages, strict CSP (`script-src 'self'` plus one hash). All assets self-hosted, licences recorded.
- Phones: lighter assets, lower resolution. Reduced motion: a still view. No WebGL2: the current site as it is.
- A "browse normally" button turns the 3D world off, remembered on the device.
- Real 3D product files need an optional GLB field in admin and one SQL change the owner runs.

## Approaches considered
1. Everything real-time with dynamic lights: simple, but looks flat and is slow on phones.
2. **Chosen:** build in Blender, bake light and shadow for day and for night, blend the two in Three.js. Looks closest to
   real and is cheap to draw. Cost: larger downloads, loaded per scene.
3. Pre-rendered video or images: most realistic, but not a 3D world the visitor can move in.
Fox: built by us on the open rigged skeleton (PixelMannen CC0, tomkranis CC-BY 4.0), replaceable later by a bought model.

## Left to the builder
Module layout, texture sizes, camera paths, fur technique, exact copy.
