// Extra shading bolted onto three's standard materials. Each effect is an option, so a material only pays for what it uses.
import * as THREE from 'three';
import { WATER_Y } from '../city';

export const SUN = new THREE.Vector3(-0.62, 0.4, 0.5).normalize();
export const sunRef = { light: null }; // the directional light, for the fog's shadow lookups
// shared by every patched material, updated once a frame in Game.jsx
export const U = {
  uTime: { value: 0 }, uSun: { value: SUN }, uSunView: { value: new THREE.Vector3() }, uUpView: { value: new THREE.Vector3(0, 1, 0) },
  // planar mirrors: the road under the car, and the sea
  uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflY: { value: 0 }, uReflOn: { value: 0 },
  // light baked for the ground (bake.js), and where the live sun shadows stop
  uBake: { value: null }, uShadowAt: { value: new THREE.Vector2() }, uLive: { value: 0 },
  uSea: { value: null }, uSeaMat: { value: new THREE.Matrix4() }, uSeaOn: { value: 0 },
};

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

/**
 * macro: large-scale colour variation, so tiled textures stop looking tiled
 * wet: standing water on flat ground (0..1 coverage), mirroring the scene through the road's reflection plane
 * sss: light bleeding through thin leaves when the sun is behind them
 * rim: Fresnel edge light, warm on the side facing a low sun
 * caustic: rippling light on anything under water, and thrown up onto the bridge above it
 * water: the sea itself; needs a `depth` attribute
 * bake: ground lit by the baked map, handing over to live shadows near the car
 * billboard: an instanced flat picture that turns to face the camera; needs a `kind` attribute picking its half of the texture
 */
