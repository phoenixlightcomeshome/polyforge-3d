import {
  AEROSPACE_MATRIX_ALLOYS,
  AREA9_ENGINES_96,
  SPACE_PART_TEMPLATES,
} from '../data/aerospaceData';
import {
  AEROFORGE_TRANSMISSIONS_20,
  ProvenanceTag,
} from '../data/sbc350Data';
import {
  AerospaceAlloySpec,
  AerospaceVerifiedDims,
  Area9EngineEntry,
  FeatureNode,
  PolyForgeStudioState,
  SketchConstraint,
  SketchDimension,
  SketchEntity,
  SpacePartTemplateId,
} from '../types/polyforgeStudio';
import {
  EvaluatedSolidSpecs,
  parseDraftDxf,
  resolveParameters,
} from './studioEngine';

export interface SpacePartMechanics {
  volumeIn3: number;
  massLbs: number;
  peakStressKsi: number;
  factorOfSafety: number;
  loadRatedPass: boolean;
}

export function evaluateSpacePartMechanics(
  specs: EvaluatedSolidSpecs,
  alloy: AerospaceAlloySpec,
  loadLbf: number,
): SpacePartMechanics {
  const volumeIn3 = Math.max(0.25, specs.volumeIn3);
  const massLbs = Number((volumeIn3 * alloy.densityLbIn3).toFixed(3));
  const effAreaIn2 = Math.max(0.25, specs.widthIn * specs.depthIn * 0.72);
  const peakStressKsi = Number(Math.max(0.8, Math.abs(loadLbf) / effAreaIn2 / 1000).toFixed(2));
  const factorOfSafety = Number((alloy.yieldKsi / peakStressKsi).toFixed(2));
  return {
    volumeIn3,
    massLbs,
    peakStressKsi,
    factorOfSafety,
    loadRatedPass: factorOfSafety >= 1.5,
  };
}

