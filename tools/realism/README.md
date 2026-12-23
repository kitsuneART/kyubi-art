# Models, materials and light of the 3D world

Everything in `assets/world/` is made here with Blender (as a Python module). The site is always at night, so only night light is computed.

| File | What it does |
| --- | --- |
| `geo.py` | building blocks: timbers with worn edges and real plank grain, tubes, turned pieces, light-map layout data |
| `house.py` | roof (every tile is its own piece), frame, veranda, shoji, lamps |
| `garden.py` | scanned rocks, plants and trees, stone lantern |
| `town.py` | the village: four houses, neighbours, pagoda, gates, walls, path, pond, planting |
| `rooms.py` | the four galleries, the product hall, display stands and the picture frame |
| `models.py`, `blossom.py`, `woods.py` | repeated models with several levels of detail, cherry blossom, far trees |
| `blend.py` | Blender materials, lamps and preview pictures |
| `cook.py` | puts the village together and computes its light |
| `denoise.py` | removes noise from the light maps |
| `pack.py`, `ship.py` | writes the packed models, textures and light into `assets/world/` |
| `bake.py`, `export.py`, `scroll.py`, `view/` | the first sample house (kept for reference) |

Set `KYU_PH` (folder for the downloaded scans) and `KYU_OUT` (working folder), then:
1. `fetch.py scans`, `scroll.py scans`, `blossom.py $KYU_OUT`, `woods.py $KYU_OUT <0|1|2>`
2. `cook.py models`, `cook.py build`, `rooms.py build`
3. `cook.py bake <house_3d|house_art|house_custom|house_design|misc> 2048 24`, `cook.py bake land 1536 24`, `cook.py bake volume 0 24`, `rooms.py bake <room> 2048 24`, `rooms.py volume <room>`
4. `denoise.py $KYU_OUT/lm_*.npz`, `ship.py ../../assets/world`

`cook.py view gate` and `rooms.py view art a` give quick previews. Needs Python 3.13 with `bpy`, `scipy`, `Pillow` and `meshoptimizer`.
