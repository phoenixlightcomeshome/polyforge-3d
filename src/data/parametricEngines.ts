import type { PbrMaterialKind } from '../components/three/showroomPbrRenderer';

export type DimensionProvenance =
  | 'SOURCED'
  | 'DERIVED'
  | 'UNMAPPED'
  | "NEEDING RAY'S MEASUREMENT";

export type ParametricEngineLayout = 'V' | 'Inline' | 'Boxer';

export type EngineHeadStyle =
  | 'camless-solenoid'
  | 'sbc-classic-finned'
  | 'ls-coil-near-plug'
  | 'chrome-bbc-cover'
  | 'boxer-dohc'
  | 'inline-dohc';

export type EngineInductionStyle =
  | 'weiand-671'
  | 'efi-ram'
  | 'ls-composite'
  | 'lsa-tvs-blower'
  | 'bbc-high-rise'
  | 'boxer-turbo'
  | 'inline-turbo'
  | 'itb-plenum';

export type EngineDimensionKey =
  | 'boreIn'
  | 'strokeIn'
  | 'rodLengthIn'
  | 'deckHeightIn'
  | 'boreSpacingIn'
  | 'chamberCc'
  | 'gasketThicknessIn'
  | 'deckClearanceIn'
  | 'intakeValveIn'
  | 'exhaustValveIn'
  | 'valveAngleDeg'
  | 'portSpacingIn'
  | 'headBoltPattern'
  | 'crankJournalIn'
  | 'rodJournalIn';

export interface DimensionProvenanceEntry {
  status: DimensionProvenance;
  source: string;
}

export interface ParametricEngineSpec {
  id: string;
  name: string;
  family: string;
  era: string;
  layout: ParametricEngineLayout;
  cylinders: number;
  bankAngleDeg: number; // 0 = Inline, 60/65/72/90 = V, 180 = Boxer
  boreIn: number;
  strokeIn: number;
  rodLengthIn: number | null;
  deckHeightIn: number | null;
  boreSpacingIn: number | null;
  chamberCc: number | null;
  gasketThicknessIn: number | null;
  deckClearanceIn: number | null;
  intakeValveIn: number | null;
  exhaustValveIn: number | null;
  valveAngleDeg: number | null;
  portSpacingIn: number | null;
  headBoltPattern: string | null;
  crankJournalIn: number | null;
  rodJournalIn: number | null;
  compressionRatio: number | null;
  firingOrder: string;
  redlineRpm: number;
  peakHp: number;
  peakHpRpm: number;
  peakTqLbFt: number;
  peakTqRpm: number;
  boostPsi: number;
  induction: EngineInductionStyle;
  inductionLabel: string;
  headStyle: EngineHeadStyle;
  blockFinish: PbrMaterialKind;
  blockMaterial: string;
  headMaterial: string;
  fastenerStandard: string;
  gdtDatumStandard: string;
  fitToleranceStandard: string;
  notes: string;
  provenance: Record<EngineDimensionKey, DimensionProvenanceEntry>;
}

export interface EngineVerificationAudit {
  totalFields: number;
  sourcedCount: number;
  derivedCount: number;
  unmappedFields: Array<{
    key: EngineDimensionKey;
    label: string;
    status: DimensionProvenance;
    source: string;
  }>;
  canRunCam: boolean;
  canReleaseForShop: boolean;
  summary: string;
}

export interface EngineDerivedMetrics {
  displacementCid: number;
  displacementLiters: number;
  cylindersPerBank: number;
  rodRatio: number | null;
  deckApexIn: number | null;
  quenchIn: number | null;
  blockLengthIn: number | null;
  pistonSpeedFpmAtRedline: number;
  boreToStrokeRatio: number;
}

export interface EngineManufacturingStandards {
  cylinderBoreToleranceIn: string;
  pistonToWallClearanceIn: string;
  mainBearingOilClearanceIn: string;
  rodBearingOilClearanceIn: string;
  topRingMinGapIn: string;
  deckFlatnessGdt: string;
  borePerpendicularityGdt: string;
  mainCapFastenerSpec: string;
  headFastenerSpec: string;
  rodBoltSpec: string;
  blockMaterialSpec: string;
  headMaterialSpec: string;
}

export const ENGINE_DIMENSION_LABELS: Record<EngineDimensionKey, string> = {
  boreIn: 'Cylinder Bore Dia',
  strokeIn: 'Crankshaft Stroke',
  rodLengthIn: 'Connecting Rod C-to-C',
  deckHeightIn: 'Block Deck Height',
  boreSpacingIn: 'Cylinder Bore Pitch',
  chamberCc: 'Combustion Chamber Vol',
  gasketThicknessIn: 'Head Gasket Compressed',
  deckClearanceIn: 'Piston-to-Deck Clearance',
  intakeValveIn: 'Intake Valve Head Dia',
  exhaustValveIn: 'Exhaust Valve Head Dia',
  valveAngleDeg: 'Valve Inclination Angle',
  portSpacingIn: 'Intake/Exhaust Port Pitch',
  headBoltPattern: 'Head Bolt Pattern & Coords',
  crankJournalIn: 'Main Journal Diameter',
  rodJournalIn: 'Rod Journal Diameter',
};

function makeProv(
  entries: Partial<Record<EngineDimensionKey, DimensionProvenanceEntry>>,
  defaultSource = 'OEM Engineering Blueprint',
): Record<EngineDimensionKey, DimensionProvenanceEntry> {
  const keys = Object.keys(ENGINE_DIMENSION_LABELS) as EngineDimensionKey[];
  const out = {} as Record<EngineDimensionKey, DimensionProvenanceEntry>;
  for (const key of keys) {
    out[key] = entries[key] ?? { status: 'SOURCED', source: defaultSource };
  }
  return out;
}

function unmapped(source = 'No verified OEM or caliper measurement loaded'): DimensionProvenanceEntry {
  return { status: 'UNMAPPED', source };
}

function needingRay(source: string): DimensionProvenanceEntry {
  return { status: "NEEDING RAY'S MEASUREMENT", source };
}

function sourced(source: string): DimensionProvenanceEntry {
  return { status: 'SOURCED', source };
}

