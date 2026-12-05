import { ProvenanceTag } from '../data/sbc350Data';

export const SBC_FIRING_ORDER = [1, 8, 4, 3, 6, 5, 7, 2] as const;

export interface WeiandHeightAudit {
  deckHeightIn: number;
  weiand7136HeightIn: number;
  summedStackHeightIn: number;
  derivedDeckApexIn: number;
  discrepancyIn: number;
  provenance: ProvenanceTag;
  note: string;
}

/**
 * Computes and audits Weiand #7136 intake height (3 11/16" = 3.6875") stacked on 9.025" deck
 * against Ray's derived deck plane intersection apex (12.763277" above crank centerline).
 * Never overwrites 12.763277"; explicitly flags the 0.0508" difference as NEEDING RAY'S MEASUREMENT.
 */
export function evaluateWeiand7136HeightAudit(): WeiandHeightAudit {
  const deckHeightIn = 9.025;
  const weiand7136HeightIn = 3.6875; // 3 11/16 in (Holley/Weiand & Summit Racing confirmed)
  const summedStackHeightIn = Number((deckHeightIn + weiand7136HeightIn).toFixed(4)); // 12.7125
  const derivedDeckApexIn = 12.763277;
  const discrepancyIn = Number(Math.abs(derivedDeckApexIn - summedStackHeightIn).toFixed(4)); // 0.0508

  return {
    deckHeightIn,
    weiand7136HeightIn,
    summedStackHeightIn,
    derivedDeckApexIn,
    discrepancyIn,
    provenance: "NEEDING RAY'S MEASUREMENT",
    note: `9.025" deck + 3.6875" (3 11/16") Weiand #7136 = ${summedStackHeightIn.toFixed(4)}" vs ${derivedDeckApexIn.toFixed(6)}" derived deck apex — Δ ${discrepancyIn.toFixed(4)}" flagged NEEDING RAY'S MEASUREMENT.`,
  };
}

export interface CoolantPathNode {
  id: string;
  stage: string;
  tempF: number;
  deltaFromInletF: number;
  zone: 'cool' | 'warming' | 'hotspot' | 'cooling';
  provenance: ProvenanceTag;
}

export interface CoolantSimulationState {
  rpm: number;
  loadPct: number;
  flowGpm: number;
  radiatorInletF: number;
  radiatorOutletF: number;
  waterPumpTempF: number;
  blockJacketTempF: number;
  chamberHotspotTempF: number;
  exhaustPortTempF: number;
  thermostatOutletF: number;
  radiatorDropF: number;
  nodes: CoolantPathNode[];
}

