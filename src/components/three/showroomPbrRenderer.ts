import * as THREE from 'three';
import { createCastMetalBumpTexture } from './webglUtils';

export type QualityTier = 'high' | 'balanced';

export type SurfaceGrainKind =
  | 'none'
  | 'brushed'
  | 'machined-swirl'
  | 'cast-sand'
  | 'knurled'
  | 'carbon-weave'
  | 'ceramic-satin';

export interface ShowroomTextureBundle {
  castBump: THREE.CanvasTexture;
  brushedMetal: THREE.CanvasTexture;
  machinedMetal: THREE.CanvasTexture;
  anisotropicSwirl: THREE.CanvasTexture;
  knurledMetal: THREE.CanvasTexture;
  carbonWeaveAlbedo: THREE.CanvasTexture;
  carbonWeaveBump: THREE.CanvasTexture;
  ceramicSatin: THREE.CanvasTexture;
  radiatorFins: THREE.CanvasTexture;
  copperWinding: THREE.CanvasTexture;
  blowerRibs: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  darkBench: THREE.CanvasTexture;
  whiteStudio: THREE.CanvasTexture;
  envTex: THREE.Texture;
  dispose: () => void;
}

export function createBrushedMetalTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#c8d0da';
    ctx.fillRect(0, 0, size, size);
    let seed = 4242;
    for (let y = 0; y < size; y++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const shade = 186 + ((seed >>> 24) % 44);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1);
    }
    // Fine micro-streaks for brushed grain
    for (let i = 0; i < 600; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = seed % size;
      const y = (seed >>> 10) % size;
      const w = 40 + ((seed >>> 18) % 140);
      const alpha = ((seed >>> 26) % 25) / 255;
      ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      ctx.fillRect(x, y, w, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createMachinedSteelTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#adb6c2';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const shade = y % 4 === 0 ? 194 : 158;
      ctx.fillStyle = `rgb(${shade},${shade},${shade + 4})`;
      ctx.fillRect(0, y, size, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createRadiatorFinsTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#181d24';
    ctx.fillRect(0, 0, size, size);
    for (let y = 4; y < size; y += 16) {
      // Aluminum coolant tube
      ctx.fillStyle = '#d8e0ea';
      ctx.fillRect(0, y, size, 5);
      ctx.fillStyle = '#9aa5b4';
      ctx.fillRect(0, y + 4, size, 1);
      // Accordion louvered cooling fins
      for (let x = 0; x < size; x += 6) {
        ctx.fillStyle = '#a4b0bf';
        ctx.fillRect(x, y + 5, 2, 11);
        ctx.fillStyle = '#333b47';
        ctx.fillRect(x + 2, y + 6, 2, 9);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createCopperWindingTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#4f1e09';
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 7) {
      ctx.fillStyle = '#c85e24';
      ctx.fillRect(x, 0, 5, size);
      ctx.fillStyle = '#f2a266';
      ctx.fillRect(x + 1, 0, 2, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createRibbedBlowerTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#8b939e';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 22) {
      ctx.fillStyle = '#f2f5f9';
      ctx.fillRect(0, y, size, 9);
      ctx.fillStyle = '#333a44';
      ctx.fillRect(0, y + 9, size, 3);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createAnisotropicSwirlTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#9aa2ac';
    ctx.fillRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;
    for (let r = 8; r < size * 0.72; r += 3) {
      const shade = r % 6 === 0 ? 196 : 132;
      ctx.strokeStyle = `rgba(${shade},${shade},${shade},0.42)`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createKnurledMetalTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#70757d';
    ctx.fillRect(0, 0, size, size);
    const step = 16;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        ctx.fillStyle = '#d4dae2';
        ctx.beginPath();
        ctx.moveTo(x + step / 2, y + 1);
        ctx.lineTo(x + step - 1, y + step / 2);
        ctx.lineTo(x + step / 2, y + step - 1);
        ctx.lineTo(x + 1, y + step / 2);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createCarbonWeaveTextures(maxAnisotropy = 8): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const actx = albedoCanvas.getContext('2d');
  const bctx = bumpCanvas.getContext('2d');
  const cell = 16;
  if (actx && bctx) {
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        const ix = Math.floor(x / cell);
        const iy = Math.floor(y / cell);
        const warp = (ix + iy) % 4 < 2;
        actx.fillStyle = warp ? '#232830' : '#14171d';
        actx.fillRect(x, y, cell, cell);
        actx.fillStyle = warp ? '#343b46' : '#1d222b';
        actx.fillRect(x + 2, y + 2, cell - 4, cell - 4);

        bctx.fillStyle = warp ? '#cfcfcf' : '#7a7a7a';
        bctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
      }
    }
  }
  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(6, 6);
  albedo.anisotropy = Math.min(8, maxAnisotropy);

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(6, 6);
  bump.anisotropy = Math.min(8, maxAnisotropy);
  return { albedo, bump };
}

export function createCeramicSatinTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#9e9e9e';
    ctx.fillRect(0, 0, size, size);
    let seed = 8821;
    for (let i = 0; i < 4200; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = seed % size;
      const y = (seed >>> 8) % size;
      const v = 128 + ((seed >>> 22) % 64);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createSoftContactShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.05,
      size / 2,
      size / 2,
      size * 0.5,
    );
    g.addColorStop(0.0, 'rgba(0, 0, 0, 0.78)');
    g.addColorStop(0.38, 'rgba(0, 0, 0, 0.48)');
    g.addColorStop(0.68, 'rgba(0, 0, 0, 0.16)');
    g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWorkshopBenchTexture(
  variant: 'dark' | 'white',
  maxAnisotropy = 8,
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      size * 0.04,
      size * 0.5,
      size * 0.5,
      size * 0.55,
    );
    if (variant === 'dark') {
      grad.addColorStop(0, '#1e2632');
      grad.addColorStop(0.55, '#121821');
      grad.addColorStop(1, '#090d12');
    } else {
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.6, '#f2f5f8');
      grad.addColorStop(1, '#dfe6ee');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Very subtle photographic studio floor calibration hairlines
    ctx.strokeStyle =
      variant === 'dark' ? 'rgba(148, 163, 184, 0.055)' : 'rgba(15, 23, 42, 0.045)';
    ctx.lineWidth = 1;
    const step = size / 16;
    for (let i = 0; i <= 16; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

/**
 * Generates a realistic photographic studio HDRI softbox environment map via PMREM.
 * Curved overhead softbox, side fill softboxes, and crisp specular rim strips produce
 * authentic automotive reflections on polished aluminum, chrome springs, and painted enamel.
 */
function buildStudioHdriEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x11161f);

  const domeGeo = new THREE.SphereGeometry(28, 24, 16);
  const domeMat = new THREE.MeshBasicMaterial({ color: 0x161c26, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const studioFloorGeo = new THREE.PlaneGeometry(40, 40);
  const studioFloorMat = new THREE.MeshBasicMaterial({ color: 0x1b212b });
  const studioFloor = new THREE.Mesh(studioFloorGeo, studioFloorMat);
  studioFloor.rotation.x = -Math.PI / 2;
  studioFloor.position.y = -4;
  envScene.add(studioFloor);

  const panelGeos: THREE.BufferGeometry[] = [domeGeo, studioFloorGeo];
  const panelMats: THREE.Material[] = [domeMat, studioFloorMat];

  function addSoftbox(
    w: number,
    h: number,
    colorHex: number,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 1, 0],
  ) {
    const geo = new THREE.PlaneGeometry(w, h);
    const c = new THREE.Color(colorHex).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.lookAt(...lookAt);
    envScene.add(mesh);
    panelGeos.push(geo);
    panelMats.push(mat);
  }

  // Main overhead warm studio softbox diffuser
  addSoftbox(14, 10, 0xfff8ef, 4.0, [0, 10.5, 1.5]);
  // Strong front-right key strip
  addSoftbox(7, 8, 0xffffff, 4.6, [8.5, 5.0, 7.5]);
  // Cool side fill softbox
  addSoftbox(10, 7, 0xd8ebff, 2.8, [-9.5, 4.2, 4.0]);
  // Crisp rear rim light strip for metal edge separation
  addSoftbox(12, 3.2, 0xe8f3ff, 4.8, [-2.0, 5.8, -9.5]);
  // Subtle low-angle chrome bounce card + front horizon fill for polished aluminum & blower flanks
  addSoftbox(12, 3.5, 0xe2e9f2, 2.2, [5.5, 1.4, 8.5]);
  addSoftbox(12, 3.5, 0xdbe5f2, 2.0, [-7.5, 1.6, 5.0]);
  addSoftbox(14, 3.0, 0xdce6f2, 1.8, [0, 1.8, 10.0]);

  const envRT = pmrem.fromScene(envScene, 0.035);
  panelGeos.forEach((g) => g.dispose());
  panelMats.forEach((m) => m.dispose());
  pmrem.dispose();
  return envRT.texture;
}

export function initShowroomBundle(renderer: THREE.WebGLRenderer): ShowroomTextureBundle {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const envTex = buildStudioHdriEnvironment(renderer);

  const castBump = createCastMetalBumpTexture(maxAniso);
  const brushedMetal = createBrushedMetalTexture(maxAniso);
  const machinedMetal = createMachinedSteelTexture(maxAniso);
  const anisotropicSwirl = createAnisotropicSwirlTexture(maxAniso);
  const knurledMetal = createKnurledMetalTexture(maxAniso);
  const carbon = createCarbonWeaveTextures(maxAniso);
  const ceramicSatin = createCeramicSatinTexture(maxAniso);
  const radiatorFins = createRadiatorFinsTexture(maxAniso);
  const copperWinding = createCopperWindingTexture(maxAniso);
  const blowerRibs = createRibbedBlowerTexture(maxAniso);
  const contactShadow = createSoftContactShadowTexture();
  const darkBench = createWorkshopBenchTexture('dark', maxAniso);
  const whiteStudio = createWorkshopBenchTexture('white', maxAniso);

  return {
    castBump,
    brushedMetal,
    machinedMetal,
    anisotropicSwirl,
    knurledMetal,
    carbonWeaveAlbedo: carbon.albedo,
    carbonWeaveBump: carbon.bump,
    ceramicSatin,
    radiatorFins,
    copperWinding,
    blowerRibs,
    contactShadow,
    darkBench,
    whiteStudio,
    envTex,
    dispose: () => {
      castBump.dispose();
      brushedMetal.dispose();
      machinedMetal.dispose();
      anisotropicSwirl.dispose();
      knurledMetal.dispose();
      carbon.albedo.dispose();
      carbon.bump.dispose();
      ceramicSatin.dispose();
      radiatorFins.dispose();
      copperWinding.dispose();
      blowerRibs.dispose();
      contactShadow.dispose();
      darkBench.dispose();
      whiteStudio.dispose();
      envTex.dispose();
    },
  };
}

export function applySurfaceGrainToMaterial(
  mat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial,
  bundle: ShowroomTextureBundle,
  grain: SurfaceGrainKind,
): void {
  if (grain !== 'carbon-weave' && mat.map === bundle.carbonWeaveAlbedo) {
    mat.map = null;
  }
  if (grain === 'none') {
    mat.bumpMap = null;
    mat.bumpScale = 0;
    mat.roughnessMap = null;
    return;
  }
  if (grain === 'brushed') {
    mat.bumpMap = bundle.brushedMetal;
    mat.bumpScale = 0.006;
    mat.roughnessMap = bundle.brushedMetal;
    return;
  }
  if (grain === 'machined-swirl') {
    mat.bumpMap = bundle.anisotropicSwirl;
    mat.bumpScale = 0.008;
    mat.roughnessMap = bundle.anisotropicSwirl;
    return;
  }
  if (grain === 'cast-sand') {
    mat.bumpMap = bundle.castBump;
    mat.bumpScale = 0.015;
    mat.roughnessMap = null;
    return;
  }
  if (grain === 'knurled') {
    mat.bumpMap = bundle.knurledMetal;
    mat.bumpScale = 0.018;
    mat.roughnessMap = bundle.knurledMetal;
    return;
  }
  if (grain === 'carbon-weave') {
    mat.map = bundle.carbonWeaveAlbedo;
    mat.bumpMap = bundle.carbonWeaveBump;
    mat.bumpScale = 0.012;
    mat.roughnessMap = bundle.carbonWeaveBump;
    return;
  }
  if (grain === 'ceramic-satin') {
    mat.bumpMap = bundle.ceramicSatin;
    mat.bumpScale = 0.007;
    mat.roughnessMap = bundle.ceramicSatin;
  }
}

export function configureShowroomLighting(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
): void {
  const hemi = new THREE.HemisphereLight(0xeef5ff, 0x1a2029, 0.65);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff6ea, 2.15);
  keyLight.position.set(4.8, 7.4, 4.8);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.left = -4.2;
    keyLight.shadow.camera.right = 4.2;
    keyLight.shadow.camera.top = 4.2;
    keyLight.shadow.camera.bottom = -4.2;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.018;
    keyLight.shadow.radius = 2.5;
  }
  scene.add(keyLight);

  // Diffused cool fill from left
  const fillLight = new THREE.DirectionalLight(0xcce2ff, 0.85);
  fillLight.position.set(-5.2, 3.8, 3.6);
  scene.add(fillLight);

  // Photographic studio rim/hair light behind engine
  const rimLight = new THREE.DirectionalLight(0xe2f0ff, 1.35);
  rimLight.position.set(-2.5, 4.6, -5.6);
  scene.add(rimLight);
}

export type PbrMaterialKind =
  | 'chevyOrangeBlock'
  | 'castIron'
  | 'brushedAluminum'
  | 'polishedAluminum'
  | 'polishedBlower'
  | 'stainlessHeader'
  | 'machinedSteel'
  | 'rubberMatte'
  | 'warmBrass'
  | 'copperWinding'
  | 'radiatorCore'
  | 'blackAnodized'
  | 'blueAnodizedCap'
  | 'redAnodized'
  | 'bronzeBearing'
  | 'chromeSpring'
  | 'ceramicSparkPlug'
  | 'cutawayShell';

export function createPbrMaterial(
  kind: PbrMaterialKind,
  bundle: ShowroomTextureBundle,
): THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial {
  switch (kind) {
    case 'chevyOrangeBlock':
      return new THREE.MeshPhysicalMaterial({
        color: 0xe34a10,
        roughness: 0.24,
        metalness: 0.10,
        clearcoat: 0.88,
        clearcoatRoughness: 0.12,
        bumpMap: bundle.castBump,
        bumpScale: 0.0085,
        envMapIntensity: 1.1,
      });
    case 'castIron':
      return new THREE.MeshStandardMaterial({
        color: 0x343a42,
        roughness: 0.86,
        metalness: 0.42,
        bumpMap: bundle.castBump,
        bumpScale: 0.016,
        envMapIntensity: 0.75,
      });
    case 'brushedAluminum':
      return new THREE.MeshPhysicalMaterial({
        color: 0xcfd7e0,
        roughness: 0.26,
        metalness: 0.94,
        anisotropy: 0.82,
        anisotropyRotation: 0.0,
        clearcoat: 0.16,
        clearcoatRoughness: 0.22,
        roughnessMap: bundle.brushedMetal,
        bumpMap: bundle.brushedMetal,
        bumpScale: 0.0045,
        envMapIntensity: 1.25,
      });
    case 'polishedAluminum':
      return new THREE.MeshPhysicalMaterial({
        color: 0xf4f8fc,
        roughness: 0.13,
        metalness: 0.86,
        clearcoat: 0.85,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.55,
      });
    case 'polishedBlower':
      return new THREE.MeshPhysicalMaterial({
        color: 0xf0f5fa,
        roughness: 0.16,
        metalness: 0.84,
        clearcoat: 0.78,
        clearcoatRoughness: 0.08,
        bumpMap: bundle.blowerRibs,
        bumpScale: 0.018,
        envMapIntensity: 1.5,
      });
    case 'stainlessHeader':
      return new THREE.MeshPhysicalMaterial({
        color: 0xe6dac7,
        roughness: 0.15,
        metalness: 0.88,
        anisotropy: 0.45,
        clearcoat: 0.48,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.45,
      });
    case 'machinedSteel':
      return new THREE.MeshPhysicalMaterial({
        color: 0xb5bfca,
        roughness: 0.24,
        metalness: 0.88,
        anisotropy: 0.55,
        bumpMap: bundle.machinedMetal,
        bumpScale: 0.0055,
        roughnessMap: bundle.machinedMetal,
        envMapIntensity: 1.32,
      });
    case 'rubberMatte':
      return new THREE.MeshStandardMaterial({
        color: 0x181c22,
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.3,
      });
    case 'warmBrass':
      return new THREE.MeshPhysicalMaterial({
        color: 0xe3ad45,
        roughness: 0.22,
        metalness: 0.86,
        clearcoat: 0.24,
        envMapIntensity: 1.25,
      });
    case 'bronzeBearing':
      return new THREE.MeshPhysicalMaterial({
        color: 0xd49250,
        roughness: 0.2,
        metalness: 0.86,
        clearcoat: 0.28,
        envMapIntensity: 1.3,
      });
    case 'copperWinding':
      return new THREE.MeshStandardMaterial({
        color: 0xe8762e,
        emissive: 0x431407,
        emissiveIntensity: 0.22,
        map: bundle.copperWinding,
        bumpMap: bundle.copperWinding,
        bumpScale: 0.018,
        roughness: 0.26,
        metalness: 0.78,
        envMapIntensity: 1.35,
      });
    case 'radiatorCore':
      return new THREE.MeshStandardMaterial({
        color: 0xdde5ee,
        map: bundle.radiatorFins,
        bumpMap: bundle.radiatorFins,
        bumpScale: 0.024,
        roughness: 0.26,
        metalness: 0.88,
        envMapIntensity: 1.15,
      });
    case 'blackAnodized':
      return new THREE.MeshPhysicalMaterial({
        color: 0x161b22,
        roughness: 0.28,
        metalness: 0.82,
        clearcoat: 0.34,
        clearcoatRoughness: 0.18,
        envMapIntensity: 1.05,
      });
    case 'blueAnodizedCap':
      return new THREE.MeshPhysicalMaterial({
        color: 0x1868db,
        roughness: 0.18,
        metalness: 0.90,
        clearcoat: 0.62,
        clearcoatRoughness: 0.10,
        envMapIntensity: 1.3,
      });
    case 'redAnodized':
      return new THREE.MeshPhysicalMaterial({
        color: 0xdc2626,
        roughness: 0.19,
        metalness: 0.9,
        clearcoat: 0.62,
        clearcoatRoughness: 0.1,
        envMapIntensity: 1.3,
      });
    case 'chromeSpring':
      return new THREE.MeshPhysicalMaterial({
        color: 0xeef3f8,
        roughness: 0.09,
        metalness: 0.98,
        clearcoat: 0.7,
        envMapIntensity: 1.45,
      });
    case 'ceramicSparkPlug':
      return new THREE.MeshPhysicalMaterial({
        color: 0xf4f6f9,
        roughness: 0.14,
        metalness: 0.0,
        clearcoat: 0.85,
        clearcoatRoughness: 0.08,
        envMapIntensity: 0.8,
      });
    case 'cutawayShell':
      return new THREE.MeshPhysicalMaterial({
        color: 0x94a3b8,
        roughness: 0.2,
        metalness: 0.1,
        transparent: true,
        opacity: 0.13,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
  }
}