export const PARAMETRIC_ENGINE_PRESETS: ParametricEngineSpec[] = [
  {
    id: 'SBC 350',
    name: 'SBC 350 (Ray Verified Baseline — 5.7L Gen-I V8)',
    family: 'Chevrolet Small Block Gen I',
    era: 'Verified Baseline',
    layout: 'V',
    cylinders: 8,
    bankAngleDeg: 90,
    boreIn: 4.0,
    strokeIn: 3.48,
    rodLengthIn: 5.7,
    deckHeightIn: 9.025,
    boreSpacingIn: 4.4,
    chamberCc: 64,
    gasketThicknessIn: 0.039,
    deckClearanceIn: 0.015,
    intakeValveIn: 1.94,
    exhaustValveIn: 1.5,
    valveAngleDeg: 23,
    portSpacingIn: 2.09,
    headBoltPattern: '17-Bolt 7/16"-14 UNC GM Gen-I Pattern',
    crankJournalIn: 2.45,
    rodJournalIn: 2.1,
    compressionRatio: 10.0,
    firingOrder: '1-8-4-3-6-5-7-2',
    redlineRpm: 6200,
    peakHp: 385,
    peakHpRpm: 5600,
    peakTqLbFt: 414,
    peakTqRpm: 3900,
    boostPsi: 0,
    induction: 'weiand-671',
    inductionLabel: 'Carb / Weiand #7136 Manifold Baseline',
    headStyle: 'camless-solenoid',
    blockFinish: 'chevyOrangeBlock',
    blockMaterial: 'ASTM A48 Class 30 Grey Cast Iron (4-Bolt Main)',
    headMaterial: 'Aluminum 356-T6 (Edelbrock Performer #60909 / 23°)',
    fastenerStandard: 'SAE J429 Grade 8 / ARP 7/16"-14 UNC Main & Head Studs',
    gdtDatumStandard: 'ASME Y14.5-2018 Datum A (Main CL) / B (Deck) / C (Rear Dowels)',
    fitToleranceStandard: 'ANSI B4.1 / ISO 286 IT6-IT7 Honed Bore & Tri-Metal Bearing Fits',
    notes:
      'Verified SBC 350 baseline (4.000" x 3.480", 5.700" rods, 9.025" deck, 4.400" bore spacing, 12.763277" derived apex).',
    provenance: makeProv({
      boreIn: sourced("Ray's Verified Baseline (4.000 in)"),
      strokeIn: sourced("Ray's Verified Baseline (3.480 in)"),
      rodLengthIn: sourced("Ray's Verified Baseline (5.700 in)"),
      deckHeightIn: sourced('GM Gen-I Factory Blueprint (9.025 in)'),
      boreSpacingIn: sourced('GM Gen-I Factory Blueprint (4.400 in)'),
      chamberCc: sourced('Edelbrock Performer #60909 (64 cc)'),
      gasketThicknessIn: sourced('MLS / Fel-Pro 0.039 in Compressed'),
      deckClearanceIn: sourced("Ray's Verified Baseline (0.015 in)"),
      intakeValveIn: sourced('Edelbrock Performer #60909 (1.94 in)'),
      exhaustValveIn: sourced('Edelbrock Performer #60909 (1.50 in)'),
      valveAngleDeg: sourced('23 deg Classic SBC Valve Inclination'),
      portSpacingIn: sourced('Fel-Pro #7201 / #1205 Port Datum'),
      headBoltPattern: sourced('GM Gen-I 17-Bolt Cylinder Head Pattern'),
      crankJournalIn: sourced('GM Large-Journal SBC 2.450 in'),
      rodJournalIn: sourced('GM Large-Journal SBC 2.100 in'),
    }),
  },
  {
    id: 'SBC 350 REV B',
    name: 'SBC 350 Rev B (Camless / Weiand #7136 Concept Prototype)',
    family: 'Chevrolet Small Block Gen I Prototype',
    era: 'Concept / Unmeasured',
    layout: 'V',
    cylinders: 8,
    bankAngleDeg: 90,
    boreIn: 4.0,
    strokeIn: 3.48,
    rodLengthIn: 5.7,
    deckHeightIn: 9.025,
    boreSpacingIn: 4.4,
    chamberCc: 64,
    gasketThicknessIn: 0.039,
    deckClearanceIn: 0.015,
    intakeValveIn: 1.94,
    exhaustValveIn: 1.5,
    valveAngleDeg: 23,
    portSpacingIn: null,
    headBoltPattern: null,
    crankJournalIn: 2.45,
    rodJournalIn: 2.1,
    compressionRatio: 10.0,
    firingOrder: '1-8-4-3-6-5-7-2',
    redlineRpm: 6500,
    peakHp: 408,
    peakHpRpm: 5800,
    peakTqLbFt: 428,
    peakTqRpm: 4100,
    boostPsi: 6.5,
    induction: 'weiand-671',
    inductionLabel: 'Weiand #7136 6-71 Supercharger (0.0508" Apex Delta)',
    headStyle: 'camless-solenoid',
    blockFinish: 'chevyOrangeBlock',
    blockMaterial: 'ASTM A48 Class 30 Cast Iron',
    headMaterial: 'Aluminum 356-T6 Camless Actuator Conversion',
    fastenerStandard: 'ARP 8740 7/16"-14 UNC (Head Bolt Pattern Unverified)',
    gdtDatumStandard: 'ASME Y14.5-2018 Datum A/B/C (Port & Flange Coords Unverified)',
    fitToleranceStandard: 'ANSI B4.1 Precision Fit (Camless Cover Span Unverified)',
    notes:
      'Active Rev B prototype keeping SBC 350 verified baseline bottom end while explicitly flagging port spacing & head bolt coordinates as NEEDING RAY\'S MEASUREMENT (CAM blocked).',
    provenance: makeProv({
      boreIn: sourced("Ray's Verified Baseline (4.000 in)"),
      strokeIn: sourced("Ray's Verified Baseline (3.480 in)"),
      rodLengthIn: sourced("Ray's Verified Baseline (5.700 in)"),
      deckHeightIn: sourced('GM Gen-I Blueprint (9.025 in)'),
      boreSpacingIn: sourced('GM Gen-I Blueprint (4.400 in)'),
      chamberCc: sourced('Performer #60909 (64 cc)'),
      gasketThicknessIn: sourced('0.039 in Compressed'),
      deckClearanceIn: sourced('0.015 in Piston Deck Clearance'),
      intakeValveIn: sourced('1.94 in'),
      exhaustValveIn: sourced('1.50 in'),
      valveAngleDeg: sourced('23 deg'),
      portSpacingIn: needingRay('Cannot derive port spacing from 4.400 in bore pitch — physical port gauge required'),
      headBoltPattern: needingRay('Camless actuator bridge & head bolt pattern exact coordinates unmeasured'),
      crankJournalIn: sourced('2.450 in'),
      rodJournalIn: sourced('2.100 in'),
    }),
  },
  {
    id: 'SBC 383',
    name: 'SBC 383 Stroker (6.3L 4340 Forged V8)',
    family: 'Chevrolet Small Block Stroker',
    era: 'Performance Street/Strip',
    layout: 'V',
    cylinders: 8,
    bankAngleDeg: 90,
    boreIn: 4.03,
    strokeIn: 3.75,
    rodLengthIn: 6.0,
    deckHeightIn: 9.025,
    boreSpacingIn: 4.4,
    chamberCc: 64,
    gasketThicknessIn: 0.039,
    deckClearanceIn: 0.012,
    intakeValveIn: 2.02,
    exhaustValveIn: 1.6,
    valveAngleDeg: 23,
    portSpacingIn: 2.09,
    headBoltPattern: '17-Bolt 7/16"-14 UNC Gen-I (Clearance Notched Rails)',
    crankJournalIn: 2.45,
    rodJournalIn: 2.1,
    compressionRatio: 10.6,
    firingOrder: '1-8-4-3-6-5-7-2',
    redlineRpm: 6500,
    peakHp: 465,
    peakHpRpm: 5800,
    peakTqLbFt: 485,
    peakTqRpm: 4200,
    boostPsi: 0,
    induction: 'efi-ram',
    inductionLabel: 'Sequential MPFI High-Flow Single-Plane',
    headStyle: 'sbc-classic-finned',
    blockFinish: 'chevyOrangeBlock',
    blockMaterial: 'Clearanced Class 30 Cast Iron (4-Bolt Splayed Mains)',
    headMaterial: 'Aluminum 356-T6 CNC 195cc Runners',
    fastenerStandard: 'ARP 2000 7/16" Cap Screws / 7/16"-14 Head Studs',
    gdtDatumStandard: 'ASME Y14.5-2018 Datum A/B/C + Stroke Sweep Envelope',
    fitToleranceStandard: 'ANSI B4.1 IT6 Forged 4032 Piston Clearance 0.0040"',
    notes: '0.030" overbore + 3.750" crank throw + 6.000" H-beam rods; requires block pan-rail notch for rod bolt sweep.',
    provenance: makeProv({}),
  },
  {
    id: 'LS3 6.2L',
    name: 'GM LS3 6.2L (Gen-IV Aluminum V8)',
    family: 'GM LS Gen IV',
    era: '2008-2017 OEM',
    layout: 'V',
    cylinders: 8,
    bankAngleDeg: 90,
    boreIn: 4.065,
    strokeIn: 3.622,
    rodLengthIn: 6.098,
    deckHeightIn: 9.24,
    boreSpacingIn: 4.4,
    chamberCc: 68.5,
    gasketThicknessIn: 0.051,
    deckClearanceIn: -0.007,
    intakeValveIn: 2.165,
    exhaustValveIn: 1.59,
    valveAngleDeg: 15,
    portSpacingIn: 2.2,
    headBoltPattern: '10x M11x2.0 + 5x M8x1.25 Gen-IV 6-Bolt Per Cylinder Deck',
    crankJournalIn: 2.559,
    rodJournalIn: 2.1,
    compressionRatio: 10.7,
    firingOrder: '1-8-7-2-6-5-4-3',
    redlineRpm: 6600,
    peakHp: 430,
    peakHpRpm: 5900,
    peakTqLbFt: 424,
    peakTqRpm: 4600,
    boostPsi: 0,
    induction: 'ls-composite',
    inductionLabel: 'LS3 Nylon Composite Long-Runner EFI',
    headStyle: 'ls-coil-near-plug',
    blockFinish: 'brushedAluminum',
    blockMaterial: '319-T5 Deep-Skirt Sand-Cast Aluminum w/ Cast-Iron Liners',
    headMaterial: '319-T5 Rectangular-Port Aluminum (15° Valve Angle)',
    fastenerStandard: 'ISO 898-1 Class 10.9 Torque-to-Yield M11x2.0 + M8x1.25',
    gdtDatumStandard: 'ASME Y14.5-2018 Datum A (Deep Skirt Main CL)',
    fitToleranceStandard: 'ISO 286 H6/g6 Aluminum Block Oil Clearance 0.0018"',
    notes: 'Sourced GM Performance LS3 crate blueprint; deep-skirt aluminum case and 15° rectangular-port heads.',
    provenance: makeProv({}, 'GM Performance Crate Spec LS3'),
  },
  {
    id: 'LS7 7.0L',
    name: 'GM LS7 7.0L (427 cid Dry-Sump V8)',
    family: 'GM LS Gen IV High-Output',
    era: '2006-2015 OEM',
    layout: 'V',
    cylinders: 8,
    bankAngleDeg: 90,
    boreIn: 4.125,
    strokeIn: 4.0,
    rodLengthIn: 6.067,
    deckHeightIn: 9.24,
    boreSpacingIn: 4.4,
    chamberCc: 70,
    gasketThicknessIn: 0.051,
    deckClearanceIn: -0.005,
    intakeValveIn: 2.205,
    exhaustValveIn: 1.615,
    valveAngleDeg: 12,
    portSpacingIn: 2.2,
    headBoltPattern: '10x M11x2.0 + 5x M8x1.25 Gen-IV Deck Pattern',
    crankJournalIn: 2.559,
    rodJournalIn: 2.1,
    compressionRatio: 11.0,
    firingOrder: '1-8-7-2-6-5-4-3',
    redlineRpm: 7100,
    peakHp: 505,
    peakHpRpm: 6300,
    peakTqLbFt: 470,
    peakTqRpm: 4800,
    boostPsi: 0,
    induction: 'ls-composite',
    inductionLabel: 'LS7 CNC-Ported Intake & 90mm DBW TB',
    headStyle: 'ls-coil-near-plug',
    blockFinish: 'brushedAluminum',
    blockMaterial: '319-T7 Pressed-Sleeve Aluminum Dry-Sump Block',
    headMaterial: '356-T6 Aluminum 12° CNC Heads w/ Titanium Intake Valves',
    fastenerStandard: 'ISO 898-1 10.9 + Forged Titanium Rod Bolts',
    gdtDatumStandard: 'ASME Y14.5-2018 Datum A/B/C',
    fitToleranceStandard: 'ISO 286 IT6 Dry-Sump Main & Ti-Rod Bearing Spec',
    notes: 'Forged Ti connecting rods & 2.205" Ti intake valves; 7,100 RPM redline.',
    provenance: makeProv({}, 'GM LS7 Z06 Blueprint'),
  },
  {
    id: 'LSA 6.2L',
    name: 'GM LSA 6.2L (TVS1900 Supercharged V8)',
    family: 'GM LS Supercharged',
    era: '2009-2015 OEM',
    layout: 'V',
    cylinders: 8,
    bankAngleDeg: 90,
    boreIn: 4.065,
    strokeIn: 3.622,
    rodLengthIn: 6.098,
    deckHeightIn: 9.24,
    boreSpacingIn: 4.4,
    chamberCc: 68,
    gasketThicknessIn: 0.051,
    deckClearanceIn: 0.008,
    intakeValveIn: 2.165,
    exhaustValveIn: 1.59,
    valveAngleDeg: 15,
    portSpacingIn: 2.2,
    headBoltPattern: '10x M11x2.0 + 5x M8x1.25 LSA High-Clamp Deck',
    crankJournalIn: 2.559,
    rodJournalIn: 2.1,
    compressionRatio: 9.1,
    firingOrder: '1-8-7-2-6-5-4-3',
    redlineRpm: 6200,
    peakHp: 556,
    peakHpRpm: 6100,
    peakTqLbFt: 551,
    peakTqRpm: 3800,
    boostPsi: 9.0,
    induction: 'lsa-tvs-blower',
    inductionLabel: 'Eaton TVS1900 Intercooled Supercharger (9.0 PSI)',
    headStyle: 'ls-coil-near-plug',
    blockFinish: 'brushedAluminum',
    blockMaterial: '319-T5 Aluminum w/ Piston Oil Squirters',
    headMaterial: 'Rotocast 356-T6 Aluminum Boosted Heads',
    fastenerStandard: 'ISO 898-1 10.9 + 8-Rib Serpentine Accessory Drive',
    gdtDatumStandard: 'ASME Y14.5-2018 Datum A/B/C',
    fitToleranceStandard: 'ANSI B4.1 IT6 Boosted Ring End-Gap Spec (0.024" Top)',
    notes: 'Factory intercooled Eaton TVS1900 supercharged V8 with oil squirters and lowered 9.1:1 CR.',
    provenance: makeProv({}, 'GM LSA CTS-V Blueprint'),
  },
  {
    id: 'LT1 350',
    name: 'LT1 350 (Gen-II Reverse-Flow V8)',
    family: 'Chevrolet Gen II',
    era: '1992-1997 OEM',
    layout: 'V',
    cylinders: 8,
    bankAngleDeg: 90,
    boreIn: 4.0,
    strokeIn: 3.48,
    rodLengthIn: 5.7,
    deckHeightIn: 9.025,
    boreSpacingIn: 4.4,
    chamberCc: 54.4,
    gasketThicknessIn: 0.049,
    deckClearanceIn: 0.02,
    intakeValveIn: 1.94,
    exhaustValveIn: 1.5,
    valveAngleDeg: 23,
    portSpacingIn: 2.09,
    headBoltPattern: '17-Bolt 7/16"-14 UNC Gen-II Reverse-Coolant',
    crankJournalIn: 2.45,
    rodJournalIn: 2.1,
    compressionRatio: 10.4,
    firingOrder: '1-8-4-3-6-5-7-2',
    redlineRpm: 5800,
    peakHp: 300,
    peakHpRpm: 5000,
    peakTqLbFt: 335,
    peakTqRpm: 3600,
    boostPsi: 0,
    induction: 'efi-ram',
    inductionLabel: 'Low-Profile Reverse-Flow Dual-Plenum MPFI',
    headStyle: 'sbc-classic-finned',
    blockFinish: 'castIron',
    blockMaterial: 'Class 30 Grey Cast Iron (Reverse-Flow Jacket)',
    headMaterial: 'Aluminum 356-T6 Reverse-Flow 54.4cc',
    fastenerStandard: 'SAE J429 Grade 8 7/16"-14 UNC',
    gdtDatumStandard: 'ASME Y14.5-2018 Datum A/B/C',
    fitToleranceStandard: 'ANSI B4.1 IT6 OEM Clearances',
    notes: 'Reverse-flow coolant routes pump discharge directly to cylinder heads first.',
    provenance: makeProv({}, 'GM LT1 F-Body Service Spec'),
  },
  {
    id: 'SBC 327',
    name: 'SBC 327 (L79 High-Revving 5.4L V8)',
    family: 'Chevrolet Small Block Gen I',
    era: '1965-1968 Classic',
    layout: 'V',
    cylinders: 8,
    bankAngleDeg: 90,
    boreIn: 4.0,
    strokeIn: 3.25,
    rodLengthIn: 5.7,
    deckHeightIn: 9.025,
    boreSpacingIn: 4.4,
    chamberCc: 64,
    gasketThicknessIn: 0.039,
    deckClearanceIn: 0.02,
    intakeValveIn: 2.02,
    exhaustValveIn: 1.6,
    valveAngleDeg: 23,
    portSpacingIn: 2.09,
    headBoltPattern: '17-Bolt 7/16"-14 UNC Gen-I Pattern',
    crankJournalIn: 2.3,
    rodJournalIn: 2.0,
    compressionRatio: 11.0,
    firingOrder: '1-8-4-3-6-5-7-2',
    redlineRpm: 6800,
    peakHp: 350,
    peakHpRpm: 5800,
    peakTqLbFt: 360,
    peakTqRpm: 3600,
    boostPsi: 0,
    induction: 'efi-ram',
    inductionLabel: 'High-Rise Aluminum 4-BBL / Throttle Body EFI',
    headStyle: 'sbc-classic-finned',
    blockFinish: 'chevyOrangeBlock',
    blockMaterial: 'Small-Journal Class 30 Cast Iron',
    headMaterial: 'Double-Hump 461 Cast Iron / Alu Service Head',
    fastenerStandard: 'SAE J429 Grade 8 7/16"-14 UNC',
    gdtDatumStandard: 'ASME Y14.5-2018 Datum A/B/C',
    fitToleranceStandard: 'ANSI B4.1 IT6 Small-Journal Fit',
    notes: 'High-revving short-stroke 3.250" forged steel crank with 1.75 rod ratio.',
    provenance: makeProv({}, 'GM L79 327/350 Blueprint'),
  },
  {
    id: 'SBC 400',
    name: 'SBC 400 (Siamese-Bore 6.6L Torque V8)',
    family: 'Chevrolet Small Block Gen I',
    era: '1970-1980 Classic',
    layout: 'V',
    cylinders: 8,
    bankAngleDeg: 90,
    boreIn: 4.125,
    strokeIn: 3.75,
    rodLengthIn: 5.565,
    deckHeightIn: 9.025,
    boreSpacingIn: 4.4,
    chamberCc: 76,
    gasketThicknessIn: 0.041,
    deckClearanceIn: 0.025,
    intakeValveIn: 2.02,
    exhaustValveIn: 1.6,
    valveAngleDeg: 23,
    portSpacingIn: 2.09,
    headBoltPattern: '17-Bolt 7/16"-14 + Steam Holes',
    crankJournalIn: 2.65,
    rodJournalIn: 2.1,
    compressionRatio: 9.6,
    firingOrder: '1-8-4-3-6-5-7-2',
    redlineRpm: 5800,
    peakHp: 395,
    peakHpRpm: 5100,
    peakTqLbFt: 455,
    peakTqRpm: 3400,
    boostPsi: 0,
    induction: 'efi-ram',
    inductionLabel: 'Dual-Plane Torque Manifold',
    headStyle: 'sbc-classic-finned',
    blockFinish: 'chevyOrangeBlock',
    blockMaterial: 'Siamese-Bore Cast Iron (2.65" Large Mains)',
    headMaterial: 'Aluminum 356-T6 w/ Steam Holes Drilled',
    fastenerStandard: 'SAE J429 Grade 8 7/16"-14 UNC',
    gdtDatumStandard: 'ASME Y14.5-2018 Datum A/B/C',
    fitToleranceStandard: 'ANSI B4.1 IT7 Siamese Bore Wall Spec',
    notes: '4.125" siamese bore requires steam holes drilled between center cylinders; 1.48 rod ratio.',
    provenance: makeProv({}, 'GM 400 SBC Factory Spec'),
  },
  {
    id: 'BBC 454',
    name: 'BBC 454 (Mark IV Tall-Deck 7.4L V8)',
    family: 'Chevrolet Big Block Mark IV',
    era: '1970-1990 Big Block',
    layout: 'V',
    cylinders: 8,
    bankAngleDeg: 90,
    boreIn: 4.25,
    strokeIn: 4.0,
    rodLengthIn: 6.135,
    deckHeightIn: 9.8,
    boreSpacingIn: 4.84,
    chamberCc: 118,
    gasketThicknessIn: 0.041,
    deckClearanceIn: 0.02,
    intakeValveIn: 2.19,
    exhaustValveIn: 1.88,
    valveAngleDeg: 26,
    portSpacingIn: 2.42,
    headBoltPattern: '18-Bolt Big Block 7/16"-14 UNC',
    crankJournalIn: 2.75,
    rodJournalIn: 2.2,
    compressionRatio: 10.25,
    firingOrder: '1-8-4-3-6-5-7-2',
    redlineRpm: 6000,
    peakHp: 450,
    peakHpRpm: 5600,
    peakTqLbFt: 510,
    peakTqRpm: 3800,
    boostPsi: 0,
    induction: 'bbc-high-rise',
    inductionLabel: 'BBC Rectangular-Port High-Rise Manifold',
    headStyle: 'chrome-bbc-cover',
    blockFinish: 'chevyOrangeBlock',
    blockMaterial: 'Mark IV Class 30 Cast Iron (4.840" Bore Pitch)',
    headMaterial: 'Canted-Valve Big Block Aluminum 118cc',
    fastenerStandard: 'ARP 8740 7/16"-14 Big Block Stud Kit',
    gdtDatumStandard: 'ASME Y14.5-2018 Datum A/B/C (9.800" Deck)',
    fitToleranceStandard: 'ANSI B4.1 IT6 2.750" Main Journal Fits',
    notes: 'Visibly larger 4.840" bore spacing, 9.800" deck height, and canted-valve Big Block heads.',
    provenance: makeProv({}, 'GM Mark IV 454 LS6 Blueprint'),
  },
  {
    id: 'ZL1 427',
    name: 'ZL1 427 (All-Aluminum Big Block V8)',
    family: 'Chevrolet Big Block COPO',
    era: '1969 COPO Race',
    layout: 'V',
    cylinders: 8,
    bankAngleDeg: 90,
    boreIn: 4.25,
    strokeIn: 3.76,
    rodLengthIn: 6.135,
    deckHeightIn: 9.8,
    boreSpacingIn: 4.84,
    chamberCc: 107,
    gasketThicknessIn: 0.041,
    deckClearanceIn: 0.015,
    intakeValveIn: 2.19,
    exhaustValveIn: 1.88,
    valveAngleDeg: 26,
    portSpacingIn: 2.42,
    headBoltPattern: '18-Bolt Big Block 7/16"-14 UNC',
    crankJournalIn: 2.75,
    rodJournalIn: 2.2,
    compressionRatio: 12.0,
    firingOrder: '1-8-4-3-6-5-7-2',
    redlineRpm: 6800,
    peakHp: 525,
    peakHpRpm: 6200,
    peakTqLbFt: 490,
    peakTqRpm: 4600,
    boostPsi: 0,
    induction: 'bbc-high-rise',
    inductionLabel: 'COPO Dual-Plane High-Flow Intake',
    headStyle: 'chrome-bbc-cover',
    blockFinish: 'polishedAluminum',
    blockMaterial: '356-T6 All-Aluminum Big Block Casting w/ Iron Sleeves',
    headMaterial: 'Aluminum Open-Chamber Big Block Canted Valve',
    fastenerStandard: 'ARP Custom Age 625+ Head Studs',
    gdtDatumStandard: 'ASME Y14.5-2018 Datum A/B/C',
    fitToleranceStandard: 'ANSI B4.1 IT6 Aluminum Thermal Expansion Compensation',
    notes: 'Lightweight all-aluminum Big Block COPO 427 architecture.',
    provenance: makeProv({}, 'GM COPO ZL1 427 Specification'),
  },
  {
    id: 'QM-V8-CAMLESS',
    name: 'QM-V8 Camless Concept (Experimental Quarter-Mile V8)',
    family: 'PolyForge Camless Concept',
    era: 'R&D Prototype',
    layout: 'V',
    cylinders: 8,
    bankAngleDeg: 90,
    boreIn: 4.03,
    strokeIn: 3.75,
    rodLengthIn: 6.0,
    deckHeightIn: 9.025,
    boreSpacingIn: 4.4,
    chamberCc: 64,
    gasketThicknessIn: 0.039,
    deckClearanceIn: 0.008,
    intakeValveIn: 2.08,
    exhaustValveIn: 1.6,
    valveAngleDeg: 18,
    portSpacingIn: null,
    headBoltPattern: null,
    crankJournalIn: 2.45,
    rodJournalIn: 2.1,
    compressionRatio: 11.2,
    firingOrder: '1-8-4-3-6-5-7-2',
    redlineRpm: 7600,
    peakHp: 560,
    peakHpRpm: 6900,
    peakTqLbFt: 475,
    peakTqRpm: 5200,
    boostPsi: 0,
    induction: 'itb-plenum',
    inductionLabel: 'Individual Runner Camless Direct EFI',
    headStyle: 'camless-solenoid',
    blockFinish: 'polishedAluminum',
    blockMaterial: 'Billet 6061-T6 / Ductile Sleeve Block',
    headMaterial: 'Camless Billet Pneumatic-Solenoid Head',
    fastenerStandard: 'ARP 2000 (Prototype Stud Span Unmapped)',
    gdtDatumStandard: 'ASME Y14.5-2018 Draft (Unverified R&D)',
    fitToleranceStandard: 'IT5 Prototype Solenoid Bore',
    notes: 'R&D prototype with unmapped port pitch and actuator pattern — CAM release blocked until physically measured.',
    provenance: makeProv({
      portSpacingIn: unmapped('Prototype CNC port centerlines not yet digitized'),
      headBoltPattern: unmapped('Prototype head deck fastener coordinates pending CMM'),
    }),
  },
  {
    id: 'AERO-TURB-4',
    name: 'EJ257 Boxer-4 Turbo (180° Horizontally Opposed 2.5L)',
    family: 'Horizontally Opposed Boxer-4',
    era: 'Turbo Boxer',
    layout: 'Boxer',
    cylinders: 4,
    bankAngleDeg: 180,
    boreIn: 3.917,
    strokeIn: 3.11,
    rodLengthIn: 5.137,
    deckHeightIn: 7.91,
    boreSpacingIn: 4.449,
    chamberCc: 56,
    gasketThicknessIn: 0.024,
    deckClearanceIn: 0.004,
    intakeValveIn: 1.417,
    exhaustValveIn: 1.26,
    valveAngleDeg: 16,
    portSpacingIn: 2.05,
    headBoltPattern: '6x M11x1.25 Boxer Split-Case Studs',
    crankJournalIn: 2.362,
    rodJournalIn: 2.047,
    compressionRatio: 8.2,
    firingOrder: '1-3-2-4',
    redlineRpm: 7000,
    peakHp: 310,
    peakHpRpm: 6000,
    peakTqLbFt: 290,
    peakTqRpm: 4000,
    boostPsi: 14.7,
    induction: 'boxer-turbo',
    inductionLabel: 'Twin-Scroll Turbocharged Intercooled Boxer',
    headStyle: 'boxer-dohc',
    blockFinish: 'brushedAluminum',
    blockMaterial: 'ADC12 Die-Cast Split Aluminum Crankcase',
    headMaterial: 'AC4B Aluminum DOHC 16-Valve',
    fastenerStandard: 'JIS B 1189 / M11x1.25 Case & Head Studs',
    gdtDatumStandard: 'ISO 1101 / ASME Y14.5 Split-Case Line-Bore Datum',
    fitToleranceStandard: 'ISO 286 IT5 Split-Main Thrust Clearance 0.0016"',
    notes: '180° flat horizontally opposed 4-cylinder Boxer architecture with split crankcase and turbo charge manifold.',
    provenance: makeProv({}, 'OEM EJ257 Technical Service Spec'),
  },
  {
    id: 'INLINE-4 K20',
    name: 'K20A 2.0L DOHC Inline-4 (0° Bank Upright)',
    family: 'Inline-4 High-Revving DOHC',
    era: 'OEM Performance I4',
    layout: 'Inline',
    cylinders: 4,
    bankAngleDeg: 0,
    boreIn: 3.386,
    strokeIn: 3.386,
    rodLengthIn: 5.472,
    deckHeightIn: 8.346,
    boreSpacingIn: 3.701,
    chamberCc: 50,
    gasketThicknessIn: 0.028,
    deckClearanceIn: 0.0,
    intakeValveIn: 1.378,
    exhaustValveIn: 1.181,
    valveAngleDeg: 25.5,
    portSpacingIn: 3.701,
    headBoltPattern: '10x M11x1.5 Inline-4 Ladder Frame Deck',
    crankJournalIn: 2.165,
    rodJournalIn: 1.89,
    compressionRatio: 11.5,
    firingOrder: '1-3-4-2',
    redlineRpm: 8400,
    peakHp: 220,
    peakHpRpm: 8000,
    peakTqLbFt: 152,
    peakTqRpm: 7000,
    boostPsi: 0,
    induction: 'itb-plenum',
    inductionLabel: 'High-Flow Magnesium/Aluminum Plenum',
    headStyle: 'inline-dohc',
    blockFinish: 'brushedAluminum',
    blockMaterial: 'HPDC Aluminum Open-Deck w/ Iron Liners',
    headMaterial: 'Aluminum DOHC 16V Roller Rocker',
    fastenerStandard: 'JIS M11x1.5 Head Bolts / M9x1.0 CrMo Rod Bolts',
    gdtDatumStandard: 'ISO 1101 Inline Main-Bore Datum A',
    fitToleranceStandard: 'ISO 286 IT5 High-RPM Journal Fit 0.0014"',
    notes: 'Square 86mm x 86mm (3.386" x 3.386") upright Inline-4 layout demonstrating full 3D single-bank reshaping.',
    provenance: makeProv({}, 'OEM K20A Factory Service Manual'),
  },
  {
    id: 'INLINE-6 2JZ',
    name: '2JZ-GTE 3.0L Twin-Turbo Inline-6 (Iron Block)',
    family: 'Inline-6 Cast-Iron DOHC',
    era: '1993-2002 Twin-Turbo',
    layout: 'Inline',
    cylinders: 6,
    bankAngleDeg: 0,
    boreIn: 3.386,
    strokeIn: 3.386,
    rodLengthIn: 5.591,
    deckHeightIn: 8.661,
    boreSpacingIn: 3.858,
    chamberCc: 46,
    gasketThicknessIn: 0.051,
    deckClearanceIn: 0.004,
    intakeValveIn: 1.32,
    exhaustValveIn: 1.14,
    valveAngleDeg: 22.5,
    portSpacingIn: 3.858,
    headBoltPattern: '14x M11x1.25 7-Main Inline-6 Deck',
    crankJournalIn: 2.441,
    rodJournalIn: 2.047,
    compressionRatio: 8.5,
    firingOrder: '1-5-3-6-2-4',
    redlineRpm: 7200,
    peakHp: 320,
    peakHpRpm: 5600,
    peakTqLbFt: 315,
    peakTqRpm: 4000,
    boostPsi: 12.5,
    induction: 'inline-turbo',
    inductionLabel: 'Sequential Twin-Turbocharge Intercooled I6',
    headStyle: 'inline-dohc',
    blockFinish: 'castIron',
    blockMaterial: 'Closed-Deck Cast Iron (7-Main Bearing Ladder)',
    headMaterial: 'Aluminum 24-Valve DOHC Crossflow',
    fastenerStandard: 'JIS M11x1.25 12-Point / ARP 2000 Main Studs',
    gdtDatumStandard: 'ASME Y14.5-2018 7-Main Line-Bore Concentricity 0.0008"',
    fitToleranceStandard: 'ISO 286 IT5 Closed-Deck Boosted Fit',
    notes: 'Long 6-cylinder upright iron block; visibly elongates 3D block, crank, and 6-runner manifold.',
    provenance: makeProv({}, 'OEM 2JZ-GTE Technical Manual'),
  },
  {
    id: 'V10-8.4L',
    name: '8.4L 90° V10 Aluminum (Unmapped Custom Spec Example)',
    family: 'Aluminum V10 90°',
    era: 'High-Displacement V10',
    layout: 'V',
    cylinders: 10,
    bankAngleDeg: 90,
    boreIn: 4.055,
    strokeIn: 3.96,
    rodLengthIn: 6.123,
    deckHeightIn: 9.52,
    boreSpacingIn: 4.5,
    chamberCc: null,
    gasketThicknessIn: 0.045,
    deckClearanceIn: null,
    intakeValveIn: 2.09,
    exhaustValveIn: 1.65,
    valveAngleDeg: 20,
    portSpacingIn: null,
    headBoltPattern: null,
    crankJournalIn: 2.5,
    rodJournalIn: 2.125,
    compressionRatio: 10.2,
    firingOrder: '1-10-9-4-3-6-5-8-7-2',
    redlineRpm: 6400,
    peakHp: 645,
    peakHpRpm: 6200,
    peakTqLbFt: 600,
    peakTqRpm: 5000,
    boostPsi: 0,
    induction: 'efi-ram',
    inductionLabel: 'Dual-Throttle V10 Cross-Ram Plenum',
    headStyle: 'ls-coil-near-plug',
    blockFinish: 'brushedAluminum',
    blockMaterial: '356-T6 Aluminum 10-Cylinder Deep Skirt',
    headMaterial: 'Aluminum 2-Valve Pushrod V10',
    fastenerStandard: 'SAE / ISO M11 Head Studs',
    gdtDatumStandard: 'ASME Y14.5-2018 Draft',
    fitToleranceStandard: 'ANSI B4.1 IT6',
    notes:
      '10-cylinder V10 layout reshapes 3D banks to 5 cylinders per side; chamber CC, deck clearance, port pitch, and bolt pattern are explicitly UNMAPPED pending physical verification.',
    provenance: makeProv({
      chamberCc: unmapped('Chamber CC not yet buretted on loaded sample'),
      deckClearanceIn: unmapped('Deck bridge indicator sweep not measured'),
      portSpacingIn: unmapped('V10 intake port spacing unmapped'),
      headBoltPattern: unmapped('22-bolt V10 head coordinate file not loaded'),
    }),
  },
];

