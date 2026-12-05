export type TabId =
  | 'bench'
  | 'calibrate'
  | 'sketch'
  | 'parts-matrix'
  | 'drawing-sheet'
  | 'drawings'
  | 'mfg-matrix'
  | 'tune'
  | 'engine-config'
  | 'modify'
  | 'drivetrain'
  | 'aero-matrix'
  | 'polyforge-studio'
  | 'aerospace-studio'
  | 'drawing-room'
  | 'builds'
  | 'library-matrix'
  | 'living-stage';

export interface NavTabDef {
  id: TabId;
  index?: number;
  label: string;
}

export const WORKBENCH_TABS: NavTabDef[] = [
  { id: 'bench', index: 1, label: '3D Bench' },
  { id: 'calibrate', index: 2, label: 'Calibrate' },
  { id: 'sketch', index: 3, label: 'Sketch & Build' },
  { id: 'parts-matrix', index: 4, label: 'Parts Matrix' },
  { id: 'drawing-sheet', index: 5, label: 'Drawing Sheet' },
  { id: 'drawings', index: 6, label: 'Drawings' },
  { id: 'mfg-matrix', index: 7, label: 'MFG Matrix' },
  { id: 'tune', index: 8, label: 'Tune' },
  { id: 'engine-config', index: 9, label: 'Engine Config' },
  { id: 'modify', index: 10, label: 'Modify' },
  { id: 'drivetrain', index: 11, label: 'Drivetrain' },
  { id: 'aero-matrix', index: 12, label: 'Aero Matrix' },
  { id: 'polyforge-studio', index: 13, label: 'PolyForge Studio' },
  { id: 'aerospace-studio', index: 14, label: 'Aerospace Studio' },
];

export type EngineViewMode = 'PBR' | 'CUTAWAY / X-RAY' | 'FEA STRESS' | 'THERMAL' | 'GD&T CLASH';
export type CameraPreset = 'FRONT' | 'TOP' | 'ISO';

export interface EnginePartSpec {
  id: string;
  name: string;
  partNumber: string;
  material: string;
  dimensions: string;
  massLbs: number;
  stressPeakKsi: number;
  tempPeakF: number;
  status: 'VERIFIED' | 'PROVISIONAL' | 'MEASUREMENT NEEDED';
  gdtNote: string;
}

export const ENGINE_PARTS: EnginePartSpec[] = [
  {
    id: 'block',
    name: 'Engine Block (Chevy Orange 90° V8)',
    partNumber: 'GM-3970010-B',
    material: 'Chevy Orange Enamel / Class 30 Cast Iron / Forged Internals',
    dimensions: 'Bore 4.000" · Stroke 3.480" · 4.400" bore spacing · Deck 9.025" · 5.700" rods',
    massLbs: 162.4,
    stressPeakKsi: 24.8,
    tempPeakF: 218,
    status: 'VERIFIED',
    gdtNote: 'Deck 9.025" · Block interface flange · 4.400 in. bore spacing (SOURCED)',
  },
  {
    id: 'camless-heads',
    name: 'Camless Solenoid Heads (16× Vertical)',
    partNumber: 'Performer 60909',
    material: 'Brushed 356-T6 Aluminum / Chrome-Silicon Springs / Black Anodized Rail',
    dimensions: '500mm (19.685") length · 1.94"/1.50" valves · 23° valve angle · 64cc chambers · 14mm×.750 plugs',
    massLbs: 44.0,
    stressPeakKsi: 19.6,
    tempPeakF: 235,
    status: 'VERIFIED',
    gdtNote: '16 vertical solenoids (E-I-I-E-E-I-I-E), return springs, EFI rail, direct injectors, waterproof connectors',
  },
  {
    id: 'intake',
    name: 'Weiand 6-71 Blower Manifold (#7136)',
    partNumber: 'Weiand #7136',
    material: 'Polished Ribbed Cast Aluminum + Twin-Bore Scoop Horn',
    dimensions: 'Height 3.6875" (SOURCED) -> 12.7125" stack vs 12.763277" apex (Δ 0.0508" NEEDING RAY\'S MEASUREMENT) · #7201 1.280×2.090"',
    massLbs: 28.4,
    stressPeakKsi: 8.4,
    tempPeakF: 145,
    status: 'PROVISIONAL',
    gdtNote: 'One-piece ribbed blower & valley manifold; bolt pattern/footprint NEEDING RAY\'S MEASUREMENT',
  },
  {
    id: 'headers',
    name: 'Tubular Exhaust Headers (4-1)',
    partNumber: 'QF-HDR-1625',
    material: 'Polished 304 Stainless Steel',
    dimensions: '1.625" OD primaries × 0.375" laser flange × 2.50" flange width',
    massLbs: 26.8,
    stressPeakKsi: 31.2,
    tempPeakF: 1350,
    status: 'VERIFIED',
    gdtNote: '4 individual swept tubes/side into slip-fit merge collector · Exhaust port openings',
  },
  {
    id: 'pulleys',
    name: 'Front Drive, 0.5× Cam Sprocket & Alternator',
    partNumber: 'QF-FEAD-350',
    material: 'Machined Steel / Polished Al Brackets / Copper Stator Windings / Rubber Belt',
    dimensions: '6.75" harmonic damper · 0.5× cam sprocket · Cogged + V-belt drives',
    massLbs: 14.5,
    stressPeakKsi: 18.9,
    tempPeakF: 165,
    status: 'VERIFIED',
    gdtNote: 'Cam sprocket = crank × 0.5 · Alternator w/ exposed copper windings & bracket bolts',
  },
  {
    id: 'radiator',
    name: 'Finned Aluminum Radiator & Hoses',
    partNumber: 'QF-RAD-350-AL',
    material: 'Louvered 3003 Aluminum Core / Polished Tanks / Matte Rubber / Brass',
    dimensions: '24.5" W × 16.5" H × 2.25" core · 1.50" upper / 1.75" lower molded hoses',
    massLbs: 12.8,
    stressPeakKsi: 4.2,
    tempPeakF: 195,
    status: 'VERIFIED',
    gdtNote: 'Visible finned core, billet cap, brass petcock, worm-gear hose clamps',
  },
  {
    id: 'starter',
    name: 'Starter Motor Assembly',
    partNumber: 'QF-STR-168T',
    material: 'Cast Iron Housing / Brushed Al Solenoid / Copper Studs',
    dimensions: '168-tooth ring gear engagement · 9.6 lbs gear-reduction unit',
    massLbs: 9.6,
    stressPeakKsi: 11.4,
    tempPeakF: 190,
    status: 'VERIFIED',
    gdtNote: '168-tooth flywheel clearance 0.025"–0.045" w/ copper terminal studs',
  },
  {
    id: 'fan',
    name: 'Cooling Fan (6-Blade)',
    partNumber: 'QF-FAN-175',
    material: 'Anodized Composite Blades / Machined Steel Hub',
    dimensions: '17.5" swept diameter · 4-bolt water pump pilot hub',
    massLbs: 4.1,
    stressPeakKsi: 8.7,
    tempPeakF: 175,
    status: 'VERIFIED',
    gdtNote: 'Dynamic balance G6.3 @ 6,200 rpm',
  },
];

export const ACTIVE_ENGINE_BASELINE = {
  designation: 'ACTIVE ENGINE — SBC 350 Rev B',
  architecture: 'V8 90°',
  displacementCi: 350.02,
  boreIn: 4.0,
  strokeIn: 3.48,
  rodLengthIn: 5.15,
  rodRatio: 1.48,
  compressionBaseline: '9.9:1',
  compressionCurrent: '9.99:1',
  torqueLbFt: 325.4,
  torqueRpm: 3700,
  horsepower: 275,
  horsepowerRpm: 5500,
  redlineRpm: 6200,
  firingOrder: '1-8-4-3-6-5-7-2',
  blockMaterial: 'Cast-iron block',
  internals: 'Forged internals',
  fuelCapacityGal: 12.5,
};

export interface CalibrationTarget {
  id: string;
  label: string;
  targetInches: number | null;
  pixelSpan: number | null;
  displayValue: string;
  flag: 'CALIBRATED' | 'UNMEASURED' | 'MEASUREMENT NEEDED';
  axis: 'horizontal' | 'vertical';
  coord: { x1: number; y1: number; x2: number; y2: number };
}

export const CALIBRATION_TARGETS: CalibrationTarget[] = [
  {
    id: 'block-length',
    label: 'Block Length',
    targetInches: 24.0,
    pixelSpan: 240,
    displayValue: '24.00"',
    flag: 'CALIBRATED',
    axis: 'horizontal',
    coord: { x1: 140, y1: 310, x2: 620, y2: 310 },
  },
  {
    id: 'head-width',
    label: 'Head Width',
    targetInches: 10.0,
    pixelSpan: 100,
    displayValue: '10.00"',
    flag: 'CALIBRATED',
    axis: 'horizontal',
    coord: { x1: 210, y1: 112, x2: 410, y2: 112 },
  },
  {
    id: 'flange-width',
    label: 'Flange Width',
    targetInches: 2.5,
    pixelSpan: 25,
    displayValue: '2.50"',
    flag: 'CALIBRATED',
    axis: 'horizontal',
    coord: { x1: 570, y1: 210, x2: 620, y2: 210 },
  },
  {
    id: 'tdc-height',
    label: 'TDC Height',
    targetInches: null,
    pixelSpan: null,
    displayValue: 'UNMEASURED',
    flag: 'UNMEASURED',
    axis: 'vertical',
    coord: { x1: 115, y1: 145, x2: 115, y2: 270 },
  },
  {
    id: 'head-diameter',
    label: 'Head Diameter',
    targetInches: null,
    pixelSpan: null,
    displayValue: 'UNMEASURED',
    flag: 'UNMEASURED',
    axis: 'horizontal',
    coord: { x1: 260, y1: 155, x2: 340, y2: 155 },
  },
  {
    id: 'manifold-height',
    label: 'Manifold Height',
    targetInches: null,
    pixelSpan: null,
    displayValue: 'MEASUREMENT NEEDED',
    flag: 'MEASUREMENT NEEDED',
    axis: 'vertical',
    coord: { x1: 655, y1: 85, x2: 655, y2: 185 },
  },
];

export interface PartMatrixRow {
  partNumber: string;
  name: string;
  material: string;
  datumRef: string;
  dimensionSpec: string;
  status: 'VERIFIED' | 'MEASUREMENT NEEDED' | 'PROVISIONAL';
  note: string;
}

export const PARTS_MATRIX_ROWS: PartMatrixRow[] = [
  {
    partNumber: 'QF-HG-350-A',
    name: 'SBC Head Gasket',
    material: 'Multi-Layer Steel (MLS) / Viton',
    datumRef: 'Deck A / Dowel Pins',
    dimensionSpec: '24.00" × 10.00" × 0.25" (3-hole 0.75")',
    status: 'VERIFIED',
    note: 'Bench geometry validated against Rev B deck plate.',
  },
  {
    partNumber: 'QF-BR-350-B',
    name: 'Bore Diameter',
    material: 'Cast-Iron Cylinder Sleeve',
    datumRef: 'Cyl Centerline 1–8',
    dimensionSpec: 'MEASUREMENT NEEDED',
    status: 'MEASUREMENT NEEDED',
    note: 'Requires bore gauge verification at top, mid, and skirt.',
  },
  {
    partNumber: 'QF-IG-350-C',
    name: 'SBC Intake Gasket',
    material: 'Composite Aramid / Steel Core',
    datumRef: 'Head Intake Flange B',
    dimensionSpec: '1.28" × 2.09" Rectangular Port',
    status: 'PROVISIONAL',
    note: 'Verify fitment before quoting',
  },
];

export interface DrawingRegisterItem {
  sheetNo: string;
  title: string;
  partNumber: string;
  rev: string;
  date: string;
  scale: string;
  status: 'VERIFIED' | 'PROVISIONAL' | 'MEASUREMENT NEEDED';
}

