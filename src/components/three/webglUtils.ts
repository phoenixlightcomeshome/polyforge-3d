import * as THREE from 'three';

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createCastMetalBumpTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    // Deterministic pseudo-random cast grain
    let seed = 1337;
    for (let i = 0; i < data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = 110 + ((seed >>> 24) % 45);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createCadFloorGridTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c121a';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.10)';
    ctx.lineWidth = 1;
    const minor = size / 8;
    for (let i = 0; i <= 8; i++) {
      const p = i * minor;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

/**
 * Applies blue-to-red FEA stress vertex colors to a geometry based on distance from high-load zones
 * (crank centerline, deck plane, and exhaust header flanges) + base part stress factor.
 */
export function applyFeaStressColors(
  geometry: THREE.BufferGeometry,
  baseStress: number,
  worldOffset: THREE.Vector3,
): void {
  const pos = geometry.attributes.position;
  if (!pos) return;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const wx = pos.getX(i) + worldOffset.x;
    const wy = pos.getY(i) + worldOffset.y;
    const wz = pos.getZ(i) + worldOffset.z;

    // Stress concentrates near crank axis (y ~ 0.85), deck planes, and exhaust header runners
    const crankProx = Math.exp(-Math.pow((wy - 0.85) / 0.75, 2)) * 0.28;
    const flangeProx = Math.exp(-Math.pow((Math.abs(wx) - 1.1) / 0.45, 2)) * 0.22;
    const axialWave = 0.07 * Math.sin(wz * 2.4) + 0.05 * Math.cos(wx * 3.1);
    const t = THREE.MathUtils.clamp(baseStress * 0.88 - 0.1 + crankProx + flangeProx + axialWave, 0.02, 0.99);

    // Classic FEA rainbow ramp: 0.0 (deep blue 0.66) -> cyan -> green -> yellow -> 1.0 (red 0.0)
    const hue = (1 - t) * 0.66;
    c.setHSL(hue, 0.96, 0.50);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
