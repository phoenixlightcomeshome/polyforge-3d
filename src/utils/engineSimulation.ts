export type ProvenanceKind = 'Measured' | 'Sourced' | 'Calculated' | 'Assumed' | 'Illustrative';

export type DynoBaselineId = 'ray-carb' | 'ray-mpfi' | 'rev-b' | 'catalog';

export type FailureFaultMode =
  | 'Nominal'
  | 'Overheating'
  | 'Low Oil Pressure'
  | 'Running Lean';

export interface DynoCurvePoint {
  rpm: number;
  torqueLbFt: number;
  horsepower: number;
  boostPsi: number;
  afr: number;
  egtF: number;
}

export interface DynoCurveResult {
  baselineId: DynoBaselineId;
  title: string;
  peakHp: number;
  peakHpRpm: number;
  peakTorqueLbFt: number;
  peakTorqueRpm: number;
  redlineRpm: number;
  anchorProvenance: ProvenanceKind;
  curveProvenance: ProvenanceKind;
  anchorLabel: string;
  points: DynoCurvePoint[];
  assumptions: string[];
}

export interface DynoCurveOptions {
  baselineId: DynoBaselineId;
  redlineRpm?: number;
  peakHpOverride?: number;
  peakTorqueOverride?: number;
  baseBoostPsi?: number;
  faultMode?: FailureFaultMode;
  customTitle?: string;
}

export const DYNO_MODEL_ASSUMPTIONS: string[] = [
  'Peak HP & TQ anchors use Ray’s verified carb numbers (385 HP / 414 TQ), provisional MPFI (408 HP / 431 TQ), or Rev B + upgrade deltas.',
  'Intermediate torque values follow a smooth volumetric-efficiency bell curve scaled so HP(rpm) = TQ(rpm) × RPM / 5252 matches target peaks.',
  'Live Boost, AFR, and EGT telemetry during a pull are modeled/illustrative dynamic curves — not physical wideband or dyno cell sensor logs.',
];

export function generateModeledDynoCurve(opts: DynoCurveOptions): DynoCurveResult {
  let title = opts.customTitle ?? "Ray's Verified Baseline (Carb)";
  let targetPeakHp = 385;
  let targetPeakTq = 414;
  let peakTqRpm = 3800;
  let peakHpRpm = 5500;
  let redlineRpm = opts.redlineRpm ?? 6200;
  let anchorProvenance: ProvenanceKind = 'Sourced';
  let anchorLabel = 'SOURCED — Ray Verified SBC 350 Baseline (385 HP / 414 TQ)';
  let baseBoost = opts.baseBoostPsi ?? 4.5;

  if (opts.baselineId === 'ray-mpfi') {
    title = "Ray's Provisional MPFI Tune";
    targetPeakHp = 408;
    targetPeakTq = 431;
    peakTqRpm = 3900;
    peakHpRpm = 5600;
    anchorProvenance = 'Calculated';
    anchorLabel = "PROVISIONAL — Gemini's calculation (408 HP / 431 TQ)";
    baseBoost = opts.baseBoostPsi ?? 5.0;
  } else if (opts.baselineId === 'rev-b') {
    title = 'SBC 350 Rev B + Active Upgrades';
    targetPeakHp = opts.peakHpOverride ?? 275;
    targetPeakTq = opts.peakTorqueOverride ?? 325.4;
    peakTqRpm = 3700;
    peakHpRpm = 5500;
    anchorProvenance = opts.peakHpOverride && opts.peakHpOverride !== 275 ? 'Calculated' : 'Sourced';
    anchorLabel = 'Rev B Prototype (275 HP / 325.4 TQ base + selected upgrades)';
    baseBoost = opts.baseBoostPsi ?? 0;
  } else if (opts.baselineId === 'catalog') {
    title = opts.customTitle ?? 'Catalog Engine Curve';
    targetPeakHp = opts.peakHpOverride ?? 385;
    targetPeakTq = opts.peakTorqueOverride ?? 414;
    peakTqRpm = 3900;
    peakHpRpm = 5600;
    anchorProvenance = 'Sourced';
    anchorLabel = 'Catalog reference rating (modeled shape)';
    baseBoost = opts.baseBoostPsi ?? 0;
  }

  const fault = opts.faultMode ?? 'Nominal';
  const faultPowerScale =
    fault === 'Running Lean'
      ? 0.91
      : fault === 'Overheating'
        ? 0.94
        : fault === 'Low Oil Pressure'
          ? 0.96
          : 1.0;

  const effPeakHp = targetPeakHp * faultPowerScale;
  const effPeakTq = targetPeakTq * faultPowerScale;

  // Compute raw shape factors so exact maximums hit target peaks cleanly
  const rpms: number[] = [];
  for (let r = 1500; r <= Math.max(5500, redlineRpm); r += 250) {
    rpms.push(r);
  }

  const rawShape = (rpm: number) => {
    const lowRoll = Math.exp(-Math.pow((rpm - peakTqRpm) / 2600, 2));
    const midLift = Math.exp(-Math.pow((rpm - (peakHpRpm - 350)) / 2100, 2));
    return 0.62 + 0.34 * lowRoll + 0.16 * midLift;
  };

  // Scale torque curve so max TQ hits effPeakTq and max HP aligns closely to effPeakHp
  const rawTqValues = rpms.map((r) => rawShape(r));
  const maxRawTq = Math.max(...rawTqValues);
  const hpFromShape = rpms.map((r, i) => ((rawTqValues[i] / maxRawTq) * effPeakTq * r) / 5252);
  const maxRawHp = Math.max(...hpFromShape);
  const hpTargetGain = effPeakHp / Math.max(1, maxRawHp);

  const points: DynoCurvePoint[] = rpms.map((rpm, idx) => {
    // Smoothly blend torque weighting between torque peak and HP peak regions
    const blend = Math.min(1, Math.max(0, (rpm - peakTqRpm) / Math.max(600, peakHpRpm - peakTqRpm)));
    const scaledShape = rawTqValues[idx] / maxRawTq;
    const torqueLbFt = Number(
      (scaledShape * effPeakTq * (1 - blend + blend * hpTargetGain)).toFixed(1),
    );
    const horsepower = Number(((torqueLbFt * rpm) / 5252).toFixed(1));
    const rpmFrac = Math.min(1, Math.max(0, (rpm - 1500) / Math.max(1000, redlineRpm - 1500)));
    const boostPsi = Number((baseBoost * (0.25 + 0.75 * Math.pow(rpmFrac, 0.75))).toFixed(1));

    let afr = 13.6 - rpmFrac * 1.4; // 13.6 cruise -> 12.2 WOT rich-safe
    if (fault === 'Running Lean') afr += 3.6;
    if (fault === 'Overheating') afr += 0.5;

    let egtF = 1020 + rpmFrac * 365;
    if (fault === 'Running Lean') egtF += 295;
    if (fault === 'Overheating') egtF += 110;

    return {
      rpm,
      torqueLbFt,
      horsepower,
      boostPsi,
      afr: Number(afr.toFixed(1)),
      egtF: Math.round(egtF),
    };
  });

  // Find actual peak points
  let actualPeakHp = 0;
  let actualPeakHpRpm = peakHpRpm;
  let actualPeakTq = 0;
  let actualPeakTqRpm = peakTqRpm;
  for (const pt of points) {
    if (pt.horsepower > actualPeakHp) {
      actualPeakHp = pt.horsepower;
      actualPeakHpRpm = pt.rpm;
    }
    if (pt.torqueLbFt > actualPeakTq) {
      actualPeakTq = pt.torqueLbFt;
      actualPeakTqRpm = pt.rpm;
    }
  }

  return {
    baselineId: opts.baselineId,
    title,
    peakHp: Math.round(actualPeakHp),
    peakHpRpm: actualPeakHpRpm,
    peakTorqueLbFt: Number(actualPeakTq.toFixed(1)),
    peakTorqueRpm: actualPeakTqRpm,
    redlineRpm,
    anchorProvenance,
    curveProvenance: 'Illustrative',
    anchorLabel,
    points,
    assumptions: DYNO_MODEL_ASSUMPTIONS,
  };
}

