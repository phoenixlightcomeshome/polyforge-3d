import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import {
  PolyForgeStudioState,
  StudioMaterialDef,
} from '../../types/polyforgeStudio';
import {
  EvaluatedSolidSpecs,
  STUDIO_MATERIALS,
} from '../../utils/studioEngine';
import {
  simulateAirflowAndFuel,
  simulateBearingThermalAndOil,
  simulateCoolantCircuit,
} from '../../utils/engineThermalFlow';
import {
  buildEngineAssembly,
  BuiltEngineAssembly,
} from '../three/engineAssemblyBuilder';
import {
  computeEngineDerivedSpecs,
  ParametricEngineSpec,
  resolveParametricEngine,
} from '../../data/parametricEngines';
import { Uploaded3dFileAsset } from '../../data/sharedAssets';
import { applyFeaStressColors, detectSoftwareWebGL } from '../three/webglUtils';
import {
  applySurfaceGrainToMaterial,
  configureShowroomLighting,
  initShowroomBundle,
  SurfaceGrainKind,
} from '../three/showroomPbrRenderer';
import { encodeRadianceHdr } from '../../capabilities/hdrEncoder';

function halton(index: number, base: number): number {
  let result = 0;
  let f = 1 / base;
  let i = index;
  while (i > 0) {
    result += f * (i % base);
    i = Math.floor(i / base);
    f /= base;
  }
  return result;
}

export type StudioCameraPreset = 'FRONT' | 'TOP' | 'ISO' | 'DETAIL';

export interface CustomMaterialOverride {
  partId: string;
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness?: number;
  ior?: number;
  transmission?: number;
  anisotropy?: number;
  surfaceGrain?: SurfaceGrainKind;
  bump: boolean;
}

interface StudioModelerViewportProps {
  studioState: PolyForgeStudioState;
  solidSpecs: EvaluatedSolidSpecs;
  activeEngineSpec?: string | ParametricEngineSpec;
  sceneSubject?: 'full-studio' | 'space-part-only';
  uploadedTextureUrl?: string | null;
  uploadedBackdropImageUrl?: string | null;
  uploaded3dFile?: Uploaded3dFileAsset | null;
  viewMode?: 'PBR' | 'CUTAWAY / X-RAY' | 'FEA STRESS' | 'THERMAL';
  cameraPreset?: StudioCameraPreset;
  presetTrigger?: number;
  customMatOverride?: CustomMaterialOverride | null;
  flythroughWaypoints?: Array<{ pos: [number, number, number]; target: [number, number, number] }>;
  flythroughPlaying?: boolean;
  clickToFocusMode?: boolean;
  onSelectPart?: (partId: string | null) => void;
  onDropMaterialOnPart?: (partId: string, materialId: string) => void;
  onKinematicsTick?: (crankDeg: number, camDeg: number) => void;
  onRegisterCapture?: (captureFn: (w: number, h: number) => string | null) => void;
  onRegisterHdrExport?: (exportFn: (() => Uint8Array | null) | null) => void;
  onRegisterGlbExport?: (exportFn: (() => Promise<Blob | null>) | null) => void;
  onRegisterCanvas?: (canvas: HTMLCanvasElement | null) => void;
  onAccumulationStatus?: (samples: number, maxSamples: number) => void;
  progressiveAccumEnabled?: boolean;
  onAssetNotice?: (msg: string) => void;
  showThermalFlow?: boolean;
  showAirFuelFlow?: boolean;
  simRpm?: number;
  simLoadPct?: number;
  heightClass?: string;
}

const PRESET_VIEWS: Record<StudioCameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  FRONT: { pos: [0, 1.95, 6.2], target: [0, 1.35, 0.35] },
  TOP: { pos: [0, 6.8, 0.35], target: [0, 1.3, 0.3] },
  ISO: { pos: [4.55, 3.15, 4.85], target: [0, 1.35, 0.35] },
  DETAIL: { pos: [2.2, 2.25, 2.35], target: [1.55, 1.45, 0.45] },
};

const EXPLODE_VECTORS: Record<string, [number, number, number]> = {
  block: [0, 0, 0],
  'camless-heads': [0, 0.85, 0],
  intake: [0, 1.55, 0],
  headers: [1.15, 0.15, 0],
  pulleys: [0, 0, 1.1],
  radiator: [0, 0.15, 2.0],
  starter: [0.85, -0.35, -0.5],
  fan: [0, 0.15, 1.55],
  'custom-part': [1.25, 0.65, 0.45],
};

