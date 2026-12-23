# Building the 3D world
The site uses the finished files in `js/kyubi-world3d.js` and `assets/world/`. You only need this folder to change the world itself.

**Code** (`src/`): `npm install && npm run build` writes `js/kyubi-world3d.js`.

| File | What it does |
| --- | --- |
| `main.js` | the engine the page talks to: camera, scrolling, fades, film look, slower devices |
| `village.js`, `sky.js`, `water.js` | the village, the night sky with the moon and its shadows, the mirror pond |
| `rooms.js`, `hall.js`, `show.js` | galleries, product hall, and how a product is framed or placed on its stand |
| `mat.js` | materials: photographed surfaces, computed lamp light, live moonlight |
| `flock.js` | plants, stones and roof tiles: what is out of view or far away costs little |
| `load.js` | reads the packed `.bin` files |

**Models and light**: see `../realism/README.md`. `land.py` holds the layout of the village (path, houses).

**Tests** (from the repository root): `node tools/village/test/world.test.mjs`