export function simulateCoolantCircuit(params: {
  rpm: number;
  loadPct: number;
  baseEctF?: number; // Existing default: 192°F
  baseCoolantF?: number; // Existing default: 190°F
  displacementCid?: number;
  cylinders?: number;
  boostPsi?: number;
  redlineRpm?: number;
  blockMaterial?: string;
}): CoolantSimulationState {
  const redlineRpm = Math.max(5000, params.redlineRpm ?? 6200);
  const rpm = Math.max(650, Math.min(redlineRpm, params.rpm));
  const loadPct = Math.max(10, Math.min(100, params.loadPct));
  const baseEctF = params.baseEctF ?? 192;
  const baseCoolantF = params.baseCoolantF ?? 190;
  const cid = params.displacementCid ?? 349.85;
  const cylinders = params.cylinders ?? 8;
  const boostPsi = Math.max(0, params.boostPsi ?? 6.5);
  const isAlumBlock = (params.blockMaterial ?? '').toLowerCase().includes('aluminum');

  // Water pump GPM scales with RPM & engine coolant demand (1.0x at SBC 350 baseline)
  const rpmNorm = (rpm - 650) / (Math.max(4500, redlineRpm) - 650);
  const loadNorm = (loadPct - 10) / 90;
  const dispScale = cid / 349.85;
  const flowScale = 0.72 + dispScale * 0.28;
  const flowGpm = Number(((14 + rpmNorm * 48) * flowScale).toFixed(1));

  // Real physical thermal gradient scaled by displacement, boost, cylinder count & block alloy
  const boostThermal = (boostPsi - 6.5) * 0.65;
  const dispThermal = (dispScale - 1) * 14 + (cylinders - 8) * 0.85;
  const materialThermal = isAlumBlock ? -4.5 : 0;
  const heatLoadOffset = loadNorm * 14 + rpmNorm * 8 + boostThermal + dispThermal + materialThermal;
  const coolingGain = Math.min(12, Math.max(0, (flowGpm - 14) * 0.14));

  const radiatorOutletF = Number((baseCoolantF - 16 + loadNorm * 6 - coolingGain * 0.3 + dispThermal * 0.15).toFixed(1));
  const waterPumpTempF = Number((radiatorOutletF + 1.5).toFixed(1));
  const blockJacketTempF = Number((waterPumpTempF + 10.5 + heatLoadOffset * 0.25).toFixed(1));
  const chamberHotspotTempF = Number((baseEctF + 38 + heatLoadOffset * 1.15).toFixed(1));
  const exhaustPortTempF = Number((baseEctF + 82 + heatLoadOffset * 1.85).toFixed(1));
  const thermostatOutletF = Number((baseEctF + heatLoadOffset * 0.35 - coolingGain * 0.25).toFixed(1));
  const radiatorInletF = Number((thermostatOutletF - 1.2).toFixed(1));
  const radiatorDropF = Number(Math.max(8, radiatorInletF - radiatorOutletF).toFixed(1));

  const nodes: CoolantPathNode[] = [
    {
      id: 'rad-out',
      stage: 'Radiator Lower Hose',
      tempF: radiatorOutletF,
      deltaFromInletF: 0,
      zone: 'cool',
      provenance: 'CONCEPT',
    },
    {
      id: 'water-pump',
      stage: 'Water Pump Suction & Impeller',
      tempF: waterPumpTempF,
      deltaFromInletF: Number((waterPumpTempF - radiatorOutletF).toFixed(1)),
      zone: 'cool',
      provenance: 'DERIVED',
    },
    {
      id: 'block-jackets',
      stage: 'Block Cylinder Water Jackets',
      tempF: blockJacketTempF,
      deltaFromInletF: Number((blockJacketTempF - radiatorOutletF).toFixed(1)),
      zone: 'warming',
      provenance: 'CONCEPT',
    },
    {
      id: 'head-chambers',
      stage: 'Heads — Combustion Chambers',
      tempF: chamberHotspotTempF,
      deltaFromInletF: Number((chamberHotspotTempF - radiatorOutletF).toFixed(1)),
      zone: 'hotspot',
      provenance: 'CONCEPT',
    },
    {
      id: 'head-exhaust',
      stage: 'Heads — Exhaust Port Bridges',
      tempF: exhaustPortTempF,
      deltaFromInletF: Number((exhaustPortTempF - radiatorOutletF).toFixed(1)),
      zone: 'hotspot',
      provenance: 'CONCEPT',
    },
    {
      id: 'thermostat-neck',
      stage: 'Thermostat / Intake Coolant Outlet',
      tempF: thermostatOutletF,
      deltaFromInletF: Number((thermostatOutletF - radiatorOutletF).toFixed(1)),
      zone: 'cooling',
      provenance: 'SOURCED', // anchored to app ECT 192°F channel
    },
    {
      id: 'upper-hose-rad',
      stage: 'Upper Hose → Finned Radiator',
      tempF: radiatorInletF,
      deltaFromInletF: -radiatorDropF,
      zone: 'cooling',
      provenance: 'CONCEPT',
    },
  ];

  return {
    rpm,
    loadPct,
    flowGpm,
    radiatorInletF,
    radiatorOutletF,
    waterPumpTempF,
    blockJacketTempF,
    chamberHotspotTempF,
    exhaustPortTempF,
    thermostatOutletF,
    radiatorDropF,
    nodes,
  };
}