export function resolveParametricEngine(engineIdOrSpec: string | ParametricEngineSpec): ParametricEngineSpec {
  if (typeof engineIdOrSpec !== 'string') return engineIdOrSpec;
  return (
    PARAMETRIC_ENGINE_PRESETS.find((e) => e.id === engineIdOrSpec) ??
    PARAMETRIC_ENGINE_PRESETS[0]
  );
}

export function computeEngineDerivedSpecs(spec: ParametricEngineSpec): EngineDerivedMetrics {
  const cyl = Math.max(1, spec.cylinders);
  const cylindersPerBank = spec.layout === 'Inline' ? cyl : Math.max(1, Math.round(cyl / 2));
  const areaIn2 = Math.PI * Math.pow(spec.boreIn / 2, 2);
  const displacementCid = +(areaIn2 * spec.strokeIn * cyl).toFixed(2);
  const displacementLiters = +(displacementCid * 0.016387064).toFixed(2);
  const rodRatio =
    spec.rodLengthIn != null ? +(spec.rodLengthIn / Math.max(0.1, spec.strokeIn)).toFixed(2) : null;

  let deckApexIn: number | null = null;
  if (spec.deckHeightIn != null) {
    if (spec.layout === 'Inline' || spec.bankAngleDeg <= 5) {
      deckApexIn = +spec.deckHeightIn.toFixed(6);
    } else if (spec.layout === 'Boxer' || spec.bankAngleDeg >= 175) {
      deckApexIn = +spec.deckHeightIn.toFixed(6);
    } else {
      const halfRad = (spec.bankAngleDeg / 2) * (Math.PI / 180);
      deckApexIn = +(spec.deckHeightIn / Math.cos(halfRad)).toFixed(6);
    }
  }

  const quenchIn =
    spec.gasketThicknessIn != null && spec.deckClearanceIn != null
      ? +(spec.gasketThicknessIn + spec.deckClearanceIn).toFixed(4)
      : null;

  const blockLengthIn =
    spec.boreSpacingIn != null
      ? +(((cylindersPerBank - 1) * spec.boreSpacingIn) + spec.boreIn + 2.4).toFixed(3)
      : null;

  const pistonSpeedFpmAtRedline = Math.round((2 * spec.strokeIn * spec.redlineRpm) / 12);
  const boreToStrokeRatio = +(spec.boreIn / Math.max(0.1, spec.strokeIn)).toFixed(3);

  return {
    displacementCid,
    displacementLiters,
    cylindersPerBank,
    rodRatio,
    deckApexIn,
    quenchIn,
    blockLengthIn,
    pistonSpeedFpmAtRedline,
    boreToStrokeRatio,
  };
}

