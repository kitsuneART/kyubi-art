// KYUBI ART: realistic sample house. Geometry and light were prepared in Blender; this page only shows them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const $ = s => document.querySelector(s), V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const phone = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
const lite = location.hash === '#lite' || (location.hash !== '#high' && phone), Q = lite ? 'lo/' : 'hi/';
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;

// Film-like response: AgX with a little more contrast and colour, same as the Blender previews
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) { color = AgXToneMapping( color ); color = pow( color, vec3( 1.22 ) ) * 1.10; float l = dot( color, vec3( .2126, .7152, .0722 ) ); return clamp( mix( vec3( l ), color, 1.16 ), 0., 1. ); }`);

const U = { time: { value: 0 }, day: { value: 0 }, lamps: { value: [] }, rN: { value: 5 }, rD: { value: 4 }, sunView: { value: V(0, 1, 0) }, upView: { value: V(0, 1, 0) }, lampsView: { value: [] }, aN: { value: null }, aD: { value: null }, gN: { value: null }, gD: { value: null }, moss: { value: null }, mossN: { value: null }, sky: { value: V(1, 1, 1) } };
const SUN = V(-.62, .62, .62).normalize(), MOON = V(.86, .50, .12).normalize(), DISC = V(.745, .285, -.60).normalize();

const COMMON = `
uniform float uDay, uTime, uRN, uRD; uniform vec4 uLamps[7]; uniform vec3 uTint, uUp, uSun; varying vec3 vT, vW; varying vec3 vBN, vBD; varying vec2 vL;
vec3 cube( vec3 v ) { return v * v * v; }
float hash( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
float vnoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
`;
function realistic(m, o) { // o: {lm: 'atlas'|'ground'|null, uv:[ox,oy,s], tint, leaf, paper, lamp, ground}
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uDay: U.day, uTime: U.time, uRN: U.rN, uRD: U.rD, uLamps: U.lampsView, uTint: { value: new THREE.Vector3(...o.tint) }, uUp: U.upView, uSun: U.sunView, uUV: { value: V(...o.uv) } });
    if (o.lm) { s.uniforms.lmN = o.lm === 'atlas' ? U.aN : U.gN; s.uniforms.lmD = o.lm === 'atlas' ? U.aD : U.gD }
    if (o.ground) { s.uniforms.gravel = o.ground.map; s.uniforms.gravelN = o.ground.nr }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 _tint; ${o.lm ? 'attribute vec2 uv1;' : 'attribute vec4 _night; attribute vec4 _day;'} uniform vec3 uUV; uniform float uTime; varying vec3 vT, vW, vBN, vBD; varying vec2 vL;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
vec2 u0 = uv * uUV.z + uUV.xy; ${m.map ? 'vMapUv = u0;' : ''} ${m.normalMap ? 'vNormalMapUv = u0;' : ''}
vT = _tint.rgb * 3.; ${o.lm ? 'vL = uv1; vBN = vBD = vec3( 0. );' : 'vL = vec2( 0. ); vBN = _night.rgb; vBD = _day.rgb;'}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
${o.leaf ? `vec3 wp = ( modelMatrix * vec4( position, 1. ) ).xyz; float sw = clamp( wp.y * .35, 0., 1. ) * .016; vec3 off = vec3( sin( uTime * 1.3 + wp.x * 1.7 + wp.z ) + .4 * sin( uTime * 4.1 + wp.y * 9. + wp.x * 13. ), .3 * sin( uTime * 2.3 + wp.z * 7. ), cos( uTime * 1.1 + wp.z * 1.9 ) ) * sw; transformed += off / length( modelMatrix[0].xyz );` : ''}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vW = ( modelMatrix * vec4( transformed, 1. ) ).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
${COMMON} ${o.lm ? 'uniform sampler2D lmN, lmD;' : ''} ${o.ground ? 'uniform sampler2D gravel, gravelN; float gMix;' : ''} vec3 bakeL;`)
      .replace('#include <map_fragment>', `${o.ground ? `
vec4 a1 = texture2D( map, vMapUv ), a2 = texture2D( map, vMapUv.yx * .37 + .31 ), b1 = texture2D( gravel, vMapUv * 1.333 );
float hB = dot( b1.rgb, vec3( .333 ) ), nn = vnoise( vW.xz * 5. ) * .5 + vnoise( vW.xz * 17. ) * .3; gMix = smoothstep( .38, .62, vT.r * 1. + ( nn - .4 ) * .5 - ( hB - .4 ) * .35 );
vec3 mossC = mix( a1.rgb, a2.rgb, .45 ) * vec3( .62, .68, .70 ) * ( .82 + .36 * vnoise( vW.xz * .8 ) ); float wet = smoothstep( -.02, -.2, vW.y );
diffuseColor.rgb = mix( b1.rgb * vec3( .58, .69, .82 ), mossC, gMix ) * mix( 1., .42, wet );` : `
${m.map ? 'diffuseColor *= texture2D( map, vMapUv );' : ''} diffuseColor.rgb *= uTint * vT;`}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness; ${m.normalMap ? `vec4 nrT = texture2D( normalMap, vNormalMapUv ); ${o.ground ? 'nrT = mix( texture2D( gravelN, vMapUv * 1.333 ), nrT, gMix );' : ''} roughnessFactor = clamp( roughness * nrT.b / .75, .06, 1. );` : ''} ${o.ground ? 'roughnessFactor = mix( roughnessFactor, .25, wet );' : ''}`)
      .replace('#include <normal_fragment_maps>', `${m.normalMap ? `vec3 mapN = vec3( nrT.xy * 2. - 1., 0. ); mapN.z = sqrt( saturate( 1. - dot( mapN.xy, mapN.xy ) ) ); mapN.xy *= normalScale; normal = normalize( tbn * mapN );` : ''} vec3 smoothN = nonPerturbedNormal; ${o.leaf ? 'normal = normalize( normal + uSun * .7 + uUp * .2 );' : ''}`)
      .replace('#include <lights_fragment_maps>', `
bakeL = ${o.lm ? 'mix( cube( texture2D( lmN, vL ).rgb ) * uRN, cube( texture2D( lmD, vL ).rgb ) * uRD, uDay )' : 'mix( cube( vBN ) * uRN, cube( vBD ) * uRD, uDay )'};
vec3 Ld = vec3( 0. ), lampS = vec3( 0. ), pool = vec3( 0. ); float outside = smoothstep( -.12, .05, vW.z ) * ( 1. - uDay ); float warm = clamp( ( bakeL.r - bakeL.b * 1.25 ) / max( bakeL.r, 1e-4 ), 0., 1. );
for ( int i = 0; i < 7; i ++ ) { vec3 d = uLamps[i].xyz + vViewPosition; float r2 = max( dot( d, d ), .02 ); vec3 l = d * inversesqrt( r2 ); Ld += l * uLamps[i].w / r2; if ( i > 2 && i < 6 ) { float up = dot( l, uUp ); pool += vec3( 1., .54, .25 ) * ( i == 5 ? 1.5 * smoothstep( .93, .55, abs( up ) ) : .75 * smoothstep( .98, .8, abs( up ) ) ) / ( r2 + .12 ) * exp( -r2 * .045 ) * saturate( dot( normal, l ) * .85 + .15 ); } ${o.leaf ? '' : `vec3 hh = normalize( l + geometryViewDir ); float a = max( material.roughness, .12 ); a *= a; float nh = saturate( dot( normal, hh ) ), dd = nh * nh * ( a * a - 1. ) + 1.; lampS += vec3( 1., .60, .32 ) * uLamps[i].w / r2 * a * a / ( 3.14 * dd * dd ) * saturate( dot( normal, l ) );`} }
Ld = normalize( Ld + 1e-5 ); bakeL *= 1. + mix( .55, 1.1, warm ) * ( 1. - uDay ); float bend = 1. + .75 * dot( normal - smoothN, uUp ) * ( 1. - warm ); bend *= mix( 1., clamp( ( dot( normal, Ld ) + .35 ) / ( max( dot( smoothN, Ld ), 0. ) + .35 ), .3, 1.9 ), warm * ( 1. - uDay ) );
irradiance += bakeL * PI * max( bend, .15 ) + pool * outside;
float lb = dot( bakeL, vec3( .3, .5, .2 ) ), occ = clamp( lb / mix( .035, .55, uDay ), 0., 1. );
#ifdef USE_ENVMAP
radiance += getIBLRadiance( geometryViewDir, normal, material.roughness ) * occ * occ * ( 1. - warm * .8 * ( 1. - uDay ) );
#endif
reflectedLight.directSpecular += lampS * .03 * ( 1. - uDay ) * smoothstep( .02, .3, lb * warm ) * 1.6;`)
      .replace('#include <emissivemap_fragment>', o.paper ? `float fib = .90 + .10 * vnoise( vW.xy * vec2( 90., 240. ) ) + .06 * vnoise( vW.xy * 24. ); float gl = 0.; vec3 q = -vViewPosition; for ( int i = 0; i < 3; i ++ ) { vec3 d = uLamps[i].xyz - q; gl += 1. / ( .8 + dot( d, d ) ); }
totalEmissiveRadiance = vec3( 1., .60, .31 ) * ( .20 + gl * .75 ) * fib * ( 1. - uDay ) + vec3( 1., .95, .86 ) * ( gl_FrontFacing ? .05 : .75 ) * fib * uDay;` : o.lamp ? `float ed = pow( abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), .55 ); totalEmissiveRadiance = vec3( 1., .56, .26 ) * mix( 1.4, 3.6, ed ) * ( .96 + .08 * vnoise( vW.xy * 160. ) ) * ( 1. - uDay ) * vT.r + vec3( 1., .95, .86 ) * .16 * uDay;` : '#include <emissivemap_fragment>')
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min( outgoingLight, vec3( 4. ) );\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => JSON.stringify([o.lm, !!o.leaf, !!o.paper, !!o.lamp, !!o.ground, !!m.map, !!m.normalMap]);
  return m;
}