export interface AirflowFuelState {
  rpm: number;
  boostPsi: number;
  vePct: number;
  afr: number;
  fuelPressurePsi: number;
  fuelPumpOn: boolean;
  airflowCfm: number;
  intakeVelocityFtSec: number;
  fuelFlowLbHr: number;
  activeFiringCylinder: number;
  fuelPulseDutyPct: number;
  provenanceAirflow: ProvenanceTag;
  provenanceFuel: ProvenanceTag;
}

export function simulateAirflowAndFuel(params: {
  rpm: number;
  crankAngleDeg: number;
  boostPsi?: number;
  vePct?: number;
  afr?: number;
  fuelPressurePsi?: number;
  fuelPumpOn?: boolean;
  displacementCid?: number;
  cylinders?: number;
  firingOrder?: string;
  redlineRpm?: number;
}): AirflowFuelState {
  const maxRpm = Math.max(6500, params.redlineRpm ?? 6500);
  const rpm = Math.max(650, Math.min(maxRpm, params.rpm));
  const boostPsi = Math.max(0, params.boostPsi ?? 6.5);
  const vePct = Math.max(40, Math.min(125, params.vePct ?? 100));
  const afr = Math.max(10, Math.min(16, params.afr ?? 12.0));
  const fuelPressurePsi = Math.max(0, params.fuelPressurePsi ?? 45);
  const fuelPumpOn = params.fuelPumpOn ?? true;
  const cid = params.displacementCid ?? 349.85;

  // Naturally aspirated CFM = (CID * RPM / 3456) * VE, scaled by boost density ratio
  const pressureRatio = 1 + boostPsi / 14.7;
  const airflowCfm = Number((((cid * rpm) / 3456) * (vePct / 100) * pressureRatio).toFixed(1));

  // Through twin 65mm throttle bores (~0.0714 sq ft combined effective area)
  const throttleAreaFt2 = 0.0714;
  const intakeVelocityFtSec = Number((airflowCfm / 60 / throttleAreaFt2).toFixed(1));

  // Mass air ~0.076 lb/ft^3 => lb/hr air / AFR
  const airMassLbHr = airflowCfm * 60 * 0.0765;
  const fuelFlowLbHr = fuelPumpOn && fuelPressurePsi > 5 ? Number((airMassLbHr / afr).toFixed(1)) : 0;

  const parsedOrder = params.firingOrder
    ? params.firingOrder
        .split('-')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0)
    : [];
  const activeOrder: readonly number[] = parsedOrder.length > 0 ? parsedOrder : SBC_FIRING_ORDER;
  const intervalDeg = 720 / activeOrder.length;
  const normalizedDeg = ((params.crankAngleDeg % 720) + 720) % 720;
  const cylIdx = Math.floor(normalizedDeg / intervalDeg) % activeOrder.length;
  const activeFiringCylinder = activeOrder[cylIdx];

  const fuelPulseDutyPct = fuelPumpOn
    ? Number(Math.min(92, 12 + (rpm / 6200) * 52 * pressureRatio * 0.78).toFixed(1))
    : 0;

  return {
    rpm,
    boostPsi,
    vePct,
    afr,
    fuelPressurePsi,
    fuelPumpOn,
    airflowCfm,
    intakeVelocityFtSec,
    fuelFlowLbHr,
    activeFiringCylinder,
    fuelPulseDutyPct,
    provenanceAirflow: 'DERIVED',
    provenanceFuel: 'SOURCED',
  };
}

export interface BearingThermalState {
  rpm: number;
  loadPct: number;
  oilPressurePsi: number;
  oilTempF: number;
  oilFlowGpm: number;
  mainBearingTempF: number;
  rodBearingTempF: number;
  camBearingTempF: number;
  thermalAlert: 'NOMINAL' | 'ELEVATED' | 'CRITICAL';
  provenance: ProvenanceTag;
}