export const DRAWINGS_REGISTER: DrawingRegisterItem[] = [
  {
    sheetNo: 'SHT-01',
    title: 'SBC HEAD GASKET',
    partNumber: 'QF-HG-350-A',
    rev: 'Rev A',
    date: '2026-12-03',
    scale: '1:2',
    status: 'VERIFIED',
  },
  {
    sheetNo: 'SHT-02',
    title: 'INTAKE GASKET',
    partNumber: 'QF-IG-350-C',
    rev: 'Rev A',
    date: '2026-12-03',
    scale: '1:2',
    status: 'PROVISIONAL',
  },
  {
    sheetNo: 'SHT-03',
    title: 'BORE DIAMETER',
    partNumber: 'QF-BR-350-B',
    rev: 'Rev A',
    date: '2026-12-03',
    scale: '1:1',
    status: 'MEASUREMENT NEEDED',
  },
  {
    sheetNo: 'SHT-04',
    title: 'BLOCK DECK FACE & DOWELS',
    partNumber: 'GM-3970010-D',
    rev: 'Rev A',
    date: '2026-12-03',
    scale: '1:4',
    status: 'VERIFIED',
  },
  {
    sheetNo: 'SHT-05',
    title: 'EXHAUST HEADER FLANGE',
    partNumber: 'QF-HDR-FLG',
    rev: 'Rev A',
    date: '2026-12-03',
    scale: '1:2',
    status: 'VERIFIED',
  },
  {
    sheetNo: 'SHT-06',
    title: 'CRANKSHAFT SNOUT & DAMPER',
    partNumber: 'QF-CRK-350',
    rev: 'Rev A',
    date: '2026-12-03',
    scale: '1:2',
    status: 'VERIFIED',
  },
  {
    sheetNo: 'SHT-07',
    title: 'FRONT ACCESSORY BRACKET',
    partNumber: 'QF-FEAD-BRK',
    rev: 'Rev A',
    date: '2026-12-03',
    scale: '1:2',
    status: 'PROVISIONAL',
  },
  {
    sheetNo: 'SHT-08',
    title: 'BELLHOUSING MOUNT PATTERN',
    partNumber: 'QF-BH-350',
    rev: 'Rev A',
    date: '2026-12-03',
    scale: '1:4',
    status: 'VERIFIED',
  },
];

export interface BomItem {
  item: number;
  partNumber: string;
  description: string;
  material: string;
  qty: number;
  unitWeightLbs: number;
  drawingRef: string;
}

export const DRAWINGS_BOM: BomItem[] = [
  {
    item: 1,
    partNumber: 'QF-HG-350-A',
    description: 'SBC Head Gasket Plate (24.00" × 10.00")',
    material: '301SS MLS / Viton Coat',
    qty: 2,
    unitWeightLbs: 1.75,
    drawingRef: 'SHT-01',
  },
  {
    item: 2,
    partNumber: 'QF-IG-350-C',
    description: 'SBC Intake Manifold Gasket Set',
    material: 'Aramid Composite',
    qty: 2,
    unitWeightLbs: 0.42,
    drawingRef: 'SHT-02',
  },
  {
    item: 3,
    partNumber: 'QF-BR-350-B',
    description: 'Cylinder Bore Sleeve Inspection Gauge',
    material: 'Cast Iron Ref',
    qty: 8,
    unitWeightLbs: 1.15,
    drawingRef: 'SHT-03',
  },
  {
    item: 4,
    partNumber: 'GM-3970010-D',
    description: '90° V8 Cast-Iron Block Assembly',
    material: 'Class 30 Grey Iron',
    qty: 1,
    unitWeightLbs: 162.4,
    drawingRef: 'SHT-04',
  },
  {
    item: 5,
    partNumber: 'QF-HDR-FLG',
    description: '3/8" Laser-Cut Header Flange',
    material: '304 Stainless Steel',
    qty: 2,
    unitWeightLbs: 3.1,
    drawingRef: 'SHT-05',
  },
  {
    item: 6,
    partNumber: 'QF-FEAD-350',
    description: 'Billet Crank & Water Pump Pulley Set',
    material: '6061-T6 Aluminum',
    qty: 1,
    unitWeightLbs: 14.5,
    drawingRef: 'SHT-06',
  },
];

export interface MfgRoutePart {
  id: string;
  partName: string;
  partNumber: string;
  process: string;
  material: string;
  leadTime: string;
  unitCost: number;
  batchQty: number;
  vendorClass: string;
}

export const MFG_MATRIX_PARTS: MfgRoutePart[] = [
  {
    id: 'mfg-1',
    partName: 'SBC Head Gasket Plate (MLS Blank)',
    partNumber: 'QF-HG-350-A',
    process: 'Waterjet + Precision Stamping',
    material: '301 Full-Hard Stainless Steel',
    leadTime: '3–5 wk',
    unitCost: 1350,
    batchQty: 1,
    vendorClass: 'Process Group A — Sheet/Gasket',
  },
  {
    id: 'mfg-2',
    partName: 'Dual-Plane Intake Manifold Casting & Port Match',
    partNumber: 'QF-SBC-350-INT',
    process: '5-Axis CNC Machining + Sand Cast',
    material: '356-T6 Aluminum Alloy',
    leadTime: '3–5 wk',
    unitCost: 3000,
    batchQty: 1,
    vendorClass: 'Process Group B — CNC/Casting',
  },
  {
    id: 'mfg-3',
    partName: 'SBC 350 Rev B Machined Block & Forged Rotating Kit',
    partNumber: 'GM-3970010-B',
    process: '5-Axis CNC Machining + Hone',
    material: 'Class 30 Grey Iron / 4340 Steel',
    leadTime: '3–5 wk',
    unitCost: 8400,
    batchQty: 1,
    vendorClass: 'Process Group B — CNC/Casting',
  },
];

export interface TuneParams {
  rpm: number;
  ve: number;
  sparkDeg: number;
  afr: number;
  boostPsi: number;
  fuelPumpOn: boolean;
  fuelPressurePsi: number;
  oilPressurePsi: number;
  ectF: number;
  oilTempF: number;
  coolantF: number;
  egtF: number;
}

export const DEFAULT_TUNE_PARAMS: TuneParams = {
  rpm: 2000,
  ve: 100.0,
  sparkDeg: 35,
  afr: 12.0,
  boostPsi: 0.0,
  fuelPumpOn: true,
  fuelPressurePsi: 45,
  oilPressurePsi: 45,
  ectF: 192,
  oilTempF: 200,
  coolantF: 190,
  egtF: 1350,
};

export interface UpgradeItem {
  id: string;
  key: string;
  name: string;
  category: 'Valvetrain' | 'Top End' | 'Induction' | 'Exhaust' | 'Bottom End' | 'Forced Induction';
  cost: number;
  hpDelta: number;
  torqueDelta: number;
  redlineDelta: number;
  compressionDelta: number;
  summary: string;
}

export const MODIFY_UPGRADES: UpgradeItem[] = [
  {
    id: 'cam',
    key: 'CAM',
    name: 'Hydraulic Roller Camshaft (224/230 @ .050")',
    category: 'Valvetrain',
    cost: 485,
    hpDelta: 38,
    torqueDelta: 24,
    redlineDelta: 400,
    compressionDelta: 0,
    summary: 'Increases mid-to-high RPM lift and duration; broadens torque curve.',
  },
  {
    id: 'rockers',
    key: 'ROCKERS',
    name: '1.6:1 Full Roller Aluminum Rocker Arms',
    category: 'Valvetrain',
    cost: 340,
    hpDelta: 14,
    torqueDelta: 11,
    redlineDelta: 150,
    compressionDelta: 0,
    summary: 'Reduces valvetrain friction and boosts effective valve lift by ~6.7%.',
  },
  {
    id: 'heads',
    key: 'HEADS',
    name: 'CNC 195cc Aluminum Cylinder Heads (64cc)',
    category: 'Top End',
    cost: 1850,
    hpDelta: 62,
    torqueDelta: 42,
    redlineDelta: 300,
    compressionDelta: 0.35,
    summary: 'High-velocity intake runners and improved quench chamber geometry.',
  },
  {
    id: 'port',
    key: 'PORT',
    name: '5-Axis Bowl & Runner Port Blending',
    category: 'Top End',
    cost: 620,
    hpDelta: 19,
    torqueDelta: 14,
    redlineDelta: 100,
    compressionDelta: 0,
    summary: 'Matches port exit to SBC Intake Gasket profile (+18 CFM @ 0.500").',
  },
  {
    id: 'valves',
    key: 'VALVES',
    name: '2.02" / 1.60" Stainless Undercut Valves + Dual Springs',
    category: 'Valvetrain',
    cost: 410,
    hpDelta: 12,
    torqueDelta: 8,
    redlineDelta: 350,
    compressionDelta: 0,
    summary: 'Prevents valve float past 6,500 rpm and increases curtain flow area.',
  },
  {
    id: 'intake',
    key: 'INTAKE',
    name: 'Air-Gap Dual-Plane High-Rise Intake Manifold',
    category: 'Induction',
    cost: 395,
    hpDelta: 18,
    torqueDelta: 16,
    redlineDelta: 100,
    compressionDelta: 0,
    summary: 'Thermally isolates plenum from hot lifter valley oil.',
  },
  {
    id: 'mpfi',
    key: 'MPFI',
    name: 'Sequential Multi-Port EFI Conversion (8-Injector)',
    category: 'Induction',
    cost: 2150,
    hpDelta: 22,
    torqueDelta: 20,
    redlineDelta: 150,
    compressionDelta: 0,
    summary: 'Individual cylinder fuel trim, closed-loop AFR, and crisp cold start.',
  },
  {
    id: 'headers',
    key: 'HEADERS',
    name: '1-3/4" Long-Tube Equal-Length Ceramic Headers',
    category: 'Exhaust',
    cost: 680,
    hpDelta: 24,
    torqueDelta: 22,
    redlineDelta: 0,
    compressionDelta: 0,
    summary: 'Optimizes primary scavenging pulse at 3,700–5,800 rpm.',
  },
  {
    id: 'exhaust',
    key: 'EXHAUST',
    name: '3.0" Mandrel-Bent Dual X-Pipe Exhaust System',
    category: 'Exhaust',
    cost: 890,
    hpDelta: 15,
    torqueDelta: 12,
    redlineDelta: 0,
    compressionDelta: 0,
    summary: 'Reduces backpressure to < 1.8 psi at peak airflow.',
  },
  {
    id: 'mill',
    key: 'MILL',
    name: 'Deck & Head Milling (-0.030" Flatness Skim)',
    category: 'Top End',
    cost: 275,
    hpDelta: 11,
    torqueDelta: 15,
    redlineDelta: 0,
    compressionDelta: 0.45,
    summary: 'Raises static CR for sharper throttle response; verify TDC Height.',
  },
  {
    id: 'stroker',
    key: 'STROKER',
    name: '383ci Stroker Assembly (3.75" Forged 4340 Crank)',
    category: 'Bottom End',
    cost: 2450,
    hpDelta: 55,
    torqueDelta: 78,
    redlineDelta: -200,
    compressionDelta: 0.25,
    summary: 'Increases swept displacement to 383.1 ci; upgrades rod ratio geometry.',
  },
  {
    id: 'blower',
    key: 'BLOWER',
    name: 'Roots 6-71 / Twin-Screw Supercharger Kit (6.5 PSI)',
    category: 'Forced Induction',
    cost: 4600,
    hpDelta: 145,
    torqueDelta: 152,
    redlineDelta: 0,
    compressionDelta: 0,
    summary: 'Positive-displacement boost; requires 93+ octane and forged pistons.',
  },
];

export interface DrivetrainPattern {
  id: string;
  vehicleClass: string;
  transmission: string;
  tireSize: string;
  firstGearRatio: number;
  converterMult: number;
  axleRatio: number;
  ratedLimitLbFt: number;
  computedTorqueLbFt: number;
  overRatedTorque: boolean;
}