export function evaluateDynoPullPoint(rpm: number, curve: DynoCurveResult): DynoCurvePoint {
  const pts = curve.points;
  if (pts.length === 0) {
    return { rpm, torqueLbFt: 0, horsepower: 0, boostPsi: 0, afr: 12.5, egtF: 1200 };
  }
  if (rpm <= pts[0].rpm) return pts[0];
  if (rpm >= pts[pts.length - 1].rpm) return pts[pts.length - 1];

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (rpm >= a.rpm && rpm <= b.rpm) {
      const t = (rpm - a.rpm) / Math.max(1, b.rpm - a.rpm);
      return {
        rpm: Math.round(rpm),
        torqueLbFt: Number((a.torqueLbFt + (b.torqueLbFt - a.torqueLbFt) * t).toFixed(1)),
        horsepower: Number((a.horsepower + (b.horsepower - a.horsepower) * t).toFixed(1)),
        boostPsi: Number((a.boostPsi + (b.boostPsi - a.boostPsi) * t).toFixed(1)),
        afr: Number((a.afr + (b.afr - a.afr) * t).toFixed(1)),
        egtF: Math.round(a.egtF + (b.egtF - a.egtF) * t),
      };
    }
  }
  return pts[pts.length - 1];
}

// ============================================================================
// COUPLED WHAT-IF / FAILURE SIMULATION
// ============================================================================

export interface FaultSimulationInput {
  rpm: number;
  loadPct: number;
  baseAfr?: number;
  baseOilPressurePsi?: number;
  baseCoolantF?: number;
  baseEgtF?: number;
}

export interface FaultSimulationOutput {
  faultMode: FailureFaultMode;
  severity: 'NOMINAL' | 'CAUTION' | 'CRITICAL';
  coolantFlowGpm: number;
  coolantF: number;
  ectF: number;
  hotspotTempF: number;
  oilPressurePsi: number;
  oilTempF: number;
  mainBearingTempF: number;
  rodBearingTempF: number;
  camBearingTempF: number;
  afr: number;
  fuelPressurePsi: number;
  egtF: number;
  alerts: {
    coolantRed: boolean;
    oilRed: boolean;
    afrRed: boolean;
    egtRed: boolean;
    bearingRed: boolean;
  };
  diagnosisTitle: string;
  diagnosisDetail: string;
  assumptionsDisclosure: string;
}

export const FAULT_ASSUMPTIONS_DISCLOSURE =
  'ILLUSTRATIVE COUPLED SIMULATION: Coolant flow, bearing viscosity thinning, AFR mixture thermal rise, and EGT spikes are computed from a lumped-parameter thermodynamic model for diagnostics & training — always verify physical engine sensors on the dyno/test stand.';

