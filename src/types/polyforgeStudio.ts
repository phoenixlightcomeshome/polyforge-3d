import { ProvenanceTag } from '../data/sbc350Data';

export type StudioModuleId =
  | 'modeler'
  | 'draft'
  | 'workspace'
  | 'render'
  | 'video'
  | 'hardware';

export type AerospaceModuleId =
  | 'space-parts'
  | 'materials'
  | 'area9'
  | 'phoenix-craft'
  | 'manufacturing'
  | 'design-room'
  | 'standards';

export type SpacePartTemplateId =
  | 'custom-flange'
  | 'structural-bracket'
  | 'pressure-vessel-fitting'
  | 'bulkhead-panel'
  | 'thrust-mount'
  | 'docking-flange'
  | 'heat-shield-tile'
  | 'tank-dome'
  | 'antenna-mount'
  | 'truss-node';

export type ManufacturingProcessId =
  | 'cnc'
  | 'additive'
  | 'sheet-metal'
  | 'casting'
  | 'welding';

export type UnitSystem = 'in' | 'mm';
export type ConfigVariantId = 'rev-b' | 'verified-baseline';

export type SketchToolType =
  | 'select'
  | 'line'
  | 'rectangle'
  | 'circle'
  | 'arc'
  | 'polygon'
  | 'slot'
  | 'ellipse'
  | 'spline'
  | 'conic'
  | 'text';

export type SketchConstraintType =
  | 'Coincident'
  | 'Horizontal'
  | 'Vertical'
  | 'Parallel'
  | 'Perpendicular'
  | 'Tangent'
  | 'Equal'
  | 'Concentric'
  | 'Collinear'
  | 'Midpoint'
  | 'Symmetry'
  | 'Fix';

export type SketchDimensionType =
  | 'Linear-H'
  | 'Linear-V'
  | 'Aligned'
  | 'Radial'
  | 'Diameter'
  | 'Angular';

export type SketchPlane = 'XY Top' | 'XZ Front' | 'YZ Right' | 'Block Deck Face (9.025")';

export interface SketchEntity {
  id: string;
  kind: Exclude<SketchToolType, 'select'>;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  r?: number;
  rx?: number;
  ry?: number;
  sides?: number;
  slotWidth?: number;
  cx?: number;
  cy?: number;
  points?: Array<{ x: number; y: number }>;
  text?: string;
  font?: string;
  fontSize?: number;
  textDepth?: number;
  construction: boolean;
  fixed?: boolean;
  label?: string;
}

export interface SketchConstraint {
  id: string;
  type: SketchConstraintType;
  entityIds: string[];
}

export interface SketchDimension {
  id: string;
  type: SketchDimensionType;
  entityId: string;
  label: string;
  valueIn: number;
  locked: boolean;
}

export type FeatureKind =
  | 'Sketch'
  | 'Extrude'
  | 'Revolve'
  | 'Loft'
  | 'Sweep'
  | 'Coil'
  | 'Fillet'
  | 'Chamfer'
  | 'Shell'
  | 'Draft'
  | 'Hole'
  | 'Thread'
  | 'Pattern'
  | 'Combine'
  | 'BaseFlange'
  | 'EdgeFlange'
  | 'Bend';

export interface FeatureNode {
  id: string;
  name: string;
  kind: FeatureKind;
  suppressed: boolean;
  params: {
    depthIn?: number;
    extrudeMode?: 'Blind' | 'Symmetric' | 'Two-Sided' | 'Up-to-Face';
    depth2In?: number;
    revolveAngleDeg?: number;
    revolveAxis?: 'X' | 'Y';
    loftProfiles?: number;
    sweepPathLenIn?: number;
    coilTurns?: number;
    coilPitchIn?: number;
    coilDiaIn?: number;
    filletRadiusIn?: number;
    tangentChain?: boolean;
    chamferDistIn?: number;
    chamferAngleDeg?: number;
    shellWallIn?: number;
    shellRemoveFace?: 'Top' | 'Bottom' | 'Side';
    draftAngleDeg?: number;
    holeDiaIn?: number;
    holeStandard?: string;
    holeStyle?: 'Drill' | 'Tap' | 'Counterbore' | 'Countersink';
    threadSpec?: string;
    threadStandard?: 'Metric' | 'UNC';
    threadMode?: 'Cosmetic' | 'Modeled';
    patternType?: 'Linear' | 'Circular' | 'Mirror';
    patternCount?: number;
    patternSpacingIn?: number;
    combineOp?: 'Union' | 'Subtract' | 'Intersect';
    flangeAngleDeg?: number;
    flangeLengthIn?: number;
    bendRadiusIn?: number;
    kFactor?: number;
  };
}

