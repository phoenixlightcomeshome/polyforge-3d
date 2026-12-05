import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateModeledDynoCurve,
  evaluateDynoPullPoint,
  simulateWhatIfFault,
  validatePartsRelationships,
  ASSEMBLY_STEPS,
  evaluateToleranceStackAndRingGap,
  compareBuildSnapshots,
  appendDynoRunSheetRow,
  generateDynoRunSheetCsv,
  filterCatalogVehicles,
  calculatePowertrainDisplacement,
  generateDrawingRoomBlueprintSvg,
  generateFutureDrawDxf,
  type DynoRunSheetRow,
  type PartRelationshipEdge,
} from './engineSimulation';
import { DEFAULT_TUNE_PARAMS } from '../data/sbc350Data';
import {
  CATALOG_VEHICLES_42,
  GEARBOX_CONFIGS,
  POWERTRAIN_PRESETS,
  DRAWING_ROOM_CRITICAL_FEATURES,
} from '../data/aeroforgeCatalog';

describe('Modeled Dyno Curve & Pull', () => {
  it('anchors Ray Verified Carb baseline EXACTLY at 385 HP @ 5500 / 414.0 TQ @ 3800', () => {
    const curve = generateModeledDynoCurve({ baselineId: 'ray-carb' });
    assert.equal(curve.peakHp, 385);
    assert.equal(curve.peakHpRpm, 5500);
    assert.equal(curve.peakTorqueLbFt, 414.0);
    assert.equal(curve.peakTorqueRpm, 3800);
    assert.equal(curve.anchorProvenance, 'Sourced');
    assert.equal(curve.curveProvenance, 'Illustrative');
    assert.ok(curve.assumptions.length >= 3);
  });
  it('anchors Ray Provisional MPFI baseline EXACTLY at 408 HP @ 5600 / 431.0 TQ @ 3900', () => {
    const curve = generateModeledDynoCurve({ baselineId: 'ray-mpfi' });
    assert.equal(curve.peakHp, 408);
    assert.equal(curve.peakHpRpm, 5600);
    assert.equal(curve.peakTorqueLbFt, 431.0);
    assert.equal(curve.peakTorqueRpm, 3900);
    assert.match(curve.anchorLabel, /PROVISIONAL/i);
  });
  it('anchors Rev B prototype baseline EXACTLY at 275 HP @ 5500 / 325.4 TQ @ 3700', () => {
    const curve = generateModeledDynoCurve({ baselineId: 'rev-b' });
    assert.equal(curve.peakHp, 275);
    assert.equal(curve.peakHpRpm, 5500);
    assert.equal(curve.peakTorqueLbFt, 325.4);
    assert.equal(curve.peakTorqueRpm, 3700);
    assert.equal(curve.curveProvenance, 'Illustrative');
  });
  it('interpolates telemetry cleanly across RPM sweep', () => {
    const curve = generateModeledDynoCurve({ baselineId: 'ray-carb' });
    const pt = evaluateDynoPullPoint(4125, curve);
    assert.equal(pt.rpm, 4125);
    assert.ok(pt.horsepower > 200 && pt.horsepower <= 410);
    assert.ok(pt.egtF > 1000 && pt.egtF < 1600);
  });
});

describe('Coupled What-If Failure Simulation', () => {
  it('flags red overheating alerts and viscosity oil drop when Overheating is triggered', () => {
    const nom = simulateWhatIfFault('Nominal', { rpm: 3200, loadPct: 60 });
    const hot = simulateWhatIfFault('Overheating', { rpm: 3200, loadPct: 60 });
    assert.equal(nom.severity, 'NOMINAL');
    assert.equal(hot.alerts.coolantRed, true);
    assert.ok(hot.ectF >= 240);
    assert.ok(hot.coolantFlowGpm < nom.coolantFlowGpm);
    assert.ok(hot.oilPressurePsi < nom.oilPressurePsi);
  });
  it('flags oil & bearing thermal alerts under Low Oil Pressure', () => {
    const lowOil = simulateWhatIfFault('Low Oil Pressure', { rpm: 4000, loadPct: 75 });
    assert.equal(lowOil.alerts.oilRed, true);
    assert.equal(lowOil.alerts.bearingRed, true);
    assert.ok(lowOil.oilPressurePsi < 20);
    assert.ok(lowOil.rodBearingTempF >= 270);
  });
  it('flags lean AFR & excessive EGT under Running Lean', () => {
    const lean = simulateWhatIfFault('Running Lean', { rpm: 4800, loadPct: 85 });
    assert.equal(lean.alerts.afrRed, true);
    assert.equal(lean.alerts.egtRed, true);
    assert.ok(lean.afr >= 15.8);
    assert.ok(lean.egtF >= 1600);
  });
});

