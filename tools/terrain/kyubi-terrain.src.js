/* KYUBI ART — procedural 3D wireframe terrain (the site background).
   A dark-red wireframe world generated from noise in the vertex shader: low hills along a central valley,
   digital mountains on both sides and a far range that sinks into black fog. The ground flows toward the
   viewer forever (the grid slides one cell and wraps, the noise is sampled in world space, so nothing pops).
   A solid layer under the lines hides what is behind the hills and adds a faint red glow and a slow pulse;
   red embers drift through the scene; a light bloom lifts the bright lines on capable screens.
   Colours: black, dark red (the site's --red) and white only. No images.
   Built into js/kyubi-terrain.js (see tools/terrain/package.json); loaded on demand by js/kyubi-scene.js. */
import {
  WebGLRenderer, Scene, PerspectiveCamera, PlaneGeometry, BufferGeometry, BufferAttribute, ShaderMaterial,
  Mesh, Points, LineSegments, Color, Vector2, Vector3, AdditiveBlending, LinearSRGBColorSpace, NoToneMapping,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const BG = 0x050304;
/* grid lines only (no triangle diagonals): the same vertices as the plane, joined along rows and columns */
function gridLines(geo, sx, sz) {
  const idx = [], row = sx + 1;
  for (let j = 0; j <= sz; j++) for (let i = 0; i <= sx; i++) {
    const a = j * row + i;
    if (i < sx) idx.push(a, a + 1);
    if (j < sz) idx.push(a, a + row);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', geo.getAttribute('position'));
  g.setIndex(idx);
  return g;
}
const FOG = /* glsl */`
uniform float uFogNear;uniform float uFogFar;
float fogF(float d){return smoothstep(uFogNear,uFogFar,d);}`;
const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec2 mod289(vec2 x){return x-floor(x*(1./289.))*289.;}
vec3 permute(vec3 x){return mod289(((x*34.)+1.)*x);}
float snoise(vec2 v){
  const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);
  vec2 i=floor(v+dot(v,C.yy)),x0=v-i+dot(i,C.xx);
  vec2 i1=(x0.x>x0.y)?vec2(1.,0.):vec2(0.,1.);
  vec4 x12=x0.xyxy+C.xxzz;x12.xy-=i1;i=mod289(i);
  vec3 p=permute(permute(i.y+vec3(0.,i1.y,1.))+i.x+vec3(0.,i1.x,1.));
  vec3 m=max(.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.);m=m*m;m=m*m;
  vec3 x=2.*fract(p*C.www)-1.,h=abs(x)-.5,ox=floor(x+.5),a0=x-ox;
  m*=1.79284291400159-.85373472095314*(a0*a0+h*h);
  vec3 g;g.x=a0.x*x0.x+h.x*x0.y;g.yz=a0.yz*x12.xz+h.yz*x12.yw;
  return 130.*dot(m,g);
}`;

/* terrain height at a world position (x, z): valley in the middle, mountains on the sides, taller far away */
const HEIGHT = /* glsl */`
uniform float uAmp;uniform float uVal;
float terrain(vec2 p,float zv){
  float ax=abs(p.x)*uVal;
  float hills=snoise(p*.045)*.9+snoise(p*.11+7.3)*.35;
  float r=1.-abs(snoise(p*.022+3.1));r=r*r;
  float r2=1.-abs(snoise(p*.05-11.7));r2*=r2;
  float mount=(r*.75+r2*.35)*smoothstep(4.,26.,ax);
  float far=smoothstep(-30.,-150.,zv);
  float h=hills*mix(.55,1.,smoothstep(2.,10.,ax))+mount*(7.5+9.*far)+smoothstep(30.,70.,ax)*4.;
  return h*uAmp;
}`;

const TERRAIN_VS = /* glsl */`
${NOISE}
${HEIGHT}
uniform float uTravel;uniform float uCell;
varying float vH;varying float vDepth;varying float vZ;varying float vX;
void main(){
  vec3 p=position;
  p.z+=mod(uTravel,uCell);                    // slide the grid one cell, then wrap
  float h=terrain(vec2(p.x,p.z-uTravel),p.z);  // noise in world space: the ground really moves
  p.y=h;vH=h;vZ=p.z-uTravel;vX=p.x;
  vec4 mv=modelViewMatrix*vec4(p,1.);vDepth=-mv.z;
  gl_Position=projectionMatrix*mv;
}`;

/* wire: dark red lines, brighter (toward white) on the peaks, a soft dip behind the hero text, black fog */
const WIRE_FS = /* glsl */`
${FOG}
uniform vec3 uRed;uniform float uDim;uniform vec2 uRes;uniform float uTime;uniform float uFade;uniform float uVal;
varying float vH;varying float vDepth;varying float vZ;varying float vX;
void main(){
  float hN=clamp(vH/14.,0.,1.);
  vec3 c=uRed*(.32+.9*hN)+vec3(1.)*pow(hN,3.)*.35;
  float pulse=exp(-pow(fract(vZ*.012+uTime*.06)-.5,2.)*900.);      // a slow wave of light running along the ground
  c+=uRed*pulse*.55;
  vec2 s=gl_FragCoord.xy/uRes;
  c*=mix(uVal>1.?.8:.5,1.,smoothstep(.06,.34,abs(s.x-.5)))*mix(.7,1.,smoothstep(.75,.35,s.y)); // calm behind the hero text
  float f=fogF(vDepth);
  gl_FragColor=vec4(c*(1.-f)*uDim*uFade,1.);
}`;

/* solid: hides lines behind the hills, adds a faint red glow on the slopes */
const SOLID_FS = /* glsl */`
${FOG}
uniform vec3 uRed;uniform float uDim;uniform float uFade;
varying float vH;varying float vDepth;varying float vZ;varying float vX;
void main(){
  float hN=clamp(vH/14.,0.,1.);
  vec3 c=vec3(.02,.012,.014)+uRed*(.03+.1*hN*hN);
  float f=fogF(vDepth);
  gl_FragColor=vec4(mix(c*uDim*uFade,vec3(${new Color(BG).toArray().map(v => v.toFixed(4)).join(',')}),f),1.);
}`;

/* sky: black, with a low red glow along the horizon */
const SKY_VS = /* glsl */`varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,.9999,1.);}`;
const SKY_FS = /* glsl */`
uniform vec3 uRed;uniform float uDim;uniform float uHor;uniform float uFade;varying vec2 vU;
void main(){
  float d=vU.y-uHor;
  float g=exp(-d*d*38.)*.2+exp(-max(d,0.)*5.)*.05;
  vec3 c=vec3(.0196,.0118,.0157)+uRed*g*uDim*uFade*mix(.75,1.,1.-abs(vU.x-.5)*1.6);
  gl_FragColor=vec4(c,1.);
}`;

/* embers: small red points drifting toward the viewer and upward, a few with a white core */
const PTS_VS = /* glsl */`
uniform float uTime;uniform float uTravel;uniform float uPx;uniform vec3 uBox;
attribute float aSeed;
varying float vA;varying float vW;varying float vDepth;
void main(){
  vec3 p=position;
  p.z=mod(p.z+uTravel*.8+aSeed*13.,uBox.z)-uBox.z+14.;
  p.y=mod(p.y+uTime*(.25+aSeed*.5),uBox.y)+.5;
  p.x+=sin(uTime*.3+aSeed*40.)*1.2;
  vec4 mv=modelViewMatrix*vec4(p,1.);vDepth=-mv.z;
  vA=.35+.65*(.5+.5*sin(uTime*(1.+aSeed*2.)+aSeed*60.));vW=step(.86,aSeed);
  gl_PointSize=uPx*(1.+aSeed*1.6)*(26./max(vDepth,1.));
  gl_Position=projectionMatrix*mv;
}`;
const PTS_FS = /* glsl */`
${FOG}
uniform vec3 uRed;uniform float uDim;uniform float uFade;
varying float vA;varying float vW;varying float vDepth;
void main(){
  vec2 q=gl_PointCoord-.5;float r=length(q);if(r>.5)discard;
  float core=exp(-r*r*40.),halo=exp(-r*r*10.);
  vec3 c=uRed*halo*.9+mix(uRed,vec3(1.),.5+.5*vW)*core*.8;
  gl_FragColor=vec4(c*vA*(1.-fogF(vDepth))*uDim*uFade,1.);
}`;

export function createTerrain(opts) {
  let { mobile, portrait, W, H, red } = opts;
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, antialias: !mobile, alpha: false, depth: true, stencil: false, powerPreference: mobile ? 'low-power' : 'high-performance' });
  renderer.outputColorSpace = LinearSRGBColorSpace; renderer.toneMapping = NoToneMapping;
  renderer.setClearColor(BG, 1);

  const scene = new Scene();
  const camera = new PerspectiveCamera(60, W / H, .1, 300);
  const R = new Color(red[0] / 255, red[1] / 255, red[2] / 255);

  const common = {
    uRed: { value: new Vector3(R.r, R.g, R.b) }, uDim: { value: 1 }, uFade: { value: 0 },
    uFogNear: { value: 30 }, uFogFar: { value: 175 }, uTime: { value: 0 }, uTravel: { value: 0 }, uVal: { value: 1 },
  };

  /* ground: 200 wide, 210 deep, from the camera into the distance */
  const segX = mobile ? 72 : 130, segZ = mobile ? 84 : 150, Wd = mobile ? 140 : 200, Dp = 210;
  const cell = Dp / segZ;
  const geo = new PlaneGeometry(Wd, Dp, segX, segZ);
  geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -Dp / 2 + 16);
  const tU = { ...common, uAmp: { value: 1 }, uCell: { value: cell }, uRes: { value: new Vector2(1, 1) } };
  const solid = new Mesh(geo, new ShaderMaterial({ uniforms: tU, vertexShader: TERRAIN_VS, fragmentShader: SOLID_FS, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  const lgeo = gridLines(geo, segX, segZ);
  const wire = new LineSegments(lgeo, new ShaderMaterial({ uniforms: tU, vertexShader: TERRAIN_VS, fragmentShader: WIRE_FS, depthWrite: false }));
  solid.renderOrder = 0; wire.renderOrder = 1; solid.frustumCulled = wire.frustumCulled = false;
  scene.add(solid, wire);

  /* far mountain range: big ridges far away, moving very slowly, almost swallowed by the fog */
  const fsx = mobile ? 60 : 110, fsz = mobile ? 10 : 16;
  const fgeo = new PlaneGeometry(520, 90, fsx, fsz);
  fgeo.rotateX(-Math.PI / 2); fgeo.translate(0, 0, -215);
  const fU = { ...common, uAmp: { value: 2.2 }, uCell: { value: 1e6 }, uRes: tU.uRes, uTravel: { value: 0 }, uFogNear: { value: 60 }, uFogFar: { value: 265 } };
  const farSolid = new Mesh(fgeo, new ShaderMaterial({ uniforms: fU, vertexShader: TERRAIN_VS, fragmentShader: SOLID_FS, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  const flgeo = gridLines(fgeo, fsx, fsz);
  const farWire = new LineSegments(flgeo, new ShaderMaterial({ uniforms: fU, vertexShader: TERRAIN_VS, fragmentShader: WIRE_FS, depthWrite: false }));
  farSolid.frustumCulled = farWire.frustumCulled = false; farWire.renderOrder = 1;
  scene.add(farSolid, farWire);

  /* sky */
  const sU = { uRed: common.uRed, uDim: common.uDim, uFade: common.uFade, uHor: { value: .5 } };
  const sky = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: sU, vertexShader: SKY_VS, fragmentShader: SKY_FS, depthWrite: false, depthTest: false }));
  sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);

  /* embers */
  const N = mobile ? 110 : 280, box = new Vector3(140, 22, 190);
  const pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - .5) * box.x; pos[i * 3 + 1] = Math.random() * box.y; pos[i * 3 + 2] = -Math.random() * box.z; seed[i] = Math.random(); }
  const pgeo = new BufferGeometry(); pgeo.setAttribute('position', new BufferAttribute(pos, 3)); pgeo.setAttribute('aSeed', new BufferAttribute(seed, 1));
  const pU = { ...common, uPx: { value: 1 }, uBox: { value: box }, uFogNear: { value: 20 }, uFogFar: { value: 150 } };
  const pts = new Points(pgeo, new ShaderMaterial({ uniforms: pU, vertexShader: PTS_VS, fragmentShader: PTS_FS, transparent: true, blending: AdditiveBlending, depthWrite: false }));
  pts.frustumCulled = false; pts.renderOrder = 2; scene.add(pts);

  /* bloom: light, at reduced resolution, not on phones */
  let composer = null, bloom = null, useBloom = !mobile;
  function buildComposer() {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new Vector2(W / 2, H / 2), .55, .35, .18);
    composer.addPass(bloom);
  }
  if (useBloom) buildComposer();

  let pr = 1, base = 1;
  function setSize() {
    const ratio = Math.max(.5, base * pr);
    renderer.setPixelRatio(ratio); renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.fov = portrait ? 72 : 58; camera.updateProjectionMatrix();
    tU.uRes.value.set(W * ratio, H * ratio); common.uVal.value = portrait ? 1.9 : 1;
    pU.uPx.value = ratio * (mobile ? 2.4 : 2.8);
    if (composer) { composer.setPixelRatio(ratio); composer.setSize(W, H); bloom.resolution.set(W / 2, H / 2); }
  }
  base = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5);
  setSize();

  let travel = 0, time = 0, amb = false;
  const cam = { x: 0, y: 6, lx: 0, ly: 3 };
  function render(dt, s) {
    time += dt; travel += dt * (5.5 + s.ts * 10);
    if (s.amb !== amb) { amb = s.amb; pr = amb ? .65 : 1; setSize(); }
    common.uTime.value = time; common.uTravel.value = travel; fU.uTravel.value = travel * .03;
    const dim = .4 + .6 * s.dim; common.uDim.value = dim; common.uFade.value = s.fade;
    // camera: a slow glide with gentle sway; the cursor adds a little parallax; scrolling lifts the view
    cam.x = s.mx * 2.2 + Math.sin(time * .11) * 1.2;
    cam.y = (portrait ? 7.5 : 6.2) - s.my * .8 + s.prog * 2.5 + Math.sin(time * .17) * .25;
    camera.position.set(cam.x, cam.y, 14);
    camera.lookAt(cam.x * .35, (portrait ? -4 : 3.2) - s.prog * 1.2 - s.my * .5, -70);
    // keep the horizon glow where the horizon is
    const hz = new Vector3(0, 0, -230).project(camera); sU.uHor.value = hz.y * .5 + .5 + .02;
    if (composer && useBloom) composer.render(dt); else renderer.render(scene, camera);
  }
  function resize(w, h, p) { W = w; H = h; portrait = p; setSize(); }
  function setRed(rgb) { common.uRed.value.set(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255); }
  function lower() { // called when frames run late: drop bloom first, then resolution
    if (useBloom) { useBloom = false; return true; }
    if (pr > .6) { pr *= .8; setSize(); return true; }
    return false;
  }
  function dispose() { renderer.dispose(); geo.dispose(); fgeo.dispose(); lgeo.dispose(); flgeo.dispose(); pgeo.dispose(); canvas.remove(); }
  return { canvas, render, resize, setRed, lower, dispose, gl: renderer.getContext() };
}