export interface NamedParameter {
  name: string;
  expression: string;
  valueIn: number;
  unit: UnitSystem;
  provenance: ProvenanceTag;
  note: string;
}

export type JointType = 'Rigid' | 'Revolute' | 'Slider' | 'Cylindrical' | 'Ball';

export interface AssemblyJoint {
  id: string;
  name: string;
  type: JointType;
  partA: string;
  partB: string;
  value: number;
  min: number;
  max: number;
  unit: 'deg' | 'in';
}

export interface AssemblyPartState {
  id: string;
  name: string;
  visible: boolean;
  materialId: string;
  opacity: number;
  positionOffset: [number, number, number];
  sizeInches: [number, number, number];
}

// Module 2: Draft types
export type DraftToolType =
  | 'Select'
  | 'Line'
  | 'Polyline'
  | 'Arc'
  | 'Circle'
  | 'Ellipse'
  | 'Spline'
  | 'Rectangle'
  | 'Polygon'
  | 'Point'
  | 'Hatch'
  | 'Text'
  | 'Dim-Linear'
  | 'Dim-Aligned'
  | 'Dim-Radial'
  | 'Dim-Diameter'
  | 'Dim-Angular'
  | 'Dim-Ordinate'
  | 'Leader'
  | 'Symbol';

export interface DraftLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  color: string;
  lineweightMm: number;
}

export interface DraftEntity {
  id: string;
  layerId: string;
  kind: Exclude<DraftToolType, 'Select'>;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  r?: number;
  sides?: number;
  text?: string;
  hatchPattern?: 'ANSI31' | 'ANSI32' | 'Solid';
  dimValue?: number;
  symbolName?: 'Datum A' | 'Weld Fillet' | 'Surface 32Ra' | 'Centerline';
  points?: Array<{ x: number; y: number }>;
}

export type SheetSize = 'A4' | 'A3' | 'A2' | 'A1' | 'A0';
export type ProjectionAngle = 'Third-Angle' | 'First-Angle';

export interface TitleBlockData {
  title: string;
  drawnBy: string;
  date: string;
  scale: string;
  sheetNumber: string;
  revision: string;
}

// Module 4: Render types
export interface StudioMaterialDef {
  id: string;
  name: string;
  category: 'Metals' | 'Paints' | 'Plastics' | 'Rubber' | 'Glass';
  color: string;
  metalness: number;
  roughness: number;
  ior: number;
  clearcoat: number;
  bump: boolean;
}

export interface SceneLightDef {
  id: string;
  name: string;
  type: 'Key' | 'Fill' | 'Rim' | 'Point' | 'Spot' | 'Area' | 'Planar';
  enabled: boolean;
  intensity: number;
  color: string;
  position: [number, number, number];
}

export interface HdrPin {
  id: string;
  u: number;
  v: number;
  brightness: number;
  color: string;
}

export interface RenderQueueItem {
  id: string;
  label: string;
  resolution: '1080p' | '4K' | '8K';
  status: 'Queued' | 'Rendering' | 'Completed';
  progress: number;
  dataUrl?: string;
  createdAt: string;
}

// Module 5: Video types
export type VideoTrackId = 'Camera' | 'Parts' | 'Effects';

export interface VideoKeyframe {
  id: string;
  track: VideoTrackId;
  timeSec: number;
  label: string;
}

