import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENGINE_ANCHOR_PROFILES,
  calculateCrankKinematics,
  calculateCrankKinematicsForAnchor,
  calculateGasketMetrics,
  applyUpgradesToSpec,
  applyUpgradesToAnchor,
  evaluateTuneState,
  evaluateTuneStateForAnchor,
  computeDrivetrainTorque,
  evaluateToleranceFitCheck,
  calculateCircularFlangeBoltPattern,
  evaluateSelfChecks,
  auditSbc350AnchorConsistency,
} from './engineMath';
import {
  generateGasketAsciiStl,
  generateGasketDxf,
  generateGasketMbdJson,
} from './exportGenerators';
import {
  DRIVETRAIN_PATTERNS,
  MODIFY_UPGRADES,
  MFG_MATRIX_PARTS,
  DEFAULT_TUNE_PARAMS,
  AEROSPACE_ALLOYS,
  RAYS_VERIFIED_BASELINE,
  MANIFOLD_FIT_DATA,
  AEROFORGE_MODELS_38,
  AEROFORGE_ENGINES_12,
  AEROFORGE_TRANSMISSIONS_20,
  AEROFORGE_LESSONS_12,
  ENGINE_BLOCK_7_TABS,
  MANIFOLD_SEQUENCE_16,
  CAMLESS_HEAD_CALLOUTS,
  ENGINE_3D_PROFILES,
  ENGINE_CATALOG,
} from '../data/sbc350Data';

test('crank kinematics reaches TDC at 0 deg and BDC at 180 deg with rod ratio 1.48', () => {
  const tdc = calculateCrankKinematics(0, 2000, 3.48, 5.15);
  assert.equal(Number(tdc.pistonHeightIn.toFixed(2)), 3.48);
  assert.equal(Number(tdc.pistonVelocityFtMin.toFixed(1)), 0);
  assert.equal(tdc.rodRatio, 1.48);
  assert.equal(tdc.rodRatioFlag, true);
  assert.equal(tdc.activeFiringCylinder, 1);
  assert.equal(tdc.camAngleDeg, 0);
  const bdc = calculateCrankKinematics(180, 2000, 3.48, 5.15);
  assert.equal(Number(bdc.pistonHeightIn.toFixed(2)), 0);
  assert.equal(bdc.activeFiringCylinder, 4);
  assert.equal(bdc.camAngleDeg, 90);
});

test('saved cam rule sets cam rotation to crank angle x 0.5 across 720 deg cycle', () => {
  const k90 = calculateCrankKinematics(90, 2000);
  assert.equal(k90.camAngleDeg, 45);
  const k540 = calculateCrankKinematics(540, 2000);
  assert.equal(k540.camAngleDeg, 270);
});

test('gasket parametric metrics match 17.66 in3 and 1.75 lbs at default 24x10x0.25', () => {
  const metrics = calculateGasketMetrics(24.0, 10.0, 0.5, 0.75, 0.25, 3);
  assert.equal(metrics.volumeIn3, 17.66);
  assert.equal(metrics.estWeightLbs, 1.75);
  assert.equal(metrics.status, 'DFM ADVISORY READY');
  assert.equal(metrics.profileFlag, '1 unclosed profile');
});

test('modify upgrades accumulate cost, HP, torque, and compression accurately', () => {
  const base = applyUpgradesToSpec([], MODIFY_UPGRADES);
  assert.equal(base.horsepower, 275);
  assert.equal(base.torqueLbFt, 325.4);
  assert.equal(base.totalUpgradeCost, 0);
  const boosted = applyUpgradesToSpec(['cam', 'headers'], MODIFY_UPGRADES);
  assert.equal(boosted.totalUpgradeCost, 485 + 680);
  assert.equal(boosted.horsepower, 275 + 38 + 24);
  assert.equal(boosted.torqueLbFt, 371.4);
});

