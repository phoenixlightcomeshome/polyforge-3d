import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  CameraPreset,
  CAMLESS_HEAD_CALLOUTS,
  EngineViewMode,
} from '../../data/sbc350Data';
import { CrankKinematics } from '../../utils/engineMath';
import {
  simulateAirflowAndFuel,
  simulateBearingThermalAndOil,
  simulateCoolantCircuit,
} from '../../utils/engineThermalFlow';
import {
  buildEngineAssembly,
  BuiltEngineAssembly,
  SpatialSpecNode,
  SubPartSelectionInfo,
} from './engineAssemblyBuilder';
import {
  computeEngineDerivedSpecs,
  ParametricEngineSpec,
  resolveParametricEngine,
} from '../../data/parametricEngines';
import { FailureFaultMode, simulateWhatIfFault } from '../../utils/engineSimulation';
import { detectSoftwareWebGL } from './webglUtils';
import {
  configureShowroomLighting,
  initShowroomBundle,
  QualityTier,
} from './showroomPbrRenderer';

export interface MeasureReadout {
  hasPoints: boolean;
  pointCount: number;
  distanceIn: number;
  angleDeg: number;
}

export interface ProjectedCalloutPoint {
  id: string;
  itemNo: number;
  label: string;
  partId: string;
  specNote: string;
  material: string;
  sx: number;
  sy: number;
  visible: boolean;
}

export interface ProjectedSpatialNode extends SpatialSpecNode {
  sx: number;
  sy: number;
  visible: boolean;
}

export type StudioBackdropMode = 'dark' | 'white';

interface EngineBenchViewportProps {
  selectedEngineId: string | ParametricEngineSpec;
  viewMode: EngineViewMode;
  studioBg: StudioBackdropMode;
  quality: QualityTier;
  showCallouts: boolean;
  showSpatialSpecs?: boolean;
  cameraPreset: CameraPreset;
  presetTrigger: number;
  selectedPartId: string | null;
  onSelectPart: (partId: string | null) => void;
  onSelectSubPart?: (info: SubPartSelectionInfo | null) => void;
  runCycle: boolean;
  cycleRpm: number;
  showAirFuelFlow?: boolean;
  loadPct?: number;
  faultMode?: FailureFaultMode;
  explodedAmount?: number;
  assemblyVisiblePartIds?: string[] | null;
  assemblyActivePartId?: string | null;
  assemblyTargetPartId?: string | null;
  onKinematicsUpdate: (k: CrankKinematics) => void;
  measureActive: boolean;
  measureResetTrigger: number;
  onMeasureUpdate: (m: MeasureReadout) => void;
  onCalloutsProjected?: (pts: ProjectedCalloutPoint[]) => void;
  onSpatialNodesProjected?: (pts: ProjectedSpatialNode[]) => void;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  FRONT: { pos: [0, 1.95, 6.2], target: [0, 1.35, 0.35] },
  TOP: { pos: [0, 6.8, 0.35], target: [0, 1.3, 0.3] },
  ISO: { pos: [4.55, 3.15, 4.85], target: [0, 1.35, 0.35] },
};

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _projVec = new THREE.Vector3();

