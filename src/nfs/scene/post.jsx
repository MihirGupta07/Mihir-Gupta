// Whole-frame effects: planar mirrors rendered before the frame, volumetric light added after it.
import { forwardRef, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Effect, EffectAttribute } from 'postprocessing';
import { WATER_Y } from '../city';
import { rig, get } from '../store';
import { streak, TAPS } from '../speed';
import { brief } from './stream';
import { SUN, U, sunRef } from './shading';

// ---------- planar reflection ----------
const UP = new THREE.Vector3(0, 1, 0), BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const eye = new THREE.Vector3(), look = new THREE.Vector3(), rot = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
const flip = (v, y) => { v.y = 2 * y - v.y; return v; };
function mirror(gl, scene, camera, cam, rt, y, matrix, shadows) {
  eye.setFromMatrixPosition(camera.matrixWorld); rot.extractRotation(camera.matrixWorld);
  look.set(0, 0, -1).applyMatrix4(rot).add(eye);
  cam.position.copy(flip(eye, y)); cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(UP); cam.lookAt(flip(look, y));
  cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
  matrix.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  // bend the near plane onto the mirror, so nothing below the surface leaks in
  plane.setComponents(0, 1, 0, -(y + 0.06)).applyMatrix4(cam.matrixWorldInverse);
  clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const p = cam.projectionMatrix.elements;
  q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
  clip.multiplyScalar(2 / clip.dot(q));
  p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
  const target = gl.getRenderTarget();
  gl.shadowMap.autoUpdate = shadows;
  gl.setRenderTarget(rt); gl.clear(); gl.render(scene, cam);
  gl.setRenderTarget(target);
}
export function Mirrors() {
  const { size } = useThree();
  const m = useMemo(() => {
    const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: false });
    const cam = new THREE.PerspectiveCamera();
    return { road: rt(), sea: rt(), cam };
  }, []);
  useEffect(() => { m.road.setSize(size.width >> 1, size.height >> 1); m.sea.setSize(size.width >> 1, size.height >> 1); }, [m, size]);
  useEffect(() => () => { m.road.dispose(); m.sea.dispose(); U.uRefl.value = U.uSea.value = null; U.uReflOn.value = U.uSeaOn.value = 0; }, [m]);
  useFrame(({ gl, scene, camera }) => {
    const c = rig.car, sea = scene.getObjectByName('sea'), coast = camera.position.z > 250 && camera.position.y > WATER_Y;
    // a target can't be read while it is being drawn
    U.uRefl.value = U.uSea.value = null; U.uReflOn.value = U.uSeaOn.value = 0;
    if (sea) sea.visible = false;
    const y = c.y + 0.02, road = camera.position.y > y + 0.1;
    // the sun's shadow map is drawn once a frame, by whichever pass comes first
    rig.lite?.(true); const whole = brief();
    if (road) mirror(gl, scene, camera, m.cam, m.road, y, U.uReflMat.value, true);
    if (coast) mirror(gl, scene, camera, m.cam, m.sea, WATER_Y, U.uSeaMat.value, !road);
    rig.lite?.(false); whole();
    gl.shadowMap.autoUpdate = !road && !coast;
    if (sea) sea.visible = true;
    if (road) { U.uRefl.value = m.road.texture; U.uReflY.value = y; U.uReflOn.value = 1; }
    if (coast) { U.uSea.value = m.sea.texture; U.uSeaOn.value = 1; }
  });
  return null;
}