// 28 deterministic patterns (vehicle classes x transmissions x tire sizes)
// Exactly 3 rows flagged OVER RATED TORQUE, including:
// 4X4 / 6L80E / 37x12.5 = 1,350.00 lb-ft vs 1,350 lb-ft limit
export const DRIVETRAIN_PATTERNS: DrivetrainPattern[] = [
  { id: 'dt-01', vehicleClass: 'STREET COUPE', transmission: 'T56 6-SPD', tireSize: '275/40R17', firstGearRatio: 2.66, converterMult: 1.0, axleRatio: 3.42, ratedLimitLbFt: 1100, computedTorqueLbFt: 865.56, overRatedTorque: false },
  { id: 'dt-02', vehicleClass: 'STREET COUPE', transmission: 'T56 6-SPD', tireSize: '295/35R18', firstGearRatio: 2.66, converterMult: 1.0, axleRatio: 3.73, ratedLimitLbFt: 1100, computedTorqueLbFt: 865.56, overRatedTorque: false },
  { id: 'dt-03', vehicleClass: 'STREET COUPE', transmission: 'TH350', tireSize: '255/60R15', firstGearRatio: 2.52, converterMult: 1.35, axleRatio: 3.08, ratedLimitLbFt: 1200, computedTorqueLbFt: 1107.01, overRatedTorque: false },
  { id: 'dt-04', vehicleClass: 'STREET COUPE', transmission: 'TH350', tireSize: '275/40R17', firstGearRatio: 2.52, converterMult: 1.35, axleRatio: 3.42, ratedLimitLbFt: 1200, computedTorqueLbFt: 1107.01, overRatedTorque: false },
  { id: 'dt-05', vehicleClass: 'STREET COUPE', transmission: '700R4', tireSize: '255/60R15', firstGearRatio: 3.06, converterMult: 1.25, axleRatio: 3.42, ratedLimitLbFt: 1300, computedTorqueLbFt: 1244.66, overRatedTorque: false },
  { id: 'dt-06', vehicleClass: 'PRO TOURING', transmission: 'T56 MAGNUM', tireSize: '305/30R19', firstGearRatio: 2.97, converterMult: 1.0, axleRatio: 3.73, ratedLimitLbFt: 1250, computedTorqueLbFt: 966.44, overRatedTorque: false },
  { id: 'dt-07', vehicleClass: 'PRO TOURING', transmission: 'T56 MAGNUM', tireSize: '315/30R18', firstGearRatio: 2.97, converterMult: 1.0, axleRatio: 4.10, ratedLimitLbFt: 1250, computedTorqueLbFt: 966.44, overRatedTorque: false },
  { id: 'dt-08', vehicleClass: 'PRO TOURING', transmission: '4L60E', tireSize: '275/40R17', firstGearRatio: 3.06, converterMult: 1.22, axleRatio: 3.73, ratedLimitLbFt: 1300, computedTorqueLbFt: 1214.78, overRatedTorque: false },
  { id: 'dt-09', vehicleClass: 'PRO TOURING', transmission: '4L60E', tireSize: '295/35R18', firstGearRatio: 3.06, converterMult: 1.22, axleRatio: 3.42, ratedLimitLbFt: 1300, computedTorqueLbFt: 1214.78, overRatedTorque: false },
  { id: 'dt-10', vehicleClass: 'PRO TOURING', transmission: '6L80E', tireSize: '295/35R18', firstGearRatio: 4.03, converterMult: 1.0, axleRatio: 3.42, ratedLimitLbFt: 1350, computedTorqueLbFt: 1311.36, overRatedTorque: false },
  { id: 'dt-11', vehicleClass: 'DRAG STRIP', transmission: 'TH400', tireSize: '28x10.5 Slick', firstGearRatio: 2.48, converterMult: 1.55, axleRatio: 4.10, ratedLimitLbFt: 1450, computedTorqueLbFt: 1250.84, overRatedTorque: false },
  { id: 'dt-12', vehicleClass: 'DRAG STRIP', transmission: 'TH400', tireSize: '29.5x10.5 Slick', firstGearRatio: 2.48, converterMult: 1.65, axleRatio: 4.30, ratedLimitLbFt: 1450, computedTorqueLbFt: 1331.54, overRatedTorque: false },
  { id: 'dt-13', vehicleClass: 'DRAG STRIP', transmission: 'POWERGLIDE', tireSize: '28x10.5 Slick', firstGearRatio: 1.76, converterMult: 1.85, axleRatio: 4.56, ratedLimitLbFt: 1500, computedTorqueLbFt: 1059.50, overRatedTorque: false },
  { id: 'dt-14', vehicleClass: 'DRAG STRIP', transmission: 'POWERGLIDE', tireSize: '31x10.5W Slick', firstGearRatio: 1.80, converterMult: 1.90, axleRatio: 4.88, ratedLimitLbFt: 1500, computedTorqueLbFt: 1112.87, overRatedTorque: false },
  { id: 'dt-15', vehicleClass: 'DRAG STRIP', transmission: '4L80E', tireSize: '28x10.5 Slick', firstGearRatio: 2.48, converterMult: 1.50, axleRatio: 3.73, ratedLimitLbFt: 1450, computedTorqueLbFt: 1210.49, overRatedTorque: false },
  { id: 'dt-16', vehicleClass: 'SPORT TRUCK', transmission: '4L60E', tireSize: '275/55R20', firstGearRatio: 3.06, converterMult: 1.32, axleRatio: 3.73, ratedLimitLbFt: 1300, computedTorqueLbFt: 1314.35, overRatedTorque: true },
  { id: 'dt-17', vehicleClass: 'SPORT TRUCK', transmission: '4L80E', tireSize: '275/55R20', firstGearRatio: 2.48, converterMult: 1.35, axleRatio: 3.73, ratedLimitLbFt: 1450, computedTorqueLbFt: 1089.44, overRatedTorque: false },
  { id: 'dt-18', vehicleClass: 'SPORT TRUCK', transmission: '6L80E', tireSize: '305/50R20', firstGearRatio: 4.03, converterMult: 1.02, axleRatio: 3.42, ratedLimitLbFt: 1350, computedTorqueLbFt: 1337.59, overRatedTorque: false },
  { id: 'dt-19', vehicleClass: 'SPORT TRUCK', transmission: '700R4', tireSize: '255/70R15', firstGearRatio: 3.06, converterMult: 1.28, axleRatio: 3.42, ratedLimitLbFt: 1300, computedTorqueLbFt: 1274.53, overRatedTorque: false },
  { id: 'dt-20', vehicleClass: '4X4', transmission: '6L80E', tireSize: '33x12.5', firstGearRatio: 4.03, converterMult: 1.0, axleRatio: 4.10, ratedLimitLbFt: 1350, computedTorqueLbFt: 1311.36, overRatedTorque: false },
  { id: 'dt-21', vehicleClass: '4X4', transmission: '6L80E', tireSize: '35x12.5', firstGearRatio: 4.03, converterMult: 1.02, axleRatio: 4.56, ratedLimitLbFt: 1350, computedTorqueLbFt: 1337.59, overRatedTorque: false },
  { id: 'dt-22', vehicleClass: '4X4', transmission: '6L80E', tireSize: '37x12.5', firstGearRatio: 4.03, converterMult: 1.029464, axleRatio: 4.88, ratedLimitLbFt: 1350, computedTorqueLbFt: 1350.00, overRatedTorque: true },
  { id: 'dt-23', vehicleClass: '4X4', transmission: '4L80E', tireSize: '35x12.5', firstGearRatio: 2.48, converterMult: 1.45, axleRatio: 4.56, ratedLimitLbFt: 1450, computedTorqueLbFt: 1170.14, overRatedTorque: false },
  { id: 'dt-24', vehicleClass: '4X4', transmission: 'SM465 4-SPD', tireSize: '37x12.5', firstGearRatio: 6.55, converterMult: 1.0, axleRatio: 4.56, ratedLimitLbFt: 1850, computedTorqueLbFt: 2131.37, overRatedTorque: true },
  { id: 'dt-25', vehicleClass: 'TOW RIG', transmission: '4L80E', tireSize: '265/75R16', firstGearRatio: 2.48, converterMult: 1.50, axleRatio: 4.10, ratedLimitLbFt: 1450, computedTorqueLbFt: 1210.49, overRatedTorque: false },
  { id: 'dt-26', vehicleClass: 'TOW RIG', transmission: 'TH400', tireSize: '265/75R16', firstGearRatio: 2.48, converterMult: 1.55, axleRatio: 4.10, ratedLimitLbFt: 1450, computedTorqueLbFt: 1250.84, overRatedTorque: false },
  { id: 'dt-27', vehicleClass: 'TOW RIG', transmission: 'NV4500 5-SPD', tireSize: '285/75R16', firstGearRatio: 5.61, converterMult: 1.0, axleRatio: 4.10, ratedLimitLbFt: 1900, computedTorqueLbFt: 1825.49, overRatedTorque: false },
  { id: 'dt-28', vehicleClass: 'TRACK DAY', transmission: 'T56 MAGNUM', tireSize: '315/30R18', firstGearRatio: 2.66, converterMult: 1.0, axleRatio: 3.90, ratedLimitLbFt: 1250, computedTorqueLbFt: 865.56, overRatedTorque: false },
];

export interface AeroCriterion {
  id: string;
  criterion: string;
  target: string;
  currentEstimate: string;
  weightPct: number;
  status: 'PASS' | 'ADVISORY' | 'FLAG';
  note: string;
}

export const AERO_CRITERIA: AeroCriterion[] = [
  { id: 'ac-1', criterion: 'Structural Stiffness', target: '≥ 24,000 N·m/deg', currentEstimate: '25,800 N·m/deg', weightPct: 16, status: 'PASS', note: 'Cast-iron main webs + 4-bolt caps validated.' },
  { id: 'ac-2', criterion: 'Aerodynamic Drag (CdA)', target: '≤ 0.34 Cd', currentEstimate: '0.328 Cd', weightPct: 14, status: 'PASS', note: 'Underhood radiator ducting seals front grille spill.' },
  { id: 'ac-3', criterion: 'Cooling Airflow & Rejection', target: '≥ 1,650 CFM @ 190°F', currentEstimate: '1,720 CFM', weightPct: 14, status: 'PASS', note: '6-blade fan + shroud maintains ECT 192°F.' },
  { id: 'ac-4', criterion: 'Powertrain Dry Weight', target: '≤ 540 lbs dressed', currentEstimate: '518.4 lbs', weightPct: 12, status: 'PASS', note: 'Aluminum intake + billet FEAD saves 28 lbs.' },
  { id: 'ac-5', criterion: 'Front/Rear Downforce Balance', target: '42% / 58% split', currentEstimate: '41.5% / 58.5%', weightPct: 10, status: 'PASS', note: 'Front splitter offset compensates block mass.' },
  { id: 'ac-6', criterion: 'Undertray Sump Clearance', target: '≥ 4.25" static', currentEstimate: '4.40" static', weightPct: 10, status: 'PASS', note: 'Low-profile baffled pan clears crossmember.' },
  { id: 'ac-7', criterion: 'Exhaust Thermal Extraction', target: 'Header bay < 260°F', currentEstimate: '248°F peak', weightPct: 12, status: 'ADVISORY', note: '304SS header radiation managed via louver vents.' },
  { id: 'ac-8', criterion: 'Intake Ram Pressure Recovery', target: '≥ 92% @ 100 mph', currentEstimate: '94.1% recovery', weightPct: 12, status: 'PASS', note: 'Sealed cowl plenum feeds 4-bbl / MPFI hat.' },
];

export interface MaterialRef {
  code: string;
  name: string;
  densityLbIn3: number;
  yieldKsi: number;
  maxTempF: number;
  certStatus: 'CERTIFIED' | 'MISSING CERT';
}

