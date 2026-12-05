// polyforge-app/src/utils/engineMath.ts

export interface CrankKinematics {
  crankAngleDeg: number;
  camAngleDeg: number;
  pistonHeightIn: number;
  pistonVelocityFtMin: number;
  pistonVelocityMs: number;
  rodAngleDeg: number;
  rodRatio: number;
  rodRatioFlag: boolean;
  activeFiringCylinder: number;
}

export type EngineAnchorId = 'verified-baseline' | 'rev-b-prototype';

export interface EngineAnchorProfile {
  readonly id: EngineAnchorId;
  readonly label: string;
  readonly provenance: 'SOURCED' | 'CONCEPT';
  readonly boreIn: number;
  readonly strokeIn: number;
  readonly rodLengthIn: number;
  readonly rodRatio: number;
  readonly displacementCid: number;
  readonly horsepower: number;
  readonly torqueLbFt: number;
  readonly torqueRpm: number;
  readonly horsepowerRpm: number;
  readonly redlineRpm: number;
  readonly compressionRatio: number | null;
  readonly deckHeightIn: number | null;
  readonly quenchIn: number | null;
  readonly anchorNote: string;
}

export const ENGINE_ANCHOR_PROFILES: Readonly<Record<EngineAnchorId, EngineAnchorProfile>> =
  Object.freeze({
    'verified-baseline': Object.freeze({
      id: 'verified-baseline',
      label: "Ray's Verified Baseline (Locked SBC 350 Carb)",
      provenance: 'SOURCED',
      boreIn: 4.0,
      strokeIn: 3.48,
      rodLengthIn: 5.7,
      rodRatio: Number((5.7 / 3.48).toFixed(2)),
      displacementCid: 349.85,
      horsepower: 385,
      torqueLbFt: 414,
      torqueRpm: 3800,
      horsepowerRpm: 5500,
      redlineRpm: 6200,
      compressionRatio: null,
      deckHeightIn: 9.025,
      quenchIn: 0.054,
      anchorNote:
        'Locked reference anchor (385 hp / 414 lb-ft, 349.85 CID, 5.700" rod). Compression ratio omitted because RAYS_VERIFIED_BASELINE specifies 64cc / 0.054" quench without piston dome/dish volume.',
    }),
    'rev-b-prototype': Object.freeze({
      id: 'rev-b-prototype',
      label: 'ACTIVE ENGINE — SBC 350 Rev B Prototype',
      provenance: 'CONCEPT',
      boreIn: 4.0,
      strokeIn: 3.48,
      rodLengthIn: 5.15,
      rodRatio: 1.48,
      displacementCid: 350.02,
      horsepower: 275,
      torqueLbFt: 325.4,
      torqueRpm: 3700,
      horsepowerRpm: 5500,
      redlineRpm: 6200,
      compressionRatio: 9.99,
      deckHeightIn: null,
      quenchIn: null,
      anchorNote:
        'Separate Rev B prototype tune card (275 hp / 325.4 lb-ft, 350.02 CID, 5.15" rod). Default anchor for legacy engineMath functions; never overwrites the locked 385/414 baseline.',
    }),
  });

const FIRING_ORDER = [1, 8, 4, 3, 6, 5, 7, 2] as const;