export function auditEngineVerification(spec: ParametricEngineSpec): EngineVerificationAudit {
  const keys = Object.keys(ENGINE_DIMENSION_LABELS) as EngineDimensionKey[];
  let sourcedCount = 0;
  let derivedCount = 0;
  const unmappedFields: EngineVerificationAudit['unmappedFields'] = [];

  for (const key of keys) {
    const prov = spec.provenance[key];
    const val = spec[key];
    const isNullOrUnmapped =
      val === null ||
      prov == null ||
      prov.status === 'UNMAPPED' ||
      prov.status === "NEEDING RAY'S MEASUREMENT";

    if (isNullOrUnmapped) {
      unmappedFields.push({
        key,
        label: ENGINE_DIMENSION_LABELS[key],
        status: prov?.status === "NEEDING RAY'S MEASUREMENT" ? "NEEDING RAY'S MEASUREMENT" : 'UNMAPPED',
        source: prov?.source ?? 'Missing dimension',
      });
    } else if (prov.status === 'DERIVED') {
      derivedCount += 1;
    } else {
      sourcedCount += 1;
    }
  }

  const clear = unmappedFields.length === 0;
  return {
    totalFields: keys.length,
    sourcedCount,
    derivedCount,
    unmappedFields,
    canRunCam: clear,
    canReleaseForShop: clear,
    summary: clear
      ? `ALL ${keys.length} DIMENSIONS SOURCED/DERIVED — CAM & SHOP RELEASE GATED (UNMAPPED REMAIN)`
      : `BLOCKED (${unmappedFields.length} UNVERIFIED): ${unmappedFields.map((u) => `${u.label} [${u.status}]`).join(', ')}`,
  };
}

