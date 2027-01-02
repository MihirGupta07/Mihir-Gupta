// Extra shading bolted onto three's standard materials. Each effect is an option, so a material only pays for what it uses.
import * as THREE from 'three';
import { MODELS, unpack } from './models';
import { WATER_Y } from '../city';

export const SUN = new THREE.Vector3(-0.62, 0.4, 0.5).normalize();
// Crushed stone for the tarmac, close to. Each stone is the patch nearest to its own point. Red: how light it is, dark in the cracks. Green and blue: which way it slopes. Repeats without a seam
function stones(size = 256, cells = 26) {
  const rnd = (i, j, k) => { const v = Math.sin((((i % cells) + cells) % cells) * 127.1 + (((j % cells) + cells) % cells) * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  const px = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * cells, v = (y / size) * cells, I = Math.floor(u), J = Math.floor(v); let a = 9, b = 9, dx = 0, dy = 0, tone = 0;
    for (let j = J - 1; j <= J + 1; j++) for (let i = I - 1; i <= I + 1; i++) { const ex = u - i - rnd(i, j, 1), ey = v - j - rnd(i, j, 2), d = Math.hypot(ex, ey); if (d < a) { b = a; a = d; dx = ex; dy = ey; tone = rnd(i, j, 3); } else if (d < b) b = d; }
    const top = Math.min(1, (b - a) * 3.2), o = (y * size + x) * 4; // 0 in the crack between two stones
    px[o] = 255 * (0.12 + top * (0.28 + 0.6 * tone * tone)); px[o + 1] = 127.5 + 110 * dx * (1.3 - top); px[o + 2] = 127.5 + 110 * dy * (1.3 - top); px[o + 3] = 255;
  }
  const t = new THREE.DataTexture(px, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export const sunRef = { light: null }; // the directional light, for the fog's shadow lookups
// shared by every patched material, updated once a frame in Game.jsx
export const U = {
  uTime: { value: 0 }, uSun: { value: SUN }, uSunView: { value: new THREE.Vector3() }, uUpView: { value: new THREE.Vector3(0, 1, 0) },
  // planar mirrors: the road under the car, and the sea
  uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflY: { value: 0 }, uReflOn: { value: 0 },
  // the street around the car, for its paint and glass to mirror (Street in post.jsx): six pictures, and where each was taken from. Clear where there is only sky
  uStreet: { value: null }, uStreetOn: { value: 0 }, uFrom: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
  // light baked for the ground (bake.js), and where the live sun shadows stop
  uStones: { value: stones() },
  uSheet: { value: new THREE.Texture() }, // the picture sheet of the street models
  uBake: { value: null }, uLots: { value: null }, uShadowAt: { value: new THREE.Vector2() }, uLive: { value: 0 },
  uSea: { value: null }, uSeaMat: { value: new THREE.Matrix4() }, uSeaOn: { value: 0 },
  // the weather (weather.js), set by Weather in Game.jsx
  uHazeCool: { value: new THREE.Color() }, uHazeWarm: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uCloudLo: { value: new THREE.Color() }, uCloudHi: { value: new THREE.Color() }, uCloud: { value: 0 }, uDisc: { value: 1 },
  uMist: { value: 1 }, uShaft: { value: 1 }, uLamp: { value: 0 }, uGlow: { value: 1 }, uPuddle: { value: 0 }, uDamp: { value: 0 }, uRain: { value: 0 },
  // the car's own lights, and the height of the street it is on
  uHead: { value: new THREE.Vector3() }, uHeadDir: { value: new THREE.Vector3(0, 0, 1) }, uBeam: { value: 0 }, uTail: { value: 0 }, uFloor: { value: 0 },
};
// The colour of far-off air in a direction: cool, but warm towards the sun. The sky's horizon and everything fading into it use this.
export const HAZE = `
  uniform vec3 uHazeCool, uHazeWarm;
  vec3 hazeAt(vec3 v){ float s = max(dot(normalize(v.xz + 1e-5), normalize(vec2(${SUN.x.toFixed(4)}, ${SUN.z.toFixed(4)}))), 0.); return mix(uHazeCool, uHazeWarm, s * s * s * (.25 + .75 * s)); }
`;

// Value noise, its fractal sum, and a cellular pattern for caustics
export const NOISE = `
  float hash21(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
  // Light focused by ripples: the bright creases of two warped, drifting noise fields
  float caustic(vec2 p, float t){
    vec2 q = p + .7 * vec2(vnoise(p * 1.3 + t * .5), vnoise(p * 1.3 - t * .4 + 7.));
    float a = 1. - abs(2. * vnoise(q * 1.15 + t * .22) - 1.), b = 1. - abs(2. * vnoise(q.yx * 1.4 - t * .27 + 3.) - 1.);
    return pow(a, 9.) + pow(b, 9.) + 2.5 * pow(a * b, 5.);
  }
  float schlick(float ndv, float f0){ return f0 + (1. - f0) * pow(1. - clamp(ndv, 0., 1.), 5.); }
`;

// three's own reflection, with the street laid over the sky. The further a spot is from where a picture was taken, the more its view of it shifts: 12 m is about how far off the walls are
const STREET = `
  uniform samplerCube uStreet; uniform float uStreetOn; uniform vec3 uFrom[6];
  vec4 streetAt(vec3 v, float rough){
    vec3 a = abs(v); int i = a.x > a.y && a.x > a.z ? (v.x > 0. ? 0 : 1) : a.y > a.z ? (v.y > 0. ? 2 : 3) : (v.z > 0. ? 4 : 5);
    vec4 c = textureLod(uStreet, v * 12. + vWp - uFrom[i], sqrt(rough) * 6.); return vec4(min(c.rgb, vec3(5.)), c.a) * uStreetOn;
  }
  ${THREE.ShaderChunk.envmap_physical_pars_fragment.replace(/(vec3 getIBLRadiance[\s\S]*?)return envMapColor\.rgb \* envMapIntensity;/, '$1vec4 near = streetAt(reflectVec, roughness); return (envMapColor.rgb * (1. - near.a) + near.rgb) * envMapIntensity;')}`;

/**
 * Every material gets, whatever its options: lamp, shop and tunnel light from the baked map, the car's headlights and brake lights, damp, and haze.
 * open: above the tunnels, so never inside one
 * glow: lights up with the weather
 * macro: large-scale colour variation, so tiled textures stop looking tiled
 * wet: standing water on flat ground (0..1 coverage), mirroring the scene through the road's reflection plane
 * sss: light bleeding through thin leaves when the sun is behind them
 * rim: Fresnel edge light, warm on the side facing a low sun
 * caustic: rippling light on anything under water, and thrown up onto the bridge above it
 * water: the sea itself; needs a `depth` attribute
 * bake: ground lit by the baked map, handing over to live shadows near the car
 * paint: a vehicle. Corners whose u is -9 are not painted: they ignore the instance's colour, and v is how rough they are. Below -19 it comes from the sheet of models.js
 * own: each corner brings its own roughness and metal, in place of a uv
 * street: mirrors the real street around the car, and the weather's sky above it
 * lots: paved ground around buildings, from paveLots in bake.js
 * fold: [w, h] size of the tiles in a sheet whose uvs were written by kit.js: tile 64 * column + 1 + u repeats inside its own cell, foldAt rows down
 * billboard: an instanced flat picture that turns to face the camera; the number of pictures side by side, and needs a `kind` attribute picking one
 * litter: fallen leaves, where the blue of paveLots says there are trees
 * worn: tarmac of different ages: fine grain close to, and stretches that are bleached, crazed or newly laid
 * sway: leaves moving a little in the wind
 * blades: grass, one tuft for each `spot` (x, y, z, turn) and `tone` (colour, size), gone beyond this many metres
 */
export function surface(mat, opts) {
  const { fold = null, foldAt = 0, macro = 0, wet = 0, sss = 0, rim = 0, caustic = 0, water = 0, bake = 0, billboard = 0, open = 0, glow = 0, lots = 0, paint = 0, litter = 0, sway = 0, blades = 0, worn = 0, own = 0, street = 0 } = opts;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;${water ? 'attribute float depth; varying float vDepth;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          q = instanceMatrix * q;
        #endif
        #ifdef USE_BATCHING
          q = batchingMatrix * q;
        #endif
        vWp = (modelMatrix * q).xyz; }${water ? 'vDepth = depth;' : ''}`);
    if (paint) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRaw; varying vec2 vSheet;').replace('#include <color_vertex>', '#include <color_vertex>\nvRaw = -1.; vSheet = vec2(-1.); if (uv.x < -19.5) { vRaw = floor(uv.y) * .1; vSheet = vec2(uv.x + 21., fract(uv.y)); vColor.rgb = color.rgb; } else if (uv.x < -8.5) { vRaw = uv.y; vColor.rgb = color.rgb; }');
    if (own) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vOwn;').replace('#include <color_vertex>', '#include <color_vertex>\nvOwn = uv;');
    if (sway) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float k = smoothstep(1.5, 8., position.y) * .09; transformed.x += sin(uTime * 1.3 + position.y * .9 + position.z * 1.7) * k; transformed.z += cos(uTime * 1.7 + position.x * 1.9) * k; }`);
    if (blades) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 spot, tone; uniform float uTime; varying vec3 vTone;').replace('#include <begin_vertex>', `vTone = tone.rgb; vec3 transformed;
      { float c = cos(spot.w), s = sin(spot.w), k = tone.w * (1. - smoothstep(${(blades * 0.62).toFixed(1)}, ${blades.toFixed(1)}, distance(spot.xz, cameraPosition.xz))); transformed = vec3(c * position.x + s * position.z, position.y, c * position.z - s * position.x) * k;
        transformed.xz += sin(uTime * 2.1 + spot.xz * .6) * position.y * .16 * k; transformed += spot.xyz; }`);
    if (billboard) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv.x = (vMapUv.x + kind) / ${billboard.toFixed(1)};`)
      .replace('#include <beginnormal_vertex>', `vec3 bbAt = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz, bbTo = normalize(vec3(cameraPosition.x - bbAt.x, 0., cameraPosition.z - bbAt.z)), bbRight = vec3(bbTo.z, 0., -bbTo.x);
        vec3 objectNormal = normalize(bbRight * position.x * .5 + vec3(0., (position.y - 4.4) * .4, 0.) + bbTo * .8);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = bbRight * position.x + vec3(0., position.y, 0.);');
    let f = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp; uniform float uTime, uReflY, uReflOn; uniform vec3 uSun, uSunView, uUpView; uniform sampler2D uRefl, uSea; uniform mat4 uReflMat, uSeaMat; uniform float uSeaOn, uLive; uniform sampler2D uBake, uLots; uniform vec2 uShadowAt; uniform vec3 uHead, uHeadDir; uniform float uBeam, uTail, uFloor, uLamp, uGlow, uPuddle, uDamp, uRain;${water ? 'varying float vDepth;' : ''}
      ${NOISE}${HAZE}`);
    const add = (chunk, code) => { f = f.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`); };
    // bk: what bake.js knows about this spot. inside: under a tunnel roof, where no daylight comes
    add('clipping_planes_fragment', `vec3 bk = texture2D(uBake, vWp.xz / 1900. + .5).rgb; float inside = ${open ? '0.' : '1. - smoothstep(.06, .24, bk.b)'}, damp = uDamp * (1. - inside);`);
    if (own) { f = f.replace('#include <common>', '#include <common>\nvarying vec2 vOwn;'); add('metalnessmap_fragment', 'metalnessFactor = vOwn.y;'); }
    add('roughnessmap_fragment', `${own ? 'roughnessFactor = vOwn.x;' : ''} roughnessFactor *= 1. - .42 * damp;`);
    if (street) f = f.replace('#include <envmap_physical_pars_fragment>', STREET);
    if (paint) { f = f.replace('#include <common>', '#include <common>\nvarying float vRaw; varying vec2 vSheet; uniform sampler2D uSheet;'); add('color_fragment', '{ vec3 q = texture2D(uSheet, vSheet).rgb; if (vSheet.x >= 0.) diffuseColor.rgb *= q; }'); add('metalnessmap_fragment', 'if (vRaw >= 0.) { roughnessFactor = vRaw; metalnessFactor = 0.; }'); }
    if (blades) { f = f.replace('#include <common>', '#include <common>\nvarying vec3 vTone;'); add('map_fragment', 'diffuseColor.rgb *= vTone * 2.7;'); }
    if (glow) add('emissivemap_fragment', 'totalEmissiveRadiance *= uGlow;');
    if (macro) add('map_fragment', `{
      vec2 q = vec2(vWp.x + vWp.y * .73, vWp.z - vWp.y * .61);
      float big = fbm(q * .031), mid = fbm(q * .27 + 9.);
      diffuseColor.rgb *= 1. + ${macro.toFixed(3)} * ((big - .47) * 2.4 + (mid - .47) * 1.3);
      diffuseColor.rgb *= mix(vec3(1.), vec3(1.06, .99, .88), smoothstep(.4, .7, fbm(q * .06 + 31.)) * ${(macro * 1.4).toFixed(3)});
    }`);
    if (litter) add('color_fragment', `{
      float fall = texture2D(uLots, vWp.xz / 1900. + .5).b * ${litter.toFixed(2)} * smoothstep(.25, .6, fbm(vWp.xz * .45 + 5.) + .12);
      if (fall > .015) { // two layers of leaves, each in its own small square; far off only their colour is left
        float blur = smoothstep(.02, .09, length(fwidth(vWp.xz))); vec3 mean = vec3(.2, .095, .028);
        for (int i = 0; i < 2; i++) { vec2 g = vWp.xz * (i == 0 ? 6.5 : 9.) + float(i) * 3.7, id = floor(g); float h = hash21(id), a = h * 50.; vec2 q = fract(g) - .5 - (vec2(hash21(id + 7.), hash21(id + 13.)) - .5) * .4; q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
          float on = smoothstep(1., .75, length(q * vec2(2.9, 4.6))) * step(1. - fall * 1.15, h); vec3 hue = mix(mix(vec3(.3, .1, .02), vec3(.36, .22, .045), hash21(id + 21.)), vec3(.13, .07, .035), step(.7, hash21(id + 31.)));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(hue, mean, blur), mix(on, fall * .42, blur)); }
      }
    }`);
    if (worn) f = f.replace('#include <common>', '#include <common>\nuniform sampler2D uStones; vec3 chip = vec3(0.);');
    if (worn) add('map_fragment', `{
      vec2 w = vWp.xz; float px = length(fwidth(w)), age = fbm(w * .024 + 50.), old = smoothstep(.49, .6, age), fresh = smoothstep(.4, .33, age), n = vnoise(w * 1.3);
      float lum = dot(diffuseColor.rgb, vec3(.33)), paint = smoothstep(.22, .36, lum); // leave the markings alone
      vec3 tar = diffuseColor.rgb * (1. + old * .3 - fresh * .3) * mix(vec3(1.), vec3(1.04, 1., .93), old);
      float web = min(abs(vnoise(w * .8 + n * .5) - .5), abs(vnoise(w.yx * 1.1 + 9. - n * .4) - .5)); // crazing, only where it is old
      tar *= 1. - .5 * old * smoothstep(.014 + px * .6, .004, web) * smoothstep(.1, .02, px) * smoothstep(.4, .6, vnoise(w * .13 + 4.));
      // stones in the mix, at two sizes and two angles so that the repeat does not show. Far off they average out by themselves
      chip = texture2D(uStones, w * 2.9).rgb * .6 + texture2D(uStones, mat2(.8, .6, -.6, .8) * w * 1.13 + .37).rgb * .4 - vec3(.36, .5, .5);
      tar *= 1. + chip.r * 1.5; chip *= 1. - paint * .6;
      diffuseColor.rgb = mix(tar, diffuseColor.rgb * (1. - .22 * old * step(.52, vnoise(w * 7.))), paint);
    }`);
    if (lots) add('color_fragment', `{
      vec2 w = vWp.xz; vec3 lot = texture2D(uLots, w / 1900. + .5).rgb; float n = fbm(w * .55 + 3.), m = fbm(w * .09 + 17.);
      float paved = smoothstep(.36, .6, lot.r + (n - .47) * .55), tar = smoothstep(.3, .7, lot.g);
      vec2 j = abs(fract(w / 3.6) - .5); float joint = smoothstep(.486, .497, max(j.x, j.y)) * (1. - tar), crack = smoothstep(.035, .0, abs(vnoise(w * .42 + n * 1.6) - .5)) * smoothstep(.45, .6, m);
      vec3 slab = mix(vec3(.235, .222, .198), vec3(.1, .098, .095), tar) * (.62 + .8 * n) * (.75 + .5 * m);
      slab *= 1. - .5 * joint - .45 * crack; slab = mix(slab, vec3(.05, .046, .04), smoothstep(.6, .78, fbm(w * .21 + 40.)) * .5);
      diffuseColor.rgb = mix(diffuseColor.rgb * mix(1., .7, smoothstep(.06, .36, lot.r)), slab, paved);
    }`);
    if (wet) f = f.replace('#include <map_fragment>', `#include <map_fragment>
      float puddle = (1. - inside) * smoothstep(${(0.72 - wet * 0.3).toFixed(3)}, ${(0.79 - wet * 0.3).toFixed(3)}, fbm(vWp.xz * vec2(.17, .14) + 3.) * .72 + fbm(vWp.xz * .035 + 11.) * .36 + .07 * vnoise(vWp.xz * 1.7) - .05 + uPuddle);
      vec2 ring = vec2(0.); // where drops land
      if (uRain > 0. && puddle + damp > .3) for (int i = 0; i < 2; i++) {
        vec2 c = vWp.xz * (i == 0 ? 2.1 : 3.3) + float(i) * 7.3, id = floor(c), at = vec2(hash21(id), hash21(id + 9.)) * .5 + .25, d = fract(c) - at;
        float t = fract(uTime * 1.25 + hash21(id + 3.)), r = length(d), w = sin(clamp((r - t * .42) * 46., -3.14, 3.14)) * (1. - t) * smoothstep(.45, .3, r);
        ring += d / max(r, .02) * w * uRain;
      }
      diffuseColor.rgb *= (1. - .45 * puddle) * (1. - .3 * damp);`);
    if (wet) add('roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor, .05, puddle);');
    if (wet) add('normal_fragment_maps', 'normal = normalize(mix(normal, uUpView, max(puddle * .96, damp * .45)) + (viewMatrix * vec4(ring.x, 0., ring.y, 0.)).xyz * .22);');
    if (worn) add('normal_fragment_maps', 'normal = normalize(normal + (viewMatrix * vec4(chip.g, 0., chip.b, 0.)).xyz * .9);');
    if (water) {
      f = f.replace('#include <map_fragment>', `#include <map_fragment>
        float foam = smoothstep(.55, .0, vDepth + .35 * vnoise(vWp.xz * .55 + uTime * .3) - .1 * sin(uTime * .8 + vWp.x * .05)) * smoothstep(.35, .6, vnoise(vWp.xz * 1.7 - uTime * .2));
        diffuseColor.rgb = mix(mix(vec3(.13, .21, .18), vec3(.02, .055, .06), smoothstep(0., 5., vDepth)), vec3(.85, .82, .74), foam);
        diffuseColor.a = max(foam, mix(.28, .97, smoothstep(0., 4.5, vDepth)));`);
      add('roughnessmap_fragment', 'roughnessFactor = mix(.12, .8, foam);');
    }
    add('lights_fragment_end', `{
      ${bake ? `float sun = mix(1., bk.r, mix(1., smoothstep(58., 80., distance(vWp.xz, uShadowAt)), uLive));
      reflectedLight.directDiffuse *= sun; reflectedLight.directSpecular *= sun;
      reflectedLight.indirectDiffuse *= mix(.5, 1., bk.b);` : ''}
      float day = 1. - inside;
      reflectedLight.directDiffuse *= day; reflectedLight.directSpecular *= day; reflectedLight.indirectDiffuse *= mix(.13, 1., day); reflectedLight.indirectSpecular *= mix(.05, 1., day);
      float up = dot(normal, uUpView), high = vWp.y - uFloor;
      reflectedLight.indirectDiffuse += material.diffuseColor * vec3(1., .63, .3) * bk.g * mix(uLamp * exp(-max(high - 5., 0.) * .35), 2.6, inside) * mix(.55, 1., max(up, 0.));
      if (uBeam + uTail > 0.) {
        vec3 to = vWp - uHead; float ahead = dot(to, uHeadDir), off = length(to - uHeadDir * ahead - vec3(0., to.y, 0.));
        float face = mix(.3, 1., max(dot(normal, -normalize((viewMatrix * vec4(to, 0.)).xyz)), 0.));
        float cone = smoothstep(1., .25, off / (1.1 + ahead * .36)) * smoothstep(.2, 3.5, ahead) * smoothstep(62., 14., ahead) * smoothstep(2.6, -.1, to.y - ahead * .02) / (1. + ahead * .045);
        reflectedLight.directDiffuse += material.diffuseColor * vec3(1., .9, .72) * cone * face * uBeam * 9.;
        float back = -ahead - 4.3; // the rear lights are this far behind the front ones
        reflectedLight.directDiffuse += material.diffuseColor * vec3(1., .07, .035) * uTail * 2.2 * smoothstep(-.25, .6, back) * exp(-(back * back * .2 + off * off * .42)) * smoothstep(1.6, 0., to.y);
      }
    }`);
    const last = (code) => { f = f.replace('#include <opaque_fragment>', `${code}\n#include <opaque_fragment>`); };
    if (sss) last(`{
      vec3 V = normalize(vViewPosition);
      float through = pow(clamp(dot(V, -normalize(uSunView + normal * .35)), 0., 1.), 3.), wrap = clamp((.5 - dot(normal, uSunView)) / 1.5, 0., 1.);
      outgoingLight += diffuseColor.rgb * vec3(1.45, .95, .32) * (through * 3.2 + wrap * .55) * ${sss.toFixed(2)};
    }`);
    // a panel's edge is thinner than a pixel, and would glint in some pixels and not in others: where the surface bends that fast, only its plain colour is left
    if (street) last('float bend = smoothstep(.2, .9, length(fwidth(vNormal))); outgoingLight = mix(outgoingLight, diffuseColor.rgb * .25 + totalEmissiveRadiance, bend);');
    if (rim) last(`{
      vec3 V = normalize(vViewPosition);
      float edge = pow(1. - clamp(dot(normal, V), 0., 1.), 3.2), into = clamp(.5 - .5 * dot(V, uSunView), 0., 1.);
      outgoingLight += edge * mix(vec3(.42, .48, .54), vec3(1.7, 1.12, .55), into * into) * (.35 + .65 * clamp(dot(normal, uUpView) + .35, 0., 1.)) * ${rim.toFixed(2)}${street ? ' * (1. - bend)' : ''}${paint ? ' * (1. - .8 * smoothstep(.3, .7, vRaw))' : ''};
    }`);
    if (wet) last(`if (uReflOn > 0.) {
      vec4 r = uReflMat * vec4(vWp, 1.);
      vec2 at = r.xy / r.w;
      float level = 1. - smoothstep(.1, .55, abs(vWp.y - uReflY)); // only true where the road is level with the mirror
      float f = schlick(dot(uUpView, normalize(vViewPosition)), .04) * level * uReflOn;
      // puddles are mirrors with a faint ripple; damp tarmac only smears what is above it
      vec3 sharp = texture2D(uRefl, at + (vec2(vnoise(vWp.xz * 5. + uTime * .7), vnoise(vWp.zx * 5. - uTime * .6)) - .5) * .005 + ring * .02).rgb;
      float j = hash21(gl_FragCoord.xy); vec3 blur = vec3(0.); // a different stretch for every pixel, so lamps smear instead of showing four times over
      for (int i = 0; i < 4; i++) { float q = (float(i) + j) * .25; blur += min(texture2D(uRefl, at + vec2((fract(j * 7.3 + float(i) * .38) - .5) * .03 * q, .004 + q * .13)).rgb, vec3(3.)); }
      blur *= .25;
      outgoingLight = mix(outgoingLight, min(mix(blur, sharp, puddle), vec3(4.)), clamp(f * mix(.22 + .7 * damp, 1.05, puddle) * mix(1., .45, inside), 0., mix(.5, .72, puddle)));
    }`);
    if (water) last(`{
      vec3 V = normalize(vViewPosition);
      float k = schlick(dot(normal, V), .03) * (1. - foam);
      if (uSeaOn > 0.) { vec4 r = uSeaMat * vec4(vWp, 1.); vec3 w = normal - uUpView; outgoingLight = mix(outgoingLight, texture2D(uSea, clamp(r.xy / r.w + w.xy * .05, .002, .998)).rgb * vec3(.44, .62, .66), k * .85); }
      diffuseColor.a = max(diffuseColor.a, k);
    }`);
    if (caustic) last(`{
      float under = ${WATER_Y.toFixed(1)} - vWp.y;
      if (under > 0.) {
        outgoingLight *= exp(-under * vec3(.42, .16, .18));
        outgoingLight += diffuseColor.rgb * vec3(1., .92, .7) * caustic(vWp.xz * .42, uTime) * 2.6 * exp(-under * .28) * smoothstep(0., .35, under);
      } else if (vWp.z > 400. && (abs(vWp.x) < 112. || vWp.z > 600.)) { // bounced up from the surface
        float face = 1. - clamp(dot(normal, uUpView) + .35, 0., 1.);
        outgoingLight += diffuseColor.rgb * vec3(1., .86, .6) * caustic((vWp.xz + vWp.y * .8) * .85, uTime * .9) * face * .55 * exp(under * .13);
      }
    }`);
    // haze goes in before tone mapping, so both graphics settings fade into the same colour; tall things stay clearer
    f = f.replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', `
      #ifdef USE_FOG
        float fogged = (1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth)) * mix(1., .6, smoothstep(8., 90., vWp.y));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeAt(vWp - cameraPosition) * mix(1., .25, inside), fogged);
      #endif
      #include <tonemapping_fragment>`);
    if (fold) { // read every map through foldTex
      f = f.replace('void main() {', `vec4 foldTex(sampler2D s, vec2 uv) {
        vec2 dx = dFdx(uv), dy = dFdy(uv), size = vec2(${fold.map((v) => v.toFixed(6)).join(', ')});
        if (uv.y < 0.) return textureGrad(s, uv + vec2(0., 2.), dx, dy);
        vec2 id = floor(uv / 64.), edge = clamp((abs(dx) + abs(dy)) * .5, .004, .5), t = clamp(fract(uv), edge, 1. - edge); // stay clear of the neighbouring tile
        return textureGrad(s, vec2(id.x + t.x, 0.) * size + vec2(0., 1. - (id.y + ${foldAt.toFixed(1)} + 1. - t.y) * size.y), dx * size, dy * size);
      }
      void main() {`);
      for (const c of ['map_fragment', 'normal_fragment_maps', 'roughnessmap_fragment', 'emissivemap_fragment']) f = f.replace(`#include <${c}>`, THREE.ShaderChunk[c].replace(/texture2D\( (\w+), (\w+) \)/g, 'foldTex($1, $2)'));
    }
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `nfs${JSON.stringify(opts)}`;
  return mat;
}
// Car paint: parked, moving, all of it
export const carPaint = (more) => surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.3, envMapIntensity: 1.25, ...more }), { rim: 0.45, paint: 1 });
// The street models and their picture sheet, both or neither. Resolves when they are in, or when it is clear that they will not come
export const street = Promise.all([fetch('/nfs/street.bin?v=1').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))), new THREE.TextureLoader().loadAsync('/nfs/street.webp?v=1')])
  .then(([b, t]) => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; U.uSheet.value = t; return unpack(b); })
  .catch((e) => { for (const k in MODELS) delete MODELS[k]; console.warn('No street models, so they are drawn in code', e); });