export function simulateWhatIfFault(
  faultMode: FailureFaultMode,
  input: FaultSimulationInput,
): FaultSimulationOutput {
  const rpm = Math.max(650, Math.min(7000, input.rpm));
  const load = Math.max(10, Math.min(100, input.loadPct)) / 100;
  const rpmNorm = (rpm - 650) / 5550;

  let coolantFlowGpm = Number((12 + rpmNorm * 36).toFixed(1));
  let coolantF = Math.round((input.baseCoolantF ?? 186) + load * 10 + rpmNorm * 4);
  let ectF = Math.round(coolantF + 4 + load * 6);
  let hotspotTempF = Math.round(ectF + 16 + load * 12);
  let oilPressurePsi = Math.round((input.baseOilPressurePsi ?? 42) + rpmNorm * 20 - load * 3);
  let oilTempF = Math.round(196 + load * 22 + rpmNorm * 12);
  let mainBearingTempF = Math.round(oilTempF + 14 + load * 14);
  let rodBearingTempF = Math.round(oilTempF + 18 + load * 18);
  let camBearingTempF = Math.round(oilTempF + 9 + load * 9);
  let afr = Number((input.baseAfr ?? (12.8 - load * 0.7)).toFixed(1));
  let fuelPressurePsi = 45;
  let egtF = Math.round((input.baseEgtF ?? 1160) + load * 220 + rpmNorm * 85);

  let diagnosisTitle = 'Nominal Coupled Cooling, Oiling & Fueling';
  let diagnosisDetail =
    'Water pump flow tracks RPM, oil pressure stays >35 PSI, and AFR remains in rich-safe WOT envelope.';

  if (faultMode === 'Overheating') {
    coolantFlowGpm = Number((coolantFlowGpm * 0.28).toFixed(1)); // stuck thermostat / cavitating pump
    coolantF = Math.round(244 + load * 18 + rpmNorm * 6);
    ectF = Math.round(coolantF + 10);
    hotspotTempF = Math.round(ectF + 26 + load * 14);
    oilTempF = Math.round(oilTempF + 48);
    oilPressurePsi = Math.max(20, Math.round(oilPressurePsi * 0.68)); // viscosity thinning
    mainBearingTempF += 46;
    rodBearingTempF += 52;
    camBearingTempF += 38;
    egtF += 95;
    diagnosisTitle = 'COOLING FAULT: Coolant Flow Restricted / Boiling (>240°F ECT)';
    diagnosisDetail =
      'Reduced coolant GPM spikes cylinder head & hotspot temps, thinning sump oil and pulling oil pressure downward.';
  } else if (faultMode === 'Low Oil Pressure') {
    oilPressurePsi = Math.max(9, Math.round(11 + rpmNorm * 6 - load * 2));
    oilTempF = Math.round(oilTempF + 56 + load * 14);
    mainBearingTempF = Math.round(274 + load * 22);
    rodBearingTempF = Math.round(288 + load * 24);
    camBearingTempF = Math.round(256 + load * 16);
    coolantF += 14;
    ectF += 16;
    hotspotTempF += 18;
    diagnosisTitle = 'OILING FAULT: Gallery Pressure Collapse (<18 PSI)';
    diagnosisDetail =
      'Bypassed oil pump / starved pickup collapses hydrodynamic wedge at main & rod journals, spiking bearing temperatures past 280°F.';
  } else if (faultMode === 'Running Lean') {
    fuelPressurePsi = 24; // weak pump / clogged filter
    afr = Number((15.9 + load * 1.1).toFixed(1));
    egtF = Math.round(1610 + load * 145 + rpmNorm * 40);
    hotspotTempF += 38;
    ectF += 22;
    coolantF += 16;
    rodBearingTempF += 20;
    diagnosisTitle = 'FUEL / AFR FAULT: Lean Mixture & Excessive EGT (>1,600°F)';
    diagnosisDetail =
      'Fuel rail pressure drop leans mixture past 16.0:1 AFR, sharply elevating combustion chamber wall heat and 304SS header temperatures.';
  }

  const alerts = {
    coolantRed: ectF >= 225 || coolantF >= 220,
    oilRed: oilPressurePsi < 24 || oilTempF >= 245,
    afrRed: afr >= 14.6 || fuelPressurePsi < 34,
    egtRed: egtF >= 1500,
    bearingRed: rodBearingTempF >= 255 || mainBearingTempF >= 250,
  };

  const alertCount = Object.values(alerts).filter(Boolean).length;
  const severity: FaultSimulationOutput['severity'] =
    alertCount >= 2 || alerts.oilRed || alerts.coolantRed || alerts.afrRed
      ? 'CRITICAL'
      : alertCount === 1
        ? 'CAUTION'
        : 'NOMINAL';

  return {
    faultMode,
    severity,
    coolantFlowGpm,
    coolantF,
    ectF,
    hotspotTempF,
    oilPressurePsi,
    oilTempF,
    mainBearingTempF,
    rodBearingTempF,
    camBearingTempF,
    afr,
    fuelPressurePsi,
    egtF,
    alerts,
    diagnosisTitle,
    diagnosisDetail,
    assumptionsDisclosure: FAULT_ASSUMPTIONS_DISCLOSURE,
  };
}

// ============================================================================
// PARTS-AND-RELATIONSHIPS GRAPH, RELEASE AUDIT GATE & BOLT-BY-BOLT ASSEMBLY
// ============================================================================

export interface PartRelationshipEdge {
  id: string;
  partName: string;
  partId: string; // matches clickable/highlight partId in 3D bench & ENGINE_PARTS
  attachToId: string | null; // null only for block root datum
  mountInterface: string;
  fasteners: string;
  threadPitch: string;
  torqueFtLb: number;
  clearanceSpec: string;
  provenance: ProvenanceKind;
}

export const ENGINE_RELATIONSHIPS: PartRelationshipEdge[] = [
  {
    id: 'rel-block',
    partName: 'Engine Block (GM-3970010-B) & Rotating Kit',
    partId: 'block',
    attachToId: null,
    mountInterface: 'Primary Datum A (9.025" Deck / Crank Main Centerline)',
    fasteners: '10× Main Cap Studs / 16× Rod Cap Bolts',
    threadPitch: '7/16"-14 UNC (Main) · 3/8"-24 UNF (Rod)',
    torqueFtLb: 70,
    clearanceSpec: '0.0020"–0.0025" main/rod journal oil clearance; 0.015" deck',
    provenance: 'Sourced',
  },
  {
    id: 'rel-heads',
    partName: 'Performer 60909 Camless Cylinder Heads + MLS Gaskets',
    partId: 'camless-heads',
    attachToId: 'block',
    mountInterface: 'Left/Right 90° Deck Faces + Dowel Pins (.039" MLS Gasket)',
    fasteners: '34× Head Bolts (pattern NEEDING RAY\'S MEASUREMENT)',
    threadPitch: '7/16"-14 UNC × 3.00" / 1.75"',
    torqueFtLb: 65,
    clearanceSpec: '0.054" total quench (.039" + .015") · Flatness ≤ 0.002" TIR',
    provenance: 'Sourced',
  },
  {
    id: 'rel-intake',
    partName: 'Weiand #7136 6-71 Blower Manifold & Top Horn',
    partId: 'intake',
    attachToId: 'camless-heads',
    mountInterface: '23° Intake Port Flanges (#7201 1.280"×2.090" Gasket)',
    fasteners: '12× Intake Flange Bolts + 8× Blower Base Studs',
    threadPitch: '3/8"-16 UNC',
    torqueFtLb: 30,
    clearanceSpec: '3.6875" height -> 12.7125" vs 12.763277" apex (Δ 0.0508" GAP)',
    provenance: 'Assumed',
  },
  {
    id: 'rel-headers',
    partName: 'Tubular 4-into-1 Stainless Exhaust Headers',
    partId: 'headers',
    attachToId: 'camless-heads',
    mountInterface: 'Outer Exhaust Port Faces (0.375" Laser Flange)',
    fasteners: '12× Header Flange Bolts w/ Lock Washers',
    threadPitch: '3/8"-16 UNC × 1.00"',
    torqueFtLb: 26,
    clearanceSpec: '1.625" OD primaries · Port centerline NEEDING RAY\'S MEASUREMENT',
    provenance: 'Sourced',
  },
  {
    id: 'rel-pulleys',
    partName: 'Front Timing Cover, 0.5× Cam Sprocket, Damper & Alternator',
    partId: 'pulleys',
    attachToId: 'block',
    mountInterface: 'Front Block Face / Crank Snout / Accessory Pads',
    fasteners: 'Damper Center Bolt + 10× Timing Cover + Bracket Bolts',
    threadPitch: '7/16"-20 UNF (Snout) · 3/8"-16 UNC (Brackets) · 1/4"-20 (Cover)',
    torqueFtLb: 60,
    clearanceSpec: 'Belt plane alignment ≤ 0.015" · Cam sprocket = crank × 0.5',
    provenance: 'Sourced',
  },
  {
    id: 'rel-starter',
    partName: 'High-Torque Mini Starter Motor',
    partId: 'starter',
    attachToId: 'block',
    mountInterface: 'Right Rear Block Pad & 168-Tooth Ring Gear',
    fasteners: '2× Knurled Starter Mounting Bolts',
    threadPitch: '3/8"-16 UNC × 4.33"',
    torqueFtLb: 35,
    clearanceSpec: '0.025"–0.045" pinion tooth backlash',
    provenance: 'Sourced',
  },
  {
    id: 'rel-fan',
    partName: '6-Blade Mechanical Cooling Fan',
    partId: 'fan',
    attachToId: 'pulleys',
    mountInterface: 'Water Pump Pilot Hub',
    fasteners: '4× Hub Flange Bolts',
    threadPitch: '5/16"-24 UNF × 0.75"',
    torqueFtLb: 18,
    clearanceSpec: '17.5" swept dia · Min 0.75" shroud & radiator clearance',
    provenance: 'Sourced',
  },
  {
    id: 'rel-radiator',
    partName: 'Finned Aluminum Radiator & Molded Coolant Hoses',
    partId: 'radiator',
    attachToId: 'pulleys',
    mountInterface: '1.50" Upper Thermostat Neck & 1.75" Lower Water Pump Inlet',
    fasteners: '4× Radiator Support Mounts + 4× Stainless Worm Clamps',
    threadPitch: '5/16"-18 UNC (Frame) · SAE #24/#28 Clamps',
    torqueFtLb: 15,
    clearanceSpec: '0.75"+ clearance to 6-blade fan tips',
    provenance: 'Sourced',
  },
];