describe('Parts Relationships & Assembly Release Gate', () => {
  it('passes release gate for default SBC 350 engine relationship graph', () => {
    const report = validatePartsRelationships();
    assert.equal(report.passedReleaseGate, true);
    assert.equal(report.unattachedIds.length, 0);
    assert.equal(report.duplicateIds.length, 0);
    assert.equal(ASSEMBLY_STEPS.length, 7);
    assert.equal(ASSEMBLY_STEPS[0].partId, 'block');
  });
  it('detects unattached and duplicate parts cleanly', () => {
    const broken: PartRelationshipEdge[] = [
      {
        id: '1',
        partName: 'Block',
        partId: 'block',
        attachToId: null,
        mountInterface: 'Datum',
        fasteners: 'Studs',
        threadPitch: '7/16-14',
        torqueFtLb: 70,
        clearanceSpec: '0.002"',
        provenance: 'Sourced',
      },
      {
        id: '2',
        partName: 'Floating Part',
        partId: 'orphan',
        attachToId: 'missing-parent',
        mountInterface: 'None',
        fasteners: 'None',
        threadPitch: 'None',
        torqueFtLb: 0,
        clearanceSpec: 'N/A',
        provenance: 'Assumed',
      },
      {
        id: '3',
        partName: 'Duplicate Block',
        partId: 'block',
        attachToId: null,
        mountInterface: 'Dup',
        fasteners: 'Dup',
        threadPitch: '7/16-14',
        torqueFtLb: 70,
        clearanceSpec: '0.002"',
        provenance: 'Assumed',
      },
    ];
    const report = validatePartsRelationships(broken);
    assert.equal(report.passedReleaseGate, false);
    assert.ok(report.unattachedIds.includes('orphan'));
    assert.ok(report.duplicateIds.includes('block'));
  });
});

describe('Tolerance Stack-Up & Ring End-Gap Thermal Expansion', () => {
  it('detects ring butt risk when cold end gap is too tight at elevated wall temperature', () => {
    const safe = evaluateToleranceStackAndRingGap({
      boreIn: 4.0,
      valveLiftIn: 0.48,
      coldTopRingGapIn: 0.022,
      coldSecondRingGapIn: 0.024,
      cylinderWallTempF: 215,
      gasketThicknessIn: 0.039,
      deckClearanceIn: 0.015,
      rodLengthIn: 5.7,
      strokeIn: 3.48,
    });
    assert.equal(safe.quenchIn, 0.054);
    assert.equal(safe.ringGapStatus, 'PASS');
    assert.equal(safe.ptvStatus, 'PASS');
    const tight = evaluateToleranceStackAndRingGap({
      boreIn: 4.0,
      valveLiftIn: 0.48,
      coldTopRingGapIn: 0.014,
      coldSecondRingGapIn: 0.02,
      cylinderWallTempF: 260,
      gasketThicknessIn: 0.039,
      deckClearanceIn: 0.015,
      rodLengthIn: 5.7,
      strokeIn: 3.48,
    });
    assert.equal(tight.ringGapStatus, 'BUTT_RISK');
  });
});

describe('Side-by-Side Build Snapshot Comparison', () => {
  it('computes mass, HP/TQ, CG shift, and dyno overlay deltas between two saved builds', () => {
    const buildA = {
      id: 'a',
      name: 'Baseline Build',
      savedAt: '2026-12-05T00:00:00.000Z',
      selectedUpgradeIds: [],
      tuneParams: { ...DEFAULT_TUNE_PARAMS },
    };
    const buildB = {
      id: 'b',
      name: 'Heads + Blower Build',
      savedAt: '2026-12-05T01:00:00.000Z',
      selectedUpgradeIds: ['heads', 'blower'],
      tuneParams: { ...DEFAULT_TUNE_PARAMS, boostPsi: 6.5 },
    };
    const cmp = compareBuildSnapshots(buildA, buildB);
    assert.ok(cmp.hpDelta > 150);
    assert.ok(cmp.tqDelta > 150);
    assert.ok(cmp.dynoOverlay.length >= 15);
    assert.notEqual(cmp.massDeltaLbs, 0);
  });
});