const SKY = { uniforms: { d: { value: null }, uDay: U.day, disc: { value: DISC }, mirror: { value: 0 } }, vertexShader: `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4( mat3( modelViewMatrix ) ) * vec4( position, 1. ); gl_Position = p.xyww; }`, fragmentShader: `
varying vec3 vD; uniform sampler2D d; uniform float uDay, mirror; uniform vec3 disc; ${COMMON.replace(/uniform float uDay.*;/, '').replace(/varying.*;/g, '')}
vec3 at( sampler2D t, vec3 b, float rot ) { float az = atan( b.y, b.x ) + rot; vec2 uv = vec2( .5 - az / 6.2831853, ( .5 - asin( clamp( b.z, -1., 1. ) ) / 3.14159265 ) / .55 ); uv.y = min( uv.y, .9 ); vec3 c = texture2D( t, vec2( fract( uv.x ), uv.y ) ).rgb; return c * c * c * 4.; }
void main() { vec3 v = normalize( vD ), b = vec3( v.x, -v.z, v.y ); vec3 day = min( at( d, b, 1.758 ), vec3( 4. ) ); vec3 ng = mix( vec3( .0042, .0074, .018 ), vec3( .017, .024, .044 ), exp( -max( v.y, 0. ) * 4.5 ) ); ng *= .85 + .3 * vnoise( v.xz * 2.5 / ( .4 + max( v.y, 0. ) ) );
for ( int i = 0; i < 2; i ++ ) { float s = i == 0 ? 60. : 110.; vec3 q = v * s, id = floor( q ); float a = hash( id.xy + id.z * 17.7 ), k = hash( id.yz + id.x * 9.1 ); vec3 o = vec3( hash( id.zx + 3.1 ), hash( id.xy + 5.7 ), hash( id.yz + 8.3 ) ) * .6 + .2; float r = length( q - id - o ) / s; ng += step( .82, a ) * pow( k, 9. ) * ( i == 0 ? 2.6 : 1.1 ) * mix( vec3( 1., .86, .70 ), vec3( .75, .86, 1. ), a * 5.55 - 4.55 ) * exp( -r * r / ( 1.6e-6 ) ) * smoothstep( .02, .3, v.y ) * ( 1. - uDay ); }
float c = dot( v, disc ), r = acos( min( c, 1. ) ) / .021; vec3 e1 = normalize( cross( disc, vec3( 0, 1, 0 ) ) ), e2 = cross( e1, disc ); vec2 p = vec2( dot( v, e1 ), dot( v, e2 ) ) / .021; float mar = vnoise( p * 1.6 + 7. ) * .55 + vnoise( p * 3.7 + 3. ) * .3 + vnoise( p * 9. ) * .15; vec3 moon = vec3( 1., .95, .86 ) * mix( .75, 2.1, smoothstep( .28, .62, mar ) ) * ( .72 + .28 * sqrt( max( 0., 1. - r * r ) ) );
ng = mix( ng, moon, smoothstep( 1.03, .97, r ) ); ng += vec3( .40, .48, .70 ) * ( .10 * exp( -max( r - 1., 0. ) * .55 ) + .022 * exp( -max( r - 1., 0. ) * .09 ) ) * step( 1., r );
gl_FragColor = vec4( mix( ng, day, uDay ), 1. );
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` };
const WATER = { name: 'pond', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 }, uDay: { value: 0 }, bed: { value: null }, sun: { value: V(0, 1, 0) }, sunC: { value: V(0, 0, 0) } }, vertexShader: `uniform mat4 textureMatrix; varying vec4 vU; varying vec3 vP; void main() { vU = textureMatrix * vec4( position, 1. ); vP = ( modelMatrix * vec4( position, 1. ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }`, fragmentShader: `
uniform sampler2D tDiffuse; uniform float uTime, uDay; uniform vec3 sun, sunC; varying vec4 vU; varying vec3 vP; ${COMMON.replace(/uniform float uDay.*;/, '').replace(/varying.*;/g, '')}
float h( vec2 p ) { return vnoise( p * 2.3 + uTime * vec2( .16, .10 ) ) * .6 + vnoise( p * 6.1 - uTime * vec2( .22, .3 ) ) * .28 + vnoise( p * 15. + uTime * .5 ) * .07; }
void main() { vec3 v = normalize( cameraPosition - vP ); vec2 p = vP.xz; float e = .02, h0 = h( p ); vec3 n = normalize( vec3( h0 - h( p + vec2( e, 0. ) ), e * 26., h0 - h( p + vec2( 0., e ) ) ) ); float f = .02 + .98 * pow( 1. - max( dot( n, v ), 0. ), 5. );
vec2 uv = vU.xy / vU.w + n.xz * .16; vec3 r = texture2D( tDiffuse, clamp( uv, .002, .998 ) ).rgb; vec3 deep = mix( vec3( .0022, .0032, .0040 ), vec3( .050, .060, .035 ), uDay ); vec3 hv = normalize( v + sun ); r += sunC * pow( max( dot( n, hv ), 0. ), 900. ) * 30.;
gl_FragColor = vec4( mix( deep, min( r, vec3( 8. ) ), clamp( f * 1.25 + .06, 0., 1. ) ), 1. );
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` };