export interface RelationshipIntegrityReport {
  passedReleaseGate: boolean;
  totalNodes: number;
  unattachedIds: string[];
  duplicateIds: string[];
  orphanParentRefs: string[];
  cyclesDetected: boolean;
  summary: string;
}

export function validatePartsRelationships(
  edges: PartRelationshipEdge[] = ENGINE_RELATIONSHIPS,
): RelationshipIntegrityReport {
  const seen = new Set<string>();
  const duplicateIds: string[] = [];
  const byId = new Map<string, PartRelationshipEdge>();

  for (const edge of edges) {
    if (seen.has(edge.partId)) {
      duplicateIds.push(edge.partId);
    }
    seen.add(edge.partId);
    byId.set(edge.partId, edge);
  }

  const unattachedIds: string[] = [];
  const orphanParentRefs: string[] = [];
  let cyclesDetected = false;

  for (const edge of edges) {
    if (edge.attachToId !== null && !byId.has(edge.attachToId)) {
      orphanParentRefs.push(`${edge.partId} -> ${edge.attachToId}`);
      unattachedIds.push(edge.partId);
      continue;
    }

    // Walk up to root to check connectivity and cycle absence
    const visited = new Set<string>([edge.partId]);
    let cur: PartRelationshipEdge | undefined = edge;
    let reachedRoot = cur.attachToId === null;
    while (cur && cur.attachToId !== null) {
      const parent = byId.get(cur.attachToId);
      if (!parent) break;
      if (visited.has(parent.partId)) {
        cyclesDetected = true;
        break;
      }
      visited.add(parent.partId);
      if (parent.attachToId === null) {
        reachedRoot = true;
        break;
      }
      cur = parent;
    }
    if (!reachedRoot) {
      unattachedIds.push(edge.partId);
    }
  }

  const passedReleaseGate =
    unattachedIds.length === 0 &&
    duplicateIds.length === 0 &&
    orphanParentRefs.length === 0 &&
    !cyclesDetected;

  const summary = passedReleaseGate
    ? `RELEASE GATE PASS — ${edges.length}/${edges.length} engine assemblies connected to primary block datum (0 unattached, 0 duplicates).`
    : `RELEASE GATE BLOCKED — ${unattachedIds.length} unattached, ${duplicateIds.length} duplicates.`;

  return {
    passedReleaseGate,
    totalNodes: edges.length,
    unattachedIds,
    duplicateIds,
    orphanParentRefs,
    cyclesDetected,
    summary,
  };
}

export interface AssemblyStepSpec {
  stepNumber: number;
  title: string;
  partId: string;
  attachToPartId: string | null;
  activePartIds: string[]; // all visible parts up to and including this step
  fasteners: string;
  threadPitch: string;
  torqueSpec: string;
  clearanceCheck: string;
  instruction: string;
  provenance: ProvenanceKind;
}

