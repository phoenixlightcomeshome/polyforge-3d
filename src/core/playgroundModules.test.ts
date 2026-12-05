import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SECTION_IDS,
  SBC_350_VERIFIED_BASELINE,
  evaluateManufacturingGate,
  verifiedSpec,
  unmappedSpec,
  type SectionId,
} from './invariants';
import {
  BASELINE_TWIN_PARAMS,
  solveLivingBlueprint,
} from './livingBlueprint';
import {
  buildSectionZipCluster,
  hydrateSectionZipCluster,
} from '../clusters/zipClusterEngine';
import {
  build14SectionMatrixNodes,
  countPopulatedSections,
} from '../clusters/sectionMatrixAdapter';
import { CoutureAppKernel } from '../devtools/coutureRegistry';
import { forgePartFromInput } from '../forge/partForgePipeline';

test('SBC 350 baseline stays locked at 385 hp / 414 lb-ft and all 14 sections exist', () => {
  assert.equal(SECTION_IDS.length, 14);
  assert.equal(SBC_350_VERIFIED_BASELINE.specs.peakHorsepower.value, 385);
  assert.equal(SBC_350_VERIFIED_BASELINE.specs.peakTorque.value, 414);
  assert.equal(SBC_350_VERIFIED_BASELINE.specs.deckClearance.status, 'UNMAPPED');
  assert.equal(SBC_350_VERIFIED_BASELINE.specs.deckClearance.value, null);
});

test('evaluateManufacturingGate hard-blocks CAM & Release when any UNMAPPED spec or missing section exists', () => {
  const all14 = new Set<SectionId>(SECTION_IDS);
  const partial13 = new Set<SectionId>(SECTION_IDS.slice(0, 13));

  const verifiedOnly = [
    verifiedSpec('s1', 'Bore', 4.0, 'in', 'Sheet', '01_BLOCK_SHORT_ASSEMBLY'),
  ];
  const withUnmapped = [
    ...verifiedOnly,
    unmappedSpec('s2', 'Deck Clearance', 'in', '01_BLOCK_SHORT_ASSEMBLY'),
  ];

  const passGate = evaluateManufacturingGate(verifiedOnly, all14);
  assert.equal(passGate.camAllowed, true);
  assert.equal(passGate.releaseForShopAllowed, true);
  assert.equal(passGate.unmappedBlockers.length, 0);
  assert.equal(passGate.missingSections.length, 0);

  const blockedByUnmapped = evaluateManufacturingGate(withUnmapped, all14);
  assert.equal(blockedByUnmapped.camAllowed, false);
  assert.equal(blockedByUnmapped.releaseForShopAllowed, false);
  assert.equal(blockedByUnmapped.unmappedBlockers.length, 1);

  const blockedByMissingSection = evaluateManufacturingGate(verifiedOnly, partial13);
  assert.equal(blockedByMissingSection.camAllowed, false);
  assert.equal(blockedByMissingSection.releaseForShopAllowed, false);
  assert.deepEqual(blockedByMissingSection.missingSections, ['14_CAM_SHOP_RELEASE']);
});

test('14-section MatrixPartNode adapter populates all 14 sections and preserves UNMAPPED specs across fflate ZIP roundtrip', () => {
  const nodes = build14SectionMatrixNodes();
  const populated = countPopulatedSections(nodes);
  assert.equal(populated.size, 14);

  const zipBytes = buildSectionZipCluster(nodes);
  assert.ok(zipBytes.byteLength > 200);

  const hydrated = hydrateSectionZipCluster(zipBytes);
  assert.equal(hydrated.manifest.baselineHp, 385);
  assert.equal(hydrated.manifest.baselineTq, 414);
  assert.equal(hydrated.manifest.sectionsPresent.length, 14);
  assert.ok(hydrated.manifest.unmappedCount > 0);

  const gate = evaluateManufacturingGate(
    hydrated.allSpecs,
    new Set(hydrated.partsBySection.keys()),
  );
  assert.equal(gate.camAllowed, false);
  assert.equal(gate.releaseForShopAllowed, false);
  assert.ok(gate.unmappedBlockers.length >= 2);
});

test('solveLivingBlueprint computes reduced-order dyno curve anchored to 385 hp / 414 lb-ft and responds to geometry deltas', () => {
  const base = solveLivingBlueprint(BASELINE_TWIN_PARAMS);
  assert.ok(Math.abs(base.displacementCuIn - 349.85) < 0.05);
  assert.ok(base.dynoCurve.length > 10);
  assert.ok(base.bandHarmonyIndex >= 0 && base.bandHarmonyIndex <= 100);

  const stroker = solveLivingBlueprint({
    ...BASELINE_TWIN_PARAMS,
    boreIn: 4.03,
    strokeIn: 3.75,
    compressionRatio: 10.8,
  });
  assert.ok(stroker.displacementCuIn > 380);
  assert.ok(stroker.peakHp > base.peakHp);
  assert.ok(stroker.deltaFromBaselineHp > 0);
});

test('Part Forge pipeline allows CAM only for verified measurements and hard-blocks idea / photo_stub', () => {
  const all14 = new Set<SectionId>(SECTION_IDS);

  const verifiedForge = forgePartFromInput(
    {
      kind: 'measurement',
      partName: 'Billet Spacer',
      section: '13_FORGE_INGESTION',
      outerDiaIn: 4.25,
      thicknessIn: 0.5,
      source: 'Mitutoyo Caliper Check #12',
    },
    all14,
  );
  assert.equal(verifiedForge.camAllowed, true);
  assert.equal(verifiedForge.releaseForShopAllowed, true);
  assert.match(verifiedForge.gcodePreview, /G90 G20 G17/);

  const ideaForge = forgePartFromInput(
    {
      kind: 'idea',
      partName: 'Concept Scoop Ring',
      section: '13_FORGE_INGESTION',
      notes: 'Rough napkin sketch',
    },
    all14,
  );
  assert.equal(ideaForge.camAllowed, false);
  assert.equal(ideaForge.releaseForShopAllowed, false);
  assert.match(ideaForge.gcodePreview, /BLOCKED/);

  const photoForge = forgePartFromInput(
    {
      kind: 'photo_stub',
      partName: 'Photo Flange',
      section: '13_FORGE_INGESTION',
      filename: 'flange.jpg',
    },
    all14,
  );
  assert.equal(photoForge.camAllowed, false);
  assert.equal(photoForge.releaseForShopAllowed, false);
});

test('CoutureAppKernel registers modules, emits telemetry, and stores specs', () => {
  const kernel = new CoutureAppKernel();
  const events: Array<{ channel: string; payload: Record<string, number | string> }> = [];
  const unsub = kernel.onTelemetry((channel, payload) => events.push({ channel, payload }));

  kernel.registerModule({
    id: 'test-twin',
    section: '12_TWIN_TELEMETRY',
    version: '1.0.0',
    solve: (rpm: number, ctx) => {
      ctx.emitTelemetry('twin.rpm', { rpm });
      ctx.registerSpec(
        verifiedSpec('kernel.rpm', 'Kernel RPM', rpm, 'rpm', 'Couture Kernel', '12_TWIN_TELEMETRY'),
      );
      return rpm * 2;
    },
  });

  const out = kernel.runModule<number, number>('test-twin', 2800);
  assert.equal(out, 5600);
  assert.equal(events.length, 1);
  assert.equal(events[0].channel, 'twin.rpm');
  assert.equal(kernel.getAllRegisteredSpecs().length, 1);
  unsub();
});