test('drivetrain dataset has 28 patterns with exactly 3 OVER RATED TORQUE including 4X4/6L80E/37x12.5', () => {
  assert.equal(DRIVETRAIN_PATTERNS.length, 28);
  const flagged = DRIVETRAIN_PATTERNS.filter((r) => r.overRatedTorque);
  assert.equal(flagged.length, 3);
  const targetRow = DRIVETRAIN_PATTERNS.find(
    (r) =>
      r.vehicleClass === '4X4' &&
      r.transmission === '6L80E' &&
      r.tireSize === '37x12.5',
  );
  assert.ok(targetRow);
  assert.equal(targetRow.computedTorqueLbFt, 1350.0);
  assert.equal(targetRow.ratedLimitLbFt, 1350);
  assert.equal(targetRow.overRatedTorque, true);
  const recalc = computeDrivetrainTorque(325.4, 4.03, 1.029464, 1350);
  assert.equal(recalc.computedTorqueLbFt, 1350.0);
  assert.equal(recalc.overRatedTorque, true);
});

test('MFG matrix totals equal $12,750 across 3 routed parts', () => {
  assert.equal(MFG_MATRIX_PARTS.length, 3);
  const total = MFG_MATRIX_PARTS.reduce((acc, p) => acc + p.unitCost, 0);
  assert.equal(total, 12750);
});

test('tune advisory evaluates default parameters with all checks OK', () => {
  const res = evaluateTuneState(DEFAULT_TUNE_PARAMS);
  assert.equal(res.checklist.length, 5);
  assert.equal(res.checklist.every((c) => c.status === 'OK'), true);
});

test('aerospace alloys reference table contains 12 entries including required 5 alloys', () => {
  assert.equal(AEROSPACE_ALLOYS.length, 12);
  for (const name of ['6061-T6', '7075-T6', 'Ti-6Al-4V', '4130 steel', 'Inconel 718']) {
    assert.ok(AEROSPACE_ALLOYS.some((a) => a.alloy === name), `Missing alloy ${name}`);
  }
});

test('tolerance fit-check tool classifies and validates fit tolerances', () => {
  const passRes = evaluateToleranceFitCheck(0.75, 0.002);
  assert.equal(passRes.valid, true);
  assert.equal(passRes.passesAppChecks, true);
  assert.match(passRes.fitClass, /Precision CNC Running Fit/);
  const failRes = evaluateToleranceFitCheck(0.75, 0.05);
  assert.equal(failRes.valid, true);
  assert.equal(failRes.passesAppChecks, false);
});

test('sketch export generators produce valid MBD JSON, STL, and DXF outputs', () => {
  const input = {
    partName: 'SBC Head Gasket',
    partNumber: 'QF-HG-350-A',
    widthIn: 24,
    heightIn: 10,
    filletIn: 0.5,
    holeDiaIn: 0.75,
    thicknessIn: 0.25,
    holeCount: 3,
    volumeIn3: 17.66,
    estWeightLbs: 1.75,
  };
  const json = JSON.parse(generateGasketMbdJson(input));
  assert.equal(json.dimensions.widthIn, 24);
  const stl = generateGasketAsciiStl(input);
  assert.ok(stl.startsWith('solid QF-HG-350-A'));
  assert.ok(stl.endsWith('endsolid QF-HG-350-A'));
  const dxf = generateGasketDxf(input);
  assert.ok(dxf.includes('ENTITIES'));
  assert.ok(dxf.includes('CIRCLE'));
});