function buildParametricPartGroup(
  specs: EvaluatedSolidSpecs,
  mat: THREE.MeshPhysicalMaterial,
  templateId: PolyForgeStudioState['activeSpacePartId'] = 'custom-flange',
): { group: THREE.Group; geos: THREE.BufferGeometry[] } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const rawMax = Math.max(specs.widthIn, specs.heightIn, specs.depthIn, 1);
  const scale = rawMax > 11 ? 2.45 / rawMax : 2.2 / 12; // preserves exact W:H:D aspect ratio
  const w = Math.max(0.18, specs.widthIn * scale);
  const h = Math.max(0.18, specs.heightIn * scale);
  const d = Math.max(0.06, specs.depthIn * scale);
  const r = Math.min(Math.min(w, h) * 0.4, specs.filletRIn * scale);

  // Specialized Aerospace geometries so Space Part Templates look unmistakable and have zero self-intersections
  if (templateId === 'tank-dome') {
    const rad = Math.max(w, h) * 0.48;
    const domeH = Math.max(d, rad * 0.72);
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = (i / 16) * (Math.PI * 0.5);
      pts.push(new THREE.Vector2(Math.max(rad * 0.22, Math.cos(t) * rad), Math.sin(t) * domeH));
    }
    const domeGeo = new THREE.LatheGeometry(pts, 32);
    applyFeaStressColors(domeGeo, 0.62, new THREE.Vector3(0, 0, 0));
    geos.push(domeGeo);
    const domeMesh = new THREE.Mesh(domeGeo, mat);
    domeMesh.userData = { partId: 'custom-part' };
    domeMesh.castShadow = true;
    group.add(domeMesh);

    const neckH = Math.max(0.14, d * 0.45);
    const neckGeo = new THREE.CylinderGeometry(rad * 0.21, rad * 0.23, neckH, 24);
    applyFeaStressColors(neckGeo, 0.48, new THREE.Vector3(0, domeH, 0));
    geos.push(neckGeo);
    const neckMesh = new THREE.Mesh(neckGeo, mat);
    // Flush on apex — zero interpenetration into dome shell
    neckMesh.position.y = domeH + neckH * 0.5;
    neckMesh.userData = { partId: 'custom-part' };
    neckMesh.castShadow = true;
    group.add(neckMesh);

    const collarTubeR = Math.max(0.01, rad * 0.025);
    const weldCollarGeo = new THREE.TorusGeometry(rad * 0.235, collarTubeR, 10, 28);
    weldCollarGeo.rotateX(Math.PI / 2);
    applyFeaStressColors(weldCollarGeo, 0.54, new THREE.Vector3(0, domeH, 0));
    geos.push(weldCollarGeo);
    const weldCollar = new THREE.Mesh(weldCollarGeo, mat);
    weldCollar.position.y = domeH + collarTubeR;
    weldCollar.userData = { partId: 'custom-part' };
    group.add(weldCollar);
    return { group, geos };
  }

  if (templateId === 'docking-flange' || templateId === 'pressure-vessel-fitting') {
    const outerR = Math.max(w, h) * 0.48;
    const innerR =
      templateId === 'docking-flange'
        ? outerR * 0.62 // true wide orbital docking hatch bore (e.g. 5.5" ID on 8.5" OD QA-DCK-510)
        : Math.min(outerR * 0.68, Math.max(outerR * 0.36, specs.holeDiaIn * scale * 1.4));
    const ringShape = new THREE.Shape();
    ringShape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
    const innerHole = new THREE.Path();
    innerHole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
    ringShape.holes.push(innerHole);

    const boltCnt = Math.min(12, Math.max(4, specs.holeCount));
    const boltRingR = (outerR + innerR) * 0.51;
    const boltR = Math.max(0.014, Math.min((outerR - innerR) * 0.22, specs.holeDiaIn * scale * 0.55));
    for (let b = 0; b < boltCnt; b++) {
      const ang = (b / boltCnt) * Math.PI * 2;
      const bp = new THREE.Path();
      bp.absarc(Math.cos(ang) * boltRingR, Math.sin(ang) * boltRingR, boltR, 0, Math.PI * 2, true);
      ringShape.holes.push(bp);
    }

    const ringDepth = d * 0.78;
    const ringBevel = Math.min(0.014, ringDepth * 0.16);
    const ringHalfZ = ringDepth * 0.5 + ringBevel;
    const ringGeo = new THREE.ExtrudeGeometry(ringShape, {
      depth: ringDepth,
      bevelEnabled: ringBevel > 0.002,
      bevelSize: ringBevel,
      bevelThickness: ringBevel,
      bevelSegments: 2,
      curveSegments: 36,
    });
    ringGeo.center();
    applyFeaStressColors(ringGeo, 0.52, new THREE.Vector3(0, 0, 0));
    geos.push(ringGeo);
    const ringMesh = new THREE.Mesh(ringGeo, mat);
    ringMesh.userData = { partId: 'custom-part' };
    ringMesh.castShadow = true;
    ringMesh.receiveShadow = true;
    group.add(ringMesh);

    // Flush-seated rear alignment collar sleeve (zero penetration inside flange face)
    const sleeveLen = Math.max(0.14, d * 1.1);
    const sleeveGeo = new THREE.CylinderGeometry(innerR * 1.04, innerR * 1.06, sleeveLen, 32, 1, true);
    applyFeaStressColors(sleeveGeo, 0.44, new THREE.Vector3(0, 0, ringHalfZ + sleeveLen * 0.5));
    geos.push(sleeveGeo);
    const sleeveMesh = new THREE.Mesh(sleeveGeo, mat);
    sleeveMesh.rotation.x = Math.PI / 2;
    sleeveMesh.position.z = ringHalfZ + sleeveLen * 0.5;
    sleeveMesh.userData = { partId: 'custom-part' };
    sleeveMesh.castShadow = true;
    group.add(sleeveMesh);

    // Precision O-ring seal ridge seated flush on front mating face
    const sealR = innerR + (outerR - innerR) * 0.24;
    const sealTubeR = Math.max(0.008, ringBevel * 0.7);
    const sealGeo = new THREE.TorusGeometry(sealR, sealTubeR, 10, 36);
    applyFeaStressColors(sealGeo, 0.36, new THREE.Vector3(0, 0, -ringHalfZ));
    geos.push(sealGeo);
    const sealMesh = new THREE.Mesh(sealGeo, mat);
    sealMesh.position.z = -ringHalfZ - sealTubeR;
    sealMesh.userData = { partId: 'custom-part' };
    group.add(sealMesh);
    return { group, geos };
  }

  if (templateId === 'truss-node') {
    const coreR = Math.min(w, h) * 0.32;
    const coreGeo = new THREE.OctahedronGeometry(coreR, 1);
    applyFeaStressColors(coreGeo, 0.65, new THREE.Vector3(0, 0, 0));
    geos.push(coreGeo);
    const coreMesh = new THREE.Mesh(coreGeo, mat);
    coreMesh.userData = { partId: 'custom-part' };
    coreMesh.castShadow = true;
    group.add(coreMesh);

    const socketDirs: Array<[number, number, number]> = [
      [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0.65, 0.55, 0.55], [-0.65, 0.55, -0.55],
    ];
    const sockLen = Math.min(w, h) * 0.38;
    const sockGeo = new THREE.CylinderGeometry(0.055, 0.072, sockLen, 16);
    applyFeaStressColors(sockGeo, 0.5, new THREE.Vector3(0, 0, 0));
    geos.push(sockGeo);
    socketDirs.forEach((dir) => {
      const m = new THREE.Mesh(sockGeo, mat);
      const v = new THREE.Vector3(...dir).normalize();
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
      m.position.copy(v.multiplyScalar(coreR * 0.96 + sockLen * 0.5));
      m.userData = { partId: 'custom-part' };
      m.castShadow = true;
      group.add(m);
    });
    return { group, geos };
  }

  // Rounded extruded plate profile with center bore & bolt holes (covers custom-flange, structural-bracket, bulkhead-panel, thrust-mount, heat-shield-tile, antenna-mount)
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  if (r > 0.005) {
    shape.moveTo(-hw + r, -hh);
    shape.lineTo(hw - r, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
    shape.lineTo(hw, hh - r);
    shape.quadraticCurveTo(hw, hh, hw - r, hh);
    shape.lineTo(-hw + r, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
    shape.lineTo(-hw, -hh + r);
    shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  } else {
    shape.moveTo(-hw, -hh);
    shape.lineTo(hw, -hh);
    shape.lineTo(hw, hh);
    shape.lineTo(-hw, hh);
    shape.closePath();
  }

  if (templateId !== 'heat-shield-tile') {
    const boreR = Math.min(hw, hh) * 0.4;
    const borePath = new THREE.Path();
    borePath.absarc(0, 0, boreR, 0, Math.PI * 2, true);
    shape.holes.push(borePath);
  }

  const count = Math.min(6, Math.max(0, specs.holeCount));
  for (let i = 0; i < count; i++) {
    const holeR = Math.max(0.015, (specs.holeDiaIn * scale) * 0.5);
    const yOff = count === 1 ? 0 : -hh * 0.65 + (i / Math.max(1, count - 1)) * (hh * 1.3);
    const hp = new THREE.Path();
    hp.absarc(hw * 0.68, yOff, holeR, 0, Math.PI * 2, true);
    shape.holes.push(hp);
  }

  const bevelSize = specs.chamferIn > 0 ? Math.min(0.036, specs.chamferIn * scale) : Math.min(0.014, r * 0.25);
  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: bevelSize > 0.002,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
  });
  extrudeGeo.center();
  applyFeaStressColors(extrudeGeo, 0.52, new THREE.Vector3(0, 0, 0));
  geos.push(extrudeGeo);

  const mainMesh = new THREE.Mesh(extrudeGeo, mat);
  mainMesh.userData = { partId: 'custom-part' };
  mainMesh.castShadow = true;
  mainMesh.receiveShadow = true;
  group.add(mainMesh);

  const halfZ = d * 0.5 + (bevelSize > 0.002 ? bevelSize : 0);

  // Non-overlapping flush L-leg & triangular corner gusset for Structural Bracket & Antenna Mount
  if (templateId === 'structural-bracket' || templateId === 'antenna-mount') {
    const legThickY = Math.max(0.045, d * 0.85);
    const legDepthZ = Math.max(0.26, h * 0.72);
    const legGeo = new THREE.BoxGeometry(w, legThickY, legDepthZ);
    applyFeaStressColors(legGeo, 0.64, new THREE.Vector3(0, -hh, halfZ));
    geos.push(legGeo);
    const legMesh = new THREE.Mesh(legGeo, mat);
    legMesh.position.set(0, -hh + legThickY * 0.5, halfZ + legDepthZ * 0.5);
    legMesh.userData = { partId: 'custom-part' };
    legMesh.castShadow = true;
    group.add(legMesh);

    const gThickX = Math.max(0.036, d * 0.65);
    const gLenZ = legDepthZ * 0.78;
    const gHeightY = Math.max(0.12, (h - legThickY) * 0.72);
    const tri = new THREE.Shape();
    tri.moveTo(0, 0);
    tri.lineTo(gLenZ, 0);
    tri.lineTo(0, gHeightY);
    tri.closePath();
    const gussetGeo = new THREE.ExtrudeGeometry(tri, {
      depth: gThickX,
      bevelEnabled: false,
    });
    gussetGeo.translate(0, 0, -gThickX * 0.5);
    gussetGeo.rotateY(-Math.PI / 2);
    applyFeaStressColors(gussetGeo, 0.72, new THREE.Vector3(0, -hh + legThickY, halfZ));
    geos.push(gussetGeo);
    const gussetMesh = new THREE.Mesh(gussetGeo, mat);
    gussetMesh.position.set(0, -hh + legThickY, halfZ);
    gussetMesh.userData = { partId: 'custom-part' };
    gussetMesh.castShadow = true;
    group.add(gussetMesh);
  }

  if (specs.isShelled) {
    const rimDepth = Math.max(0.04, d * 0.45);
    const rimGeo = new THREE.BoxGeometry(w * 0.74, h * 0.74, rimDepth);
    applyFeaStressColors(rimGeo, 0.38, new THREE.Vector3(0, 0, halfZ + rimDepth * 0.5));
    geos.push(rimGeo);
    const rimMesh = new THREE.Mesh(rimGeo, mat);
    rimMesh.position.z = halfZ + rimDepth * 0.5;
    rimMesh.userData = { partId: 'custom-part' };
    group.add(rimMesh);
  }

  if (specs.hasRevolve || templateId === 'thrust-mount') {
    const boreR = Math.min(hw, hh) * 0.4;
    const revAngle = THREE.MathUtils.degToRad(Math.max(15, Math.min(360, specs.revolveAngleDeg || 360)));
    const bossLen = Math.max(0.14, d * 1.1);
    const pts = [
      new THREE.Vector2(boreR * 0.88, 0),
      new THREE.Vector2(boreR * 1.24, 0),
      new THREE.Vector2(boreR * 1.12, bossLen),
      new THREE.Vector2(boreR * 0.88, bossLen),
    ];
    const latheGeo = new THREE.LatheGeometry(pts, 24, 0, revAngle);
    applyFeaStressColors(latheGeo, 0.58, new THREE.Vector3(0, 0, halfZ));
    geos.push(latheGeo);
    const latheMesh = new THREE.Mesh(latheGeo, mat);
    latheMesh.rotation.x = Math.PI / 2;
    latheMesh.position.z = halfZ;
    latheMesh.userData = { partId: 'custom-part' };
    group.add(latheMesh);
  }

  if (specs.hasCoil) {
    const turns = Math.max(2, Math.min(14, specs.coilTurns));
    const coilH = Math.max(0.18, turns * specs.coilPitchIn * scale);
    const coilR = Math.max(0.08, specs.coilDiaIn * 0.5 * scale);
    const pts: THREE.Vector3[] = [];
    const segs = Math.round(turns * 16);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ang = t * Math.PI * 2 * turns;
      pts.push(new THREE.Vector3(Math.cos(ang) * coilR, Math.sin(ang) * coilR, halfZ + 0.025 + t * coilH));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const coilGeo = new THREE.TubeGeometry(curve, segs, 0.018, 8, false);
    applyFeaStressColors(coilGeo, 0.42, new THREE.Vector3(0, 0, halfZ));
    geos.push(coilGeo);
    const coilMesh = new THREE.Mesh(coilGeo, mat);
    coilMesh.userData = { partId: 'custom-part' };
    coilMesh.castShadow = true;
    group.add(coilMesh);
  }

  if (specs.bendAllowanceIn > 0 && templateId !== 'structural-bracket' && templateId !== 'antenna-mount') {
    const flLen = Math.max(0.12, specs.flangeLengthIn * scale);
    const flThick = Math.max(0.03, d * 0.45);
    const flGeo = new THREE.BoxGeometry(w, flLen, flThick);
    applyFeaStressColors(flGeo, 0.46, new THREE.Vector3(0, -hh, halfZ));
    geos.push(flGeo);
    const flMesh = new THREE.Mesh(flGeo, mat);
    const rad = THREE.MathUtils.degToRad(specs.flangeAngleDeg);
    flMesh.position.set(0, -hh - Math.sin(rad) * (flLen * 0.5), halfZ + flThick * 0.5 + Math.cos(rad) * (flLen * 0.5));
    flMesh.rotation.x = rad - Math.PI / 2;
    flMesh.userData = { partId: 'custom-part' };
    group.add(flMesh);
  }

  return { group, geos };
}

