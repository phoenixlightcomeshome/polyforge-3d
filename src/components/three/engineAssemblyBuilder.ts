import * as THREE from 'three';
import {
  ENGINE_3D_PROFILES,
  Engine3dProfile,
  EngineViewMode,
} from '../../data/sbc350Data';
import { calculateCrankKinematics, CrankKinematics } from '../../utils/engineMath';
import { SBC_FIRING_ORDER } from '../../utils/engineThermalFlow';
import { applyFeaStressColors } from './webglUtils';
import {
  createPbrMaterial,
  PbrMaterialKind,
  ShowroomTextureBundle,
} from './showroomPbrRenderer';

export interface SubPartSelectionInfo {
  partId: string;
  subPartLabel: string;
  subPartMaterial: string;
  subPartDimensions: string;
  subPartNote: string;
}

export interface PartMeshEntry {
  partId: string;
  mesh: THREE.Mesh;
  basePosition: THREE.Vector3;
  explodeVec: THREE.Vector3;
  isShell: boolean;
  isInternal: boolean;
  pbrMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  cutawayMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  feaMat: THREE.MeshStandardMaterial;
  thermalMat: THREE.MeshStandardMaterial;
  gdtMat: THREE.MeshPhysicalMaterial;
  edgeOverlay: THREE.LineSegments;
}

export interface FlowVisualOptions {
  showCoolantFlow: boolean;
  showAirFuelFlow: boolean;
  showBearingHeat: boolean;
  timeSec: number;
  rpm: number;
  crankAngleDeg: number;
  coolantFlowGpm: number;
  thermostatTempF: number;
  hotspotTempF: number;
  airflowCfm: number;
  activeFiringCylinder: number;
  mainBearingTempF: number;
  rodBearingTempF: number;
  camBearingTempF: number;
  egtF?: number;
  ectF?: number;
  faultActive?: boolean;
}

interface AnimatedPistonLink {
  cylinderIndex: number;
  cylinderNumber: number;
  bankSide: -1 | 1;
  bankAngleRad: number;
  phaseOffsetDeg: number;
  zPos: number;
  pistonGroup: THREE.Group;
  rodGroup: THREE.Group;
}

interface AnimatedValveLink {
  bankSide: -1 | 1;
  isIntake: boolean;
  cylinderNumber: number;
  phaseOffsetDeg: number;
  valveStem: THREE.Mesh;
  baseStemPos: THREE.Vector3;
}

interface AnimatedSolenoidLink {
  cylinderNumber: number;
  isIntake: boolean;
  phaseOffsetDeg: number;
  plungerMesh: THREE.Mesh;
  springMesh: THREE.Mesh;
  pulseCollar: THREE.Mesh;
  basePlungerY: number;
}

interface BearingThermalHandle {
  type: 'main' | 'rod' | 'cam';
  thermalMat: THREE.MeshStandardMaterial;
}

interface CoolantParticleNode {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  curve: THREE.CatmullRomCurve3;
  phase: number;
  hotShift: number;
}

interface AirflowParticleNode {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  curve: THREE.CatmullRomCurve3;
  phase: number;
}

interface FuelSprayNode {
  cylinderNumber: number;
  phaseOffsetDeg: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

export interface AssemblyViewOptions {
  explodedAmount?: number;
  assemblyVisiblePartIds?: string[] | null;
  assemblyActivePartId?: string | null;
  assemblyTargetPartId?: string | null;
}

export interface BuiltEngineAssembly {
  profile: Engine3dProfile;
  engineGroup: THREE.Group;
  partEntries: PartMeshEntry[];
  clickableMeshes: THREE.Mesh[];
  applyViewMode: (
    viewMode: EngineViewMode,
    selectedPartId: string | null,
    assemblyOpts?: AssemblyViewOptions,
  ) => void;
  animateCycle: (crankAngleDeg: number, rpm: number) => CrankKinematics;
  updateFlowVisuals: (opts: FlowVisualOptions) => void;
  dispose: () => void;
}

function getCylinderPhaseOffsetDeg(cylNum: number): number {
  const slot = SBC_FIRING_ORDER.indexOf(cylNum as (typeof SBC_FIRING_ORDER)[number]);
  const validSlot = slot >= 0 ? slot : 0;
  return (720 - validSlot * 90) % 720;
}

function tempFToColor(tempF: number, minF = 165, maxF = 290): THREE.Color {
  const t = THREE.MathUtils.clamp((tempF - minF) / Math.max(1, maxF - minF), 0, 1);
  if (t < 0.35) {
    return new THREE.Color(0x0ea5e9).lerp(new THREE.Color(0x22c55e), t / 0.35);
  }
  if (t < 0.7) {
    return new THREE.Color(0x22c55e).lerp(new THREE.Color(0xf59e0b), (t - 0.35) / 0.35);
  }
  return new THREE.Color(0xf59e0b).lerp(new THREE.Color(0xef4444), (t - 0.7) / 0.3);
}

function applyHeadSpatialThermalColors(
  geometry: THREE.BufferGeometry,
  bankSide: -1 | 1,
): void {
  const posAttr = geometry.getAttribute('position');
  if (!posAttr) return;
  const count = posAttr.count;
  const colors = new Float32Array(count * 3);
  const cHotExhaust = new THREE.Color(0xef4444); // chamber / exhaust port edge
  const cMidWarm = new THREE.Color(0xf59e0b);
  const cCoolIntake = new THREE.Color(0x22c55e); // cooler inner intake / thermostat zone
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    // Exhaust face is +bankSide in local head coordinates; bottom chamber floor is negative Y
    const exhaustBias = THREE.MathUtils.clamp((vx * bankSide + 0.34) / 0.68, 0, 1);
    const chamberBias = THREE.MathUtils.clamp((0.16 - vy) / 0.32, 0, 1);
    const heat = THREE.MathUtils.clamp(exhaustBias * 0.58 + chamberBias * 0.42, 0, 1);
    if (heat < 0.5) {
      tmp.copy(cCoolIntake).lerp(cMidWarm, heat * 2);
    } else {
      tmp.copy(cMidWarm).lerp(cHotExhaust, (heat - 0.5) * 2);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function createHelicalSpringGeometry(
  radius = 0.062,
  height = 0.19,
  turns = 4.0,
  tubeRadius = 0.011,
  tubularSegments = 36,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const angle = t * Math.PI * 2 * turns;
    pts.push(new THREE.Vector3(Math.cos(angle) * radius, t * height, Math.sin(angle) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, tubularSegments, tubeRadius, 7, false);
}

function createTimingCoverGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, -0.1, 0.36, Math.PI * 1.05, Math.PI * 1.95, false);
  shape.quadraticCurveTo(0.42, 0.16, 0.25, 0.36);
  shape.absarc(0, 0.34, 0.24, 0, Math.PI, false);
  shape.quadraticCurveTo(-0.42, 0.16, -0.355, -0.15);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 20,
  });
  geo.center();
  return geo;
}

function createBlowerCaseGeometry(length = 1.46): THREE.ExtrudeGeometry {
  // Twin-lobe rounded Roots 6-71 cross-section extruded along Z
  const shape = new THREE.Shape();
  const w = 0.35;
  const h = 0.21;
  shape.moveTo(-w * 0.72, -h);
  shape.lineTo(w * 0.72, -h);
  shape.quadraticCurveTo(w * 1.06, -h, w * 1.04, -0.02);
  shape.quadraticCurveTo(w * 1.06, h, w * 0.68, h);
  shape.lineTo(-w * 0.68, h);
  shape.quadraticCurveTo(-w * 1.06, h, -w * 1.04, -0.02);
  shape.quadraticCurveTo(-w * 1.06, -h, -w * 0.72, -h);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geo.center();
  return geo;
}

function createBugcatcherScoopGeometry(width = 0.56, length = 0.62): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hw = width * 0.5;
  shape.moveTo(-hw * 0.85, -0.11);
  shape.lineTo(hw * 0.85, -0.11);
  shape.quadraticCurveTo(hw * 1.05, -0.11, hw, 0.03);
  shape.quadraticCurveTo(hw * 0.96, 0.15, 0, 0.155);
  shape.quadraticCurveTo(-hw * 0.96, 0.15, -hw, 0.03);
  shape.quadraticCurveTo(-hw * 1.05, -0.11, -hw * 0.85, -0.11);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.016,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.center();
  return geo;
}