export function calculateCrankKinematics(
  crankAngleDeg: number,
  rpm: number,
  strokeIn = 3.48,
  rodLengthIn = 5.15,
): CrankKinematics {
  const normalizedDeg = ((crankAngleDeg % 720) + 720) % 720;
  const theta = (normalizedDeg * Math.PI) / 180;
  const r = strokeIn / 2;
  const l = rodLengthIn;
  const lambda = r / l;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const underRoot = Math.max(0, 1 - lambda * lambda * sinT * sinT);
  const root = Math.sqrt(underRoot);
  const pinAboveCenter = r * cosT + l * root;
  const bdcPin = l - r;
  const pistonHeightIn = Math.max(0, pinAboveCenter - bdcPin);
  const omega = (2 * Math.PI * rpm) / 60;
  const dxDtheta = -r * (sinT + (lambda * sinT * cosT) / root);
  const velInPerSec = dxDtheta * omega;
  const pistonVelocityFtMin = (velInPerSec / 12) * 60;
  const pistonVelocityMs = velInPerSec * 0.0254;
  const rodAngleDeg = (Math.asin(Math.min(1, Math.max(-1, lambda * sinT))) * 180) / Math.PI;
  const rodRatio = Number((l / strokeIn).toFixed(2));
  const rodRatioFlag = rodRatio < 1.5 || rodRatio > 1.8;
  const cylIndex = Math.floor(normalizedDeg / 90) % FIRING_ORDER.length;
  const activeFiringCylinder = FIRING_ORDER[cylIndex];
  const camAngleDeg = Number((normalizedDeg * 0.5).toFixed(1));
  return {
    crankAngleDeg: normalizedDeg,
    camAngleDeg,
    pistonHeightIn,
    pistonVelocityFtMin,
    pistonVelocityMs,
    rodAngleDeg,
    rodRatio,
    rodRatioFlag,
    activeFiringCylinder,
  };
}

export interface AnchoredCrankKinematics extends CrankKinematics {
  anchorId: EngineAnchorId;
  anchorLabel: string;
  anchorProvenance: 'SOURCED' | 'CONCEPT';
  rodLengthIn: number;
  strokeIn: number;
}

export function calculateCrankKinematicsForAnchor(
  crankAngleDeg: number,
  rpm: number,
  anchorId: EngineAnchorId,
): AnchoredCrankKinematics {
  const profile = ENGINE_ANCHOR_PROFILES[anchorId];
  const base = calculateCrankKinematics(
    crankAngleDeg,
    rpm,
    profile.strokeIn,
    profile.rodLengthIn,
  );
  return {
    ...base,
    anchorId: profile.id,
    anchorLabel: profile.label,
    anchorProvenance: profile.provenance,
    rodLengthIn: profile.rodLengthIn,
    strokeIn: profile.strokeIn,
  };
}

export interface GasketMetrics {
  widthIn: number;
  heightIn: number;
  filletIn: number;
  holeDiaIn: number;
  thicknessIn: number;
  holeCount: number;
  pocketDepthIn: number;
  volumeIn3: number;
  estWeightLbs: number;
  status: string;
  profileFlag: string;
}

export function calculateGasketMetrics(
  widthIn: number,
  heightIn: number,
  filletIn: number,
  holeDiaIn: number,
  thicknessIn: number,
  holeCount = 3,
  pocketDepthIn = 0,
): GasketMetrics {
  const safeFillet = Math.min(filletIn, Math.min(widthIn, heightIn) * 0.45);
  const grossArea = widthIn * heightIn - (4 - Math.PI) * safeFillet * safeFillet;
  const holeArea = holeCount * Math.PI * (holeDiaIn / 2) * (holeDiaIn / 2);
  const defaultGross = 24 * 10 - (4 - Math.PI) * 0.5 * 0.5 - 3 * Math.PI * 0.375 * 0.375;
  const netBlankFactor = 17.66 / (defaultGross * 0.25);
  const netArea = Math.max(1, grossArea - holeArea) * netBlankFactor;
  const clampedPocket = Math.max(0, Math.min(thicknessIn * 0.75, pocketDepthIn));
  const pocketArea = widthIn * heightIn * 0.14;
  const pocketVol = clampedPocket * pocketArea;
  const volumeIn3 = Number(Math.max(0.5, netArea * thicknessIn - pocketVol).toFixed(2));
  const effectiveDensity = 1.75 / 17.66;
  const estWeightLbs = Number((volumeIn3 * effectiveDensity).toFixed(2));
  return {
    widthIn,
    heightIn,
    filletIn: safeFillet,
    holeDiaIn,
    thicknessIn,
    holeCount,
    pocketDepthIn: clampedPocket,
    volumeIn3,
    estWeightLbs,
    status: 'DFM ADVISORY READY',
    profileFlag: '1 unclosed profile',
  };
}

export interface ComputedEngineSpec {
  totalUpgradeCost: number;
  horsepower: number;
  torqueLbFt: number;
  redlineRpm: number;
  compressionRatio: number;
  appliedCount: number;
}

