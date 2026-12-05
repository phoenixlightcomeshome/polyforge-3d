import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CapabilityRegistry,
  defaultCapabilityRegistry,
} from './capabilityRegistry';
import { buildProvenanceAudit } from './provenance';
import {
  buildExtrudedManifoldPlateMesh,
  computeBuildClearanceDiff,
  computeParametricEngineSolidVolumes,
  exportManifoldBinaryStl,
  validateWatertightManifold,
} from './cadKernel';
import {
  generateAsmeOrthographicSheet,
  generateShopBuildPacket,
} from './draftingEngine';
import {
  calculateFeedsAndSpeeds,
  CAM_STOCK_MATERIALS,
  compileToolingGatedRs274Program,
  CutterGeometrySpec,
  evaluateCamToolingGate,
  generateCamShopCutPacket,
} from './camPostProcessor';
import {
  encodeRadianceHdr,
  floatRgbToRgbe,
  halfFloatToFloat32,
} from './hdrEncoder';
import {
  PARAMETRIC_ENGINE_PRESETS,
  parseCustomEngineJson,
  resolveParametricEngine,
} from '../data/parametricEngines';
import { AUTO_PARTS_KNOWLEDGE } from '../data/autoPartsKnowledge';
import {
  buildEvaluatedSolidSpecs,
  createInitialStudioState,
} from '../utils/studioEngine';

test('CapabilityRegistry lists all 4 domains cleanly and accepts dynamic future backends', () => {
  const registry = new CapabilityRegistry();
  assert.ok(registry.listCapabilities('drafting').length >= 3);
  assert.ok(registry.listCapabilities('cad').length >= 3);
  assert.ok(registry.listCapabilities('cam').length >= 2);
  assert.ok(registry.listCapabilities('rendering').length >= 4);

  const notYetBuilt = registry
    .listCapabilities()
    .filter((c) => c.status === 'NOT_YET_BUILT');
  assert.ok(notYetBuilt.some((c) => c.id === 'cad-nurbs-brep-step'));
  assert.ok(notYetBuilt.some((c) => c.id === 'render-bvh-pathtracing'));

  registry.registerCadKernel({
    id: 'occt-wasm-future',
    label: 'OpenCascade WASM B-Rep Kernel',
    supportsNurbsBrep: true,
    supportsWatertightManifoldCheck: true,
  });
  registry.registerRenderBackend({
    id: 'webgpu-bvh-future',
    label: 'WebGPU BVH Path-Tracer',
    supportsHalfFloatHdr: true,
    supportsProgressiveAccumulation: true,
    supportsTruePathTracing: true,
  });

  const providers = registry.getActiveProviders();
  assert.ok(providers.cad.some((k) => k.id === 'occt-wasm-future' && k.supportsNurbsBrep));
  assert.ok(providers.rendering.some((r) => r.id === 'webgpu-bvh-future' && r.supportsTruePathTracing));
  assert.ok(defaultCapabilityRegistry.listCapabilities().length >= 12);
});

test('Provenance audit detects Weiand #7136 0.0508 mismatch on SBC 350 and locks UNMAPPED specs', () => {
  const sbc350 = resolveParametricEngine('SBC 350');
  const clearReport = buildProvenanceAudit(sbc350, null);
  assert.equal(clearReport.canRunCam, true);
  assert.equal(clearReport.canReleaseForShop, true);
  assert.equal(clearReport.unmappedBlockers.length, 0);
  assert.ok(clearReport.conflicts.some((c) => c.conflictFlag?.includes('0.0508')));
  assert.ok(clearReport.counts.sourced >= 10);
  assert.ok(clearReport.counts.calculated >= 3);
  assert.ok(clearReport.counts.assumed >= 1);

  // Unmapped part blocks release
  const unmappedPart = AUTO_PARTS_KNOWLEDGE.find((p) => p.id === 'part-eng-hbeam-rod-5700');
  assert.ok(unmappedPart);
  const blockedByPart = buildProvenanceAudit(sbc350, unmappedPart);
  assert.equal(blockedByPart.canReleaseForShop, false);
  assert.equal(blockedByPart.canRunCam, false);

  // Unmapped custom engine or Rev B blocks release
  const revB = PARAMETRIC_ENGINE_PRESETS.find((e) => e.id.includes('REV B'));
  if (revB) {
    const revBAudit = buildProvenanceAudit(revB, null);
    assert.equal(revBAudit.canRunCam, false);
    assert.equal(revBAudit.canReleaseForShop, false);
    assert.ok(revBAudit.unmappedBlockers.length > 0);
  }

  const parsed = parseCustomEngineJson(
    JSON.stringify({
      name: 'Unmapped Test V8',
      layout: 'V',
      cylinders: 8,
      bankAngleDeg: 90,
      boreIn: 4.03,
      strokeIn: 3.48,
    }),
  );
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    const customAudit = buildProvenanceAudit(parsed.spec, null);
    assert.equal(customAudit.canRunCam, false);
    assert.equal(customAudit.canReleaseForShop, false);
    assert.ok(customAudit.unmappedBlockers.length > 0);
  }
});