export const AERO_MATERIALS: MaterialRef[] = [
  { code: 'MAT-01', name: 'Class 30 Grey Cast Iron', densityLbIn3: 0.26, yieldKsi: 32, maxTempF: 850, certStatus: 'CERTIFIED' },
  { code: 'MAT-02', name: '356-T6 Cast Aluminum', densityLbIn3: 0.097, yieldKsi: 24, maxTempF: 400, certStatus: 'CERTIFIED' },
  { code: 'MAT-03', name: '6061-T6 Billet Aluminum', densityLbIn3: 0.098, yieldKsi: 40, maxTempF: 350, certStatus: 'CERTIFIED' },
  { code: 'MAT-04', name: '4340 Chromoly Forged Steel', densityLbIn3: 0.283, yieldKsi: 135, maxTempF: 900, certStatus: 'CERTIFIED' },
  { code: 'MAT-05', name: '304 Stainless Steel', densityLbIn3: 0.289, yieldKsi: 35, maxTempF: 1500, certStatus: 'CERTIFIED' },
  { code: 'MAT-06', name: '301 Full-Hard Stainless (MLS)', densityLbIn3: 0.285, yieldKsi: 140, maxTempF: 1100, certStatus: 'CERTIFIED' },
  { code: 'MAT-07', name: 'Viton Fluoroelastomer Coat', densityLbIn3: 0.065, yieldKsi: 2.1, maxTempF: 450, certStatus: 'CERTIFIED' },
  { code: 'MAT-08', name: 'Aramid Fiber Composite', densityLbIn3: 0.052, yieldKsi: 18, maxTempF: 520, certStatus: 'MISSING CERT' },
  { code: 'MAT-09', name: '4032-T6 Forged Piston Alloy', densityLbIn3: 0.097, yieldKsi: 46, maxTempF: 600, certStatus: 'CERTIFIED' },
  { code: 'MAT-10', name: '8620 Case-Hardened Gear Steel', densityLbIn3: 0.284, yieldKsi: 110, maxTempF: 750, certStatus: 'CERTIFIED' },
  { code: 'MAT-11', name: 'Nodular Ductile Iron (65-45-12)', densityLbIn3: 0.257, yieldKsi: 45, maxTempF: 800, certStatus: 'CERTIFIED' },
  { code: 'MAT-12', name: 'Glass-Filled Nylon PA66-GF30', densityLbIn3: 0.049, yieldKsi: 22, maxTempF: 320, certStatus: 'MISSING CERT' },
];

export interface AerospaceAlloyRef {
  alloy: string;
  family: string;
  densityGcm3: number;
  densityLbIn3: number;
  tensileKsi: number;
  yieldKsi: number;
  typicalUse: string;
}

export const AEROSPACE_ALLOYS: AerospaceAlloyRef[] = [
  { alloy: '6061-T6', family: 'Aluminum Alloy', densityGcm3: 2.70, densityLbIn3: 0.098, tensileKsi: 45, yieldKsi: 40, typicalUse: 'Structural brackets, coolant fittings, intake plenums' },
  { alloy: '7075-T6', family: 'Aluminum Alloy', densityGcm3: 2.81, densityLbIn3: 0.101, tensileKsi: 83, yieldKsi: 73, typicalUse: 'High-load billet bellhousings, aerospace rib spars, rockers' },
  { alloy: 'Ti-6Al-4V', family: 'Titanium Grade 5', densityGcm3: 4.43, densityLbIn3: 0.160, tensileKsi: 138, yieldKsi: 128, typicalUse: 'Connecting rods, retainer hardware, compressor blades' },
  { alloy: '4130 steel', family: 'Chromoly Alloy Steel', densityGcm3: 7.85, densityLbIn3: 0.284, tensileKsi: 97, yieldKsi: 63, typicalUse: 'Tubular engine cradles, roll cages, motor mounts' },
  { alloy: 'Inconel 718', family: 'Nickel Superalloy', densityGcm3: 8.19, densityLbIn3: 0.296, tensileKsi: 185, yieldKsi: 150, typicalUse: 'High-temp exhaust collectors, turbo hot-side fasteners' },
  { alloy: '2024-T3', family: 'Aluminum Alloy', densityGcm3: 2.78, densityLbIn3: 0.100, tensileKsi: 70, yieldKsi: 50, typicalUse: 'Fatigue-critical fuselage skins, shear webs, ducting' },
  { alloy: '17-4PH (H900)', family: 'Precipitation Stainless', densityGcm3: 7.75, densityLbIn3: 0.280, tensileKsi: 200, yieldKsi: 185, typicalUse: 'High-strength actuator shafts, pump spindles, studs' },
  { alloy: '304 Stainless', family: 'Austenitic Stainless', densityGcm3: 8.00, densityLbIn3: 0.289, tensileKsi: 84, yieldKsi: 35, typicalUse: 'Tubular 4-into-1 exhaust headers, heat shields' },
  { alloy: '4340 Steel', family: 'Ni-Cr-Mo Alloy Steel', densityGcm3: 7.85, densityLbIn3: 0.283, tensileKsi: 160, yieldKsi: 135, typicalUse: 'Forged crankshafts, H-beam connecting rods, axles' },
  { alloy: 'AZ31B-H24', family: 'Magnesium Alloy', densityGcm3: 1.77, densityLbIn3: 0.064, tensileKsi: 42, yieldKsi: 32, typicalUse: 'Ultra-lightweight valve covers, dry-sump housings' },
  { alloy: 'Waspaloy', family: 'Nickel Superalloy', densityGcm3: 8.19, densityLbIn3: 0.296, tensileKsi: 185, yieldKsi: 115, typicalUse: 'Exhaust valves, turbine stator rings (>1,400°F service)' },
  { alloy: 'Carbon / Epoxy IM7', family: 'CFRP Composite', densityGcm3: 1.58, densityLbIn3: 0.057, tensileKsi: 320, yieldKsi: 290, typicalUse: 'Aero splitters, radiator shrouds, intake airboxes' },
];

export interface DesignMethodRef {
  name: string;
  description: string;
  domain: string;
}

export const DESIGN_METHODS_REF: DesignMethodRef[] = [
  { name: 'DFM (Design for Manufacturing)', domain: 'Manufacturability', description: 'Simplifies part geometry, radii, and tool access to eliminate custom setups and scrap.' },
  { name: 'GD&T per ASME Y14.5', domain: 'Dimensioning', description: 'Defines functional datums, true position, flatness, and MMC/LMC tolerance zones unambiguously.' },
  { name: 'Tolerance Stack-Up Analysis', domain: 'Dimensional Control', description: 'Calculates worst-case and RSS cumulative clearance across mating engine and drivetrain assemblies.' },
  { name: 'FEA Basics (Finite Element Analysis)', domain: 'Structural', description: 'Discretizes CAD solids into meshes to locate Von Mises stress peaks and deflection under load.' },
  { name: 'Design-for-Manufacturing Checks', domain: 'Quality Gate', description: 'Validates closed sketch profiles, minimum wall thickness, bend radii, and hole-to-edge margins.' },
  { name: 'DFA (Design for Assembly)', domain: 'Assembly', description: 'Minimizes fastener counts, adds poka-yoke dowel alignment, and guarantees wrench clearance.' },
  { name: 'DFMEA (Failure Mode & Effects Analysis)', domain: 'Reliability', description: 'Ranks potential thermal, fatigue, and sealing failures by severity, occurrence, and detection.' },
  { name: 'Kinematics & Linkage Synthesis', domain: 'Motion', description: 'Evaluates slider-crank rod ratios, piston velocity profiles, and valvetrain geometric clearances.' },
];

export interface StandardRef {
  code: string;
  title: string;
  coverage: string;
}

export const ENGINEERING_STANDARDS_REF: StandardRef[] = [
  { code: 'ASME Y14.5', title: 'Dimensioning and Tolerancing', coverage: 'Covers geometric datums, feature control frames, profile/position tolerances, and drawing rules.' },
  { code: 'ASTM Material Specs', title: 'ASTM A240 / B209 / E8 / A48', coverage: 'Covers chemical composition, tensile/yield testing, and certification of iron, steel, and aluminum alloys.' },
  { code: 'SAE Standards', title: 'SAE J1349 / AS9100 / J429', coverage: 'Covers net engine dyno power correction, aerospace QMS quality, and structural fastener grades.' },
  { code: 'MIL Specs', title: 'MIL-STD-810 / MIL-HDBK-5 (MMPDS)', coverage: 'Covers environmental vibration/thermal shock testing and statistical metallic material design allowables.' },
  { code: 'ISO Standards', title: 'ISO 2768 / ISO 1101 / ISO 9001', coverage: 'Covers general linear/angular machining tolerances, GPS geometric tolerancing, and quality systems.' },
  { code: 'ANSI Standards', title: 'ANSI B4.1 / B1.1', coverage: 'Covers preferred cylindrical limits & fits (RC/LC/FN) and unified inch screw thread profiles.' },
  { code: 'AWS D17.1', title: 'Aerospace Fusion Welding', coverage: 'Covers TIG/MIG weld qualification, NDT inspection, and heat-affected zone rules for 4130 and 304SS.' },
];

export interface ToleranceGradeRef {
  grade: string;
  process: string;
  typicalRangeIn: string;
  notes: string;
}

export const TOLERANCE_GRADES_REF: ToleranceGradeRef[] = [
  { grade: 'IT5 – IT6', process: 'Precision Grinding / Honing', typicalRangeIn: '±0.0002" to ±0.0005"', notes: 'Cylinder bore finish hone, crank journals, bearing bores' },
  { grade: 'IT7', process: 'Reaming / Precision CNC Boring', typicalRangeIn: '±0.0005" to ±0.0010"', notes: 'Dowel pin holes, cam tunnel, lifter bores' },
  { grade: 'IT8 – IT9', process: '5-Axis CNC Milling / Turning', typicalRangeIn: '±0.0015" to ±0.0040"', notes: 'Deck flatness, intake port flanges, billet pulleys' },
  { grade: 'IT10', process: 'Precision Stamping / Waterjet', typicalRangeIn: '±0.0050" to ±0.0100"', notes: 'MLS head gasket blanks, header flanges' },
  { grade: 'IT11 – IT12', process: 'General Sheet Metal / Laser Cut', typicalRangeIn: '±0.0150" to ±0.0300"', notes: 'Brackets, shrouds, non-critical mounting tabs' },
  { grade: 'IT13 – IT14', process: 'Sand Casting (As-Cast)', typicalRangeIn: '±0.0300" to ±0.0600"', notes: 'Unmachined iron block exteriors and cast manifold runners' },
];

export interface CatalogEngineEntry {
  id: string;
  name: string;
  displacementCi: number;
  architecture: string;
  horsepower: number;
  torqueLbFt: number;
  blockMaterial: string;
  statusNote: string;
}

export const ENGINE_CATALOG: CatalogEngineEntry[] = [
  { id: 'SBC 350', name: 'SBC 350', displacementCi: 350.02, architecture: 'V8 90° OHV', horsepower: 275, torqueLbFt: 325.4, blockMaterial: 'Cast-iron block', statusNote: 'Active Rev B Prototype' },
  { id: 'SBC 383 Stroker', name: 'SBC 383 Stroker', displacementCi: 383.1, architecture: 'V8 90° OHV', horsepower: 330, torqueLbFt: 403.4, blockMaterial: 'Cast-iron block', statusNote: 'Catalog Reference' },
  { id: 'LS3 6.2L', name: 'LS3 6.2L', displacementCi: 376.0, architecture: 'V8 90° Gen IV', horsepower: 430, torqueLbFt: 424.0, blockMaterial: '319-T5 Aluminum', statusNote: 'Catalog Reference' },
  { id: 'BBC 454', name: 'BBC 454', displacementCi: 454.0, architecture: 'V8 90° Big-Block', horsepower: 425, torqueLbFt: 500.0, blockMaterial: 'Cast-iron block', statusNote: 'Catalog Reference' },
  { id: 'LT1 350', name: 'LT1 350', displacementCi: 350.0, architecture: 'V8 90° Reverse-Cool', horsepower: 300, torqueLbFt: 335.0, blockMaterial: 'Cast-iron block', statusNote: 'Catalog Reference' },
];

export const TRANSMISSION_CATALOG: Array<{
  id: string;
  name: string;
  speeds: string;
  firstGear: number;
  maxRatedLbFt: number;
}> = [
  { id: 'TH350', name: 'TH350', speeds: '3-Speed Auto', firstGear: 2.52, maxRatedLbFt: 1200 },
  { id: 'TH400', name: 'TH400', speeds: '3-Speed HD Auto', firstGear: 2.48, maxRatedLbFt: 1450 },
  { id: '700R4', name: '700R4', speeds: '4-Speed OD Auto', firstGear: 3.06, maxRatedLbFt: 1300 },
  { id: '4L60E', name: '4L60E', speeds: '4-Speed Elec OD', firstGear: 3.06, maxRatedLbFt: 1300 },
  { id: '4L80E', name: '4L80E', speeds: '4-Speed HD Elec OD', firstGear: 2.48, maxRatedLbFt: 1450 },
  { id: '6L80E', name: '6L80E', speeds: '6-Speed Elec OD', firstGear: 4.03, maxRatedLbFt: 1350 },
  { id: 'T56 6-SPD', name: 'T56 6-SPD', speeds: '6-Speed Manual', firstGear: 2.66, maxRatedLbFt: 1100 },
];