export function EngineBenchViewport({
  selectedEngineId,
  viewMode,
  studioBg,
  quality,
  showCallouts,
  showSpatialSpecs = false,
  cameraPreset,
  presetTrigger,
  selectedPartId,
  onSelectPart,
  onSelectSubPart,
  runCycle,
  cycleRpm,
  showAirFuelFlow = false,
  loadPct = 65,
  faultMode = 'Nominal',
  explodedAmount = 0,
  assemblyVisiblePartIds = null,
  assemblyActivePartId = null,
  assemblyTargetPartId = null,
  onKinematicsUpdate,
  measureActive,
  measureResetTrigger,
  onMeasureUpdate,
  onCalloutsProjected,
  onSpatialNodesProjected,
}: EngineBenchViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  const selectedEngineIdRef = useRef<string | ParametricEngineSpec>(selectedEngineId);
  const viewModeRef = useRef<EngineViewMode>(viewMode);
  const studioBgRef = useRef<StudioBackdropMode>(studioBg);
  const qualityRef = useRef<QualityTier>(quality);
  const showCalloutsRef = useRef<boolean>(showCallouts);
  const showSpatialSpecsRef = useRef<boolean>(showSpatialSpecs);
  const selectedPartRef = useRef<string | null>(selectedPartId);
  const runCycleRef = useRef<boolean>(runCycle);
  const cycleRpmRef = useRef<number>(cycleRpm);
  const showAirFuelFlowRef = useRef<boolean>(showAirFuelFlow);
  const loadPctRef = useRef<number>(loadPct);
  const faultModeRef = useRef<FailureFaultMode>(faultMode);
  const explodedAmountRef = useRef<number>(explodedAmount);
  const assemblyVisibleRef = useRef<string[] | null>(assemblyVisiblePartIds);
  const assemblyActiveRef = useRef<string | null>(assemblyActivePartId);
  const assemblyTargetRef = useRef<string | null>(assemblyTargetPartId);
  const measureActiveRef = useRef<boolean>(measureActive);
  const onSelectPartRef = useRef(onSelectPart);
  const onSelectSubPartRef = useRef(onSelectSubPart);
  const onKinematicsRef = useRef(onKinematicsUpdate);
  const onMeasureUpdateRef = useRef(onMeasureUpdate);
  const onCalloutsProjectedRef = useRef(onCalloutsProjected);
  const onSpatialNodesProjectedRef = useRef(onSpatialNodesProjected);

  const cameraGoalRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...CAMERA_PRESETS.ISO.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS.ISO.target),
  });

  const applyViewModeFnRef = useRef<(() => void) | null>(null);
  const applyStudioBgFnRef = useRef<(() => void) | null>(null);
  const rebuildEngineFnRef = useRef<((id: string | ParametricEngineSpec) => void) | null>(null);
  const requestRenderFnRef = useRef<(() => void) | null>(null);
  const kickLoopFnRef = useRef<(() => void) | null>(null);
  const syncMeasureFnRef = useRef<((reset?: boolean) => void) | null>(null);
  const projectCalloutsFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    onSelectPartRef.current = onSelectPart;
  }, [onSelectPart]);

  useEffect(() => {
    onSelectSubPartRef.current = onSelectSubPart;
  }, [onSelectSubPart]);

  useEffect(() => {
    onKinematicsRef.current = onKinematicsUpdate;
  }, [onKinematicsUpdate]);

  useEffect(() => {
    onMeasureUpdateRef.current = onMeasureUpdate;
  }, [onMeasureUpdate]);

  useEffect(() => {
    onCalloutsProjectedRef.current = onCalloutsProjected;
  }, [onCalloutsProjected]);

  useEffect(() => {
    onSpatialNodesProjectedRef.current = onSpatialNodesProjected;
  }, [onSpatialNodesProjected]);

  useEffect(() => {
    selectedEngineIdRef.current = selectedEngineId;
    rebuildEngineFnRef.current?.(selectedEngineId);
    requestRenderFnRef.current?.();
  }, [selectedEngineId]);

  useEffect(() => {
    viewModeRef.current = viewMode;
    selectedPartRef.current = selectedPartId;
    explodedAmountRef.current = explodedAmount;
    assemblyVisibleRef.current = assemblyVisiblePartIds;
    assemblyActiveRef.current = assemblyActivePartId;
    assemblyTargetRef.current = assemblyTargetPartId;
    applyViewModeFnRef.current?.();
    if (viewMode === 'THERMAL') {
      kickLoopFnRef.current?.();
    } else {
      requestRenderFnRef.current?.();
    }
  }, [
    viewMode,
    selectedPartId,
    explodedAmount,
    assemblyVisiblePartIds,
    assemblyActivePartId,
    assemblyTargetPartId,
  ]);

  useEffect(() => {
    studioBgRef.current = studioBg;
    applyStudioBgFnRef.current?.();
    requestRenderFnRef.current?.();
  }, [studioBg]);

  useEffect(() => {
    qualityRef.current = quality;
    requestRenderFnRef.current?.();
  }, [quality]);

  useEffect(() => {
    showCalloutsRef.current = showCallouts;
    showSpatialSpecsRef.current = showSpatialSpecs;
    if (showCallouts || showSpatialSpecs) {
      projectCalloutsFnRef.current?.();
    }
    requestRenderFnRef.current?.();
  }, [showCallouts, showSpatialSpecs]);

  useEffect(() => {
    const preset = CAMERA_PRESETS[cameraPreset];
    cameraGoalRef.current.pos.set(...preset.pos);
    cameraGoalRef.current.target.set(...preset.target);
    cameraGoalRef.current.active = true;
    requestRenderFnRef.current?.();
  }, [cameraPreset, presetTrigger]);

  useEffect(() => {
    runCycleRef.current = runCycle;
    cycleRpmRef.current = cycleRpm;
    showAirFuelFlowRef.current = showAirFuelFlow;
    loadPctRef.current = loadPct;
    faultModeRef.current = faultMode;
    if (runCycle || showAirFuelFlow || viewModeRef.current === 'THERMAL') {
      kickLoopFnRef.current?.();
    } else {
      requestRenderFnRef.current?.();
    }
  }, [runCycle, cycleRpm, showAirFuelFlow, loadPct, faultMode]);

  useEffect(() => {
    measureActiveRef.current = measureActive;
    syncMeasureFnRef.current?.(false);
    requestRenderFnRef.current?.();
  }, [measureActive]);

  useEffect(() => {
    if (measureResetTrigger > 0) {
      syncMeasureFnRef.current?.(true);
      requestRenderFnRef.current?.();
    }
  }, [measureResetTrigger]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const bundle = initShowroomBundle(renderer);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090e14);
    scene.fog = new THREE.FogExp2(0x090e14, 0.028);
    scene.environment = bundle.envTex;
    configureShowroomLighting(scene, isSoftwareGl);

    // Photographic 35mm portrait telephoto lens feel
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 80);
    camera.position.set(...CAMERA_PRESETS.ISO.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.ISO.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.4;
    controls.maxDistance = 13.0;
    controls.maxPolarAngle = Math.PI * 0.49;

    controls.addEventListener('start', () => {
      cameraGoalRef.current.active = false;
    });

    // Optional GPU-only High Quality Post-Processing (SSAO crevice contact shading + ACES OutputPass)
    let composer: EffectComposer | null = null;
    let ssaoPass: SSAOPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      const renderPass = new RenderPass(scene, camera);
      composer.addPass(renderPass);
      ssaoPass = new SSAOPass(scene, camera, width, height);
      ssaoPass.kernelRadius = 0.28;
      ssaoPass.minDistance = 0.002;
      ssaoPass.maxDistance = 0.09;
      composer.addPass(ssaoPass);
      const outputPass = new OutputPass();
      composer.addPass(outputPass);
    }

    // Studio / CAD bench floor
    const floorGeo = new THREE.PlaneGeometry(28, 28);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bundle.darkBench,
      roughness: 0.85,
      metalness: 0.1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    // Radial soft contact shadow directly beneath engine cradle
    const contactShadowGeo = new THREE.PlaneGeometry(6.2, 6.2);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: bundle.contactShadow,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.014, 0.25);
    scene.add(contactShadow);

    function applyStudioBackdrop() {
      const isWhite = studioBgRef.current === 'white';
      const bgHex = isWhite ? 0xf3f6fa : 0x090e14;
      scene.background = new THREE.Color(bgHex);
      scene.fog = new THREE.FogExp2(bgHex, isWhite ? 0.015 : 0.028);
      floorMat.map = isWhite ? bundle.whiteStudio : bundle.darkBench;
      floorMat.needsUpdate = true;
      contactShadowMat.opacity = isWhite ? 0.44 : 0.78;
    }
    applyStudioBgFnRef.current = () => {
      applyStudioBackdrop();
      controls.update();
      drawFrame();
    };
    applyStudioBackdrop();

    // Test cradle stand rails
    const standGroup = new THREE.Group();
    const standMat = new THREE.MeshStandardMaterial({
      color: 0x1c2635,
      roughness: 0.48,
      metalness: 0.78,
    });
    const railGeo = new THREE.BoxGeometry(0.11, 0.1, 3.85);
    const leftRail = new THREE.Mesh(railGeo, standMat);
    leftRail.position.set(-0.74, 0.07, 0.48);
    const rightRail = new THREE.Mesh(railGeo, standMat);
    rightRail.position.set(0.74, 0.07, 0.48);
    const crossGeo = new THREE.BoxGeometry(1.59, 0.09, 0.13);
    const frontCross = new THREE.Mesh(crossGeo, standMat);
    frontCross.position.set(0, 0.07, 2.34);
    const rearCross = new THREE.Mesh(crossGeo, standMat);
    rearCross.position.set(0, 0.07, -1.35);
    const mountPostGeo = new THREE.CylinderGeometry(0.055, 0.075, 0.46, 12);
    [
      [-0.68, 0.3, 0.85],
      [0.68, 0.3, 0.85],
      [-0.68, 0.3, -0.85],
      [0.68, 0.3, -0.85],
    ].forEach(([px, py, pz]) => {
      const post = new THREE.Mesh(mountPostGeo, standMat);
      post.position.set(px, py, pz);
      standGroup.add(post);
    });
    standGroup.add(leftRail, rightRail, frontCross, rearCross);
    scene.add(standGroup);

    const disposableGeometries: THREE.BufferGeometry[] = [
      floorGeo,
      contactShadowGeo,
      railGeo,
      crossGeo,
      mountPostGeo,
    ];
    const disposableMaterials: THREE.Material[] = [floorMat, contactShadowMat, standMat];

    let currentAssembly: BuiltEngineAssembly | null = null;
    let crankAngleDeg = 0;
    let flowTimeSec = 0;

    function syncFlows() {
      if (!currentAssembly) return;
      const rpm = cycleRpmRef.current;
      const load = loadPctRef.current;
      const effDeg = runCycleRef.current ? crankAngleDeg : (flowTimeSec * 240) % 720;
      const resolvedSpec = resolveParametricEngine(selectedEngineIdRef.current);
      const derivedSpec = computeEngineDerivedSpecs(resolvedSpec);
      const coolant = simulateCoolantCircuit({
        rpm,
        loadPct: load,
        displacementCid: derivedSpec.displacementCid,
        cylinders: resolvedSpec.cylinders,
        boostPsi: resolvedSpec.boostPsi,
        redlineRpm: resolvedSpec.redlineRpm,
        blockMaterial: resolvedSpec.blockMaterial,
      });
      const airFuel = simulateAirflowAndFuel({
        rpm,
        crankAngleDeg: effDeg,
        displacementCid: derivedSpec.displacementCid,
        boostPsi: resolvedSpec.boostPsi,
        cylinders: resolvedSpec.cylinders,
        firingOrder: resolvedSpec.firingOrder,
        redlineRpm: resolvedSpec.redlineRpm,
      });
      const bearings = simulateBearingThermalAndOil({
        rpm,
        loadPct: load,
        displacementCid: derivedSpec.displacementCid,
        boostPsi: resolvedSpec.boostPsi,
        redlineRpm: resolvedSpec.redlineRpm,
        compressionRatio: resolvedSpec.compressionRatio,
      });
      const faultOut = simulateWhatIfFault(faultModeRef.current, { rpm, loadPct: load });
      const useFault = faultModeRef.current !== 'Nominal';

      currentAssembly.updateFlowVisuals({
        showCoolantFlow: viewModeRef.current === 'THERMAL',
        showAirFuelFlow: showAirFuelFlowRef.current,
        showBearingHeat: viewModeRef.current === 'THERMAL' || viewModeRef.current === 'CUTAWAY / X-RAY',
        timeSec: flowTimeSec,
        rpm,
        crankAngleDeg: effDeg,
        coolantFlowGpm: useFault ? faultOut.coolantFlowGpm : coolant.flowGpm,
        thermostatTempF: useFault ? faultOut.coolantF : coolant.thermostatOutletF,
        hotspotTempF: useFault ? faultOut.hotspotTempF : coolant.exhaustPortTempF,
        airflowCfm: airFuel.airflowCfm,
        activeFiringCylinder: airFuel.activeFiringCylinder,
        mainBearingTempF: useFault ? faultOut.mainBearingTempF : bearings.mainBearingTempF,
        rodBearingTempF: useFault ? faultOut.rodBearingTempF : bearings.rodBearingTempF,
        camBearingTempF: useFault ? faultOut.camBearingTempF : bearings.camBearingTempF,
        egtF: faultOut.egtF,
        ectF: faultOut.ectF,
        faultActive: useFault,
      });
    }

    function getAssemblyViewOpts() {
      return {
        explodedAmount: explodedAmountRef.current,
        assemblyVisiblePartIds: assemblyVisibleRef.current,
        assemblyActivePartId: assemblyActiveRef.current,
        assemblyTargetPartId: assemblyTargetRef.current,
      };
    }

    function mountEngine(id: string | ParametricEngineSpec) {
      if (currentAssembly) {
        currentAssembly.dispose();
        currentAssembly = null;
      }
      currentAssembly = buildEngineAssembly(scene, bundle, id, isSoftwareGl);
      currentAssembly.applyViewMode(viewModeRef.current, selectedPartRef.current, getAssemblyViewOpts());
      const k = currentAssembly.animateCycle(crankAngleDeg, cycleRpmRef.current);
      syncFlows();
      onKinematicsRef.current(k);
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      controls.update();
      drawFrame();
    }

    rebuildEngineFnRef.current = mountEngine;

    applyViewModeFnRef.current = () => {
      currentAssembly?.applyViewMode(viewModeRef.current, selectedPartRef.current, getAssemblyViewOpts());
      syncFlows();
      controls.update();
      drawFrame();
    };

    // 3D Measure Tool overlays
    const INCHES_PER_WORLD_UNIT = 24.0 / 2.26;
    const measureGroup = new THREE.Group();
    measureGroup.visible = measureActiveRef.current;
    scene.add(measureGroup);

    const markerGeo = new THREE.SphereGeometry(0.045, 14, 14);
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, depthTest: false });
    const marker1 = new THREE.Mesh(markerGeo, markerMat);
    const marker2 = new THREE.Mesh(markerGeo, markerMat);
    marker1.renderOrder = 12;
    marker2.renderOrder = 12;
    measureGroup.add(marker1, marker2);

    const linePositions = new Float32Array(6);
    const measureLineGeo = new THREE.BufferGeometry();
    measureLineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    const measureLineMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, depthTest: false });
    const measureLine = new THREE.Line(measureLineGeo, measureLineMat);
    measureLine.renderOrder = 11;
    measureGroup.add(measureLine);

    disposableGeometries.push(markerGeo, measureLineGeo);
    disposableMaterials.push(markerMat, measureLineMat);

    let measureP1: THREE.Vector3 | null = new THREE.Vector3(-0.56, 1.38, -1.13);
    let measureP2: THREE.Vector3 | null = new THREE.Vector3(-0.56, 1.38, 1.13);

    function updateMeasureVisualsAndEmit() {
      measureGroup.visible = measureActiveRef.current;
      if (measureP1) {
        marker1.visible = true;
        marker1.position.copy(measureP1);
      } else {
        marker1.visible = false;
      }

      if (measureP1 && measureP2) {
        marker2.visible = true;
        marker2.position.copy(measureP2);
        measureLine.visible = true;
        const posAttr = measureLineGeo.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, measureP1.x, measureP1.y, measureP1.z);
        posAttr.setXYZ(1, measureP2.x, measureP2.y, measureP2.z);
        posAttr.needsUpdate = true;
        measureLineGeo.computeBoundingSphere();

        const dx = measureP2.x - measureP1.x;
        const dy = measureP2.y - measureP1.y;
        const dz = measureP2.z - measureP1.z;
        const worldDist = Math.hypot(dx, dy, dz);
        const distanceIn = Number((worldDist * INCHES_PER_WORLD_UNIT).toFixed(2));
        const horizDist = Math.hypot(dx, dz);
        const angleDeg =
          worldDist > 1e-5
            ? Number(Math.abs(THREE.MathUtils.radToDeg(Math.atan2(dy, horizDist))).toFixed(1))
            : 0;

        onMeasureUpdateRef.current({
          hasPoints: true,
          pointCount: 2,
          distanceIn,
          angleDeg,
        });
      } else {
        marker2.visible = false;
        measureLine.visible = false;
        onMeasureUpdateRef.current({
          hasPoints: false,
          pointCount: measureP1 ? 1 : 0,
          distanceIn: 0,
          angleDeg: 0,
        });
      }
    }

    syncMeasureFnRef.current = (reset?: boolean) => {
      if (reset) {
        measureP1 = null;
        measureP2 = null;
      } else if (measureActiveRef.current && !measureP1 && !measureP2) {
        measureP1 = new THREE.Vector3(-0.56, 1.38, -1.13);
        measureP2 = new THREE.Vector3(-0.56, 1.38, 1.13);
      }
      updateMeasureVisualsAndEmit();
    };
    updateMeasureVisualsAndEmit();

    function projectCalloutAnchors() {
      if (!container) return;
      camera.updateMatrixWorld();
      const w = container.clientWidth || width;
      const h = container.clientHeight || height;
      const scale = currentAssembly?.profile.scaleFactor ?? 1;

      if (showCalloutsRef.current && onCalloutsProjectedRef.current) {
        const projected: ProjectedCalloutPoint[] = CAMLESS_HEAD_CALLOUTS.map((co) => {
          _projVec.set(co.worldPos[0] * scale, co.worldPos[1] * scale, co.worldPos[2] * scale);
          _projVec.project(camera);
          const sx = (_projVec.x * 0.5 + 0.5) * w;
          const sy = (-_projVec.y * 0.5 + 0.5) * h;
          const visible = _projVec.z >= -1 && _projVec.z <= 1;
          return {
            id: co.id,
            itemNo: co.itemNo,
            label: co.label,
            partId: co.partId,
            specNote: co.specNote,
            material: co.material,
            sx,
            sy,
            visible,
          };
        });
        onCalloutsProjectedRef.current(projected);
      }

      if (showSpatialSpecsRef.current && onSpatialNodesProjectedRef.current && currentAssembly) {
        const projectedNodes: ProjectedSpatialNode[] = currentAssembly.spatialNodes.map((node) => {
          _projVec.set(node.worldPos[0], node.worldPos[1], node.worldPos[2]);
          _projVec.project(camera);
          return {
            ...node,
            sx: (_projVec.x * 0.5 + 0.5) * w,
            sy: (-_projVec.y * 0.5 + 0.5) * h,
            visible: _projVec.z >= -1 && _projVec.z <= 1,
          };
        });
        onSpatialNodesProjectedRef.current(projectedNodes);
      }
    }
    projectCalloutsFnRef.current = projectCalloutAnchors;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownX = 0;
    let pointerDownY = 0;

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!currentAssembly) return;
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(currentAssembly.clickableMeshes, false);

      if (measureActiveRef.current) {
        if (hits.length > 0) {
          const hitPt = hits[0].point.clone();
          if (!measureP1 || (measureP1 && measureP2)) {
            measureP1 = hitPt;
            measureP2 = null;
          } else {
            measureP2 = hitPt;
          }
          updateMeasureVisualsAndEmit();
          requestRenderFnRef.current?.();
        }
        return;
      }

      if (hits.length > 0) {
        const ud = hits[0].object.userData;
        const hitPart = ud.partId as string | undefined;
        onSelectPartRef.current(hitPart ?? null);
        if (onSelectSubPartRef.current && hitPart) {
          onSelectSubPartRef.current({
            partId: hitPart,
            subPartLabel: String(ud.subPartLabel ?? hitPart),
            subPartMaterial: String(ud.subPartMaterial ?? ''),
            subPartDimensions: String(ud.subPartDimensions ?? ''),
            subPartNote: String(ud.subPartNote ?? ''),
          });
        }
      } else {
        onSelectPartRef.current(null);
        onSelectSubPartRef.current?.(null);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let loopActive = false;
    let lastTime = performance.now();
    let lastHudEmit = 0;

    function drawFrame() {
      const useComposer =
        !isSoftwareGl &&
        composer !== null &&
        qualityRef.current === 'high' &&
        (viewModeRef.current === 'PBR' ||
          viewModeRef.current === 'FEA STRESS' ||
          viewModeRef.current === 'THERMAL');
      if (useComposer && composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
      if (showCalloutsRef.current || showSpatialSpecsRef.current) {
        projectCalloutAnchors();
      }
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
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

    function advanceCameraPreset(dt: number): boolean {
      if (!cameraGoalRef.current.active) return false;
      const goal = cameraGoalRef.current;
      _camTargetPos.copy(goal.pos);
      _camTargetLook.copy(goal.target);
      const lambda = 7.5;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, lambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, lambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, lambda, dt);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _camTargetLook.x, lambda, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _camTargetLook.y, lambda, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _camTargetLook.z, lambda, dt);
      if (
        camera.position.distanceTo(_camTargetPos) < 0.02 &&
        controls.target.distanceTo(_camTargetLook) < 0.02
      ) {
        camera.position.copy(_camTargetPos);
        controls.target.copy(_camTargetLook);
        goal.active = false;
        return false;
      }
      return true;
    }

    function advanceEngineKinematics(dt: number) {
      if (!currentAssembly) return;
      flowTimeSec += dt;
      if (runCycleRef.current) {
        const visualDegPerSec = Math.min(720, Math.max(90, cycleRpmRef.current * 0.22));
        crankAngleDeg = (crankAngleDeg + visualDegPerSec * dt) % 720;
        const k = currentAssembly.animateCycle(crankAngleDeg, cycleRpmRef.current);

        const now = performance.now();
        if (now - lastHudEmit >= 80) {
          lastHudEmit = now;
          onKinematicsRef.current(k);
        }
      }
      syncFlows();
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
        const moving = advanceCameraPreset(dt);
        syncFlows();
        controls.update();
        drawFrame();
        const done = () => {
          renderBusy = false;
          if (moving || renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }
    requestRenderFnRef.current = requestRender;

    function tick() {
      if (disposed) return;
      const needContinuous =
        runCycleRef.current || showAirFuelFlowRef.current || viewModeRef.current === 'THERMAL';
      if (!needContinuous) {
        loopActive = false;
        requestRender();
        return;
      }
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      advanceCameraPreset(dt);
      advanceEngineKinematics(dt);
      controls.update();
      drawFrame();
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    function kickLoop() {
      if (disposed || loopActive) return;
      loopActive = true;
      lastTime = performance.now();
      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 16);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }
    kickLoopFnRef.current = kickLoop;

    controls.addEventListener('change', requestRender);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
      ssaoPass?.setSize(w, h);
      requestRender();
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    mountEngine(selectedEngineIdRef.current);
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      currentAssembly?.dispose();
      composer?.dispose();
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      bundle.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b1017] text-slate-400 font-mono text-xs">
        WebGL viewport unavailable — 3D engine geometry suspended.
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      data-testid="sbc350-canvas-mount"
      className="relative h-full w-full overflow-hidden"
    />
  );
}
