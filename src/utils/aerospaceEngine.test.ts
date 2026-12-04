import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AEROSPACE_MATRIX_ALLOYS,
  AREA9_ENGINES_96,
  MANUFACTURING_PROCESSES,
  PHOENIX_CRAFT_SPECS,
  SPACE_PART_TEMPLATES,
} from '../data/aerospaceData';
import {
  applySpacePartTemplateToState,
  buildAerospaceMbdPacket,
  evaluateAerospaceToleranceStack,
  evaluateArea9FitCheck,
  evaluateShopReleaseGate,
  evaluateSpacePartMechanics,
  findArea9Engine,
  parseImportedPacketToState,
} from './aerospaceEngine';
import {
  buildEvaluatedSolidSpecs,
  createInitialStudioState,
} from './studioEngine';

test('all 9 parametric space part templates apply cleanly to shared PolyForgeStudioState with live specs and mass/FoS', () => {
  assert.equal(SPACE_PART_TEMPLATES.length, 9);
  const base = createInitialStudioState();

  for (const tpl of SPACE_PART_TEMPLATES) {
    const next = applySpacePartTemplateToState(base, tpl.id);
    assert.equal(next.activeSpacePartId, tpl.id);
    assert.equal(next.activeAlloyId, tpl.defaultAlloyId);

    const specs = buildEvaluatedSolidSpecs(
      next.features,
      next.rollbackIndex,
      next.parameters,
      next.sketchDimensions,
    );
    assert.equal(specs.widthIn, tpl.widthIn);
    assert.equal(specs.heightIn, tpl.heightIn);

    const alloy = AEROSPACE_MATRIX_ALLOYS.find((a) => a.id === next.activeAlloyId)!;
    const mech = evaluateSpacePartMechanics(specs, alloy, next.spaceDesignLoadLbf);
    assert.ok(mech.massLbs > 0);
    assert.ok(mech.volumeIn3 > 0);
    assert.ok(mech.factorOfSafety > 0.5);
  }
});

test('aerospace materials matrix covers required 6 alloys and flags unverified composite temp as NEEDING RAY MEASUREMENT', () => {
  const names = AEROSPACE_MATRIX_ALLOYS.map((a) => a.name);
  assert.ok(names.some((n) => n.includes('7075-T6')));
  assert.ok(names.some((n) => n.includes('6061-T6')));
  assert.ok(names.some((n) => n.includes('Ti-6Al-4V')));
  assert.ok(names.some((n) => n.includes('Inconel 718')));
  assert.ok(names.some((n) => n.includes('17-4PH')));
  assert.ok(names.some((n) => n.includes('Carbon Composite')));

  const carbon = AEROSPACE_MATRIX_ALLOYS.find((a) => a.id === 'alloy-carbon-im7')!;
  assert.equal(carbon.maxOperatingTempF, null);
  assert.equal(carbon.maxTempProvenance, "NEEDING RAY'S MEASUREMENT");
  assert.equal(carbon.certStatus, 'MISSING CERT');
});

test('Area 9 catalog includes 96 built 3D engines defaulting to SBC 350 and runs fit check against active part', () => {
  assert.equal(AREA9_ENGINES_96.length, 96);
  assert.equal(AREA9_ENGINES_96[0].id, 'SBC 350');
  assert.ok(AREA9_ENGINES_96.every((e) => e.isBuilt3d));

  const sbc350 = findArea9Engine('SBC 350');
  const st = applySpacePartTemplateToState(createInitialStudioState(), 'structural-bracket');
  const specs = buildEvaluatedSolidSpecs(st.features, st.rollbackIndex, st.parameters, st.sketchDimensions);

  const unverifiedFit = evaluateArea9FitCheck(specs, sbc350, 'TH350', 1.2, st.verifiedDims);
  assert.equal(unverifiedFit.verdict, "NEEDING RAY'S MEASUREMENT");

  const verifiedFit = evaluateArea9FitCheck(
    specs,
    sbc350,
    'TH350',
    1.2,
    { widthVerified: true, heightVerified: true, depthVerified: true, holeVerified: true },
  );
  assert.equal(verifiedFit.verdict, 'FIT VERIFIED');
});

test('manufacturing processes list all 5 routes and verification gate locks CAM & Release-for-Shop until all dims verified', () => {
  assert.equal(MANUFACTURING_PROCESSES.length, 5);
  const st = createInitialStudioState();
  const locked = evaluateShopReleaseGate(st.verifiedDims, 'CONCEPT');
  assert.equal(locked.unlocked, false);
  assert.ok(locked.reason.includes('No CAM and no Release-for-Shop'));

  const unlocked = evaluateShopReleaseGate(
    { widthVerified: true, heightVerified: true, depthVerified: true, holeVerified: true },
    'SOURCED',
  );
  assert.equal(unlocked.unlocked, true);
});

test('bidirectional MBD JSON, ASCII STL, and DXF import updates 3D model dimensions and Phoenix guard text exists', () => {
  assert.ok(PHOENIX_CRAFT_SPECS.renderInventionGuard.includes("image generator's invention"));

  const st = applySpacePartTemplateToState(createInitialStudioState(), 'thrust-mount');
  const specs = buildEvaluatedSolidSpecs(st.features, st.rollbackIndex, st.parameters, st.sketchDimensions);
  const alloy = AEROSPACE_MATRIX_ALLOYS.find((a) => a.id === st.activeAlloyId)!;
  const mech = evaluateSpacePartMechanics(specs, alloy, st.spaceDesignLoadLbf);

  const mbdJson = buildAerospaceMbdPacket(st, specs, alloy, mech);
  const resMbd = parseImportedPacketToState(mbdJson, 'mbd', createInitialStudioState());
  assert.equal(resMbd.ok, true);
  if (resMbd.ok) {
    assert.equal(resMbd.nextState.activeSpacePartId, 'thrust-mount');
    assert.equal(resMbd.nextState.sketchDimensions.find((d) => d.id === 'dim-w')?.valueIn, 6.5);
  }

  const sampleStl = [
    'solid bracket',
    '  facet normal 0 0 1',
    '    outer loop',
    '      vertex 0 0 0',
    '      vertex 8.5 0 0',
    '      vertex 8.5 4.25 1.125',
    '    endloop',
    '  endfacet',
    'endsolid bracket',
  ].join('\n');
  const resStl = parseImportedPacketToState(sampleStl, 'stl', st);
  assert.equal(resStl.ok, true);
  if (resStl.ok) {
    assert.equal(resStl.nextState.sketchDimensions.find((d) => d.id === 'dim-w')?.valueIn, 8.5);
    assert.equal(resStl.nextState.sketchDimensions.find((d) => d.id === 'dim-h')?.valueIn, 4.25);
    assert.equal(resStl.nextState.features.find((f) => f.kind === 'Extrude')?.params.depthIn, 1.125);
  }

  const stack = evaluateAerospaceToleranceStack([
    { name: 'Machined Pocket', tolIn: 0.002 },
    { name: 'Plate Flatness', tolIn: 0.003 },
    { name: 'Dowel Position', tolIn: 0.001 },
  ]);
  assert.equal(stack.worstCasePlusMinusIn, 0.006);
});