export interface DrawingRoomSheetDetail {
  sheetNo: string;
  summary: string;
  primaryDims: string;
  tolerances: string;
  measureReadout: string;
  notes: string[];
}

export const DRAWING_ROOM_DETAILS: Record<string, DrawingRoomSheetDetail> = {
  'SHT-01': {
    sheetNo: 'SHT-01',
    summary: 'Multi-layer steel cylinder head gasket plate with 3-hole mounting pattern and 4 cylinder bore references.',
    primaryDims: '24.00" × 10.00" × 0.25" · R0.50" corners · 3× Ø0.75"',
    tolerances: '.XX ±0.015" · .XXX ±0.003" · Flatness 0.002"',
    measureReadout: 'Block Length 24.00" · Head Width 10.00" · TDC HEIGHT UNMEASURED',
    notes: [
      'uncalibrated — do not quote tolerances',
      'TDC HEIGHT UNMEASURED',
      'Material: 301 Full-Hard Stainless Steel MLS / Viton coat.',
      'Drawing marked NOT TO SCALE; use explicit callouts only.',
    ],
  },
  'SHT-02': {
    sheetNo: 'SHT-02',
    summary: 'Dual-plane intake manifold port flange gasket profile for rectangular runner ports.',
    primaryDims: '1.28" × 2.09" Rectangular Port · 12-bolt pattern',
    tolerances: 'PROVISIONAL — Verify fitment before quoting',
    measureReadout: 'Manifold Height — MEASUREMENT NEEDED · Port flange provisional',
    notes: [
      'PROVISIONAL: Verify fitment before quoting',
      'Manifold Height — MEASUREMENT NEEDED',
      'Material: Aramid Fiber Composite (missing cert flagged in Aero Matrix).',
    ],
  },
  'SHT-03': {
    sheetNo: 'SHT-03',
    summary: 'Cylinder bore sleeve inspection drawing for 8-cylinder SBC 350 Rev B cast-iron block.',
    primaryDims: 'Bore Diameter — MEASUREMENT NEEDED · Stroke 3.48" ref',
    tolerances: 'TDC HEIGHT UNMEASURED · Head Diameter — UNMEASURED',
    measureReadout: 'Bore Diameter — MEASUREMENT NEEDED (bore gauge pending)',
    notes: [
      'Bore Diameter — MEASUREMENT NEEDED',
      'TDC HEIGHT UNMEASURED',
      'Measure top, mid, and skirt along thrust and axial axes before piston order.',
    ],
  },
  'SHT-04': {
    sheetNo: 'SHT-04',
    summary: '90° V8 cast-iron block deck face, dowel pin bores, and cylinder bank centerline datums.',
    primaryDims: 'Deck Length 24.00" · 90° Bank Angle · 4.400" Bore Spacing',
    tolerances: 'Deck flatness ±0.002" · Dowel position ±0.001" [A]',
    measureReadout: 'Block Length 24.00" calibrated · TDC Height — UNMEASURED',
    notes: [
      'Datum A established on left/right bank deck faces.',
      'TDC HEIGHT UNMEASURED until deck skim and piston pin check complete.',
    ],
  },
  'SHT-05': {
    sheetNo: 'SHT-05',
    summary: 'Laser-cut 3/8" 304 stainless exhaust header flange for 4-into-1 primary tubes.',
    primaryDims: 'Flange Width 2.50" · 0.375" Thick · 1.625" Primary O.D.',
    tolerances: 'Bolt pattern ±0.015" · Port profile ±0.010"',
    measureReadout: 'Flange Width 2.50" calibrated (25 px @ 0.10"/px)',
    notes: [
      'Material: 304 Stainless Steel (certified).',
      'TIG weld primaries per AWS D17.1 reference.',
    ],
  },
  'SHT-06': {
    sheetNo: 'SHT-06',
    summary: 'Crankshaft front snout keyway, harmonic damper hub, and billet pulley alignment.',
    primaryDims: 'Snout Ø1.250" · 3-bolt damper face · Concentricity 0.003" TIR',
    tolerances: 'Hub fit +0.0005" / -0.0000" · Keyway ±0.001"',
    measureReadout: 'Crank pulley datum concentricity 0.003" TIR verified',
    notes: [
      'Dynamic balance G6.3 @ 6,200 rpm redline.',
      'Align water pump and alternator V-belt planes within 0.015".',
    ],
  },
  'SHT-07': {
    sheetNo: 'SHT-07',
    summary: 'Front accessory drive (FEAD) mounting bracketry for alternator and mechanical cooling fan shroud.',
    primaryDims: '6-Blade 17.5" Fan Envelope · Billet 6061-T6 Standoffs',
    tolerances: 'PROVISIONAL — Pending final belt-wrap tension check',
    measureReadout: 'PROVISIONAL bracket spacing · Verify pulley belt alignment',
    notes: [
      'PROVISIONAL bracket geometry.',
      'Glass-filled nylon fan blades flagged for missing material cert.',
    ],
  },
  'SHT-08': {
    sheetNo: 'SHT-08',
    summary: 'Rear bellhousing dowel and bolt pattern interface for TH350 / TH400 / 6L80E / T56 transmissions.',
    primaryDims: 'Chevy V8 Bellhousing Pattern · 168-Tooth Flywheel Envelope',
    tolerances: 'Starter clearance 0.025"–0.045" · Dowel runout 0.005" max',
    measureReadout: 'Bellhousing flange concentricity verified · Starter pinion clearance nominal',
    notes: [
      'Compatible with TH350, TH400, 700R4, 4L60E, 4L80E, 6L80E, and T56.',
      'Check converter bolt clearance before final torque.',
    ],
  },
};

export type ProvenanceTag =
  | 'SOURCED'
  | 'DERIVED'
  | 'CONCEPT'
  | "NEEDING RAY'S MEASUREMENT";

export const RAYS_VERIFIED_BASELINE = {
  title: "Ray's Verified Baseline",
  provenance: 'SOURCED' as ProvenanceTag,
  boreIn: 4.000,
  strokeIn: 3.480,
  rodLengthIn: 5.700,
  deckHeightIn: 9.025,
  chamberCc: 64,
  gasketThicknessIn: 0.039,
  deckClearanceIn: 0.015,
  quenchIn: 0.054,
  displacementCid: 349.85,
  carbHp: 385,
  carbTq: 414,
  mpfiHp: 408,
  mpfiTq: 431,
  mpfiLabel: "PROVISIONAL — Gemini's calculation",
  stockStandard: {
    bore: '4.000"',
    stroke: '3.48"',
    boreSpacing: '4.400"',
    intakeValve: '1.94"',
    exhaustValve: '1.50"',
    chambers: '64cc',
    valveAngle: '23°',
    sparkPlugs: '14mm x .750',
    actuation: 'VERTICAL overhead solenoids',
    valveOrder: 'E-I-I-E-E-I-I-E',
    headLengthMm: 500,
    headLengthIn: 19.685,
  },
};

export interface ManifoldFitEntry {
  id: string;
  item: string;
  partNumber: string;
  spec: string;
  provenance: ProvenanceTag;
  note: string;
}

export const MANIFOLD_FIT_DATA = {
  title: 'Manifold Fit & Top-End Interface (SOURCED / DERIVED / GAPS)',
  derivedDeckApexIn: 12.763277,
  staleApexNote: 'Any "12.765" value is stale — use 12.763277 in above crank centerline.',
  sourcedEntries: [
    {
      id: 'mf-1',
      item: 'Our manifold (Blower Manifold)',
      partNumber: 'Weiand #7136',
      spec: 'Weiand 6-71/8-71 blower manifold (1955–1986 SBC, Holley/Weiand & Summit Racing)',
      provenance: 'SOURCED' as ProvenanceTag,
      note: '7161 is a 2x4 adapter plate, NOT the manifold.',
    },
    {
      id: 'mf-1b',
      item: 'Weiand #7136 Manifold Height',
      partNumber: 'Weiand #7136',
      spec: '3 11/16 in (3.6875 in) intake height',
      provenance: 'SOURCED' as ProvenanceTag,
      note: 'Online Holley/Weiand & Summit Racing spec; 9.025" + 3.6875" = 12.7125" total stack.',
    },
    {
      id: 'mf-2',
      item: 'Top Adapter Plate Note',
      partNumber: 'Weiand #7161',
      spec: '2x4 adapter plate',
      provenance: 'SOURCED' as ProvenanceTag,
      note: 'NOT the manifold — sits atop blower/adapter interface only.',
    },
    {
      id: 'mf-3',
      item: 'Intake Gasket (#7201)',
      partNumber: '#7201',
      spec: 'Ports 1.280" × 2.090", thickness .060"',
      provenance: 'SOURCED' as ProvenanceTag,
      note: 'Verify port match against 23° head face before clamping.',
    },
    {
      id: 'mf-4',
      item: 'Intake Gasket (Fel-Pro #1256)',
      partNumber: 'Fel-Pro #1256',
      spec: 'Ports 1.230" × 1.990"',
      provenance: 'SOURCED' as ProvenanceTag,
      note: 'Reference alternate intake port gasket envelope.',
    },
    {
      id: 'mf-5',
      item: 'Cylinder Head (23° Camless)',
      partNumber: 'Performer 60909',
      spec: '1.94" intake / 1.50" exhaust valves, 23° angle, 64cc chambers, 185cc runner',
      provenance: 'SOURCED' as ProvenanceTag,
      note: 'Confirmed SP350/SBC camless basis; vertical solenoids E-I-I-E-E-I-I-E, 500mm = 19.685" head length.',
    },
    {
      id: 'mf-6',
      item: 'Deck Planes Intersection Apex',
      partNumber: 'GEOM-APEX-12.763277',
      spec: '12.763277 in above crank centerline',
      provenance: 'DERIVED' as ProvenanceTag,
      note: 'Derived from 9.025" deck & 90° bank geometry; never overwritten.',
    },
    {
      id: 'mf-6b',
      item: 'Deck + Weiand #7136 Stack Discrepancy',
      partNumber: 'AUDIT-0.0508',
      spec: '12.7125 in (9.025" + 3.6875") vs 12.763277 in derived apex — Δ 0.0508 in',
      provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag,
      note: '0.0508 in difference between catalog manifold height stack (12.7125") and derived deck apex (12.763277").',
    },
  ] as ManifoldFitEntry[],
  measurementGaps: [
    {
      id: 'gap-manifold-h',
      feature: 'Weiand #7136 vs Apex Discrepancy',
      currentDisplay: 'Δ 0.0508 in (12.7125" vs 12.763277")',
      provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag,
      warning: '9.025" deck + 3.6875" (3 11/16") Weiand #7136 = 12.7125", differing 0.0508" from Ray\'s 12.763277" apex.',
    },
    {
      id: 'gap-weiand-footprint',
      feature: 'Weiand #7136 Bolt Pattern & Footprint',
      currentDisplay: "NEEDING RAY'S MEASUREMENT",
      provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag,
      warning: 'Linear intake flange bolt locations & blower base footprint dimensions unverified online.',
    },
    {
      id: 'gap-head-bolts',
      feature: 'Head Bolt Pattern Count & Spacing',
      currentDisplay: "NEEDING RAY'S MEASUREMENT",
      provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag,
      warning: 'Exact camless head bolt pattern count & coordinates unverified online — never use circular bolt-circle math.',
    },
    {
      id: 'gap-cam-lifter',
      feature: 'Camless Cam / Lifter Layout Dims',
      currentDisplay: "NEEDING RAY'S MEASUREMENT",
      provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag,
      warning: 'Camless conversion cam/lifter bore oil-plug layout dimensions unverified online.',
    },
    {
      id: 'gap-front-cover',
      feature: 'Front Cover / Timing / Belt Drive Dims',
      currentDisplay: "NEEDING RAY'S MEASUREMENT",
      provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag,
      warning: 'Exact front cover offset, copper crank hub stator, alternator bracket & cogged belt center distances unverified.',
    },
    {
      id: 'gap-port-spacing',
      feature: 'Intake & Exhaust Port Positions / Spacing',
      currentDisplay: 'NOT FOUND — do NOT derive from bore spacing',
      provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag,
      warning: 'Intake and exhaust port positions/spacing NOT FOUND — explicitly prohibited from deriving via 4.400" bore spacing.',
    },
    {
      id: 'gap-valley',
      feature: 'Valley Width & Port Face Angle',
      currentDisplay: '16.000 PLACEHOLDER / Angle Unmeasured',
      provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag,
      warning: 'Placeholder envelope — measure actual inner deck-to-deck valley width and Performer port face angle.',
    },
  ],
};