test('CAD kernel computes parametric solid volumes and exports verified watertight binary STL meshes (genus 0 & genus 1)', () => {
  const vols = computeParametricEngineSolidVolumes({
    boreIn: 4.0,
    strokeIn: 3.48,
    deckHeightIn: 9.025,
    rodLengthIn: 5.7,
    camLiftIn: 0.48,
    cylinders: 8,
    bankAngleDeg: 90,
    layout: 'V',
  });
  assert.equal(vols.sweptDisplacementIn3, 349.848);
  assert.ok(vols.sweptDisplacementCc > 5700 && vols.sweptDisplacementCc < 5740);
  assert.ok(vols.blockSolidVolumeIn3 > 200);
  assert.ok(vols.totalMetalVolumeIn3 > vols.blockSolidVolumeIn3);
  assert.ok(vols.estimatedDryMassLbs > 180);

  // Genus-0 solid plate (no center hole) -> Euler χ = 2
  const solidMesh = buildExtrudedManifoldPlateMesh('SolidPlate', {
    widthIn: 8.5,
    heightIn: 8.5,
    depthIn: 0.75,
    holeCount: 0,
    holeDiaIn: 0,
  });
  const solidReport = validateWatertightManifold(solidMesh);
  assert.equal(solidReport.isWatertight, true);
  assert.equal(solidReport.boundaryEdges, 0);
  assert.equal(solidReport.nonManifoldEdges, 0);
  assert.equal(solidReport.eulerCharacteristic, 2);
  assert.ok(Math.abs(solidReport.signedVolumeIn3 - 8.5 * 8.5 * 0.75) < 0.05);

  // Genus-1 hollow flange (center bore) -> Euler χ = 0
  const boredMesh = buildExtrudedManifoldPlateMesh('DockingFlange', {
    widthIn: 8.5,
    heightIn: 8.5,
    depthIn: 0.75,
    holeCount: 1,
    holeDiaIn: 4.0,
  });
  const boredReport = validateWatertightManifold(boredMesh);
  assert.equal(boredReport.isWatertight, true);
  assert.equal(boredReport.boundaryEdges, 0);
  assert.equal(boredReport.nonManifoldEdges, 0);
  assert.equal(boredReport.eulerCharacteristic, 0);
  assert.ok(boredReport.signedVolumeIn3 > 35 && boredReport.signedVolumeIn3 < 50);

  const stlBytes = exportManifoldBinaryStl(boredMesh);
  assert.equal(stlBytes.byteLength, 84 + boredMesh.triangles.length * 50);
  const view = new DataView(stlBytes.buffer);
  assert.equal(view.getUint32(80, true), boredMesh.triangles.length);
});

test('CAD kernel computes build snapshot clearance deltas across stroker + cam + mill upgrades', () => {
  const sbc350 = resolveParametricEngine('SBC 350');
  const buildA = {
    id: 'a',
    name: 'Verified Stock SBC 350',
    savedAt: '2026-01-01',
    upgradeIds: [] as string[],
  };
  const buildB = {
    id: 'b',
    name: '383 Stroker + Hot Cam + Deck Mill',
    savedAt: '2026-01-02',
    upgradeIds: ['stroker', 'cam', 'mill'],
  };

  const diff = computeBuildClearanceDiff(buildA, buildB, sbc350);
  assert.ok(diff.quenchDeltaIn < 0, 'Deck mill reduces quench distance');
  assert.ok(diff.ptvDeltaIn < 0, 'Higher cam lift reduces piston-to-valve clearance');
  assert.ok(diff.rodSweepDeltaIn < 0, 'Longer stroke reduces rod-to-block sweep margin');
  assert.ok(diff.hotTopRingGapDeltaIn < 0 || diff.hotTopRingGapDeltaIn !== 0);
});

