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
import { detectSoftwareWebGL } from '../three/webglUtils';
import {
  configureShowroomLighting,
  initShowroomBundle,
} from '../three/showroomPbrRenderer';

export type StudioCameraPreset = 'FRONT' | 'TOP' | 'ISO' | 'DETAIL';

export interface CustomMaterialOverride {
  partId: string;
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  bump: boolean;
}

interface StudioModelerViewportProps {
  studioState: PolyForgeStudioState;
  solidSpecs: EvaluatedSolidSpecs;
  viewMode?: 'PBR' | 'CUTAWAY / X-RAY' | 'FEA STRESS' | 'THERMAL';
  cameraPreset?: StudioCameraPreset;
  presetTrigger?: number;
  customMatOverride?: CustomMaterialOverride | null;
  flythroughWaypoints?: Array<{ pos: [number, number, number]; target: [number, number, number] }>;
  flythroughPlaying?: boolean;
  clickToFocusMode?: boolean;
  onSelectPart?: (partId: string) => void;
  onDropMaterialOnPart?: (partId: string, materialId: string) => void;
  onKinematicsTick?: (crankDeg: number, camDeg: number) => void;
  onRegisterCapture?: (captureFn: (w: number, h: number) => string | null) => void;
  onRegisterCanvas?: (canvas: HTMLCanvasElement | null) => void;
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
  const scale = 1 / 12; // inches -> world units
  const w = Math.max(0.18, Math.min(2.6, specs.widthIn * scale * 2.2));
  const h = Math.max(0.18, Math.min(2.4, specs.heightIn * scale * 2.2));
  const d = Math.max(0.06, Math.min(1.4, specs.depthIn * scale * 2.2));
  const r = Math.min(Math.min(w, h) * 0.4, specs.filletRIn * scale * 2.2);

  // Specialized Aerospace geometries so Space Part Templates look unmistakable in 3D across Modeler, Render, Video, and Aerospace Studio
  if (templateId === 'tank-dome') {
    const rad = Math.max(w, h) * 0.48;
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = (i / 14) * (Math.PI * 0.5);
      pts.push(new THREE.Vector2(Math.max(rad * 0.16, Math.cos(t) * rad), Math.sin(t) * Math.max(d, rad * 0.72)));
    }
    const domeGeo = new THREE.LatheGeometry(pts, 28);
    geos.push(domeGeo);
    const domeMesh = new THREE.Mesh(domeGeo, mat);
    domeMesh.userData = { partId: 'custom-part' };
    domeMesh.castShadow = true;
    group.add(domeMesh);

