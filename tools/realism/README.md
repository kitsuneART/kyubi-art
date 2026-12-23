# Realistic sample house (prototype)

Not part of the live site. One Japanese house with its garden, built to judge quality before any village work.

| File | What it does |
| --- | --- |
| `geo.py` | building blocks: timbers with worn edges and real plank grain, tubes, turned pieces, light-map layout data |
| `house.py` | curved hip-and-gable roof (every tile is its own piece), frame, veranda, shoji, tatami room, lamps |
| `garden.py` | ground, pond, stepping stones, stone lantern, water basin, garden wall, scanned rocks and plants |
| `blend.py` | Blender materials, day and night light, preview shots |
| `bake.py`, `denoise.py` | light baking with Cycles (bounced light and soft shade), then noise removal |
| `export.py` | GLB (gzipped) and textures in two sizes: `hi` for computers, `lo` for phones |
| `view/` | the page: Three.js, PBR materials, baked light plus live sun or moon, water reflections |

Run order: `fetch.py scans`, `scroll.py scans` (set `KYU_PH` if the folder is elsewhere), then `bake.py <out> <day|night> <ground|vertex|atlas>` (with `KYU_LITE=1` for the phone version),
`denoise.py`, `export.py <out> <site>`, and bundle `view/view.js` with the esbuild from `tools/village`.
Needs Python 3.13 with `bpy`, `scipy` and `Pillow`.

Photographed materials, plants, rocks and sky: [Poly Haven](https://polyhaven.com), CC0 (free for commercial use, no credit needed).