test('Drafting engine builds ASME Y14.5M-2018 3-view + iso SVG & UNMAPPED-gated build packet', () => {
  const sbc350 = resolveParametricEngine('SBC 350');
  const st = createInitialStudioState();
  const dummyPlate = buildEvaluatedSolidSpecs(st.features, st.features.length - 1, st.parameters, st.sketchDimensions);
  const sheetIn = generateAsmeOrthographicSheet({
    engine: sbc350,
    solidSpecs: dummyPlate,
    activeSpacePartId: 'custom-flange',
    units: 'in',
    projection: 'Third-Angle',
    revision: 'REV B',
  });
  assert.equal(sheetIn.releaseEligible, true);
  assert.equal(sheetIn.standard, 'ASME Y14.5M-2018');
  assert.match(sheetIn.svgMarkup, /TOP PLAN VIEW/);
  assert.match(sheetIn.svgMarkup, /SPAN W: 19\.675"/);
  assert.doesNotMatch(sheetIn.svgMarkup, /SPAN W: 2\.500"/);

  const spacePlateSheet = generateAsmeOrthographicSheet({
    engine: sbc350,
    solidSpecs: dummyPlate,
    activeSpacePartId: 'docking-flange',
    units: 'in',
    projection: 'Third-Angle',
    revision: 'REV B',
  });
  assert.match(spacePlateSheet.svgMarkup, /SPAN W: 2\.500"/);
  assert.match(sheetIn.svgMarkup, /FRONT ELEVATION \[DATUM A\]/);
  assert.match(sheetIn.svgMarkup, /ISOMETRIC VIEW/);
  assert.match(sheetIn.svgMarkup, /GD&amp;T CALLOUTS/);
  assert.match(sheetIn.svgMarkup, /REV B/);

  const sheetMm = generateAsmeOrthographicSheet({
    engine: sbc350,
    units: 'mm',
    projection: 'First-Angle',
    revision: 'REV C',
  });
  assert.equal(sheetMm.units, 'mm');
  assert.match(sheetMm.svgMarkup, /101\.60 mm/); // 4.000 in bore in mm

  const packet = generateShopBuildPacket({ engine: sbc350, units: 'in', revision: 'REV B' });
  assert.equal(packet.releaseEligible, true);
  assert.ok(packet.partsList.length >= 6);
  assert.match(packet.htmlDocument, /POLYFORGE 3D BUILD PACKET/);
  assert.match(packet.htmlDocument, /SHOP RELEASE ELIGIBLE/);

  const unmappedPart = AUTO_PARTS_KNOWLEDGE.find((p) => p.id === 'part-eng-hbeam-rod-5700');
  assert.ok(unmappedPart);
  const blockedPacket = generateShopBuildPacket({
    engine: sbc350,
    autoPart: unmappedPart,
    units: 'in',
  });
  assert.equal(blockedPacket.releaseEligible, false);
  assert.match(blockedPacket.htmlDocument, /NO RELEASE FOR SHOP/);
});

test('CAM post processor enforces stock, cutter geometry, flute LOC, calipers, and UNMAPPED gates before RS-274 output', () => {
  const stock = CAM_STOCK_MATERIALS[0]; // 6061-T6
  const cutter: CutterGeometrySpec = {
    id: 'em-050-3fl',
    name: '1/2" 3-Flute Carbide Endmill',
    diameterIn: 0.5,
    flutes: 3,
    fluteLengthIn: 1.0,
    stickoutIn: 1.5,
    substrate: 'Carbide',
  };

  const feeds = calculateFeedsAndSpeeds(stock, cutter);
  assert.ok(feeds.recommendedRpm >= 6000 && feeds.recommendedFeedIpm > 40);

  // Blocked initially if stock or cutter or calipers not confirmed
  const blockedGate = evaluateCamToolingGate({
    stockMaterialConfirmed: false,
    cutterGeometryConfirmed: true,
    calipersVerified: true,
    engineCanRunCam: true,
    partCanReleaseForShop: true,
    cutter,
    cutDepthIn: 0.25,
  });
  assert.equal(blockedGate.allowed, false);
  assert.ok(blockedGate.blockingReasons.some((r) => /Stock alloy/i.test(r)));

  // Blocked if cut depth > flute length
  const overDepthGate = evaluateCamToolingGate({
    stockMaterialConfirmed: true,
    cutterGeometryConfirmed: true,
    calipersVerified: true,
    engineCanRunCam: true,
    partCanReleaseForShop: true,
    cutter,
    cutDepthIn: 1.25,
  });
  assert.equal(overDepthGate.allowed, false);
  assert.ok(overDepthGate.blockingReasons.some((r) => /flute length/i.test(r)));

  const lockedGcode = compileToolingGatedRs274Program({
    wcs: 'G54',
    strategy: 'Adaptive 3D Clearing',
    stock,
    stockDimsIn: [8.5, 8.5, 0.75],
    cutter,
    spindleRpm: feeds.recommendedRpm,
    feedRateIpm: feeds.recommendedFeedIpm,
    cutDepthIn: 0.25,
    segments: [{ x: 0, y: 0, z: -0.25, rapid: false }],
    gate: blockedGate,
  });
  assert.match(lockedGcode, /LOCKED BY TOOLING\/STOCK\/UNMAPPED GATE/);
  assert.doesNotMatch(lockedGcode, /M03 S/);

  // Allowed when all gates pass
  const allowedGate = evaluateCamToolingGate({
    stockMaterialConfirmed: true,
    cutterGeometryConfirmed: true,
    calipersVerified: true,
    engineCanRunCam: true,
    partCanReleaseForShop: true,
    cutter,
    cutDepthIn: 0.25,
  });
  assert.equal(allowedGate.allowed, true);

  const unlockedGcode = compileToolingGatedRs274Program({
    wcs: 'G54',
    strategy: 'Adaptive 3D Clearing',
    stock,
    stockDimsIn: [8.5, 8.5, 0.75],
    cutter,
    spindleRpm: feeds.recommendedRpm,
    feedRateIpm: feeds.recommendedFeedIpm,
    cutDepthIn: 0.25,
    segments: [{ x: 1.5, y: 1.5, z: -0.25, rapid: false }],
    gate: allowedGate,
  });
  assert.match(unlockedGcode, /RS-274D SETUP SHEET/);
  assert.match(unlockedGcode, /G54/);

  const cutPacket = JSON.parse(
    generateCamShopCutPacket({
      engineName: 'SBC 350',
      revision: 'REV B',
      wcs: 'G54',
      strategy: 'Adaptive 3D Clearing',
      stock,
      stockDimsIn: [8.5, 8.5, 0.75],
      cutter,
      spindleRpm: feeds.recommendedRpm,
      feedRateIpm: feeds.recommendedFeedIpm,
      cutDepthIn: 0.25,
      rs274Program: unlockedGcode,
      gate: allowedGate,
    }),
  );
  assert.equal(cutPacket.gateAllowed, true);
  assert.ok(cutPacket.mfgMatrixSummary.routedPartCount >= 3);
});

test('HDR encoder unpacks IEEE-754 half-floats and writes valid Radiance 32-bit RGBE .hdr binaries', () => {
  // 0x3c00 = 1.0, 0x4000 = 2.0, 0x3800 = 0.5, 0x0000 = 0.0
  assert.equal(halfFloatToFloat32(0x3c00), 1.0);
  assert.equal(halfFloatToFloat32(0x4000), 2.0);
  assert.equal(halfFloatToFloat32(0x3800), 0.5);
  assert.equal(halfFloatToFloat32(0x0000), 0);

  const [r, g, b, e] = floatRgbToRgbe(2.0, 0.5, 0.0);
  assert.ok(r >= 128 && r <= 255);
  assert.ok(g > 0 && b === 0 && e > 128);

  const halfPixels = new Uint16Array([
    0x3c00, 0x3800, 0x0000, 0x3c00, // row 0 (bottom)
    0x4000, 0x3c00, 0x3800, 0x3c00, // row 1 (top)
  ]);
  const hdrBytes = encodeRadianceHdr(1, 2, halfPixels, 1.0);
  const decodedHeader = new TextDecoder().decode(hdrBytes.subarray(0, hdrBytes.byteLength - 8));
  assert.match(decodedHeader, /^#\?RADIANCE/);
  assert.match(decodedHeader, /FORMAT=32-bit_rle_rgbe/);
  assert.match(decodedHeader, /-Y 2 \+X 1/);
  // Exact 8 bytes of RGBE payload (2 pixels * 4 bytes)
  assert.equal(hdrBytes.byteLength, new TextEncoder().encode(decodedHeader).byteLength + 8);
});