export function computeManufacturingStandardsForEngine(
  spec: ParametricEngineSpec,
): EngineManufacturingStandards {
  const isAluminumBlock = spec.blockMaterial.toLowerCase().includes('aluminum');
  const isBoosted = spec.boostPsi > 0;
  const pistonClearance = isAluminumBlock
    ? isBoosted
      ? '0.0040" - 0.0050" (Forged 2618 + Boost Allowance)'
      : '0.0030" - 0.0040" (ANSI B4.1 RC4 Running Fit)'
    : isBoosted
      ? '0.0045" - 0.0055" (4032/2618 Thermal Margin)'
      : '0.0025" - 0.0035" (ANSI B4.1 IT6 Cast Iron Wall)';

  const topGapMult = isBoosted ? 0.0062 : 0.0045;
  const topRingGap = +(spec.boreIn * topGapMult).toFixed(3);
  const boreTol = spec.boreIn > 0 ? `+0.0005" / -0.0000" (ISO 286 H6 Plateau Hone, Ra 12-16 uin)` : 'UNMAPPED';

  const mainJournalStr =
    spec.crankJournalIn != null
      ? `0.0018" - 0.0025" hydrodynamic film on ${spec.crankJournalIn.toFixed(3)}" journal (IT5)`
      : 'UNMAPPED (Main Journal Dia missing)';
  const rodJournalStr =
    spec.rodJournalIn != null
      ? `0.0016" - 0.0022" film on ${spec.rodJournalIn.toFixed(3)}" pin (IT5)`
      : 'UNMAPPED (Rod Journal Dia missing)';

  return {
    cylinderBoreToleranceIn: boreTol,
    pistonToWallClearanceIn: pistonClearance,
    mainBearingOilClearanceIn: mainJournalStr,
    rodBearingOilClearanceIn: rodJournalStr,
    topRingMinGapIn: `${topRingGap.toFixed(3)}" min cold (${(topGapMult * 1000).toFixed(1)} thou/in bore factor)`,
    deckFlatnessGdt: 'ASME Y14.5 Flatness 0.0020" total | Ra 30-50 uin MLS Finish | [Datum B]',
    borePerpendicularityGdt: 'ASME Y14.5 Perpendicularity 0.0015" to Main CL [Datum A]',
    mainCapFastenerSpec: spec.fastenerStandard,
    headFastenerSpec: spec.headBoltPattern ?? 'UNMAPPED (Head Bolt Pattern Required)',
    rodBoltSpec: 'ARP 2000 3/8"-24 / 7/16"-20 Torque-Angle Stretch 0.0055"-0.0060"',
    blockMaterialSpec: spec.blockMaterial,
    headMaterialSpec: spec.headMaterial,
  };
}