// ---------- the street in the paint ----------
// What the car mirrors: a small picture in each of six directions, one of them taken anew every frame. The sky is left out, and comes from the weather
const ORDER = [0, 4, 1, 2, 5, 3]; // left and right, ahead and behind, up; down last
export function Street({ fine }) {
  const s = useMemo(() => { const rt = new THREE.WebGLCubeRenderTarget(fine ? 128 : 64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); return { rt, cam: new THREE.CubeCamera(0.5, 400, rt), n: 0 }; }, [fine]);
  useEffect(() => () => { s.rt.dispose(); U.uStreet.value = null; U.uStreetOn.value = 0; }, [s]);
  useFrame(({ gl, scene }) => {
    const { cam, rt } = s, c = rig.car, i = ORDER[s.n++ % 6], sky = scene.getObjectByName('sky'), was = gl.getRenderTarget(), fresh = gl.shadowMap.autoUpdate;
    if (cam.coordinateSystem !== gl.coordinateSystem) { cam.coordinateSystem = gl.coordinateSystem; cam.updateCoordinateSystem(); }
    cam.position.set(c.x, c.y + 0.9, c.z); cam.updateMatrixWorld(); U.uFrom.value[i].copy(cam.position);
    const whole = brief(150, 30), small = scene.children.filter((o) => o.visible && (o === sky || o === rig.body || ((o.isBatchedMesh || o.isInstancedMesh || o.isPoints || o.isLine) && !o.userData.traffic))); // people, bins, signs and leaves are too small to make out in it
    for (const o of small) o.visible = false; scene.matrixWorldAutoUpdate = false;
    gl.shadowMap.autoUpdate = false; gl.setRenderTarget(rt, i); gl.clear(); gl.render(scene, cam.children[i]); gl.setRenderTarget(was); gl.shadowMap.autoUpdate = fresh;
    for (const o of small) o.visible = true; scene.matrixWorldAutoUpdate = true; whole();
    U.uStreet.value = rt.texture; U.uStreetOn.value = +(s.n >= 6);
  });
  return null;
}

// ---------- grade ----------
// The look of the whole game, in one place: muted colour, blue-grey shadows, warm highlights, blacks that never quite close.
// Runs after tone mapping.
const GRADE = `
  vec3 rockport(vec3 c){
    c = sqrt(clamp(c, 0., 1.)); float l = dot(c, vec3(.3, .59, .11));
    float strong = smoothstep(.16, .5, max(c.r - max(c.g, c.b), c.b - max(c.r, c.g))); // signals, tail lights and the car keep their colour
    c = mix(vec3(l), c, mix(.7, .95, strong));
    c = mix(c, c * c * (3. - 2. * c), .34);
    c *= mix(vec3(.87, .98, 1.11), vec3(1.045, 1., .925), smoothstep(.1, .7, l));
    c = c * .965 + vec3(.012, .016, .022);
    return c * c;
  }`;
class GradeEffect extends Effect { constructor() { super('GradeEffect', `${GRADE}\nvoid mainImage(const in vec4 i, const in vec2 uv, out vec4 o){ o = vec4(rockport(i.rgb), i.a); }`); } }
export const Grade = forwardRef(function Grade(_, ref) { const e = useMemo(() => new GradeEffect(), []); return <primitive ref={ref} object={e} dispose={null} />; });