export interface SpecLedgerRow {
  id: string;
  category: string;
  parameter: string;
  value: string;
  partNumber: string;
  provenance: ProvenanceTag;
}

export const SPEC_LEDGER_ENTRIES: SpecLedgerRow[] = [
  { id: 'sl-01', category: 'Baseline', parameter: 'Bore × Stroke', value: '4.000" × 3.480"', partNumber: 'GM-3970010-B', provenance: 'SOURCED' },
  { id: 'sl-02', category: 'Baseline', parameter: 'Connecting Rod Length', value: '5.700"', partNumber: 'GM-3970010-B', provenance: 'SOURCED' },
  { id: 'sl-03', category: 'Baseline', parameter: 'Deck Height / Clearance', value: '9.025" / .015"', partNumber: 'GM-3970010-B', provenance: 'SOURCED' },
  { id: 'sl-04', category: 'Baseline', parameter: 'Quench Distance', value: '0.054" (.039" gasket + .015")', partNumber: 'DERIVED-QUENCH', provenance: 'DERIVED' },
  { id: 'sl-05', category: 'Baseline', parameter: 'Swept Displacement (4.000/3.480)', value: '349.85 CID', partNumber: 'DERIVED-CID', provenance: 'DERIVED' },
  { id: 'sl-06', category: 'Baseline', parameter: 'Carb Output (Verified)', value: '385 HP / 414 TQ', partNumber: 'SOURCED-DYNO', provenance: 'SOURCED' },
  { id: 'sl-07', category: 'Baseline', parameter: 'MPFI Projection', value: "408 HP / 431 TQ (PROVISIONAL — Gemini's calculation)", partNumber: 'CONCEPT-MPFI', provenance: 'CONCEPT' },
  { id: 'sl-08', category: 'Stock Std', parameter: 'Bore Spacing / Head Length', value: '4.400" / 500mm (19.685 in)', partNumber: 'OEM-SBC-STD', provenance: 'SOURCED' },
  { id: 'sl-09', category: 'Stock Std', parameter: 'Valves / Order / Actuation', value: '1.94"/1.50" · 23° · 64cc · E-I-I-E-E-I-I-E · VERTICAL overhead solenoids', partNumber: 'CAMLESS-VALVE', provenance: 'SOURCED' },
  { id: 'sl-10', category: 'Manifold Fit', parameter: 'Blower Manifold Base & Height', value: 'Weiand #7136 · 3 11/16" (3.6875"); #7161 is 2x4 adapter', partNumber: 'Weiand #7136', provenance: 'SOURCED' },
  { id: 'sl-11', category: 'Manifold Fit', parameter: 'Gaskets (#7201 / Fel-Pro #1256)', value: '1.280×2.090×.060 / 1.230×1.990', partNumber: '#7201 / #1256', provenance: 'SOURCED' },
  { id: 'sl-12', category: 'Manifold Fit', parameter: '23° Head / Chamber Envelope', value: '1.94"/1.50" valves, 64cc, 14mm×.750 plugs', partNumber: 'Performer 60909', provenance: 'SOURCED' },
  { id: 'sl-13', category: 'Manifold Fit', parameter: 'Deck Plane Apex Above Crank', value: '12.763277 in', partNumber: 'DERIVED-APEX', provenance: 'DERIVED' },
  { id: 'sl-14', category: 'Manifold Gap', parameter: 'Weiand #7136 Height Discrepancy', value: '12.7125" stack vs 12.763277" apex (Δ 0.0508")', partNumber: 'GAP-MAN-H', provenance: "NEEDING RAY'S MEASUREMENT" },
  { id: 'sl-15', category: 'Manifold Gap', parameter: 'Head Bolt & Weiand #7136 Footprint', value: 'Pattern count, bolt locations & footprint unverified', partNumber: 'GAP-BOLTS', provenance: "NEEDING RAY'S MEASUREMENT" },
  { id: 'sl-16', category: 'Manifold Gap', parameter: 'Camless Lifter & Front Drive Dims', value: 'Cam/lifter layout & front cover/belt offsets unverified', partNumber: 'GAP-CAM-FEAD', provenance: "NEEDING RAY'S MEASUREMENT" },
  { id: 'sl-17', category: 'Manifold Gap', parameter: 'Port Positions & Spacing', value: 'NOT FOUND (do not derive from bore spacing)', partNumber: 'GAP-PORT-SP', provenance: "NEEDING RAY'S MEASUREMENT" },
  { id: 'sl-18', category: 'Prototype', parameter: 'CAD Placeholder Parts', value: 'QF-HG-350-A / QF-IG-350-C / QF-BR-350-B (placeholder)', partNumber: 'QF-* (placeholder)', provenance: 'CONCEPT' },
];

export const CAD_MODULES_REGISTRY = [
  {
    id: 'parametricExtrudeEngine',
    name: 'parametricExtrudeEngine',
    status: 'ACTIVE',
    where: 'Sketch & Build',
    description: 'Drives live 3D PBR solid extrusion, volume/mass calculation, and circular-flange-only bolt circle geometry.',
  },
  {
    id: 'drawingRoom',
    name: 'drawingRoom',
    status: 'ACTIVE',
    where: 'Drawings / Drawing Sheet / Drawing Room',
    description: 'Bidirectional technical drawing room synchronized with 3D Bench part highlighting and sheet export.',
  },
  {
    id: 'imageSketchCalibrator',
    name: 'imageSketchCalibrator',
    status: 'ACTIVE',
    where: 'Calibrate',
    description: '0.10"/px orthographic reference scale calibrator preserving UNMEASURED and MEASUREMENT NEEDED flags.',
  },
  {
    id: 'specLedger',
    name: 'specLedger',
    status: 'ACTIVE',
    where: 'Aero Matrix -> CAD Modules & Parts Matrix',
    description: 'Audit ledger enforcing SOURCED, DERIVED, CONCEPT, and NEEDING RAY\'S MEASUREMENT provenance tags.',
  },
  {
    id: 'showroomPbrRenderer',
    name: 'showroomPbrRenderer',
    status: 'ACTIVE',
    where: '3D Bench / Sketch & Build / Parts / MFG / Catalog',
    description: 'Three.js PBR material & 3-point studio lighting engine with Chevy orange, brushed/polished Al, stainless, rubber, brass & copper.',
  },
  {
    id: 'selfCheck',
    name: 'selfCheck',
    status: 'ACTIVE',
    where: 'Aero Matrix -> CAD Modules & Self-Check',
    description: 'Live automated verification of cam 0.5× rule, 12.763277" deck apex, provenance tags, and non-derivation guards.',
  },
];

// AeroForge Packet 3 Carry-Over: 12 Engines, 20 Transmissions, 38 Models
export const AEROFORGE_ENGINES_12 = [
  { id: 'SBC 350', name: 'SBC 350 (Rev B / Camless)', ci: 350, hp: 385, tq: 414, material: 'Chevy Orange Iron / Al Heads', provenance: 'SOURCED' as ProvenanceTag },
  { id: 'SBC 383 Stroker', name: 'SBC 383 Stroker', ci: 383, hp: 440, tq: 465, material: 'Cast Iron / Forged 4340', provenance: 'CONCEPT' as ProvenanceTag },
  { id: 'LS3 6.2L', name: 'LS3 6.2L V8', ci: 376, hp: 430, tq: 424, material: '319-T5 Cast Aluminum', provenance: 'SOURCED' as ProvenanceTag },
  { id: 'LT1 350', name: 'LT1 350 Reverse-Cool', ci: 350, hp: 300, tq: 335, material: 'Cast Iron / Al Heads', provenance: 'SOURCED' as ProvenanceTag },
  { id: 'BBC 454', name: 'BBC 454 Big-Block', ci: 454, hp: 425, tq: 500, material: 'Cast Iron', provenance: 'SOURCED' as ProvenanceTag },
  { id: 'SBC 327', name: 'SBC 327 High-Rev', ci: 327, hp: 350, tq: 360, material: 'Cast Iron', provenance: 'SOURCED' as ProvenanceTag },
  { id: 'SBC 400', name: 'SBC 400 Siamese-Bore', ci: 400, hp: 365, tq: 430, material: 'Cast Iron', provenance: 'SOURCED' as ProvenanceTag },
  { id: 'LS7 7.0L', name: 'LS7 7.0L Dry-Sump', ci: 427, hp: 505, tq: 470, material: 'Al / Ti Rods', provenance: 'SOURCED' as ProvenanceTag },
  { id: 'LSA 6.2L SC', name: 'LSA 6.2L Supercharged', ci: 376, hp: 556, tq: 551, material: 'Al / Roots Blower', provenance: 'SOURCED' as ProvenanceTag },
  { id: 'ZL1 427', name: 'ZL1 427 All-Aluminum', ci: 427, hp: 430, tq: 450, material: '356-T6 Aluminum', provenance: 'SOURCED' as ProvenanceTag },
  { id: 'QM-V8-CAMLESS', name: 'Quantum Camless 350 MPFI (Concept)', ci: 349.85, hp: 408, tq: 431, material: 'Orange Block / 16× Solenoids', provenance: 'CONCEPT' as ProvenanceTag },
  { id: 'AERO-TURB-4', name: 'AeroForge 2.4L Flat-4 Boxer (Concept)', ci: 146, hp: 220, tq: 205, material: '6061-T6 Billet', provenance: 'CONCEPT' as ProvenanceTag },
];

export const AEROFORGE_TRANSMISSIONS_20 = [
  { id: 'TH350', name: 'TH350 (3-Speed Auto)', firstGear: 2.52, maxTorqueLbFt: 1200 },
  { id: 'TH400', name: 'TH400 (3-Speed HD Auto)', firstGear: 2.48, maxTorqueLbFt: 1450 },
  { id: '700R4', name: '700R4 (4-Speed OD Auto)', firstGear: 3.06, maxTorqueLbFt: 1300 },
  { id: '200-4R', name: '200-4R (4-Speed OD Auto)', firstGear: 2.74, maxTorqueLbFt: 1150 },
  { id: '4L60E', name: '4L60E (4-Speed Elec OD)', firstGear: 3.06, maxTorqueLbFt: 1300 },
  { id: '4L65E', name: '4L65E (4-Speed HD Elec)', firstGear: 3.06, maxTorqueLbFt: 1350 },
  { id: '4L80E', name: '4L80E (4-Speed HD Elec)', firstGear: 2.48, maxTorqueLbFt: 1450 },
  { id: '4L85E', name: '4L85E (4-Speed Super-HD)', firstGear: 2.48, maxTorqueLbFt: 1550 },
  { id: '6L80E', name: '6L80E (6-Speed Elec OD)', firstGear: 4.03, maxTorqueLbFt: 1350 },
  { id: '6L90E', name: '6L90E (6-Speed HD Elec)', firstGear: 4.03, maxTorqueLbFt: 1550 },
  { id: '8L90E', name: '8L90E (8-Speed Paddle)', firstGear: 4.56, maxTorqueLbFt: 1650 },
  { id: '10L80', name: '10L80 (10-Speed Elec)', firstGear: 4.70, maxTorqueLbFt: 1600 },
  { id: 'Powerglide', name: 'Powerglide (2-Speed Drag)', firstGear: 1.76, maxTorqueLbFt: 1500 },
  { id: 'M21 Muncie', name: 'M21 Muncie (4-Speed Close)', firstGear: 2.20, maxTorqueLbFt: 1100 },
  { id: 'M22 RockCrusher', name: 'M22 Muncie (4-Speed HD)', firstGear: 2.20, maxTorqueLbFt: 1300 },
  { id: 'SM465', name: 'SM465 (4-Speed Granny)', firstGear: 6.55, maxTorqueLbFt: 1850 },
  { id: 'NV4500', name: 'NV4500 (5-Speed Tow)', firstGear: 5.61, maxTorqueLbFt: 1900 },
  { id: 'TKO 600', name: 'Tremec TKO-600 (5-Speed)', firstGear: 2.87, maxTorqueLbFt: 1250 },
  { id: 'T56 6-SPD', name: 'Tremec T56 (6-Speed)', firstGear: 2.66, maxTorqueLbFt: 1100 },
  { id: 'T56 Magnum', name: 'Tremec T56 Magnum (6-Speed)', firstGear: 2.97, maxTorqueLbFt: 1400 },
];