    const neckGeo = new THREE.CylinderGeometry(rad * 0.22, rad * 0.26, d * 0.45, 20);
    geos.push(neckGeo);
    const neckMesh = new THREE.Mesh(neckGeo, mat);
    neckMesh.position.y = Math.max(d, rad * 0.72) + d * 0.12;
    neckMesh.userData = { partId: 'custom-part' };
    group.add(neckMesh);
    return { group, geos };
  }

  if (templateId === 'docking-flange' || templateId === 'pressure-vessel-fitting') {
    const outerR = Math.max(w, h) * 0.48;
    const innerR = Math.min(outerR * 0.72, Math.max(outerR * 0.35, specs.holeDiaIn * scale * 1.4));
    const ringShape = new THREE.Shape();
    ringShape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
    const innerHole = new THREE.Path();
    innerHole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
    ringShape.holes.push(innerHole);

    const boltCnt = Math.min(10, Math.max(4, specs.holeCount));
    const boltRingR = (outerR + innerR) * 0.52;
    const boltR = Math.max(0.014, (outerR - innerR) * 0.14);
    for (let b = 0; b < boltCnt; b++) {
      const ang = (b / boltCnt) * Math.PI * 2;
      const bp = new THREE.Path();
      bp.absarc(Math.cos(ang) * boltRingR, Math.sin(ang) * boltRingR, boltR, 0, Math.PI * 2, true);
      ringShape.holes.push(bp);
    }

    const ringGeo = new THREE.ExtrudeGeometry(ringShape, {
      depth: d * 0.75,
      bevelEnabled: true,
      bevelSize: 0.015,
      bevelThickness: 0.015,
      bevelSegments: 2,
    });
    ringGeo.center();
    geos.push(ringGeo);
    const ringMesh = new THREE.Mesh(ringGeo, mat);
    ringMesh.userData = { partId: 'custom-part' };
    ringMesh.castShadow = true;
    group.add(ringMesh);

    const sleeveGeo = new THREE.CylinderGeometry(innerR * 1.16, innerR * 1.18, d * 1.35, 24, 1, true);
    geos.push(sleeveGeo);
    const sleeveMesh = new THREE.Mesh(sleeveGeo, mat);
    sleeveMesh.rotation.x = Math.PI / 2;
    sleeveMesh.position.z = d * 0.42;
    sleeveMesh.userData = { partId: 'custom-part' };
    group.add(sleeveMesh);
    return { group, geos };
  }

  if (templateId === 'truss-node') {
    const coreGeo = new THREE.OctahedronGeometry(Math.min(w, h) * 0.36, 1);
    geos.push(coreGeo);
    const coreMesh = new THREE.Mesh(coreGeo, mat);
    coreMesh.userData = { partId: 'custom-part' };
    coreMesh.castShadow = true;
    group.add(coreMesh);

    const socketDirs: Array<[number, number, number]> = [
      [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0.65, 0.55, 0.55], [-0.65, 0.55, -0.55],
    ];
    const sockGeo = new THREE.CylinderGeometry(0.06, 0.075, Math.min(w, h) * 0.45, 14);
    geos.push(sockGeo);
    socketDirs.forEach((dir) => {
      const m = new THREE.Mesh(sockGeo, mat);
      const v = new THREE.Vector3(...dir).normalize();
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
      m.position.copy(v.multiplyScalar(Math.min(w, h) * 0.34));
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
    const holeR = Math.max(0.015, (specs.holeDiaIn * scale * 2.2) * 0.5);
    const yOff = count === 1 ? 0 : -hh * 0.65 + (i / Math.max(1, count - 1)) * (hh * 1.3);
    const hp = new THREE.Path();
    hp.absarc(hw * 0.68, yOff, holeR, 0, Math.PI * 2, true);
    shape.holes.push(hp);
  }

  const bevelSize = specs.chamferIn > 0 ? Math.min(0.04, specs.chamferIn * scale * 2.2) : Math.min(0.015, r * 0.25);
  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: bevelSize > 0.002,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
  });
  extrudeGeo.center();
  geos.push(extrudeGeo);

  const mainMesh = new THREE.Mesh(extrudeGeo, mat);
  mainMesh.userData = { partId: 'custom-part' };
  mainMesh.castShadow = true;
  mainMesh.receiveShadow = true;
  group.add(mainMesh);

  // Gusset / stiffening flange for Structural Bracket & Antenna Mount
  if (templateId === 'structural-bracket' || templateId === 'antenna-mount') {
    const legGeo = new THREE.BoxGeometry(w, d * 0.85, h * 0.72);
    geos.push(legGeo);
    const legMesh = new THREE.Mesh(legGeo, mat);
    legMesh.position.set(0, -hh + d * 0.42, h * 0.36);
    legMesh.userData = { partId: 'custom-part' };
    legMesh.castShadow = true;
    group.add(legMesh);

    const gussetGeo = new THREE.BoxGeometry(d * 0.7, h * 0.65, h * 0.55);
    geos.push(gussetGeo);
    const gussetMesh = new THREE.Mesh(gussetGeo, mat);
    gussetMesh.position.set(0, -hh * 0.22, h * 0.24);
    gussetMesh.userData = { partId: 'custom-part' };
    group.add(gussetMesh);
  }

  if (specs.isShelled) {
    const rimGeo = new THREE.BoxGeometry(w * 0.78, h * 0.78, d * 0.55);
    geos.push(rimGeo);
    const rimMesh = new THREE.Mesh(rimGeo, mat);
    rimMesh.position.z = d * 0.3;
    rimMesh.userData = { partId: 'custom-part' };
    group.add(rimMesh);
  }

  if (specs.hasRevolve || templateId === 'thrust-mount') {
    const boreR = Math.min(hw, hh) * 0.4;
    const revAngle = THREE.MathUtils.degToRad(Math.max(15, Math.min(360, specs.revolveAngleDeg || 360)));
    const pts = [
      new THREE.Vector2(boreR * 0.85, 0),
      new THREE.Vector2(boreR * 1.25, 0),
      new THREE.Vector2(boreR * 1.15, d * 1.4),
      new THREE.Vector2(boreR * 0.85, d * 1.4),
    ];
    const latheGeo = new THREE.LatheGeometry(pts, 24, 0, revAngle);
    geos.push(latheGeo);
    const latheMesh = new THREE.Mesh(latheGeo, mat);
    latheMesh.rotation.x = Math.PI / 2;
    latheMesh.position.z = d * 0.4;
    latheMesh.userData = { partId: 'custom-part' };
    group.add(latheMesh);
  }

  if (specs.hasCoil) {
    const turns = Math.max(2, Math.min(14, specs.coilTurns));
    const coilH = Math.max(0.18, turns * specs.coilPitchIn * scale * 2.0);
    const coilR = Math.max(0.08, specs.coilDiaIn * 0.5 * scale * 2.0);
    const pts: THREE.Vector3[] = [];
    const segs = Math.round(turns * 16);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ang = t * Math.PI * 2 * turns;
      pts.push(new THREE.Vector3(Math.cos(ang) * coilR, Math.sin(ang) * coilR, t * coilH + d * 0.55));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const coilGeo = new THREE.TubeGeometry(curve, segs, 0.02, 8, false);
    geos.push(coilGeo);
    const coilMesh = new THREE.Mesh(coilGeo, mat);
    coilMesh.userData = { partId: 'custom-part' };
    coilMesh.castShadow = true;
    group.add(coilMesh);
  }

  if (specs.bendAllowanceIn > 0) {
    const flLen = Math.max(0.12, specs.flangeLengthIn * scale * 2.2);
    const flGeo = new THREE.BoxGeometry(w, flLen, Math.max(0.03, d * 0.45));
    geos.push(flGeo);
    const flMesh = new THREE.Mesh(flGeo, mat);
    const rad = THREE.MathUtils.degToRad(specs.flangeAngleDeg);
    flMesh.position.set(0, -hh - Math.sin(rad) * flLen * 0.45, Math.cos(rad) * flLen * 0.45);
    flMesh.rotation.x = rad - Math.PI / 2;
    flMesh.userData = { partId: 'custom-part' };
    group.add(flMesh);
  }

  return { group, geos };
}