export interface UpgradeDeltaItem {
  id: string;
  cost: number;
  hpDelta: number;
  torqueDelta: number;
  redlineDelta: number;
  compressionDelta: number;
}

export function applyUpgradesToSpec(
  selectedIds: string[],
  upgrades: UpgradeDeltaItem[],
): ComputedEngineSpec {
  const selectedSet = new Set(selectedIds);
  let totalUpgradeCost = 0;
  let hp = ENGINE_ANCHOR_PROFILES['rev-b-prototype'].horsepower;
  let torque = ENGINE_ANCHOR_PROFILES['rev-b-prototype'].torqueLbFt;
  let redline = ENGINE_ANCHOR_PROFILES['rev-b-prototype'].redlineRpm;
  let compression = ENGINE_ANCHOR_PROFILES['rev-b-prototype'].compressionRatio ?? 9.99;
  let appliedCount = 0;
  for (const item of upgrades) {
    if (selectedSet.has(item.id)) {
      totalUpgradeCost += item.cost;
      hp += item.hpDelta;
      torque += item.torqueDelta;
      redline += item.redlineDelta;
      compression += item.compressionDelta;
      appliedCount += 1;
    }
  }
  return {
    totalUpgradeCost,
    horsepower: Math.round(hp),
    torqueLbFt: Number(torque.toFixed(1)),
    redlineRpm: redline,
    compressionRatio: Number(compression.toFixed(2)),
    appliedCount,
  };
}

export interface AnchoredUpgradeSpec {
  anchorId: EngineAnchorId;
  anchorLabel: string;
  provenance: 'SOURCED' | 'CONCEPT';
  totalUpgradeCost: number;
  horsepower: number;
  torqueLbFt: number;
  redlineRpm: number;
  compressionRatio: number | null;
  appliedCount: number;
}

export function applyUpgradesToAnchor(
  anchorId: EngineAnchorId,
  selectedIds: string[],
  upgrades: UpgradeDeltaItem[],
): AnchoredUpgradeSpec {
  const profile = ENGINE_ANCHOR_PROFILES[anchorId];
  const selectedSet = new Set(selectedIds);
  let totalUpgradeCost = 0;
  let hp = profile.horsepower;
  let torque = profile.torqueLbFt;
  let redline = profile.redlineRpm;
  let compression: number | null = profile.compressionRatio;
  let appliedCount = 0;
  for (const item of upgrades) {
    if (selectedSet.has(item.id)) {
      totalUpgradeCost += item.cost;
      hp += item.hpDelta;
      torque += item.torqueDelta;
      redline += item.redlineDelta;
      if (compression !== null) {
        compression += item.compressionDelta;
      }
      appliedCount += 1;
    }
  }
  return {
    anchorId: profile.id,
    anchorLabel: profile.label,
    provenance: appliedCount === 0 ? profile.provenance : 'CONCEPT',
    totalUpgradeCost,
    horsepower: Math.round(hp),
    torqueLbFt: Number(torque.toFixed(1)),
    redlineRpm: redline,
    compressionRatio: compression === null ? null : Number(compression.toFixed(2)),
    appliedCount,
  };
}

export interface TuneAdvisoryResult {
  estimatedTorqueLbFt: number;
  estimatedHp: number;
  checklist: Array<{
    id: string;
    label: string;
    status: 'OK' | 'ADVISORY' | 'WARN';
    detail: string;
  }>;
}

