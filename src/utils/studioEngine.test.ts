import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyConfigVariant,
  buildEvaluatedSolidSpecs,
  calculateSheetMetalBendAllowance,
  createInitialStudioState,
  evaluateMachineHardware,
  evaluateMathExpression,
  generateBinaryStlBytes,
  generateCamToolpath,
  generateDraftDxf,
  generateGCode,
  generateGltf2Json,
  generateIges,
  generateObjMesh,
  generateStepAp214,
  generateThreeMfXml,
  generateUrdfXml,
  HARDWARE_TIERS,
  MODULE_HARDWARE_MAP,
  parseDraftDxf,
  resolveParameters,
  resolveStudioPreviewSubject,
  runAssemblyInterferenceCheck,
  runWorkspaceSimulation,
  solveSketchConstraints,
  STUDIO_MATERIALS,
  validateConstraintAddition,
} from './studioEngine';

test('expression evaluator resolves parametric expressions including wall = bore_dia * 0.08', () => {
  const res = evaluateMathExpression('bore_dia * 0.08', { bore_dia: 4.0 });
  assert.equal(res.ok, true);
  if (res.ok) assert.equal(res.value, 0.32);

  const apex = evaluateMathExpression('deck_height * 1.41421356', { deck_height: 9.025 });
  assert.equal(apex.ok, true);
  if (apex.ok) assert.ok(Math.abs(apex.value - 12.763277) < 0.00001);

  const state = createInitialStudioState();
  const resolved = resolveParameters(state.parameters);
  const wall = resolved.find((p) => p.name === 'wall');
  assert.equal(wall?.valueIn, 0.32);
});

test('sketch constraint solver distinguishes SOLVED vs under-constrained and refuses conflicting constraints', () => {
  const state = createInitialStudioState();
  const solved = solveSketchConstraints(
    state.sketchEntities,
    state.sketchConstraints,
    state.sketchDimensions,
  );
  assert.equal(solved.status, 'SOLVED');
  assert.equal(solved.degreesOfFreedom, 0);

  // Add an unconstrained line -> under-constrained
  const withFreeLine = [
    ...state.sketchEntities,
    { id: 'ln-free', kind: 'line' as const, x1: 0, y1: 0, x2: 2, y2: 1, construction: false },
  ];
  const under = solveSketchConstraints(withFreeLine, state.sketchConstraints, state.sketchDimensions);
  assert.equal(under.status, 'UNDER_CONSTRAINED');
  assert.ok(under.degreesOfFreedom > 0);

  // Horizontal then Vertical on same line must be refused naming conflicting constraint
  const existing = [{ id: 'c1', type: 'Horizontal' as const, entityIds: ['ln-free'] }];
  const conflict = validateConstraintAddition('Vertical', ['ln-free'], existing, withFreeLine);
  assert.equal(conflict.allowed, false);
  if (!conflict.allowed) {
    assert.match(conflict.message, /Horizontal/);
  }
});

test('feature timeline rollback, suppress, and sheet metal bend allowance update evaluated solid specs', () => {
  const state = createInitialStudioState();
  const fullSpecs = buildEvaluatedSolidSpecs(
    state.features,
    state.features.length - 1,
    state.parameters,
    state.sketchDimensions,
  );
  assert.equal(fullSpecs.depthIn, 0.5);
  assert.equal(fullSpecs.hasCoil, true);

  // Roll back before Coil feature (index 1 = Extrude only)
  const rolledSpecs = buildEvaluatedSolidSpecs(
    state.features,
    1,
    state.parameters,
    state.sketchDimensions,
  );
  assert.equal(rolledSpecs.hasCoil, false);

  const ba = calculateSheetMetalBendAllowance(90, 0.125, 0.06, 0.44);
  assert.ok(ba > 0.23 && ba < 0.25);
});

test('configurations swap between Rev B prototype (5.150 rod) and Verified Baseline (5.700 rod)', () => {
  const state = createInitialStudioState();
  const verified = applyConfigVariant('verified-baseline', state.parameters);
  assert.equal(verified.find((p) => p.name === 'rod_length')?.valueIn, 5.7);
  assert.equal(verified.find((p) => p.name === 'extrude_depth')?.valueIn, 0.625);

  const revB = applyConfigVariant('rev-b', verified);
  assert.equal(revB.find((p) => p.name === 'rod_length')?.valueIn, 5.15);
});

test('interference check detects clashing parts when manifold offset joint exceeds clearance', () => {
  const state = createInitialStudioState();
  assert.equal(runAssemblyInterferenceCheck(state.parts, state.joints).length, 0);

  const clashingJoints = state.joints.map((j) =>
    j.id === 'jnt-manifold' ? { ...j, value: -0.5 } : j,
  );
  const clashes = runAssemblyInterferenceCheck(state.parts, clashingJoints);
  assert.equal(clashes.length, 1);
  assert.equal(clashes[0].severity, 'CLASH');
});