test("Ray's verified baseline, manifold fit 12.763277 apex, AeroForge packet counts, and selfCheck pass", () => {
  assert.equal(RAYS_VERIFIED_BASELINE.displacementCid, 349.85);
  assert.equal(RAYS_VERIFIED_BASELINE.quenchIn, 0.054);
  assert.equal(RAYS_VERIFIED_BASELINE.carbHp, 385);
  assert.equal(RAYS_VERIFIED_BASELINE.mpfiHp, 408);
  assert.equal(MANIFOLD_FIT_DATA.derivedDeckApexIn, 12.763277);
  assert.equal(AEROFORGE_MODELS_38.length, 38);
  assert.equal(AEROFORGE_ENGINES_12.length, 12);
  assert.equal(AEROFORGE_TRANSMISSIONS_20.length, 20);
  assert.equal(AEROFORGE_LESSONS_12.length, 12);
  assert.equal(ENGINE_BLOCK_7_TABS.length, 7);
  assert.equal(MANIFOLD_SEQUENCE_16.length, 16);
  const bolt = calculateCircularFlangeBoltPattern(4.0, 6);
  assert.equal(bolt.scope, 'CIRCULAR_FLANGE_ONLY');
  assert.equal(bolt.points.length, 6);
  const checks = evaluateSelfChecks({
    camAngleSampleCrank90: calculateCrankKinematics(90, 2000).camAngleDeg,
    deckApexHeightIn: MANIFOLD_FIT_DATA.derivedDeckApexIn,
    portSpacingDerived: false,
    boltCircleScope: bolt.scope,
    unmeasuredGapCount: MANIFOLD_FIT_DATA.measurementGaps.length,
    verifiedAlloyCount: AEROSPACE_ALLOYS.length,
  });
  assert.equal(checks.filter((c) => c.status === 'PASS').length, 5);
  assert.equal(checks.find((c) => c.id === 'sc-unmeasured')?.status, 'UNVERIFIED');
  assert.equal(CAMLESS_HEAD_CALLOUTS.length, 13);
  const calloutLabels = CAMLESS_HEAD_CALLOUTS.map((c) => c.label);
  assert.ok(calloutLabels.includes('EFI injector rail'));
  assert.ok(calloutLabels.includes('4.400 in. bore spacing'));
  assert.ok(calloutLabels.includes('Waterproof connectors'));
  for (const eng of AEROFORGE_ENGINES_12) {
    assert.ok(ENGINE_3D_PROFILES[eng.id], `Missing 3D profile for engine ${eng.id}`);
  }
  const pocketGasket = calculateGasketMetrics(24, 10, 0.5, 0.75, 0.25, 3, 0.1);
  assert.ok(pocketGasket.volumeIn3 < 17.66);
});

test('explicit anchor separation keeps Verified Baseline (385/414, 5.700" rod) distinct from Rev B (275/325.4, 5.15" rod)', () => {
  const locked = ENGINE_ANCHOR_PROFILES['verified-baseline'];
  const revB = ENGINE_ANCHOR_PROFILES['rev-b-prototype'];
  assert.equal(locked.horsepower, 385);
  assert.equal(locked.torqueLbFt, 414);
  assert.equal(locked.rodLengthIn, 5.7);
  assert.equal(locked.compressionRatio, null);
  assert.equal(revB.horsepower, 275);
  assert.equal(revB.torqueLbFt, 325.4);
  assert.equal(revB.rodLengthIn, 5.15);
  const kinLocked = calculateCrankKinematicsForAnchor(90, 3800, 'verified-baseline');
  assert.equal(kinLocked.rodLengthIn, 5.7);
  assert.equal(kinLocked.rodRatio, 1.64);
  assert.equal(kinLocked.rodRatioFlag, false);
  const kinRevB = calculateCrankKinematicsForAnchor(90, 3700, 'rev-b-prototype');
  assert.equal(kinRevB.rodLengthIn, 5.15);
  assert.equal(kinRevB.rodRatio, 1.48);
  assert.equal(kinRevB.rodRatioFlag, true);
  const unmodLocked = applyUpgradesToAnchor('verified-baseline', [], MODIFY_UPGRADES);
  assert.equal(unmodLocked.horsepower, 385);
  assert.equal(unmodLocked.torqueLbFt, 414);
  assert.equal(unmodLocked.provenance, 'SOURCED');
  assert.equal(unmodLocked.compressionRatio, null);
  const boostedLocked = applyUpgradesToAnchor('verified-baseline', ['cam'], MODIFY_UPGRADES);
  assert.equal(boostedLocked.horsepower, 385 + 38);
  assert.equal(boostedLocked.provenance, 'CONCEPT');
  const tuneLocked = evaluateTuneStateForAnchor('verified-baseline', DEFAULT_TUNE_PARAMS);
  assert.equal(tuneLocked.anchorId, 'verified-baseline');
  assert.equal(tuneLocked.provenance, 'CONCEPT');
  const audit = auditSbc350AnchorConsistency({
    catalogEntries: ENGINE_CATALOG,
    aeroforgeEngines: AEROFORGE_ENGINES_12,
  });
  assert.ok(audit.findings.some((f) => f.code === 'AEROFORGE_REVB_LABEL_MISMATCH'));
  assert.ok(audit.findings.some((f) => f.code === 'CATALOG_REVB_SEPARATION_ACTIVE'));
});
