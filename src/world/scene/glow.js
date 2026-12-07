import * as THREE from 'three';

// Soft round glow for additive sprites and points.
export function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const h = c.getContext('2d');
  const grad = h.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.28)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  h.fillStyle = grad;
  h.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