export const ASSEMBLY_STEPS: AssemblyStepSpec[] = [
  {
    stepNumber: 1,
    title: 'Mount Cast-Iron V8 Block & Rotating Assembly on Engine Stand',
    partId: 'block',
    attachToPartId: null,
    activePartIds: ['block'],
    fasteners: '10× Main Cap Studs + 16× Forged Rod Bolts',
    threadPitch: '7/16"-14 UNC (Main) · 3/8"-24 UNF (Rod)',
    torqueSpec: '70 ft-lb Main Caps / 45 ft-lb Rod Caps (w/ ARP Moly Lube)',
    clearanceCheck: '9.025" deck · 5.700" rod · 0.015" piston deck clearance · 0.0020" oil clearance',
    instruction:
      'Seat forged 3.480" crank, 5.700" rods, and 4.000" pistons in Chevy Orange 90° V8 block; verify end-play and deck height.',
    provenance: 'Sourced',
  },
  {
    stepNumber: 2,
    title: 'Install 0.5× Cam Timing Set, Front Cover & Crank Damper',
    partId: 'pulleys',
    attachToPartId: 'block',
    activePartIds: ['block', 'pulleys'],
    fasteners: 'Damper Bolt (7/16"-20) + 10× Timing Cover Bolts + Alternator Bracket',
    threadPitch: '7/16"-20 UNF · 1/4"-20 UNC · 3/8"-16 UNC',
    torqueSpec: '60 ft-lb Damper Snout / 12 ft-lb Cover / 35 ft-lb Brackets',
    clearanceCheck: 'Cam sprocket indexed at 0.5× crank timing; damper concentricity ≤ 0.003" TIR',
    instruction:
      'Align cam sprocket & crank gear marks (cam = crank × 0.5), torque billet front timing cover, harmonic balancer, and alternator bracket.',
    provenance: 'Sourced',
  },
  {
    stepNumber: 3,
    title: 'Torque Performer 60909 23° Camless Heads & .039" MLS Gaskets',
    partId: 'camless-heads',
    attachToPartId: 'block',
    activePartIds: ['block', 'pulleys', 'camless-heads'],
    fasteners: 'Head Bolts w/ Hardened Washers (count/pattern NEEDING RAY\'S MEASUREMENT)',
    threadPitch: '7/16"-14 UNC',
    torqueSpec: '65 ft-lb in 3 passes (25 -> 45 -> 65 ft-lb center-out spiral)',
    clearanceCheck: '0.054" total quench (.039" MLS gasket + .015" deck clearance) · 1.94"/1.50" valves',
    instruction:
      'Place .039" MLS head gaskets over block dowel pins, seat 500mm (19.685") 23° aluminum heads with 16 vertical solenoids & EFI rails.',
    provenance: 'Sourced',
  },
  {
    stepNumber: 4,
    title: 'Mount Weiand #7136 6-71 Blower Manifold & Top Scoop Horn',
    partId: 'intake',
    attachToPartId: 'camless-heads',
    activePartIds: ['block', 'pulleys', 'camless-heads', 'intake'],
    fasteners: '12× Intake Flange Bolts + 8× Blower Base Studs',
    threadPitch: '3/8"-16 UNC',
    torqueSpec: '30 ft-lb Intake Flange / 25 ft-lb Blower Base',
    clearanceCheck: '12.7125" catalog stack vs 12.763277" apex (Δ 0.0508" NEEDING RAY\'S MEASUREMENT)',
    instruction:
      'Position #7201 intake gaskets (1.280"×2.090"×.060"), clamp Weiand #7136 manifold, route AN-8 fuel lines, and tension front cogged blower belt.',
    provenance: 'Assumed',
  },
  {
    stepNumber: 5,
    title: 'Bolt 4-into-1 Tubular 304 Stainless Exhaust Headers',
    partId: 'headers',
    attachToPartId: 'camless-heads',
    activePartIds: ['block', 'pulleys', 'camless-heads', 'intake', 'headers'],
    fasteners: '12× Stainless Socket-Head Header Bolts + Split Lock Washers',
    threadPitch: '3/8"-16 UNC × 1.00"',
    torqueSpec: '26 ft-lb (anti-seize on threads into aluminum head)',
    clearanceCheck: '0.375" laser flange flat within 0.005"; spark plug boot clearance ≥ 0.35"',
    instruction:
      'Install exhaust port gaskets onto outer 23° head faces and torque 4-into-1 swept collectors evenly from center ports outward.',
    provenance: 'Sourced',
  },
  {
    stepNumber: 6,
    title: 'Mount 168-Tooth High-Torque Starter & Set Pinion Backlash',
    partId: 'starter',
    attachToPartId: 'block',
    activePartIds: ['block', 'pulleys', 'camless-heads', 'intake', 'headers', 'starter'],
    fasteners: '2× Knurled Starter Pad Bolts + Battery Terminal Nut',
    threadPitch: '3/8"-16 UNC × 4.33" · 3/8"-16 Copper Stud',
    torqueSpec: '35 ft-lb Mounting Bolts / 10 ft-lb Copper Solenoid Stud',
    clearanceCheck: '0.025"–0.045" pinion-to-168-tooth flywheel ring gear lash',
    instruction:
      'Bolt gear-reduction starter onto passenger-side block pad and verify shim depth for 0.025"–0.045" tooth engagement clearance.',
    provenance: 'Sourced',
  },
  {
    stepNumber: 7,
    title: 'Install 6-Blade Fan, Aluminum Radiator & Coolant Circuit Hoses',
    partId: 'radiator',
    attachToPartId: 'pulleys',
    activePartIds: ['block', 'pulleys', 'camless-heads', 'intake', 'headers', 'starter', 'fan', 'radiator'],
    fasteners: '4× Fan Pilot Bolts + 4× Stainless Worm Clamps + Cradle Isolators',
    threadPitch: '5/16"-24 UNF (Fan) · SAE #24/#28 Clamps',
    torqueSpec: '18 ft-lb Fan Hub / 35 in-lb Coolant Hose Clamps',
    clearanceCheck: '17.5" fan blade sweep clears finned radiator core by ≥ 0.75"',
    instruction:
      'Torque 6-blade fan to water pump hub, plumb 1.50" upper & 1.75" lower molded hoses to aluminum radiator, and pressure-test to 16 PSI.',
    provenance: 'Sourced',
  },
];

// ============================================================================
// TOLERANCE STACK-UP, HOT RING END-GAP & CLEARANCE / INTERFERENCE ANALYZER
// ============================================================================

export interface ToleranceStackInput {
  boreIn: number;
  valveLiftIn: number;
  coldTopRingGapIn: number;
  coldSecondRingGapIn: number;
  cylinderWallTempF: number;
  gasketThicknessIn: number;
  deckClearanceIn: number;
  rodLengthIn: number;
  strokeIn: number;
}

export interface ToleranceStackReport {
  quenchIn: number;
  quenchStatus: 'OPTIMAL' | 'TIGHT_WARNING' | 'LOOSE_ADVISORY';
  pistonToValveClearanceIn: number;
  ptvStatus: 'PASS' | 'INTERFERENCE_RISK';
  hotTopRingGapIn: number;
  hotSecondRingGapIn: number;
  ringGapStatus: 'PASS' | 'BUTT_RISK';
  rodToBlockSweepMarginIn: number;
  rodSweepStatus: 'PASS' | 'CLEARANCE_CHECK';
  solenoidToManifoldApexMarginIn: number;
  discrepancyNote: string;
  assumptions: string;
}