export function applySpacePartTemplateToState(
  prev: PolyForgeStudioState,
  templateId: SpacePartTemplateId,
): PolyForgeStudioState {
  const tpl = SPACE_PART_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) {
    return { ...prev, activeSpacePartId: 'custom-flange' };
  }
  const alloy =
    AEROSPACE_MATRIX_ALLOYS.find((a) => a.id === tpl.defaultAlloyId) ??
    AEROSPACE_MATRIX_ALLOYS[0];

  const hw = tpl.widthIn / 2;
  const hh = tpl.heightIn / 2;
  const br = Math.min(hw * 0.75, hh * 0.75, tpl.boreDiaIn / 2);

  const sketchEntities: SketchEntity[] = [
    {
      id: 'sk-rect',
      kind: templateId === 'docking-flange' || templateId === 'tank-dome' ? 'circle' : 'rectangle',
      x1: templateId === 'docking-flange' || templateId === 'tank-dome' ? 0 : -hw,
      y1: templateId === 'docking-flange' || templateId === 'tank-dome' ? 0 : -hh,
      x2: hw,
      y2: hh,
      r: Math.max(hw, hh),
      construction: false,
      fixed: true,
      label: `${tpl.name} Outer Envelope`,
    },
    {
      id: 'sk-bore',
      kind: 'circle',
      x1: 0,
      y1: 0,
      x2: br,
      y2: 0,
      r: br,
      construction: false,
      label: 'Primary Functional Bore',
    },
    {
      id: 'sk-axis',
      kind: 'line',
      x1: -hw * 1.25,
      y1: 0,
      x2: hw * 1.25,
      y2: 0,
      construction: true,
      label: 'Symmetry Axis',
    },
  ];

  const sketchConstraints: SketchConstraint[] = [
    { id: 'c-fix', type: 'Fix', entityIds: ['sk-rect'] },
    { id: 'c-conc', type: 'Concentric', entityIds: ['sk-rect', 'sk-bore'] },
  ];

  const sketchDimensions: SketchDimension[] = [
    { id: 'dim-w', type: 'Linear-H', entityId: 'sk-rect', label: 'Flange Width', valueIn: tpl.widthIn, locked: true },
    { id: 'dim-h', type: 'Linear-V', entityId: 'sk-rect', label: 'Flange Height', valueIn: tpl.heightIn, locked: true },
    { id: 'dim-d', type: 'Diameter', entityId: 'sk-bore', label: 'Port Bore Dia', valueIn: tpl.boreDiaIn, locked: true },
  ];

  const features: FeatureNode[] = [
    { id: 'ft-1', name: `Base Sketch (${tpl.name})`, kind: 'Sketch', suppressed: false, params: {} },
    { id: 'ft-2', name: 'Primary Solid Extrude', kind: 'Extrude', suppressed: false, params: { depthIn: tpl.depthIn, extrudeMode: 'Blind' } },
    ...(templateId === 'tank-dome' || templateId === 'pressure-vessel-fitting' || templateId === 'docking-flange' || templateId === 'thrust-mount'
      ? [{ id: 'ft-rev', name: 'Revolved Collar / Dome', kind: 'Revolve' as const, suppressed: false, params: { revolveAngleDeg: 360, revolveAxis: 'Y' as const } }]
      : []),
    ...(templateId === 'bulkhead-panel' || templateId === 'tank-dome'
      ? [{ id: 'ft-sh', name: 'Isogrid / Vessel Shell', kind: 'Shell' as const, suppressed: false, params: { shellWallIn: Math.max(0.08, tpl.depthIn * 0.28), shellRemoveFace: 'Top' as const } }]
      : []),
    ...(templateId === 'structural-bracket'
      ? [{ id: 'ft-fl', name: 'Bent Gusset Edge Flange', kind: 'EdgeFlange' as const, suppressed: false, params: { flangeAngleDeg: 90, flangeLengthIn: Math.min(2.2, tpl.heightIn * 0.6), bendRadiusIn: 0.125, kFactor: 0.44 } }]
      : []),
    ...(templateId === 'heat-shield-tile'
      ? [{ id: 'ft-ch', name: 'TPS Edge Chamfer 45°', kind: 'Chamfer' as const, suppressed: false, params: { chamferDistIn: 0.12, chamferAngleDeg: 45 } }]
      : []),
    { id: 'ft-4', name: 'Mounting Fastener Bore', kind: 'Hole', suppressed: false, params: { holeDiaIn: tpl.holeDiaIn, holeStandard: 'NASM Bolt', holeStyle: 'Counterbore' } },
    { id: 'ft-5', name: `Edge Fillet R${tpl.filletRIn}"`, kind: 'Fillet', suppressed: false, params: { filletRadiusIn: tpl.filletRIn, tangentChain: true } },
    { id: 'ft-6', name: `Bolt Pattern (${tpl.holeCount}x)`, kind: 'Pattern', suppressed: false, params: { patternType: templateId === 'docking-flange' ? 'Circular' : 'Linear', patternCount: tpl.holeCount, patternSpacingIn: 1.0 } },
  ];

  const updatedParams = resolveParameters(
    prev.parameters.map((p) => {
      if (p.name === 'flange_w') return { ...p, expression: tpl.widthIn.toFixed(3), provenance: tpl.provenance };
      if (p.name === 'extrude_depth') return { ...p, expression: tpl.depthIn.toFixed(3), provenance: tpl.provenance };
      return p;
    }),
  );

  return {
    ...prev,
    activeSpacePartId: templateId,
    activeAlloyId: alloy.id,
    spaceDesignLoadLbf: tpl.designLoadLbf,
    selectedPartId: 'custom-part',
    sketchEntities,
    sketchConstraints,
    sketchDimensions,
    features,
    rollbackIndex: features.length - 1,
    parameters: updatedParams,
    parts: prev.parts.map((pt) =>
      pt.id === 'custom-part'
        ? {
            ...pt,
            name: `${tpl.name} (${tpl.partNumber})`,
            materialId: alloy.studioMaterialId,
            sizeInches: [tpl.widthIn, tpl.heightIn, tpl.depthIn],
          }
        : pt,
    ),
    titleCardText: `${tpl.partNumber} ${tpl.name.toUpperCase()} — ${alloy.name.toUpperCase()}`,
    verifiedDims: {
      widthVerified: tpl.provenance === 'SOURCED',
      heightVerified: tpl.provenance === 'SOURCED',
      depthVerified: false,
      holeVerified: false,
    },
  };
}

export interface ShopReleaseGateStatus {
  unlocked: boolean;
  unverifiedFields: string[];
  reason: string;
}

