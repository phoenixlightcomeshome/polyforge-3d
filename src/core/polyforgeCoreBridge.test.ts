// polyforge-app/src/core/polyforgeCoreBridge.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { SECTION_IDS, verifiedSpec, type SectionId } from './invariants';
import { BASELINE_TWIN_PARAMS } from './livingBlueprint';
import {
  PART_SECTION_MAPPING_STATUS,
  auditWorkbenchAndSectionLocks,
  createPolyForgeKernel,
  getPolyForgeBaselineSummary,
  type DynoSimulationModuleOutput,
  type FullManufacturingGateReport,
} from './polyforgeCoreBridge';

test('Living Blueprint hits exact 385.0 hp / 414.0 lb-ft (+0 deltas) at BASELINE_TWIN_PARAMS', () => {
  const summary = getPolyForgeBaselineSummary();
  assert.equal(summary.verifiedBaseline.horsepower, 385);
  assert.equal(summary.verifiedBaseline.torqueLbFt, 414);
  assert.equal(summary.revBPrototype.horsepower, 275);
  assert.equal(summary.revBPrototype.torqueLbFt, 325.4);
  assert.equal(summary.twinAtBaseline.peakHp, 385.0);
  assert.equal(summary.twinAtBaseline.peakTorqueLbFt, 414.0);
  assert.equal(summary.twinAtBaseline.deltaFromBaselineHp, 0);
  assert.equal(summary.twinAtBaseline.deltaFromBaselineTq, 0);
  assert.match(summary.twinAtBaseline.modelScopeNote, /NOT 1D GT-Power/i);
});

test('14 WORKBENCH_TABS and 14 SECTION_IDS stay intact without inventing part-to-section mapping', () => {
  const lock = auditWorkbenchAndSectionLocks();
  assert.equal(lock.workbenchTabCount, 14);
  assert.equal(lock.coreSectionCount, 14);
  assert.equal(lock.all14WorkbenchTabsIndexed, true);
  assert.equal(lock.all14CoreSectionsPresent, true);
  assert.equal(lock.partSectionMappingStatus, PART_SECTION_MAPPING_STATUS);
  assert.equal(PART_SECTION_MAPPING_STATUS, 'PENDING_RAYS_DECISION');
});

test('CoutureAppKernel executes dyno simulation and manufacturing gate with hard unmapped blocks', () => {
  const kernel = createPolyForgeKernel();
  const telemetryLog: string[] = [];
  const off = kernel.onTelemetry((channel) => telemetryLog.push(channel));

  const twin = kernel.runModule('polyforge.living-blueprint', BASELINE_TWIN_PARAMS);
  assert.equal((twin as ReturnType<typeof getPolyForgeBaselineSummary>['twinAtBaseline']).peakHp, 385.0);

  const dynoOut = kernel.runModule('polyforge.dyno-simulation', {
    dyno: { baselineId: 'ray-carb' },
    faultMode: 'Nominal',
    faultInput: { rpm: 3800, loadPct: 80 },
  }) as DynoSimulationModuleOutput;
  assert.equal(dynoOut.curve.peakHp, 385);
  assert.equal(dynoOut.curve.peakHpRpm, 5500);
  assert.equal(dynoOut.curve.peakTorqueLbFt, 414.0);
  assert.equal(dynoOut.curve.peakTorqueRpm, 3800);
  assert.equal(dynoOut.curve.curveProvenance, 'Illustrative');
  assert.ok(dynoOut.fault?.assumptionsDisclosure.includes('always verify physical engine sensors'));
  assert.ok(dynoOut.anchorAudit.findings.some((f) => f.code === 'AEROFORGE_REVB_LABEL_MISMATCH'));

  const blockedGate = kernel.runModule(
    'polyforge.manufacturing-gate',
    {},
  ) as FullManufacturingGateReport;
  assert.equal(blockedGate.relationshipIntegrity.passedReleaseGate, true);
  assert.equal(blockedGate.camAllowed, false);
  assert.equal(blockedGate.releaseForShopAllowed, false);
  assert.ok(blockedGate.ledgerUnmeasuredRows.length >= 4);
  assert.ok(blockedGate.blockers.length >= 5);

  const cleanSpecs = SECTION_IDS.map((sec) =>
    verifiedSpec(`test.${sec}`, `Verified ${sec}`, 1, 'unit', 'Shop Verified', sec, 'SOURCED'),
  );
  const cleanGate = kernel.runModule('polyforge.manufacturing-gate', {
    specs: cleanSpecs,
    loadedSections: new Set<SectionId>(SECTION_IDS),
    includeLedgerBlockers: false,
  }) as FullManufacturingGateReport;
  assert.equal(cleanGate.camAllowed, true);
  assert.equal(cleanGate.releaseForShopAllowed, true);

  off();
  assert.ok(telemetryLog.includes('telemetry:living-blueprint'));
  assert.ok(telemetryLog.includes('telemetry:dyno-simulation'));
  assert.ok(telemetryLog.includes('telemetry:fault-simulation'));
  assert.ok(telemetryLog.includes('telemetry:manufacturing-gate'));
});