export function evaluateToleranceStackAndRingGap(
  input: ToleranceStackInput,
): ToleranceStackReport {
  const quenchIn = Number((input.gasketThicknessIn + input.deckClearanceIn).toFixed(4));
  const quenchStatus: ToleranceStackReport['quenchStatus'] =
    quenchIn < 0.035 ? 'TIGHT_WARNING' : quenchIn <= 0.060 ? 'OPTIMAL' : 'LOOSE_ADVISORY';

  // Estimate valve overlap lift (~28% of peak lift near TDC overlap) subtracted from piston pocket + head valve recess + quench
  const assumedValvePocketIn = 0.165;
  const overlapLiftIn = input.valveLiftIn * 0.28;
  const pistonToValveClearanceIn = Number(
    (assumedValvePocketIn + quenchIn - overlapLiftIn).toFixed(4),
  );
  const ptvStatus = pistonToValveClearanceIn >= 0.08 ? 'PASS' : 'INTERFERENCE_RISK';

  // Differential ring thermal expansion relative to cooled cylinder wall:
  // Δgap ≈ π × D × α_ring (6.8e-6 /°F) × (ΔT_ring_above_wall + excess wall overheat)
  const overheatBias = Math.max(0, input.cylinderWallTempF - 195);
  const deltaTTop = 135 + overheatBias * 0.9;
  const deltaTSecond = 75 + overheatBias * 0.55;
  const alphaRing = 6.8e-6;
  const ringCircumference = Math.PI * input.boreIn;
  const topExpansion = ringCircumference * alphaRing * deltaTTop;
  const secondExpansion = ringCircumference * alphaRing * deltaTSecond;

  const hotTopRingGapIn = Number((input.coldTopRingGapIn - topExpansion).toFixed(4));
  const hotSecondRingGapIn = Number((input.coldSecondRingGapIn - secondExpansion).toFixed(4));
  const ringGapStatus = hotTopRingGapIn >= 0.008 && hotSecondRingGapIn >= 0.008 ? 'PASS' : 'BUTT_RISK';

  // Rod-to-pan/block bottom notch clearance margin (~0.180" at 3.48" stroke, narrows on 3.75"+ strokers)
  const strokeHalfExcess = Math.max(0, (input.strokeIn - 3.48) * 0.5);
  const rodToBlockSweepMarginIn = Number((0.185 - strokeHalfExcess).toFixed(3));
  const rodSweepStatus = rodToBlockSweepMarginIn >= 0.06 ? 'PASS' : 'CLEARANCE_CHECK';

  // Solenoid height clearance against Weiand #7136 vs 12.763277" derived apex
  const solenoidToManifoldApexMarginIn = Number((12.763277 - (9.025 + 3.6875)).toFixed(4));

  return {
    quenchIn,
    quenchStatus,
    pistonToValveClearanceIn,
    ptvStatus,
    hotTopRingGapIn,
    hotSecondRingGapIn,
    ringGapStatus,
    rodToBlockSweepMarginIn,
    rodSweepStatus,
    solenoidToManifoldApexMarginIn,
    discrepancyNote:
      'Weiand #7136 (3.6875") + 9.025" deck = 12.7125" vs 12.763277" apex (Δ 0.0508" NEEDING RAY\'S MEASUREMENT).',
    assumptions:
      'CALCULATED MODEL: Assumes 0.145" valve relief depth, 28% lift at overlap TDC, and 6.8×10⁻⁶/°F ductile ring expansion. Measure physical PTV with clay & feeler gauges before assembly.',
  };
}

// ============================================================================
// BUILD SNAPSHOT BRANCH & SIDE-BY-SIDE A/B COMPARISON
// ============================================================================

export interface BuildComparisonResult {
  nameA: string;
  nameB: string;
  massA: number;
  massB: number;
  massDeltaLbs: number;
  cgShiftIn: number; // + forward/upward bias estimate
  hpA: number;
  hpB: number;
  hpDelta: number;
  tqA: number;
  tqB: number;
  tqDelta: number;
  compressionA: number;
  compressionB: number;
  compressionDelta: number;
  firstGearTorqueA: number;
  firstGearTorqueB: number;
  firstGearTorqueDelta: number;
  dynoOverlay: Array<{
    rpm: number;
    hpA: number;
    tqA: number;
    hpB: number;
    tqB: number;
  }>;
  provenanceNotes: Array<{ metric: string; provenance: ProvenanceKind }>;
}

export interface SavedBuildLike {
  id: string;
  name: string;
  createdAt?: string;
  savedAt?: string;
  upgradeIds?: string[];
  selectedUpgradeIds?: string[];
  tuneParams?: {
    ve: number;
    boostPsi: number;
  };
}

function estimateSnapshotEngineStats(b: SavedBuildLike) {
  const upgrades = b.upgradeIds ?? b.selectedUpgradeIds ?? [];
  const baseHp = 275;
  const baseTq = 325.4;
  const baseComp = 9.99;
  const upgradeHpMap: Record<string, [number, number, number, number]> = {
    // [hp, tq, comp, massLbsDelta]
    cam: [38, 24, 0, -1.2],
    rockers: [14, 11, 0, -1.5],
    heads: [62, 42, 0.35, -34.0],
    port: [19, 14, 0, -0.8],
    valves: [12, 8, 0, 0.4],
    intake: [18, 16, 0, -8.5],
    mpfi: [22, 20, 0, 4.2],
    headers: [24, 22, 0, -14.0],
    exhaust: [15, 12, 0, -6.0],
    mill: [11, 15, 0.45, -1.1],
    stroker: [55, 78, 0.25, 3.5],
    blower: [145, 152, 0, 38.0],
  };

  let hp = baseHp;
  let tq = baseTq;
  let comp = baseComp;
  let massLbs = 518.4; // dressed baseline SBC 350

  for (const uid of upgrades) {
    const entry = upgradeHpMap[uid];
    if (entry) {
      hp += entry[0];
      tq += entry[1];
      comp += entry[2];
      massLbs += entry[3];
    }
  }

  const boostPsi = b.tuneParams?.boostPsi ?? 0;
  const ve = b.tuneParams?.ve ?? 100;

  // Factor boost / VE tuning tweaks from snapshot
  if (boostPsi > 0 && !upgrades.includes('blower')) {
    const boostMult = 1 + boostPsi / 14.7;
    hp = Math.round(hp * boostMult);
    tq = Number((tq * boostMult).toFixed(1));
  }
  const veRatio = ve / 100;
  hp = Math.round(hp * veRatio);
  tq = Number((tq * veRatio).toFixed(1));

  // CG longitudinal/vertical shift index (blower adds high/front weight; aluminum heads lighten front)
  let cgIn = 0;
  if (upgrades.includes('heads')) cgIn -= 0.42;
  if (upgrades.includes('blower')) cgIn += 0.68;
  if (upgrades.includes('headers')) cgIn -= 0.16;

  return {
    hp,
    tq: Number(tq.toFixed(1)),
    comp: Number(comp.toFixed(2)),
    massLbs: Number(massLbs.toFixed(1)),
    cgIn: Number(cgIn.toFixed(2)),
    firstGearTorque: Number((tq * 2.52 * 1.35).toFixed(1)), // TH350 baseline multiplier
  };
}

