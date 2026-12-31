// Whole-frame effects: planar mirrors rendered before the frame, volumetric light added after it.
import { forwardRef, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Effect, EffectAttribute } from 'postprocessing';
import { WATER_Y } from '../city';
import { rig } from '../store';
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
    rig.lite?.(true);
    if (road) mirror(gl, scene, camera, m.cam, m.road, y, U.uReflMat.value, true);
    if (coast) mirror(gl, scene, camera, m.cam, m.sea, WATER_Y, U.uSeaMat.value, !road);
    rig.lite?.(false);
    gl.shadowMap.autoUpdate = !road && !coast;
    if (sea) sea.visible = true;
    if (road) { U.uRefl.value = m.road.texture; U.uReflY.value = y; U.uReflOn.value = 1; }
    if (coast) { U.uSea.value = m.sea.texture; U.uSeaOn.value = 1; }
  });
  return null;
}

// ---------- volumetric fog ----------
// Marches each pixel's view ray through low-lying haze and asks the sun's shadow map what is lit.
const FOG = `
  uniform highp sampler2D uShadow; uniform mat4 uShadowMat, uInv; uniform vec3 uEye, uSunDir; uniform float uT, uFloor, uHas;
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
      float d = .0036 * exp(-max(p.y - uFloor, 0.) * .085) * (.35 + 1.3 * vn(p.xz * .045 + vec2(uT * .12, p.y * .06)));
      float a = 1. - exp(-d * stepLen);
      sum += T * a * (vec3(1.5, 1.02, .55) * phase * 3.4 * lit(p) + vec3(.16, .15, .13));
      T *= 1. - a;
    }
    outputColor = vec4(inputColor.rgb * T + sum, inputColor.a);
  }`;
class VolumetricEffect extends Effect {
  constructor(camera) {
    const u = (v) => new THREE.Uniform(v);
    super('VolumetricEffect', FOG, {
      attributes: EffectAttribute.DEPTH, defines: new Map([['STEPS', '18']]),
      uniforms: new Map([['uShadow', u(null)], ['uShadowMat', u(new THREE.Matrix4())], ['uInv', u(new THREE.Matrix4())], ['uEye', u(new THREE.Vector3())], ['uSunDir', u(SUN)], ['uT', u(0)], ['uFloor', u(0)], ['uHas', u(0)]]),
    });
    this.view = camera;
  }
  update() {
    const g = this.uniforms, l = sunRef.light, map = l?.shadow?.map?.texture ?? null;
    g.get('uShadow').value = map; g.get('uHas').value = map ? 1 : 0;
    if (map) g.get('uShadowMat').value.copy(l.shadow.matrix);
    g.get('uInv').value.copy(this.view.matrixWorld).multiply(this.view.projectionMatrixInverse);
    g.get('uEye').value.setFromMatrixPosition(this.view.matrixWorld);
    g.get('uT').value = U.uTime.value; g.get('uFloor').value = rig.car.y;
  }
}
export const VolumetricFog = forwardRef(function VolumetricFog(_, ref) {
  const camera = useThree((s) => s.camera), effect = useMemo(() => new VolumetricEffect(camera), [camera]);
  return <primitive ref={ref} object={effect} dispose={null} />;
});