export function buildEngineAssembly(
  scene: THREE.Scene,
  bundle: ShowroomTextureBundle,
  engineId: string,
  isSoftwareGl: boolean,
): BuiltEngineAssembly {
  const profile: Engine3dProfile =
    ENGINE_3D_PROFILES[engineId] ?? ENGINE_3D_PROFILES['SBC 350'];

  const isBoxer = profile.layout === 'flat-4-boxer';
  const isBbc = profile.layout === 'v8-bbc';
  const blockScale = profile.scaleFactor;

  const engineGroup = new THREE.Group();
  engineGroup.scale.setScalar(blockScale);
  scene.add(engineGroup);

  const partEntries: PartMeshEntry[] = [];
  const clickableMeshes: THREE.Mesh[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const sharedCutawayMat = createPbrMaterial('cutawayShell', bundle);
  disposableMats.push(sharedCutawayMat);

  const bearingHandles: BearingThermalHandle[] = [];

  // Bolt batch collector for instanced fine hex fasteners
  const boltMatrices: THREE.Matrix4[] = [];
  const dummyObj = new THREE.Object3D();
  function queueHexBolt(
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    scale = 1,
  ) {
    dummyObj.position.set(x, y, z);
    dummyObj.rotation.set(rx, ry, rz);
    dummyObj.scale.setScalar(scale);
    dummyObj.updateMatrix();
    boltMatrices.push(dummyObj.matrix.clone());
  }

  const EXPLODE_VECTORS: Record<string, THREE.Vector3> = {
    block: new THREE.Vector3(0, 0, 0),
    'camless-heads': new THREE.Vector3(0, 0.52, 0),
    intake: new THREE.Vector3(0, 1.05, 0),
    headers: new THREE.Vector3(0, -0.18, -0.35),
    pulleys: new THREE.Vector3(0, 0, 0.58),
    starter: new THREE.Vector3(0.42, -0.18, -0.15),
    fan: new THREE.Vector3(0, 0, 0.92),
    radiator: new THREE.Vector3(0, 0, 1.15),
  };

  function registerPartMesh(opts: {
    partId: string;
    mesh: THREE.Mesh;
    materialKind: PbrMaterialKind;
    feaBaseStress: number;
    thermalHex: number;
    thermalEmissiveHex: number;
    thermalEmissiveIntensity: number;
    gdtColorHex: number;
    subPartLabel: string;
    subPartMaterial: string;
    subPartDimensions: string;
    subPartNote: string;
    isShell?: boolean;
    isInternal?: boolean;
    useThermalVertexColors?: boolean;
    bearingType?: 'main' | 'rod' | 'cam';
  }) {
    const {
      partId,
      mesh,
      materialKind,
      feaBaseStress,
      thermalHex,
      thermalEmissiveHex,
      thermalEmissiveIntensity,
      gdtColorHex,
      subPartLabel,
      subPartMaterial,
      subPartDimensions,
      subPartNote,
      isShell = false,
      isInternal = false,
      useThermalVertexColors = false,
      bearingType,
    } = opts;

    const pbrMat = createPbrMaterial(materialKind, bundle);
    mesh.material = pbrMat;
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;

    mesh.userData.partId = partId;
    mesh.userData.subPartLabel = subPartLabel;
    mesh.userData.subPartMaterial = subPartMaterial;
    mesh.userData.subPartDimensions = subPartDimensions;
    mesh.userData.subPartNote = subPartNote;
    mesh.userData.isShell = isShell;
    mesh.userData.isInternal = isInternal;
    if (bearingType) mesh.userData.bearingType = bearingType;

    const posOffset = new THREE.Vector3();
    mesh.updateMatrixWorld(true);
    posOffset.setFromMatrixPosition(mesh.matrixWorld);
    if (!useThermalVertexColors) {
      applyFeaStressColors(mesh.geometry, feaBaseStress, posOffset);
    }

    const feaMat = new THREE.MeshStandardMaterial({
      vertexColors: !useThermalVertexColors,
      color: useThermalVertexColors ? 0xf59e0b : 0xffffff,
      roughness: 0.4,
      metalness: 0.25,
    });

    const thermalMat = new THREE.MeshStandardMaterial({
      vertexColors: useThermalVertexColors,
      color: useThermalVertexColors ? 0xffffff : thermalHex,
      emissive: thermalEmissiveHex,
      emissiveIntensity: thermalEmissiveIntensity,
      roughness: 0.42,
      metalness: 0.3,
    });

    if (bearingType) {
      bearingHandles.push({ type: bearingType, thermalMat });
    }

    const gdtMat = new THREE.MeshPhysicalMaterial({
      color: gdtColorHex,
      roughness: 0.25,
      metalness: 0.15,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });

    const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, 28);
    const edgesMat = new THREE.LineBasicMaterial({
      color: gdtColorHex,
      transparent: true,
      opacity: 0.82,
    });
    const edgeOverlay = new THREE.LineSegments(edgesGeo, edgesMat);
    edgeOverlay.visible = false;
    mesh.add(edgeOverlay);

    disposableGeos.push(mesh.geometry, edgesGeo);
    disposableMats.push(pbrMat, feaMat, thermalMat, gdtMat, edgesMat);

    const explodeVec = (EXPLODE_VECTORS[partId] ?? new THREE.Vector3()).clone();
    // Side-mounted headers & heads flare slightly outward horizontally when exploded
    if (partId === 'headers' || partId === 'camless-heads') {
      const worldX = posOffset.x;
      if (Math.abs(worldX) > 0.25) {
        explodeVec.x = Math.sign(worldX) * (partId === 'headers' ? 0.65 : 0.22);
      }
    }

    partEntries.push({
      partId,
      mesh,
      basePosition: mesh.position.clone(),
      explodeVec,
      isShell,
      isInternal,
      pbrMat,
      cutawayMat: sharedCutawayMat,
      feaMat,
      thermalMat,
      gdtMat,
      edgeOverlay,
    });
    clickableMeshes.push(mesh);
  }

  // Shared rotational drive groups
  const crankAxisY = isBoxer ? 0.92 : 0.86;
  const rotatingCrankAssembly = new THREE.Group();
  rotatingCrankAssembly.position.set(0, crankAxisY, 0);
  engineGroup.add(rotatingCrankAssembly);

  const crankPulleyGroup = new THREE.Group();
  crankPulleyGroup.position.set(0, crankAxisY, 1.36);
  engineGroup.add(crankPulleyGroup);

  const camSprocketGroup = new THREE.Group();
  camSprocketGroup.position.set(0, crankAxisY + 0.34, 1.24);
  engineGroup.add(camSprocketGroup);

  const wpPulleyGroup = new THREE.Group();
  wpPulleyGroup.position.set(0, crankAxisY + 0.56, 1.42);
  engineGroup.add(wpPulleyGroup);

  const altPulleyGroup = new THREE.Group();
  altPulleyGroup.position.set(0.66, crankAxisY + 0.22, 1.38);
  engineGroup.add(altPulleyGroup);

  const blowerPulleyGroup = new THREE.Group();
  blowerPulleyGroup.position.set(0, 1.9, 1.42);
  engineGroup.add(blowerPulleyGroup);

  const fanGroup = new THREE.Group();
  fanGroup.position.set(0, 0.56, 2.13);
  engineGroup.add(fanGroup);

  // --------------------------------------------------------------------------
  // 1. INTERNAL ROTATING & RECIPROCATING ASSEMBLY + BEARINGS (MAIN / ROD / CAM)
  // --------------------------------------------------------------------------
  const crankMainJournalGeo = new THREE.CylinderGeometry(0.085, 0.085, 2.38, 18);
  crankMainJournalGeo.rotateX(Math.PI / 2);
  const crankShaftBar = new THREE.Mesh(crankMainJournalGeo);
  rotatingCrankAssembly.add(crankShaftBar);
  registerPartMesh({
    partId: 'block',
    mesh: crankShaftBar,
    materialKind: 'machinedSteel',
    feaBaseStress: 0.78,
    thermalHex: 0xf97316,
    thermalEmissiveHex: 0x7c2d12,
    thermalEmissiveIntensity: 0.35,
    gdtColorHex: 0xfbbf24,
    subPartLabel: '4340 Forged Crankshaft & Main Journals',
    subPartMaterial: '4340 Chromoly Forged Steel',
    subPartDimensions: 'Stroke 3.480" · 5-main crossplane',
    subPartNote: 'Rotates 1:1 with crank pulley; drives pistons along true bank planes.',
    isInternal: true,
  });

  // 5 Main Bearings (2.45" tri-metal bronze sleeves cooled by pressurized oil gallery)
  [-1.04, -0.52, 0.0, 0.52, 1.04].forEach((mz, mi) => {
    const mainBrgGeo = new THREE.CylinderGeometry(0.112, 0.112, 0.085, 18);
    mainBrgGeo.rotateX(Math.PI / 2);
    const mainBrg = new THREE.Mesh(mainBrgGeo);
    mainBrg.position.set(0, crankAxisY, mz);
    engineGroup.add(mainBrg);
    registerPartMesh({
      partId: 'block',
      mesh: mainBrg,
      materialKind: 'bronzeBearing',
      feaBaseStress: 0.82,
      thermalHex: 0xf59e0b,
      thermalEmissiveHex: 0xb45309,
      thermalEmissiveIntensity: 0.5,
      gdtColorHex: 0xfbbf24,
      subPartLabel: `Main Bearing Saddle #${mi + 1}`,
      subPartMaterial: 'Tri-Metal Copper-Lead / Babbitt Shell',
      subPartDimensions: '2.450" main journal · 0.0022" oil clearance',
      subPartNote: 'Cooled continuously by 45 PSI pressurized oil gallery.',
      isInternal: true,
      bearingType: 'main',
    });
  });

  // 5 Cam Tunnel / Camless Oil-Gallery Bearings along cam centerline
  [-1.02, -0.51, 0.0, 0.51, 1.02].forEach((cz, ci) => {
    const camBrgGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.075, 16);
    camBrgGeo.rotateX(Math.PI / 2);
    const camBrg = new THREE.Mesh(camBrgGeo);
    camBrg.position.set(0, crankAxisY + 0.34, cz);
    engineGroup.add(camBrg);
    registerPartMesh({
      partId: 'block',
      mesh: camBrg,
      materialKind: 'bronzeBearing',
      feaBaseStress: 0.45,
      thermalHex: 0xfbbf24,
      thermalEmissiveHex: 0x92400e,
      thermalEmissiveIntensity: 0.35,
      gdtColorHex: 0xfbbf24,
      subPartLabel: `Cam Tunnel / Oil-Gallery Bearing #${ci + 1}`,
      subPartMaterial: 'Steel-Backed Babbitt Cam Bearing',
      subPartDimensions: '0.5× drive support · Layout dims NEEDING RAY\'S MEASUREMENT',
      subPartNote: 'Supports front 0.5× drive stub and oil gallery feed.',
      isInternal: true,
      bearingType: 'cam',
    });
  });

  // Counterweights, Crankpins & Rod Bearings along Z
  const throwZ = isBoxer ? [-0.62, -0.2, 0.2, 0.62] : [-0.78, -0.26, 0.26, 0.78];
  const throwAngles = isBoxer
    ? [0, Math.PI, Math.PI, 0]
    : [0, Math.PI / 2, (3 * Math.PI) / 2, Math.PI];

  throwZ.forEach((tz, ti) => {
    const theta = throwAngles[ti];
    const webPivot = new THREE.Group();
    webPivot.position.set(0, 0, tz);
    webPivot.rotation.z = theta;
    rotatingCrankAssembly.add(webPivot);

    const cw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.08));
    cw.position.set(0, -0.11, 0);
    webPivot.add(cw);
    registerPartMesh({
      partId: 'block',
      mesh: cw,
      materialKind: 'warmBrass',
      feaBaseStress: 0.66,
      thermalHex: 0xf59e0b,
      thermalEmissiveHex: 0x78350f,
      thermalEmissiveIntensity: 0.28,
      gdtColorHex: 0xfbbf24,
      subPartLabel: `Crankshaft Counterweight Web #${ti + 1}`,
      subPartMaterial: '4340 Forged Steel',
      subPartDimensions: 'Dynamic balanced 1,850g bobweight',
      subPartNote: 'Balances reciprocating piston/rod mass.',
      isInternal: true,
    });

    const pinGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.22, 14);
    pinGeo.rotateX(Math.PI / 2);
    const pin = new THREE.Mesh(pinGeo);
    pin.position.set(0, 0.14, 0);
    webPivot.add(pin);
    registerPartMesh({
      partId: 'block',
      mesh: pin,
      materialKind: 'machinedSteel',
      feaBaseStress: 0.82,
      thermalHex: 0xf97316,
      thermalEmissiveHex: 0x9a3412,
      thermalEmissiveIntensity: 0.38,
      gdtColorHex: 0xfbbf24,
      subPartLabel: `Crankpin Journal #${ti + 1}`,
      subPartMaterial: 'Nitride-Hardened 4340 Steel',
      subPartDimensions: '2.100" SBC rod journal · ±0.0005"',
      subPartNote: 'Drives connecting rod big-end cap.',
      isInternal: true,
    });

    // Paired Rod Bearings on each shared crankpin throw (2 rods per throw = 8 rod bearings)
    [-0.055, 0.055].forEach((rzOff, rbi) => {
      const rodBrgGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.068, 16);
      rodBrgGeo.rotateX(Math.PI / 2);
      const rodBrg = new THREE.Mesh(rodBrgGeo);
      rodBrg.position.set(0, 0.14, rzOff);
      webPivot.add(rodBrg);
      registerPartMesh({
        partId: 'block',
        mesh: rodBrg,
        materialKind: 'bronzeBearing',
        feaBaseStress: 0.88,
        thermalHex: 0xf97316,
        thermalEmissiveHex: 0xc2410c,
        thermalEmissiveIntensity: 0.56,
        gdtColorHex: 0xfbbf24,
        subPartLabel: `Rod Bearing Shell #${ti * 2 + rbi + 1}`,
        subPartMaterial: 'Tri-Metal Copper-Lead / Chamfered Oil Hole',
        subPartDimensions: '2.100" journal · 0.0020" hydrodynamic oil film',
        subPartNote: 'Highest thermal bearing zone; heat rises w/ RPM & load, cooled by oil flow.',
        isInternal: true,
        bearingType: 'rod',
      });
    });
  });

  // Flywheel & 168-Tooth Ring Gear at rear of crankshaft
  const flywheelGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.06, 36);
  flywheelGeo.rotateX(Math.PI / 2);
  const flywheel = new THREE.Mesh(flywheelGeo);
  flywheel.position.set(0, 0, -1.21);
  rotatingCrankAssembly.add(flywheel);
  registerPartMesh({
    partId: 'block',
    mesh: flywheel,
    materialKind: 'machinedSteel',
    feaBaseStress: 0.54,
    thermalHex: 0xeab308,
    thermalEmissiveHex: 0x713f12,
    thermalEmissiveIntensity: 0.2,
    gdtColorHex: 0x38bdf8,
    subPartLabel: '168-Tooth Flywheel & Ring Gear',
    subPartMaterial: 'Billet Steel / Hardened Gear Ring',
    subPartDimensions: '14.125" OD · 168 teeth · SFI 1.1',
    subPartNote: 'Engages starter pinion; mounts rear crank flange.',
    isInternal: true,
  });

  // Ring-gear perimeter teeth ring (24 representative hardened teeth around outer rim)
  for (let gt = 0; gt < 24; gt++) {
    const ga = (gt * Math.PI * 2) / 24;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.042, 0.055));
    tooth.position.set(Math.cos(ga) * 0.568, Math.sin(ga) * 0.568, -1.21);
    tooth.rotation.z = ga;
    rotatingCrankAssembly.add(tooth);
    registerPartMesh({
      partId: 'block',
      mesh: tooth,
      materialKind: 'machinedSteel',
      feaBaseStress: 0.52,
      thermalHex: 0xeab308,
      thermalEmissiveHex: 0x713f12,
      thermalEmissiveIntensity: 0.16,
      gdtColorHex: 0x38bdf8,
      subPartLabel: 'Flywheel Ring Gear Tooth Profile (168T)',
      subPartMaterial: 'Induction-Hardened 1045 Ring',
      subPartDimensions: '14.125" pitch dia · 0.025"–0.045" starter lash',
      subPartNote: 'Meshes directly with starter pinion drive gear.',
      isInternal: true,
    });
  }

  // Spin-On Billet Oil Filter Canister + AN-8 Oil Cooler Adapter Block (Lower Left Skirt)
  const oilFilterBodyGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.28, 20);
  const oilFilterBody = new THREE.Mesh(oilFilterBodyGeo);
  oilFilterBody.position.set(-0.56, 0.52, -0.82);
  oilFilterBody.rotation.z = 0.22;
  engineGroup.add(oilFilterBody);
  registerPartMesh({
    partId: 'block',
    mesh: oilFilterBody,
    materialKind: 'blueAnodizedCap',
    feaBaseStress: 0.28,
    thermalHex: 0xf59e0b,
    thermalEmissiveHex: 0x78350f,
    thermalEmissiveIntensity: 0.24,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Full-Flow Spin-On Oil Filter & Bypass Adapter',
    subPartMaterial: 'Billet Filter Housing / 13/16"-16 Thread Spin-On',
    subPartDimensions: '45 PSI nominal gallery pressure · 200°F sump oil',
    subPartNote: 'Filters full oil pump discharge before feeding main & rod bearings.',
  });

  const oilBlockHex = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.09, 6));
  oilBlockHex.rotation.z = Math.PI / 2;
  oilBlockHex.position.set(-0.48, 0.66, -0.82);
  engineGroup.add(oilBlockHex);
  registerPartMesh({
    partId: 'block',
    mesh: oilBlockHex,
    materialKind: 'warmBrass',
    feaBaseStress: 0.22,
    thermalHex: 0xf59e0b,
    thermalEmissiveHex: 0x78350f,
    thermalEmissiveIntensity: 0.18,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'AN-8 Oil Gallery Sender & Cooler Fitting',
    subPartMaterial: 'Anodized Brass / Aluminum Hex Fitting',
    subPartDimensions: '1/4" NPT -> AN-8 JIC flare',
    subPartNote: 'Feeds oil pressure sensor & cooler circuit.',
  });

  // Cylinders, Sleeves, Pistons & Connecting Rods (True SBC cylinder numbering & 1-8-4-3-6-5-7-2 firing phase!)
  const animatedPistons: AnimatedPistonLink[] = [];
  const animatedValves: AnimatedValveLink[] = [];
  const animatedSolenoids: AnimatedSolenoidLink[] = [];
  const bankTiltAbs = isBoxer ? Math.PI / 2 : Math.PI / 4;
  const cylZList = isBoxer ? [-0.62, 0.2] : [-0.78, -0.26, 0.26, 0.78];
  const LEFT_CYL_NUMS = [7, 5, 3, 1];
  const RIGHT_CYL_NUMS = [8, 6, 4, 2];

  let cylCounter = 0;
  ([-1, 1] as const).forEach((side) => {
    const bankAngle = side * bankTiltAbs;
    const cylBaseOffsetX = isBoxer ? side * 0.28 : side * 0.16;
    const cylBaseOffsetY = crankAxisY + (isBoxer ? 0.0 : 0.1);

    cylZList.forEach((cz, bi) => {
      cylCounter += 1;
      const cylNumber = isBoxer
        ? cylCounter
        : side === -1
          ? LEFT_CYL_NUMS[bi]
          : RIGHT_CYL_NUMS[bi];
      const phaseOffsetDeg = isBoxer
        ? (bi * 180 + (side === 1 ? 90 : 0)) % 720
        : getCylinderPhaseOffsetDeg(cylNumber);

      const zAdj = isBoxer ? cz + (side === 1 ? 0.14 : -0.14) : cz;
      const sleevePivot = new THREE.Group();
      sleevePivot.position.set(cylBaseOffsetX, cylBaseOffsetY, zAdj);
      sleevePivot.rotation.z = -bankAngle;
      engineGroup.add(sleevePivot);

      const sleeveGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.62, 22, 1, true);
      const sleeveMesh = new THREE.Mesh(sleeveGeo);
      sleeveMesh.position.set(0, 0.62, 0);
      sleevePivot.add(sleeveMesh);
      registerPartMesh({
        partId: 'block',
        mesh: sleeveMesh,
        materialKind: 'machinedSteel',
        feaBaseStress: 0.72,
        thermalHex: 0xf59e0b,
        thermalEmissiveHex: 0x9a3412,
        thermalEmissiveIntensity: 0.36,
        gdtColorHex: 0x38bdf8,
        subPartLabel: `Honed Cylinder Sleeve #${cylNumber}`,
        subPartMaterial: 'Class 30 Cast Iron / Plateau Hone',
        subPartDimensions: '4.000" Bore · 4.400" Bore Pitch',
        subPartNote: 'Bore spacing 4.400" verified (do not derive port spacing from bore pitch).',
        isInternal: true,
      });

      const pistonGroup = new THREE.Group();
      pistonGroup.position.set(0, 0.56, 0);
      sleevePivot.add(pistonGroup);

      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, 0.16, 20));
      pistonGroup.add(crown);
      registerPartMesh({
        partId: 'block',
        mesh: crown,
        materialKind: 'polishedAluminum',
        feaBaseStress: 0.86,
        thermalHex: 0xf97316,
        thermalEmissiveHex: 0xc2410c,
        thermalEmissiveIntensity: 0.56,
        gdtColorHex: 0xfbbf24,
        subPartLabel: `Forged 4032 Piston #${cylNumber}`,
        subPartMaterial: '4032-T6 Forged Aluminum',
        subPartDimensions: '3.9965" dia · 0.015" deck clearance · 0.054" quench',
        subPartNote: 'Fires in SBC 1-8-4-3-6-5-7-2 order during RUN CYCLE.',
        isInternal: true,
      });

      [0.055, 0.032].forEach((ry) => {
        const ringGeo = new THREE.TorusGeometry(0.15, 0.008, 8, 22);
        ringGeo.rotateX(Math.PI / 2);
        const ring = new THREE.Mesh(ringGeo);
        ring.position.set(0, ry, 0);
        pistonGroup.add(ring);
        registerPartMesh({
          partId: 'block',
          mesh: ring,
          materialKind: 'machinedSteel',
          feaBaseStress: 0.78,
          thermalHex: 0xf97316,
          thermalEmissiveHex: 0x9a3412,
          thermalEmissiveIntensity: 0.42,
          gdtColorHex: 0xfbbf24,
          subPartLabel: `Moly Compression Ring #${cylNumber}`,
          subPartMaterial: 'Plasma-Moly Ductile Iron',
          subPartDimensions: '1/16" ring pack',
          subPartNote: 'Seals combustion chamber quench volume.',
          isInternal: true,
        });
      });

      const rodGroup = new THREE.Group();
      rodGroup.position.set(0, 0.34, 0);
      sleevePivot.add(rodGroup);

      const rodBeam = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.36, 0.045));
      rodGroup.add(rodBeam);
      registerPartMesh({
        partId: 'block',
        mesh: rodBeam,
        materialKind: 'machinedSteel',
        feaBaseStress: 0.79,
        thermalHex: 0xeab308,
        thermalEmissiveHex: 0x713f12,
        thermalEmissiveIntensity: 0.32,
        gdtColorHex: 0xfbbf24,
        subPartLabel: `5.700" H-Beam Connecting Rod #${cylNumber}`,
        subPartMaterial: '4340 Forged Chromoly',
        subPartDimensions: '5.700" C-to-C (Ray Sourced Baseline)',
        subPartNote: 'Links piston wrist pin to crankpin throw.',
        isInternal: true,
      });

      animatedPistons.push({
        cylinderIndex: cylCounter,
        cylinderNumber: cylNumber,
        bankSide: side,
        bankAngleRad: bankAngle,
        phaseOffsetDeg,
        zPos: zAdj,
        pistonGroup,
        rodGroup,
      });

      // Twin Intake (1.94") & Exhaust (1.50") Poppet Valves inside head per cylinder
      [-0.075, 0.075].forEach((vzOffset, vi) => {
        const isIntake = vi === 0;
        const valvePivot = new THREE.Group();
        valvePivot.position.set(isIntake ? -0.055 : 0.055, 1.04, vzOffset);
        sleevePivot.add(valvePivot);

        const valveStem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.015, 0.015, 0.24, 10),
        );
        valvePivot.add(valveStem);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: valveStem,
          materialKind: 'stainlessHeader',
          feaBaseStress: 0.72,
          thermalHex: isIntake ? 0x38bdf8 : 0xf97316,
          thermalEmissiveHex: isIntake ? 0x0c4a6e : 0x9a3412,
          thermalEmissiveIntensity: isIntake ? 0.22 : 0.45,
          gdtColorHex: 0x60a5fa,
          subPartLabel: `${isIntake ? 'Intake (1.94")' : 'Exhaust (1.50")'} Poppet Valve · Cyl #${cylNumber}`,
          subPartMaterial: isIntake ? '21-4N Forged Stainless' : 'Inconel 751 Exhaust Alloy',
          subPartDimensions: isIntake ? '1.94" head · 23° valve angle' : '1.50" head · 23° valve angle',
          subPartNote: 'Actuates in firing order 1-8-4-3-6-5-7-2 at 0.5× crank timing cycle.',
          isInternal: true,
        });

        const valveFace = new THREE.Mesh(
          new THREE.CylinderGeometry(isIntake ? 0.069 : 0.054, 0.016, 0.036, 16),
        );
        valveFace.position.set(0, -0.12, 0);
        valveStem.add(valveFace);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: valveFace,
          materialKind: 'stainlessHeader',
          feaBaseStress: 0.78,
          thermalHex: isIntake ? 0x0ea5e9 : 0xef4444,
          thermalEmissiveHex: isIntake ? 0x0c4a6e : 0xb91c1c,
          thermalEmissiveIntensity: isIntake ? 0.25 : 0.55,
          gdtColorHex: 0x60a5fa,
          subPartLabel: `${isIntake ? 'Intake' : 'Exhaust'} Valve Head · Cyl #${cylNumber}`,
          subPartMaterial: isIntake ? '21-4N Stainless' : 'Inconel Superalloy',
          subPartDimensions: isIntake ? 'Ø1.94" · 64cc chamber' : 'Ø1.50" · 64cc chamber',
          subPartNote: 'Exposed inside combustion chamber during CUTAWAY / X-RAY.',
          isInternal: true,
        });

        animatedValves.push({
          bankSide: side,
          isIntake,
          cylinderNumber: cylNumber,
          phaseOffsetDeg,
          valveStem,
          baseStemPos: valveStem.position.clone(),
        });
      });
    });
  });

  // --------------------------------------------------------------------------
  // 2. ENGINE BLOCK EXTERIOR SHELL, ROUND BILLET TIMING COVER & DECKS
  // --------------------------------------------------------------------------
  const blockGroup = new THREE.Group();
  engineGroup.add(blockGroup);

  const blockFinish = profile.blockFinish;
  const panWidth = isBoxer ? 1.24 : isBbc ? 1.04 : 0.92;
  const caseWidth = isBoxer ? 1.32 : isBbc ? 1.18 : 1.06;
  const panLength = isBoxer ? 1.72 : 2.08;
  const caseLength = isBoxer ? 1.86 : 2.26;

  const oilPan = new THREE.Mesh(new THREE.BoxGeometry(panWidth, 0.28, panLength));
  oilPan.position.set(0, 0.44, 0.02);
  blockGroup.add(oilPan);
  registerPartMesh({
    partId: 'block',
    mesh: oilPan,
    materialKind: blockFinish,
    feaBaseStress: 0.38,
    thermalHex: 0x1d4ed8,
    thermalEmissiveHex: 0x0f172a,
    thermalEmissiveIntensity: 0.14,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Baffled Oil Pan & Gasket Rail',
    subPartMaterial: blockFinish === 'chevyOrangeBlock' ? 'Stamped Steel / Chevy Orange Enamel' : 'Cast 356-T6 Aluminum',
    subPartDimensions: '5-qt baffled sump · 200°F oil · 45 PSI system',
    subPartNote: 'Translucent in CUTAWAY / X-RAY to reveal rotating forged crank & bearings.',
    isShell: true,
  });

  const sump = new THREE.Mesh(new THREE.BoxGeometry(panWidth * 0.82, 0.22, panLength * 0.46));
  sump.position.set(0, 0.22, -0.45);
  blockGroup.add(sump);
  registerPartMesh({
    partId: 'block',
    mesh: sump,
    materialKind: blockFinish,
    feaBaseStress: 0.34,
    thermalHex: 0x2563eb,
    thermalEmissiveHex: 0x0f172a,
    thermalEmissiveIntensity: 0.12,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Oil Pan Rear Sump & Magnetic Drain Plug',
    subPartMaterial: blockFinish === 'chevyOrangeBlock' ? 'Chevy Orange Enamel Steel' : 'Cast Aluminum',
    subPartDimensions: '4.40" static ground clearance',
    subPartNote: 'Protects oil pickup screen.',
    isShell: true,
  });

  const crankcase = new THREE.Mesh(new THREE.BoxGeometry(caseWidth, 0.56, caseLength));
  crankcase.position.set(0, crankAxisY + 0.02, 0);
  blockGroup.add(crankcase);
  registerPartMesh({
    partId: 'block',
    mesh: crankcase,
    materialKind: blockFinish,
    feaBaseStress: 0.58,
    thermalHex: 0x22c55e,
    thermalEmissiveHex: 0x064e3b,
    thermalEmissiveIntensity: 0.2,
    gdtColorHex: 0x38bdf8,
    subPartLabel: `${profile.engineId} Main Crankcase Casting`,
    subPartMaterial: blockFinish === 'brushedAluminum' || blockFinish === 'polishedAluminum' ? '319-T5 / 356-T6 Aluminum' : 'Class 30 Grey Cast Iron (Chevy Orange)',
    subPartDimensions: 'Length 24.00" · 4-bolt main web ribs',
    subPartNote: 'Translucent in CUTAWAY / X-RAY to expose crank, main/rod bearings & pistons.',
    isShell: true,
  });

  [-panWidth * 0.49, panWidth * 0.49].forEach((bx) => {
    for (let bz = -0.82; bz <= 0.86; bz += 0.28) {
      queueHexBolt(bx, 0.59, bz, 0, 0, Math.PI / 2, 0.9);
    }
  });

  const bellGeo = new THREE.CylinderGeometry(0.68, 0.72, 0.22, 24);
  bellGeo.rotateX(Math.PI / 2);
  const bell = new THREE.Mesh(bellGeo);
  bell.position.set(0, crankAxisY + 0.02, -1.24);
  blockGroup.add(bell);
  registerPartMesh({
    partId: 'block',
    mesh: bell,
    materialKind: 'castIron',
    feaBaseStress: 0.48,
    thermalHex: 0x16a34a,
    thermalEmissiveHex: 0x064e3b,
    thermalEmissiveIntensity: 0.15,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Rear Bellhousing Mount Flange',
    subPartMaterial: 'Class 30 Cast Iron',
    subPartDimensions: 'GM V8 6-bolt dowel interface (SHT-08)',
    subPartNote: 'Mates TH350 / TH400 / 6L80E / T56.',
    isShell: true,
  });

  // Contoured Round Billet Front Timing Cover (matching Ray's photo bolted flush to orange block face)
  const timingCover = new THREE.Mesh(createTimingCoverGeometry());
  timingCover.position.set(0, crankAxisY + 0.1, 1.18);
  blockGroup.add(timingCover);
  registerPartMesh({
    partId: 'block',
    mesh: timingCover,
    materialKind: 'polishedAluminum',
    feaBaseStress: 0.44,
    thermalHex: 0x0ea5e9,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.12,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Contoured Billet Front Timing Cover',
    subPartMaterial: '6061-T6 CNC Polished Aluminum',
    subPartDimensions: '10-bolt perimeter seal · Cover/belt dims NEEDING RAY\'S MEASUREMENT',
    subPartNote: 'Bolts flush to front orange block face enclosing 0.5× drive.',
    isShell: true,
  });
  for (let tb = 0; tb < 10; tb++) {
    const a = (tb * Math.PI * 2) / 10;
    queueHexBolt(
      Math.cos(a) * 0.33,
      crankAxisY + 0.08 + Math.sin(a) * 0.36,
      1.255,
      Math.PI / 2,
      0,
      0,
      0.88,
    );
  }

  // Left & Right Cylinder Banks + Interface Flange + Fire Rings + Freeze Plugs
  ([-1, 1] as const).forEach((side) => {
    const bankAngle = side * bankTiltAbs;
    const bankGroup = new THREE.Group();
    bankGroup.position.set(isBoxer ? side * 0.48 : side * 0.42, isBoxer ? crankAxisY : 1.14, 0);
    bankGroup.rotation.z = -bankAngle;
    blockGroup.add(bankGroup);

    const bankWidth = isBbc ? 0.72 : 0.64;
    const bankHeight = isBoxer ? 0.46 : 0.62;
    const bankMesh = new THREE.Mesh(new THREE.BoxGeometry(bankWidth, bankHeight, caseLength - 0.04));
    bankMesh.position.set(0, bankHeight * 0.46, 0);
    bankGroup.add(bankMesh);
    registerPartMesh({
      partId: 'block',
      mesh: bankMesh,
      materialKind: blockFinish,
      feaBaseStress: 0.66,
      thermalHex: 0x84cc16,
      thermalEmissiveHex: 0x365314,
      thermalEmissiveIntensity: 0.28,
      gdtColorHex: 0x38bdf8,
      subPartLabel: `${side === -1 ? 'Left (Driver)' : 'Right (Pass)'} Cylinder Bank Casting`,
      subPartMaterial: blockFinish === 'chevyOrangeBlock' ? 'Chevy Orange Class 30 Iron' : 'Aluminum Alloy',
      subPartDimensions: '9.025" Deck Height · 4.400" Bore Spacing',
      subPartNote: 'Encloses pressurized block water jackets & 4 honed cylinder bores.',
      isShell: true,
    });

    const deckFlange = new THREE.Mesh(new THREE.BoxGeometry(bankWidth + 0.08, 0.045, caseLength - 0.02));
    deckFlange.position.set(0, bankHeight * 0.95, 0);
    bankGroup.add(deckFlange);
    registerPartMesh({
      partId: 'block',
      mesh: deckFlange,
      materialKind: 'machinedSteel',
      feaBaseStress: 0.72,
      thermalHex: 0xeab308,
      thermalEmissiveHex: 0x713f12,
      thermalEmissiveIntensity: 0.28,
      gdtColorHex: 0x38bdf8,
      subPartLabel: 'Block Interface Flange & .039" MLS Gasket Seat',
      subPartMaterial: 'Ground Cast Iron Deck / .039" MLS Gasket',
      subPartDimensions: '9.025" deck · Flatness 0.002" [A] · Quench 0.054"',
      subPartNote: 'Callout #11: Block interface flange.',
    });

    cylZList.forEach((rz, ri) => {
      const zAdj = isBoxer ? rz + (side === 1 ? 0.14 : -0.14) : rz;
      const fireRingGeo = new THREE.TorusGeometry(0.165, 0.011, 8, 22);
      fireRingGeo.rotateX(Math.PI / 2);
      const fireRing = new THREE.Mesh(fireRingGeo);
      fireRing.position.set(0, bankHeight * 0.985, zAdj);
      bankGroup.add(fireRing);
      registerPartMesh({
        partId: 'block',
        mesh: fireRing,
        materialKind: 'warmBrass',
        feaBaseStress: 0.64,
        thermalHex: 0xf97316,
        thermalEmissiveHex: 0x9a3412,
        thermalEmissiveIntensity: 0.35,
        gdtColorHex: 0xfbbf24,
        subPartLabel: `4.400 in. Bore Spacing Seal Ring #${ri + 1}`,
        subPartMaterial: 'Stainless MLS Fire Ring',
        subPartDimensions: '4.400" center-to-center pitch',
        subPartNote: 'Callout #13: Stock SBC 4.400" bore spacing.',
      });
    });

    [-0.52, 0.52].forEach((fz) => {
      const plugGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.04, 16);
      plugGeo.rotateZ(Math.PI / 2);
      const plug = new THREE.Mesh(plugGeo);
      plug.position.set(side * (caseWidth * 0.51), crankAxisY, fz);
      blockGroup.add(plug);
      registerPartMesh({
        partId: 'block',
        mesh: plug,
        materialKind: 'warmBrass',
        feaBaseStress: 0.3,
        thermalHex: 0x22c55e,
        thermalEmissiveHex: 0x064e3b,
        thermalEmissiveIntensity: 0.12,
        gdtColorHex: 0x38bdf8,
        subPartLabel: '1-5/8" Brass Core Freeze Plug',
        subPartMaterial: 'C260 Cartridge Brass',
        subPartDimensions: 'Ø1.625" press-fit water jacket plug',
        subPartNote: 'Seals outer cylinder water jacket gallery.',
      });
    });
  });

  // --------------------------------------------------------------------------
  // 3. CYLINDER HEADS, SOLENOID PEDESTALS, 16 ACTUATORS, EFI RAIL & AN LINES
  // --------------------------------------------------------------------------
  const sharedSpringGeo = createHelicalSpringGeometry(0.066, 0.21, 4.2, 0.013, 36);
  const solenoidZCoords = [-0.86, -0.64, -0.34, -0.12, 0.12, 0.34, 0.64, 0.86];
  const isIntakeIdx = (idx: number) => idx === 1 || idx === 2 || idx === 5 || idx === 6;

  ([-1, 1] as const).forEach((side) => {
    const bankAngle = side * bankTiltAbs;
    const headTiltGroup = new THREE.Group();
    headTiltGroup.position.set(isBoxer ? side * 0.48 : side * 0.42, isBoxer ? crankAxisY : 1.14, 0);
    headTiltGroup.rotation.z = -bankAngle;
    engineGroup.add(headTiltGroup);

    const headLen = isBoxer ? 1.68 : 2.22;
    const headW = isBbc ? 0.76 : 0.68;
    const headBaseY = isBoxer ? 0.58 : 0.74;

    const headCastingGeo = new THREE.BoxGeometry(headW, 0.32, headLen, 8, 6, 12);
    applyHeadSpatialThermalColors(headCastingGeo, side);
    const headCasting = new THREE.Mesh(headCastingGeo);
    headCasting.position.set(0, headBaseY, 0);
    headTiltGroup.add(headCasting);
    registerPartMesh({
      partId: 'camless-heads',
      mesh: headCasting,
      materialKind: 'brushedAluminum',
      feaBaseStress: 0.62,
      thermalHex: 0xf59e0b,
      thermalEmissiveHex: 0x7c2d12,
      thermalEmissiveIntensity: 0.25,
      gdtColorHex: 0x60a5fa,
      subPartLabel:
        profile.headStyle === 'camless-solenoid'
          ? '23° Camless Aluminum Head Casting'
          : `${profile.engineId} Aluminum Cylinder Head`,
      subPartMaterial: '356-T6 Brushed Aluminum',
      subPartDimensions: '500mm (19.685") length · 1.94"/1.50" valves · 64cc · 23°',
      subPartNote: 'Spatial thermal gradient hottest at chambers/exhaust ports; head bolt count/spacing NEEDING RAY\'S MEASUREMENT.',
      isShell: profile.headStyle !== 'camless-solenoid',
      useThermalVertexColors: true,
    });

    const portZList = isBoxer ? [-0.46, 0.46] : [-0.78, -0.26, 0.26, 0.78];
    portZList.forEach((pz, pi) => {
      const intPort = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.22));
      intPort.position.set(-side * (headW * 0.48), headBaseY + 0.02, pz);
      headTiltGroup.add(intPort);
      registerPartMesh({
        partId: 'camless-heads',
        mesh: intPort,
        materialKind: 'blackAnodized',
        feaBaseStress: 0.36,
        thermalHex: 0x0ea5e9,
        thermalEmissiveHex: 0x0c4a6e,
        thermalEmissiveIntensity: 0.14,
        gdtColorHex: 0x38bdf8,
        subPartLabel: `Intake Port Opening #${pi + 1}`,
        subPartMaterial: 'CNC Ported Intake Window',
        subPartDimensions: '#7201 1.280" × 2.090" · Port spacing NEEDING RAY\'S MEASUREMENT',
        subPartNote: 'Callout #8: Intake port openings.',
      });

      const exhPort = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.16));
      exhPort.position.set(side * (headW * 0.48), headBaseY - 0.02, pz);
      headTiltGroup.add(exhPort);
      registerPartMesh({
        partId: 'headers',
        mesh: exhPort,
        materialKind: 'castIron',
        feaBaseStress: 0.84,
        thermalHex: 0xef4444,
        thermalEmissiveHex: 0xdc2626,
        thermalEmissiveIntensity: 0.65,
        gdtColorHex: 0xef4444,
        subPartLabel: `Exhaust Port Opening #${pi + 1}`,
        subPartMaterial: '356-T6 Exhaust Port Pocket',
        subPartDimensions: '1.50" exhaust valve throat · 3/8" flange interface',
        subPartNote: 'Callout #9: Exhaust port openings.',
      });

      const plugWell = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.08, 12));
      plugWell.position.set(side * (headW * 0.38), headBaseY + 0.04, pz + 0.1);
      plugWell.rotation.z = -side * 0.85;
      headTiltGroup.add(plugWell);
      registerPartMesh({
        partId: 'camless-heads',
        mesh: plugWell,
        materialKind: 'machinedSteel',
        feaBaseStress: 0.62,
        thermalHex: 0xf97316,
        thermalEmissiveHex: 0x9a3412,
        thermalEmissiveIntensity: 0.4,
        gdtColorHex: 0x60a5fa,
        subPartLabel: `Integrated Spark Plug Well #${pi + 1}`,
        subPartMaterial: 'Nickel-Plated Steel Shell / 14mm Thread',
        subPartDimensions: '14mm × .750 reach (SOURCED)',
        subPartNote: 'Callout #10: Integrated spark plug well.',
      });

      const ceramicTip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.12, 12));
      ceramicTip.position.set(side * (headW * 0.48), headBaseY + 0.09, pz + 0.1);
      ceramicTip.rotation.z = -side * 0.85;
      headTiltGroup.add(ceramicTip);
      registerPartMesh({
        partId: 'camless-heads',
        mesh: ceramicTip,
        materialKind: 'ceramicSparkPlug',
        feaBaseStress: 0.3,
        thermalHex: 0xf59e0b,
        thermalEmissiveHex: 0x78350f,
        thermalEmissiveIntensity: 0.25,
        gdtColorHex: 0x60a5fa,
        subPartLabel: `Alumina Ceramic Spark Plug #${pi + 1}`,
        subPartMaterial: '95% Alumina Ceramic Insulator',
        subPartDimensions: '14mm × .750 reach · Ribbed flashover guard',
        subPartNote: 'Recessed into outer spark plug pocket.',
      });
    });

    if (profile.headStyle === 'camless-solenoid') {
      const bridgePad = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 2.12));
      bridgePad.position.set(0, headBaseY + 0.18, 0);
      headTiltGroup.add(bridgePad);
      registerPartMesh({
        partId: 'camless-heads',
        mesh: bridgePad,
        materialKind: 'polishedAluminum',
        feaBaseStress: 0.45,
        thermalHex: 0xeab308,
        thermalEmissiveHex: 0x713f12,
        thermalEmissiveIntensity: 0.24,
        gdtColorHex: 0x60a5fa,
        subPartLabel: 'Camless Valve Deck Actuator Bridge',
        subPartMaterial: '6061-T6 Polished Aluminum',
        subPartDimensions: '500mm precision bored deck',
        subPartNote: 'Anchors all 8 vertical solenoid pedestals per head bank.',
      });

      // CNC Machined Open Perimeter Valve Pocket Rim around Performer 60909 Head
      [-0.25, 0.25].forEach((rx) => {
        const pocketWall = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 2.14));
        pocketWall.position.set(rx, headBaseY + 0.22, 0);
        headTiltGroup.add(pocketWall);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: pocketWall,
          materialKind: 'polishedAluminum',
          feaBaseStress: 0.32,
          thermalHex: 0xeab308,
          thermalEmissiveHex: 0x713f12,
          thermalEmissiveIntensity: 0.16,
          gdtColorHex: 0x60a5fa,
          subPartLabel: 'CNC Head Valve Pocket Rim',
          subPartMaterial: 'Machined 356-T6 Aluminum',
          subPartDimensions: 'Milled open rocker/spring gallery',
          subPartNote: 'Frames exposed coil springs and vertical solenoids like Ray’s photo.',
        });
      });

      const solX = side * 1.02;
      const solBaseY = 1.66;
      const bankCylNums = side === -1 ? LEFT_CYL_NUMS : RIGHT_CYL_NUMS;

      solenoidZCoords.forEach((sz, idx) => {
        const intake = isIntakeIdx(idx);
        const pairIdx = Math.floor(idx / 2);
        const cylNum = bankCylNums[pairIdx] ?? 1;
        const phaseOffsetDeg = getCylinderPhaseOffsetDeg(cylNum);

        // Rigid Vertical Machined Pedestal Tower connecting solenoid base squarely into 45° head deck
        const pedTower = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.105, 0.34, 16));
        pedTower.position.set(solX, solBaseY - 0.16, sz);
        engineGroup.add(pedTower);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: pedTower,
          materialKind: 'brushedAluminum',
          feaBaseStress: 0.42,
          thermalHex: 0xf59e0b,
          thermalEmissiveHex: 0x78350f,
          thermalEmissiveIntensity: 0.2,
          gdtColorHex: 0x60a5fa,
          subPartLabel: `Machined Solenoid Deck Pedestal #${idx + 1}`,
          subPartMaterial: '6061-T6 CNC Billet Seat Pocket',
          subPartDimensions: 'Vertical deck pocket · Zero gap mount',
          subPartNote: 'Rigidly seats return spring & vertical solenoid body on 23° head.',
        });

        // Chrome Lower Spring Retainer Washer
        const springRetainer = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.024, 16));
        springRetainer.position.set(solX, solBaseY + 0.012, sz);
        engineGroup.add(springRetainer);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: springRetainer,
          materialKind: 'machinedSteel',
          feaBaseStress: 0.4,
          thermalHex: 0xf59e0b,
          thermalEmissiveHex: 0x78350f,
          thermalEmissiveIntensity: 0.15,
          gdtColorHex: 0x60a5fa,
          subPartLabel: 'Hardened Valve Spring Locator Cup',
          subPartMaterial: '4140 Billet Spring Seat',
          subPartDimensions: 'Ø1.30" OD stepped locator',
          subPartNote: 'Centers helical coil spring at base of solenoid.',
        });

        // Helical Valve Return Spring (anchored cleanly at base Y = solBaseY + 0.02 so scale.y compresses downward!)
        const springMesh = new THREE.Mesh(sharedSpringGeo.clone());
        springMesh.position.set(solX, solBaseY + 0.02, sz);
        engineGroup.add(springMesh);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: springMesh,
          materialKind: 'chromeSpring',
          feaBaseStress: 0.56,
          thermalHex: 0xf59e0b,
          thermalEmissiveHex: 0x78350f,
          thermalEmissiveIntensity: 0.22,
          gdtColorHex: 0x60a5fa,
          subPartLabel: `Helical Valve Return Spring · Cyl #${cylNum} (${intake ? 'I' : 'E'})`,
          subPartMaterial: 'Chrome-Silicon Spring Wire',
          subPartDimensions: 'Ø1.25" OD · 4.0 turns · Compresses w/ actuation',
          subPartNote: 'Callout #5: Compresses cleanly during valve actuation.',
        });

        // Upper Spring Collar + Polished Vertical Solenoid Housing
        const solCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.055, 16));
        solCollar.position.set(solX, solBaseY + 0.22, sz);
        engineGroup.add(solCollar);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: solCollar,
          materialKind: 'polishedAluminum',
          feaBaseStress: 0.34,
          thermalHex: 0x3b82f6,
          thermalEmissiveHex: 0x1e3a8a,
          thermalEmissiveIntensity: 0.16,
          gdtColorHex: 0x38bdf8,
          subPartLabel: 'Upper Solenoid Retainer Flange',
          subPartMaterial: 'Polished 6061-T6 Aluminum',
          subPartDimensions: 'Upper spring shoulder mount',
          subPartNote: 'Secures solenoid core above helical spring.',
        });

        const solBody = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.34, 18));
        solBody.position.set(solX, solBaseY + 0.4, sz);
        engineGroup.add(solBody);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: solBody,
          materialKind: 'polishedAluminum',
          feaBaseStress: 0.36,
          thermalHex: 0x3b82f6,
          thermalEmissiveHex: 0x1e3a8a,
          thermalEmissiveIntensity: 0.18,
          gdtColorHex: 0x38bdf8,
          subPartLabel: `Vertical Solenoid Actuator · Cyl #${cylNum} (${intake ? 'Intake' : 'Exhaust'})`,
          subPartMaterial: 'Polished Billet Aluminum / Electromagnet Core',
          subPartDimensions: 'Vertical Y-axis · E-I-I-E-E-I-I-E order',
          subPartNote: 'Callout #4: Vertical solenoid valve actuators firing in 1-8-4-3-6-5-7-2.',
        });

        // Moving Plunger Rod inside spring & extending above top cap during actuation!
        const plungerMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.66, 12));
        const basePlungerY = solBaseY + 0.33;
        plungerMesh.position.set(solX, basePlungerY, sz);
        engineGroup.add(plungerMesh);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: plungerMesh,
          materialKind: 'machinedSteel',
          feaBaseStress: 0.44,
          thermalHex: 0x38bdf8,
          thermalEmissiveHex: 0x0c4a6e,
          thermalEmissiveIntensity: 0.14,
          gdtColorHex: 0x38bdf8,
          subPartLabel: `Solenoid Plunger Shaft · Cyl #${cylNum}`,
          subPartMaterial: 'Nitride Stainless Armature Rod',
          subPartDimensions: '0.5× cam timing stroke',
          subPartNote: 'Visibly strokes downward to open poppet valve.',
        });

        // Glowing Firing Status Ring Collar around top of solenoid housing
        const pulseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.022, 16));
        pulseCollar.position.set(solX, solBaseY + 0.56, sz);
        engineGroup.add(pulseCollar);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: pulseCollar,
          materialKind: intake ? 'blueAnodizedCap' : 'warmBrass',
          feaBaseStress: 0.2,
          thermalHex: 0x0ea5e9,
          thermalEmissiveHex: 0x0ea5e9,
          thermalEmissiveIntensity: 0.12,
          gdtColorHex: 0x38bdf8,
          subPartLabel: `Solenoid Coil Activation Collar #${idx + 1}`,
          subPartMaterial: 'Anodized Actuator Ring',
          subPartDimensions: 'Synced 0.5× cam pulse',
          subPartNote: 'Pulses when valve solenoid energizes.',
        });

        // Stepped Silver Cap + Extended Chrome Valve Actuator Tip protruding ABOVE Black Rail (matching Ray's photo!)
        const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.058, 0.095, 18));
        topCap.position.set(solX, solBaseY + 0.655, sz);
        engineGroup.add(topCap);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: topCap,
          materialKind: intake ? 'blueAnodizedCap' : 'polishedAluminum',
          feaBaseStress: 0.22,
          thermalHex: 0x0ea5e9,
          thermalEmissiveHex: 0x0c4a6e,
          thermalEmissiveIntensity: 0.12,
          gdtColorHex: 0x38bdf8,
          subPartLabel: `${intake ? 'Blue Anodized Intake' : 'Machined Silver Exhaust'} Solenoid Cap`,
          subPartMaterial: intake ? '6061-T6 Type-II Blue Anodized' : 'Polished 6061-T6 Aluminum',
          subPartDimensions: 'E-I-I-E-E-I-I-E solenoid bank',
          subPartNote: 'Upper stepped solenoid cap protruding above black driver rail.',
        });

        animatedSolenoids.push({
          cylinderNumber: cylNum,
          isIntake: intake,
          phaseOffsetDeg,
          plungerMesh,
          springMesh,
          pulseCollar,
          basePlungerY,
        });

        // Waterproof Deutsch Sealed Connector Boot
        const connPlug = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.056, 0.065));
        connPlug.position.set(solX + side * 0.078, solBaseY + 0.48, sz);
        engineGroup.add(connPlug);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: connPlug,
          materialKind: 'rubberMatte',
          feaBaseStress: 0.15,
          thermalHex: 0x0284c7,
          thermalEmissiveHex: 0x0c4a6e,
          thermalEmissiveIntensity: 0.08,
          gdtColorHex: 0x38bdf8,
          subPartLabel: `Waterproof Solenoid Connector #${idx + 1}`,
          subPartMaterial: 'Deutsch DT Sealed Polymer',
          subPartDimensions: 'IP67 sealed 2-pin actuator lead',
          subPartNote: 'Callout #6: Waterproof connectors.',
        });
      });

      // Axial Black Anodized EFI / Driver Bus Rail clamped cleanly along solenoid shoulders
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.068, 2.02));
      topRail.position.set(solX, solBaseY + 0.575, 0);
      engineGroup.add(topRail);
      registerPartMesh({
        partId: 'camless-heads',
        mesh: topRail,
        materialKind: 'blackAnodized',
        feaBaseStress: 0.24,
        thermalHex: 0x3b82f6,
        thermalEmissiveHex: 0x1e3a8a,
        thermalEmissiveIntensity: 0.12,
        gdtColorHex: 0x38bdf8,
        subPartLabel: 'EFI Injector & Solenoid Driver Bus Rail',
        subPartMaterial: 'Black Anodized 6061-T6 Extrusion',
        subPartDimensions: 'Length 19.685" · -8 AN billet ports · 45 PSI rail',
        subPartNote: 'Callout #1: Black axial top rail along all 8 solenoids per bank.',
      });

      // Blue + Red Anodized -8 AN Fittings & Braided Stainless Flex Hose sweeping neatly to rear
      const blueAnFitGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.085, 6);
      blueAnFitGeo.rotateX(Math.PI / 2);
      const blueAnFront = new THREE.Mesh(blueAnFitGeo);
      blueAnFront.position.set(solX, solBaseY + 0.665, 1.045);
      engineGroup.add(blueAnFront);
      registerPartMesh({
        partId: 'camless-heads',
        mesh: blueAnFront,
        materialKind: 'blueAnodizedCap',
        feaBaseStress: 0.16,
        thermalHex: 0x0ea5e9,
        thermalEmissiveHex: 0x0c4a6e,
        thermalEmissiveIntensity: 0.08,
        gdtColorHex: 0x38bdf8,
        subPartLabel: '-8 AN Blue Anodized Rail Fitting (Front)',
        subPartMaterial: '6061-T6 Anodized Aluminum',
        subPartDimensions: '3/4-16 UNF -8 AN flare',
        subPartNote: 'Pressurized EFI rail crossover.',
      });

      const redAnRear = new THREE.Mesh(blueAnFitGeo.clone());
      redAnRear.position.set(solX, solBaseY + 0.665, -1.045);
      engineGroup.add(redAnRear);
      registerPartMesh({
        partId: 'camless-heads',
        mesh: redAnRear,
        materialKind: 'redAnodized',
        feaBaseStress: 0.16,
        thermalHex: 0xef4444,
        thermalEmissiveHex: 0x7f1d1d,
        thermalEmissiveIntensity: 0.08,
        gdtColorHex: 0x38bdf8,
        subPartLabel: '-8 AN Red Anodized Return Fitting (Rear)',
        subPartMaterial: '6061-T6 Red Anodized Aluminum',
        subPartDimensions: '45 PSI fuel return line',
        subPartNote: 'Connects braided stainless line cleanly to rear bulkhead.',
      });

      const braidedCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(solX, solBaseY + 0.665, -1.07),
        new THREE.Vector3(solX * 0.78, solBaseY + 0.56, -1.26),
        new THREE.Vector3(side * 0.42, solBaseY + 0.36, -1.22),
      ]);
      const braidedLine = new THREE.Mesh(new THREE.TubeGeometry(braidedCurve, 18, 0.025, 10, false));
      engineGroup.add(braidedLine);
      registerPartMesh({
        partId: 'camless-heads',
        mesh: braidedLine,
        materialKind: 'machinedSteel',
        feaBaseStress: 0.12,
        thermalHex: 0x38bdf8,
        thermalEmissiveHex: 0x0c4a6e,
        thermalEmissiveIntensity: 0.06,
        gdtColorHex: 0x38bdf8,
        subPartLabel: 'Braided Stainless -8 AN Fuel Line',
        subPartMaterial: '304 Stainless Steel Braid over PTFE',
        subPartDimensions: '45 PSI / 43.5 PSI MPFI · 12.0 AFR feed',
        subPartNote: 'Feeds sequential direct injectors along both banks.',
      });

      // 4 Top-Mounted Direct Injectors angled cleanly into intake port runners
      [-0.78, -0.26, 0.26, 0.78].forEach((iz, ii) => {
        const cylNum = bankCylNums[ii] ?? 1;
        const inj = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.22, 12));
        inj.position.set(side * 0.66, 1.78, iz);
        inj.rotation.z = side * 0.42;
        engineGroup.add(inj);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: inj,
          materialKind: 'blueAnodizedCap',
          feaBaseStress: 0.2,
          thermalHex: 0x0ea5e9,
          thermalEmissiveHex: 0x0c4a6e,
          thermalEmissiveIntensity: 0.1,
          gdtColorHex: 0x38bdf8,
          subPartLabel: `Top-Mounted Direct Injector · Cyl #${cylNum}`,
          subPartMaterial: 'Stainless Body / Anodized Blue EV14 Body',
          subPartDimensions: '42 lb/hr @ 43.5 PSI · 12.0 AFR sequential',
          subPartNote: 'Callout #2: Sprays fuel strictly in 1-8-4-3-6-5-7-2 order.',
        });
      });
    } else {
      const coverMatKind: PbrMaterialKind =
        profile.headStyle === 'chrome-bbc-cover' || profile.headStyle === 'boxer-dohc'
          ? 'polishedAluminum'
          : profile.headStyle === 'ls-coil-near-plug'
            ? 'brushedAluminum'
            : 'polishedBlower';

      const vc = new THREE.Mesh(new THREE.BoxGeometry(headW * 0.86, 0.24, headLen - 0.1));
      vc.position.set(0, headBaseY + 0.28, 0);
      headTiltGroup.add(vc);
      registerPartMesh({
        partId: 'camless-heads',
        mesh: vc,
        materialKind: coverMatKind,
        feaBaseStress: 0.28,
        thermalHex: 0xeab308,
        thermalEmissiveHex: 0x713f12,
        thermalEmissiveIntensity: 0.2,
        gdtColorHex: 0x60a5fa,
        subPartLabel: `${profile.engineId} Valve Cover`,
        subPartMaterial: coverMatKind === 'polishedAluminum' ? 'Fabricated Polished Aluminum' : 'Finned Die-Cast Aluminum',
        subPartDimensions: 'Perimeter bolted w/ silicone seal',
        subPartNote: 'Translucent in CUTAWAY / X-RAY to reveal valves.',
        isShell: true,
      });

      if (profile.headStyle === 'ls-coil-near-plug') {
        const coilBracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, headLen - 0.22));
        coilBracket.position.set(0, headBaseY + 0.43, 0);
        headTiltGroup.add(coilBracket);
        registerPartMesh({
          partId: 'camless-heads',
          mesh: coilBracket,
          materialKind: 'blackAnodized',
          feaBaseStress: 0.2,
          thermalHex: 0x3b82f6,
          thermalEmissiveHex: 0x1e3a8a,
          thermalEmissiveIntensity: 0.1,
          gdtColorHex: 0x60a5fa,
          subPartLabel: 'LS Coil-Near-Plug Rail & 4 Coils',
          subPartMaterial: 'Black Anodized Bracket / Coils',
          subPartDimensions: '4 coils per bank',
          subPartNote: 'LS Gen III/IV/V coil pack layout.',
        });
      }
    }
  });
  sharedSpringGeo.dispose();

  // --------------------------------------------------------------------------
  // 4. INDUCTION & WEIAND #7136 CONTOURED BLOWER MANIFOLD + HORN & BUGCATCHER
  // --------------------------------------------------------------------------
  if (profile.induction === 'weiand-671') {
    const valleyBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.2, 2.02));
    valleyBase.position.set(0, 1.56, 0);
    engineGroup.add(valleyBase);
    registerPartMesh({
      partId: 'intake',
      mesh: valleyBase,
      materialKind: 'brushedAluminum',
      feaBaseStress: 0.28,
      thermalHex: 0x06b6d4,
      thermalEmissiveHex: 0x164e63,
      thermalEmissiveIntensity: 0.12,
      gdtColorHex: 0xf59e0b,
      subPartLabel: 'Weiand #7136 Valley Manifold Base & Plenum',
      subPartMaterial: 'Cast 356-T6 Aluminum',
      subPartDimensions: 'Height 3.6875" -> 12.7125" vs 12.763277" apex (Δ 0.0508" NEEDING RAY\'S MEASUREMENT)',
      subPartNote: 'Bolt pattern & footprint NEEDING RAY\'S MEASUREMENT.',
    });

    // 8 Straight-Cut Intake Runners bridging squarely into head intake port windows
    ([-1, 1] as const).forEach((side) => {
      [-0.78, -0.26, 0.26, 0.78].forEach((rz, ri) => {
        const runner = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.145, 0.22));
        runner.position.set(side * 0.44, 1.58, rz);
        runner.rotation.z = -side * 0.22;
        engineGroup.add(runner);
        registerPartMesh({
          partId: 'intake',
          mesh: runner,
          materialKind: 'brushedAluminum',
          feaBaseStress: 0.24,
          thermalHex: 0x0ea5e9,
          thermalEmissiveHex: 0x0c4a6e,
          thermalEmissiveIntensity: 0.1,
          gdtColorHex: 0xf59e0b,
          subPartLabel: `Straight-Cut Intake Runner #${ri + 1}`,
          subPartMaterial: 'Cast 356-T6 Aluminum',
          subPartDimensions: '#7201 Gasket 1.280" × 2.090"',
          subPartNote: 'Callout #7: Bridges pressurized blower plenum cleanly to head intake port.',
        });
      });
    });

    [-0.36, 0.36].forEach((fx) => {
      [-0.86, -0.52, -0.18, 0.18, 0.52, 0.86].forEach((fz) => {
        queueHexBolt(fx, 1.67, fz, 0, 0, 0, 0.95);
      });
    });

    // Machined Aluminum Thermostat Housing + 45° Water Neck bolted cleanly onto front manifold valley!
    const tstatBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.08, 16));
    tstatBase.position.set(-0.08, 1.68, 0.96);
    engineGroup.add(tstatBase);
    registerPartMesh({
      partId: 'radiator',
      mesh: tstatBase,
      materialKind: 'polishedAluminum',
      feaBaseStress: 0.16,
      thermalHex: 0xf59e0b,
      thermalEmissiveHex: 0x78350f,
      thermalEmissiveIntensity: 0.22,
      gdtColorHex: 0x38bdf8,
      subPartLabel: 'Billet Thermostat Housing Base (192°F ECT)',
      subPartMaterial: 'Polished 6061-T6 Aluminum',
      subPartDimensions: '180°F/192°F thermostat outlet boss',
      subPartNote: 'Mounts directly on front manifold coolant crossover.',
    });

    const tstatNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.18, 14));
    tstatNeck.position.set(-0.14, 1.72, 1.02);
    tstatNeck.rotation.z = 0.62;
    tstatNeck.rotation.x = 0.72;
    engineGroup.add(tstatNeck);
    registerPartMesh({
      partId: 'radiator',
      mesh: tstatNeck,
      materialKind: 'polishedAluminum',
      feaBaseStress: 0.14,
      thermalHex: 0xf59e0b,
      thermalEmissiveHex: 0x78350f,
      thermalEmissiveIntensity: 0.22,
      gdtColorHex: 0x38bdf8,
      subPartLabel: 'Upper Thermostat Swivel Water Neck',
      subPartMaterial: 'Polished Billet Aluminum',
      subPartDimensions: '1.50" OD barbed hose neck',
      subPartNote: 'Upper radiator hose clamps solidly onto this aluminum neck.',
    });

    // Contoured Ribbed Weiand 6-71 Supercharger Case (ExtrudeGeometry)
    const blowerCase = new THREE.Mesh(createBlowerCaseGeometry(1.46));
    blowerCase.position.set(0, 1.9, 0.02);
    engineGroup.add(blowerCase);
    registerPartMesh({
      partId: 'intake',
      mesh: blowerCase,
      materialKind: 'polishedBlower',
      feaBaseStress: 0.24,
      thermalHex: 0x0ea5e9,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.12,
      gdtColorHex: 0xf59e0b,
      subPartLabel: 'Weiand 6-71 Ribbed Blower Housing (#7136)',
      subPartMaterial: 'Polished Ribbed Cast Aluminum',
      subPartDimensions: 'Height 3.6875" (SOURCED) · Footprint NEEDING RAY\'S MEASUREMENT',
      subPartNote: 'Contoured twin-lobe blower housing mounted solidly on manifold base.',
      isShell: true,
    });

    // Top + Flank Cooling Ribs
    [-0.24, -0.16, -0.08, 0, 0.08, 0.16, 0.24].forEach((fx) => {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.048, 1.44));
      fin.position.set(fx, 2.13, 0.02);
      engineGroup.add(fin);
      registerPartMesh({
        partId: 'intake',
        mesh: fin,
        materialKind: 'polishedAluminum',
        feaBaseStress: 0.16,
        thermalHex: 0x0ea5e9,
        thermalEmissiveHex: 0x0c4a6e,
        thermalEmissiveIntensity: 0.08,
        gdtColorHex: 0xf59e0b,
        subPartLabel: 'Weiand #7136 Longitudinal Fin Rib',
        subPartMaterial: 'Polished 356-T6 Aluminum',
        subPartDimensions: 'Machined Roots rotor cooling fin',
        subPartNote: 'Matches ribbed top & sides in Ray’s hot rod photo.',
      });
    });

    [-0.385, 0.385].forEach((sx) => {
      [1.79, 1.9, 2.01].forEach((sy) => {
        const srib = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.026, 1.42));
        srib.position.set(sx, sy, 0.02);
        engineGroup.add(srib);
        registerPartMesh({
          partId: 'intake',
          mesh: srib,
          materialKind: 'polishedAluminum',
          feaBaseStress: 0.15,
          thermalHex: 0x0ea5e9,
          thermalEmissiveHex: 0x0c4a6e,
          thermalEmissiveIntensity: 0.07,
          gdtColorHex: 0xf59e0b,
          subPartLabel: '6-71 Side Cooling Fin Rib',
          subPartMaterial: 'Polished Cast Aluminum',
          subPartDimensions: '3-rib longitudinal flank array',
          subPartNote: 'Dissipates Roots charge compression heat.',
        });
      });
    });

    // Front & Rear Blower Bearing Plates + Cogged Drive Snout
    [-0.75, 0.77].forEach((pz) => {
      const endPlate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.44, 0.07));
      endPlate.position.set(0, 1.9, pz);
      engineGroup.add(endPlate);
      registerPartMesh({
        partId: 'intake',
        mesh: endPlate,
        materialKind: 'polishedAluminum',
        feaBaseStress: 0.24,
        thermalHex: 0x0284c7,
        thermalEmissiveHex: 0x0c4a6e,
        thermalEmissiveIntensity: 0.08,
        gdtColorHex: 0xf59e0b,
        subPartLabel: '6-71 Blower Billet Bearing Plate',
        subPartMaterial: '6061-T6 Polished Aluminum',
        subPartDimensions: 'Locates dual rotor shaft bearings',
        subPartNote: 'Bolted front/rear gear drive plates.',
      });
    });

    const snoutGeo = new THREE.CylinderGeometry(0.11, 0.145, 0.62, 20);
    snoutGeo.rotateX(Math.PI / 2);
    const blowerSnout = new THREE.Mesh(snoutGeo);
    blowerSnout.position.set(0, 1.9, 1.09);
    engineGroup.add(blowerSnout);
    registerPartMesh({
      partId: 'intake',
      mesh: blowerSnout,
      materialKind: 'polishedAluminum',
      feaBaseStress: 0.34,
      thermalHex: 0x0284c7,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.1,
      gdtColorHex: 0xf59e0b,
      subPartLabel: 'Blower Front Drive Snout & Coupler',
      subPartMaterial: 'Polished Billet 6061-T6',
      subPartDimensions: 'Couples HTD cog pulley to rotors',
      subPartNote: 'Feeds blower pulley cleanly in FEAD belt plane.',
    });

    // Prominent Forward Polished Horizontal Intake Horn (matching Ray's hot rod photo!)
    const fwdHornBridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.34));
    fwdHornBridge.position.set(0, 2.06, 0.72);
    engineGroup.add(fwdHornBridge);
    registerPartMesh({
      partId: 'intake',
      mesh: fwdHornBridge,
      materialKind: 'polishedAluminum',
      feaBaseStress: 0.16,
      thermalHex: 0x38bdf8,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.08,
      gdtColorHex: 0xf59e0b,
      subPartLabel: 'Forward Intake Horn Neck Bridge',
      subPartMaterial: 'Polished Cast Aluminum',
      subPartDimensions: 'Seals front inlet neck to 6-71 plenum',
      subPartNote: 'Structural bridge supporting forward velocity horn.',
    });

    const fwdHornPts = [
      new THREE.Vector2(0.125, -0.32),
      new THREE.Vector2(0.132, 0.16),
      new THREE.Vector2(0.148, 0.44),
      new THREE.Vector2(0.185, 0.56),
      new THREE.Vector2(0.145, 0.56),
      new THREE.Vector2(0.118, 0.24),
    ];
    const fwdHornGeo = new THREE.LatheGeometry(fwdHornPts, 28);
    fwdHornGeo.rotateX(Math.PI / 2);
    const fwdHorn = new THREE.Mesh(fwdHornGeo);
    fwdHorn.position.set(0, 2.08, 1.24);
    engineGroup.add(fwdHorn);
    registerPartMesh({
      partId: 'intake',
      mesh: fwdHorn,
      materialKind: 'polishedAluminum',
      feaBaseStress: 0.14,
      thermalHex: 0x38bdf8,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.08,
      gdtColorHex: 0xf59e0b,
      subPartLabel: 'Forward Polished Horizontal Intake Horn',
      subPartMaterial: 'Spun Polished 6061 Aluminum',
      subPartDimensions: 'Sleek extended bellmouth inlet horn',
      subPartNote: 'Matches prominent horizontal front polished intake horn in Ray’s photo.',
    });

    // Top 2x4 Adapter Plate (#7161) + Twin Throttle Bores w/ Brass Butterflies + Top Finned Bugcatcher Scoop
    const adapterPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.075, 0.72));
    adapterPlate.position.set(0, 2.18, -0.02);
    engineGroup.add(adapterPlate);
    registerPartMesh({
      partId: 'intake',
      mesh: adapterPlate,
      materialKind: 'brushedAluminum',
      feaBaseStress: 0.18,
      thermalHex: 0x38bdf8,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.08,
      gdtColorHex: 0xf59e0b,
      subPartLabel: 'Top 2x4 Adapter Plate (#7161 — NOT the manifold)',
      subPartMaterial: 'Machined Billet Aluminum',
      subPartDimensions: 'Twin 4-bbl flange pattern',
      subPartNote: 'Per Ray: Weiand #7161 is top 2x4 adapter plate, NOT the manifold.',
    });

    [-0.14, 0.14].forEach((bx) => {
      const boreRing = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.13, 20));
      boreRing.position.set(bx, 2.27, -0.06);
      engineGroup.add(boreRing);
      registerPartMesh({
        partId: 'intake',
        mesh: boreRing,
        materialKind: 'polishedAluminum',
        feaBaseStress: 0.15,
        thermalHex: 0x38bdf8,
        thermalEmissiveHex: 0x0c4a6e,
        thermalEmissiveIntensity: 0.06,
        gdtColorHex: 0xf59e0b,
        subPartLabel: 'Twin Throttle Bore Venturi',
        subPartMaterial: 'Polished Aluminum',
        subPartDimensions: 'Twin 65mm throttle bores',
        subPartNote: 'Feeds dual Roots rotor intake chamber.',
      });

      const butterfly = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.014, 16));
      butterfly.position.set(bx, 2.3, -0.06);
      butterfly.rotation.x = 0.25;
      engineGroup.add(butterfly);
      registerPartMesh({
        partId: 'intake',
        mesh: butterfly,
        materialKind: 'warmBrass',
        feaBaseStress: 0.12,
        thermalHex: 0x38bdf8,
        thermalEmissiveHex: 0x0c4a6e,
        thermalEmissiveIntensity: 0.05,
        gdtColorHex: 0xf59e0b,
        subPartLabel: 'Brass Throttle Butterfly Plate',
        subPartMaterial: 'Half-Hard C260 Brass',
        subPartDimensions: 'Synchronized dual-shaft linkage',
        subPartNote: 'Controls intake air charge.',
      });
    });

    // Twin-Barrel Polished Bugcatcher Scoop Hat on Top
    const scoopBody = new THREE.Mesh(createBugcatcherScoopGeometry(0.62, 0.68));
    scoopBody.position.set(0, 2.47, 0.0);
    engineGroup.add(scoopBody);
    registerPartMesh({
      partId: 'intake',
      mesh: scoopBody,
      materialKind: 'polishedAluminum',
      feaBaseStress: 0.14,
      thermalHex: 0x38bdf8,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.08,
      gdtColorHex: 0xf59e0b,
      subPartLabel: 'Twin-Barrel Polished Bugcatcher Scoop',
      subPartMaterial: 'Polished Cast 356 Aluminum',
      subPartDimensions: 'Dual intake bores w/ twin brass blades',
      subPartNote: 'Matches dual-barrel bugcatcher scoop on Ray’s hot rod engine.',
    });

    [-0.14, 0.14].forEach((sx) => {
      const barrelInner = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.06, 18));
      barrelInner.rotation.x = Math.PI / 2;
      barrelInner.position.set(sx, 2.46, 0.34);
      engineGroup.add(barrelInner);
      registerPartMesh({
        partId: 'intake',
        mesh: barrelInner,
        materialKind: 'blackAnodized',
        feaBaseStress: 0.1,
        thermalHex: 0x0284c7,
        thermalEmissiveHex: 0x0c4a6e,
        thermalEmissiveIntensity: 0.05,
        gdtColorHex: 0xf59e0b,
        subPartLabel: 'Bugcatcher Intake Throat Sleeve',
        subPartMaterial: 'Hard Anodized Throat Bore',
        subPartDimensions: 'Dual ram-air entry ports',
        subPartNote: 'High-CFM forward airflow induction throat.',
      });

      const frontBlade = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.014, 16));
      frontBlade.position.set(sx, 2.46, 0.355);
      frontBlade.rotation.x = 0.35;
      engineGroup.add(frontBlade);
      registerPartMesh({
        partId: 'intake',
        mesh: frontBlade,
        materialKind: 'polishedAluminum',
        feaBaseStress: 0.08,
        thermalHex: 0x38bdf8,
        thermalEmissiveHex: 0x0c4a6e,
        thermalEmissiveIntensity: 0.04,
        gdtColorHex: 0xf59e0b,
        subPartLabel: 'Bugcatcher Butterfly Throttle Disc',
        subPartMaterial: 'Machined 6061 Aluminum',
        subPartDimensions: 'Linked twin-barrel air blade',
        subPartNote: 'Visible inside twin forward bugcatcher bores like Ray’s photo.',
      });
    });
  } else if (profile.induction === 'mpfi-camless') {
    const plenum = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 1.92));
    plenum.position.set(0, 1.6, 0);
    engineGroup.add(plenum);
    registerPartMesh({
      partId: 'intake',
      mesh: plenum,
      materialKind: 'brushedAluminum',
      feaBaseStress: 0.26,
      thermalHex: 0x0ea5e9,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.12,
      gdtColorHex: 0xf59e0b,
      subPartLabel: `${profile.engineId} Billet MPFI Valley Plenum`,
      subPartMaterial: 'CNC 6061-T6 Billet Aluminum',
      subPartDimensions: '8 individual port runners',
      subPartNote: 'Sequential MPFI plenum.',
    });
    const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.24, 24));
    tb.rotation.x = Math.PI / 2;
    tb.position.set(0, 1.64, 1.06);
    engineGroup.add(tb);
    registerPartMesh({
      partId: 'intake',
      mesh: tb,
      materialKind: 'polishedAluminum',
      feaBaseStress: 0.14,
      thermalHex: 0x38bdf8,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.08,
      gdtColorHex: 0xf59e0b,
      subPartLabel: '92mm Billet Throttle Body',
      subPartMaterial: 'CNC Billet 6061-T6',
      subPartDimensions: 'Ø 92mm bore',
      subPartNote: 'Feeds sequential MPFI valley plenum.',
    });
    for (let i = 0; i < 4; i++) {
      const zPos = -0.69 + i * 0.46;
      ([-1, 1] as const).forEach((s) => {
        const runner = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.34, 16));
        runner.rotation.z = s * 0.38;
        runner.position.set(s * 0.44, 1.5, zPos);
        engineGroup.add(runner);
        registerPartMesh({
          partId: 'intake',
          mesh: runner,
          materialKind: 'brushedAluminum',
          feaBaseStress: 0.18,
          thermalHex: 0x0284c7,
          thermalEmissiveHex: 0x0c4a6e,
          thermalEmissiveIntensity: 0.1,
          gdtColorHex: 0xf59e0b,
          subPartLabel: 'CNC MPFI Runner Trumpet',
          subPartMaterial: '6061-T6 Aluminum',
          subPartDimensions: 'Equal-length individual runner',
          subPartNote: 'Feeds cylinder intake port.',
        });
      });
    }
  } else if (profile.induction === 'carb-dual-plane') {
    const dualPlane = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.26, 1.94));
    dualPlane.position.set(0, 1.56, 0);
    engineGroup.add(dualPlane);
    registerPartMesh({
      partId: 'intake',
      mesh: dualPlane,
      materialKind: 'brushedAluminum',
      feaBaseStress: 0.24,
      thermalHex: 0x06b6d4,
      thermalEmissiveHex: 0x164e63,
      thermalEmissiveIntensity: 0.12,
      gdtColorHex: 0xf59e0b,
      subPartLabel: 'High-Rise Dual-Plane Intake Manifold',
      subPartMaterial: 'Cast 356-T6 Aluminum',
      subPartDimensions: 'Square-bore 4150 flange',
      subPartNote: 'Dual-plane air-gap intake.',
    });
    const carbBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.42));
    carbBody.position.set(0, 1.8, 0);
    engineGroup.add(carbBody);
    registerPartMesh({
      partId: 'intake',
      mesh: carbBody,
      materialKind: 'machinedSteel',
      feaBaseStress: 0.12,
      thermalHex: 0x0284c7,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.08,
      gdtColorHex: 0xf59e0b,
      subPartLabel: '4-Barrel Carburetor Main Body',
      subPartMaterial: 'Dichromate Zinc Die-Cast',
      subPartDimensions: '4150 square-bore flange',
      subPartNote: 'Four-barrel mechanical secondary assembly.',
    });
    const airCleaner = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.18, 32));
    airCleaner.position.set(0, 2.02, 0);
    engineGroup.add(airCleaner);
    registerPartMesh({
      partId: 'intake',
      mesh: airCleaner,
      materialKind: 'polishedAluminum',
      feaBaseStress: 0.08,
      thermalHex: 0x0284c7,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.06,
      gdtColorHex: 0xf59e0b,
      subPartLabel: '14" Round Chrome Air Cleaner',
      subPartMaterial: 'Triple Chrome Plated Steel',
      subPartDimensions: 'Ø 14.0" × 3.0" element',
      subPartNote: 'Traditional open-element cleaner.',
    });
  } else if (profile.induction === 'ls-composite') {
    const lsPlenum = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 1.78));
    lsPlenum.position.set(0, 1.66, 0);
    engineGroup.add(lsPlenum);
    registerPartMesh({
      partId: 'intake',
      mesh: lsPlenum,
      materialKind: 'blackAnodized',
      feaBaseStress: 0.22,
      thermalHex: 0x0ea5e9,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.12,
      gdtColorHex: 0xf59e0b,
      subPartLabel: `${profile.engineId} Composite Intake Plenum`,
      subPartMaterial: 'PA66-GF30 Composite',
      subPartDimensions: 'Cathedral/rectangular runners',
      subPartNote: 'Composite cross-ram manifold.',
    });
    const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.22, 24));
    tb.rotation.x = Math.PI / 2;
    tb.position.set(0, 1.68, 0.98);
    engineGroup.add(tb);
    registerPartMesh({
      partId: 'intake',
      mesh: tb,
      materialKind: 'brushedAluminum',
      feaBaseStress: 0.12,
      thermalHex: 0x0284c7,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.06,
      gdtColorHex: 0xf59e0b,
      subPartLabel: '90mm Drive-by-Wire Throttle Body',
      subPartMaterial: 'Cast Aluminum',
      subPartDimensions: 'Ø 90mm bore',
      subPartNote: 'Front-entry LS throttle body.',
    });
  } else if (profile.induction === 'lsa-tvs-blower') {
    const tvsCase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.38, 1.66));
    tvsCase.position.set(0, 1.68, 0);
    engineGroup.add(tvsCase);
    registerPartMesh({
      partId: 'intake',
      mesh: tvsCase,
      materialKind: 'polishedBlower',
      feaBaseStress: 0.28,
      thermalHex: 0x0ea5e9,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.14,
      gdtColorHex: 0xf59e0b,
      subPartLabel: 'Eaton TVS1900 Supercharger Case',
      subPartMaterial: 'Cast A356 Aluminum',
      subPartDimensions: '1.9L/rev positive displacement',
      subPartNote: 'Factory intercooled blower housing.',
      isShell: true,
    });
    const icLid = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 1.5));
    icLid.position.set(0, 1.94, -0.04);
    engineGroup.add(icLid);
    registerPartMesh({
      partId: 'intake',
      mesh: icLid,
      materialKind: 'blackAnodized',
      feaBaseStress: 0.14,
      thermalHex: 0x38bdf8,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.1,
      gdtColorHex: 0xf59e0b,
      subPartLabel: 'LSA Air-to-Water Intercooler Lid',
      subPartMaterial: 'Ribbed Cast Aluminum',
      subPartDimensions: 'Dual front coolant ports',
      subPartNote: 'Intercooled charge air top cover.',
    });
  } else if (profile.induction === 'boxer-turbo') {
    const tmic = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.68));
    tmic.position.set(0, 1.56, -0.18);
    engineGroup.add(tmic);
    registerPartMesh({
      partId: 'intake',
      mesh: tmic,
      materialKind: 'radiatorCore',
      feaBaseStress: 0.18,
      thermalHex: 0x0ea5e9,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.14,
      gdtColorHex: 0xf59e0b,
      subPartLabel: 'Top-Mount Bar-and-Plate Intercooler',
      subPartMaterial: 'Brazed 3003 Aluminum Fin Core',
      subPartDimensions: '18.5" × 9.5" × 3.5" core',
      subPartNote: 'Feeds dual horizontal Boxer runners.',
    });
  }

  // --------------------------------------------------------------------------
  // 5. POLISHED 304 STAINLESS TUBULAR HEADERS (4-into-1 Left & Right) ('headers')
  // --------------------------------------------------------------------------
  ([-1, 1] as const).forEach((side) => {
    const flangeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.22, isBoxer ? 1.32 : 1.98),
    );
    flangeMesh.position.set(
      isBoxer ? side * 1.18 : side * 0.94,
      isBoxer ? crankAxisY - 0.14 : 1.38,
      0,
    );
    engineGroup.add(flangeMesh);
    registerPartMesh({
      partId: 'headers',
      mesh: flangeMesh,
      materialKind: 'stainlessHeader',
      feaBaseStress: 0.74,
      thermalHex: 0xf97316,
      thermalEmissiveHex: 0xdc2626,
      thermalEmissiveIntensity: 0.45,
      gdtColorHex: 0xef4444,
      subPartLabel: '3/8" Laser-Cut Exhaust Header Flange',
      subPartMaterial: '304 Stainless Steel (SHT-05)',
      subPartDimensions: '2.50" flange width · 0.375" thick (CALIBRATED)',
      subPartNote: 'Clamps primary tubes cleanly to 23° head exhaust ports.',
    });

    if (!isBoxer) {
      [-0.92, -0.38, -0.14, 0.14, 0.38, 0.92].forEach((fz) => {
        queueHexBolt(side * 0.98, 1.38, fz, 0, 0, Math.PI / 2, 0.85);
      });
    }

    const zPorts = isBoxer ? [-0.46, 0.46] : [0.78, 0.26, -0.26, -0.78];
    zPorts.forEach((zp, pi) => {
      const startPt = isBoxer
        ? new THREE.Vector3(side * 1.18, crankAxisY - 0.16, zp)
        : new THREE.Vector3(side * 0.94, 1.38, zp);
      const mid1 = isBoxer
        ? new THREE.Vector3(side * 1.36, crankAxisY - 0.42, zp * 0.6)
        : new THREE.Vector3(side * 1.32, 1.24, zp * 0.85 - 0.06);
      const mid2 = isBoxer
        ? new THREE.Vector3(side * 0.72, 0.46, zp * 0.25 + 0.18)
        : new THREE.Vector3(side * 1.28, 0.74, zp * 0.32 - 0.48);
      const endPt = isBoxer
        ? new THREE.Vector3(0.28, 1.36, 0.36)
        : new THREE.Vector3(side * 1.06, 0.46, -1.04);

      const curve = new THREE.CatmullRomCurve3([startPt, mid1, mid2, endPt]);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.058, 12, false);
      const tubeMesh = new THREE.Mesh(tubeGeo);
      engineGroup.add(tubeMesh);
      registerPartMesh({
        partId: 'headers',
        mesh: tubeMesh,
        materialKind: 'stainlessHeader',
        feaBaseStress: 0.88,
        thermalHex: 0xef4444,
        thermalEmissiveHex: 0xdc2626,
        thermalEmissiveIntensity: 0.65,
        gdtColorHex: 0xef4444,
        subPartLabel: `1.625" Mandrel-Bent Header Primary Tube #${pi + 1}`,
        subPartMaterial: 'Polished 304 Stainless Steel',
        subPartDimensions: '1.625" OD × 16-ga wall',
        subPartNote: 'Individual swept primary into 4-1 merge collector.',
      });
    });

    if (!isBoxer) {
      const collectorGeo = new THREE.CylinderGeometry(0.125, 0.108, 0.68, 18);
      collectorGeo.rotateX(Math.PI / 2);
      const collector = new THREE.Mesh(collectorGeo);
      collector.position.set(side * 1.11, 0.45, -1.32);
      collector.rotation.y = side * -0.18;
      engineGroup.add(collector);
      registerPartMesh({
        partId: 'headers',
        mesh: collector,
        materialKind: 'stainlessHeader',
        feaBaseStress: 0.82,
        thermalHex: 0xf97316,
        thermalEmissiveHex: 0xea580c,
        thermalEmissiveIntensity: 0.58,
        gdtColorHex: 0xef4444,
        subPartLabel: '4-into-1 Swept Megaphone Collector',
        subPartMaterial: 'Polished 304 Stainless Steel',
        subPartDimensions: '3.00" flared collector exit · wideband O2 bung',
        subPartNote: 'Swept hot-rod side-exit megaphone matching Ray’s photo.',
      });
    }
  });

  // --------------------------------------------------------------------------
  // 6. FRONT DRIVE: COPPER CRANK HUB STATOR, WATER PUMP, 0.5× CAM, VENTED COPPER ALT
  // --------------------------------------------------------------------------
  // Exposed-Copper Crank Hub Ring + Slotted Billet Outer Collar (matching Ray's hot rod front hub!)
  const crankCopperRingGeo = new THREE.CylinderGeometry(0.285, 0.285, 0.15, 28);
  crankCopperRingGeo.rotateX(Math.PI / 2);
  const crankCopperRing = new THREE.Mesh(crankCopperRingGeo);
  crankPulleyGroup.add(crankCopperRing);
  registerPartMesh({
    partId: 'pulleys',
    mesh: crankCopperRing,
    materialKind: 'copperWinding',
    feaBaseStress: 0.64,
    thermalHex: 0xf97316,
    thermalEmissiveHex: 0x7c2d12,
    thermalEmissiveIntensity: 0.25,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Front Crank Hub Copper Stator Core',
    subPartMaterial: 'Enameled OFHC Copper Coil Band',
    subPartDimensions: 'Visible slotted front crank hub · Dims NEEDING RAY\'S MEASUREMENT',
    subPartNote: 'Signature exposed-copper front crank hub ring matching Ray’s hot rod photo.',
  });

  // Outer Slotted Billet Flange Spokes + Stepped Center Hub
  const crankFlangeBackGeo = new THREE.CylinderGeometry(0.325, 0.325, 0.048, 28);
  crankFlangeBackGeo.rotateX(Math.PI / 2);
  const crankFlangeBack = new THREE.Mesh(crankFlangeBackGeo);
  crankFlangeBack.position.set(0, 0, -0.068);
  crankPulleyGroup.add(crankFlangeBack);
  registerPartMesh({
    partId: 'pulleys',
    mesh: crankFlangeBack,
    materialKind: 'machinedSteel',
    feaBaseStress: 0.72,
    thermalHex: 0x22c55e,
    thermalEmissiveHex: 0x14532d,
    thermalEmissiveIntensity: 0.14,
    gdtColorHex: 0x38bdf8,
    subPartLabel: '6.75" Crank Drive Hub Backplate (1.0×)',
    subPartMaterial: 'Machined Billet Steel',
    subPartDimensions: '1:1 crankshaft speed · 3-bolt center',
    subPartNote: 'Rear flange of slotted copper-wound front hub.',
  });

  const crankFlangeFrontGeo = new THREE.CylinderGeometry(0.195, 0.195, 0.19, 24);
  crankFlangeFrontGeo.rotateX(Math.PI / 2);
  const crankFlangeFront = new THREE.Mesh(crankFlangeFrontGeo);
  crankFlangeFront.position.set(0, 0, 0.02);
  crankPulleyGroup.add(crankFlangeFront);
  registerPartMesh({
    partId: 'pulleys',
    mesh: crankFlangeFront,
    materialKind: 'polishedAluminum',
    feaBaseStress: 0.68,
    thermalHex: 0x22c55e,
    thermalEmissiveHex: 0x14532d,
    thermalEmissiveIntensity: 0.14,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Slotted Front Billet Crank Hub Center',
    subPartMaterial: 'Polished 6061-T6 Aluminum',
    subPartDimensions: 'Stepped bore center w/ radial cooling slots',
    subPartNote: 'Frames exposed copper winding stator coils.',
  });

  const crankOuterRimGeo = new THREE.TorusGeometry(0.305, 0.032, 12, 32);
  const crankOuterRim = new THREE.Mesh(crankOuterRimGeo);
  crankOuterRim.position.set(0, 0, 0.075);
  crankPulleyGroup.add(crankOuterRim);
  registerPartMesh({
    partId: 'pulleys',
    mesh: crankOuterRim,
    materialKind: 'polishedAluminum',
    feaBaseStress: 0.58,
    thermalHex: 0x22c55e,
    thermalEmissiveHex: 0x14532d,
    thermalEmissiveIntensity: 0.12,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Slotted Crank Hub Outer Retaining Ring',
    subPartMaterial: 'CNC Polished 6061-T6 Aluminum',
    subPartDimensions: 'Open-window ring exposing copper coils',
    subPartNote: 'Matches slotted outer aluminum bezel in Ray’s photo.',
  });

  for (let s = 0; s < 12; s++) {
    const ang = (s * Math.PI * 2) / 12;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.048, 0.16));
    rib.position.set(Math.cos(ang) * 0.305, Math.sin(ang) * 0.305, 0.005);
    rib.rotation.z = ang;
    crankPulleyGroup.add(rib);
    registerPartMesh({
      partId: 'pulleys',
      mesh: rib,
      materialKind: 'machinedSteel',
      feaBaseStress: 0.45,
      thermalHex: 0x22c55e,
      thermalEmissiveHex: 0x14532d,
      thermalEmissiveIntensity: 0.1,
      gdtColorHex: 0x38bdf8,
      subPartLabel: 'Front Hub Vented Bridge Rib',
      subPartMaterial: 'CNC Machined Billet',
      subPartDimensions: '12 radial vent bridges',
      subPartNote: 'Leaves copper windings cleanly exposed between slots.',
    });
  }

  for (let b = 0; b < 3; b++) {
    const ang = (b * Math.PI * 2) / 3;
    const boltGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.19, 8);
    boltGeo.rotateX(Math.PI / 2);
    const bolt = new THREE.Mesh(boltGeo);
    bolt.position.set(Math.cos(ang) * 0.13, Math.sin(ang) * 0.13, 0.015);
    crankPulleyGroup.add(bolt);
    registerPartMesh({
      partId: 'pulleys',
      mesh: bolt,
      materialKind: 'warmBrass',
      feaBaseStress: 0.5,
      thermalHex: 0x22c55e,
      thermalEmissiveHex: 0x14532d,
      thermalEmissiveIntensity: 0.1,
      gdtColorHex: 0x38bdf8,
      subPartLabel: 'Crank Hub Retention Bolt',
      subPartMaterial: 'Grade-8 Cadmium Steel',
      subPartDimensions: '3/8-24 UNF × 3-bolt circle',
      subPartNote: 'Secures front crank hub.',
    });
  }

  // 0.5× Cam Timing Sprocket & Phase Bar
  const camSprocketGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.07, 24);
  camSprocketGeo.rotateX(Math.PI / 2);
  const camSprocket = new THREE.Mesh(camSprocketGeo);
  camSprocketGroup.add(camSprocket);
  registerPartMesh({
    partId: 'pulleys',
    mesh: camSprocket,
    materialKind: 'machinedSteel',
    feaBaseStress: 0.56,
    thermalHex: 0x06b6d4,
    thermalEmissiveHex: 0x164e63,
    thermalEmissiveIntensity: 0.12,
    gdtColorHex: 0x38bdf8,
    subPartLabel: '0.5× Cam Timing Sprocket (1:2 Phase)',
    subPartMaterial: '8620 Billet Steel',
    subPartDimensions: '0.5× crank speed (Saved Cam Rule)',
    subPartNote: 'Visibly turns at half crankshaft velocity.',
  });

  const camIndexBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.032, 0.09));
  camSprocketGroup.add(camIndexBar);
  registerPartMesh({
    partId: 'pulleys',
    mesh: camIndexBar,
    materialKind: 'blueAnodizedCap',
    feaBaseStress: 0.4,
    thermalHex: 0x06b6d4,
    thermalEmissiveHex: 0x164e63,
    thermalEmissiveIntensity: 0.1,
    gdtColorHex: 0x38bdf8,
    subPartLabel: '0.5× Cam Phase Timing Index Bar',
    subPartMaterial: 'Blue Anodized Aluminum Pointer',
    subPartDimensions: '360° cam cycle per 720° crank cycle',
    subPartNote: 'Visual indicator of 1:2 cam-to-crank rule.',
  });

  // Cast Aluminum Water Pump Body + Lower Inlet Neck + Pulley
  const wpHousingGeo = new THREE.CylinderGeometry(0.18, 0.21, 0.18, 18);
  wpHousingGeo.rotateX(Math.PI / 2);
  const wpHousing = new THREE.Mesh(wpHousingGeo);
  wpHousing.position.set(0, crankAxisY + 0.56, 1.29);
  engineGroup.add(wpHousing);
  registerPartMesh({
    partId: 'radiator',
    mesh: wpHousing,
    materialKind: 'brushedAluminum',
    feaBaseStress: 0.42,
    thermalHex: 0x0ea5e9,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.16,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'High-Flow Cast Aluminum Water Pump Housing',
    subPartMaterial: '356-T6 Cast Aluminum',
    subPartDimensions: 'Bolts flush to timing cover & feeds block jackets',
    subPartNote: 'Pumps coolant from lower radiator hose into left & right block jackets.',
  });

  [-0.24, 0.24].forEach((wx) => {
    const wpArm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.13, 0.14));
    wpArm.position.set(wx, crankAxisY + 0.54, 1.24);
    engineGroup.add(wpArm);
    registerPartMesh({
      partId: 'radiator',
      mesh: wpArm,
      materialKind: 'brushedAluminum',
      feaBaseStress: 0.34,
      thermalHex: 0x0ea5e9,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.14,
      gdtColorHex: 0x38bdf8,
      subPartLabel: 'Water Pump Block Coolant Passage Arm',
      subPartMaterial: '356-T6 Aluminum Casting',
      subPartDimensions: 'Feeds left & right block water jackets',
      subPartNote: 'Direct mechanical connection to block front coolant ports.',
    });
  });

  const wpInletNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.058, 0.18, 14));
  wpInletNeck.position.set(0.22, crankAxisY + 0.38, 1.28);
  wpInletNeck.rotation.z = -0.78;
  engineGroup.add(wpInletNeck);
  registerPartMesh({
    partId: 'radiator',
    mesh: wpInletNeck,
    materialKind: 'brushedAluminum',
    feaBaseStress: 0.24,
    thermalHex: 0x0ea5e9,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.12,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Water Pump Lower Suction Inlet Neck',
    subPartMaterial: 'Cast Aluminum',
    subPartDimensions: '1.75" OD lower hose barb',
    subPartNote: 'Lower suction radiator hose clamps solidly here.',
  });

  const wpPulleyGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.11, 24);
  wpPulleyGeo.rotateX(Math.PI / 2);
  const wpPulley = new THREE.Mesh(wpPulleyGeo);
  wpPulleyGroup.add(wpPulley);
  registerPartMesh({
    partId: 'pulleys',
    mesh: wpPulley,
    materialKind: 'machinedSteel',
    feaBaseStress: 0.45,
    thermalHex: 0x06b6d4,
    thermalEmissiveHex: 0x164e63,
    thermalEmissiveIntensity: 0.12,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Billet Water Pump Pulley',
    subPartMaterial: '6061-T6 Machined Aluminum / Steel Hub',
    subPartDimensions: '1.25:1 overdrive ratio',
    subPartNote: 'Drives aluminum water pump impeller.',
  });

  // Supercharger Pulley + Spring-Loaded Idler Tensioner + Wide Toothed Belt
  const hasTopBlower =
    profile.induction === 'weiand-671' || profile.induction === 'lsa-tvs-blower';
  if (hasTopBlower) {
    const blowerPulleyGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.14, 24);
    blowerPulleyGeo.rotateX(Math.PI / 2);
    const blowerPulley = new THREE.Mesh(blowerPulleyGeo);
    blowerPulleyGroup.add(blowerPulley);
    registerPartMesh({
      partId: 'pulleys',
      mesh: blowerPulley,
      materialKind: 'machinedSteel',
      feaBaseStress: 0.52,
      thermalHex: 0x0ea5e9,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.12,
      gdtColorHex: 0x38bdf8,
      subPartLabel: 'Supercharger Cog Drive Pulley',
      subPartMaterial: '7075-T6 Hard-Anodized Aluminum',
      subPartDimensions: '8mm HTD gilmer cogged drive',
      subPartNote: 'Drives supercharger rotors with zero slip.',
    });

    // Billet Spring-Loaded Cog Belt Idler Tensioner Bracket & Pulley
    const tensionerArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.052, 0.055));
    tensionerArm.position.set(-0.23, 1.46, 1.38);
    tensionerArm.rotation.z = 0.52;
    engineGroup.add(tensionerArm);
    registerPartMesh({
      partId: 'pulleys',
      mesh: tensionerArm,
      materialKind: 'polishedAluminum',
      feaBaseStress: 0.41,
      thermalHex: 0x0ea5e9,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.08,
      gdtColorHex: 0x38bdf8,
      subPartLabel: 'Billet Blower Cog Belt Tensioner Arm',
      subPartMaterial: '6061-T6 CNC Aluminum',
      subPartDimensions: 'Dual-bearing eccentric adjuster',
      subPartNote: 'Eliminates belt whip during rapid throttle snaps.',
    });

    const idlerGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.12, 20);
    idlerGeo.rotateX(Math.PI / 2);
    const idlerRoller = new THREE.Mesh(idlerGeo);
    idlerRoller.position.set(-0.16, 1.54, 1.4);
    engineGroup.add(idlerRoller);
    registerPartMesh({
      partId: 'pulleys',
      mesh: idlerRoller,
      materialKind: 'machinedSteel',
      feaBaseStress: 0.38,
      thermalHex: 0x0ea5e9,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.1,
      gdtColorHex: 0x38bdf8,
      subPartLabel: 'Hardened Flanged Belt Idler Roller',
      subPartMaterial: 'Machined Steel / Sealed Ball Bearing',
      subPartDimensions: 'Ø2.75" flanged guide pulley',
      subPartNote: 'Tracks 8mm cogged belt cleanly onto blower snout pulley.',
    });

    const blowerBeltCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-0.22, crankAxisY, 1.36),
        new THREE.Vector3(-0.16, 1.54, 1.4),
        new THREE.Vector3(-0.15, 1.9, 1.42),
        new THREE.Vector3(0.0, 2.06, 1.42),
        new THREE.Vector3(0.15, 1.9, 1.42),
        new THREE.Vector3(0.22, crankAxisY, 1.36),
        new THREE.Vector3(0.0, crankAxisY - 0.24, 1.36),
      ],
      true,
    );
    const blowerBelt = new THREE.Mesh(new THREE.TubeGeometry(blowerBeltCurve, 44, 0.032, 8, true));
    engineGroup.add(blowerBelt);
    registerPartMesh({
      partId: 'pulleys',
      mesh: blowerBelt,
      materialKind: 'rubberMatte',
      feaBaseStress: 0.25,
      thermalHex: 0x3b82f6,
      thermalEmissiveHex: 0x1e3a8a,
      thermalEmissiveIntensity: 0.08,
      gdtColorHex: 0x38bdf8,
      subPartLabel: '3" Cogged Kevlar Supercharger Belt',
      subPartMaterial: 'Kevlar-Reinforced Neoprene Rubber',
      subPartDimensions: '8mm pitch cogged drive belt',
      subPartNote: 'Links copper crank hub drive to blower snout pulley.',
    });
  }

  // Vented Alternator w/ Exposed Copper Windings, Billet Mount Bracket & Spinning Pulley (Low Front Side like Ray's Photo)
  const altBracket = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.18));
  altBracket.position.set(0.4, crankAxisY + 0.22, 1.15);
  engineGroup.add(altBracket);
  registerPartMesh({
    partId: 'pulleys',
    mesh: altBracket,
    materialKind: 'polishedAluminum',
    feaBaseStress: 0.36,
    thermalHex: 0x0ea5e9,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.08,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Polished Billet Alternator Mount Bracket',
    subPartMaterial: '6061-T6 Polished Aluminum',
    subPartDimensions: 'Cylinder-head to alternator mount',
    subPartNote: 'Maintains belt plane alignment within 0.015".',
  });

  const altStrut = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.06));
  altStrut.position.set(0.46, crankAxisY + 0.44, 1.2);
  altStrut.rotation.z = -0.68;
  engineGroup.add(altStrut);
  registerPartMesh({
    partId: 'pulleys',
    mesh: altStrut,
    materialKind: 'polishedAluminum',
    feaBaseStress: 0.28,
    thermalHex: 0x0ea5e9,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.08,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Billet Alternator Tensioner Arm',
    subPartMaterial: 'Polished 6061-T6 Aluminum',
    subPartDimensions: 'Adjustable heim-joint strut',
    subPartNote: 'Tensions cog/serpentine alternator belt.',
  });

  const altCopperGeo = new THREE.CylinderGeometry(0.185, 0.185, 0.22, 24);
  altCopperGeo.rotateX(Math.PI / 2);
  const altCopperCore = new THREE.Mesh(altCopperGeo);
  altCopperCore.position.set(0.66, crankAxisY + 0.22, 1.12);
  engineGroup.add(altCopperCore);
  registerPartMesh({
    partId: 'pulleys',
    mesh: altCopperCore,
    materialKind: 'copperWinding',
    feaBaseStress: 0.34,
    thermalHex: 0xf97316,
    thermalEmissiveHex: 0x7c2d12,
    thermalEmissiveIntensity: 0.25,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Alternator Copper Stator Windings',
    subPartMaterial: 'Enameled OFHC Copper Windings',
    subPartDimensions: '140A 3-phase high-output stator',
    subPartNote: 'Exposed copper stator coils clearly visible through vented ribs.',
  });

  [-0.125, 0.125].forEach((dz) => {
    const capGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.068, 24);
    capGeo.rotateX(Math.PI / 2);
    const cap = new THREE.Mesh(capGeo);
    cap.position.set(0.66, crankAxisY + 0.22, 1.12 + dz);
    engineGroup.add(cap);
    registerPartMesh({
      partId: 'pulleys',
      mesh: cap,
      materialKind: 'brushedAluminum',
      feaBaseStress: 0.32,
      thermalHex: 0x0ea5e9,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.08,
      gdtColorHex: 0x38bdf8,
      subPartLabel: 'Alternator Vented Aluminum End Frame',
      subPartMaterial: 'Die-Cast Brushed Aluminum',
      subPartDimensions: '10SI slotted housing',
      subPartNote: 'Houses rotor bearings & rectifier.',
    });
  });

  // 8 Vented Aluminum Bridge Ribs bridging front & rear alternator caps over copper core!
  for (let vr = 0; vr < 8; vr++) {
    const a = (vr * Math.PI * 2) / 8;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.036, 0.21));
    rib.position.set(0.66 + Math.cos(a) * 0.192, crankAxisY + 0.22 + Math.sin(a) * 0.192, 1.12);
    rib.rotation.z = a;
    engineGroup.add(rib);
    registerPartMesh({
      partId: 'pulleys',
      mesh: rib,
      materialKind: 'brushedAluminum',
      feaBaseStress: 0.26,
      thermalHex: 0x0ea5e9,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.08,
      gdtColorHex: 0x38bdf8,
      subPartLabel: 'Alternator Vented Frame Stator Rib',
      subPartMaterial: 'Cast 356 Aluminum',
      subPartDimensions: '8-window radial cooling ribs',
      subPartNote: 'Exposes copper stator coils cleanly like Ray’s hot rod photo.',
    });
  }

  const altPulleyGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.095, 22);
  altPulleyGeo.rotateX(Math.PI / 2);
  const altPulley = new THREE.Mesh(altPulleyGeo);
  altPulleyGroup.add(altPulley);
  registerPartMesh({
    partId: 'pulleys',
    mesh: altPulley,
    materialKind: 'machinedSteel',
    feaBaseStress: 0.38,
    thermalHex: 0x0ea5e9,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.1,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Machined Alternator Drive Pulley (2.1×)',
    subPartMaterial: 'Billet Steel / Integrated Cooling Fan',
    subPartDimensions: 'Ø3.15" 6-rib / cog groove',
    subPartNote: 'Rotates dynamically during RUN CYCLE.',
  });

  const altIndexPin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.024, 0.11));
  altPulleyGroup.add(altIndexPin);
  registerPartMesh({
    partId: 'pulleys',
    mesh: altIndexPin,
    materialKind: 'polishedAluminum',
    feaBaseStress: 0.2,
    thermalHex: 0x0ea5e9,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.08,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Alternator Rotor Shaft Nut & Fan Fin',
    subPartMaterial: 'Polished Billet Steel',
    subPartDimensions: 'Spins 2.1× crank speed',
    subPartNote: 'Provides visible rotation cue on alternator pulley.',
  });

  const beltCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.27, crankAxisY, 1.38),
      new THREE.Vector3(-0.16, crankAxisY + 0.56, 1.42),
      new THREE.Vector3(0.66, crankAxisY + 0.32, 1.38),
      new THREE.Vector3(0.76, crankAxisY + 0.16, 1.38),
      new THREE.Vector3(0.27, crankAxisY - 0.1, 1.38),
      new THREE.Vector3(0, crankAxisY - 0.29, 1.38),
    ],
    true,
  );
  const beltMesh = new THREE.Mesh(new THREE.TubeGeometry(beltCurve, 44, 0.025, 8, true));
  engineGroup.add(beltMesh);
  registerPartMesh({
    partId: 'pulleys',
    mesh: beltMesh,
    materialKind: 'rubberMatte',
    feaBaseStress: 0.25,
    thermalHex: 0x3b82f6,
    thermalEmissiveHex: 0x1e3a8a,
    thermalEmissiveIntensity: 0.1,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Accessory Drive Belt',
    subPartMaterial: 'EPDM Ribbed Rubber Belt',
    subPartDimensions: 'Crank Hub → Water Pump → Alternator',
    subPartNote: 'True matte rubber connecting copper hub, pump, and alternator.',
  });

  // --------------------------------------------------------------------------
  // 7. LOW-MOUNTED FINNED ALUMINUM RADIATOR & CLAMPED COOLANT HOSES ('radiator')
  // --------------------------------------------------------------------------
  const radGroup = new THREE.Group();
  radGroup.position.set(0, 0.54, 2.24);
  engineGroup.add(radGroup);

  const radCore = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.52, 0.11));
  radGroup.add(radCore);
  registerPartMesh({
    partId: 'radiator',
    mesh: radCore,
    materialKind: 'radiatorCore',
    feaBaseStress: 0.14,
    thermalHex: 0x0ea5e9,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.24,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Low-Mount Louvered 2-Row Aluminum Radiator Core',
    subPartMaterial: '3003 Brazed Aluminum Louvered Fins',
    subPartDimensions: '24.5" W × 9.5" H low hot-rod mount · Leaves front crank hub & belt clear',
    subPartNote: 'Rejects thermal load from 192°F thermostat outlet down to ~170°F return.',
    isShell: true,
  });

  [-0.74, 0.74].forEach((tx) => {
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.16));
    tank.position.set(tx, 0, 0);
    radGroup.add(tank);
    registerPartMesh({
      partId: 'radiator',
      mesh: tank,
      materialKind: 'polishedAluminum',
      feaBaseStress: 0.12,
      thermalHex: tx < 0 ? 0xf59e0b : 0x0ea5e9,
      thermalEmissiveHex: tx < 0 ? 0x78350f : 0x0c4a6e,
      thermalEmissiveIntensity: 0.16,
      gdtColorHex: 0x38bdf8,
      subPartLabel: `TIG-Welded Radiator ${tx < 0 ? 'Hot Inlet' : 'Cool Outlet'} Tank`,
      subPartMaterial: 'Polished 5052 Aluminum',
      subPartDimensions: 'Crossflow 2-pass tank',
      subPartNote: 'Seals coolant rows cleanly.',
      isShell: true,
    });
  });

  [-0.275, 0.275].forEach((ty) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.06, 0.15));
    rail.position.set(0, ty, 0);
    radGroup.add(rail);
    registerPartMesh({
      partId: 'radiator',
      mesh: rail,
      materialKind: 'polishedAluminum',
      feaBaseStress: 0.1,
      thermalHex: 0x38bdf8,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.08,
      gdtColorHex: 0x38bdf8,
      subPartLabel: 'Radiator Structural C-Channel Rail',
      subPartMaterial: 'Polished Aluminum Extrusion',
      subPartDimensions: 'Mounted low between cradle rails',
      subPartNote: 'Provides frame rigidity while keeping crank hub exposed.',
    });
  });

  const radCap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.055, 16));
  radCap.position.set(0.58, 0.32, 0);
  radGroup.add(radCap);
  registerPartMesh({
    partId: 'radiator',
    mesh: radCap,
    materialKind: 'polishedAluminum',
    feaBaseStress: 0.08,
    thermalHex: 0x38bdf8,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.06,
    gdtColorHex: 0x38bdf8,
    subPartLabel: '16 PSI Billet Radiator Pressure Cap',
    subPartMaterial: 'Polished Billet Aluminum / Brass Valve',
    subPartDimensions: '16 PSI relief pressure',
    subPartNote: 'Raises coolant boiling point to 252°F.',
  });

  const brassDrain = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.08, 10));
  brassDrain.position.set(-0.58, -0.32, 0);
  radGroup.add(brassDrain);
  registerPartMesh({
    partId: 'radiator',
    mesh: brassDrain,
    materialKind: 'warmBrass',
    feaBaseStress: 0.08,
    thermalHex: 0x38bdf8,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.06,
    gdtColorHex: 0x38bdf8,
    subPartLabel: '1/4 NPT Brass Radiator Drain Petcock',
    subPartMaterial: 'C36000 Machined Brass',
    subPartDimensions: '1/4" NPT bottom tank drain',
    subPartNote: 'Enables clean bench coolant flush.',
  });

  // Welded Aluminum Radiator Tank Spigots (aligned with lowered radiator tanks!)
  const upperSpigotGeo = new THREE.CylinderGeometry(0.054, 0.054, 0.14, 14);
  upperSpigotGeo.rotateX(Math.PI / 2);
  const upperSpigot = new THREE.Mesh(upperSpigotGeo);
  upperSpigot.position.set(-0.68, 0.72, 2.13);
  engineGroup.add(upperSpigot);
  registerPartMesh({
    partId: 'radiator',
    mesh: upperSpigot,
    materialKind: 'polishedAluminum',
    feaBaseStress: 0.1,
    thermalHex: 0xf59e0b,
    thermalEmissiveHex: 0x78350f,
    thermalEmissiveIntensity: 0.14,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Upper Radiator Tank Welded Spigot',
    subPartMaterial: '5052 TIG-Welded Aluminum',
    subPartDimensions: '1.50" OD beaded hose neck',
    subPartNote: 'Clamps upper molded EPDM hose cleanly.',
  });

  const lowerSpigot = new THREE.Mesh(upperSpigotGeo.clone());
  lowerSpigot.position.set(0.68, 0.38, 2.13);
  engineGroup.add(lowerSpigot);
  registerPartMesh({
    partId: 'radiator',
    mesh: lowerSpigot,
    materialKind: 'polishedAluminum',
    feaBaseStress: 0.1,
    thermalHex: 0x0ea5e9,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.12,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Lower Radiator Tank Suction Spigot',
    subPartMaterial: '5052 TIG-Welded Aluminum',
    subPartDimensions: '1.75" OD beaded suction neck',
    subPartNote: 'Feeds cool return water to lower pump hose.',
  });

  // Molded Coolant Hoses clamping directly onto metal Thermostat Neck, Water Pump & Lowered Radiator Spigots
  const upperHosePts = isBoxer
    ? [
        new THREE.Vector3(-0.34, 1.32, 0.96),
        new THREE.Vector3(-0.56, 1.18, 1.48),
        new THREE.Vector3(-0.68, 0.88, 1.88),
        new THREE.Vector3(-0.68, 0.72, 2.11),
      ]
    : [
        new THREE.Vector3(-0.18, 1.74, 1.07),
        new THREE.Vector3(-0.52, 1.54, 1.46),
        new THREE.Vector3(-0.66, 1.08, 1.84),
        new THREE.Vector3(-0.68, 0.72, 2.11),
      ];
  const upperHose = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(upperHosePts), 24, 0.05, 12, false),
  );
  engineGroup.add(upperHose);
  registerPartMesh({
    partId: 'radiator',
    mesh: upperHose,
    materialKind: 'rubberMatte',
    feaBaseStress: 0.14,
    thermalHex: 0xf97316,
    thermalEmissiveHex: 0x7c2d12,
    thermalEmissiveIntensity: 0.24,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Upper Molded EPDM Coolant Hose',
    subPartMaterial: 'Nylon-Reinforced Matte EPDM Rubber',
    subPartDimensions: '1.50" ID molded sweep',
    subPartNote: 'Returns 192°F thermostat outlet flow to radiator top tank.',
  });

  const lowerHosePts = [
    new THREE.Vector3(0.28, crankAxisY + 0.34, 1.3),
    new THREE.Vector3(0.56, 0.72, 1.66),
    new THREE.Vector3(0.68, 0.38, 2.11),
  ];
  const lowerHose = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lowerHosePts), 22, 0.054, 12, false),
  );
  engineGroup.add(lowerHose);
  registerPartMesh({
    partId: 'radiator',
    mesh: lowerHose,
    materialKind: 'rubberMatte',
    feaBaseStress: 0.14,
    thermalHex: 0x0ea5e9,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.18,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Lower Suction Coolant Hose',
    subPartMaterial: 'Wire-Inserted EPDM Rubber',
    subPartDimensions: '1.75" ID lower suction sweep',
    subPartNote: 'Delivers cooled coolant from radiator tank to water pump inlet.',
  });

  [
    upperHosePts[0],
    upperHosePts[3],
    lowerHosePts[0],
    lowerHosePts[2],
  ].forEach((pt, ci) => {
    const clampGeo = new THREE.CylinderGeometry(0.064, 0.064, 0.045, 16);
    clampGeo.rotateX(Math.PI / 2);
    const clamp = new THREE.Mesh(clampGeo);
    clamp.position.copy(pt);
    engineGroup.add(clamp);
    registerPartMesh({
      partId: 'radiator',
      mesh: clamp,
      materialKind: 'machinedSteel',
      feaBaseStress: 0.1,
      thermalHex: 0x38bdf8,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.06,
      gdtColorHex: 0x38bdf8,
      subPartLabel: `Stainless Worm-Gear Hose Clamp #${ci + 1}`,
      subPartMaterial: '304 Stainless Band & Hex Screw',
      subPartDimensions: 'SAE #24 constant-tension clamp',
      subPartNote: 'Seals rubber hose flush onto aluminum neck.',
    });
  });

  // --------------------------------------------------------------------------
  // 8. STARTER MOTOR ASSEMBLY ('starter') + PINION NOSE CONE & TERMINAL STUDS
  // --------------------------------------------------------------------------
  const starterBodyGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.56, 20);
  starterBodyGeo.rotateX(Math.PI / 2);
  const starterBody = new THREE.Mesh(starterBodyGeo);
  starterBody.position.set(0.62, 0.56, -0.78);
  engineGroup.add(starterBody);
  registerPartMesh({
    partId: 'starter',
    mesh: starterBody,
    materialKind: 'castIron',
    feaBaseStress: 0.32,
    thermalHex: 0x3b82f6,
    thermalEmissiveHex: 0x1e3a8a,
    thermalEmissiveIntensity: 0.12,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'High-Torque Starter Field Motor',
    subPartMaterial: 'Cast Iron Housing / Copper Armature',
    subPartDimensions: '168-tooth pinion engagement · 9.6 lbs',
    subPartNote: 'Cranks 350ci forged rotating assembly.',
  });

  const starterNoseGeo = new THREE.CylinderGeometry(0.095, 0.125, 0.22, 16);
  starterNoseGeo.rotateX(Math.PI / 2);
  const starterNose = new THREE.Mesh(starterNoseGeo);
  starterNose.position.set(0.58, 0.56, -1.14);
  engineGroup.add(starterNose);
  registerPartMesh({
    partId: 'starter',
    mesh: starterNose,
    materialKind: 'brushedAluminum',
    feaBaseStress: 0.38,
    thermalHex: 0x38bdf8,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.1,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Starter Billet Pinion Nose Housing & 9-Tooth Gear',
    subPartMaterial: 'CNC 6061-T6 Aluminum / Hardened 9T Pinion',
    subPartDimensions: '0.025"–0.045" 168T ring gear lash · 2× 3/8"-16 bolts @ 35 ft-lb',
    subPartNote: 'Engages rear 168-tooth flywheel teeth.',
  });

  const starterPinionGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.09, 9);
  starterPinionGeo.rotateX(Math.PI / 2);
  const starterPinion = new THREE.Mesh(starterPinionGeo);
  starterPinion.position.set(0.56, 0.56, -1.24);
  engineGroup.add(starterPinion);
  registerPartMesh({
    partId: 'starter',
    mesh: starterPinion,
    materialKind: 'machinedSteel',
    feaBaseStress: 0.62,
    thermalHex: 0xf59e0b,
    thermalEmissiveHex: 0x78350f,
    thermalEmissiveIntensity: 0.14,
    gdtColorHex: 0x38bdf8,
    subPartLabel: '9-Tooth Hardened Starter Pinion Gear',
    subPartMaterial: '8620 Case-Hardened Steel',
    subPartDimensions: 'Mesh clearance 0.025"–0.045" to 168T flywheel',
    subPartNote: 'Shimmed on passenger pad to prevent ring gear binding.',
  });

  // 2x Starter Knurled Mounting Bolts + Copper Battery Terminal Post
  queueHexBolt(0.52, 0.44, -0.94, Math.PI / 2, 0, 0, 1.05);
  queueHexBolt(0.68, 0.44, -0.94, Math.PI / 2, 0, 0, 1.05);

  const starterSolGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.34, 16);
  starterSolGeo.rotateX(Math.PI / 2);
  const starterSolenoid = new THREE.Mesh(starterSolGeo);
  starterSolenoid.position.set(0.68, 0.72, -0.78);
  engineGroup.add(starterSolenoid);
  registerPartMesh({
    partId: 'starter',
    mesh: starterSolenoid,
    materialKind: 'brushedAluminum',
    feaBaseStress: 0.28,
    thermalHex: 0x38bdf8,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.1,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Starter Engagement Solenoid & Copper Stud',
    subPartMaterial: 'Brushed Aluminum / Copper Terminal',
    subPartDimensions: '12V high-current plunger relay · 3/8"-16 stud @ 10 ft-lb',
    subPartNote: 'Engages pinion gear onto flywheel ring teeth.',
  });

  const copperTerminal = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.08, 10));
  copperTerminal.position.set(0.68, 0.78, -0.64);
  engineGroup.add(copperTerminal);
  registerPartMesh({
    partId: 'starter',
    mesh: copperTerminal,
    materialKind: 'copperWinding',
    feaBaseStress: 0.14,
    thermalHex: 0xf59e0b,
    thermalEmissiveHex: 0x78350f,
    thermalEmissiveIntensity: 0.12,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Starter Battery Positive Copper Terminal Stud',
    subPartMaterial: 'C11000 Copper Stud',
    subPartDimensions: '3/8"-16 UNC terminal post',
    subPartNote: 'Feeds high-amperage 12V starter cranking current.',
  });

  // --------------------------------------------------------------------------
  // 9. 6-BLADE COOLING FAN & ALUMINUM SHROUD RING ('fan')
  // --------------------------------------------------------------------------
  const fanShroudRing = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.026, 10, 32));
  fanShroudRing.position.set(0, 0.56, 2.13);
  engineGroup.add(fanShroudRing);
  registerPartMesh({
    partId: 'fan',
    mesh: fanShroudRing,
    materialKind: 'polishedAluminum',
    feaBaseStress: 0.14,
    thermalHex: 0x0ea5e9,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.06,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Aluminum Radiator Fan Shroud Ring',
    subPartMaterial: '5052 Formed Aluminum',
    subPartDimensions: '0.75"+ blade tip clearance',
    subPartNote: 'Seals puller fan vacuum across louvered radiator core.',
  });

  const fanHubGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.11, 20);
  fanHubGeo.rotateX(Math.PI / 2);
  const fanHub = new THREE.Mesh(fanHubGeo);
  fanGroup.add(fanHub);
  registerPartMesh({
    partId: 'fan',
    mesh: fanHub,
    materialKind: 'machinedSteel',
    feaBaseStress: 0.24,
    thermalHex: 0x0284c7,
    thermalEmissiveHex: 0x0c4a6e,
    thermalEmissiveIntensity: 0.08,
    gdtColorHex: 0x38bdf8,
    subPartLabel: 'Machined 4-Bolt Fan Pilot Hub',
    subPartMaterial: 'Machined Billet Steel',
    subPartDimensions: '5/8" water pump pilot · 4× 5/16"-24 bolts @ 18 ft-lb',
    subPartNote: 'Balanced G6.3 @ 6,200 rpm.',
  });

  for (let i = 0; i < 6; i++) {
    const bladePivot = new THREE.Group();
    bladePivot.rotation.z = (i * Math.PI * 2) / 6;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.19, 0.016));
    blade.position.set(0, 0.145, 0);
    blade.rotation.y = 0.42;
    bladePivot.add(blade);
    fanGroup.add(bladePivot);
    registerPartMesh({
      partId: 'fan',
      mesh: blade,
      materialKind: 'blackAnodized',
      feaBaseStress: 0.18,
      thermalHex: 0x0ea5e9,
      thermalEmissiveHex: 0x0c4a6e,
      thermalEmissiveIntensity: 0.05,
      gdtColorHex: 0x38bdf8,
      subPartLabel: `6-Blade Swept Cooling Fan Blade #${i + 1}`,
      subPartMaterial: 'PA66-GF30 Composite / Anodized Hub',
      subPartDimensions: 'Shroud-mounted radiator puller fan',
      subPartNote: 'Pulls ambient airflow cleanly through lowered radiator without blocking front hub.',
    });
  }

  // --------------------------------------------------------------------------
  // 10. ANIMATED 3D FLUID & GAS FLOW SYSTEMS (Excluded from partEntries Explode!)
  // --------------------------------------------------------------------------
  const coolantFlowGroup = new THREE.Group();
  coolantFlowGroup.visible = false;
  engineGroup.add(coolantFlowGroup);

  const coolantJacketMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0284c7,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.36,
    roughness: 0.25,
    depthWrite: false,
  });
  disposableMats.push(coolantJacketMat);

  // Subtle internal coolant circuit loop paths (Right & Left bank loops from pump -> block -> heads -> thermostat -> upper hose -> radiator -> lower hose -> pump)
  const coolantLoops: THREE.CatmullRomCurve3[] = ([-1, 1] as const).map(
    (side) =>
      new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(0.68, 0.38, 2.11), // Radiator cool outlet tank
          new THREE.Vector3(0.56, 0.72, 1.66), // Lower suction hose
          new THREE.Vector3(0.0, crankAxisY + 0.56, 1.28), // Water pump
          new THREE.Vector3(side * 0.42, 1.06, 0.78), // Block front water jacket
          new THREE.Vector3(side * 0.48, 1.14, -0.78), // Block rear water jacket turnaround
          new THREE.Vector3(side * 0.78, 1.56, -0.72), // Cylinder head exhaust/chamber jacket
          new THREE.Vector3(side * 0.74, 1.64, 0.0), // Mid head chambers/exhaust ports
          new THREE.Vector3(side * 0.64, 1.68, 0.78), // Front head crossover
          new THREE.Vector3(-0.14, 1.72, 1.02), // Thermostat water neck outlet
          new THREE.Vector3(-0.52, 1.54, 1.46), // Upper hose
          new THREE.Vector3(-0.68, 0.72, 2.11), // Radiator hot top tank
          new THREE.Vector3(0.0, 0.54, 2.24), // Radiator fin core heat rejection
        ],
        true,
      ),
  );

  coolantLoops.forEach((loopCurve) => {
    const jacketGeo = new THREE.TubeGeometry(loopCurve, 64, 0.026, 8, true);
    disposableGeos.push(jacketGeo);
    const jacketTube = new THREE.Mesh(jacketGeo, coolantJacketMat);
    coolantFlowGroup.add(jacketTube);
  });

  const sharedDropletGeo = new THREE.SphereGeometry(0.048, 12, 12);
  disposableGeos.push(sharedDropletGeo);

  const coolantNodes: CoolantParticleNode[] = [];
  coolantLoops.forEach((curve) => {
    for (let p = 0; p < 24; p++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.3,
        roughness: 0.2,
      });
      disposableMats.push(mat);
      const mesh = new THREE.Mesh(sharedDropletGeo, mat);
      coolantFlowGroup.add(mesh);
      coolantNodes.push({
        mesh,
        mat,
        curve,
        phase: p / 24,
        hotShift: 0,
      });
    }
  });

  // Airflow & Fuel Spray Group
  const airflowFuelGroup = new THREE.Group();
  airflowFuelGroup.visible = false;
  engineGroup.add(airflowFuelGroup);

  const airflowCurves: THREE.CatmullRomCurve3[] = [];
  ([-1, 1] as const).forEach((side) => {
    [-0.78, -0.26, 0.26, 0.78].forEach((rz, ri) => {
      const fromHorn = ri % 2 === 0;
      const startPt = fromHorn
        ? new THREE.Vector3(side * 0.08, 2.08, 1.82)
        : new THREE.Vector3(side * 0.14, 2.46, 0.62);
      const midTop = fromHorn
        ? new THREE.Vector3(side * 0.08, 2.04, 0.68)
        : new THREE.Vector3(side * 0.14, 2.26, -0.04);
      airflowCurves.push(
        new THREE.CatmullRomCurve3([
          startPt,
          midTop,
          new THREE.Vector3(side * 0.16, 1.88, rz * 0.45),
          new THREE.Vector3(side * 0.26, 1.62, rz * 0.88),
          new THREE.Vector3(side * 0.54, 1.54, rz),
          new THREE.Vector3(side * 0.72, 1.38, rz),
        ]),
      );
    });
  });

  const sharedAirGeo = new THREE.SphereGeometry(0.036, 10, 10);
  disposableGeos.push(sharedAirGeo);
  const airflowNodes: AirflowParticleNode[] = [];
  airflowCurves.forEach((curve, ci) => {
    for (let k = 0; k < 5; k++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xa5f3fc,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.25,
        transparent: true,
        opacity: 0.92,
        roughness: 0.15,
      });
      disposableMats.push(mat);
      const mesh = new THREE.Mesh(sharedAirGeo, mat);
      airflowFuelGroup.add(mesh);
      airflowNodes.push({
        mesh,
        mat,
        curve,
        phase: (k / 5 + ci * 0.11) % 1,
      });
    }
  });

  // 8 Direct Injector Fuel Spray Cones aimed into intake ports
  const sprayGeo = new THREE.ConeGeometry(0.068, 0.28, 14, 1, true);
  disposableGeos.push(sprayGeo);
  const fuelSprays: FuelSprayNode[] = [];
  ([-1, 1] as const).forEach((side) => {
    const bankCylNums = side === -1 ? LEFT_CYL_NUMS : RIGHT_CYL_NUMS;
    [-0.78, -0.26, 0.26, 0.78].forEach((iz, ii) => {
      const cylNum = bankCylNums[ii] ?? 1;
      const mat = new THREE.MeshStandardMaterial({
        color: 0xfcd34d,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.45,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      disposableMats.push(mat);
      const mesh = new THREE.Mesh(sprayGeo, mat);
      mesh.position.set(side * 0.61, 1.59, iz);
      mesh.rotation.z = side * 0.42;
      airflowFuelGroup.add(mesh);
      fuelSprays.push({
        cylinderNumber: cylNum,
        phaseOffsetDeg: getCylinderPhaseOffsetDeg(cylNum),
        mesh,
        mat,
      });
    });
  });

  // --------------------------------------------------------------------------
  // 11. INSTANCED HEX FASTENERS
  // --------------------------------------------------------------------------
  let instancedBolts: THREE.InstancedMesh | null = null;
  let boltMat: THREE.Material | null = null;
  if (boltMatrices.length > 0) {
    const hexBoltGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.032, 6);
    boltMat = createPbrMaterial('polishedAluminum', bundle);
    instancedBolts = new THREE.InstancedMesh(hexBoltGeo, boltMat, boltMatrices.length);
    boltMatrices.forEach((m, idx) => instancedBolts!.setMatrixAt(idx, m));
    instancedBolts.instanceMatrix.needsUpdate = true;
    engineGroup.add(instancedBolts);
    disposableGeos.push(hexBoltGeo);
    disposableMats.push(boltMat);
  }

  // --------------------------------------------------------------------------
  // VIEW MODE, EXPLODED OFFSET & STEP-BY-STEP ASSEMBLY SWITCHING
  // --------------------------------------------------------------------------
  function applyViewMode(
    mode: EngineViewMode,
    selectedPartId: string | null,
    assemblyOpts?: AssemblyViewOptions,
  ) {
    const explodedAmt = assemblyOpts?.explodedAmount ?? 0;
    const visibleSet = assemblyOpts?.assemblyVisiblePartIds
      ? new Set(assemblyOpts.assemblyVisiblePartIds)
      : null;
    const activeAsmPart = assemblyOpts?.assemblyActivePartId ?? null;
    const targetAsmPart = assemblyOpts?.assemblyTargetPartId ?? null;

    if (instancedBolts) {
      instancedBolts.visible = mode !== 'GD&T CLASH' && explodedAmt < 0.05 && !visibleSet;
    }

    for (const entry of partEntries) {
      const isVisibleInStep = visibleSet ? visibleSet.has(entry.partId) : true;
      entry.mesh.visible = isVisibleInStep;

      // Apply exploded vector offset smoothly (skip internal reciprocating piston/valve stems so cycle stays intact)
      if (!entry.isInternal) {
        entry.mesh.position.set(
          entry.basePosition.x + entry.explodeVec.x * explodedAmt,
          entry.basePosition.y + entry.explodeVec.y * explodedAmt,
          entry.basePosition.z + entry.explodeVec.z * explodedAmt,
        );
      }

      const isSelected = selectedPartId === entry.partId || activeAsmPart === entry.partId;
      const isTarget = targetAsmPart === entry.partId;

      entry.edgeOverlay.visible =
        isVisibleInStep &&
        (mode === 'GD&T CLASH' ||
          isSelected ||
          isTarget ||
          (mode === 'CUTAWAY / X-RAY' && entry.isShell));
      const edgeMat = entry.edgeOverlay.material as THREE.LineBasicMaterial;
      edgeMat.color.setHex(
        isSelected
          ? 0x38bdf8
          : isTarget
            ? 0xf59e0b
            : mode === 'GD&T CLASH'
              ? 0xf59e0b
              : mode === 'CUTAWAY / X-RAY'
                ? 0x64748b
                : 0x38bdf8,
      );

      if (mode === 'PBR') {
        entry.mesh.material = entry.pbrMat;
        entry.mesh.renderOrder = 0;
      } else if (mode === 'CUTAWAY / X-RAY') {
        if (entry.isShell) {
          entry.mesh.material = entry.cutawayMat;
          entry.mesh.renderOrder = 2;
        } else {
          entry.mesh.material = entry.pbrMat;
          entry.mesh.renderOrder = 1;
        }
      } else if (mode === 'FEA STRESS') {
        entry.mesh.material = entry.feaMat;
        entry.mesh.renderOrder = 0;
      } else if (mode === 'THERMAL') {
        entry.mesh.material = entry.thermalMat;
        entry.mesh.renderOrder = 0;
      } else {
        entry.mesh.material = entry.gdtMat;
        entry.mesh.renderOrder = 0;
      }

      if (
        entry.mesh.material instanceof THREE.MeshStandardMaterial &&
        entry.mesh.material !== entry.cutawayMat
      ) {
        if (isSelected) {
          entry.mesh.material.emissive.setHex(0x0284c7);
          entry.mesh.material.emissiveIntensity = 0.45;
        } else if (isTarget) {
          entry.mesh.material.emissive.setHex(0xd97706);
          entry.mesh.material.emissiveIntensity = 0.28;
        } else {
          entry.mesh.material.emissiveIntensity =
            mode === 'THERMAL' ? entry.thermalMat.emissiveIntensity : 0;
          if (mode !== 'THERMAL' && !entry.mesh.userData.bearingType) {
            entry.mesh.material.emissive.setHex(0x000000);
          }
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // LIVE ENGINE KINEMATICS ANIMATION (Crank 1× · Cam/Valves/Solenoids 0.5×)
  // --------------------------------------------------------------------------
  function animateCycle(crankAngleDeg: number, rpm: number): CrankKinematics {
    const crankRad = THREE.MathUtils.degToRad(crankAngleDeg);
    const camRad = crankRad * 0.5; // Saved Cam Rule: 0.5x crank rotation!

    rotatingCrankAssembly.rotation.z = -crankRad;
    crankPulleyGroup.rotation.z = -crankRad;
    camSprocketGroup.rotation.z = -camRad;
    wpPulleyGroup.rotation.z = -crankRad * 1.25;
    altPulleyGroup.rotation.z = -crankRad * 2.1;
    blowerPulleyGroup.rotation.z = -crankRad * 1.35;
    fanGroup.rotation.z = -crankRad * 1.25;

    for (const link of animatedPistons) {
      const localAngleDeg = (crankAngleDeg + link.phaseOffsetDeg) % 720;
      const pk = calculateCrankKinematics(localAngleDeg, rpm, 3.48, 5.7);
      const normStroke = pk.pistonHeightIn / 3.48 - 0.5;
      link.pistonGroup.position.y = 0.58 + normStroke * 0.25;

      const rad = THREE.MathUtils.degToRad(localAngleDeg);
      link.rodGroup.position.y = 0.34 + normStroke * 0.14;
      link.rodGroup.rotation.z = Math.sin(rad) * 0.18;
    }

    for (const v of animatedValves) {
      const cycleDeg = (crankAngleDeg + v.phaseOffsetDeg) % 720;
      const eventCenter = v.isIntake ? 450 : 240;
      const delta = Math.abs(cycleDeg - eventCenter);
      const lift = delta < 95 ? Math.cos((delta / 95) * (Math.PI / 2)) * 0.085 : 0;
      v.valveStem.position.y = v.baseStemPos.y - lift;
    }

    // All 16 vertical solenoid plungers & coil springs actuate in 1-8-4-3-6-5-7-2 @ 0.5× cam cycle!
    for (const sol of animatedSolenoids) {
      const cycleDeg = (crankAngleDeg + sol.phaseOffsetDeg) % 720;
      const eventCenter = sol.isIntake ? 450 : 240;
      const delta = Math.abs(cycleDeg - eventCenter);
      const normLift = delta < 95 ? Math.cos((delta / 95) * (Math.PI / 2)) : 0;
      const stroke = normLift * 0.085;
      sol.plungerMesh.position.y = sol.basePlungerY - stroke;
      sol.springMesh.scale.y = Math.max(0.62, 1 - normLift * 0.36);
      const mat = sol.pulseCollar.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.emissive.setHex(sol.isIntake ? 0x0ea5e9 : 0xf97316);
        mat.emissiveIntensity = 0.12 + normLift * 0.95;
      }
    }

    return calculateCrankKinematics(crankAngleDeg, rpm, 3.48, 5.7);
  }

  // --------------------------------------------------------------------------
  // LIVE FLUID / AIRFLOW / FUEL SPRAY / BEARING THERMAL VISUALIZATION UPDATE
  // --------------------------------------------------------------------------
  function updateFlowVisuals(opts: FlowVisualOptions) {
    coolantFlowGroup.visible = opts.showCoolantFlow;
    airflowFuelGroup.visible = opts.showAirFuelFlow;

    // 1. Update Main / Rod / Cam Bearing heat colors
    if (opts.showBearingHeat) {
      for (const b of bearingHandles) {
        const tempF =
          b.type === 'main'
            ? opts.mainBearingTempF
            : b.type === 'rod'
              ? opts.rodBearingTempF
              : opts.camBearingTempF;
        const c = tempFToColor(tempF, 185, 290);
        b.thermalMat.color.copy(c);
        b.thermalMat.emissive.copy(c);
        b.thermalMat.emissiveIntensity = THREE.MathUtils.clamp((tempF - 175) / 140, 0.25, 1.05);
      }
    }

    // 2. Advance coolant circuit particles (speed ~ flowGpm, color follows circuit temp gradient)
    if (opts.showCoolantFlow) {
      const gpmScale = THREE.MathUtils.clamp(opts.coolantFlowGpm / 28, 0.25, 2.2);
      for (const node of coolantNodes) {
        const u = (node.phase + opts.timeSec * 0.16 * gpmScale) % 1;
        node.curve.getPointAt(u, node.mesh.position);
        // u=0..0.28 cool pump entry -> u=0.35..0.72 hot block/head -> u=0.75..0.9 thermostat/upper -> 1.0 rad reject
        let nodeTemp = 172;
        if (u < 0.25) {
          nodeTemp = 172 + u * 40;
        } else if (u < 0.7) {
          const hotT = (u - 0.25) / 0.45;
          nodeTemp = 182 + hotT * Math.max(25, opts.hotspotTempF - 182);
        } else if (u < 0.88) {
          const coolDrop = (u - 0.7) / 0.18;
          nodeTemp = THREE.MathUtils.lerp(opts.hotspotTempF, opts.thermostatTempF, coolDrop);
        } else {
          const radDrop = (u - 0.88) / 0.12;
          nodeTemp = THREE.MathUtils.lerp(opts.thermostatTempF, 172, radDrop);
        }
        const col = tempFToColor(nodeTemp, 168, 252);
        node.mat.color.copy(col);
        node.mat.emissive.copy(col);
      }
    }

    // 3. Advance Airflow Streamlines + Sequential Direct-Injector Fuel Pulses (1-8-4-3-6-5-7-2)
    if (opts.showAirFuelFlow) {
      const airSpeed = THREE.MathUtils.clamp(opts.airflowCfm / 420, 0.35, 2.6);
      for (const air of airflowNodes) {
        const u = (air.phase + opts.timeSec * 0.42 * airSpeed) % 1;
        air.curve.getPointAt(u, air.mesh.position);
      }
      for (const spray of fuelSprays) {
        const cycleDeg = (opts.crankAngleDeg + spray.phaseOffsetDeg) % 720;
        const delta = Math.abs(cycleDeg - 435);
        const active = delta < 90 ? Math.cos((delta / 90) * (Math.PI / 2)) : 0;
        const pulseScale = 0.45 + active * 0.9;
        spray.mesh.scale.set(pulseScale, 0.65 + active * 0.85, pulseScale);
        spray.mat.opacity = 0.18 + active * 0.78;
        spray.mat.emissiveIntensity = 0.35 + active * 1.45;
      }
    }

    // 4. Dynamic Header / Block Thermal & Fault Heatmap Reactivity
    const egtTemp = opts.egtF ?? 1120 + opts.rpm * 0.045;
    const ectTemp = opts.ectF ?? opts.thermostatTempF;
    const egtNorm = THREE.MathUtils.clamp((egtTemp - 980) / 720, 0, 1);
    const ectNorm = THREE.MathUtils.clamp((ectTemp - 175) / 85, 0, 1);
    for (const entry of partEntries) {
      if (entry.partId === 'headers') {
        const hdrCol = tempFToColor(950 + egtNorm * 750, 900, 1680);
        entry.thermalMat.color.copy(hdrCol);
        entry.thermalMat.emissive.copy(hdrCol);
        entry.thermalMat.emissiveIntensity = 0.32 + egtNorm * 0.85;
      } else if (entry.partId === 'block' && !entry.mesh.userData.bearingType) {
        const blkCol = tempFToColor(175 + ectNorm * 95, 165, 275);
        entry.thermalMat.color.copy(blkCol);
        entry.thermalMat.emissive.copy(blkCol);
        entry.thermalMat.emissiveIntensity = 0.14 + ectNorm * 0.48;
      }
    }
  }

  return {
    profile,
    engineGroup,
    partEntries,
    clickableMeshes,
    applyViewMode,
    animateCycle,
    updateFlowVisuals,
    dispose: () => {
      scene.remove(engineGroup);
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