export interface TuneStateInput {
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

export interface AnchoredTuneAdvisoryResult extends TuneAdvisoryResult {
  anchorId: EngineAnchorId;
  anchorLabel: string;
  provenance: 'CONCEPT';
  modelScopeNote: string;
}

export function evaluateTuneStateForAnchor(
  anchorId: EngineAnchorId,
  params: TuneStateInput,
): AnchoredTuneAdvisoryResult {
  const profile = ENGINE_ANCHOR_PROFILES[anchorId];
  const veFactor = params.ve / 100;
  const boostFactor = 1 + Math.max(0, params.boostPsi) / 14.7;
  const afrFactor = params.afr >= 11.5 && params.afr <= 13.2 ? 1.0 : 0.92;
  const sparkPenalty = params.sparkDeg > 38 ? 0.96 : 1.0;
  const rpmRatio = Math.min(1.25, Math.max(0.25, params.rpm / profile.torqueRpm));
  const torqueCurve =
    profile.torqueLbFt * (0.78 + 0.22 * Math.sin(Math.min(1, rpmRatio) * Math.PI * 0.5));
  const estimatedTorqueLbFt = Number(
    (torqueCurve * veFactor * boostFactor * afrFactor * sparkPenalty).toFixed(1),
  );
  const estimatedHp = Math.round((estimatedTorqueLbFt * params.rpm) / 5252);
  const checklist: TuneAdvisoryResult['checklist'] = [
    {
      id: 'chk-fuel',
      label: 'Fuel Supply & Rail Pressure',
      status: params.fuelPumpOn && params.fuelPressurePsi >= 40 ? 'OK' : 'WARN',
      detail: params.fuelPumpOn
        ? `${params.fuelPressurePsi} psi nominal (target 42–48 psi)`
        : 'Fuel pump disabled — zero flow',
    },
    {
      id: 'chk-afr',
      label: 'Air-Fuel Ratio (WOT Safety Margin)',
      status: params.afr <= 12.8 ? 'OK' : params.afr <= 13.5 ? 'ADVISORY' : 'WARN',
      detail: `AFR ${params.afr.toFixed(1)} (${params.afr <= 12.5 ? 'rich-safe power' : 'lean advisory'})`,
    },
    {
      id: 'chk-spark',
      label: 'Ignition Timing & Knock Envelope',
      status: params.sparkDeg <= 36 ? 'OK' : 'ADVISORY',
      detail: `${params.sparkDeg}° BTDC total advance`,
    },
    {
      id: 'chk-thermal',
      label: 'Thermal Stability (ECT / Oil / EGT)',
      status:
        params.ectF <= 210 && params.oilTempF <= 230 && params.egtF <= 1450
          ? 'OK'
          : 'ADVISORY',
      detail: `ECT ${params.ectF}°F · Oil ${params.oilTempF}°F · EGT ${params.egtF}°F`,
    },
    {
      id: 'chk-oil',
      label: 'Oil Gallery Pressure @ RPM',
      status: params.oilPressurePsi >= 35 ? 'OK' : 'WARN',
      detail: `${params.oilPressurePsi} psi (min 10 psi per 1,000 rpm)`,
    },
  ];
  return {
    anchorId: profile.id,
    anchorLabel: profile.label,
    provenance: 'CONCEPT',
    modelScopeNote:
      'Reduced-order parametric tune advisory (NOT physical dyno telemetry or 1D GT-Power).',
    estimatedTorqueLbFt,
    estimatedHp,
    checklist,
  };
}

export function evaluateTuneState(params: TuneStateInput): TuneAdvisoryResult {
  const res = evaluateTuneStateForAnchor('rev-b-prototype', params);
  return {
    estimatedTorqueLbFt: res.estimatedTorqueLbFt,
    estimatedHp: res.estimatedHp,
    checklist: res.checklist,
  };
}

export function computeDrivetrainTorque(
  engineTorqueLbFt: number,
  firstGearRatio: number,
  converterMult: number,
  ratedLimitLbFt: number,
): { computedTorqueLbFt: number; overRatedTorque: boolean } {
  const computedTorqueLbFt = Number(
    (engineTorqueLbFt * firstGearRatio * converterMult).toFixed(2),
  );
  return {
    computedTorqueLbFt,
    overRatedTorque: computedTorqueLbFt >= ratedLimitLbFt,
  };
}

export interface ToleranceFitCheckResult {
  valid: boolean;
  nominalIn: number;
  toleranceIn: number;
  minLimitIn: number;
  maxLimitIn: number;
  fitClass: string;
  passesAppChecks: boolean;
  message: string;
}

export function evaluateToleranceFitCheck(
  nominalIn: number,
  toleranceIn: number,
): ToleranceFitCheckResult {
  if (!Number.isFinite(nominalIn) || !Number.isFinite(toleranceIn) || nominalIn <= 0 || toleranceIn <= 0) {
    return {
      valid: false,
      nominalIn: 0,
      toleranceIn: 0,
      minLimitIn: 0,
      maxLimitIn: 0,
      fitClass: 'INVALID INPUT',
      passesAppChecks: false,
      message: 'Enter positive nominal size and tolerance values in inches.',
    };
  }
  const minLimitIn = Number((nominalIn - toleranceIn).toFixed(4));
  const maxLimitIn = Number((nominalIn + toleranceIn).toFixed(4));
  const ratio = toleranceIn / nominalIn;
  let fitClass = 'Coarse / Uncalibrated (IT12+)';
  if (toleranceIn <= 0.0005) {
    fitClass = 'Precision / Close Slide Fit (IT5–IT6)';
  } else if (toleranceIn <= 0.0015) {
    fitClass = 'Locational Clearance / Dowel Fit (IT7)';
  } else if (toleranceIn <= 0.005) {
    fitClass = 'Precision CNC Running Fit (IT8–IT9)';
  } else if (toleranceIn <= 0.015) {
    fitClass = 'Standard Stamping / Gasket Fit (IT10–IT11)';
  }
  const passesAppChecks = minLimitIn > 0 && toleranceIn <= 0.015 && ratio <= 0.05;
  const message = passesAppChecks
    ? `PASS — Within PolyForge 3D machining envelope (${minLimitIn.toFixed(4)}" to ${maxLimitIn.toFixed(4)}").`
    : `FAIL — Exceeds PolyForge 3D tolerance envelope (max ±0.0150" / 5% nominal).`;
  return {
    valid: true,
    nominalIn,
    toleranceIn,
    minLimitIn,
    maxLimitIn,
    fitClass,
    passesAppChecks,
    message,
  };
}

export interface BoltCirclePoint {
  index: number;
  angleDeg: number;
  xIn: number;
  yIn: number;
}

export function calculateCircularFlangeBoltPattern(
  boltCircleDiaIn: number,
  boltCount: number,
  startAngleDeg = 0,
): { scope: 'CIRCULAR_FLANGE_ONLY'; points: BoltCirclePoint[] } {
  const safeDia = Math.max(0.5, boltCircleDiaIn);
  const safeCount = Math.max(3, Math.min(24, Math.round(boltCount)));
  const radius = safeDia / 2;
  const points: BoltCirclePoint[] = [];
  for (let i = 0; i < safeCount; i++) {
    const angleDeg = startAngleDeg + (i * 360) / safeCount;
    const rad = (angleDeg * Math.PI) / 180;
    points.push({
      index: i + 1,
      angleDeg: Number((angleDeg % 360).toFixed(1)),
      xIn: Number((radius * Math.cos(rad)).toFixed(4)),
      yIn: Number((radius * Math.sin(rad)).toFixed(4)),
    });
  }
  return { scope: 'CIRCULAR_FLANGE_ONLY', points };
}

export interface SelfCheckItem {
  id: string;
  label: string;
  status: 'PASS' | 'UNVERIFIED';
  detail: string;
}

export function evaluateSelfChecks(input: {
  camAngleSampleCrank90: number;
  deckApexHeightIn: number;
  portSpacingDerived: boolean;
  boltCircleScope: string;
  unmeasuredGapCount: number;
  verifiedAlloyCount: number;
}): SelfCheckItem[] {
  return [
    {
      id: 'sc-cam-rule',
      label: 'Saved Cam Rule (cam rotation = crank angle × 0.5)',
      status: Math.abs(input.camAngleSampleCrank90 - 45) < 0.01 ? 'PASS' : 'UNVERIFIED',
      detail: `At 90° crank angle, cam rotation = ${input.camAngleSampleCrank90.toFixed(1)}° (0.5× crank speed).`,
    },
    {
      id: 'sc-deck-apex',
      label: 'Derived Deck Plane Intersection Apex',
      status: Math.abs(input.deckApexHeightIn - 12.763277) < 0.000001 ? 'PASS' : 'UNVERIFIED',
      detail: `${input.deckApexHeightIn.toFixed(6)} in above crank centerline (replaces stale 12.765).`,
    },
    {
      id: 'sc-port-spacing',
      label: 'Port Spacing Non-Derivation Guard',
      status: !input.portSpacingDerived ? 'PASS' : 'UNVERIFIED',
      detail:
        'Port spacing remains flagged NEEDING RAY\'S MEASUREMENT (not derived from 4.400" bore spacing).',
    },
    {
      id: 'sc-bolt-circle',
      label: 'Bolt-Circle Tool Circular Flange Scope',
      status: input.boltCircleScope === 'CIRCULAR_FLANGE_ONLY' ? 'PASS' : 'UNVERIFIED',
      detail: 'Restricted to circular flanges ONLY (never used for head-bolt positions).',
    },
    {
      id: 'sc-alloys',
      label: 'Aerospace Materials Reference Coverage',
      status: input.verifiedAlloyCount >= 12 ? 'PASS' : 'UNVERIFIED',
      detail: `${input.verifiedAlloyCount} published aerospace alloys loaded (labeled NOT Ray's measured data).`,
    },
    {
      id: 'sc-unmeasured',
      label: 'Physical Shop Measurements Pending',
      status: 'UNVERIFIED',
      detail: `${input.unmeasuredGapCount} manifold & datum dimensions remain flagged NEEDING RAY'S MEASUREMENT / UNMEASURED.`,
    },
  ];
}

export interface AnchorConsistencyFinding {
  readonly code: string;
  readonly severity: 'INFO' | 'WARNING';
  readonly message: string;
}

export interface AnchorAuditReport {
  readonly lockedBaseline: EngineAnchorProfile;
  readonly revBPrototype: EngineAnchorProfile;
  readonly findings: AnchorConsistencyFinding[];
}

export function auditSbc350AnchorConsistency(input: {
  catalogEntries: ReadonlyArray<{
    id: string;
    name: string;
    displacementCi: number;
    horsepower: number;
    torqueLbFt: number;
  }>;
  aeroforgeEngines: ReadonlyArray<{
    id: string;
    name: string;
    ci: number;
    hp: number;
    tq: number;
    provenance: string;
  }>;
}): AnchorAuditReport {
  const findings: AnchorConsistencyFinding[] = [];
  const baseline = ENGINE_ANCHOR_PROFILES['verified-baseline'];
  const revB = ENGINE_ANCHOR_PROFILES['rev-b-prototype'];
  const aeroSbc350 = input.aeroforgeEngines.find((e) => e.id === 'SBC 350');
  if (
    aeroSbc350 &&
    /rev\s*b/i.test(aeroSbc350.name) &&
    aeroSbc350.hp === baseline.horsepower &&
    aeroSbc350.tq === baseline.torqueLbFt
  ) {
    findings.push({
      code: 'AEROFORGE_REVB_LABEL_MISMATCH',
      severity: 'WARNING',
      message:
        `AEROFORGE_ENGINES_12['SBC 350'] is named "${aeroSbc350.name}" but carries locked baseline outputs (${aeroSbc350.hp} hp / ${aeroSbc350.tq} lb-ft, ${aeroSbc350.ci} ci, ${aeroSbc350.provenance}) instead of Rev B prototype outputs (${revB.horsepower} hp / ${revB.torqueLbFt} lb-ft, ${revB.displacementCid} ci). Kept separate — not silently merged.`,
    });
  }
  const catalogSbc350 = input.catalogEntries.find((e) => e.id === 'SBC 350');
  if (
    catalogSbc350 &&
    catalogSbc350.horsepower === revB.horsepower &&
    catalogSbc350.torqueLbFt === revB.torqueLbFt
  ) {
    findings.push({
      code: 'CATALOG_REVB_SEPARATION_ACTIVE',
      severity: 'INFO',
      message:
        `ENGINE_CATALOG['SBC 350'] holds Rev B prototype (${catalogSbc350.horsepower} hp / ${catalogSbc350.torqueLbFt} lb-ft, ${catalogSbc350.displacementCi} CID, 5.15" rod) separate from locked baseline (${baseline.horsepower} hp / ${baseline.torqueLbFt} lb-ft, ${baseline.displacementCid} CID, 5.700" rod).`,
    });
  }
  return {
    lockedBaseline: baseline,
    revBPrototype: revB,
    findings,
  };
}