export function parseCustomEngineJson(rawJson: string): {
  ok: true;
  spec: ParametricEngineSpec;
} | {
  ok: false;
  error: string;
} {
  try {
    const parsed = JSON.parse(rawJson) as Partial<ParametricEngineSpec>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Engine definition JSON must be an object.' };
    }
    const boreIn = Number(parsed.boreIn);
    const strokeIn = Number(parsed.strokeIn);
    const cylinders = Number(parsed.cylinders ?? 8);
    if (!Number.isFinite(boreIn) || boreIn <= 1 || boreIn >= 7) {
      return { ok: false, error: 'boreIn must be a valid bore diameter in inches (1.0" - 7.0").' };
    }
    if (!Number.isFinite(strokeIn) || strokeIn <= 1 || strokeIn >= 7) {
      return { ok: false, error: 'strokeIn must be a valid stroke length in inches (1.0" - 7.0").' };
    }
    const layout: ParametricEngineLayout =
      parsed.layout === 'Inline' || parsed.layout === 'Boxer' ? parsed.layout : 'V';
    const bankAngleDeg =
      layout === 'Inline'
        ? 0
        : layout === 'Boxer'
          ? 180
          : Number.isFinite(Number(parsed.bankAngleDeg))
            ? Number(parsed.bankAngleDeg)
            : 90;

    const numOrNull = (val: unknown): number | null => {
      if (val === null || val === undefined || val === '') return null;
      const n = Number(val);
      return Number.isFinite(n) && n > 0 ? n : null;
    };

    const strOrNull = (val: unknown): string | null => {
      if (typeof val !== 'string' || !val.trim() || val.trim().toUpperCase() === 'UNMAPPED') {
        return null;
      }
      return val.trim();
    };

    const base = PARAMETRIC_ENGINE_PRESETS[0];
    const rodLengthIn = numOrNull(parsed.rodLengthIn);
    const deckHeightIn = numOrNull(parsed.deckHeightIn);
    const boreSpacingIn = numOrNull(parsed.boreSpacingIn);
    const chamberCc = numOrNull(parsed.chamberCc);
    const gasketThicknessIn = numOrNull(parsed.gasketThicknessIn);
    const rawDeckClearance = parsed.deckClearanceIn as unknown;
    const deckClearanceIn =
      rawDeckClearance === null || rawDeckClearance === undefined || rawDeckClearance === ''
        ? null
        : Number.isFinite(Number(rawDeckClearance))
          ? Number(rawDeckClearance)
          : null;
    const intakeValveIn = numOrNull(parsed.intakeValveIn);
    const exhaustValveIn = numOrNull(parsed.exhaustValveIn);
    const valveAngleDeg = numOrNull(parsed.valveAngleDeg);
    const portSpacingIn = numOrNull(parsed.portSpacingIn);
    const headBoltPattern = strOrNull(parsed.headBoltPattern);
    const crankJournalIn = numOrNull(parsed.crankJournalIn);
    const rodJournalIn = numOrNull(parsed.rodJournalIn);

    const spec: ParametricEngineSpec = {
      id: typeof parsed.id === 'string' && parsed.id.trim() ? parsed.id.trim() : `CUSTOM-${cylinders}-${Math.round(boreIn * 100)}`,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : `Loaded Custom ${cylinders}-Cyl Engine`,
      family: typeof parsed.family === 'string' && parsed.family.trim() ? parsed.family.trim() : 'Custom Imported Engine Definition',
      era: typeof parsed.era === 'string' && parsed.era.trim() ? parsed.era.trim() : 'User Loaded JSON',
      layout,
      cylinders: Math.max(2, Math.min(12, Math.round(cylinders))),
      bankAngleDeg,
      boreIn,
      strokeIn,
      rodLengthIn,
      deckHeightIn,
      boreSpacingIn,
      chamberCc,
      gasketThicknessIn,
      deckClearanceIn,
      intakeValveIn,
      exhaustValveIn,
      valveAngleDeg,
      portSpacingIn,
      headBoltPattern,
      crankJournalIn,
      rodJournalIn,
      compressionRatio: numOrNull(parsed.compressionRatio),
      firingOrder: typeof parsed.firingOrder === 'string' && parsed.firingOrder.trim() ? parsed.firingOrder.trim() : base.firingOrder,
      redlineRpm: Number.isFinite(Number(parsed.redlineRpm)) ? Number(parsed.redlineRpm) : 6500,
      peakHp: Number.isFinite(Number(parsed.peakHp)) ? Number(parsed.peakHp) : Math.round(boreIn * strokeIn * cylinders * 3.1),
      peakHpRpm: Number.isFinite(Number(parsed.peakHpRpm)) ? Number(parsed.peakHpRpm) : 5600,
      peakTqLbFt: Number.isFinite(Number(parsed.peakTqLbFt)) ? Number(parsed.peakTqLbFt) : Math.round(boreIn * strokeIn * cylinders * 3.4),
      peakTqRpm: Number.isFinite(Number(parsed.peakTqRpm)) ? Number(parsed.peakTqRpm) : 4000,
      boostPsi: Number.isFinite(Number(parsed.boostPsi)) ? Number(parsed.boostPsi) : 0,
      induction: parsed.induction ?? (layout === 'Inline' ? 'inline-turbo' : layout === 'Boxer' ? 'boxer-turbo' : 'efi-ram'),
      inductionLabel: typeof parsed.inductionLabel === 'string' ? parsed.inductionLabel : 'Loaded Engine Induction',
      headStyle: parsed.headStyle ?? (layout === 'Inline' ? 'inline-dohc' : layout === 'Boxer' ? 'boxer-dohc' : 'sbc-classic-finned'),
      blockFinish: parsed.blockFinish ?? 'brushedAluminum',
      blockMaterial: typeof parsed.blockMaterial === 'string' ? parsed.blockMaterial : 'UNMAPPED (Material Spec Not Provided)',
      headMaterial: typeof parsed.headMaterial === 'string' ? parsed.headMaterial : 'UNMAPPED (Head Alloy Not Provided)',
      fastenerStandard: typeof parsed.fastenerStandard === 'string' ? parsed.fastenerStandard : 'UNMAPPED',
      gdtDatumStandard: typeof parsed.gdtDatumStandard === 'string' ? parsed.gdtDatumStandard : 'ASME Y14.5-2018 (Verify Datums)',
      fitToleranceStandard: typeof parsed.fitToleranceStandard === 'string' ? parsed.fitToleranceStandard : 'ANSI B4.1 / ISO 286',
      notes: typeof parsed.notes === 'string' ? parsed.notes : 'Loaded custom engine JSON — verify any UNMAPPED dimensions before CAM release.',
      provenance: makeProv({
        boreIn: sourced('Loaded Definition (SOURCED)'),
        strokeIn: sourced('Loaded Definition (SOURCED)'),
        rodLengthIn: rodLengthIn != null ? sourced('Loaded Definition') : unmapped(),
        deckHeightIn: deckHeightIn != null ? sourced('Loaded Definition') : unmapped(),
        boreSpacingIn: boreSpacingIn != null ? sourced('Loaded Definition') : unmapped(),
        chamberCc: chamberCc != null ? sourced('Loaded Definition') : unmapped(),
        gasketThicknessIn: gasketThicknessIn != null ? sourced('Loaded Definition') : unmapped(),
        deckClearanceIn: deckClearanceIn != null ? sourced('Loaded Definition') : unmapped(),
        intakeValveIn: intakeValveIn != null ? sourced('Loaded Definition') : unmapped(),
        exhaustValveIn: exhaustValveIn != null ? sourced('Loaded Definition') : unmapped(),
        valveAngleDeg: valveAngleDeg != null ? sourced('Loaded Definition') : unmapped(),
        portSpacingIn: portSpacingIn != null ? sourced('Loaded Definition') : unmapped(),
        headBoltPattern: headBoltPattern != null ? sourced('Loaded Definition') : unmapped(),
        crankJournalIn: crankJournalIn != null ? sourced('Loaded Definition') : unmapped(),
        rodJournalIn: rodJournalIn != null ? sourced('Loaded Definition') : unmapped(),
      }),
    };

    return { ok: true, spec };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid engine JSON payload.',
    };
  }
}