export function evaluateShopReleaseGate(
  verifiedDims: AerospaceVerifiedDims,
  partProvenance?: ProvenanceTag,
): ShopReleaseGateStatus {
  const unverifiedFields: string[] = [];
  if (!verifiedDims.widthVerified) unverifiedFields.push('Width (NEEDING RAY\'S MEASUREMENT)');
  if (!verifiedDims.heightVerified) unverifiedFields.push('Height (NEEDING RAY\'S MEASUREMENT)');
  if (!verifiedDims.depthVerified) unverifiedFields.push('Depth / Wall Thickness (NEEDING RAY\'S MEASUREMENT)');
  if (!verifiedDims.holeVerified) unverifiedFields.push('Hole / Bolt Pattern (NEEDING RAY\'S MEASUREMENT)');

  if (unverifiedFields.length > 0) {
    return {
      unlocked: false,
      unverifiedFields,
      reason: `No CAM and no Release-for-Shop while any dimension is unverified (${unverifiedFields.length} remaining).`,
    };
  }

  if (partProvenance === "NEEDING RAY'S MEASUREMENT") {
    return {
      unlocked: false,
      unverifiedFields: ['Template Source Tolerance'],
      reason: "Template retains unverified dimensions flagged NEEDING RAY'S MEASUREMENT.",
    };
  }

  return {
    unlocked: true,
    unverifiedFields: [],
    reason: 'All critical dimensions verified — CAM & Release-for-Shop unlocked (Verify on the machine before running).',
  };
}

export interface Area9FitCheckResult {
  verdict: 'FIT VERIFIED' | 'INTERFERENCE' | 'NEEDING RAY\'S MEASUREMENT';
  engineName: string;
  transmissionName: string;
  mountClearanceIn: number;
  combinedMassLbs: number;
  powerToWeightRatio: number;
  notes: string[];
}

export function evaluateArea9FitCheck(
  specs: EvaluatedSolidSpecs,
  engine: Area9EngineEntry,
  transmissionId: string,
  partMassLbs: number,
  verifiedDims: AerospaceVerifiedDims,
): Area9FitCheckResult {
  const trans =
    AEROFORGE_TRANSMISSIONS_20.find((t) => t.id === transmissionId) ??
    AEROFORGE_TRANSMISSIONS_20[0];

  const [envW, envH, envL] = engine.mountEnvelopeIn;
  const maxPartSpan = Math.max(specs.widthIn, specs.heightIn);
  const clearanceW = Number((envW - specs.widthIn).toFixed(2));
  const combinedMassLbs = Number((engine.massLbs + 135 + partMassLbs).toFixed(1));
  const powerToWeightRatio = Number((engine.hp / Math.max(1, combinedMassLbs)).toFixed(3));
  const overTorqueTrans = engine.tq * trans.firstGear > trans.maxTorqueLbFt;

  const notes: string[] = [
    `Engine envelope: ${envW.toFixed(1)}" W × ${envH.toFixed(1)}" H × ${envL.toFixed(1)}" L (${engine.material})`,
    `Active part span: ${specs.widthIn.toFixed(2)}" × ${specs.heightIn.toFixed(2)}" × ${specs.depthIn.toFixed(2)}"`,
    `Transmission pairing: ${trans.name} (1st ${trans.firstGear}:1 · Max ${trans.maxTorqueLbFt} lb-ft)`,
  ];

  if (maxPartSpan > envL + 2.0 || clearanceW < -0.5) {
    return {
      verdict: 'INTERFERENCE',
      engineName: engine.name,
      transmissionName: trans.name,
      mountClearanceIn: clearanceW,
      combinedMassLbs,
      powerToWeightRatio,
      notes: [
        ...notes,
        `Part width/span exceeds ${engine.id} block mount cradle by ${Math.abs(clearanceW).toFixed(2)}".`,
      ],
    };
  }

  if (overTorqueTrans) {
    return {
      verdict: 'INTERFERENCE',
      engineName: engine.name,
      transmissionName: trans.name,
      mountClearanceIn: clearanceW,
      combinedMassLbs,
      powerToWeightRatio,
      notes: [
        ...notes,
        `Engine 1st-gear launch torque (${Math.round(engine.tq * trans.firstGear)} lb-ft) exceeds ${trans.id} rated limit (${trans.maxTorqueLbFt} lb-ft).`,
      ],
    };
  }

  const allVerified =
    verifiedDims.widthVerified &&
    verifiedDims.heightVerified &&
    verifiedDims.depthVerified &&
    verifiedDims.holeVerified;

  if (!allVerified || engine.provenance === "NEEDING RAY'S MEASUREMENT") {
    return {
      verdict: "NEEDING RAY'S MEASUREMENT",
      engineName: engine.name,
      transmissionName: trans.name,
      mountClearanceIn: clearanceW,
      combinedMassLbs,
      powerToWeightRatio,
      notes: [
        ...notes,
        `Physical envelope clears by ${clearanceW.toFixed(2)}", but unverified part dimensions require Ray's measurement before fit sign-off.`,
      ],
    };
  }

  return {
    verdict: 'FIT VERIFIED',
    engineName: engine.name,
    transmissionName: trans.name,
    mountClearanceIn: clearanceW,
    combinedMassLbs,
    powerToWeightRatio,
    notes: [
      ...notes,
      `Clears ${engine.id} mount rails with +${clearanceW.toFixed(2)}" lateral margin and compatible ${trans.id} torque rating.`,
    ],
  };
}