export function StudioModelerViewport({
  studioState,
  solidSpecs,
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
  onRegisterCanvas,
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
  const onRegisterCanvasRef = useRef(onRegisterCanvas);

  const syncSceneFnRef = useRef<(() => void) | null>(null);
  const rebuildCustomFnRef = useRef<(() => void) | null>(null);
  const rebuildHdriFnRef = useRef<(() => void) | null>(null);
  const requestRenderFnRef = useRef<(() => void) | null>(null);
  const kickLoopFnRef = useRef<(() => void) | null>(null);
  const dropRaycastFnRef = useRef<((clientX: number, clientY: number) => string | null) | null>(null);
  const cameraGoalRef = useRef<{ active: boolean; pos: THREE.Vector3; target: THREE.Vector3 }>({
    active: false,
    pos: new THREE.Vector3(...PRESET_VIEWS.ISO.pos),
    target: new THREE.Vector3(...PRESET_VIEWS.ISO.target),
  });

  stateRef.current = studioState;
  specsRef.current = solidSpecs;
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
  onRegisterCanvasRef.current = onRegisterCanvas;

  useEffect(() => {
    const pv = PRESET_VIEWS[cameraPreset];
    cameraGoalRef.current.pos.set(...pv.pos);
    cameraGoalRef.current.target.set(...pv.target);
    cameraGoalRef.current.active = true;
    requestRenderFnRef.current?.();
  }, [cameraPreset, presetTrigger]);

  useEffect(() => {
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
    rebuildHdriFnRef.current?.();
    requestRenderFnRef.current?.();
  }, [studioState.hdriEnv, studioState.sunTimeOfDay, hdrPinsSignature]);

  useEffect(() => {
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
        const softGeo = new THREE.PlaneGeometry(14, 10);
        const softMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(st.hdriEnv === 'Workshop' ? 0xffe4c4 : 0xfff8ef).multiplyScalar(
            st.hdriEnv === 'Workshop' ? 2.8 : 3.6,
          ),
          side: THREE.DoubleSide,
        });
        const softMesh = new THREE.Mesh(softGeo, softMat);
        softMesh.position.set(0, 11, 1.5);
        softMesh.lookAt(0, 1, 0);
        envScene.add(softMesh);
        envGeos.push(softGeo);
        envMats.push(softMat);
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
    let activeCam: THREE.Camera = perspCam;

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

    // Mount SBC 350 photorealistic engine assembly
    const assembly: BuiltEngineAssembly = buildEngineAssembly(scene, bundle, 'SBC 350', isSoftwareGl);

    // Store base positions for exploded view
    const basePartPositions = new WeakMap<THREE.Object3D, THREE.Vector3>();
    assembly.partEntries.forEach((pe) => {
      basePartPositions.set(pe.mesh, pe.mesh.position.clone());
    });

    // Build custom modeled parametric part positioned alongside the block on the studio bench
    const customPartMat = new THREE.MeshPhysicalMaterial({
      color: 0xeaf1f7,
      metalness: 0.96,
      roughness: 0.1,
      clearcoat: 0.75,
      envMapIntensity: 1.4,
    });
    const customHolder = new THREE.Group();
    customHolder.position.set(1.68, 1.15, 0.55);
    scene.add(customHolder);

    let customGeos: THREE.BufferGeometry[] = [];
    let customGroup: THREE.Group | null = null;
    const customClickable: THREE.Mesh[] = [];

    function rebuildCustomPart() {
      if (customGroup) {
        customHolder.remove(customGroup);
        customGeos.forEach((g) => g.dispose());
        customGeos = [];
        customClickable.length = 0;
      }
      const built = buildParametricPartGroup(
        specsRef.current,
        customPartMat,
        stateRef.current.activeSpacePartId,
      );
      customGroup = built.group;
      customGeos = built.geos;
      customGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          customClickable.push(obj as THREE.Mesh);
        }
      });
      customHolder.add(customGroup);
    }
    rebuildCustomPart();
    rebuildCustomFnRef.current = rebuildCustomPart;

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

      // Dynamic lights (real RectAreaLight for Area/Planar + Point/Spot)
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
        } else if (ld.type === 'Area' || ld.type === 'Planar') {
          const rectW = ld.type === 'Planar' ? 5.2 : 3.0;
          const rectH = ld.type === 'Planar' ? 3.2 : 2.0;
          const rect = new THREE.RectAreaLight(ld.color, ld.intensity * 3.2, rectW, rectH);
          rect.position.set(...ld.position);
          rect.lookAt(0, 1.35, 0.35);
          lightObj = rect;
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

      // View mode & material overrides + explode
      assembly.applyViewMode(vm, st.selectedPartId);
      const explodeT = st.explodeFactor / 100;
      const partStateMap = new Map(st.parts.map((p) => [p.id, p]));
      const manifoldJoint = st.joints.find((j) => j.id === 'jnt-manifold')?.value ?? 0;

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
            const targetColor = cm && cm.partId === pe.partId ? cm.color : mDef.color;
            const targetMetal = cm && cm.partId === pe.partId ? cm.metalness : mDef.metalness;
            const targetRough = cm && cm.partId === pe.partId ? cm.roughness : mDef.roughness;
            const targetClear = cm && cm.partId === pe.partId ? cm.clearcoat : mDef.clearcoat;
            // Apply custom override or selected Render Library material cleanly
            if (pState.materialId !== 'mat-chevy-orange' || (cm && cm.partId === pe.partId)) {
              pe.pbrMat.color.set(targetColor);
              pe.pbrMat.metalness = targetMetal;
              pe.pbrMat.roughness = targetRough;
              if ('clearcoat' in pe.pbrMat) {
                (pe.pbrMat as THREE.MeshPhysicalMaterial).clearcoat = targetClear;
              }
            }
            pe.pbrMat.transparent = pState.opacity < 0.99 || mDef.category === 'Glass';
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

      // Sync custom-part material & explode & opacity
      const customState = partStateMap.get('custom-part');
      customHolder.visible = customState ? customState.visible : true;
      customHolder.position.set(
        1.68 + 1.15 * explodeT + (customState?.positionOffset[0] ?? 0) * 0.1,
        1.15 + 0.55 * explodeT + (customState?.positionOffset[1] ?? 0) * 0.1,
        0.55 + 0.45 * explodeT + (customState?.positionOffset[2] ?? 0) * 0.1,
      );
      if (customState) {
        const mDef = matLookup.get(customState.materialId);
        const col = cm && cm.partId === 'custom-part' ? cm.color : mDef?.color ?? '#eaf1f7';
        const met = cm && cm.partId === 'custom-part' ? cm.metalness : mDef?.metalness ?? 0.95;
        const rgh = cm && cm.partId === 'custom-part' ? cm.roughness : mDef?.roughness ?? 0.12;
        const cc = cm && cm.partId === 'custom-part' ? cm.clearcoat : mDef?.clearcoat ?? 0.75;
        customPartMat.color.set(col);
        customPartMat.metalness = met;
        customPartMat.roughness = rgh;
        customPartMat.clearcoat = cc;
        customPartMat.transparent = customState.opacity < 0.99 || mDef?.category === 'Glass';
        customPartMat.opacity = mDef?.category === 'Glass' ? Math.min(0.45, customState.opacity) : customState.opacity;
        customPartMat.clippingPlanes = clipArr;
        customPartMat.needsUpdate = true;
      }

      // Apply crank angle from Joint slider when not running continuous cycle
      if (!st.runCyclePlaying) {
        const crankJ = st.joints.find((j) => j.id === 'jnt-crank')?.value ?? 0;
        assembly.animateCycle(crankJ, st.runCycleRpm);
      }

      const effRpm = st.runCyclePlaying ? st.runCycleRpm : simRpmRef.current;
      const effLoad = simLoadPctRef.current;
      const coolant = simulateCoolantCircuit({ rpm: effRpm, loadPct: effLoad });
      const airFuel = simulateAirflowAndFuel({ rpm: effRpm, crankAngleDeg: 0 });
      const bearings = simulateBearingThermalAndOil({ rpm: effRpm, loadPct: effLoad });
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
    syncSceneFnRef.current = syncAllStudioState;
    syncAllStudioState();

    // Raycasting for clicks & Drag-and-Drop material drops
    const raycaster = new THREE.Raycaster();
    const ptr = new THREE.Vector2();
    function hitPartAtClient(clientX: number, clientY: number): string | null {
      const rect = renderer.domElement.getBoundingClientRect();
      ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ptr, activeCam);
      const hits = raycaster.intersectObjects([...customClickable, ...assembly.clickableMeshes], false);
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

    // GPU Post-Processing EffectComposer (SSAOPass + UnrealBloomPass + BokehPass + OutputPass)
    // Skipped cleanly on software WebGL (SwiftShader) so headless verification stays fast & responsive.
    const composer = !isSoftwareGl ? new EffectComposer(renderer) : null;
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

    function renderActiveFrame() {
      if (composer && renderPass && ssaoPass && bloomPass && bokehPass && !isSoftwareGl) {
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
      } else {
        renderer.render(scene, activeCam);
      }
    }

    // Generate initial dynamic HDRI environment from studio state
    rebuildDynamicHdri();

    onRegisterCanvasRef.current?.(renderer.domElement);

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
        renderActiveFrame();
        const url = renderer.domElement.toDataURL('image/png');
        renderer.setPixelRatio(prevPR);
        renderer.setSize(prevW / prevPR, prevH / prevPR, false);
        composer?.setSize(prevW / prevPR, prevH / prevPR);
        if (activeCam === perspCam) {
          perspCam.aspect = (container.clientWidth || width) / (container.clientHeight || height);
          perspCam.updateProjectionMatrix();
        }
        renderActiveFrame();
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
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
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
      if (st.runCyclePlaying) {
        const degPerSec = Math.min(720, Math.max(80, st.runCycleRpm * 0.22)) * st.slowMoFactor;
        crankDeg = (crankDeg + degPerSec * dt) % 720;
        const k = assembly.animateCycle(crankDeg, st.runCycleRpm);
        const now = performance.now();
        if (now - lastTickEmit > 90) {
          lastTickEmit = now;
          onKinematicsRef.current?.(k.crankAngleDeg, k.camAngleDeg);
        }
      }

      if (showThermalFlowRef.current || showAirFuelFlowRef.current || viewModeRef.current === 'THERMAL') {
        const effRpm = st.runCyclePlaying ? st.runCycleRpm : simRpmRef.current;
        const effLoad = simLoadPctRef.current;
        const effDeg = st.runCyclePlaying ? crankDeg : (flowTimeSec * 240) % 720;
        const coolant = simulateCoolantCircuit({ rpm: effRpm, loadPct: effLoad });
        const airFuel = simulateAirflowAndFuel({ rpm: effRpm, crankAngleDeg: effDeg });
        const bearings = simulateBearingThermalAndOil({ rpm: effRpm, loadPct: effLoad });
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
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        advanceMotion(dt);
        controls.update();
        if (activeCam === orthoCam) {
          orthoCam.position.copy(perspCam.position);
          orthoCam.lookAt(controls.target);
        }
        renderActiveFrame();
        const done = () => {
          renderBusy = false;
          if (cameraGoalRef.current.active || renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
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
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      advanceMotion(dt);
      controls.update();
      renderActiveFrame();
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    function kickLoop() {
      if (disposed || loopActive) return;
      loopActive = true;
      lastTime = performance.now();
      if (isSoftwareGl) frameId = window.setTimeout(tick, 16);
      else frameId = requestAnimationFrame(tick);
    }
    kickLoopFnRef.current = kickLoop;

    controls.addEventListener('change', requestRender);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      perspCam.aspect = w / h;
      perspCam.updateProjectionMatrix();
      orthoCam.left = (-orthoSize * (w / h)) / 2;
      orthoCam.right = (orthoSize * (w / h)) / 2;
      orthoCam.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
      requestRender();
    };
    const obs = new ResizeObserver(handleResize);
    obs.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      obs.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      dynLightObjs.forEach((l) => l.dispose?.());
      ssaoPass?.dispose();
      bloomPass?.dispose();
      bokehPass?.dispose();
      outputPass?.dispose();
      composer?.dispose();
      if (dynEnvTarget) dynEnvTarget.dispose();
      pmremGen.dispose();
      assembly.dispose();
      customGeos.forEach((g) => g.dispose());
      customPartMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      bundle.dispose();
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