const VIEWS = { main: [[-7.4, 1.9, 10.4], [-.2, 1.72, .6], [-5.4, 2.1, 13.2], [-.4, 1.8, 1]], eng: [[-3.3, 1.55, 3.9], [.7, 1.35, 0]], wood: [[-3.05, 1.35, 1.75], [-2.4, 1.0, -.2]], stone: [[-1.7, .85, 5.1], [-.6, .12, 2.7]], roof: [[-5.6, 4.7, 4.5], [-2.7, 3.85, .6]], shoji: [[1.15, 1.45, 2.05], [.55, 1.32, 0]], water: [[.9, 2.35, 8.7], [4.1, -.1, 4.1]], room: [[-.55, 1.62, -.12], [-.38, .98, -4.2], [-.45, 1.62, -.1], [-.40, 1.0, -4.2], 58], lamp: [[4.35, 1.35, 5.1], [5.7, 1.05, 2.5]] };

async function start() {
  const canvas = $('#c'), gl = new THREE.WebGLRenderer({ canvas, antialias: lite, powerPreference: 'high-performance' }); gl.toneMapping = THREE.CustomToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.shadowMap.autoUpdate = false; gl.info.autoReset = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, .06, 200); scene.fog = new THREE.FogExp2(0x000000, .009);
  let done = 0, total = 1; const bar = f => { $('#bar').style.transform = `scaleX(${clamp(f, 0, 1)})`; $('#pct').textContent = Math.round(clamp(f, 0, 1) * 100) + '%' }, step = p => { total++; return p.then(x => { done++; bar(.55 * got + .45 * done / total); return x }) }; let got = 0;
  const meta = await (await fetch('scene.json')).json(), bl = new THREE.ImageBitmapLoader(); bl.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const T = {}, tex = (f, srgb, wrap = true, mip = true) => T[f] ||= step(bl.loadAsync(Q + f).then(i => { const t = new THREE.Texture(i); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = lite ? 4 : 8; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.needsUpdate = true; return t }));
  const geo = fetch(Q + 'house.bin').then(async r => { const size = lite ? 9.7e6 : 19.5e6; let n = 0; const count = new TransformStream({ transform(c, k) { n += c.byteLength; got = Math.min(1, n / size); bar(.55 * got + .45 * done / total); k.enqueue(c) } }); const s = r.body.pipeThrough(count), [a, b] = s.tee(), rd = a.getReader(), first = (await rd.read()).value; rd.cancel(); return new Response(first[0] === 0x1f ? b.pipeThrough(new DecompressionStream('gzip')) : b).arrayBuffer() }).then(b => new GLTFLoader().parseAsync(b, ''));
  const maps = Promise.all([['aN', 'atlas_night'], ['aD', 'atlas_day'], ['gN', 'ground_night'], ['gD', 'ground_day']].map(async ([k, f]) => { U[k].value = await tex(f + '.webp', false, false, false) })), skyT = Promise.all(['sky_day'].map(f => tex(f + '.webp', false, false, false)));
  const need = new Set(); for (const m of Object.values(meta.mats)) if (m.tex) { tex(m.tex + '.webp', true); if (m.bump) tex(m.tex + '_n.jpg', false) }
  const [g] = await Promise.all([geo, maps, skyT, ...Object.values(T)]); U.rN.value = meta.range.night; U.rD.value = meta.range.day; meta.lamps.forEach(l => { U.lamps.value.push(new THREE.Vector4(...l)); U.lampsView.value.push(new THREE.Vector4()) });
  const mats = {}, leaves = [], hideMirror = []; const [sd] = await skyT; [sd].forEach(t => { t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true });
  for (const o of [...g.scene.children]) {
    const name = o.material.name, part = o.userData.part, uv = o.userData.uv, key = name === 'ground' ? 'moss' : name, m = meta.mats[key]; if (!m) continue; const map = m.tex ? await T[m.tex + '.webp'] : null, nr = m.bump ? await T[m.tex + '_n.jpg'] : null;
    if (name === 'water2') { o.material = new THREE.MeshStandardMaterial({ color: 0x0a0f0c, roughness: .03, envMapIntensity: 1 }); scene.add(o); continue }
    if (name === 'glass') { o.material = new THREE.MeshPhysicalMaterial({ color: 0x0b0d0c, roughness: .04, transparent: true, opacity: .22, side: THREE.DoubleSide, depthWrite: false }); scene.add(o); continue }
    const two = m.leaf || ['paper', 'cloth', 'scroll'].includes(name), M = new THREE.MeshStandardMaterial({ map, normalMap: nr, roughness: m.leaf ? .95 : m.rough, metalness: name === 'metal' ? .45 : 0, side: two ? THREE.DoubleSide : THREE.FrontSide }); M.shadowSide = THREE.DoubleSide; if (nr) M.normalScale.set(m.bump, -m.bump); if (m.leaf) { M.alphaTest = .42; M.alphaToCoverage = true }
    o.material = realistic(M, { lm: part === 'lm' ? 'atlas' : part === 'gr' ? 'ground' : null, uv, tint: name === 'scroll' ? [2, 2, 2] : m.color, leaf: m.leaf, paper: name === 'paper', lamp: name === 'lamp', ground: name === 'ground' ? { map: { value: await T['gravel_floor.webp'] }, nr: { value: await T['gravel_floor_n.jpg'] } } : null });
    o.receiveShadow = true; o.castShadow = !['lamp', 'glass', 'pebble', 'ground', 'tatami'].includes(name); if (m.leaf) o.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .42, side: THREE.DoubleSide, onBeforeCompile: s => { s.uniforms.uUV = { value: V(...uv) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uUV;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv * uUV.z + uUV.xy;') } });
    if (['grass_medium_01', 'pebble', 'hinoki', 'black', 'metal', 'tatami', 'cloth', 'tea_set_01'].includes(name)) hideMirror.push(o); o.frustumCulled = true; scene.add(o);
  }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ ...SKY, side: THREE.BackSide, depthWrite: false })); sky.frustumCulled = false; sky.renderOrder = -1; SKY.uniforms.d.value = sd; scene.add(sky);
  const env = {}; { const pm = new THREE.PMREMGenerator(gl), s = new THREE.Scene(), k = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), sky.material); k.frustumCulled = false; s.add(k); for (const d of [0, 1]) { U.day.value = d; env[d] = pm.fromScene(s, d ? 0 : .02, .1, 50).texture } }
  const sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.setScalar(lite ? 2048 : 4096); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .018; sun.shadow.radius = lite ? 1.6 : 2.4; scene.add(sun, sun.target); sun.target.position.set(0, 1, 1.2);
  const pond = new Reflector(new THREE.PlaneGeometry(5.4, 5.8).translate(0, 0, 0), { textureWidth: lite ? 384 : 1024, textureHeight: lite ? 384 : 1024, shader: WATER, multisample: lite ? 0 : 4, clipBias: .003 }); pond.rotation.x = -Math.PI / 2; pond.position.set(4.0, -.16, 5.3); scene.add(pond); { const f = pond.onBeforeRender; pond.onBeforeRender = (...a) => { hideMirror.forEach(o => o.visible = false); f.apply(pond, a); hideMirror.forEach(o => o.visible = true) } }

  let comp = null, bloom; if (!lite) { comp = new EffectComposer(gl, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })); comp.addPass(new RenderPass(scene, cam)); bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .3, .7, 1.); comp.addPass(bloom); comp.addPass(new OutputPass()) }
  const halos = lite ? meta.lamps.slice(3, 6).map(l => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(255,170,90,.55)'); r.addColorStop(.35, 'rgba(255,130,50,.16)'); r.addColorStop(1, 'rgba(255,110,40,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.position.set(l[0], l[1], l[2]); s.scale.setScalar(1.5); scene.add(s); return s }) : [];
  const ctl = new OrbitControls(cam, canvas); Object.assign(ctl, { enableDamping: !reduced, dampingFactor: .07, minDistance: .35, maxDistance: 17, maxPolarAngle: 1.60, rotateSpeed: .55, zoomSpeed: .7, panSpeed: .5 });
  let day = 0, goal = 0, side = -1, pr = Math.min(devicePixelRatio || 1, lite ? 1.6 : 1.75), W = 1, H = 1, fly = null, expo = 1, adapt = 0;
  const low = pr * .55; let vf = 0;
  function size() { W = innerWidth; H = innerHeight; gl.setPixelRatio(pr); gl.setSize(W, H, false); if (comp) { comp.setPixelRatio(pr); comp.setSize(W, H) } cam.aspect = W / H; cam.fov = Math.max(vf, cam.aspect < .8 ? 58 : 42); cam.updateProjectionMatrix() }
  function light(d) {
    U.day.value = d * d * (3 - 2 * d); const s = d > .5 ? 1 : 0, f = Math.abs(d - .5) * 2, k = f * f; if (s !== side) { side = s; scene.environment = env[s]; sun.position.copy(s ? SUN : MOON).multiplyScalar(30).add(sun.target.position); sun.color.set(s ? 0xffe0bd : 0xb9c8ff); gl.shadowMap.needsUpdate = true }
    sun.intensity = (s ? 9 : .85) * k; scene.environmentIntensity = k; expo = 1.55 + (1.02 - 1.55) * U.day.value; scene.fog.color.setRGB(.012 + .50 * U.day.value, .017 + .60 * U.day.value, .030 + .72 * U.day.value); scene.fog.density = .007 - .001 * U.day.value; if (bloom) { bloom.strength = .13 - .07 * U.day.value; bloom.threshold = 1 + U.day.value } halos.forEach(h => h.material.opacity = 1 - U.day.value);
  }
  const wv = V(0, 0, 0);
  function draw(dt) {
    U.time.value += reduced ? 0 : dt; if (day !== goal) { day = reduced ? goal : clamp(day + Math.sign(goal - day) * dt / 2.6, 0, 1); light(day) }
    if (fly) { fly.t = Math.min(1, fly.t + dt / fly.d); const k = fly.t < .5 ? 4 * fly.t ** 3 : 1 - (-2 * fly.t + 2) ** 3 / 2; cam.position.lerpVectors(fly.a, fly.b, k); ctl.target.lerpVectors(fly.c, fly.e, k); if (fly.t === 1) fly = null }
    ctl.update(); if (cam.position.y < .12) cam.position.y = .12; cam.updateMatrixWorld(); const vm = cam.matrixWorldInverse; U.upView.value.set(0, 1, 0).transformDirection(vm); U.sunView.value.copy(side ? SUN : MOON).transformDirection(vm); U.lamps.value.forEach((l, i) => { wv.set(l.x, l.y, l.z).applyMatrix4(vm); U.lampsView.value[i].set(wv.x, wv.y, wv.z, l.w) });
    const w = pond.material.uniforms; w.uTime.value = U.time.value; w.uDay.value = U.day.value; w.sun.value.copy(side ? SUN : DISC); w.sunC.value.set(1, .9, .75).multiplyScalar(side ? sun.intensity * .4 : .12);
    const c = cam.position, inside = Math.abs(c.x) < 3.7 && c.z < .05 && c.z > -3.7 && c.y < 3; adapt += ((inside ? 1 : 0) - adapt) * (dt > .5 || window.__still ? 1 : 1 - Math.exp(-dt * 2.5)); gl.toneMappingExposure = expo * (1 + adapt * (.15 + 1.9 * U.day.value)); // eyes adjusting to the room
    gl.info.reset(); comp ? comp.render(dt) : gl.render(scene, cam);
  }
  function go(k, now) { const v = VIEWS[k]; vf = v[4] || 0; size(); const tall = innerWidth / innerHeight < .8 && v[2], a = V(...(tall ? v[2] : v[0])), b = V(...(tall ? v[3] : v[1])); document.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === k)); if (now || reduced) { cam.position.copy(a); ctl.target.copy(b); fly = null } else fly = { t: 0, d: 1.9, a: cam.position.clone(), b: a, c: ctl.target.clone(), e: b } }
  document.querySelectorAll('[data-v]').forEach(b => b.onclick = () => go(b.dataset.v)); const dn = $('#dn'); const setDay = (v, now) => { goal = v; if (now) { day = v; light(v) } dn.setAttribute('aria-pressed', !!v); dn.textContent = v ? 'حوّل إلى الليل' : 'حوّل إلى النهار' }; dn.onclick = () => setDay(goal ? 0 : 1);
  $('#qb').textContent = lite ? 'نسخة خفيفة' : 'نسخة عالية'; $('#qb').onclick = () => { location.hash = lite ? 'high' : 'lite'; location.reload() }; canvas.addEventListener('pointerdown', () => { fly = null; document.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', false)) });
  addEventListener('resize', size); size(); go('main', true); light(0); setDay(0, true);
  await gl.compileAsync(scene, cam); let raf = 0, last = performance.now(), n = 0, acc = 0, slow = 0;
  const tick = t => { raf = requestAnimationFrame(tick); const el = Math.min(.1, (t - last) / 1000); last = t; draw(el); n++; acc += el; if (acc > 1) { const f = n / acc; $('#fps').textContent = Math.round(f) + ' لقطة/ث'; if (f < 32 && pr > low) { if (++slow > 1) { pr = Math.max(low, pr * .85); size(); slow = 0 } } else slow = 0; n = acc = 0 } };
  window.demo = { draw, go: k => go(k, true), day: v => setDay(v, true), stop: () => cancelAnimationFrame(raf), info: () => ({ ...gl.info.render, tex: gl.info.memory.textures, lite, pr }), cam, ctl }; draw(.016); document.body.classList.add('ready'); if (!window.__still) raf = requestAnimationFrame(tick);
  document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); if (!document.hidden && !window.__still) { last = performance.now(); raf = requestAnimationFrame(tick) } });
}
start().catch(e => { console.error(e); $('#load').classList.add('bad'); $('#msg').textContent = 'تعذّر عرض النموذج على هذا الجهاز. جرّب متصفحاً أحدث، أو افتحه على جهاز آخر.' });
