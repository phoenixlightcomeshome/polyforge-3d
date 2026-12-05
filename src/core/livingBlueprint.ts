// src/core/livingBlueprint.ts
import {
  SBC_350_VERIFIED_BASELINE,
  type ProvenanceTag,
  type SourcedSpec,
  conceptSpec,
  derivedSpec,
} from './invariants';

export interface EngineTwinParams {
  boreIn: number;
  strokeIn: number;
  intakeRunnerLengthIn: number;
  camDurationDeg: number;
  compressionRatio: number;
  coolantFlowGpm: number;
  rpm: number;
  throttlePct: number;
}

export interface DynoPoint {
  rpm: number;
  hp: number;
  torqueLbFt: number;
  volumetricEfficiency: number;
  bearingTempC: number;
}

export interface LivingBlueprintSnapshot {
  params: EngineTwinParams;
  displacementCuIn: number;
  dynoCurve: DynoPoint[];
  peakHp: number;
  peakTorqueLbFt: number;
  deltaFromBaselineHp: number;
  deltaFromBaselineTq: number;
  bandHarmonyIndex: number;
  derivedSpecs: SourcedSpec<number>[];
  modeledSpecs: SourcedSpec<number>[];
  paramProvenance: Record<keyof EngineTwinParams, ProvenanceTag>;
  modelScopeNote: string;
  bomUpdates: Array<{
    partId: string;
    dimensionLabel: string;
    specStatus: 'VERIFIED' | 'ESTIMATED' | 'UNMAPPED';
    provenance: ProvenanceTag;
  }>;
}

const BASELINE_BORE_IN = SBC_350_VERIFIED_BASELINE.specs.bore.value!;
const BASELINE_STROKE_IN = SBC_350_VERIFIED_BASELINE.specs.stroke.value!;
const BASELINE_RUNNER_IN = 11.5;
const BASELINE_CAM_DEG = 224;
const BASELINE_CR = 10.2;
const BASELINE_TUNED_RPM = 5200;

const BASELINE_DISPLACEMENT_EXACT =
  Math.PI * Math.pow(BASELINE_BORE_IN / 2, 2) * BASELINE_STROKE_IN * 8;

const DYNO_RPM_GRID = Array.from({ length: (6500 - 1500) / 250 + 1 }, (_, idx) => 1500 + idx * 250);

export const BASELINE_TWIN_PARAMS: EngineTwinParams = {
  boreIn: BASELINE_BORE_IN,
  strokeIn: BASELINE_STROKE_IN,
  intakeRunnerLengthIn: BASELINE_RUNNER_IN,
  camDurationDeg: BASELINE_CAM_DEG,
  compressionRatio: BASELINE_CR,
  coolantFlowGpm: 38,
  rpm: 2800,
  throttlePct: 45,
};

export const BASELINE_TWIN_PROVENANCE: Readonly<Record<keyof EngineTwinParams, ProvenanceTag>> =
  Object.freeze({
    boreIn: 'SOURCED',
    strokeIn: 'SOURCED',
    intakeRunnerLengthIn: 'CONCEPT',
    camDurationDeg: 'CONCEPT',
    compressionRatio: 'CONCEPT',
    coolantFlowGpm: 'CONCEPT',
    rpm: 'CONCEPT',
    throttlePct: 'CONCEPT',
  });

function computeRawTorqueShape(
  rpm: number,
  tunedRpm: number,
  camDurationDeg: number
): { shape: number; ve: number } {
  const camRatio = camDurationDeg / BASELINE_CAM_DEG;
  const midCenter = 4000 + (tunedRpm - BASELINE_TUNED_RPM) * 0.18;
  const chokeRpm = 6260.5 + (tunedRpm - BASELINE_TUNED_RPM) * 0.55;

  const mid = Math.exp(-0.5 * Math.pow((rpm - midCenter) / 1800, 2));
  const wave = Math.exp(-Math.pow((rpm - tunedRpm) / 1400, 2));
  const choke = 1 / (1 + Math.exp((rpm - chokeRpm) / 400));
  const camFlowBonus = 1 + (camRatio - 1) * 0.08;

  const shape =
    (0.62 + 0.38 * mid) *
    (0.93 + 0.07 * wave) *
    (0.75 + 0.25 * choke) *
    camFlowBonus;
  const ve = Math.min(1.08, (0.72 + 0.24 * mid + 0.08 * wave) * (0.82 + 0.18 * choke));

  return { shape, ve };
}

const BASELINE_PEAK_SHAPE = DYNO_RPM_GRID.reduce(
  (maxVal, rpm) => Math.max(maxVal, computeRawTorqueShape(rpm, BASELINE_TUNED_RPM, BASELINE_CAM_DEG).shape),
  0
);

function normalizeZero(n: number): number {
  return n === 0 ? 0 : n;
}