export function compareBuildSnapshots(
  buildA: SavedBuildLike,
  buildB: SavedBuildLike,
): BuildComparisonResult {
  const sA = estimateSnapshotEngineStats(buildA);
  const sB = estimateSnapshotEngineStats(buildB);

  const curveA = generateModeledDynoCurve({
    baselineId: 'rev-b',
    peakHpOverride: sA.hp,
    peakTorqueOverride: sA.tq,
    baseBoostPsi: buildA.tuneParams?.boostPsi ?? 0,
    customTitle: buildA.name,
  });
  const curveB = generateModeledDynoCurve({
    baselineId: 'rev-b',
    peakHpOverride: sB.hp,
    peakTorqueOverride: sB.tq,
    baseBoostPsi: buildB.tuneParams?.boostPsi ?? 0,
    customTitle: buildB.name,
  });

  const dynoOverlay = curveA.points.map((ptA, idx) => {
    const ptB = curveB.points[idx] ?? ptA;
    return {
      rpm: ptA.rpm,
      hpA: ptA.horsepower,
      tqA: ptA.torqueLbFt,
      hpB: ptB.horsepower,
      tqB: ptB.torqueLbFt,
    };
  });

  return {
    nameA: buildA.name,
    nameB: buildB.name,
    massA: sA.massLbs,
    massB: sB.massLbs,
    massDeltaLbs: Number((sB.massLbs - sA.massLbs).toFixed(1)),
    cgShiftIn: Number((sB.cgIn - sA.cgIn).toFixed(2)),
    hpA: sA.hp,
    hpB: sB.hp,
    hpDelta: sB.hp - sA.hp,
    tqA: sA.tq,
    tqB: sB.tq,
    tqDelta: Number((sB.tq - sA.tq).toFixed(1)),
    compressionA: sA.comp,
    compressionB: sB.comp,
    compressionDelta: Number((sB.comp - sA.comp).toFixed(2)),
    firstGearTorqueA: sA.firstGearTorque,
    firstGearTorqueB: sB.firstGearTorque,
    firstGearTorqueDelta: Number((sB.firstGearTorque - sA.firstGearTorque).toFixed(1)),
    dynoOverlay,
    provenanceNotes: [
      { metric: 'Dressed Engine Mass & CG Delta', provenance: 'Calculated' },
      { metric: 'Peak HP / Torque Overlay Curves', provenance: 'Illustrative' },
      { metric: 'First-Gear Torque (TH350 Ref 2.52×1.35)', provenance: 'Calculated' },
    ],
  };
}

// ============================================================================
// AEROFORGE INTEGRATIONS: DYNO RUN SHEET, 42-VEHICLE CATALOG, POWERTRAIN & BLUEPRINTS
// ============================================================================

export interface DynoRunSheetRow {
  seq: number;
  elapsedSec: number;
  timestampLabel: string;
  rpm: number;
  torqueLbFt: number;
  horsepower: number;
  boostPsi: number;
  afr: number;
  egtF: number;
  oilPsi: number;
  coolantF: number;
  baselineLabel: string;
  faultMode: FailureFaultMode;
  provenance: string;
}

export function appendDynoRunSheetRow(
  existing: DynoRunSheetRow[],
  nextRow: DynoRunSheetRow,
  maxRows = 60,
): DynoRunSheetRow[] {
  const combined = [...existing, nextRow];
  if (combined.length <= maxRows) return combined;
  return combined.slice(combined.length - maxRows);
}

export function generateDynoRunSheetCsv(rows: DynoRunSheetRow[]): string {
  const header =
    'Seq,ElapsedSec,Time,RPM,TorqueLbFt,Horsepower,BoostPsi,AFR,EGT_F,OilPsi,CoolantF,Baseline,FaultMode,Provenance';
  const lines = rows.map((r) =>
    [
      r.seq,
      r.elapsedSec,
      r.timestampLabel,
      r.rpm,
      r.torqueLbFt.toFixed(1),
      r.horsepower.toFixed(1),
      r.boostPsi.toFixed(1),
      r.afr.toFixed(1),
      r.egtF,
      r.oilPsi,
      r.coolantF,
      `"${r.baselineLabel.replace(/"/g, '""')}"`,
      r.faultMode,
      r.provenance,
    ].join(','),
  );
  return [header, ...lines].join('\n');
}

export interface VehicleFilterCriteria {
  query: string;
  make?: string;
  category?: string;
  only3dLoadable?: boolean;
}

export function filterCatalogVehicles<
  T extends {
    year: number;
    make: string;
    model: string;
    engine: string;
    category: string;
    transmissionPairing: string;
    supplier: string;
    load3dEngineId?: string;
  },
>(vehicles: T[], criteria: VehicleFilterCriteria): T[] {
  const q = criteria.query.trim().toLowerCase();
  const makeFilter = criteria.make && criteria.make !== 'ALL' ? criteria.make : null;
  const catFilter = criteria.category && criteria.category !== 'ALL' ? criteria.category : null;

  return vehicles.filter((v) => {
    if (makeFilter && v.make !== makeFilter) return false;
    if (catFilter && v.category !== catFilter) return false;
    if (criteria.only3dLoadable && !v.load3dEngineId) return false;
    if (!q) return true;
    return (
      String(v.year).includes(q) ||
      v.make.toLowerCase().includes(q) ||
      v.model.toLowerCase().includes(q) ||
      v.engine.toLowerCase().includes(q) ||
      v.transmissionPairing.toLowerCase().includes(q) ||
      v.supplier.toLowerCase().includes(q)
    );
  });
}

export function calculatePowertrainDisplacement(
  boreIn: number,
  strokeIn: number,
  cylinders: number,
): number {
  const bore = Math.max(2.0, boreIn);
  const stroke = Math.max(2.0, strokeIn);
  const cyl = Math.max(4, Math.round(cylinders));
  return Number((((Math.PI / 4) * bore * bore * stroke) * cyl).toFixed(2));
}