export const AEROFORGE_MODELS_38 = [
  '01. SBC 350 Camless V8 Assembly', '02. Weiand #7136 6-71 Blower Manifold', '03. Weiand #7161 2x4 Adapter Plate',
  '04. Performer 60909 Aluminum Head', '05. Vertical Solenoid Actuator Unit', '06. Helical Valve Return Spring',
  '07. Anodized Solenoid Top Rail', '08. #7201 Port Gasket (1.280x2.090)', '09. Fel-Pro #1256 Gasket (1.230x1.990)',
  '10. Polished Intake Horn Scoop', '11. Twin-Bore Throttle Hat', '12. Cast-Iron Chevy Orange Block',
  '13. Polished Front Timing Cover', '14. 0.5x Cam Timing Sprocket', '15. Harmonic Crank Damper Pulley',
  '16. Billet Water Pump Pulley', '17. Alternator w/ Copper Windings', '18. Polished FEAD Bracket Set',
  '19. 4-into-1 Stainless Headers (L)', '20. 4-into-1 Stainless Headers (R)', '21. Polished Aluminum Radiator',
  '22. High-Torque Mini Starter Motor', '23. 6-Blade Cooling Fan Shroud', '24. Forged 5.700" I-Beam Rod',
  '25. 4.000" Flat-Top Forged Piston', '26. 3.480" Stroke Forged Crank', '27. TH350 Bellhousing Case',
  '28. 6L80E 4x4 Transfer Adapter', '29. T56 Hydraulic Throwout', '30. 168-Tooth Ring Gear Flywheel',
  '31. Deep Sump Baffled Oil Pan', '32. Aero Splitter Carbon Deck', '33. Billet Valve Cover Delete Plate',
  '34. Brass Coolant Barb Tee', '35. Upper Molded Radiator Hose', '36. Lower Spring-Reinforced Hose',
  '37. AeroForge Phoenix Wing Nacelle', '38. Hot Rod Engine Cradle Frame',
];

export const AEROFORGE_LESSONS_12 = [
  { num: 1, title: 'Datum Plane A & Crank Centerline', summary: 'Establish primary deck and bore centerlines before stacking top-end tolerances.' },
  { num: 2, title: 'SOURCED vs DERIVED vs CONCEPT Provenance', summary: 'Never promote an estimate or AI calculation to verified shop data without gauge confirmation.' },
  { num: 3, title: 'Cam Rule: 4-Stroke 0.5× Timing', summary: 'Camshaft and cam sprocket rotate at exactly 0.5× crankshaft rotational speed.' },
  { num: 4, title: 'Quench & Gasket Stack-Up', summary: 'Quench equals piston-to-deck clearance (.015") plus compressed head gasket (.039") = 0.054".' },
  { num: 5, title: 'Deck Intersection Geometry', summary: '90° V8 9.025" deck planes meet at 12.763277 in above crank axis; supersede stale 12.765".' },
  { num: 6, title: 'Circular Flange Bolt-Circle Guard', summary: 'Use bolt-circle math exclusively for circular flanges; never apply it to rectangular head bolt grids.' },
  { num: 7, title: 'Port Spacing Non-Derivation', summary: 'SBC intake ports are paired around pushrods/solenoids and cannot be derived from 4.400" bore spacing.' },
  { num: 8, title: '23° Head Flow Envelope', summary: 'Confirmed 1.94"/1.50" valves, 64cc chambers, and 185cc runners pair with #7201 (1.280×2.090) or #1256 (1.230×1.990) gaskets.' },
  { num: 9, title: 'Camless Vertical Solenoid Actuation', summary: '16 vertical solenoids eliminate pushrods and rocker arms while requiring rigid top bus rails.' },
  { num: 10, title: 'Drivetrain Torque Multiplication', summary: 'Peak wheel-side shock = Engine Torque × First Gear × Converter Stall Multiplier.' },
  { num: 11, title: 'ASME Y14.5 Profile & Flatness', summary: 'Head gasket sealing requires deck flatness within 0.002" TIR across the 500mm (19.685") head length.' },
  { num: 12, title: 'PBR Material & Surface Separation', summary: 'Separate orange cast paint, brushed head aluminum, stainless headers, rubber, and copper for clear CAD legibility.' },
];

export const ENGINE_BLOCK_7_TABS = [
  { id: 'arch', label: '1. Architecture', title: '90° V8 Cast-Iron Block', body: 'Bore 4.000", Stroke 3.480", Bore Spacing 4.400", Deck 9.025", Head Length 500mm (19.685 in). Painted Chevy Orange with bolted round billet front timing cover.', provenance: 'SOURCED' as ProvenanceTag },
  { id: 'deck', label: '2. Deck & Quench', title: 'Deck Plane & 0.054" Quench', body: 'Deck clearance .015" + .039" head gasket = 0.054" quench. Derived 90° deck plane intersection apex = 12.763277 in above crank centerline.', provenance: 'DERIVED' as ProvenanceTag },
  { id: 'bores', label: '3. Bores & Pistons', title: 'Cylinder Bores & 5.700" Rods', body: '349.85 CID verified swept volume with 5.700" connecting rods. Camless cam/lifter layout & bore gauge checks flagged NEEDING RAY\'S MEASUREMENT.', provenance: 'SOURCED' as ProvenanceTag },
  { id: 'heads', label: '4. Heads & Valves', title: 'Confirmed 23° Heads / 1.94" & 1.50"', body: 'Verified SBC 350 camless head specs: 1.94" intake / 1.50" exhaust valves, 23° valve angle, 64cc chambers, 14mm x .750 plugs, E-I-I-E-E-I-I-E valve order. Head bolt pattern count/spacing NEEDING RAY\'S MEASUREMENT.', provenance: 'SOURCED' as ProvenanceTag },
  { id: 'solenoids', label: '5. Camless Solenoids', title: '16× Vertical Overhead Solenoids', body: '8 vertical solenoids per bank seated on machined pedestals with helical coil springs at base, blue top caps, axial black EFI bus rails, AN braided lines, & 4 top direct injectors.', provenance: 'SOURCED' as ProvenanceTag },
  { id: 'valley', label: '6. Valley & Manifold', title: 'Weiand 6-71 (#7136) Valley Fit', body: 'Weiand #7136 intake height 3 11/16" (3.6875" SOURCED) gives 12.7125" stack vs 12.763277" apex (Δ 0.0508" NEEDING RAY\'S MEASUREMENT). Footprint & port spacing NEEDING RAY\'S MEASUREMENT.', provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag },
  { id: 'cooling', label: '7. Oiling & Cooling', title: 'Front Drive, Alternator & Radiator', body: 'Cogged & ribbed belts driving copper crank hub stator, vented copper alternator, bolted water pump & upper thermostat neck, and finned aluminum radiator.', provenance: 'SOURCED' as ProvenanceTag },
];

export const MANIFOLD_SEQUENCE_16 = [
  { step: 1, name: 'Confirm Engine Block Deck Datum (9.025")', status: 'VERIFIED', provenance: 'SOURCED' as ProvenanceTag },
  { step: 2, name: 'Lock Derived Deck Plane Apex (12.763277 in)', status: 'VERIFIED', provenance: 'DERIVED' as ProvenanceTag },
  { step: 3, name: 'Identify Blower Base Part (Weiand #7136)', status: 'VERIFIED', provenance: 'SOURCED' as ProvenanceTag },
  { step: 4, name: 'Exclude Adapter Plate Confusion (#7161 = 2x4 Adapter)', status: 'VERIFIED', provenance: 'SOURCED' as ProvenanceTag },
  { step: 5, name: 'Confirm 23° Head (1.94"/1.50" valves, 64cc chambers)', status: 'VERIFIED', provenance: 'SOURCED' as ProvenanceTag },
  { step: 6, name: 'Verify Gasket #7201 Port Window (1.280" × 2.090" × .060")', status: 'VERIFIED', provenance: 'SOURCED' as ProvenanceTag },
  { step: 7, name: 'Cross-Check Alternate Fel-Pro #1256 (1.230" × 1.990")', status: 'VERIFIED', provenance: 'SOURCED' as ProvenanceTag },
  { step: 8, name: 'Audit Weiand #7136 3.6875" Height vs 12.763277" Apex (Δ 0.0508")', status: "NEEDING RAY'S MEASUREMENT", provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag },
  { step: 9, name: 'Measure Head Bolt Pattern Count & Linear Intake Coordinates', status: "NEEDING RAY'S MEASUREMENT", provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag },
  { step: 10, name: 'Verify Intake & Exhaust Port Positions/Spacing (Do Not Derive)', status: "NEEDING RAY'S MEASUREMENT", provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag },
  { step: 11, name: 'Measure Weiand #7136 Flange Footprint & Bolt Pattern', status: "NEEDING RAY'S MEASUREMENT", provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag },
  { step: 12, name: 'Measure Camless Cam/Lifter Layout & Oil Gallery Plugs', status: "NEEDING RAY'S MEASUREMENT", provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag },
  { step: 13, name: 'Measure Front Cover, Copper Hub Stator & Belt Offsets', status: "NEEDING RAY'S MEASUREMENT", provenance: "NEEDING RAY'S MEASUREMENT" as ProvenanceTag },
  { step: 14, name: 'Verify 6-71 Blower Snout Alignment w/ FEAD Belt Plane', status: 'CONCEPT', provenance: 'CONCEPT' as ProvenanceTag },
  { step: 15, name: 'Live CMM Probe Import Bridge', status: 'NOT YET WORKING', provenance: 'CONCEPT' as ProvenanceTag },
  { step: 16, name: 'Direct 5-Axis CNC G-Code Post Stream', status: 'NOT YET WORKING', provenance: 'CONCEPT' as ProvenanceTag },
];

export const FUTURE_DRAW_MODULES = [
  { id: 'fd-1', title: 'Auto Matrix Parametric Constraint Linker', packet: 'Future Draw + Auto Matrix', status: 'ACTIVE', note: 'Links 9.025" deck & 12.763277" apex constraints to Drawing Room sheets.' },
  { id: 'fd-2', title: 'Image-to-CAD Edge Calibrator', packet: 'Future Draw + Auto Matrix', status: 'ACTIVE', note: 'Powered by imageSketchCalibrator at 0.10"/px scale.' },
  { id: 'fd-3', title: 'MPFI Port & Injector Boss Synthesizer', packet: 'Future Draw + Auto Matrix', status: 'PROVISIONAL', note: "Uses Gemini's 408 HP / 431 TQ provisional calculation pending flow bench." },
  { id: 'fd-4', title: 'Automated STEP / IGES Solid Exporter', packet: 'Future Draw + Auto Matrix', status: 'NOT YET WORKING', note: 'ASCII STL and DXF exports work now; NURBS STEP export is NOT YET WORKING.' },
];

export interface CamlessCalloutItem {
  id: string;
  itemNo: number;
  label: string;
  partId: string;
  specNote: string;
  material: string;
  worldPos: [number, number, number];
  sheetX: number;
  sheetY: number;
  labelX: number;
  labelY: number;
}

