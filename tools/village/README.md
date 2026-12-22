# Building the 3D world
The site uses the finished files in `js/kyubi-world3d.js` and `assets/world/`. You only need this folder to change the world itself.

**Code** (`src/`): `npm install && npm run build` writes `js/kyubi-world3d.js`.

**Models and light** (Python with `bpy`, Blender as a module; `KYU_TEX` = folder with the source textures, `KYU_OUT` = output folder):
1. `village.py export`, `rooms.py export`, `fox.py <Fox.glb> <out.glb>` write the `.glb` models.
2. `village.py bake <land|build> <sky|sun|night> <size> <samples>` and `rooms.py bake <room> <day|night> <size> <samples>` compute light maps (`lm_*.npy`).
3. The maps are saved as square-root encoded WebP with their scale in `lm.json`; day for the village = sky + sun.
4. Models go through `gltf-transform quantize` (14 bit) and `gzip -9`, saved as `.glbz`.

**Tests** (from the repository root): `node tools/village/test/world.test.mjs`