export function surface(mat, opts) {
  const { macro = 0, wet = 0, sss = 0, rim = 0, caustic = 0, water = 0, bake = 0, billboard = 0 } = opts;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;${water ? 'attribute float depth; varying float vDepth;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          q = instanceMatrix * q;
        #endif
        vWp = (modelMatrix * q).xyz; }${water ? 'vDepth = depth;' : ''}`);
    if (billboard) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = (vMapUv.x + kind) * .5;')
      .replace('#include <beginnormal_vertex>', `vec3 bbAt = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz, bbTo = normalize(vec3(cameraPosition.x - bbAt.x, 0., cameraPosition.z - bbAt.z)), bbRight = vec3(bbTo.z, 0., -bbTo.x);
        vec3 objectNormal = normalize(bbRight * position.x * .5 + vec3(0., (position.y - 4.4) * .4, 0.) + bbTo * .8);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = bbRight * position.x + vec3(0., position.y, 0.);');
    let f = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp; uniform float uTime, uReflY, uReflOn; uniform vec3 uSun, uSunView, uUpView; uniform sampler2D uRefl, uSea; uniform mat4 uReflMat, uSeaMat; uniform float uSeaOn, uLive; uniform sampler2D uBake; uniform vec2 uShadowAt;${water ? 'varying float vDepth;' : ''}
      ${NOISE}`);
    const add = (chunk, code) => { f = f.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`); };
    if (macro) add('map_fragment', `{
      vec2 q = vec2(vWp.x + vWp.y * .73, vWp.z - vWp.y * .61);
      float big = fbm(q * .031), mid = fbm(q * .27 + 9.);
      diffuseColor.rgb *= 1. + ${macro.toFixed(3)} * ((big - .47) * 2.4 + (mid - .47) * 1.3);
      diffuseColor.rgb *= mix(vec3(1.), vec3(1.06, .99, .88), smoothstep(.4, .7, fbm(q * .06 + 31.)) * ${(macro * 1.4).toFixed(3)});
    }`);
    if (wet) f = f.replace('#include <map_fragment>', `#include <map_fragment>
      float puddle = smoothstep(${(0.72 - wet * 0.3).toFixed(3)}, ${(0.78 - wet * 0.3).toFixed(3)}, fbm(vWp.xz * vec2(.085, .07) + 3.) + .05 * vnoise(vWp.xz * 2.3));
      diffuseColor.rgb *= 1. - .45 * puddle;`);
    if (wet) add('roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor, .05, puddle);');
    if (wet) add('normal_fragment_maps', 'normal = normalize(mix(normal, uUpView, puddle * .96));');
    if (water) {
      f = f.replace('#include <map_fragment>', `#include <map_fragment>
        float foam = smoothstep(.55, .0, vDepth + .35 * vnoise(vWp.xz * .55 + uTime * .3) - .1 * sin(uTime * .8 + vWp.x * .05)) * smoothstep(.35, .6, vnoise(vWp.xz * 1.7 - uTime * .2));
        diffuseColor.rgb = mix(mix(vec3(.13, .21, .18), vec3(.02, .055, .06), smoothstep(0., 5., vDepth)), vec3(.85, .82, .74), foam);
        diffuseColor.a = max(foam, mix(.28, .97, smoothstep(0., 4.5, vDepth)));`);
      add('roughnessmap_fragment', 'roughnessFactor = mix(.12, .8, foam);');
    }
    if (bake) add('lights_fragment_end', `{
      vec3 bk = texture2D(uBake, vWp.xz / 1900. + .5).rgb;
      float sun = mix(1., bk.r, mix(1., smoothstep(58., 80., distance(vWp.xz, uShadowAt)), uLive));
      reflectedLight.directDiffuse *= sun; reflectedLight.directSpecular *= sun;
      reflectedLight.indirectDiffuse *= mix(.5, 1., bk.b);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1., .62, .26) * bk.g * .55;
    }`);
    const last = (code) => { f = f.replace('#include <opaque_fragment>', `${code}\n#include <opaque_fragment>`); };
    if (sss) last(`{
      vec3 V = normalize(vViewPosition);
      float through = pow(clamp(dot(V, -normalize(uSunView + normal * .35)), 0., 1.), 3.), wrap = clamp((.5 - dot(normal, uSunView)) / 1.5, 0., 1.);
      outgoingLight += diffuseColor.rgb * vec3(1.45, .95, .32) * (through * 3.2 + wrap * .55) * ${sss.toFixed(2)};
    }`);
    if (rim) last(`{
      vec3 V = normalize(vViewPosition);
      float edge = pow(1. - clamp(dot(normal, V), 0., 1.), 3.2), into = clamp(.5 - .5 * dot(V, uSunView), 0., 1.);
      outgoingLight += edge * mix(vec3(.42, .48, .54), vec3(1.7, 1.12, .55), into * into) * (.35 + .65 * clamp(dot(normal, uUpView) + .35, 0., 1.)) * ${rim.toFixed(2)};
    }`);
    if (wet) last(`if (uReflOn > 0.) {
      vec4 r = uReflMat * vec4(vWp, 1.);
      vec2 at = r.xy / r.w;
      float level = 1. - smoothstep(.1, .55, abs(vWp.y - uReflY)); // only true where the road is level with the mirror
      float f = schlick(dot(uUpView, normalize(vViewPosition)), .04) * level * uReflOn;
      // puddles are mirrors with a faint ripple; damp tarmac only smears what is above it
      vec3 sharp = texture2D(uRefl, at + (vec2(vnoise(vWp.xz * 5. + uTime * .7), vnoise(vWp.zx * 5. - uTime * .6)) - .5) * .005).rgb;
      vec3 blur = (texture2D(uRefl, at + vec2(0., .012)).rgb + texture2D(uRefl, at + vec2(.006, .035)).rgb + texture2D(uRefl, at + vec2(-.006, .065)).rgb + texture2D(uRefl, at + vec2(0., .1)).rgb) * .25;
      outgoingLight = mix(outgoingLight, min(mix(blur, sharp, puddle), vec3(4.)), clamp(f * mix(.4, 1.35, puddle), 0., .88));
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
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `nfs${JSON.stringify(opts)}`;
  return mat;
}