// ---------- motion blur ----------
// One pass, two parts added together, as in the 2005 game:
//  - what really moved: each pixel's path since the last frame, from its depth and the two camera positions. This is the sideways smear in a slide.
//  - streaks: everything, near or far, drawn out from the point the car is heading for, more the further from it. The middle of the road stays clear.
// The player's car is left sharp, and the nearest vehicles carry their own speed so they stay clear enough to dodge. Nitrous also drags the tail lights towards the camera.
const BLUR = `
  uniform mat4 uInv, uPrev, uCar, uNear[NEAR]; uniform vec3 uSize[NEAR], uMoved[NEAR]; uniform vec4 uBox, uLamps; uniform float uLampW; uniform vec2 uFocus; uniform float uShutter, uStreak, uBoost, uMost; uniform int uTaps;
  bool inBox(vec2 p){ return p.x > uBox.x && p.y > uBox.y && p.x < uBox.z && p.y < uBox.w; }
  bool own(vec2 p){ // the player's car. The box it fills on screen is known, so only pixels in there read the depth
    if (!inBox(p)) return false;
    vec4 w = uInv * vec4(vec3(p, readDepth(p)) * 2. - 1., 1.); vec3 q = (uCar * vec4(w.xyz / w.w, 1.)).xyz;
    return abs(q.x) < (q.y > .9 ? 1.32 : 1.06) && q.y > .13 && q.y < 1.6 && abs(q.z) < 2.42;
  }
  float beam(vec2 uv, vec2 lamp){ // from a tail lamp down over the bumper and along the road, away from a point above the horizon
    vec2 k = vec2(aspect, 1.), d = normalize((lamp - uFocus - vec2(0., .13)) * k), p = (uv - lamp) * k; float s = dot(p, d), e = abs(dot(p, vec2(-d.y, d.x))) / (uLampW * (1. + s * 3.));
    return s < 0. ? 0. : exp(-e * e * 1.6) * exp(-s * 5.5) * smoothstep(0., .02, s) * (.8 + .2 * cos(e * 9.));
  }
  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
    outputColor = inputColor;
    if (uShutter + uStreak < .002) return;
    vec2 c = uv - uFocus; float r = length(c * vec2(1., .85)), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    if (uBoost * uLampW > 0. && c.y < .1) outputColor.rgb += (beam(uv, uLamps.xy) + beam(uv, uLamps.zw)) * uBoost * vec3(2.1, .13, .08);
    if (own(uv)) return;
    vec4 w = uInv * vec4(vec3(uv, depth) * 2. - 1., 1.); w /= w.w; vec3 back = vec3(0.); float soft = 1.;
    for (int i = 0; i < NEAR; i++) { vec3 q = (uNear[i] * w).xyz; if (abs(q.x) < uSize[i].x && q.y > .1 && q.y < uSize[i].y && abs(q.z) < uSize[i].z) { back = uMoved[i]; soft = .45; } }
    vec4 p = uPrev * vec4(w.xyz - back, 1.);
    vec2 v = p.w > .05 ? (uv - (p.xy / p.w * .5 + .5)) * uShutter : vec2(0.);
    v *= min(1., .07 / max(length(v), 1e-4)); v += c * uStreak * smoothstep(.06, .5, r) * soft;
    float l = length(v);
    if (l > .0015) {
      v *= min(1., uMost / l); int taps = min(uTaps, 4 + int(l * 160.)); float n = 1.; vec3 sum = inputColor.rgb;
      for (int i = 0; i < 16; i++) {
        if (i >= taps) break;
        vec2 at = uv + v * ((float(i) + j) / float(taps) - .5); if (own(at)) continue;
        vec3 t = min(texture2D(inputBuffer, at).rgb, vec3(14.)); float k = 1. + min(dot(t, vec3(.33)), 3.) * .35; sum += t * k; n += k; // bright things draw the longer streak
      }
      outputColor.rgb += sum / n - inputColor.rgb;
    }
  }`;