/**
 * Simulates main, rod, and cam bearing heat vs oil cooling:
 * - Bearing temperatures rise monotonically with RPM & Load (shear heating + combustion journal load)
 * - Bearing temperatures fall as oil flow (GPM / Pressure) increases or oil sump temperature drops
 */
export function simulateBearingThermalAndOil(params: {
  rpm: number;
  loadPct: number;
  baseOilTempF?: number; // Existing default: 200°F
  baseOilPressurePsi?: number; // Existing default: 45 psi
  displacementCid?: number;
  boostPsi?: number;
  redlineRpm?: number;
  compressionRatio?: number | null;
}): BearingThermalState {
  const redlineRpm = Math.max(5000, params.redlineRpm ?? 6200);
  const rpm = Math.max(650, Math.min(redlineRpm, params.rpm));
  const loadPct = Math.max(10, Math.min(100, params.loadPct));
  const baseOilTempF = params.baseOilTempF ?? 200;
  const baseOilPressurePsi = params.baseOilPressurePsi ?? 45;
  const cid = params.displacementCid ?? 349.85;
  const boostPsi = Math.max(0, params.boostPsi ?? 6.5);
  const compRatio = params.compressionRatio ?? 9.99;

  const rpmNorm = (rpm - 650) / (Math.max(4500, redlineRpm) - 650);
  const loadNorm = (loadPct - 10) / 90;
  const extraLoad = (cid / 349.85 - 1) * 5 + (boostPsi - 6.5) * 0.45 + (compRatio - 9.99) * 1.4;

  // Dynamic oil pressure responds cleanly around baseOilPressurePsi & RPM
  const oilPressurePsi = Number(
    Math.min(85, Math.max(18, baseOilPressurePsi * (0.72 + rpmNorm * 0.58))).toFixed(1),
  );
  // Oil gallery flow (GPM) rises with oil pressure & pump RPM
  const oilFlowGpm = Number((3.4 + (oilPressurePsi / 45) * 4.2 + rpmNorm * 3.8).toFixed(1));

  // Cooling removal efficiency rises with oil GPM
  const oilCoolingDropF = oilFlowGpm * 2.15;

  // Oil sump temp tracks load/RPM offset from baseline 200°F
  const oilTempF = Number(
    (baseOilTempF - 8 + loadNorm * 18 + rpmNorm * 14 + extraLoad * 0.4 - Math.max(0, oilFlowGpm - 7) * 0.9).toFixed(1),
  );

  // Shear + load heating per journal family:
  // Rod bearings take highest alternating combustion & inertia loads; Mains carry crank reactions; Cam turns 0.5x
  const rodShearHeat = 24 + rpmNorm * 46 + loadNorm * 34 + extraLoad;
  const mainShearHeat = 18 + rpmNorm * 38 + loadNorm * 25 + extraLoad * 0.75;
  const camShearHeat = 10 + rpmNorm * 18 + loadNorm * 10 + extraLoad * 0.35; // 0.5x rotational speed

  const rodBearingTempF = Number(Math.max(oilTempF + 4, oilTempF + rodShearHeat - oilCoolingDropF).toFixed(1));
  const mainBearingTempF = Number(Math.max(oilTempF + 2, oilTempF + mainShearHeat - oilCoolingDropF * 0.95).toFixed(1));
  const camBearingTempF = Number(Math.max(oilTempF - 4, oilTempF + camShearHeat - oilCoolingDropF * 0.72).toFixed(1));

  const maxB = Math.max(rodBearingTempF, mainBearingTempF, camBearingTempF);
  const thermalAlert: BearingThermalState['thermalAlert'] =
    maxB >= 265 ? 'CRITICAL' : maxB >= 238 ? 'ELEVATED' : 'NOMINAL';

  return {
    rpm,
    loadPct,
    oilPressurePsi,
    oilTempF,
    oilFlowGpm,
    mainBearingTempF,
    rodBearingTempF,
    camBearingTempF,
    thermalAlert,
    provenance: 'CONCEPT',
  };
}