export const CAMLESS_HEAD_CALLOUTS: CamlessCalloutItem[] = [
  {
    id: 'co-01',
    itemNo: 1,
    label: 'EFI injector rail',
    partId: 'camless-heads',
    specNote: 'Billet anodized fuel distribution rail coaxial w/ camless actuator rail',
    material: 'Black Anodized 6061-T6 Aluminum + Brass AN-8 Fittings',
    worldPos: [-1.02, 2.265, 0.42],
    sheetX: 256,
    sheetY: 162,
    labelX: 16,
    labelY: 54,
  },
  {
    id: 'co-02',
    itemNo: 2,
    label: 'Top-mounted direct injectors',
    partId: 'camless-heads',
    specNote: '8 direct-mounted high-impedance injectors per bank into runner roof',
    material: 'Stainless Body / Brass Fuel Nozzle / Composite Cap',
    worldPos: [-0.64, 1.82, 0.26],
    sheetX: 274,
    sheetY: 190,
    labelX: 16,
    labelY: 96,
  },
  {
    id: 'co-03',
    itemNo: 3,
    label: 'One-piece bolt-on blower and manifold',
    partId: 'intake',
    specNote: 'Weiand 6-71 (#7136) ribbed blower & valley base (#7161 is 2x4 adapter)',
    material: 'Polished Ribbed Cast Aluminum',
    worldPos: [0, 1.94, 0.12],
    sheetX: 425,
    sheetY: 128,
    labelX: 590,
    labelY: 54,
  },
  {
    id: 'co-04',
    itemNo: 4,
    label: 'Vertical solenoid valve actuators',
    partId: 'camless-heads',
    specNote: '16 vertical overhead solenoids (8/bank · E-I-I-E-E-I-I-E)',
    material: 'Polished Aluminum Housing / Blue-Black Anodized Caps',
    worldPos: [1.02, 1.98, 0.34],
    sheetX: 545,
    sheetY: 146,
    labelX: 590,
    labelY: 96,
  },
  {
    id: 'co-05',
    itemNo: 5,
    label: 'Upgraded valve return springs',
    partId: 'camless-heads',
    specNote: 'Helical valve return springs visible at each solenoid base',
    material: 'Chrome-Silicon Spring Wire (Helical Coil)',
    worldPos: [-1.02, 1.76, -0.34],
    sheetX: 222,
    sheetY: 220,
    labelX: 16,
    labelY: 138,
  },
  {
    id: 'co-06',
    itemNo: 6,
    label: 'Waterproof connectors',
    partId: 'camless-heads',
    specNote: 'Sealed 2-pin IP67 Deutsch plugs & loomed harness to each solenoid',
    material: 'Glass-Filled Nylon Connector + Silicone Seal',
    worldPos: [1.09, 2.12, 0.64],
    sheetX: 572,
    sheetY: 170,
    labelX: 590,
    labelY: 138,
  },
  {
    id: 'co-07',
    itemNo: 7,
    label: 'Straight-cut intake runner',
    partId: 'intake',
    specNote: '185cc Performer 60909 runner path (cross-section NEEDING RAY\'S MEASUREMENT)',
    material: 'Cast 356-T6 Aluminum',
    worldPos: [-0.42, 1.56, 0.36],
    sheetX: 332,
    sheetY: 215,
    labelX: 16,
    labelY: 180,
  },
  {
    id: 'co-08',
    itemNo: 8,
    label: 'Intake port openings',
    partId: 'camless-heads',
    specNote: '#7201 1.280" × 2.090" / Fel-Pro #1256 1.230" × 1.990"',
    material: 'CNC Ported 356-T6 Aluminum Window',
    worldPos: [0.68, 1.66, 0.26],
    sheetX: 472,
    sheetY: 210,
    labelX: 590,
    labelY: 180,
  },
  {
    id: 'co-09',
    itemNo: 9,
    label: 'Exhaust port openings',
    partId: 'headers',
    specNote: 'Performer 60909 outer exhaust ports feeding 4-1 stainless primaries',
    material: 'CNC Cast Aluminum Port + 304 Stainless Header Flange',
    worldPos: [0.94, 1.38, -0.26],
    sheetX: 502,
    sheetY: 274,
    labelX: 590,
    labelY: 222,
  },
  {
    id: 'co-10',
    itemNo: 10,
    label: 'Integrated spark plug well',
    partId: 'camless-heads',
    specNote: '14mm × .750 reach plugs recessed in outer machined head wells',
    material: 'Alumina Ceramic / Nickel-Plated Steel Shell',
    worldPos: [1.05, 1.48, 0.36],
    sheetX: 552,
    sheetY: 256,
    labelX: 590,
    labelY: 264,
  },
  {
    id: 'co-11',
    itemNo: 11,
    label: 'Block interface flange',
    partId: 'block',
    specNote: '9.025" deck plane (90° apex 12.763277") + .039" MLS gasket seat',
    material: 'Ground Cast Iron Deck Surface + Dowel Pins',
    worldPos: [0.82, 1.38, 0.78],
    sheetX: 465,
    sheetY: 298,
    labelX: 590,
    labelY: 306,
  },
  {
    id: 'co-12',
    itemNo: 12,
    label: 'Manifold base flange and bolts',
    partId: 'intake',
    specNote: 'Linear flange bolt pattern (NEEDING RAY\'S MEASUREMENT)',
    material: 'Machined Billet Flange + Grade-8 / Stainless Hex Bolts',
    worldPos: [-0.38, 1.66, 0.52],
    sheetX: 345,
    sheetY: 195,
    labelX: 16,
    labelY: 222,
  },
  {
    id: 'co-13',
    itemNo: 13,
    label: '4.400 in. bore spacing',
    partId: 'block',
    specNote: 'Stock SBC bore pitch 4.400" (do NOT derive intake port spacing from this)',
    material: 'Class 30 Cast Iron Cylinder Bank Centerlines',
    worldPos: [0.64, 1.18, 0.02],
    sheetX: 430,
    sheetY: 330,
    labelX: 590,
    labelY: 348,
  },
];

export type EngineLayoutKind = 'v8-90' | 'v8-bbc' | 'v8-ls' | 'flat-4-boxer';
export type EngineInductionKind = 'weiand-671' | 'mpfi-camless' | 'carb-dual-plane' | 'ls-composite' | 'lsa-tvs-blower' | 'boxer-turbo';
export type EngineHeadKind = 'camless-solenoid' | 'finned-al-cover' | 'ls-coil-near-plug' | 'chrome-bbc-cover' | 'boxer-dohc';

export interface Engine3dProfile {
  engineId: string;
  layout: EngineLayoutKind;
  induction: EngineInductionKind;
  headStyle: EngineHeadKind;
  blockFinish: 'chevyOrangeBlock' | 'brushedAluminum' | 'polishedAluminum' | 'castIron';
  scaleFactor: number;
  hasAlternator: boolean;
  hasRadiator: boolean;
  description: string;
}

export const ENGINE_3D_PROFILES: Record<string, Engine3dProfile> = {
  'SBC 350': {
    engineId: 'SBC 350',
    layout: 'v8-90',
    induction: 'weiand-671',
    headStyle: 'camless-solenoid',
    blockFinish: 'chevyOrangeBlock',
    scaleFactor: 1.0,
    hasAlternator: true,
    hasRadiator: true,
    description: 'Chevy Orange 90° V8 · Performer 60909 Camless 16× Vertical Solenoids · Weiand #7136 6-71 Blower & Horn',
  },
  'QM-V8-CAMLESS': {
    engineId: 'QM-V8-CAMLESS',
    layout: 'v8-90',
    induction: 'mpfi-camless',
    headStyle: 'camless-solenoid',
    blockFinish: 'chevyOrangeBlock',
    scaleFactor: 1.0,
    hasAlternator: true,
    hasRadiator: true,
    description: 'Quantum Camless 350 MPFI (Provisional 408 HP) · Billet Plenum + 8 Velocity Stacks + Twin Fuel Rails',
  },
  'SBC 383 Stroker': {
    engineId: 'SBC 383 Stroker',
    layout: 'v8-90',
    induction: 'carb-dual-plane',
    headStyle: 'finned-al-cover',
    blockFinish: 'chevyOrangeBlock',
    scaleFactor: 1.02,
    hasAlternator: true,
    hasRadiator: true,
    description: 'Chevy Orange 383 Stroker · Finned Aluminum Valve Covers · High-Rise Dual-Plane + Round Chrome Air Cleaner',
  },
  'LT1 350': {
    engineId: 'LT1 350',
    layout: 'v8-90',
    induction: 'ls-composite',
    headStyle: 'finned-al-cover',
    blockFinish: 'castIron',
    scaleFactor: 0.99,
    hasAlternator: true,
    hasRadiator: true,
    description: 'Reverse-Cool Cast Iron LT1 · Ribbed Multi-Port Plenum + Dual-Bore Front Throttle + Optispark Cover',
  },
  'BBC 454': {
    engineId: 'BBC 454',
    layout: 'v8-bbc',
    induction: 'weiand-671',
    headStyle: 'chrome-bbc-cover',
    blockFinish: 'chevyOrangeBlock',
    scaleFactor: 1.12,
    hasAlternator: true,
    hasRadiator: true,
    description: 'Wide-Deck 454 Big-Block Chevy Orange · Tall Polished Big-Block Valve Covers · 6-71 Blower & Big-Tube Headers',
  },
  'SBC 327': {
    engineId: 'SBC 327',
    layout: 'v8-90',
    induction: 'carb-dual-plane',
    headStyle: 'finned-al-cover',
    blockFinish: 'chevyOrangeBlock',
    scaleFactor: 0.98,
    hasAlternator: true,
    hasRadiator: true,
    description: 'Classic High-Rev 327 V8 · Finned Cast Valve Covers · 4-Barrel Carburetor & Open-Element Air Cleaner',
  },
  'SBC 400': {
    engineId: 'SBC 400',
    layout: 'v8-90',
    induction: 'carb-dual-plane',
    headStyle: 'chrome-bbc-cover',
    blockFinish: 'chevyOrangeBlock',
    scaleFactor: 1.03,
    hasAlternator: true,
    hasRadiator: true,
    description: 'Siamese-Bore 400 V8 · Tall Fabricated Covers · Single-Plane Intake w/ Billet Carburetor & Hat',
  },
  'LS3 6.2L': {
    engineId: 'LS3 6.2L',
    layout: 'v8-ls',
    induction: 'ls-composite',
    headStyle: 'ls-coil-near-plug',
    blockFinish: 'brushedAluminum',
    scaleFactor: 1.01,
    hasAlternator: true,
    hasRadiator: true,
    description: '319-T5 Natural Aluminum LS3 V8 · Coil-Near-Plug Rails · Ribbed Black Composite Intake & 90mm DBW Throttle',
  },
  'LS7 7.0L': {
    engineId: 'LS7 7.0L',
    layout: 'v8-ls',
    induction: 'mpfi-camless',
    headStyle: 'ls-coil-near-plug',
    blockFinish: 'brushedAluminum',
    scaleFactor: 1.03,
    hasAlternator: true,
    hasRadiator: true,
    description: 'Dry-Sump 7.0L Aluminum LS7 · Billet Oil Reservoir · Sculpted Coil Covers & High-Flow Carbon Intake',
  },
  'LSA 6.2L SC': {
    engineId: 'LSA 6.2L SC',
    layout: 'v8-ls',
    induction: 'lsa-tvs-blower',
    headStyle: 'ls-coil-near-plug',
    blockFinish: 'brushedAluminum',
    scaleFactor: 1.02,
    hasAlternator: true,
    hasRadiator: true,
    description: 'Supercharged LSA 6.2L Aluminum V8 · Top-Mount Eaton TVS1900 Intercooled Blower Lid + Coil-Near-Plug',
  },
  'ZL1 427': {
    engineId: 'ZL1 427',
    layout: 'v8-bbc',
    induction: 'carb-dual-plane',
    headStyle: 'chrome-bbc-cover',
    blockFinish: 'polishedAluminum',
    scaleFactor: 1.12,
    hasAlternator: true,
    hasRadiator: true,
    description: 'All-Aluminum 356-T6 ZL1 427 Big-Block · Polished Big-Block Covers · High-Rise Intake & Open Air Cleaner',
  },
  'AERO-TURB-4': {
    engineId: 'AERO-TURB-4',
    layout: 'flat-4-boxer',
    induction: 'boxer-turbo',
    headStyle: 'boxer-dohc',
    blockFinish: 'brushedAluminum',
    scaleFactor: 0.94,
    hasAlternator: true,
    hasRadiator: true,
    description: '6061-T6 Billet Flat-4 Horizontally Opposed Boxer · Dual Horizontal Banks · Top Intercooler & Front Turbo',
  },
};