const NEAR = 5; // vehicles that get their own speed
const now = new THREE.Matrix4(), carAt = new THREE.Matrix4(), turn = new THREE.Euler(), at = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), spin = new THREE.Quaternion();
class MotionBlurEffect extends Effect {
  constructor(camera) {
    const u = (v) => new THREE.Uniform(v), five = (K) => u(Array.from({ length: NEAR }, () => new K()));
    super('MotionBlurEffect', BLUR, {
      attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION, defines: new Map([['NEAR', `${NEAR}`]]),
      uniforms: new Map([['uNear', five(THREE.Matrix4)], ['uSize', five(THREE.Vector3)], ['uMoved', five(THREE.Vector3)], ['uInv', u(new THREE.Matrix4())], ['uPrev', u(new THREE.Matrix4())], ['uCar', u(new THREE.Matrix4())], ['uBox', u(new THREE.Vector4(0, 0, 1, 1))], ['uLamps', u(new THREE.Vector4())], ['uLampW', u(0)], ['uFocus', u(new THREE.Vector2(0.5, 0.5))], ['uShutter', u(0)], ['uStreak', u(0)], ['uBoost', u(0)], ['uMost', u(0.1)], ['uTaps', u(TAPS.full)]]),
    });
    this.view = camera; this.eye = new THREE.Vector3(1e6, 0, 0);
  }
  update(_, __, dt) {
    const u = (k) => this.uniforms.get(k), c = rig.car, v = this.view, s = rig.speed, speed = Math.hypot(c.vx, c.vz), part = get().settings.blur === 'light' ? 0.55 : 1;
    const jump = at.setFromMatrixPosition(v.matrixWorld).distanceTo(this.eye) > 14; this.eye.copy(at);
    u('uPrev').value.copy(now); now.multiplyMatrices(v.projectionMatrix, v.matrixWorldInverse);
    u('uInv').value.copy(v.matrixWorld).multiply(v.projectionMatrixInverse);
    carAt.compose(at.set(c.x, c.y, c.z), spin.setFromEuler(turn.set(c.pitch, c.yaw, c.roll, 'YXZ')), ONE); u('uCar').value.copy(carAt).invert();
    const box = u('uBox').value.set(1, 1, 0, 0);
    for (let i = 0; i < 8 && !rig.front; i++) { // in the menus it is the camera that moves, so the car smears with the rest
      at.set(i & 1 ? 1.35 : -1.35, i & 2 ? 1.65 : 0, i & 4 ? 2.5 : -2.5).applyMatrix4(carAt); const ahead = -at.clone().applyMatrix4(v.matrixWorldInverse).z; at.applyMatrix4(now);
      if (ahead < 0.2) { box.set(0, 0, 1, 1); break; } // the camera is on the car
      box.set(Math.min(box.x, at.x / 2 + 0.5), Math.min(box.y, at.y / 2 + 0.5), Math.max(box.z, at.x / 2 + 0.5), Math.max(box.w, at.y / 2 + 0.5));
    }
    const lamps = u('uLamps').value, [tx, ty, tz] = rig.tail ?? [0.52, 0.8, -2.25], [l, r] = [-tx, tx].map((side) => at.set(side, ty, tz).applyMatrix4(carAt).clone()), off = l.distanceTo(this.eye), behind = (this.eye.x - c.x) * Math.sin(c.yaw) + (this.eye.z - c.z) * Math.cos(c.yaw) < -2.5;
    u('uLampW').value = behind ? 0.085 / off : 0; if (behind) { l.applyMatrix4(now); r.applyMatrix4(now); lamps.set(l.x / 2 + 0.5, l.y / 2 + 0.5, r.x / 2 + 0.5, r.y / 2 + 0.5); } // seen from behind only
    const close = (rig.traffic ?? []).map((o) => [o, (o.x - c.x) ** 2 + (o.z - c.z) ** 2]).sort((p, q) => p[1] - q[1]);
    for (let i = 0; i < NEAR; i++) {
      const o = close[i]?.[0], size = u('uSize').value[i]; if (!o) { size.set(0, 0, 0); continue; }
      size.set(o.W / 2 + 0.15, 4, o.L / 2 + 0.15); u('uNear').value[i].copy(carAt.compose(at.set(o.x, o.y, o.z), spin.setFromEuler(turn.set(0, o.yaw, 0, 'YXZ')), ONE)).invert();
      const hit = o.knock > 0; u('uMoved').value[i].set(hit ? o.vx : Math.sin(o.yaw) * o.v, 0, hit ? o.vz : Math.cos(o.yaw) * o.v).multiplyScalar(dt);
    }
    // where the car is heading, on screen; looking back, where it has come from
    const f = u('uFocus').value; let x = 0.5, y = 0.52;
    if (speed > 6) { const side = Math.sign(at.set(c.vx, 0, c.vz).transformDirection(v.matrixWorldInverse).z) * -300 / speed; at.set(c.x + c.vx * side, c.y + 1, c.z + c.vz * side).applyMatrix4(now); x = THREE.MathUtils.clamp(at.x / 2 + 0.5, 0.25, 0.75); y = THREE.MathUtils.clamp(at.y / 2 + 0.5, 0.4, 0.62); }
    f.set(THREE.MathUtils.damp(f.x, x, 7, dt), THREE.MathUtils.damp(f.y, y, 7, dt));
    u('uShutter').value = jump || dt <= 0 ? 0 : (s.shutter * part) / Math.max(dt, 0.006);
    u('uStreak').value = streak(s) * part; u('uBoost').value = s.boost; u('uMost').value = (0.1 + 0.05 * s.boost) * part; u('uTaps').value = get().settings.quality === 'low' ? TAPS.light : TAPS[get().settings.blur] ?? TAPS.full;
  }
}
export const MotionBlur = forwardRef(function MotionBlur(_, ref) {
  const camera = useThree((s) => s.camera), effect = useMemo(() => new MotionBlurEffect(camera), [camera]);
  return <primitive ref={ref} object={effect} dispose={null} />;
});