export function solveLivingBlueprint(params: EngineTwinParams): LivingBlueprintSnapshot {
  const cylinders = 8;
  const safeBore = Math.max(1.0, params.boreIn);
  const safeStroke = Math.max(1.0, params.strokeIn);
  const safeRunner = Math.max(4.0, params.intakeRunnerLengthIn);
  const safeCam = Math.max(160, params.camDurationDeg);
  const safeFlow = Math.max(0, params.coolantFlowGpm);
  const safeThrottle = Math.min(100, Math.max(0, params.throttlePct));

  const radius = safeBore / 2;
  const displacementExact = Math.PI * radius * radius * safeStroke * cylinders;
  const displacementCuIn = Number(displacementExact.toFixed(2));

  const dispRatio = displacementExact / BASELINE_DISPLACEMENT_EXACT;
  const crBonus = Math.max(0.5, 1 + (params.compressionRatio - BASELINE_CR) * 0.028);

  const rawTunedRpm =
    BASELINE_TUNED_RPM * (BASELINE_RUNNER_IN / safeRunner) * (safeCam / BASELINE_CAM_DEG);
  const tunedRpm = Math.min(8200, Math.max(2200, rawTunedRpm));

  const baselineHp = SBC_350_VERIFIED_BASELINE.specs.peakHorsepower.value!;
  const baselineTq = SBC_350_VERIFIED_BASELINE.specs.peakTorque.value!;

  const dynoCurve: DynoPoint[] = [];
  let peakHp = 0;
  let peakTorqueLbFt = 0;

  for (const rpm of DYNO_RPM_GRID) {
    const { shape, ve } = computeRawTorqueShape(rpm, tunedRpm, safeCam);
    const tq = baselineTq * dispRatio * crBonus * (shape / BASELINE_PEAK_SHAPE);
    const hp = (tq * rpm) / 5252;
    const bearingTempC =
      78 + (rpm / 6500) * 34 + (safeThrottle / 100) * 14 - Math.min(12, safeFlow * 0.2);

    if (hp > peakHp) peakHp = hp;
    if (tq > peakTorqueLbFt) peakTorqueLbFt = tq;

    dynoCurve.push({
      rpm,
      hp: Number(hp.toFixed(1)),
      torqueLbFt: Number(tq.toFixed(1)),
      volumetricEfficiency: Number(ve.toFixed(3)),
      bearingTempC: Number(bearingTempC.toFixed(1)),
    });
  }

  const currentResonance = Math.exp(-Math.pow((params.rpm - tunedRpm) / 1600, 2));
  const thermalMargin = safeFlow >= 30 ? 1 : safeFlow / 30;
  const bandHarmonyIndex = Math.round(Math.min(100, currentResonance * thermalMargin * 100));

  const roundedPeakHp = Number(peakHp.toFixed(1));
  const roundedPeakTq = Number(peakTorqueLbFt.toFixed(1));
  const deltaFromBaselineHp = normalizeZero(Number((roundedPeakHp - baselineHp).toFixed(1)));
  const deltaFromBaselineTq = normalizeZero(Number((roundedPeakTq - baselineTq).toFixed(1)));

  const boreIsBaseline = params.boreIn === BASELINE_BORE_IN;
  const strokeIsBaseline = params.strokeIn === BASELINE_STROKE_IN;

  return {
    params,
    displacementCuIn,
    dynoCurve,
    peakHp: roundedPeakHp,
    peakTorqueLbFt: roundedPeakTq,
    deltaFromBaselineHp,
    deltaFromBaselineTq,
    bandHarmonyIndex,
    derivedSpecs: [
      derivedSpec(
        'twin.displacement',
        'Twin Computed Displacement',
        displacementCuIn,
        'cu in',
        'Parametric Twin Geometry Solver (derived from bore x stroke)',
        '01_BLOCK_SHORT_ASSEMBLY'
      ),
    ],
    modeledSpecs: [
      conceptSpec(
        'twin.peakHp',
        'Twin Modeled Peak Horsepower (Reduced-Order)',
        roundedPeakHp,
        'hp',
        'Reduced-order parametric curve anchored to SBC 350 baseline (NOT 1D GT-Power)',
        '11_DYNO_PERFORMANCE'
      ),
      conceptSpec(
        'twin.peakTq',
        'Twin Modeled Peak Torque (Reduced-Order)',
        roundedPeakTq,
        'lb-ft',
        'Reduced-order parametric curve anchored to SBC 350 baseline (NOT 1D GT-Power)',
        '11_DYNO_PERFORMANCE'
      ),
    ],
    paramProvenance: {
      boreIn: boreIsBaseline ? 'SOURCED' : 'CONCEPT',
      strokeIn: strokeIsBaseline ? 'SOURCED' : 'CONCEPT',
      intakeRunnerLengthIn: 'CONCEPT',
      camDurationDeg: 'CONCEPT',
      compressionRatio: 'CONCEPT',
      coolantFlowGpm: 'CONCEPT',
      rpm: 'CONCEPT',
      throttlePct: 'CONCEPT',
    },
    modelScopeNote:
      'Reduced-order parametric model anchored to locked SBC 350 baseline (385 hp / 414 lb-ft). NOT 1D GT-Power / 3D FEA.',
    bomUpdates: [
      {
        partId: 'PISTON-SET-08',
        dimensionLabel: `Ø ${safeBore.toFixed(3)}" Bore Forged Set`,
        specStatus: boreIsBaseline ? 'VERIFIED' : 'ESTIMATED',
        provenance: boreIsBaseline ? 'SOURCED' : 'CONCEPT',
      },
      {
        partId: 'CRANK-8BOLT',
        dimensionLabel: `${safeStroke.toFixed(3)}" Stroke Crankshaft`,
        specStatus: strokeIsBaseline ? 'VERIFIED' : 'ESTIMATED',
        provenance: strokeIsBaseline ? 'SOURCED' : 'CONCEPT',
      },
      {
        partId: 'INTAKE-MANIFOLD',
        dimensionLabel: `${safeRunner.toFixed(1)}" Tuned Runners`,
        specStatus: 'ESTIMATED',
        provenance: 'CONCEPT',
      },
    ],
  };
}
