// Materials of the world: photographed surfaces, lit by baked lamp light (light map or light volume), a live moon and the night sky
import * as THREE from 'three';
import { U } from './kit.js';
export const RANGE = 5;
// Film-like response: AgX with a little more contrast and colour
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) { color = AgXToneMapping( color ); color = pow( color, vec3( 1.22 ) ) * 1.10; float l = dot( color, vec3( .2126, .7152, .0722 ) ); return clamp( mix( vec3( l ), color, 1.16 ), 0., 1. ); }`);
export const NOISE = `vec3 cube( vec3 v ) { return v * v * v; }
float hash( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
float vnoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }`;
/** where a place keeps its light: {A,B: 3D textures, lo, size, dim, curve} */
export class Place {
  constructor({ A, B, lo, size, dim, curve = 0, gain = 1, paper = 1, move }) { this.a = arguments[0]; this.u = { vA: { value: A }, vB: { value: B }, vLo: { value: new THREE.Vector3(...lo) }, vSz: { value: new THREE.Vector3(...size) }, vN: { value: new THREE.Vector3(...dim) }, vCurve: { value: curve }, uGain: { value: gain }, uPaper: { value: paper }, vM: { value: move || new THREE.Matrix4() } } }
  /** the same light for a copy of a house standing elsewhere; M brings a point back to the original */
  moved(M) { return new Place({ ...this.a, move: M }) }
}
const VOL = `uniform highp sampler3D vA, vB; uniform vec3 vLo, vSz, vN; uniform float vCurve, uGain, uPaper; uniform mat4 vM;
vec3 volAt( vec3 q ) { vec3 p = ( vM * vec4( q, 1. ) ).xyz; float Y = -p.z, bx = 0., by = 0.; if ( vCurve > .5 ) { bx = 2.6 * sin( Y * .062 ) + .8 * sin( Y * .021 + 1. ); by = .055 * max( 0., Y ) - .012 * max( 0., Y - 70. ); } vec3 g = ( vec3( p.x - bx, Y, p.y - by ) - vLo ) / vSz; return ( clamp( g, 0., 1. ) * ( vN - 1. ) + .5 ) / vN; }`;
/** m: a MeshStandardMaterial. o: {place, lm, tint, leaf, paper, lamp, ground, inst, swing, wet} */
export function lit(m, o) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, o.place.u, { uT: U.time, uTint: { value: new THREE.Vector3(...(o.tint || [1, 1, 1])) } }); if (o.lm) s.uniforms.lmN = { value: o.lm };
    if (o.ground) { s.uniforms.gravel = { value: o.ground.map }; s.uniforms.gravelN = { value: o.ground.nr }; s.uniforms.uPond = { value: new THREE.Vector3(...o.ground.pond) } }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
${o.noTint ? '' : 'attribute vec4 _tint;'} ${o.inst ? 'attribute vec4 iTint;' : ''} ${o.lm ? 'attribute vec2 uv1;' : ''} uniform float uT; varying vec3 vT, vW; varying vec2 vL;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vT = ${o.noTint ? 'vec3( 1. )' : '_tint.rgb * 3.'} ${o.inst ? '* iTint.rgb * 3.' : ''}; vL = ${o.lm ? 'uv1' : 'vec2( 0. )'};
${o.swing ? 'float sp = instanceMatrix[3].x * 2. + instanceMatrix[3].z; transformed.x += sin( uT * 1.3 + sp ) * .06 * min( transformed.y, 0. ); transformed.z += cos( uT * 1.1 + sp ) * .045 * min( transformed.y, 0. );' : ''}
${o.leaf ? `vec3 wp = ( modelMatrix * ${o.inst ? 'instanceMatrix *' : ''} vec4( position, 1. ) ).xyz; float sw = clamp( transformed.y * .35, 0., 1. ) * ${o.leaf === 'far' ? '.0' : '.016'}; vec3 off = vec3( sin( uT * 1.3 + wp.x * 1.7 + wp.z ) + .4 * sin( uT * 4.1 + wp.y * 9. + wp.x * 13. ), .3 * sin( uT * 2.3 + wp.z * 7. ), cos( uT * 1.1 + wp.z * 1.9 ) ) * sw; transformed += off${o.inst ? ' / max( length( instanceMatrix[0].xyz ), .1 )' : ''};` : ''}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vW = ( modelMatrix * ${o.inst ? 'instanceMatrix *' : ''} vec4( transformed, 1. ) ).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vT, vW; varying vec2 vL; uniform vec3 uTint; uniform float uT; ${NOISE} ${VOL} ${o.lm ? 'uniform sampler2D lmN;' : ''} ${o.ground ? 'uniform sampler2D gravel, gravelN; uniform vec3 uPond; float gMix;' : ''} vec3 bakeL;`)
      .replace('#include <map_fragment>', o.ground ? `
vec4 a1 = texture2D( map, vMapUv ), a2 = texture2D( map, vMapUv.yx * .37 + .31 ), b1 = texture2D( gravel, vMapUv * 1.333 );
float hB = dot( b1.rgb, vec3( .333 ) ), nn = vnoise( vW.xz * 5. ) * .5 + vnoise( vW.xz * 17. ) * .3; gMix = smoothstep( .38, .62, vT.r + ( nn - .4 ) * .5 - ( hB - .4 ) * .35 );
vec3 mossC = mix( a1.rgb, a2.rgb, .45 ) * vec3( .62, .68, .70 ) * ( .72 + .5 * vnoise( vW.xz * .8 ) ); mossC = mix( mossC, mossC * vec3( 1.25, 1.02, .72 ), smoothstep( .45, .8, vnoise( vW.xz * .33 + 4. ) ) ); float wet = smoothstep( .02, -.16, vW.y - uPond.y ) * step( distance( vW.xz, uPond.xz ), 3.6 );
diffuseColor.rgb = mix( b1.rgb * vec3( .58, .69, .82 ), mossC, gMix ) * mix( 1., .42, wet );` : `${m.map ? 'diffuseColor *= texture2D( map, vMapUv );' : ''} diffuseColor.rgb *= uTint * vT;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness; ${m.normalMap ? `vec4 nrT = texture2D( normalMap, vNormalMapUv ); ${o.ground ? 'nrT = mix( texture2D( gravelN, vMapUv * 1.333 ), nrT, gMix );' : ''} ${o.leaf ? '' : 'roughnessFactor = clamp( roughness * nrT.b / .75, .06, 1. );'}` : ''} ${o.ground ? 'roughnessFactor = mix( roughnessFactor, .25, wet );' : ''} ${o.wet ? 'roughnessFactor *= mix( 1., .45, smoothstep( .35, .75, vnoise( vW.xz * .7 ) * .6 + vnoise( vW.xz * 2.9 ) * .4 ) );' : ''}`)
      .replace('#include <normal_fragment_maps>', `vec3 smoothN = nonPerturbedNormal; if ( ! ( dot( smoothN, smoothN ) > .5 ) ) smoothN = normalize( vViewPosition ); ${m.normalMap ? `vec3 mapN = vec3( nrT.xy * 2. - 1., 0. ); mapN.z = sqrt( saturate( 1. - dot( mapN.xy, mapN.xy ) ) ); mapN.xy *= normalScale; normal = normalize( tbn * mapN );` : ''} if ( ! ( dot( normal, normal ) > .5 && dot( normal, normal ) < 2. ) ) normal = smoothN;`)
      .replace('#include <lights_fragment_maps>', `
vec3 vc = volAt( vW + inverseTransformDirection( smoothN, viewMatrix ) * .12 ); vec3 vAvg = cube( texture( vA, vc ).rgb ) * ${RANGE.toFixed(1)}, vDir = transpose( mat3( vM ) ) * ( ( texture( vB, vc ).rgb * 2. - 1. ) * 1.4 ); vec3 wN = inverseTransformDirection( normal, viewMatrix ), wS = inverseTransformDirection( smoothN, viewMatrix );
${o.lm ? `bakeL = cube( texture2D( lmN, vL ).rgb ) * ${RANGE.toFixed(1)} * clamp( ( 1.35 + dot( wN, vDir ) ) / ( 1.35 + dot( wS, vDir ) ), .35, 1.9 );` : o.leaf ? 'bakeL = vAvg * max( .45, 1.05 + .8 * dot( wN, vDir ) );' : 'bakeL = vAvg * max( .06, 1. + dot( wN, vDir ) );'}
float warm = clamp( ( bakeL.r - bakeL.b * 1.25 ) / max( bakeL.r, 1e-4 ), 0., 1. ); bakeL *= ( 1. + mix( .55, 1.1, warm ) ) * uGain; irradiance += ( bakeL + vCurve * vec3( .015, .020, .034 ) * ( .65 + .35 * wN.y ) ) * PI;
float lb = dot( bakeL, vec3( .3, .5, .2 ) ), occ = clamp( lb / .035, 0., 1. );
#ifdef USE_ENVMAP
radiance += getIBLRadiance( geometryViewDir, normal, material.roughness ) ${o.shine ? `* ${o.shine.toFixed(2)}` : '* occ * occ * ( 1. - warm * .8 )'};
#endif
${o.leaf ? '' : `{ float ld = length( vDir ); vec3 l = normalize( ( viewMatrix * vec4( vDir + 1e-4, 0. ) ).xyz ), hh = normalize( l + geometryViewDir ); float a = max( material.roughness, .2 ); a *= a; float nh = saturate( dot( normal, hh ) ), dd = nh * nh * ( a * a - 1. ) + 1.; reflectedLight.directSpecular += vAvg * uGain * ld * 2.2 * .05 * a * a / ( dd * dd ) * saturate( dot( normal, l ) ) * ${o.lm ? 'min( 1., lb / max( dot( vAvg, vec3( .3, .5, .2 ) ), 1e-3 ) )' : '1.'}; }`}`)
      .replace('#include <emissivemap_fragment>', o.paper ? `float fib = .90 + .10 * vnoise( vW.xy * vec2( 90., 240. ) + vW.z * 90. ) + .06 * vnoise( vW.xy * 24. + vW.z * 24. ); float gl = .42 + .34 * vnoise( vW.xz * .55 + vW.y * .8 ); totalEmissiveRadiance = vec3( 1., .60, .31 ) * gl * fib * uPaper;` : o.lamp ? `float ed = pow( abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), .55 ); totalEmissiveRadiance = vec3( 1., .56, .26 ) * mix( 1.4, 3.6, ed ) * ( .96 + .08 * vnoise( vW.xy * 160. ) ) * vT.r;` : o.glow ? `totalEmissiveRadiance = diffuseColor.rgb * ${o.glow.toFixed(3)};` : '#include <emissivemap_fragment>')
      .replace('#include <opaque_fragment>', 'outgoingLight = min( outgoingLight, vec3( 4. ) ); if ( ! ( outgoingLight.r + outgoingLight.g + outgoingLight.b >= 0. ) ) outgoingLight = vec3( 0. );\n#include <opaque_fragment>');
    if (o.leaf) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{ float back = pow( saturate( dot( -geometryViewDir, directionalLights[0].direction ) * .5 + .5 ), 3. ); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * .10 * ( .35 + back ); }