export function StudioModelerViewport({
  studioState,
  solidSpecs,
  activeEngineSpec = 'SBC 350',
  sceneSubject = 'full-studio',
  uploadedTextureUrl = null,
  uploadedBackdropImageUrl = null,
  uploaded3dFile = null,
  viewMode = 'PBR',
  cameraPreset = 'ISO',
  presetTrigger = 0,
  customMatOverride = null,
  flythroughWaypoints = [],
  flythroughPlaying = false,
  clickToFocusMode = false,
  onSelectPart,
  onDropMaterialOnPart,
  onKinematicsTick,
  onRegisterCapture,
  onRegisterHdrExport,
  onRegisterGlbExport,
  onRegisterCanvas,
  onAccumulationStatus,
  progressiveAccumEnabled = true,
  onAssetNotice,
  showThermalFlow = false,
  showAirFuelFlow = false,
  simRpm = 2400,
  simLoadPct = 70,
  heightClass = 'h-[470px]',
}: StudioModelerViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  const stateRef = useRef(studioState);
  const specsRef = useRef(solidSpecs);
  const activeEngineRef = useRef<string | ParametricEngineSpec>(activeEngineSpec);
  const uploadedTextureRef = useRef<string | null>(uploadedTextureUrl);
  const uploadedBackdropRef = useRef<string | null>(uploadedBackdropImageUrl);
  const uploaded3dFileRef = useRef<Uploaded3dFileAsset | null>(uploaded3dFile);
  const viewModeRef = useRef(viewMode);
  const customMatRef = useRef(customMatOverride);
  const flyWaypointsRef = useRef(flythroughWaypoints);
  const flyPlayingRef = useRef(flythroughPlaying);
  const clickFocusRef = useRef(clickToFocusMode);
  const showThermalFlowRef = useRef(showThermalFlow);
  const showAirFuelFlowRef = useRef(showAirFuelFlow);
  const simRpmRef = useRef(simRpm);
  const simLoadPctRef = useRef(simLoadPct);
  const onSelectPartRef = useRef(onSelectPart);
  const onDropMaterialRef = useRef(onDropMaterialOnPart);
  const onKinematicsRef = useRef(onKinematicsTick);
  const onRegisterCaptureRef = useRef(onRegisterCapture);
  const onRegisterHdrExportRef = useRef(onRegisterHdrExport);
  const onRegisterGlbExportRef = useRef(onRegisterGlbExport);
  const onRegisterCanvasRef = useRef(onRegisterCanvas);
  const onAccumulationStatusRef = useRef(onAccumulationStatus);
  const progressiveAccumRef = useRef(progressiveAccumEnabled);
  const onAssetNoticeRef = useRef(onAssetNotice);
  const sceneSubjectRef = useRef(sceneSubject);
  const cameraPresetRef = useRef(cameraPreset);

  const syncSceneFnRef = useRef<(() => void) | null>(null);
  const rebuildEngineFnRef = useRef<((spec: string | ParametricEngineSpec) => void) | null>(null);
  const rebuildUploadedTextureFnRef = useRef<((url: string | null) => void) | null>(null);
  const rebuildUploadedBackdropFnRef = useRef<((url: string | null) => void) | null>(null);
  const rebuildUploaded3dFileFnRef = useRef<((file: Uploaded3dFileAsset | null) => void) | null>(null);
  const rebuildCustomFnRef = useRef<(() => void) | null>(null);
  const rebuildHdriFnRef = useRef<(() => void) | null>(null);
  const applyPresetFnRef = useRef<((preset: StudioCameraPreset) => void) | null>(null);
  const setSceneSubjectFnRef = useRef<((subj: 'full-studio' | 'space-part-only') => void) | null>(null);
  const requestRenderFnRef = useRef<(() => void) | null>(null);
  const resetAccumFnRef = useRef<(() => void) | null>(null);
  const kickLoopFnRef = useRef<(() => void) | null>(null);
  const dropRaycastFnRef = useRef<((clientX: number, clientY: number) => string | null) | null>(null);
  const cameraGoalRef = useRef<{ active: boolean; pos: THREE.Vector3; target: THREE.Vector3 }>({
    active: false,
    pos: new THREE.Vector3(...PRESET_VIEWS.ISO.pos),
    target: new THREE.Vector3(...PRESET_VIEWS.ISO.target),
  });

  stateRef.current = studioState;
  specsRef.current = solidSpecs;
  activeEngineRef.current = activeEngineSpec;
  uploadedTextureRef.current = uploadedTextureUrl;
  uploadedBackdropRef.current = uploadedBackdropImageUrl;
  uploaded3dFileRef.current = uploaded3dFile;
  viewModeRef.current = viewMode;
  customMatRef.current = customMatOverride;
  flyWaypointsRef.current = flythroughWaypoints;
  flyPlayingRef.current = flythroughPlaying;
  clickFocusRef.current = clickToFocusMode;
  showThermalFlowRef.current = showThermalFlow;
  showAirFuelFlowRef.current = showAirFuelFlow;
  simRpmRef.current = simRpm;
  simLoadPctRef.current = simLoadPct;
  onSelectPartRef.current = onSelectPart;
  onDropMaterialRef.current = onDropMaterialOnPart;
  onKinematicsRef.current = onKinematicsTick;
  onRegisterCaptureRef.current = onRegisterCapture;
  onRegisterHdrExportRef.current = onRegisterHdrExport;
  onRegisterGlbExportRef.current = onRegisterGlbExport;
  onRegisterCanvasRef.current = onRegisterCanvas;
  onAccumulationStatusRef.current = onAccumulationStatus;
  progressiveAccumRef.current = progressiveAccumEnabled;
  onAssetNoticeRef.current = onAssetNotice;
  sceneSubjectRef.current = sceneSubject;
  cameraPresetRef.current = cameraPreset;

  useEffect(() => {
    resetAccumFnRef.current?.();
    requestRenderFnRef.current?.();
  }, [progressiveAccumEnabled]);

  useEffect(() => {
    resetAccumFnRef.current?.();
    setSceneSubjectFnRef.current?.(sceneSubject);
  }, [sceneSubject]);

  useEffect(() => {
    resetAccumFnRef.current?.();
    if (applyPresetFnRef.current) {
      applyPresetFnRef.current(cameraPreset);
    } else {
      const pv = PRESET_VIEWS[cameraPreset];
      cameraGoalRef.current.pos.set(...pv.pos);
      cameraGoalRef.current.target.set(...pv.target);
      cameraGoalRef.current.active = true;
    }
    requestRenderFnRef.current?.();
  }, [cameraPreset, presetTrigger]);

  useEffect(() => {
    if (sceneSubjectRef.current === 'space-part-only') return;
    resetAccumFnRef.current?.();
    rebuildEngineFnRef.current?.(activeEngineSpec);
    syncSceneFnRef.current?.();
    requestRenderFnRef.current?.();
  }, [activeEngineSpec]);

  useEffect(() => {
    resetAccumFnRef.current?.();
    rebuildUploadedTextureFnRef.current?.(uploadedTextureUrl ?? null);
  }, [uploadedTextureUrl]);

  useEffect(() => {
    resetAccumFnRef.current?.();
    rebuildUploadedBackdropFnRef.current?.(uploadedBackdropImageUrl ?? null);
  }, [uploadedBackdropImageUrl]);

  useEffect(() => {
    resetAccumFnRef.current?.();
    rebuildUploaded3dFileFnRef.current?.(uploaded3dFile ?? null);
  }, [uploaded3dFile]);

  useEffect(() => {
    resetAccumFnRef.current?.();
    rebuildCustomFnRef.current?.();
    syncSceneFnRef.current?.();
    requestRenderFnRef.current?.();
  }, [
    solidSpecs.widthIn,
    solidSpecs.heightIn,
    solidSpecs.depthIn,
    solidSpecs.filletRIn,
    solidSpecs.chamferIn,
    solidSpecs.isShelled,
    solidSpecs.hasCoil,
    solidSpecs.coilTurns,
    solidSpecs.coilPitchIn,
    solidSpecs.coilDiaIn,
    solidSpecs.holeCount,
    solidSpecs.holeDiaIn,
    solidSpecs.hasRevolve,
    solidSpecs.revolveAngleDeg,
    solidSpecs.bendAllowanceIn,
    solidSpecs.flangeAngleDeg,
    solidSpecs.flangeLengthIn,
    studioState.activeSpacePartId,
  ]);

  const hdrPinsSignature = studioState.hdrPins
    .map((p) => `${p.id}:${p.u.toFixed(3)},${p.v.toFixed(3)},${p.brightness.toFixed(2)},${p.color}`)
    .join('|');

  useEffect(() => {
    resetAccumFnRef.current?.();
    rebuildHdriFnRef.current?.();
    requestRenderFnRef.current?.();
  }, [studioState.hdriEnv, studioState.sunTimeOfDay, hdrPinsSignature]);

  useEffect(() => {
    resetAccumFnRef.current?.();
    syncSceneFnRef.current?.();
    if (
      studioState.runCyclePlaying ||
      studioState.turntableAuto ||
      flythroughPlaying ||
      showThermalFlow ||
      showAirFuelFlow ||
      viewMode === 'THERMAL'
    ) {
      kickLoopFnRef.current?.();
    } else {
      requestRenderFnRef.current?.();
    }
  }, [studioState, viewMode, customMatOverride, flythroughPlaying, showThermalFlow, showAirFuelFlow, simRpm, simLoadPct]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.localClippingEnabled = true;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    RectAreaLightUniformsLib.init();
    const bundle = initShowroomBundle(renderer);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090e14);
    scene.fog = new THREE.FogExp2(0x090e14, 0.024);
    scene.environment = bundle.envTex;
    configureShowroomLighting(scene, isSoftwareGl);

    // Dynamic PMREMGenerator HDRI environment driven by hdriEnv, hdrPins & sunTimeOfDay
    const pmremGen = new THREE.PMREMGenerator(renderer);
    pmremGen.compileEquirectangularShader();
    let dynEnvTarget: THREE.WebGLRenderTarget | null = null;

    function rebuildDynamicHdri() {
      const st = stateRef.current;
      const envScene = new THREE.Scene();
      const skyBg =
        st.hdriEnv === 'Outdoor'
          ? 0x2d5fa8
          : st.hdriEnv === 'Workshop'
            ? 0x201c17
            : 0x11161f;
      envScene.background = new THREE.Color(skyBg);

      const envGeos: THREE.BufferGeometry[] = [];
      const envMats: THREE.Material[] = [];

      const domeGeo = new THREE.SphereGeometry(28, 24, 14);
      const domeMat = new THREE.MeshBasicMaterial({ color: skyBg, side: THREE.BackSide });
      envScene.add(new THREE.Mesh(domeGeo, domeMat));
      envGeos.push(domeGeo);
      envMats.push(domeMat);

      // Sun sphere when Outdoor or warm overhead shop panel when Studio/Workshop
      const sunNorm = Math.sin(
        THREE.MathUtils.clamp((st.sunTimeOfDay - 6) / 14, 0.05, 0.95) * Math.PI,
      );
      if (st.hdriEnv === 'Outdoor') {
        const sunGeo = new THREE.SphereGeometry(2.2, 16, 12);
        const sunMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0xfff4d6).multiplyScalar(2.6 + sunNorm * 2.8),
        });
        const sunMesh = new THREE.Mesh(sunGeo, sunMat);
        const azimuth = ((st.sunTimeOfDay - 6) / 14 - 0.5) * Math.PI * 0.9;
        sunMesh.position.set(
          Math.sin(azimuth) * 16,
          3.5 + sunNorm * 13,
          Math.cos(azimuth) * 12,
        );
        envScene.add(sunMesh);
        envGeos.push(sunGeo);
        envMats.push(sunMat);
      } else {
        const softPanels: Array<[number, number, number, number, [number, number, number]]> = [
          [14, 10, st.hdriEnv === 'Workshop' ? 0xffe4c4 : 0xfff8ef, st.hdriEnv === 'Workshop' ? 2.6 : 3.4, [0, 11, 1.5]],
          [8, 7, 0xffffff, st.hdriEnv === 'Workshop' ? 2.2 : 3.2, [8.5, 4.5, 8.0]],
          [9, 7, 0xd8ebff, 2.2, [-9.0, 4.0, 4.5]],
          [12, 3.2, 0xe8f3ff, 3.4, [-2.0, 5.8, -9.5]],
          [14, 3.6, 0xdce6f2, 1.9, [0, 2.2, 10.5]],
        ];
        softPanels.forEach(([pw, ph, pCol, pMul, pPos]) => {
          const softGeo = new THREE.PlaneGeometry(pw, ph);
          const softMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(pCol).multiplyScalar(pMul),
            side: THREE.DoubleSide,
          });
          const softMesh = new THREE.Mesh(softGeo, softMat);
          softMesh.position.set(...pPos);
          softMesh.lookAt(0, 1, 0);
          envScene.add(softMesh);
          envGeos.push(softGeo);
          envMats.push(softMat);
        });
      }

      // Render each user-editable HDR Pin as an oriented glowing card on spherical shell
      st.hdrPins.forEach((pin) => {
        const theta = pin.u * Math.PI * 2;
        const phi = THREE.MathUtils.clamp(pin.v, 0.06, 0.92) * Math.PI;
        const radius = 15.5;
        const cardGeo = new THREE.PlaneGeometry(5.5, 4.0);
        const cardColor = new THREE.Color(pin.color).multiplyScalar(
          1.6 + pin.brightness * 2.5,
        );
        const cardMat = new THREE.MeshBasicMaterial({
          color: cardColor,
          side: THREE.DoubleSide,
        });
        const cardMesh = new THREE.Mesh(cardGeo, cardMat);
        cardMesh.position.set(
          radius * Math.sin(phi) * Math.cos(theta),
          radius * Math.cos(phi) + 1.5,
          radius * Math.sin(phi) * Math.sin(theta),
        );
        cardMesh.lookAt(0, 1.3, 0);
        envScene.add(cardMesh);
        envGeos.push(cardGeo);
        envMats.push(cardMat);
      });

      const nextRT = pmremGen.fromScene(envScene, 0.04);
      if (dynEnvTarget) dynEnvTarget.dispose();
      dynEnvTarget = nextRT;
      scene.environment = nextRT.texture;

      envGeos.forEach((g) => g.dispose());
      envMats.forEach((m) => m.dispose());
    }
    rebuildHdriFnRef.current = rebuildDynamicHdri;

    // Add dynamic studio lights controlled by Render module
    const extraLightsGroup = new THREE.Group();
    scene.add(extraLightsGroup);

    const perspCam = new THREE.PerspectiveCamera(35, width / height, 0.1, 90);
    perspCam.position.set(...PRESET_VIEWS.ISO.pos);
    const orthoSize = 4.8;
    const orthoCam = new THREE.OrthographicCamera(
      (-orthoSize * (width / height)) / 2,
      (orthoSize * (width / height)) / 2,
      orthoSize / 2,
      -orthoSize / 2,
      0.1,
      90,
    );
    orthoCam.position.copy(perspCam.position);
    let activeCam: THREE.PerspectiveCamera | THREE.OrthographicCamera = perspCam;

    const controls = new OrbitControls(perspCam, renderer.domElement);
    controls.target.set(...PRESET_VIEWS.ISO.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.0;
    controls.maxDistance = 14.0;
    controls.addEventListener('start', () => {
      cameraGoalRef.current.active = false;
    });

    // Studio floor + contact shadow
    const floorGeo = new THREE.PlaneGeometry(30, 30);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bundle.darkBench,
      roughness: 0.78,
      metalness: 0.12,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    const contactGeo = new THREE.PlaneGeometry(6.6, 6.6);
    const contactMat = new THREE.MeshBasicMaterial({
      map: bundle.contactShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const contactMesh = new THREE.Mesh(contactGeo, contactMat);
    contactMesh.rotation.x = -Math.PI / 2;
    contactMesh.position.set(0, 0.014, 0.25);
    scene.add(contactMesh);

    // Caustics spotlight for polished aluminum / chrome highlight
    const causticsLight = new THREE.SpotLight(0xfff1d6, 0, 12, Math.PI / 5, 0.5, 1.2);
    causticsLight.position.set(2.8, 5.2, 3.2);
    scene.add(causticsLight);
    scene.add(causticsLight.target);

    // Clipping plane for Section Cut
    const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.1);

    // Mount parametric photorealistic engine assembly ONLY in full-studio mode
    const isSpacePartOnly = sceneSubjectRef.current === 'space-part-only';
    let assembly: BuiltEngineAssembly | null = isSpacePartOnly
      ? null
      : buildEngineAssembly(scene, bundle, activeEngineRef.current, isSoftwareGl);

    // Store base positions for exploded view
    let basePartPositions = new WeakMap<THREE.Object3D, THREE.Vector3>();
    let engineExtentBox = new THREE.Box3(
      new THREE.Vector3(-1.1, 0, -1.3),
      new THREE.Vector3(1.1, 2.2, 1.5),
    );
    function captureBasePositions(asm: BuiltEngineAssembly | null) {
      basePartPositions = new WeakMap<THREE.Object3D, THREE.Vector3>();
      if (!asm) return;
      asm.partEntries.forEach((pe) => {
        basePartPositions.set(pe.mesh, pe.mesh.position.clone());
      });
      engineExtentBox = new THREE.Box3().setFromObject(asm.engineGroup);
    }
    captureBasePositions(assembly);

    function mountStudioEngine(spec: string | ParametricEngineSpec) {
      if (sceneSubjectRef.current === 'space-part-only') return;
      assembly?.dispose();
      assembly = buildEngineAssembly(scene, bundle, spec, isSoftwareGl);
      captureBasePositions(assembly);
      if (!isSoftwareGl) {
        renderer.compile(scene, perspCam);
      }
    }
    rebuildEngineFnRef.current = mountStudioEngine;

    // Build custom modeled parametric part (centered solo in space-part-only, or offset clear of engine in full-studio)
    const customPartMat = new THREE.MeshPhysicalMaterial({
      color: 0xeaf1f7,
      metalness: 0.96,
      roughness: 0.14,
      clearcoat: 0.75,
      clearcoatRoughness: 0.1,
      ior: 1.5,
      envMapIntensity: 1.4,
    });
    const customPartFeaMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.4,
      metalness: 0.25,
    });
    const customPartCutawayMat = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      roughness: 0.2,
      metalness: 0.15,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const customPartThermalMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x9a3412,
      emissiveIntensity: 0.42,
      roughness: 0.38,
      metalness: 0.28,
    });

    const customHolder = new THREE.Group();
    customHolder.position.set(isSpacePartOnly ? 0 : 1.95, isSpacePartOnly ? 0.65 : 1.15, isSpacePartOnly ? 0 : 0.55);
    scene.add(customHolder);

    let customGeos: THREE.BufferGeometry[] = [];
    let customGroup: THREE.Group | null = null;
    const customClickable: THREE.Mesh[] = [];
    let customFootprintHalfX = 0.8;
    let customBaseCenterY = 0.85;
    let builtSpacePartId = stateRef.current.activeSpacePartId;

    function computePresetForSpacePart(preset: StudioCameraPreset) {
      if (!customGroup) return PRESET_VIEWS[preset];
      customHolder.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(customHolder);
      const center = new THREE.Vector3();
      const sphere = new THREE.Sphere();
      box.getCenter(center);
      box.getBoundingSphere(sphere);
      const r = Math.max(0.45, sphere.radius);
      const dist = r * 2.55;
      if (preset === 'FRONT') {
        return { pos: [center.x, center.y + r * 0.12, center.z + dist] as [number, number, number], target: [center.x, center.y, center.z] as [number, number, number] };
      }
      if (preset === 'TOP') {
        return { pos: [center.x, center.y + dist * 1.05, center.z + 0.08] as [number, number, number], target: [center.x, center.y, center.z] as [number, number, number] };
      }
      if (preset === 'DETAIL') {
        return { pos: [center.x + r * 1.15, center.y + r * 0.72, center.z + r * 1.25] as [number, number, number], target: [center.x, center.y, center.z] as [number, number, number] };
      }
      return {
        pos: [center.x + dist * 0.72, center.y + dist * 0.54, center.z + dist * 0.78] as [number, number, number],
        target: [center.x, center.y, center.z] as [number, number, number],
      };
    }

    applyPresetFnRef.current = (preset: StudioCameraPreset) => {
      const pv = sceneSubjectRef.current === 'space-part-only' ? computePresetForSpacePart(preset) : PRESET_VIEWS[preset];
      cameraGoalRef.current.pos.set(...pv.pos);
      cameraGoalRef.current.target.set(...pv.target);
      cameraGoalRef.current.active = true;
    };

    function rebuildCustomPart() {
      if (customGroup) {
        customHolder.remove(customGroup);
        customGeos.forEach((g) => g.dispose());
        customGeos = [];
        customClickable.length = 0;
      }
      builtSpacePartId = stateRef.current.activeSpacePartId;
      const built = buildParametricPartGroup(
        specsRef.current,
        customPartMat,
        builtSpacePartId,
      );
      customGroup = built.group;
      customGeos = built.geos;

      // Center internal geometry around X=0, Z=0 and rest cleanly above floor in space-part-only mode
      const rawBox = new THREE.Box3().setFromObject(customGroup);
      const rawSize = new THREE.Vector3();
      const rawCenter = new THREE.Vector3();
      rawBox.getSize(rawSize);
      rawBox.getCenter(rawCenter);
      customFootprintHalfX = Math.max(0.35, rawSize.x * 0.5);
      customBaseCenterY = Math.max(0.42, rawSize.y * 0.5 + 0.14);

      if (sceneSubjectRef.current === 'space-part-only') {
        customGroup.position.set(-rawCenter.x, -rawBox.min.y, -rawCenter.z);
        customHolder.position.set(0, 0.08, 0);
        contactMesh.position.set(0, 0.014, 0);
        const shadowScale = Math.max(0.45, Math.min(1.1, Math.max(rawSize.x, rawSize.z) / 2.2));
        contactMesh.scale.set(shadowScale, shadowScale, 1);
      } else {
        customGroup.position.set(0, 0, 0);
        contactMesh.position.set(0, 0.014, 0.25);
        contactMesh.scale.set(1, 1, 1);
      }

      customGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          customClickable.push(obj as THREE.Mesh);
        }
      });
      customHolder.add(customGroup);

      if (sceneSubjectRef.current === 'space-part-only') {
        const pv = computePresetForSpacePart(cameraPresetRef.current);
        cameraGoalRef.current.active = false;
        perspCam.position.set(...pv.pos);
        controls.target.set(...pv.target);
        controls.minDistance = 0.45;
        controls.maxDistance = 12;
        controls.update();
      }
    }
    rebuildCustomPart();
    rebuildCustomFnRef.current = rebuildCustomPart;

    // Uploaded image texture & studio backdrop plane support (3D Rendering Portal)
    const texLoader = new THREE.TextureLoader();
    let activePartTex: THREE.Texture | null = null;
    let activeBackdropTex: THREE.Texture | null = null;
    const backdropGeo = new THREE.PlaneGeometry(8.5, 4.8);
    const backdropMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const backdropPlane = new THREE.Mesh(backdropGeo, backdropMat);
    backdropPlane.position.set(0, 2.55, -3.4);
    backdropPlane.visible = false;
    scene.add(backdropPlane);

    function applyUploadedTexture(url: string | null) {
      if (activePartTex) {
        activePartTex.dispose();
        activePartTex = null;
      }
      if (!url) {
        customPartMat.map = null;
        customPartMat.needsUpdate = true;
        requestRenderFnRef.current?.();
        return;
      }
      texLoader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          activePartTex = tex;
          customPartMat.map = tex;
          customPartMat.needsUpdate = true;
          requestRenderFnRef.current?.();
        },
        undefined,
        () => {
          onAssetNoticeRef.current?.('Unable to decode uploaded part texture image.');
        },
      );
    }
    rebuildUploadedTextureFnRef.current = applyUploadedTexture;
    if (uploadedTextureRef.current) applyUploadedTexture(uploadedTextureRef.current);

    function applyUploadedBackdrop(url: string | null) {
      if (activeBackdropTex) {
        activeBackdropTex.dispose();
        activeBackdropTex = null;
      }
      if (!url) {
        backdropPlane.visible = false;
        backdropMat.map = null;
        backdropMat.needsUpdate = true;
        requestRenderFnRef.current?.();
        return;
      }
      texLoader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          activeBackdropTex = tex;
          backdropMat.map = tex;
          backdropMat.needsUpdate = true;
          backdropPlane.visible = true;
          requestRenderFnRef.current?.();
        },
        undefined,
        () => {
          onAssetNoticeRef.current?.('Unable to decode uploaded studio backdrop image.');
        },
      );
    }
    rebuildUploadedBackdropFnRef.current = applyUploadedBackdrop;
    if (uploadedBackdropRef.current) applyUploadedBackdrop(uploadedBackdropRef.current);

    // Uploaded 3D Mesh Loader (.stl / .obj / .gltf / .glb)
    const uploaded3dHolder = new THREE.Group();
    uploaded3dHolder.position.set(-2.05, 0.9, 0.45);
    scene.add(uploaded3dHolder);
    let uploadedGeos: THREE.BufferGeometry[] = [];
    let uploadedMats: THREE.Material[] = [];

    function clearUploaded3d() {
      uploaded3dHolder.clear();
      uploadedGeos.forEach((g) => g.dispose());
      uploadedMats.forEach((m) => m.dispose());
      uploadedGeos = [];
      uploadedMats = [];
    }

    function normalizeAndAttachImported(obj: THREE.Object3D) {
      const box = new THREE.Box3().setFromObject(obj);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const normScale = 1.15 / maxDim;
      obj.scale.setScalar(normScale);
      obj.position.sub(center.multiplyScalar(normScale));
      obj.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.userData = { partId: 'custom-part' };
          mesh.castShadow = !isSoftwareGl;
          mesh.receiveShadow = !isSoftwareGl;
          uploadedGeos.push(mesh.geometry);
          if (Array.isArray(mesh.material)) uploadedMats.push(...mesh.material);
          else if (mesh.material) uploadedMats.push(mesh.material);
        }
      });
      uploaded3dHolder.add(obj);
      requestRenderFnRef.current?.();
    }

    function loadUploaded3dFile(asset: Uploaded3dFileAsset | null) {
      clearUploaded3d();
      if (!asset || sceneSubjectRef.current === 'space-part-only') {
        requestRenderFnRef.current?.();
        return;
      }
      try {
        if (asset.format === 'stl') {
          const loader = new STLLoader();
          if (asset.isBinary) {
            loader.load(
              asset.dataUrlOrText,
              (geo) => {
                const m = new THREE.Mesh(geo, customPartMat);
                normalizeAndAttachImported(m);
              },
              undefined,
              () => onAssetNoticeRef.current?.(`Could not parse binary STL "${asset.name}".`),
            );
          } else {
            const geo = loader.parse(asset.dataUrlOrText);
            const m = new THREE.Mesh(geo, customPartMat);
            normalizeAndAttachImported(m);
          }
        } else if (asset.format === 'obj') {
          const loader = new OBJLoader();
          const obj = loader.parse(asset.dataUrlOrText);
          normalizeAndAttachImported(obj);
        } else if (asset.format === 'gltf' || asset.format === 'glb') {
          const loader = new GLTFLoader();
          if (asset.isBinary) {
            loader.load(
              asset.dataUrlOrText,
              (gltf) => normalizeAndAttachImported(gltf.scene),
              undefined,
              () => onAssetNoticeRef.current?.(`Could not load binary GLB "${asset.name}".`),
            );
          } else {
            loader.parse(
              asset.dataUrlOrText,
              '',
              (gltf) => normalizeAndAttachImported(gltf.scene),
              () => onAssetNoticeRef.current?.(`Could not parse glTF "${asset.name}".`),
            );
          }
        }
      } catch {
        onAssetNoticeRef.current?.(`Failed to decode 3D asset "${asset.name}".`);
      }
    }
    rebuildUploaded3dFileFnRef.current = loadUploaded3dFile;
    if (uploaded3dFileRef.current) loadUploaded3dFile(uploaded3dFileRef.current);

    const matLookup = new Map<string, StudioMaterialDef>(STUDIO_MATERIALS.map((m) => [m.id, m]));
    const dynLightObjs: THREE.Light[] = [];

    function syncAllStudioState() {
      const st = stateRef.current;
      const vm = viewModeRef.current;
      const cm = customMatRef.current;

      // Studio Preset & Sky/Sun
      const isWhite = st.studioPreset === 'White Studio';
      const isWorkshop = st.studioPreset === 'Workshop Bench';
      const bgHex = isWhite ? 0xf3f6fa : isWorkshop ? 0x161b22 : 0x090e14;
      scene.background = new THREE.Color(bgHex);
      scene.fog = new THREE.FogExp2(bgHex, isWhite ? 0.015 : 0.024);
      floorMat.map = isWhite ? bundle.whiteStudio : bundle.darkBench;
      floorMat.roughness = st.rayTraceReflections ? 0.35 : 0.85;
      floorMat.metalness = st.rayTraceReflections ? 0.25 : 0.08;
      floorMat.needsUpdate = true;
      contactMat.opacity = isWhite ? 0.42 : 0.72;

      // HDRI rotation / intensity + Sun time-of-day exposure
      const sunNorm = Math.sin(((st.sunTimeOfDay - 6) / 14) * Math.PI);
      scene.environmentRotation.y = THREE.MathUtils.degToRad(st.hdriRotationDeg);
      renderer.toneMappingExposure = 0.85 + st.hdriIntensity * 0.28 + Math.max(0, sunNorm) * 0.15;
      causticsLight.intensity = st.causticsEnabled ? 3.2 : 0;

      // Dynamic lights (real RectAreaLight on GPU; low-cost PointLight fill on software WebGL)
      while (dynLightObjs.length > 0) {
        const l = dynLightObjs.pop();
        if (l) {
          extraLightsGroup.remove(l);
          l.dispose?.();
        }
      }
      st.lights.forEach((ld) => {
        if (!ld.enabled) return;
        let lightObj: THREE.Light;
        if (ld.type === 'Point') {
          lightObj = new THREE.PointLight(ld.color, ld.intensity * 1.4, 20);
          lightObj.position.set(...ld.position);
        } else if (ld.type === 'Spot') {
          lightObj = new THREE.SpotLight(ld.color, ld.intensity * 2.0, 22, Math.PI / 4, 0.4);
          lightObj.position.set(...ld.position);
        } else if ((ld.type === 'Area' || ld.type === 'Planar') && !isSoftwareGl) {
          const rectW = ld.type === 'Planar' ? 5.2 : 3.0;
          const rectH = ld.type === 'Planar' ? 3.2 : 2.0;
          const rect = new THREE.RectAreaLight(ld.color, ld.intensity * 3.2, rectW, rectH);
          rect.position.set(...ld.position);
          rect.lookAt(0, isSpacePartOnly ? 0.45 : 1.35, isSpacePartOnly ? 0 : 0.35);
          lightObj = rect;
        } else if (ld.type === 'Area' || ld.type === 'Planar') {
          lightObj = new THREE.PointLight(ld.color, ld.intensity * 1.8, 24);
          lightObj.position.set(...ld.position);
        } else {
          lightObj = new THREE.DirectionalLight(ld.color, ld.intensity * 0.45);
          lightObj.position.set(...ld.position);
        }
        extraLightsGroup.add(lightObj);
        dynLightObjs.push(lightObj);
      });

      // Clipping / Section Cut
      clipPlane.constant = st.sectionCutPos * 1.6;
      const clipArr = st.sectionCutEnabled ? [clipPlane] : [];

      // Camera focal length & projection
      const fovDeg = THREE.MathUtils.radToDeg(2 * Math.atan(24 / (2 * Math.max(20, st.focalLengthMm))));
      perspCam.fov = THREE.MathUtils.clamp(fovDeg, 12, 75);
      perspCam.updateProjectionMatrix();

      if (st.cameraProjection === 'Orthographic') {
        orthoCam.position.copy(perspCam.position);
        orthoCam.quaternion.copy(perspCam.quaternion);
        orthoCam.lookAt(controls.target);
        orthoCam.updateProjectionMatrix();
        activeCam = orthoCam;
      } else {
        activeCam = perspCam;
      }

      const explodeT = st.explodeFactor / 100;
      const partStateMap = new Map(st.parts.map((p) => [p.id, p]));
      const manifoldJoint = st.joints.find((j) => j.id === 'jnt-manifold')?.value ?? 0;

      if (assembly) {
        assembly.applyViewMode(vm, st.selectedPartId);
        assembly.partEntries.forEach((pe) => {
          const pState = partStateMap.get(pe.partId);
          const vec = EXPLODE_VECTORS[pe.partId] ?? [0, 0.3, 0];
          const basePos = basePartPositions.get(pe.mesh);
          if (basePos) {
            const jointY = pe.partId === 'intake' ? manifoldJoint * 0.16 : 0;
            pe.mesh.position.set(
              basePos.x + vec[0] * explodeT + (pState?.positionOffset[0] ?? 0) * 0.1,
              basePos.y + vec[1] * explodeT + jointY + (pState?.positionOffset[1] ?? 0) * 0.1,
              basePos.z + vec[2] * explodeT + (pState?.positionOffset[2] ?? 0) * 0.1,
            );
          }
          if (pState) {
            pe.mesh.visible = pState.visible;
            const mDef = matLookup.get(pState.materialId);
            if (vm === 'PBR' && mDef) {
              const hasOverride = cm && cm.partId === pe.partId;
              const targetColor = hasOverride ? cm.color : mDef.color;
              const targetMetal = hasOverride ? cm.metalness : mDef.metalness;
              const targetRough = hasOverride ? cm.roughness : mDef.roughness;
              const targetClear = hasOverride ? cm.clearcoat : mDef.clearcoat;
              if (pState.materialId !== 'mat-chevy-orange' || hasOverride) {
                pe.pbrMat.color.set(targetColor);
                pe.pbrMat.metalness = targetMetal;
                pe.pbrMat.roughness = targetRough;
                if (pe.pbrMat instanceof THREE.MeshPhysicalMaterial) {
                  pe.pbrMat.clearcoat = targetClear;
                  pe.pbrMat.clearcoatRoughness = hasOverride && cm.clearcoatRoughness !== undefined ? cm.clearcoatRoughness : 0.12;
                  pe.pbrMat.ior = hasOverride && cm.ior !== undefined ? cm.ior : mDef.ior;
                  pe.pbrMat.transmission = hasOverride && cm.transmission !== undefined ? cm.transmission : mDef.category === 'Glass' ? 0.65 : 0;
                  pe.pbrMat.anisotropy = hasOverride && cm.anisotropy !== undefined ? cm.anisotropy : 0.3;
                }
                if (hasOverride && cm.surfaceGrain) {
                  applySurfaceGrainToMaterial(pe.pbrMat, bundle, cm.surfaceGrain);
                } else if (hasOverride && !cm.bump) {
                  applySurfaceGrainToMaterial(pe.pbrMat, bundle, 'none');
                }
              }
              pe.pbrMat.transparent = Boolean(
                pState.opacity < 0.99 || mDef.category === 'Glass' || (hasOverride && (cm?.transmission ?? 0) > 0.05),
              );
              pe.pbrMat.opacity = mDef.category === 'Glass' ? Math.min(0.45, pState.opacity) : pState.opacity;
              pe.pbrMat.clippingPlanes = clipArr;
              pe.pbrMat.needsUpdate = true;
            }
            if (Array.isArray(pe.mesh.material)) {
              pe.mesh.material.forEach((m) => {
                m.clippingPlanes = clipArr;
              });
            } else {
              pe.mesh.material.clippingPlanes = clipArr;
            }
          }
        });
      }

      // Sync custom-part position (zero overlap with wide engines in full-studio, centered in space-part-only)
      const customState = partStateMap.get('custom-part');
      customHolder.visible = customState ? customState.visible : true;
      if (sceneSubjectRef.current === 'space-part-only') {
        customHolder.position.set(
          (customState?.positionOffset[0] ?? 0) * 0.1,
          0.08 + 0.35 * explodeT + (customState?.positionOffset[1] ?? 0) * 0.1,
          (customState?.positionOffset[2] ?? 0) * 0.1,
        );
      } else {
        const safeRightX = Math.max(1.85, engineExtentBox.max.x + customFootprintHalfX + 0.65);
        const safeLeftX = Math.min(-1.85, engineExtentBox.min.x - 0.85);
        uploaded3dHolder.position.set(safeLeftX, 0.9, 0.45);
        customHolder.position.set(
          safeRightX + 1.15 * explodeT + (customState?.positionOffset[0] ?? 0) * 0.1,
          customBaseCenterY + 0.55 * explodeT + (customState?.positionOffset[1] ?? 0) * 0.1,
          0.55 + 0.45 * explodeT + (customState?.positionOffset[2] ?? 0) * 0.1,
        );
      }

      // Apply Substance PBR + viewMode on custom space part meshes
      const hasCustomOverride = Boolean(cm && cm.partId === 'custom-part');
      const mDef = customState ? matLookup.get(customState.materialId) : undefined;
      const col = hasCustomOverride && cm ? cm.color : mDef?.color ?? '#eaf1f7';
      const met = hasCustomOverride && cm ? cm.metalness : mDef?.metalness ?? 0.95;
      const rgh = hasCustomOverride && cm ? cm.roughness : mDef?.roughness ?? 0.14;
      const cc = hasCustomOverride && cm ? cm.clearcoat : mDef?.clearcoat ?? 0.75;
      const baseOpacity = customState?.opacity ?? 1;
      const grainToUse: SurfaceGrainKind =
        hasCustomOverride && cm?.surfaceGrain
          ? cm.surfaceGrain
          : hasCustomOverride && !cm?.bump
            ? 'none'
            : stateRef.current.activeAlloyId === 'alloy-carbon-im7'
              ? 'carbon-weave'
              : mDef?.category === 'Metals'
                ? 'machined-swirl'
                : 'brushed';

      customPartMat.color.set(col);
      customPartMat.metalness = met;
      customPartMat.roughness = rgh;
      customPartMat.clearcoat = cc;
      customPartMat.clearcoatRoughness = hasCustomOverride && cm?.clearcoatRoughness !== undefined ? cm.clearcoatRoughness : 0.1;
      customPartMat.ior = hasCustomOverride && cm?.ior !== undefined ? cm.ior : mDef?.ior ?? 1.5;
      customPartMat.transmission = hasCustomOverride && cm?.transmission !== undefined ? cm.transmission : mDef?.category === 'Glass' ? 0.68 : 0;
      customPartMat.anisotropy = hasCustomOverride && cm?.anisotropy !== undefined ? cm.anisotropy : mDef?.category === 'Metals' ? 0.45 : 0;
      if (!uploadedTextureRef.current) {
        applySurfaceGrainToMaterial(customPartMat, bundle, grainToUse);
      }
      customPartMat.transparent = baseOpacity < 0.99 || mDef?.category === 'Glass' || (customPartMat.transmission > 0.05);
      customPartMat.opacity = mDef?.category === 'Glass' ? Math.min(0.45, baseOpacity) : baseOpacity;
      customPartMat.clippingPlanes = clipArr;
      customPartMat.needsUpdate = true;

      const activeCustomMat =
        vm === 'FEA STRESS'
          ? customPartFeaMat
          : vm === 'CUTAWAY / X-RAY'
            ? customPartCutawayMat
            : vm === 'THERMAL'
              ? customPartThermalMat
              : customPartMat;
      activeCustomMat.clippingPlanes = clipArr;
      customClickable.forEach((m) => {
        m.material = activeCustomMat;
      });

      if (assembly) {
        const resolvedSpec = resolveParametricEngine(activeEngineRef.current);
        const derivedSpec = computeEngineDerivedSpecs(resolvedSpec);
        if (!st.runCyclePlaying) {
          const crankJ = st.joints.find((j) => j.id === 'jnt-crank')?.value ?? 0;
          assembly.animateCycle(crankJ, st.runCycleRpm);
        }

        const effRpm = st.runCyclePlaying ? st.runCycleRpm : simRpmRef.current;
        const effLoad = simLoadPctRef.current;
        const coolant = simulateCoolantCircuit({
          rpm: effRpm,
          loadPct: effLoad,
          displacementCid: derivedSpec.displacementCid,
          cylinders: resolvedSpec.cylinders,
          boostPsi: resolvedSpec.boostPsi,
          redlineRpm: resolvedSpec.redlineRpm,
          blockMaterial: resolvedSpec.blockMaterial,
        });
        const airFuel = simulateAirflowAndFuel({
          rpm: effRpm,
          crankAngleDeg: 0,
          displacementCid: derivedSpec.displacementCid,
          boostPsi: resolvedSpec.boostPsi,
          cylinders: resolvedSpec.cylinders,
          firingOrder: resolvedSpec.firingOrder,
          redlineRpm: resolvedSpec.redlineRpm,
        });
        const bearings = simulateBearingThermalAndOil({
          rpm: effRpm,
          loadPct: effLoad,
          displacementCid: derivedSpec.displacementCid,
          boostPsi: resolvedSpec.boostPsi,
          redlineRpm: resolvedSpec.redlineRpm,
          compressionRatio: resolvedSpec.compressionRatio,
        });
        assembly.updateFlowVisuals({
          showCoolantFlow: showThermalFlowRef.current || vm === 'THERMAL',
          showAirFuelFlow: showAirFuelFlowRef.current,
          showBearingHeat: showThermalFlowRef.current || vm === 'THERMAL' || vm === 'CUTAWAY / X-RAY',
          timeSec: 0,
          rpm: effRpm,
          crankAngleDeg: 0,
          coolantFlowGpm: coolant.flowGpm,
          thermostatTempF: coolant.thermostatOutletF,
          hotspotTempF: coolant.exhaustPortTempF,
          airflowCfm: airFuel.airflowCfm,
          activeFiringCylinder: airFuel.activeFiringCylinder,
          mainBearingTempF: bearings.mainBearingTempF,
          rodBearingTempF: bearings.rodBearingTempF,
          camBearingTempF: bearings.camBearingTempF,
        });
      }
    }
    syncSceneFnRef.current = syncAllStudioState;
    syncAllStudioState();

    setSceneSubjectFnRef.current = (subj: 'full-studio' | 'space-part-only') => {
      if (subj === 'space-part-only') {
        if (assembly) {
          assembly.dispose();
          assembly = null;
        }
        uploaded3dHolder.visible = false;
        rebuildCustomPart();
        syncAllStudioState();
        const pv = computePresetForSpacePart(cameraPresetRef.current);
        cameraGoalRef.current.active = false;
        perspCam.position.set(...pv.pos);
        controls.target.set(...pv.target);
        controls.minDistance = 0.45;
        controls.maxDistance = 12;
        controls.update();
      } else {
        if (!assembly) {
          assembly = buildEngineAssembly(scene, bundle, activeEngineRef.current, isSoftwareGl);
          captureBasePositions(assembly);
          if (!isSoftwareGl) {
            renderer.compile(scene, perspCam);
          }
        }
        uploaded3dHolder.visible = uploaded3dHolder.children.length > 0;
        rebuildCustomPart();
        syncAllStudioState();
        const pv = PRESET_VIEWS[cameraPresetRef.current];
        cameraGoalRef.current.active = false;
        perspCam.position.set(...pv.pos);
        controls.target.set(...pv.target);
        controls.minDistance = 2.0;
        controls.maxDistance = 14.0;
        controls.update();
      }
      requestRenderFnRef.current?.();
    };

    // Raycasting for clicks & Drag-and-Drop material drops
    const raycaster = new THREE.Raycaster();
    const ptr = new THREE.Vector2();
    function hitPartAtClient(clientX: number, clientY: number): string | null {
      const rect = renderer.domElement.getBoundingClientRect();
      ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ptr, activeCam);
      const targets = assembly ? [...customClickable, ...assembly.clickableMeshes] : [...customClickable];
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        return (hits[0].object.userData.partId as string) || 'custom-part';
      }
      return null;
    }
    dropRaycastFnRef.current = hitPartAtClient;

    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const hitPart = hitPartAtClient(e.clientX, e.clientY);
      if (hitPart) {
        onSelectPartRef.current?.(hitPart);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // GPU Post-Processing EffectComposer with 16-bit HalfFloatType HDR framebuffer
    // Skipped cleanly on software WebGL (SwiftShader) so headless verification stays fast & responsive.
    const hdrRenderTarget = !isSoftwareGl
      ? new THREE.WebGLRenderTarget(width, height, {
          type: THREE.HalfFloatType,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
        })
      : null;
    const composer = !isSoftwareGl && hdrRenderTarget ? new EffectComposer(renderer, hdrRenderTarget) : null;
    const renderPass = composer ? new RenderPass(scene, activeCam) : null;
    const ssaoPass = composer ? new SSAOPass(scene, perspCam, width, height) : null;
    const bloomPass = composer
      ? new UnrealBloomPass(new THREE.Vector2(width, height), 0.24, 0.55, 0.92)
      : null;
    const bokehPass = composer
      ? new BokehPass(scene, perspCam, { focus: 5.5, aperture: 0.00004, maxblur: 0.006 })
      : null;
    const outputPass = composer ? new OutputPass() : null;

    if (composer && renderPass && ssaoPass && bloomPass && bokehPass && outputPass) {
      ssaoPass.kernelRadius = 0.45;
      ssaoPass.minDistance = 0.001;
      ssaoPass.maxDistance = 0.14;
      composer.addPass(renderPass);
      composer.addPass(ssaoPass);
      composer.addPass(bloomPass);
      composer.addPass(bokehPass);
      composer.addPass(outputPass);
    }

    // Progressive still-camera accumulation buffers (HalfFloat linear accumulation on hardware GPU)
    const maxAccumSamples = isSoftwareGl ? 4 : 16;
    let accumSampleCount = 0;
    let accumTimer = 0;

    let accumTargetA = !isSoftwareGl
      ? new THREE.WebGLRenderTarget(width, height, {
          type: THREE.HalfFloatType,
          format: THREE.RGBAFormat,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
        })
      : null;
    let accumTargetB = !isSoftwareGl
      ? new THREE.WebGLRenderTarget(width, height, {
          type: THREE.HalfFloatType,
          format: THREE.RGBAFormat,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
        })
      : null;
    const accumSampleTarget = !isSoftwareGl
      ? new THREE.WebGLRenderTarget(width, height, {
          type: THREE.HalfFloatType,
          format: THREE.RGBAFormat,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
        })
      : null;

    const accumScene = !isSoftwareGl ? new THREE.Scene() : null;
    const accumOrthoCam = !isSoftwareGl ? new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) : null;
    const accumQuadGeo = !isSoftwareGl ? new THREE.PlaneGeometry(2, 2) : null;
    const accumBlendMat = !isSoftwareGl
      ? new THREE.ShaderMaterial({
          uniforms: {
            tAccum: { value: null },
            tSample: { value: null },
            uWeight: { value: 1.0 },
          },
          vertexShader:
            'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
          fragmentShader:
            'uniform sampler2D tAccum; uniform sampler2D tSample; uniform float uWeight; varying vec2 vUv; void main() { vec4 a = texture2D(tAccum, vUv); vec4 s = texture2D(tSample, vUv); gl_FragColor = mix(a, s, uWeight); }',
          depthTest: false,
          depthWrite: false,
        })
      : null;
    const accumDisplayMat = !isSoftwareGl
      ? new THREE.ShaderMaterial({
          uniforms: {
            tTex: { value: null },
          },
          vertexShader:
            'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
          fragmentShader:
            'uniform sampler2D tTex; varying vec2 vUv; void main() { gl_FragColor = texture2D(tTex, vUv); #include <tonemapping_fragment>\n#include <colorspace_fragment> }',
          depthTest: false,
          depthWrite: false,
        })
      : null;
    const accumQuadMesh =
      accumScene && accumQuadGeo && accumBlendMat ? new THREE.Mesh(accumQuadGeo, accumBlendMat) : null;
    if (accumScene && accumQuadMesh) accumScene.add(accumQuadMesh);

    function resetAccumulation() {
      clearTimeout(accumTimer);
      accumTimer = 0;
      accumSampleCount = 0;
      perspCam.clearViewOffset();
      orthoCam.clearViewOffset();
    }
    resetAccumFnRef.current = resetAccumulation;

    let renderSeq = 0;

    function renderActiveFrame(sampleIndex = 1) {
      if (!container) return;
      const vpW = Math.max(container.clientWidth || width, 320);
      const vpH = Math.max(container.clientHeight || height, 320);

      if (sampleIndex > 1 && progressiveAccumRef.current) {
        const jx = halton(sampleIndex, 2) - 0.5;
        const jy = halton(sampleIndex, 3) - 0.5;
        activeCam.setViewOffset(vpW, vpH, jx, jy, vpW, vpH);
      } else {
        activeCam.clearViewOffset();
      }

      if (
        sampleIndex > 1 &&
        !isSoftwareGl &&
        accumTargetA &&
        accumTargetB &&
        accumSampleTarget &&
        accumScene &&
        accumOrthoCam &&
        accumQuadMesh &&
        accumBlendMat &&
        accumDisplayMat
      ) {
        // Render linear HDR jittered sample into accumSampleTarget, blend into accumTargetB, swap & display
        const prevTone = renderer.toneMapping;
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.setRenderTarget(accumSampleTarget);
        renderer.render(scene, activeCam);
        renderer.toneMapping = prevTone;

        accumQuadMesh.material = accumBlendMat;
        accumBlendMat.uniforms.tAccum.value = accumTargetA.texture;
        accumBlendMat.uniforms.tSample.value = accumSampleTarget.texture;
        accumBlendMat.uniforms.uWeight.value = 1.0 / sampleIndex;
        renderer.setRenderTarget(accumTargetB);
        renderer.render(accumScene, accumOrthoCam);

        const tmp = accumTargetA;
        accumTargetA = accumTargetB;
        accumTargetB = tmp;

        accumQuadMesh.material = accumDisplayMat;
        accumDisplayMat.uniforms.tTex.value = accumTargetA.texture;
        renderer.setRenderTarget(null);
        renderer.render(accumScene, accumOrthoCam);
      } else if (composer && renderPass && ssaoPass && bloomPass && bokehPass && !isSoftwareGl) {
        const st = stateRef.current;
        renderPass.camera = activeCam;
        ssaoPass.camera = perspCam;
        ssaoPass.enabled = Boolean(st.ambientOcclusion && activeCam === perspCam);
        bloomPass.enabled = Boolean(st.rayTraceReflections || st.globalIllumination);
        bloomPass.strength = st.rayTraceReflections ? 0.28 : 0.14;
        bokehPass.camera = perspCam;
        bokehPass.enabled = Boolean(st.dofEnabled && st.fStop < 12 && activeCam === perspCam);
        if (bokehPass.enabled) {
          const focusDist = perspCam.position.distanceTo(controls.target);
          const bokehUniforms = bokehPass.uniforms as Record<string, THREE.IUniform>;
          bokehUniforms['focus'].value = focusDist;
          bokehUniforms['aperture'].value = THREE.MathUtils.clamp(
            0.00018 / Math.max(1.2, st.fStop),
            0.00001,
            0.00022,
          );
          bokehUniforms['maxblur'].value = THREE.MathUtils.clamp(
            (14 - st.fStop) * 0.0009,
            0,
            0.012,
          );
        }
        composer.render();

        // Seed accumTargetA with sample 1 linear render for stationary progressive refinement
        if (sampleIndex === 1 && accumTargetA) {
          const prevTone = renderer.toneMapping;
          renderer.toneMapping = THREE.NoToneMapping;
          renderer.setRenderTarget(accumTargetA);
          renderer.render(scene, activeCam);
          renderer.setRenderTarget(null);
          renderer.toneMapping = prevTone;
        }
      } else {
        renderer.render(scene, activeCam);
      }

      if (sampleIndex >= maxAccumSamples) {
        activeCam.clearViewOffset();
      }

      accumSampleCount = sampleIndex;
      renderSeq += 1;
      renderer.domElement.dataset.activeSpacePart = builtSpacePartId;
      renderer.domElement.dataset.sceneSubject = sceneSubjectRef.current;
      renderer.domElement.dataset.hasEngineAssembly = assembly ? 'true' : 'false';
      renderer.domElement.dataset.renderSeq = String(renderSeq);
      renderer.domElement.dataset.accumSamples = String(accumSampleCount);
      renderer.domElement.dataset.accumMax = String(maxAccumSamples);
      onAccumulationStatusRef.current?.(accumSampleCount, maxAccumSamples);
    }

    function scheduleNextAccumSample() {
      clearTimeout(accumTimer);
      accumTimer = 0;
      if (disposed || !progressiveAccumRef.current) return;
      const st = stateRef.current;
      const needFlows =
        showThermalFlowRef.current || showAirFuelFlowRef.current || viewModeRef.current === 'THERMAL';
      const isMoving =
        st.runCyclePlaying ||
        st.turntableAuto ||
        flyPlayingRef.current ||
        needFlows ||
        cameraGoalRef.current.active ||
        loopActive;
      if (isMoving || accumSampleCount >= maxAccumSamples) return;
      accumTimer = window.setTimeout(() => {
        if (disposed || !progressiveAccumRef.current) return;
        if (accumSampleCount >= maxAccumSamples) return;
        const nextIdx = accumSampleCount + 1;
        renderActiveFrame(nextIdx);
        if (nextIdx < maxAccumSamples) {
          scheduleNextAccumSample();
        }
      }, isSoftwareGl ? 65 : 28);
    }

    // Generate initial dynamic HDRI environment from studio state
    rebuildDynamicHdri();

    onRegisterCanvasRef.current?.(renderer.domElement);

    // Real 32-bit Radiance .HDR export from linear HalfFloat / Float32 GPU framebuffer
    onRegisterHdrExportRef.current?.(() => {
      const prevTone = renderer.toneMapping;
      let tmpTarget: THREE.WebGLRenderTarget | null = null;
      try {
        const capW = Math.min(1280, Math.max(320, container.clientWidth || width));
        const capH = Math.min(720, Math.max(240, container.clientHeight || height));
        const useHalfFloat = !isSoftwareGl && renderer.capabilities.isWebGL2;
        tmpTarget = new THREE.WebGLRenderTarget(capW, capH, {
          type: useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
          format: THREE.RGBAFormat,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
        });

        activeCam.clearViewOffset();
        if (activeCam === perspCam) {
          perspCam.aspect = capW / capH;
          perspCam.updateProjectionMatrix();
        }
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.setRenderTarget(tmpTarget);
        renderer.render(scene, activeCam);
        renderer.setRenderTarget(null);

        if (useHalfFloat) {
          const buf = new Uint16Array(capW * capH * 4);
          renderer.readRenderTargetPixels(tmpTarget, 0, 0, capW, capH, buf);
          return encodeRadianceHdr(capW, capH, buf);
        } else {
          const byteBuf = new Uint8Array(capW * capH * 4);
          renderer.readRenderTargetPixels(tmpTarget, 0, 0, capW, capH, byteBuf);
          const floatBuf = new Float32Array(capW * capH * 4);
          for (let i = 0; i < byteBuf.length; i++) {
            floatBuf[i] = byteBuf[i] / 255.0;
          }
          return encodeRadianceHdr(capW, capH, floatBuf);
        }
      } catch {
        return null;
      } finally {
        renderer.setRenderTarget(null);
        renderer.toneMapping = prevTone;
        if (activeCam === perspCam) {
          perspCam.aspect = (container.clientWidth || width) / (container.clientHeight || height);
          perspCam.updateProjectionMatrix();
        }
        tmpTarget?.dispose();
        renderActiveFrame(1);
      }
    });

    // Real AR/VR-ready .glb export via GLTFExporter (Apple AR Quick Look / Android Scene Viewer / WebXR compatible)
    onRegisterGlbExportRef.current?.(async () => {
      try {
        const exporter = new GLTFExporter();
        const exportTarget = sceneSubjectRef.current === 'space-part-only' ? customHolder : scene;
        const result = await exporter.parseAsync(exportTarget, { binary: true });
        if (result instanceof ArrayBuffer) {
          return new Blob([result], { type: 'model/gltf-binary' });
        }
        return new Blob([JSON.stringify(result)], { type: 'model/gltf+json' });
      } catch {
        return null;
      }
    });

    // Capture support for Render Queue / Video (bounded by live GPU MAX_VIEWPORT_DIMS)
    onRegisterCaptureRef.current?.((w: number, h: number) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const maxVp = gl?.getParameter ? (gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array | number[]) : [4096, 4096];
        const capW = isSoftwareGl ? 1920 : Math.min(7680, maxVp?.[0] ?? 4096);
        const capH = isSoftwareGl ? 1080 : Math.min(4320, maxVp?.[1] ?? 4096);
        const prevW = renderer.domElement.width;
        const prevH = renderer.domElement.height;
        const prevPR = renderer.getPixelRatio();
        const targetW = Math.min(w, capW);
        const targetH = Math.min(h, capH);
        renderer.setPixelRatio(1);
        renderer.setSize(targetW, targetH, false);
        composer?.setSize(targetW, targetH);
        if (activeCam === perspCam) {
          perspCam.aspect = targetW / targetH;
          perspCam.updateProjectionMatrix();
        }
        renderActiveFrame(1);
        const url = renderer.domElement.toDataURL('image/png');
        renderer.setPixelRatio(prevPR);
        renderer.setSize(prevW / prevPR, prevH / prevPR, false);
        composer?.setSize(prevW / prevPR, prevH / prevPR);
        if (activeCam === perspCam) {
          perspCam.aspect = (container.clientWidth || width) / (container.clientHeight || height);
          perspCam.updateProjectionMatrix();
        }
        renderActiveFrame(1);
        return url;
      } catch {
        return null;
      }
    });

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let loopActive = false;
    let lastTime = performance.now();
    let crankDeg = 0;
    let flyPhase = 0;
    let flowTimeSec = 0;
    let lastTickEmit = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 16);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 60);
      }
    }

    function advanceMotion(dt: number) {
      const st = stateRef.current;
      if (cameraGoalRef.current.active) {
        const g = cameraGoalRef.current;
        perspCam.position.x = THREE.MathUtils.damp(perspCam.position.x, g.pos.x, 7.5, dt);
        perspCam.position.y = THREE.MathUtils.damp(perspCam.position.y, g.pos.y, 7.5, dt);
        perspCam.position.z = THREE.MathUtils.damp(perspCam.position.z, g.pos.z, 7.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, g.target.x, 7.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, g.target.y, 7.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, g.target.z, 7.5, dt);
        if (perspCam.position.distanceTo(g.pos) < 0.02) {
          perspCam.position.copy(g.pos);
          controls.target.copy(g.target);
          g.active = false;
        }
      }

      if (st.turntableAuto) {
        const offset = perspCam.position.clone().sub(controls.target);
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.65);
        perspCam.position.copy(controls.target).add(offset);
      }

      if (flyPlayingRef.current && flyWaypointsRef.current.length >= 2) {
        const wps = flyWaypointsRef.current;
        flyPhase = (flyPhase + dt * 0.22) % wps.length;
        const i0 = Math.floor(flyPhase);
        const i1 = (i0 + 1) % wps.length;
        const alpha = flyPhase - i0;
        const p0 = wps[i0];
        const p1 = wps[i1];
        perspCam.position.set(
          THREE.MathUtils.lerp(p0.pos[0], p1.pos[0], alpha),
          THREE.MathUtils.lerp(p0.pos[1], p1.pos[1], alpha),
          THREE.MathUtils.lerp(p0.pos[2], p1.pos[2], alpha),
        );
        controls.target.set(
          THREE.MathUtils.lerp(p0.target[0], p1.target[0], alpha),
          THREE.MathUtils.lerp(p0.target[1], p1.target[1], alpha),
          THREE.MathUtils.lerp(p0.target[2], p1.target[2], alpha),
        );
      }

      flowTimeSec += dt;
      if (assembly && st.runCyclePlaying) {
        const degPerSec = Math.min(720, Math.max(80, st.runCycleRpm * 0.22)) * st.slowMoFactor;
        crankDeg = (crankDeg + degPerSec * dt) % 720;
        const k = assembly.animateCycle(crankDeg, st.runCycleRpm);
        const now = performance.now();
        if (now - lastTickEmit > 90) {
          lastTickEmit = now;
          onKinematicsRef.current?.(k.crankAngleDeg, k.camAngleDeg);
        }
      }

      if (assembly && (showThermalFlowRef.current || showAirFuelFlowRef.current || viewModeRef.current === 'THERMAL')) {
        const resolvedSpec = resolveParametricEngine(activeEngineRef.current);
        const derivedSpec = computeEngineDerivedSpecs(resolvedSpec);
        const effRpm = st.runCyclePlaying ? st.runCycleRpm : simRpmRef.current;
        const effLoad = simLoadPctRef.current;
        const effDeg = st.runCyclePlaying ? crankDeg : (flowTimeSec * 240) % 720;
        const coolant = simulateCoolantCircuit({
          rpm: effRpm,
          loadPct: effLoad,
          displacementCid: derivedSpec.displacementCid,
          cylinders: resolvedSpec.cylinders,
          boostPsi: resolvedSpec.boostPsi,
          redlineRpm: resolvedSpec.redlineRpm,
          blockMaterial: resolvedSpec.blockMaterial,
        });
        const airFuel = simulateAirflowAndFuel({
          rpm: effRpm,
          crankAngleDeg: effDeg,
          displacementCid: derivedSpec.displacementCid,
          boostPsi: resolvedSpec.boostPsi,
          cylinders: resolvedSpec.cylinders,
          firingOrder: resolvedSpec.firingOrder,
          redlineRpm: resolvedSpec.redlineRpm,
        });
        const bearings = simulateBearingThermalAndOil({
          rpm: effRpm,
          loadPct: effLoad,
          displacementCid: derivedSpec.displacementCid,
          boostPsi: resolvedSpec.boostPsi,
          redlineRpm: resolvedSpec.redlineRpm,
          compressionRatio: resolvedSpec.compressionRatio,
        });
        assembly.updateFlowVisuals({
          showCoolantFlow: showThermalFlowRef.current || viewModeRef.current === 'THERMAL',
          showAirFuelFlow: showAirFuelFlowRef.current,
          showBearingHeat: showThermalFlowRef.current || viewModeRef.current === 'THERMAL' || viewModeRef.current === 'CUTAWAY / X-RAY',
          timeSec: flowTimeSec,
          rpm: effRpm,
          crankAngleDeg: effDeg,
          coolantFlowGpm: coolant.flowGpm,
          thermostatTempF: coolant.thermostatOutletF,
          hotspotTempF: coolant.exhaustPortTempF,
          airflowCfm: airFuel.airflowCfm,
          activeFiringCylinder: airFuel.activeFiringCylinder,
          mainBearingTempF: bearings.mainBearingTempF,
          rodBearingTempF: bearings.rodBearingTempF,
          camBearingTempF: bearings.camBearingTempF,
        });
      }
    }

    function requestRender() {
      if (disposed || loopActive) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) {
          renderBusy = false;
          return;
        }
        renderDirty = false;
        const done = () => {
          renderBusy = false;
          if (!disposed && (cameraGoalRef.current.active || renderDirty)) {
            requestRender();
          } else if (!disposed) {
            scheduleNextAccumSample();
          }
        };
        try {
          const now = performance.now();
          const dt = Math.min(0.05, (now - lastTime) / 1000);
          lastTime = now;
          advanceMotion(dt);
          controls.update();
          if (activeCam === orthoCam) {
            orthoCam.position.copy(perspCam.position);
            orthoCam.lookAt(controls.target);
          }
          renderActiveFrame(1);
        } finally {
          if (isSoftwareGl) afterDraw(done);
          else done();
        }
      });
    }
    requestRenderFnRef.current = requestRender;

    function tick() {
      if (disposed) return;
      const st = stateRef.current;
      const needFlows =
        showThermalFlowRef.current || showAirFuelFlowRef.current || viewModeRef.current === 'THERMAL';
      if (!st.runCyclePlaying && !st.turntableAuto && !flyPlayingRef.current && !needFlows) {
        loopActive = false;
        requestRender();
        return;
      }
      resetAccumulation();
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      advanceMotion(dt);
      controls.update();
      renderActiveFrame(1);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    function kickLoop() {
      if (disposed || loopActive) return;
      resetAccumulation();
      loopActive = true;
      lastTime = performance.now();
      if (isSoftwareGl) frameId = window.setTimeout(tick, 16);
      else frameId = requestAnimationFrame(tick);
    }
    kickLoopFnRef.current = kickLoop;

    const handleControlsChange = () => {
      resetAccumulation();
      requestRender();
    };
    controls.addEventListener('change', handleControlsChange);

    const handleResize = () => {
      if (!container || disposed) return;
      resetAccumulation();
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      perspCam.aspect = w / h;
      perspCam.updateProjectionMatrix();
      orthoCam.left = (-orthoSize * (w / h)) / 2;
      orthoCam.right = (orthoSize * (w / h)) / 2;
      orthoCam.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
      accumTargetA?.setSize(w, h);
      accumTargetB?.setSize(w, h);
      accumSampleTarget?.setSize(w, h);
      requestRender();
    };
    const obs = new ResizeObserver(handleResize);
    obs.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      clearTimeout(accumTimer);
      obs.disconnect();
      controls.removeEventListener('change', handleControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      dynLightObjs.forEach((l) => l.dispose?.());
      ssaoPass?.dispose();
      bloomPass?.dispose();
      bokehPass?.dispose();
      outputPass?.dispose();
      composer?.dispose();
      hdrRenderTarget?.dispose();
      accumTargetA?.dispose();
      accumTargetB?.dispose();
      accumSampleTarget?.dispose();
      accumQuadGeo?.dispose();
      accumBlendMat?.dispose();
      accumDisplayMat?.dispose();
      if (dynEnvTarget) dynEnvTarget.dispose();
      pmremGen.dispose();
      assembly?.dispose();
      clearUploaded3d();
      if (activePartTex) activePartTex.dispose();
      if (activeBackdropTex) activeBackdropTex.dispose();
      backdropGeo.dispose();
      backdropMat.dispose();
      customGeos.forEach((g) => g.dispose());
      customPartMat.dispose();
      customPartFeaMat.dispose();
      customPartCutawayMat.dispose();
      customPartThermalMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      bundle.dispose();
      onRegisterHdrExportRef.current?.(null);
      onRegisterGlbExportRef.current?.(null);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className={`flex items-center justify-center bg-[#090d12] text-slate-400 font-mono text-xs ${heightClass}`}>
        WebGL2 viewport unavailable — 3D Studio preview suspended.
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-sm border border-[#243244] bg-[#090d12] ${heightClass}`}
      onDragOver={(e) => {
        if (onDropMaterialOnPart) e.preventDefault();
      }}
      onDrop={(e) => {
        if (!onDropMaterialOnPart) return;
        e.preventDefault();
        const matId = e.dataTransfer.getData('text/polyforge-material');
        if (!matId) return;
        const hitPart = dropRaycastFnRef.current?.(e.clientX, e.clientY) ?? studioState.selectedPartId;
        onDropMaterialOnPart(hitPart, matId);
      }}
    >
      <div
        ref={mountRef}
        data-testid="polyforge-studio-canvas"
        className="w-full h-full"
      />
      {studioState.titleCardEnabled && studioState.titleCardText && (
        <div className="pointer-events-none absolute left-3 top-3 px-2.5 py-1 bg-[#0b1017]/90 border border-[#243244] rounded-sm font-mono text-[10px] text-slate-200">
          {studioState.titleCardText}
        </div>
      )}
      {clickFocusRef.current && (
        <div className="pointer-events-none absolute right-3 top-3 px-2.5 py-1 bg-amber-950/90 border border-amber-400/70 rounded-sm font-mono text-[10px] text-amber-200">
          CLICK-TO-FOCUS ACTIVE · Click any 3D part
        </div>
      )}
    </div>
  );
}
