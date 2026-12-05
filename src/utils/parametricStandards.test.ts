import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditEngineVerification,
  computeEngineDerivedSpecs,
  computeManufacturingStandardsForEngine,
  PARAMETRIC_ENGINE_PRESETS,
  parseCustomEngineJson,
  resolveParametricEngine,
} from '../data/parametricEngines';
import {
  AUTO_PARTS_KNOWLEDGE,
  AUTO_SYSTEM_DOMAINS,
  auditPartKnowledgeVerification,
} from '../data/autoPartsKnowledge';

test('SBC 350 verified baseline resolves to 349.85 CID, 12.763277 apex, 0.054 quench and clears CAM gate', () => {
  const sbc = resolveParametricEngine('SBC 350');
  const derived = computeEngineDerivedSpecs(sbc);
  assert.equal(derived.displacementCid, 349.85);
  assert.equal(derived.deckApexIn, 12.763277);
  assert.equal(derived.quenchIn, 0.054);
  assert.equal(derived.cylindersPerBank, 4);

  const audit = auditEngineVerification(sbc);
  assert.equal(audit.canRunCam, true);
  assert.equal(audit.canReleaseForShop, true);
  assert.equal(audit.unmappedFields.length, 0);
});

test('Inline-6 and Boxer-4 presets reshape geometry metrics cleanly', () => {
  const inline6 = resolveParametricEngine('INLINE-6 2JZ');
  const inlineDerived = computeEngineDerivedSpecs(inline6);
  assert.equal(inline6.layout, 'Inline');
  assert.equal(inlineDerived.cylindersPerBank, 6);
  assert.ok(inlineDerived.deckApexIn !== null && inlineDerived.deckApexIn > 8);

  const boxer4 = resolveParametricEngine('AERO-TURB-4');
  const boxerDerived = computeEngineDerivedSpecs(boxer4);
  assert.equal(boxer4.layout, 'Boxer');
  assert.equal(boxer4.bankAngleDeg, 180);
  assert.equal(boxerDerived.cylindersPerBank, 2);

  assert.ok(PARAMETRIC_ENGINE_PRESETS.length >= 12);
});

test('parseCustomEngineJson never fabricates omitted dimensions and hard-blocks CAM & shop release', () => {
  const res = parseCustomEngineJson(
    JSON.stringify({
      name: 'Custom Shop V8',
      layout: 'V',
      cylinders: 8,
      bankAngleDeg: 90,
      boreIn: 4.125,
      strokeIn: 3.75,
    }),
  );
  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.spec.boreIn, 4.125);
  assert.equal(res.spec.strokeIn, 3.75);
  assert.equal(res.spec.deckHeightIn, null);
  assert.equal(res.spec.portSpacingIn, null);
  assert.equal(res.spec.provenance.deckHeightIn.status, 'UNMAPPED');

  const audit = auditEngineVerification(res.spec);
  assert.equal(audit.canRunCam, false);
  assert.equal(audit.canReleaseForShop, false);
  assert.ok(audit.unmappedFields.some((u) => u.key === 'deckHeightIn'));
});

test('all 10 automotive part domains are populated and enforce UNMAPPED release gating', () => {
  for (const domain of AUTO_SYSTEM_DOMAINS) {
    const items = AUTO_PARTS_KNOWLEDGE.filter((p) => p.system === domain);
    assert.ok(items.length >= 2, `Expected at least 2 parts in domain ${domain}`);
    for (const part of items) {
      assert.ok(part.howItWorksInVehicle.trim().length > 15);
      assert.ok(part.specs.length >= 3);
    }
  }

  const rodPart = AUTO_PARTS_KNOWLEDGE.find((p) => p.id === 'part-eng-hbeam-rod-5700');
  assert.ok(rodPart);
  const rodAudit = auditPartKnowledgeVerification(rodPart);
  assert.equal(rodAudit.canReleaseForShop, false);
  assert.ok(rodAudit.unmappedSpecs.some((s) => s.status === 'UNMAPPED'));

  const verifiedPart = AUTO_PARTS_KNOWLEDGE.find((p) => p.id === 'part-eng-forged-crank-350');
  assert.ok(verifiedPart);
  assert.equal(auditPartKnowledgeVerification(verifiedPart).canReleaseForShop, true);
});

test('computeManufacturingStandardsForEngine generates ANSI/ISO/ASME/SAE specs cleanly', () => {
  const ls3 = resolveParametricEngine('LS3 6.2L');
  const stds = computeManufacturingStandardsForEngine(ls3);
  assert.match(stds.cylinderBoreToleranceIn, /ISO 286 H6/);
  assert.match(stds.deckFlatnessGdt, /ASME Y14\.5/);
  assert.match(stds.pistonToWallClearanceIn, /ANSI B4\.1/);
});