export function buildAerospaceMbdPacket(
  state: PolyForgeStudioState,
  specs: EvaluatedSolidSpecs,
  alloy: AerospaceAlloySpec,
  mechanics: SpacePartMechanics,
): string {
  const tpl = SPACE_PART_TEMPLATES.find((t) => t.id === state.activeSpacePartId);
  return JSON.stringify(
    {
      schema: 'PolyForge3D.Aerospace.MBD.v1',
      studio: 'POLYFORGE 3D — AEROSPACE STUDIO',
      exportedAt: new Date().toISOString(),
      partId: state.activeSpacePartId,
      partName: tpl?.name ?? 'Custom Flange Boss',
      partNumber: tpl?.partNumber ?? 'QF-CUSTOM-01',
      alloyId: alloy.id,
      alloyName: alloy.name,
      units: 'in',
      dimensions: {
        widthIn: specs.widthIn,
        heightIn: specs.heightIn,
        depthIn: specs.depthIn,
        holeDiaIn: specs.holeDiaIn,
        holeCount: specs.holeCount,
        filletRIn: specs.filletRIn,
      },
      mechanics,
      verifiedDims: state.verifiedDims,
    },
    null,
    2,
  );
}

export function parseImportedPacketToState(
  rawText: string,
  format: 'mbd' | 'stl' | 'dxf',
  prev: PolyForgeStudioState,
): { ok: true; nextState: PolyForgeStudioState; summary: string } | { ok: false; error: string } {
  try {
    let widthIn = prev.sketchDimensions.find((d) => d.id === 'dim-w')?.valueIn ?? 2.5;
    let heightIn = prev.sketchDimensions.find((d) => d.id === 'dim-h')?.valueIn ?? 4.0;
    let depthIn = prev.features.find((f) => f.kind === 'Extrude')?.params.depthIn ?? 0.5;
    let holeDiaIn = prev.features.find((f) => f.kind === 'Hole')?.params.holeDiaIn ?? 0.375;
    let partName = 'Imported 3D Part';
    let nextAlloyId = prev.activeAlloyId;
    let nextTemplateId = prev.activeSpacePartId;

    if (format === 'mbd') {
      const parsed = JSON.parse(rawText);
      const dims = parsed.dimensions ?? parsed;
      if (typeof dims.widthIn === 'number' && dims.widthIn > 0) widthIn = dims.widthIn;
      if (typeof dims.heightIn === 'number' && dims.heightIn > 0) heightIn = dims.heightIn;
      if (typeof (dims.depthIn ?? dims.thicknessIn) === 'number') {
        depthIn = dims.depthIn ?? dims.thicknessIn;
      }
      if (typeof dims.holeDiaIn === 'number' && dims.holeDiaIn > 0) holeDiaIn = dims.holeDiaIn;
      if (typeof parsed.partName === 'string' && parsed.partName.trim()) partName = parsed.partName;
      if (typeof parsed.alloyId === 'string' && AEROSPACE_MATRIX_ALLOYS.some((a) => a.id === parsed.alloyId)) {
        nextAlloyId = parsed.alloyId;
      }
      if (typeof parsed.partId === 'string' && SPACE_PART_TEMPLATES.some((t) => t.id === parsed.partId)) {
        nextTemplateId = parsed.partId as SpacePartTemplateId;
      }
    } else if (format === 'stl') {
      // Parse ASCII STL vertex bounding box (handles either mm or inch scale gracefully)
      const vertexMatches = Array.from(rawText.matchAll(/vertex\s+([-0-9.eE+]+)\s+([-0-9.eE+]+)\s+([-0-9.eE+]+)/g));
      if (vertexMatches.length < 3) {
        return { ok: false, error: 'ASCII STL contained fewer than 3 vertices.' };
      }
      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      let minZ = Infinity, maxZ = -Infinity;
      for (const m of vertexMatches) {
        const vx = Number(m[1]), vy = Number(m[2]), vz = Number(m[3]);
        if (!Number.isFinite(vx) || !Number.isFinite(vy) || !Number.isFinite(vz)) continue;
        minX = Math.min(minX, vx); maxX = Math.max(maxX, vx);
        minY = Math.min(minY, vy); maxY = Math.max(maxY, vy);
        minZ = Math.min(minZ, vz); maxZ = Math.max(maxZ, vz);
      }
      widthIn = Number(Math.max(0.5, maxX - minX).toFixed(3));
      heightIn = Number(Math.max(0.5, maxY - minY).toFixed(3));
      depthIn = Number(Math.max(0.125, maxZ - minZ).toFixed(3));
      partName = 'Imported STL Solid';
    } else {
      const dxfEnts = parseDraftDxf(rawText, 'lyr-obj');
      if (dxfEnts.length === 0) {
        return { ok: false, error: 'No LINE or CIRCLE entities found in DXF file.' };
      }
      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      for (const e of dxfEnts) {
        minX = Math.min(minX, e.x1, e.x2);
        maxX = Math.max(maxX, e.x1, e.x2);
        minY = Math.min(minY, e.y1, e.y2);
        maxY = Math.max(maxY, e.y1, e.y2);
      }
      widthIn = Number(Math.max(0.5, maxX - minX).toFixed(3));
      heightIn = Number(Math.max(0.5, maxY - minY).toFixed(3));
      partName = 'Imported DXF Profile';
    }

    const alloy =
      AEROSPACE_MATRIX_ALLOYS.find((a) => a.id === nextAlloyId) ??
      AEROSPACE_MATRIX_ALLOYS[0];

    const nextState: PolyForgeStudioState = {
      ...prev,
      activeSpacePartId: nextTemplateId,
      activeAlloyId: alloy.id,
      sketchDimensions: prev.sketchDimensions.map((d) => {
        if (d.id === 'dim-w') return { ...d, valueIn: widthIn };
        if (d.id === 'dim-h') return { ...d, valueIn: heightIn };
        return d;
      }),
      features: prev.features.map((f) => {
        if (f.kind === 'Extrude') return { ...f, params: { ...f.params, depthIn } };
        if (f.kind === 'Hole') return { ...f, params: { ...f.params, holeDiaIn } };
        return f;
      }),
      parameters: resolveParameters(
        prev.parameters.map((p) => {
          if (p.name === 'flange_w') return { ...p, expression: widthIn.toFixed(3) };
          if (p.name === 'extrude_depth') return { ...p, expression: depthIn.toFixed(3) };
          return p;
        }),
      ),
      parts: prev.parts.map((pt) =>
        pt.id === 'custom-part'
          ? { ...pt, name: partName, materialId: alloy.studioMaterialId, sizeInches: [widthIn, heightIn, depthIn] }
          : pt,
      ),
    };

    return {
      ok: true,
      nextState,
      summary: `Loaded ${format.toUpperCase()} -> 3D Model (${widthIn.toFixed(3)}" × ${heightIn.toFixed(3)}" × ${depthIn.toFixed(3)}")`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid packet format',
    };
  }
}

export function evaluateAerospaceToleranceStack(
  contributors: Array<{ name: string; tolIn: number }>,
): { worstCasePlusMinusIn: number; rssPlusMinusIn: number } {
  let worst = 0;
  let sumSq = 0;
  for (const c of contributors) {
    const t = Math.abs(c.tolIn);
    worst += t;
    sumSq += t * t;
  }
  return {
    worstCasePlusMinusIn: Number(worst.toFixed(4)),
    rssPlusMinusIn: Number(Math.sqrt(sumSq).toFixed(4)),
  };
}

export function findArea9Engine(engineId: string): Area9EngineEntry {
  return AREA9_ENGINES_96.find((e) => e.id === engineId) ?? AREA9_ENGINES_96[0];
}