#endif`);
  };
  m.customProgramCacheKey = () => JSON.stringify([!!o.lm, o.leaf || 0, !!o.paper, !!o.lamp, !!o.ground, !!o.inst, !!o.swing, !!o.wet, o.glow || 0, !!o.noTint, o.shine || 0, !!m.map, !!m.normalMap]); return m;
}
const TWO = ['paper', 'cloth', 'scroll', 'shide'], METAL = { metal: .45, brass: .9 };
/** hands out one material per surface, place and use */
export class Library {
  constructor(A, defs) { this.A = A; this.defs = defs; this.c = new Map() }
  static async open(A) { return A.lib ||= A.json('mats.json').then(d => new Library(A, d)) }
  textures(names) { const A = this.A, J = []; for (const n of new Set(names.flatMap(n => n === 'ground' ? ['moss', 'gravel'] : [n]))) { const d = this.defs[n]; if (!d || !d.tex) continue; J.push(A.tex(`t_${d.tex}.webp`, { srgb: true })); if (d.bump || n === 'woods') J.push(A.tex(`t_${d.tex}_n.webp`)) } return Promise.all(J) }
  async get(n, place, o = {}) {
    const k = [n, o.key || '', !!o.inst, !!o.swing, o.shine || 0].join(); if (!place.mats) place.mats = new Map(); if (place.mats.has(k)) return place.mats.get(k); const p = this.make(n, place, o); place.mats.set(k, p); return p;
  }
  async make(n, place, o) {
    const d = this.defs[n === 'ground' ? 'moss' : n] || { color: [1, 1, 1], rough: .8 }, A = this.A, T = f => A.tex(f, { srgb: !/_n\.webp$/.test(f) });
    if (n === 'glass') return new THREE.MeshPhysicalMaterial({ color: 0x0b0d0c, roughness: .04, transparent: true, opacity: .22, side: THREE.DoubleSide, depthWrite: false });
    const map = d.tex ? await T(`t_${d.tex}.webp`) : null, nr = d.tex && (d.bump || n === 'woods') ? await T(`t_${d.tex}_n.webp`) : null, m = new THREE.MeshStandardMaterial({ map, normalMap: nr, roughness: d.leaf ? .9 : d.rough, metalness: METAL[n] || 0, side: d.leaf || TWO.includes(n) ? THREE.DoubleSide : THREE.FrontSide });
    m.shadowSide = THREE.DoubleSide; if (nr) m.normalScale.set(d.bump || 1, -(d.bump || 1)); if (d.leaf) { m.alphaTest = .42; m.alphaToCoverage = true; if (n === 'woods') m.normalScale.set(1, 1) }
    return lit(m, { place, lm: o.lm, inst: o.inst, swing: o.swing, wet: o.wet && n === 'flag', shine: o.shine, tint: n === 'blossom' ? [1.22, .88, .72] : d.color, leaf: d.leaf ? n === 'woods' ? 'far' : 'near' : 0, paper: n === 'paper', lamp: n === 'lamp', ground: n === 'ground' ? { map: await T('t_gravel_floor.webp'), nr: await T('t_gravel_floor_n.webp'), pond: o.pond } : null });
  }
}