// ---------- volumetric fog ----------
// Marches each pixel's view ray through low-lying haze and asks the sun's shadow map what is lit.
const FOG = `
  uniform highp sampler2D uShadow; uniform mat4 uShadowMat, uInv; uniform vec3 uEye, uSunDir, uAir; uniform float uT, uFloor, uHas, uMist, uShaft;
  float h21(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  float lit(vec3 p){
    vec4 s = uShadowMat * vec4(p, 1.); s.xyz /= s.w;
    if (uHas < .5 || s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1. || s.z > 1.) return 1.;
    return step(s.z - .0015, dot(texture2D(uShadow, s.xy), vec4(255./256., 255./65536., 255./16777216., 1./16777216.)) );
  }
  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
    vec4 w = uInv * vec4(uv * 2. - 1., depth * 2. - 1., 1.);
    vec3 ray = w.xyz / w.w - uEye; float far = length(ray); ray /= far; far = min(far, 130.);
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    float g = .68, c = dot(ray, uSunDir), phase = (1. - g*g) / pow(1. + g*g - 2.*g*c, 1.5) * .22 + .1;
    float T = 1., stepLen = far / float(STEPS); vec3 sum = vec3(0.);
    for (int i = 0; i < STEPS; i++) {
      vec3 p = uEye + ray * stepLen * (float(i) + jitter);
      float d = .0032 * uMist * exp(-max(p.y - uFloor, 0.) * .085) * (.35 + 1.3 * vn(p.xz * .045 + vec2(uT * .12, p.y * .06)));
      float a = 1. - exp(-d * stepLen);
      sum += T * a * (vec3(1.45, 1.05, .64) * phase * 2.7 * uShaft * lit(p) + uAir);
      T *= 1. - a;
    }
    outputColor = vec4(inputColor.rgb * T + sum, inputColor.a);
  }`;
class VolumetricEffect extends Effect {
  constructor(camera) {
    const u = (v) => new THREE.Uniform(v);
    super('VolumetricEffect', FOG, {
      attributes: EffectAttribute.DEPTH, defines: new Map([['STEPS', '18']]),
      uniforms: new Map([['uShadow', u(null)], ['uShadowMat', u(new THREE.Matrix4())], ['uInv', u(new THREE.Matrix4())], ['uEye', u(new THREE.Vector3())], ['uSunDir', u(SUN)], ['uT', u(0)], ['uFloor', u(0)], ['uHas', u(0)], ['uAir', u(new THREE.Color())], ['uMist', u(1)], ['uShaft', u(1)]]),
    });
    this.view = camera;
  }
  update() {
    const g = this.uniforms, l = sunRef.light, map = (l?.castShadow && l.shadow.map?.texture) || null;
    g.get('uShadow').value = map; g.get('uHas').value = map ? 1 : 0;
    if (map) g.get('uShadowMat').value.copy(l.shadow.matrix);
    g.get('uInv').value.copy(this.view.matrixWorld).multiply(this.view.projectionMatrixInverse);
    g.get('uEye').value.setFromMatrixPosition(this.view.matrixWorld);
    g.get('uMist').value = U.uMist.value; g.get('uShaft').value = U.uShaft.value; g.get('uAir').value.copy(U.uHazeCool.value).multiplyScalar(rig.tunnel ? 0.12 : 0.55);
    g.get('uT').value = U.uTime.value; g.get('uFloor').value = rig.car.y;
  }
}
export const VolumetricFog = forwardRef(function VolumetricFog(_, ref) {
  const camera = useThree((s) => s.camera), effect = useMemo(() => new VolumetricEffect(camera), [camera]);
  return <primitive ref={ref} object={effect} dispose={null} />;
});