describe('AeroForge Catalog, Powertrain, Dyno Run Sheet & Blueprint Exports', () => {
  it('includes 42 vehicles spanning 1908 Ford Model T to today and filters accurately', () => {
    assert.equal(CATALOG_VEHICLES_42.length, 42);
    assert.equal(CATALOG_VEHICLES_42[0].year, 1908);
    assert.equal(CATALOG_VEHICLES_42[0].make, 'Ford');
    assert.match(CATALOG_VEHICLES_42[0].model, /Model T/);
    assert.ok(CATALOG_VEHICLES_42[CATALOG_VEHICLES_42.length - 1].year >= 2025);
    const modelT = filterCatalogVehicles(CATALOG_VEHICLES_42, { query: 'Model T' });
    assert.equal(modelT.length, 1);
    assert.equal(modelT[0].year, 1908);
    const with3d = filterCatalogVehicles(CATALOG_VEHICLES_42, { query: '', only3dLoadable: true });
    assert.ok(with3d.length >= 10);
    assert.ok(with3d.every((v) => Boolean(v.load3dEngineId)));
  });
  it('includes all 5 required AeroForge gearboxes plus TH350 and computes exact SBC 350 CID', () => {
    for (const id of ['T56 Magnum', '9310 Carburized', 'ZF 8HP90', '8-Speed Dual-Clutch', 'TH400 Billet', 'TH350']) {
      assert.ok(GEARBOX_CONFIGS.some((g) => g.id === id), `Missing gearbox ${id}`);
    }
    assert.equal(POWERTRAIN_PRESETS.V8.cylinders, 8);
    assert.equal(POWERTRAIN_PRESETS.V8.defaultBankAngleDeg, 90);
    assert.equal(POWERTRAIN_PRESETS.V8.defaultFiringOrder, '1-8-4-3-6-5-7-2');
    assert.equal(calculatePowertrainDisplacement(4.0, 3.48, 8), 349.85);
    assert.ok(POWERTRAIN_PRESETS.V6 && POWERTRAIN_PRESETS.V10 && POWERTRAIN_PRESETS.V12);
  });
  it('caps Dyno Session Run Sheet at 60 rows with newest last and generates CSV', () => {
    let rows: DynoRunSheetRow[] = [];
    for (let i = 1; i <= 65; i++) {
      rows = appendDynoRunSheetRow(rows, {
        seq: i,
        elapsedSec: i * 2,
        timestampLabel: `00:${String(i * 2).padStart(2, '0')}`,
        rpm: 2000 + i * 25,
        torqueLbFt: 380,
        horsepower: 300,
        boostPsi: 4.5,
        afr: 12.2,
        egtF: 1280,
        oilPsi: 48,
        coolantF: 192,
        baselineLabel: "Ray's Verified Baseline (Carb)",
        faultMode: 'Nominal',
        provenance: 'MODELED',
      });
    }
    assert.equal(rows.length, 60);
    assert.equal(rows[0].seq, 6);
    assert.equal(rows[rows.length - 1].seq, 65);
    const csv = generateDynoRunSheetCsv(rows);
    assert.ok(csv.startsWith('Seq,ElapsedSec,Time,RPM'));
    assert.ok(csv.includes('65,130'));
  });
  it('exports valid Drawing Room Blueprint SVG and Future Draw DXF preserving critical features & unmeasured flags', () => {
    assert.ok(
      DRAWING_ROOM_CRITICAL_FEATURES.some((f) => f.provenance === "NEEDING RAY'S MEASUREMENT"),
    );
    const svg = generateDrawingRoomBlueprintSvg({
      title: 'SBC 350 CAMLESS + PHOENIX',
      standard: 'ISO 128 / ASME Y14.5-2018',
      projection: 'Third-Angle',
      scale: '1:50',
      sheetSize: 'A2',
      showDimensions: true,
      showHiddenSpars: true,
      showCenterlines: true,
      cadBlueprintStyle: true,
      massLbs: 328.7,
      safetyFactor: 2.1,
      cgStationIn: 118.4,
      deckApexIn: 12.763277,
      engineLabel: 'SBC 350',
    });
    assert.ok(svg.includes('<svg') && svg.includes('12.763277'));
    const dxf = generateFutureDrawDxf({
      title: 'FUTURE DRAW',
      widthIn: 24,
      heightIn: 10,
      depthIn: 9.025,
    });
    assert.ok(dxf.includes('SECTION') && dxf.includes('ENTITIES') && dxf.includes('EOF'));
  });
});
