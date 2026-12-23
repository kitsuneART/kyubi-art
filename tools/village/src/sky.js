// Night sky: clear air, stars, the moon, and the moonlight that casts the shadows
import * as THREE from 'three';
import { NOISE } from './mat.js';
export class Sky {
  constructor(scene, gl, mobile) {
    // the moon stands beside the logo on wide screens, above it on phones
    const D = this.disc = new THREE.Vector3(...(mobile ? [.1, .50, -1] : [.5, .28, -1])).normalize(); this.gl = gl;
    this.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { disc: { value: D } },
      vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4( mat3( modelViewMatrix ) ) * vec4( position, 1. ); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 disc; ${NOISE}
void main() { vec3 v = normalize( vD ); vec3 ng = mix( vec3( .0042, .0074, .018 ), vec3( .019, .025, .044 ), exp( -max( v.y, 0. ) * 4.5 ) ); ng *= .85 + .3 * vnoise( v.xz * 2.5 / ( .4 + max( v.y, 0. ) ) );
for ( int i = 0; i < 2; i ++ ) { float s = i == 0 ? 60. : 110.; vec3 q = v * s, id = floor( q ); float a = hash( id.xy + id.z * 17.7 ), k = hash( id.yz + id.x * 9.1 ); vec3 o = vec3( hash( id.zx + 3.1 ), hash( id.xy + 5.7 ), hash( id.yz + 8.3 ) ) * .6 + .2; float r = length( q - id - o ) / s; ng += step( .82, a ) * pow( k, 9. ) * ( i == 0 ? 2.6 : 1.1 ) * mix( vec3( 1., .86, .70 ), vec3( .75, .86, 1. ), a * 5.55 - 4.55 ) * exp( -r * r / 1.6e-6 ) * smoothstep( .02, .3, v.y ); }
float c = dot( v, disc ), r = acos( min( c, 1. ) ) / .034; vec3 e1 = normalize( cross( disc, vec3( 0, 1, 0 ) ) ), e2 = cross( e1, disc ); vec2 p = vec2( dot( v, e1 ), dot( v, e2 ) ) / .034; float mar = vnoise( p * 1.6 + 7. ) * .55 + vnoise( p * 3.7 + 3. ) * .3 + vnoise( p * 9. ) * .15;
vec3 moon = vec3( 1., .93, .80 ) * mix( .7, 1.9, smoothstep( .28, .62, mar ) ) * ( .72 + .28 * sqrt( max( 0., 1. - r * r ) ) ); ng = mix( ng, moon, smoothstep( 1.02, .98, r ) ); ng += vec3( .46, .48, .62 ) * ( .10 * exp( -max( r - 1., 0. ) * .55 ) + .022 * exp( -max( r - 1., 0. ) * .10 ) ) * step( 1., r );
gl_FragColor = vec4( ng, 1. );
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = 10; scene.add(this.dome); // drawn after solid things: hidden sky costs nothing
    const L = this.key = new THREE.DirectionalLight(0xb9c8ff, 1.15), r = this.reach = mobile ? 26 : 32, c = L.shadow.camera; L.castShadow = true; L.shadow.mapSize.setScalar(mobile ? 1536 : 4096); c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 170; L.shadow.bias = -.0005; L.shadow.normalBias = .03; L.shadow.radius = mobile ? 1.6 : 2.4; scene.add(L, L.target);
    this.dir = new THREE.Vector3(.62, .78, -.42).normalize(); this.at = new THREE.Vector3(1e9, 0, 0); scene.fog = new THREE.FogExp2(new THREE.Color(.012, .016, .027), .0085);
    { const s = new THREE.Scene(), d = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), this.mat); d.frustumCulled = false; s.add(d); const p = new THREE.PMREMGenerator(gl); scene.environment = p.fromScene(s, .02, .1, 50).texture; p.dispose(); d.geometry.dispose() }
  }
  /** true when the shadows have to be drawn again */
  update(focus) {
    const L = this.key, step = 6, x = Math.round(focus.x / step) * step, z = Math.round(focus.z / step) * step; if (x === this.at.x && z === this.at.z) return false;
    this.at.set(x, focus.y, z); L.target.position.copy(this.at); L.position.copy(this.at).addScaledVector(this.dir, 85); L.target.updateMatrixWorld(); L.updateMatrixWorld(); return true;
  }
}