export function generateDrawingRoomBlueprintSvg(params: {
  title: string;
  standard: string;
  projection: 'Third-Angle' | 'First-Angle';
  scale: string;
  sheetSize: string;
  showDimensions: boolean;
  showHiddenSpars: boolean;
  showCenterlines: boolean;
  cadBlueprintStyle: boolean;
  massLbs: number;
  safetyFactor: number;
  cgStationIn: number;
  deckApexIn: number;
  engineLabel: string;
}): string {
  const bg = params.cadBlueprintStyle ? '#06162b' : '#080e16';
  const line = params.cadBlueprintStyle ? '#93c5fd' : '#e2e8f0';
  const dimColor = '#38bdf8';
  const hiddenLine = '#64748b';
  const cgColor = '#f59e0b';

  const safeTitle = params.title.length > 35 ? `${params.title.slice(0, 34)}…` : params.title;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" style="width:100%;height:auto;display:block">`,
    `  <rect width="1200" height="720" fill="${bg}" />`,
    `  <rect x="16" y="16" width="1168" height="688" fill="none" stroke="${line}" stroke-width="2" />`,
    `  <rect x="24" y="24" width="1152" height="672" fill="none" stroke="${dimColor}" stroke-width="0.8" />`,
    `  <!-- TOP PLANFORM VIEW -->`,
    `  <g transform="translate(60, 60)">`,
    `    <text x="0" y="-10" fill="${dimColor}" font-family="monospace" font-size="13" font-weight="bold">VIEW A: TOP PLANFORM (${params.engineLabel})</text>`,
    `    <rect x="20" y="20" width="460" height="170" rx="8" fill="none" stroke="${line}" stroke-width="1.8" />`,
    ...(params.showCenterlines
      ? [`    <line x1="0" y1="105" x2="500" y2="105" stroke="#ef4444" stroke-dasharray="12 4 3 4" stroke-width="1" />`]
      : []),
    ...(params.showHiddenSpars
      ? [
          `    <line x1="90" y1="20" x2="90" y2="190" stroke="${hiddenLine}" stroke-dasharray="5 3" stroke-width="1" />`,
          `    <line x1="210" y1="20" x2="210" y2="190" stroke="${hiddenLine}" stroke-dasharray="5 3" stroke-width="1" />`,
          `    <line x1="330" y1="20" x2="330" y2="190" stroke="${hiddenLine}" stroke-dasharray="5 3" stroke-width="1" />`,
        ]
      : []),
    ...(params.showDimensions
      ? [
          `    <line x1="20" y1="205" x2="480" y2="205" stroke="${dimColor}" stroke-width="1" />`,
          `    <text x="250" y="220" fill="${dimColor}" font-family="monospace" font-size="11" text-anchor="middle">DECK LENGTH 19.685" (500mm) · BORE SPACING 4.400" [SOURCED]</text>`,
        ]
      : []),
    `  </g>`,
    `  <!-- FRONT DATUM ELEVATION -->`,
    `  <g transform="translate(620, 60)">`,
    `    <text x="0" y="-10" fill="${dimColor}" font-family="monospace" font-size="13" font-weight="bold">VIEW B: FRONT DATUM ELEVATION (90° V + APEX)</text>`,
    `    <polygon points="150,185 85,185 50,95 150,35 250,95 215,185" fill="none" stroke="${line}" stroke-width="1.8" />`,
    `    <circle cx="150" cy="145" r="24" fill="none" stroke="${dimColor}" stroke-width="1.3" />`,
    ...(params.showDimensions
      ? [
          `    <text x="150" y="210" fill="#34d399" font-family="monospace" font-size="11" text-anchor="middle">DERIVED APEX ${params.deckApexIn.toFixed(6)}" ABOVE CRANK CL [DERIVED]</text>`,
        ]
      : []),
    `  </g>`,
    `  <!-- LONGITUDINAL PROFILE W/ BULKHEAD STATIONS & CG -->`,
    `  <g transform="translate(60, 345)">`,
    `    <text x="0" y="-10" fill="${dimColor}" font-family="monospace" font-size="13" font-weight="bold">VIEW C: LONGITUDINAL PROFILE &amp; BULKHEAD STATIONS</text>`,
    `    <path d="M 10,120 L 90,65 L 480,55 L 720,85 L 770,120 L 720,165 L 90,165 Z" fill="none" stroke="${line}" stroke-width="1.8" />`,
    `    <circle cx="315" cy="115" r="10" fill="none" stroke="${cgColor}" stroke-width="2" />`,
    `    <text x="315" y="142" fill="${cgColor}" font-family="monospace" font-size="11" text-anchor="middle">CG STA ${params.cgStationIn.toFixed(1)}"</text>`,
    `    <text x="10" y="195" fill="#fb7185" font-family="monospace" font-size="11">GD&amp;T: DATUM A FLAT 0.002" · BORE Ø4.0000" +0.0008/-0 [NEEDING RAY'S MEASUREMENT]</text>`,
    `  </g>`,
    `  <!-- SPEC BLOCK -->`,
    `  <g transform="translate(845, 355)">`,
    `    <rect x="0" y="0" width="320" height="320" fill="none" stroke="${line}" stroke-width="1.6" />`,
    `    <text x="12" y="24" fill="${dimColor}" font-family="monospace" font-size="12" font-weight="bold">SPEC BLOCK (${params.standard})</text>`,
    `    <text x="12" y="48" fill="${line}" font-family="monospace" font-size="10.5">TITLE: ${safeTitle}</text>`,
    `    <text x="12" y="70" fill="${line}" font-family="monospace" font-size="11">SHEET: ${params.sheetSize} · SCALE ${params.scale}</text>`,
    `    <text x="12" y="92" fill="${line}" font-family="monospace" font-size="11">PROJECTION: ${params.projection}</text>`,
    `    <text x="12" y="118" fill="#34d399" font-family="monospace" font-size="11">MASS: ${params.massLbs.toFixed(1)} lbs (DERIVED)</text>`,
    `    <text x="12" y="140" fill="#34d399" font-family="monospace" font-size="11">SAFETY FACTOR: ${params.safetyFactor.toFixed(2)}x</text>`,
    `    <line x1="12" y1="158" x2="308" y2="158" stroke="${hiddenLine}" stroke-width="0.8" />`,
    `    <text x="12" y="178" fill="#fbbf24" font-family="monospace" font-size="10">HONESTY &amp; SHOP RELEASE GATE:</text>`,
    `    <text x="12" y="196" fill="#fbbf24" font-family="monospace" font-size="10">Verify physical bore &amp; port calipers</text>`,
    `    <text x="12" y="212" fill="#fbbf24" font-family="monospace" font-size="10">before CNC / CAM or shop release.</text>`,
    `  </g>`,
    `</svg>`,
  ].join('\n');
}

export function generateFutureDrawDxf(params: {
  title: string;
  widthIn: number;
  heightIn: number;
  depthIn: number;
}): string {
  const w = params.widthIn.toFixed(4);
  const h = params.heightIn.toFixed(4);
  return [
    '0', 'SECTION', '2', 'HEADER',
    '9', '$INSUNITS', '70', '1',
    '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
    '0', 'LINE', '8', 'ENVELOPE', '10', '0.0', '20', '0.0', '11', w, '21', '0.0',
    '0', 'LINE', '8', 'ENVELOPE', '10', w, '20', '0.0', '11', w, '21', h,
    '0', 'LINE', '8', 'ENVELOPE', '10', w, '20', h, '11', '0.0', '21', h,
    '0', 'LINE', '8', 'ENVELOPE', '10', '0.0', '20', h, '11', '0.0', '21', '0.0',
    '0', 'TEXT', '8', 'TITLE', '10', '0.25', '20', '-0.75', '40', '0.35', '1', `${params.title} (${w} x ${h} x ${params.depthIn.toFixed(3)} in)`,
    '0', 'ENDSEC', '0', 'EOF',
  ].join('\n');
}

