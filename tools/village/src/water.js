// The pond: a true mirror of the garden, broken by small ripples
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { NOISE } from './mat.js';
import { U } from './kit.js';
export function pond(size, px, moon) {
  const m = new Reflector(new THREE.PlaneGeometry(size, size), { textureWidth: px, textureHeight: px, multisample: px > 500 ? 4 : 0, clipBias: .003, shader: { name: 'pond', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 }, sun: { value: moon } },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vU; varying vec3 vP; void main() { vU = textureMatrix * vec4( position, 1. ); vP = ( modelMatrix * vec4( position, 1. ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform vec3 sun; varying vec4 vU; varying vec3 vP; ${NOISE}
float h( vec2 p ) { return vnoise( p * 2.3 + uTime * vec2( .16, .10 ) ) * .6 + vnoise( p * 6.1 - uTime * vec2( .22, .3 ) ) * .28 + vnoise( p * 15. + uTime * .5 ) * .07; }
void main() { vec3 v = normalize( cameraPosition - vP ); vec2 p = vP.xz; float e = .02, h0 = h( p ); vec3 n = normalize( vec3( h0 - h( p + vec2( e, 0. ) ), e * 26., h0 - h( p + vec2( 0., e ) ) ) ); float f = .02 + .98 * pow( 1. - max( dot( n, v ), 0. ), 5. );
vec2 uv = vU.xy / vU.w + n.xz * .16; vec3 r = texture2D( tDiffuse, clamp( uv, .002, .998 ) ).rgb; vec3 hv = normalize( v + sun ); r += vec3( .12, .11, .09 ) * pow( max( dot( n, hv ), 0. ), 900. ) * 30.;
gl_FragColor = vec4( mix( vec3( .0022, .0032, .0040 ), min( r, vec3( 8. ) ), clamp( f * 1.3 + .08, 0., 1. ) ), 1. );
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` } }); m.rotation.x = -Math.PI / 2; m.material.uniforms.uTime = U.time; return m;
}