export interface VideoQueueItem {
  id: string;
  label: string;
  resolution: '1080p' | '4K' | '8K';
  fps: 24 | 30 | 60;
  status: 'Queued' | 'Encoding' | 'Completed';
  progress: number;
  estTimeSec: number;
  downloadUrl?: string;
}

export interface HardwareCheckResult {
  cpuCores: number | null;
  deviceMemoryGb: number | null;
  gpuRenderer: string | null;
  isSoftwareGl: boolean;
  screenWidth: number | null;
  screenHeight: number | null;
  devicePixelRatio: number | null;
  detectedTier: 'Minimum' | 'Recommended' | '8K Studio';
  availableFeatures: string[];
  degradedFeatures: Array<{ feature: string; reason: string }>;
}

// Section 14: Aerospace Studio shared state types
export interface AerospaceVerifiedDims {
  widthVerified: boolean;
  heightVerified: boolean;
  depthVerified: boolean;
  holeVerified: boolean;
}

export interface AerospaceAlloySpec {
  id: string;
  name: string;
  family: string;
  densityLbIn3: number;
  densityGcm3: number;
  yieldKsi: number;
  tensileKsi: number;
  maxOperatingTempF: number | null;
  maxTempProvenance: ProvenanceTag;
  certStatus: 'CERTIFIED' | 'MISSING CERT';
  certNote: string;
  studioMaterialId: string;
  provenance: ProvenanceTag;
}

export interface SpacePartTemplateDef {
  id: SpacePartTemplateId;
  name: string;
  partNumber: string;
  subsystem: string;
  defaultAlloyId: string;
  widthIn: number;
  heightIn: number;
  depthIn: number;
  boreDiaIn: number;
  filletRIn: number;
  holeCount: number;
  holeDiaIn: number;
  designLoadLbf: number;
  provenance: ProvenanceTag;
  summary: string;
}

export interface Area9EngineEntry {
  id: string;
  index: number;
  name: string;
  family: string;
  ci: number;
  hp: number;
  tq: number;
  massLbs: number;
  mountEnvelopeIn: [number, number, number];
  material: string;
  model3dProfileId: string;
  isBuilt3d: boolean;
  provenance: ProvenanceTag;
}

export interface PolyForgeStudioState {
  units: UnitSystem;
  activeConfig: ConfigVariantId;
  activePlane: SketchPlane;
  sketchEntities: SketchEntity[];
  sketchConstraints: SketchConstraint[];
  sketchDimensions: SketchDimension[];
  features: FeatureNode[];
  rollbackIndex: number;
  parameters: NamedParameter[];
  parts: AssemblyPartState[];
  joints: AssemblyJoint[];
  selectedPartId: string;
  // Section 14 Aerospace shared fields
  activeSpacePartId: SpacePartTemplateId;
  activeAlloyId: string;
  spaceDesignLoadLbf: number;
  verifiedDims: AerospaceVerifiedDims;
  // Cross-module render & animation controls
  studioPreset: 'Dark Studio' | 'White Studio' | 'Workshop Bench';
  hdriEnv: 'Studio' | 'Workshop' | 'Outdoor';
  hdriRotationDeg: number;
  hdriIntensity: number;
  causticsEnabled: boolean;
  rayTraceReflections: boolean;
  globalIllumination: boolean;
  softShadows: boolean;
  ambientOcclusion: boolean;
  denoise: boolean;
  cameraProjection: 'Perspective' | 'Orthographic';
  focalLengthMm: number;
  fStop: number;
  focusPartId: string;
  turntableAuto: boolean;
  sunTimeOfDay: number;
  lights: SceneLightDef[];
  hdrPins: HdrPin[];
  // Video controls
  explodeFactor: number;
  sectionCutEnabled: boolean;
  sectionCutPos: number;
  runCyclePlaying: boolean;
  runCycleRpm: number;
  slowMoFactor: 0.25 | 0.5 | 1;
  dofEnabled: boolean;
  motionBlurShutter: number;
  titleCardEnabled: boolean;
  titleCardText: string;
  fadeInOut: boolean;
}