test('CAD & Draft exporters generate valid STEP, IGES, Binary STL, OBJ, glTF2, 3MF, URDF, and DXF R12/R2000 round-trip', () => {
  const state = createInitialStudioState();
  const specs = buildEvaluatedSolidSpecs(
    state.features,
    state.rollbackIndex,
    state.parameters,
    state.sketchDimensions,
  );
  assert.ok(generateStepAp214('Flange', specs).includes('ISO-10303-21'));
  assert.ok(generateIges('Flange', specs).includes('PolyForge 3D IGES'));
  assert.ok(generateObjMesh('Flange', specs).includes('v '));
  assert.equal(generateBinaryStlBytes(specs).byteLength, 84 + 12 * 50);
  assert.equal(JSON.parse(generateGltf2Json('Flange', specs)).asset.version, '2.0');
  assert.ok(generateThreeMfXml('Flange', specs).includes('<model unit="millimeter"'));
  assert.ok(generateUrdfXml('Flange', specs, state.joints).includes('<robot'));

  const dxfR12 = generateDraftDxf(
    'R12',
    [{ id: 'd1', layerId: 'l1', kind: 'Line', x1: 0, y1: 0, x2: 10, y2: 5 }],
    [{ id: 'l1', name: 'OUTLINE', visible: true, locked: false, color: '#38bdf8', lineweightMm: 0.35 }],
  );
  assert.ok(dxfR12.includes('AC1009'));
  const parsed = parseDraftDxf(dxfR12, 'l1');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].x2, 10);

  const dxfR2000 = generateDraftDxf('R2000', [], []);
  assert.ok(dxfR2000.includes('AC1015'));
});

test('Workspace FEA simulation & CAM G-code produce safety factor, 3 modal frequencies, and verified header', () => {
  const fea = runWorkspaceSimulation(2400, 'Medium', 40, 2.4);
  assert.ok(fea.maxStressKsi > fea.minStressKsi);
  assert.ok(fea.factorOfSafety > 1.0);
  assert.equal(fea.modalFrequenciesHz.length, 3);

  const segs = generateCamToolpath('2D Adaptive', 6, 4, 0.5, 0.25);
  assert.ok(segs.length > 3);
  const gcode = generateGCode({
    wcs: 'G54',
    strategy: '2D Adaptive',
    toolName: '0.500 4-Flute Carbide',
    spindleRpm: 6200,
    feedRateIpm: 42,
    segments: segs,
  });
  assert.ok(gcode.includes('Verify on the machine before running.'));
  assert.ok(gcode.includes('S6200 M03'));
});

test('Hardware Capabilities tiers, per-module map, and live machine evaluator classify accurately', () => {
  assert.equal(HARDWARE_TIERS.length, 3);
  assert.equal(MODULE_HARDWARE_MAP.length, 6);
  assert.equal(STUDIO_MATERIALS.length, 12);

  const swMachine = evaluateMachineHardware({
    cpuCores: 4,
    deviceMemoryGb: null,
    gpuRenderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))',
    screenWidth: 1440,
    screenHeight: 900,
    devicePixelRatio: 1,
  });
  assert.equal(swMachine.detectedTier, 'Minimum');
  assert.equal(swMachine.isSoftwareGl, true);
  assert.ok(swMachine.degradedFeatures.some((d) => d.feature.includes('4K')));

  const studio8k = evaluateMachineHardware({
    cpuCores: 16,
    deviceMemoryGb: 64,
    gpuRenderer: 'NVIDIA GeForce RTX 4090',
    screenWidth: 7680,
    screenHeight: 4320,
    devicePixelRatio: 1,
  });
  assert.equal(studio8k.detectedTier, '8K Studio');
});

test('resolveStudioPreviewSubject isolates space parts from engine studio across modeler, render, workspace, and video', () => {
  for (const subPanel of ['sketch', 'features', 'parameters', 'sheetmetal', 'files']) {
    assert.equal(
      resolveStudioPreviewSubject({
        moduleKind: 'modeler',
        selectedPartId: 'custom-part',
        activeSpacePartId: 'docking-flange',
        modelerSubPanel: subPanel,
      }),
      'space-part-only',
    );
  }

  assert.equal(
    resolveStudioPreviewSubject({
      moduleKind: 'modeler',
      selectedPartId: 'custom-part',
      activeSpacePartId: 'docking-flange',
      modelerSubPanel: 'assemblies',
    }),
    'full-studio',
  );

  assert.equal(
    resolveStudioPreviewSubject({
      moduleKind: 'modeler',
      selectedPartId: 'block',
      activeSpacePartId: 'docking-flange',
      modelerSubPanel: 'sketch',
    }),
    'full-studio',
  );

  for (const mod of ['render', 'workspace', 'video'] as const) {
    assert.equal(
      resolveStudioPreviewSubject({
        moduleKind: mod,
        selectedPartId: 'custom-part',
        activeSpacePartId: 'docking-flange',
      }),
      'space-part-only',
    );
  }

  assert.equal(
    resolveStudioPreviewSubject({
      moduleKind: 'render',
      selectedPartId: 'custom-part',
      activeSpacePartId: 'custom-flange',
    }),
    'full-studio',
  );

  assert.equal(
    resolveStudioPreviewSubject({
      moduleKind: 'modeler',
      selectedPartId: 'custom-part',
      activeSpacePartId: 'docking-flange',
      modelerSubPanel: 'sketch',
      override: 'full-studio',
    }),
    'full-studio',
  );

  assert.equal(
    resolveStudioPreviewSubject({
      moduleKind: 'render',
      selectedPartId: 'block',
      activeSpacePartId: 'custom-flange',
      override: 'space-part-only',
    }),
    'space-part-only',
  );
});
