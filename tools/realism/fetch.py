"""Downloads the CC0 scans this house uses from Poly Haven into a folder: python fetch.py <folder>"""
import json, os, sys, urllib.request, concurrent.futures as cf
UA = {'User-Agent': 'asset-client'}; os.makedirs(sys.argv[1], exist_ok=True); os.chdir(sys.argv[1])
get = lambda u: json.load(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60))
def save(j):
    u, p = j
    if not os.path.exists(p): os.makedirs(os.path.dirname(p), exist_ok=True); b = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=300).read(); open(p + '.t', 'wb').write(b); os.rename(p + '.t', p)
MODELS = {k: '1k' for k in ('jacaranda_tree', 'island_tree_02', 'searsia_lucida', 'fern_02', 'grass_medium_01', 'tea_set_01', 'ceramic_vase_03', 'small_wooden_table_01', 'shrub_04', 'fir_sapling_medium', 'pine_sapling_medium', 'wooden_bucket_01')} | {k: '2k' for k in ('rock_moss_set_01', 'rock_moss_set_02')}
TEX = ['japanese_cedar_planks', 'hinoki_planks', 'japanese_stone_wall', 'dark_wooden_planks', 'weathered_planks', 'fine_grained_wood', 'clay_plaster', 'rock_surface', 'gravel_floor', 'tatami_mat', 'concrete_moss', 'grey_plaster_03']
SKY = ['kloofendal_48d_partly_cloudy_puresky', 'qwantani_moonrise_puresky']
def plan(a):
    k, t = a; f = get('https://api.polyhaven.com/files/' + k)
    if t == 'm':
        g = f['gltf'][MODELS[k]]['gltf']; return [(g['url'], f'm/{k}/{k}.gltf')] + [(v['url'], f'm/{k}/{n}') for n, v in g['include'].items()] + [(f[x]['1k']['png']['url'], f'm/{k}/{x.lower()}.png') for x in f if 'alpha' in x.lower()]
    if t == 't': return [(f[key]['2k']['jpg']['url'], f't/{k}_{s}.jpg') for key, s in (('Diffuse', 'd'), ('nor_gl', 'n'), ('Rough', 'r')) if key in f]
    return [(f['hdri'][r]['hdr']['url'], f'h/{k}{s}.hdr') for r, s in (('1k', ''), ('4k', '_4k'))]
with cf.ThreadPoolExecutor(10) as e:
    J = sum(e.map(plan, [(k, 'm') for k in MODELS] + [(k, 't') for k in TEX] + [(k, 'h') for k in SKY]), []); list(e.map(save, J)); print(len(J), 'files')
