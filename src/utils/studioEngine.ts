import {
  AssemblyJoint,
  AssemblyPartState,
  ConfigVariantId,
  DraftEntity,
  DraftLayer,
  FeatureNode,
  HardwareCheckResult,
  NamedParameter,
  PolyForgeStudioState,
  SketchConstraint,
  SketchConstraintType,
  SketchDimension,
  SketchEntity,
  SpacePartTemplateId,
  StudioMaterialDef,
} from '../types/polyforgeStudio';

// ============================================================================
// 1. Safe Recursive-Descent Expression Evaluator & Parameter Resolver
// ============================================================================

export function evaluateMathExpression(
  expr: string,
  vars: Record<string, number>,
): { ok: true; value: number } | { ok: false; error: string } {
  const cleaned = expr.trim();
  if (!cleaned) return { ok: false, error: 'Empty expression' };

  const tokens: Array<{ type: 'num' | 'id' | 'op' | 'paren'; val: string }> = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        numStr += cleaned[i++];
      }
      if (Number.isNaN(Number(numStr))) return { ok: false, error: `Invalid number: ${numStr}` };
      tokens.push({ type: 'num', val: numStr });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let idStr = '';
      while (i < cleaned.length && /[a-zA-Z0-9_]/.test(cleaned[i])) {
        idStr += cleaned[i++];
      }
      tokens.push({ type: 'id', val: idStr });
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', val: ch });
      i++;
      continue;
    }
    if ('()'.includes(ch)) {
      tokens.push({ type: 'paren', val: ch });
      i++;
      continue;
    }
    return { ok: false, error: `Unexpected character "${ch}"` };
  }

  let pos = 0;

  function parseExpr(): number {
    let left = parseTerm();
    while (pos < tokens.length && tokens[pos].type === 'op' && (tokens[pos].val === '+' || tokens[pos].val === '-')) {
      const op = tokens[pos++].val;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (pos < tokens.length && tokens[pos].type === 'op' && (tokens[pos].val === '*' || tokens[pos].val === '/')) {
      const op = tokens[pos++].val;
      const right = parsePower();
      if (op === '/' && right === 0) throw new Error('Division by zero');
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (pos < tokens.length && tokens[pos].type === 'op' && tokens[pos].val === '^') {
      pos++;
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (pos < tokens.length && tokens[pos].type === 'op' && tokens[pos].val === '-') {
      pos++;
      return -parseUnary();
    }
    if (pos < tokens.length && tokens[pos].type === 'op' && tokens[pos].val === '+') {
      pos++;
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const tok = tokens[pos];
    if (!tok) throw new Error('Unexpected end of expression');
    if (tok.type === 'num') {
      pos++;
      return Number(tok.val);
    }
    if (tok.type === 'id') {
      pos++;
      if (tok.val === 'pi' || tok.val === 'PI') return Math.PI;
      if (tok.val === 'sqrt' && tokens[pos]?.val === '(') {
        pos++;
        const inner = parseExpr();
        if (tokens[pos]?.val !== ')') throw new Error('Missing closing )');
        pos++;
        return Math.sqrt(Math.max(0, inner));
      }
      if (tok.val in vars) return vars[tok.val];
      throw new Error(`Unknown parameter "${tok.val}"`);
    }
    if (tok.type === 'paren' && tok.val === '(') {
      pos++;
      const inner = parseExpr();
      if (tokens[pos]?.val !== ')') throw new Error('Missing closing )');
      pos++;
      return inner;
    }
    throw new Error(`Unexpected token "${tok.val}"`);
  }

  try {
    const val = parseExpr();
    if (pos < tokens.length) {
      return { ok: false, error: `Unexpected trailing token "${tokens[pos].val}"` };
    }
    if (!Number.isFinite(val)) return { ok: false, error: 'Non-finite result' };
    return { ok: true, value: Number(val.toFixed(6)) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Parse error' };
  }
}

export function resolveParameters(params: NamedParameter[]): NamedParameter[] {
  const vars: Record<string, number> = {};
  const resolved = params.map((p) => ({ ...p }));
  // 2 passes allow forward references while keeping deterministic resolution
  for (let pass = 0; pass < 2; pass++) {
    for (const p of resolved) {
      const num = Number(p.expression);
      if (!Number.isNaN(num) && p.expression.trim() !== '') {
        p.valueIn = Number(num.toFixed(6));
        vars[p.name] = p.valueIn;
      } else {
        const res = evaluateMathExpression(p.expression, vars);
        if (res.ok) {
          p.valueIn = res.value;
          vars[p.name] = res.value;
        } else {
          vars[p.name] = p.valueIn;
        }
      }
    }
  }
  return resolved;
}

export function formatUnitValue(valueIn: number, unit: 'in' | 'mm', decimals = 3): string {
  const converted = unit === 'mm' ? valueIn * 25.4 : valueIn;
  return `${converted.toFixed(unit === 'mm' ? 2 : decimals)} ${unit}`;
}

// ============================================================================
// 2. Parametric Sketch Constraint & DOF Solver
// ============================================================================

export interface SketchSolveSummary {
  status: 'SOLVED' | 'UNDER_CONSTRAINED';
  degreesOfFreedom: number;
  statusLabel: string;
  colorHex: string;
}

export function solveSketchConstraints(
  entities: SketchEntity[],
  constraints: SketchConstraint[],
  dimensions: SketchDimension[],
): SketchSolveSummary {
  const nonConst = entities.filter((e) => !e.construction);
  if (nonConst.length === 0) {
    return {
      status: 'UNDER_CONSTRAINED',
      degreesOfFreedom: 2,
      statusLabel: 'Under-constrained · 2 free degrees',
      colorHex: '#38bdf8',
    };
  }

  let remainingTotal = 0;
  for (const e of nonConst) {
    let entDof = 2;
    if (e.kind === 'line' || e.kind === 'slot') entDof = 4;
    else if (e.kind === 'rectangle') entDof = 4;
    else if (e.kind === 'circle') entDof = 3;
    else if (e.kind === 'ellipse') entDof = 4;
    else if (e.kind === 'arc') entDof = 5;
    else if (e.kind === 'polygon') entDof = 3;

    let entRemoved = e.fixed ? 2 : 0;
    for (const c of constraints) {
      if (!c.entityIds.includes(e.id)) continue;
      if (c.type === 'Fix') entRemoved += 3;
      else if (c.type === 'Coincident' || c.type === 'Midpoint' || c.type === 'Concentric' || c.type === 'Symmetry') {
        entRemoved += 2;
      } else {
        entRemoved += 1;
      }
    }
    for (const d of dimensions) {
      if (d.entityId !== e.id) continue;
      entRemoved += d.locked ? 2 : 1;
    }

    remainingTotal += Math.max(0, entDof - entRemoved);
  }

  if (remainingTotal === 0) {
    return {
      status: 'SOLVED',
      degreesOfFreedom: 0,
      statusLabel: 'SOLVED · Fully Constrained (0 DOF)',
      colorHex: '#111827',
    };
  }
  return {
    status: 'UNDER_CONSTRAINED',
    degreesOfFreedom: remainingTotal,
    statusLabel: `Under-constrained · ${remainingTotal} DOF free`,
    colorHex: '#38bdf8',
  };
}

export function validateConstraintAddition(
  newType: SketchConstraintType,
  entityIds: string[],
  existing: SketchConstraint[],
  entities: SketchEntity[],
): { allowed: true } | { allowed: false; message: string } {
  if (entityIds.length === 0) {
    return { allowed: false, message: 'Select at least 1 sketch entity first.' };
  }

  const twoEntityTypes: SketchConstraintType[] = [
    'Coincident',
    'Parallel',
    'Perpendicular',
    'Tangent',
    'Equal',
    'Concentric',
    'Collinear',
    'Midpoint',
    'Symmetry',
  ];
  if (twoEntityTypes.includes(newType) && entityIds.length < 2) {
    return {
      allowed: false,
      message: `${newType} requires 2 selected sketch entities.`,
    };
  }

  const primary = entityIds[0];
  const secondary = entityIds[1];

  // Duplicate check
  const duplicate = existing.find(
    (c) =>
      c.type === newType &&
      c.entityIds.length === entityIds.length &&
      c.entityIds.every((id) => entityIds.includes(id)),
  );
  if (duplicate) {
    return {
      allowed: false,
      message: `Over-constrained: ${newType} already exists on the selected geometry (conflicting constraint: ${duplicate.type}).`,
    };
  }

  // Direct geometric conflicts
  if (newType === 'Horizontal') {
    const conflict = existing.find(
      (c) => (c.type === 'Vertical' || c.type === 'Fix') && c.entityIds.includes(primary),
    );
    if (conflict) {
      return {
        allowed: false,
        message: `Over-constrained: Cannot apply Horizontal because it conflicts with existing ${conflict.type} constraint.`,
      };
    }
  }
  if (newType === 'Vertical') {
    const conflict = existing.find(
      (c) => (c.type === 'Horizontal' || c.type === 'Fix') && c.entityIds.includes(primary),
    );
    if (conflict) {
      return {
        allowed: false,
        message: `Over-constrained: Cannot apply Vertical because it conflicts with existing ${conflict.type} constraint.`,
      };
    }
  }
  if (newType === 'Parallel' && secondary) {
    const conflict = existing.find(
      (c) =>
        (c.type === 'Perpendicular' || c.type === 'Coincident') &&
        c.entityIds.includes(primary) &&
        c.entityIds.includes(secondary),
    );
    if (conflict) {
      return {
        allowed: false,
        message: `Over-constrained: Parallel conflicts with existing ${conflict.type} constraint between those entities.`,
      };
    }
  }
  if (newType === 'Perpendicular' && secondary) {
    const conflict = existing.find(
      (c) =>
        (c.type === 'Parallel' || c.type === 'Collinear') &&
        c.entityIds.includes(primary) &&
        c.entityIds.includes(secondary),
    );
    if (conflict) {
      return {
        allowed: false,
        message: `Over-constrained: Perpendicular conflicts with existing ${conflict.type} constraint between those entities.`,
      };
    }
  }

  // Also refuse if already SOLVED (0 DOF) and adding redundant constraint
  const targetEnt = entities.find((e) => e.id === primary);
  if (targetEnt?.fixed && (newType === 'Horizontal' || newType === 'Vertical' || newType === 'Fix')) {
    return {
      allowed: false,
      message: `Over-constrained: Entity is already locked by Fix constraint (conflicting constraint: Fix).`,
    };
  }

  return { allowed: true };
}

// ============================================================================
// 3. Parametric Feature Timeline & Sheet Metal Evaluator
// ============================================================================

export interface EvaluatedSolidSpecs {
  widthIn: number;
  heightIn: number;
  depthIn: number;
  filletRIn: number;
  chamferIn: number;
  shellWallIn: number;
  isShelled: boolean;
  hasCoil: boolean;
  coilTurns: number;
  coilPitchIn: number;
  coilDiaIn: number;
  holeCount: number;
  holeDiaIn: number;
  revolveAngleDeg: number;
  hasRevolve: boolean;
  flangeAngleDeg: number;
  flangeLengthIn: number;
  bendAllowanceIn: number;
  activeFeatureCount: number;
  volumeIn3: number;
  massLbs: number;
}

export function calculateSheetMetalBendAllowance(
  angleDeg: number,
  radiusIn: number,
  thicknessIn: number,
  kFactor = 0.44,
): number {
  const rad = (angleDeg * Math.PI) / 180;
  return Number((rad * (radiusIn + kFactor * thicknessIn)).toFixed(4));
}

export function buildEvaluatedSolidSpecs(
  features: FeatureNode[],
  rollbackIndex: number,
  parameters: NamedParameter[],
  dimensions: SketchDimension[],
): EvaluatedSolidSpecs {
  const pMap: Record<string, number> = {};
  for (const p of parameters) pMap[p.name] = p.valueIn;

  const wDim = dimensions.find((d) => d.label.toLowerCase().includes('width'))?.valueIn;
  const hDim = dimensions.find((d) => d.label.toLowerCase().includes('height'))?.valueIn;

  let widthIn = wDim ?? pMap.flange_w ?? 2.5;
  let heightIn = hDim ?? pMap.bore_dia ?? 4.0;
  let depthIn = pMap.extrude_depth ?? 0.5;
  let filletRIn = 0;
  let chamferIn = 0;
  let shellWallIn = 0;
  let isShelled = false;
  let hasCoil = false;
  let coilTurns = pMap.spring_turns ?? 6;
  let coilPitchIn = pMap.spring_pitch ?? 0.35;
  let coilDiaIn = 1.45;
  let holeCount = 0;
  let holeDiaIn = 0.375;
  let revolveAngleDeg = 0;
  let hasRevolve = false;
  let flangeAngleDeg = 90;
  let flangeLengthIn = 1.25;
  let bendAllowanceIn = 0;
  let activeFeatureCount = 0;

  const limit = Math.min(rollbackIndex, features.length - 1);
  for (let i = 0; i <= limit; i++) {
    const f = features[i];
    if (!f || f.suppressed) continue;
    activeFeatureCount++;

    if (f.kind === 'Extrude') {
      const baseD = f.params.depthIn ?? depthIn;
      depthIn =
        f.params.extrudeMode === 'Two-Sided'
          ? baseD + (f.params.depth2In ?? 0.25)
          : baseD;
    } else if (f.kind === 'Revolve') {
      hasRevolve = true;
      revolveAngleDeg = f.params.revolveAngleDeg ?? 360;
    } else if (f.kind === 'Coil') {
      hasCoil = true;
      coilTurns = f.params.coilTurns ?? coilTurns;
      coilPitchIn = f.params.coilPitchIn ?? coilPitchIn;
      coilDiaIn = f.params.coilDiaIn ?? coilDiaIn;
    } else if (f.kind === 'Fillet') {
      filletRIn = f.params.filletRadiusIn ?? 0.15;
    } else if (f.kind === 'Chamfer') {
      chamferIn = f.params.chamferDistIn ?? 0.08;
    } else if (f.kind === 'Shell') {
      isShelled = true;
      shellWallIn = f.params.shellWallIn ?? 0.18;
    } else if (f.kind === 'Hole') {
      holeCount += 1;
      holeDiaIn = f.params.holeDiaIn ?? 0.375;
    } else if (f.kind === 'Pattern') {
      const cnt = Math.max(1, f.params.patternCount ?? 2);
      holeCount = Math.max(holeCount, cnt);
    } else if (f.kind === 'EdgeFlange') {
      flangeAngleDeg = f.params.flangeAngleDeg ?? 90;
      flangeLengthIn = f.params.flangeLengthIn ?? 1.25;
      bendAllowanceIn = calculateSheetMetalBendAllowance(
        flangeAngleDeg,
        f.params.bendRadiusIn ?? 0.125,
        depthIn,
        f.params.kFactor ?? 0.44,
      );
    }
  }

  let vol = widthIn * heightIn * depthIn;
  if (isShelled && shellWallIn > 0) {
    const innerW = Math.max(0.1, widthIn - shellWallIn * 2);
    const innerH = Math.max(0.1, heightIn - shellWallIn * 2);
    const innerD = Math.max(0.05, depthIn - shellWallIn);
    vol = Math.max(0.2, vol - innerW * innerH * innerD);
  }
  const holeVol = holeCount * Math.PI * Math.pow(holeDiaIn / 2, 2) * depthIn;
  vol = Math.max(0.25, vol - holeVol);
  if (hasCoil) {
    vol += coilTurns * Math.PI * coilDiaIn * 0.04;
  }
  const volumeIn3 = Number(vol.toFixed(3));
  const massLbs = Number((volumeIn3 * 0.098).toFixed(3)); // 6061-T6 aluminum default

  return {
    widthIn,
    heightIn,
    depthIn,
    filletRIn,
    chamferIn,
    shellWallIn,
    isShelled,
    hasCoil,
    coilTurns,
    coilPitchIn,
    coilDiaIn,
    holeCount,
    holeDiaIn,
    revolveAngleDeg,
    hasRevolve,
    flangeAngleDeg,
    flangeLengthIn,
    bendAllowanceIn,
    activeFeatureCount,
    volumeIn3,
    massLbs,
  };
}

// ============================================================================
// 4. Assembly Interference Check
// ============================================================================

export interface InterferenceClash {
  partA: string;
  partB: string;
  overlapIn3: number;
  severity: 'CLASH' | 'CLEARANCE';
  detail: string;
}

export function runAssemblyInterferenceCheck(
  parts: AssemblyPartState[],
  joints: AssemblyJoint[],
): InterferenceClash[] {
  const clashes: InterferenceClash[] = [];
  const manifoldOffsetJoint = joints.find((j) => j.id === 'jnt-manifold');
  const pistonJoint = joints.find((j) => j.id === 'jnt-piston');
  const valveJoint = joints.find((j) => j.id === 'jnt-valve');

  // Check parametric joint-driven physical interferences
  if (manifoldOffsetJoint && Math.abs(manifoldOffsetJoint.value) > 0.35) {
    clashes.push({
      partA: 'Weiand #7136 Manifold',
      partB: 'Performer 60909 Heads',
      overlapIn3: Number((Math.abs(manifoldOffsetJoint.value) * 1.42).toFixed(3)),
      severity: 'CLASH',
      detail: `Manifold offset ${manifoldOffsetJoint.value.toFixed(2)} in encroaches head port flange envelope.`,
    });
  }

  if (pistonJoint && valveJoint && pistonJoint.value > 3.1 && valveJoint.value > 0.48) {
    clashes.push({
      partA: '4.000" Forged Pistons',
      partB: 'Camless Valves (1.94"/1.50")',
      overlapIn3: 0.184,
      severity: 'CLASH',
      detail: `Piston at ${pistonJoint.value.toFixed(2)}" + valve lift ${valveJoint.value.toFixed(2)}" exceeds 0.054" quench margin.`,
    });
  }

  // Pairwise AABB intersection on visible parts with user offsets
  const visible = parts.filter((p) => p.visible);
  for (let i = 0; i < visible.length; i++) {
    for (let j = i + 1; j < visible.length; j++) {
      const a = visible[i];
      const b = visible[j];
      // Only check when user explicitly moved a part via positionOffset
      const moved =
        a.positionOffset.some((v) => Math.abs(v) > 0.01) ||
        b.positionOffset.some((v) => Math.abs(v) > 0.01);
      if (!moved) continue;
      const dx = Math.min(a.positionOffset[0] + a.sizeInches[0] / 2, b.positionOffset[0] + b.sizeInches[0] / 2) -
        Math.max(a.positionOffset[0] - a.sizeInches[0] / 2, b.positionOffset[0] - b.sizeInches[0] / 2);
      const dy = Math.min(a.positionOffset[1] + a.sizeInches[1] / 2, b.positionOffset[1] + b.sizeInches[1] / 2) -
        Math.max(a.positionOffset[1] - a.sizeInches[1] / 2, b.positionOffset[1] - b.sizeInches[1] / 2);
      const dz = Math.min(a.positionOffset[2] + a.sizeInches[2] / 2, b.positionOffset[2] + b.sizeInches[2] / 2) -
        Math.max(a.positionOffset[2] - a.sizeInches[2] / 2, b.positionOffset[2] - b.sizeInches[2] / 2);
      if (dx > 0.05 && dy > 0.05 && dz > 0.05) {
        clashes.push({
          partA: a.name,
          partB: b.name,
          overlapIn3: Number((dx * dy * dz).toFixed(3)),
          severity: 'CLASH',
          detail: `Bounding overlap (${dx.toFixed(2)}" × ${dy.toFixed(2)}" × ${dz.toFixed(2)}")`,
        });
      }
    }
  }

  return clashes;
}

// ============================================================================
// 5. CAD / Draft File Exporters & Importers
// ============================================================================

export function generateStepAp214(partName: string, specs: EvaluatedSolidSpecs): string {
  const ts = '2026-12-04T00:00:00';
  return [
    'ISO-10303-21;',
    'HEADER;',
    `FILE_DESCRIPTION(('PolyForge 3D Extrude-Approx Solid: ${partName}'),'2;1');`,
    `FILE_NAME('${partName.replace(/\s+/g, '_')}.stp','${ts}',('PolyForge 3D'),('PolyForge Studio'),'SolidCraft-Modeled-Path','PolyForge 3D','');`,
    `FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));`,
    'ENDSEC;',
    'DATA;',
    `#10=APPLICATION_CONTEXT('automotive design');`,
    `#20=PRODUCT_DEFINITION_SHAPE('','',#30);`,
    `#30=PRODUCT_DEFINITION('design','',#40,#50);`,
    `#40=PRODUCT_DEFINITION_FORMATION('Rev B','',#60);`,
    `#50=PRODUCT_DEFINITION_CONTEXT('part definition',#10,'design');`,
    `#60=PRODUCT('${partName}','${partName}','W=${specs.widthIn} H=${specs.heightIn} D=${specs.depthIn}',(#70));`,
    `#70=PRODUCT_CONTEXT('',#10,'mechanical');`,
    `#80=CARTESIAN_POINT('Origin',(0.0,0.0,0.0));`,
    `#90=CARTESIAN_POINT('CornerMax',(${specs.widthIn.toFixed(4)},${specs.heightIn.toFixed(4)},${specs.depthIn.toFixed(4)}));`,
    'ENDSEC;',
    'END-ISO-10303-21;',
  ].join('\n');
}

export function generateIges(partName: string, specs: EvaluatedSolidSpecs): string {
  const w = specs.widthIn.toFixed(3);
  const h = specs.heightIn.toFixed(3);
  const d = specs.depthIn.toFixed(3);
  return [
    `PolyForge 3D IGES 5.3 Export — ${partName} (${w} x ${h} x ${d} in)                S      1`,
    `1H,,1H;,12H${partName.slice(0, 12).padEnd(12)},36HPolyForgeStudio,16,38,15,38,15,,1.0,1,2HIN;   G      1`,
    `     110       1       0       1       0       0       0       000000001D      1`,
    `     110       0       0       1       0                               0D      2`,
    `110,0.0,0.0,0.0,${w},${h},${d};                                       1P      1`,
    `S      1G      1D      2P      1                                        T      1`,
  ].join('\n');
}

export function generateObjMesh(partName: string, specs: EvaluatedSolidSpecs): string {
  const hx = specs.widthIn / 2;
  const hy = specs.heightIn / 2;
  const hz = specs.depthIn;
  return [
    `# PolyForge 3D OBJ Export — ${partName}`,
    `o ${partName.replace(/\s+/g, '_')}`,
    `v ${-hx} ${-hy} 0`,
    `v ${hx} ${-hy} 0`,
    `v ${hx} ${hy} 0`,
    `v ${-hx} ${hy} 0`,
    `v ${-hx} ${-hy} ${hz}`,
    `v ${hx} ${-hy} ${hz}`,
    `v ${hx} ${hy} ${hz}`,
    `v ${-hx} ${hy} ${hz}`,
    'f 1 4 3 2',
    'f 5 6 7 8',
    'f 1 2 6 5',
    'f 2 3 7 6',
    'f 3 4 8 7',
    'f 4 1 5 8',
  ].join('\n');
}

export function generateBinaryStlBytes(specs: EvaluatedSolidSpecs): Uint8Array {
  const hx = specs.widthIn / 2;
  const hy = specs.heightIn / 2;
  const hz = specs.depthIn;
  const tris: Array<[[number, number, number], [number, number, number], [number, number, number], [number, number, number]]> = [
    [[0, 0, -1], [-hx, -hy, 0], [hx, hy, 0], [hx, -hy, 0]],
    [[0, 0, -1], [-hx, -hy, 0], [-hx, hy, 0], [hx, hy, 0]],
    [[0, 0, 1], [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz]],
    [[0, 0, 1], [-hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]],
    [[0, -1, 0], [-hx, -hy, 0], [hx, -hy, 0], [hx, -hy, hz]],
    [[0, -1, 0], [-hx, -hy, 0], [hx, -hy, hz], [-hx, -hy, hz]],
    [[0, 1, 0], [-hx, hy, 0], [hx, hy, hz], [hx, hy, 0]],
    [[0, 1, 0], [-hx, hy, 0], [-hx, hy, hz], [hx, hy, hz]],
    [[-1, 0, 0], [-hx, -hy, 0], [-hx, hy, hz], [-hx, hy, 0]],
    [[-1, 0, 0], [-hx, -hy, 0], [-hx, -hy, hz], [-hx, hy, hz]],
    [[1, 0, 0], [hx, -hy, 0], [hx, hy, 0], [hx, hy, hz]],
    [[1, 0, 0], [hx, -hy, 0], [hx, hy, hz], [hx, -hy, hz]],
  ];

  const byteLen = 84 + tris.length * 50;
  const buf = new ArrayBuffer(byteLen);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const header = 'PolyForge 3D Binary STL';
  for (let i = 0; i < header.length; i++) bytes[i] = header.charCodeAt(i);
  view.setUint32(80, tris.length, true);

  let offset = 84;
  for (const [n, a, b, c] of tris) {
    const vals = [...n, ...a, ...b, ...c];
    for (const v of vals) {
      view.setFloat32(offset, v, true);
      offset += 4;
    }
    view.setUint16(offset, 0, true);
    offset += 2;
  }
  return bytes;
}

export function generateGltf2Json(partName: string, specs: EvaluatedSolidSpecs): string {
  return JSON.stringify(
    {
      asset: { version: '2.0', generator: 'PolyForge 3D Studio' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [
        {
          name: partName,
          scale: [specs.widthIn, specs.heightIn, specs.depthIn],
          extras: {
            volumeIn3: specs.volumeIn3,
            massLbs: specs.massLbs,
            units: 'inches',
          },
        },
      ],
    },
    null,
    2,
  );
}

export function generateThreeMfXml(partName: string, specs: EvaluatedSolidSpecs): string {
  const hx = (specs.widthIn * 25.4) / 2;
  const hy = (specs.heightIn * 25.4) / 2;
  const hz = specs.depthIn * 25.4;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
    `  <metadata name="Title">${partName}</metadata>`,
    '  <resources><object id="1" type="model"><mesh>',
    '    <vertices>',
    `      <vertex x="${-hx}" y="${-hy}" z="0"/>`,
    `      <vertex x="${hx}" y="${-hy}" z="0"/>`,
    `      <vertex x="${hx}" y="${hy}" z="0"/>`,
    `      <vertex x="${-hx}" y="${hy}" z="0"/>`,
    `      <vertex x="${-hx}" y="${-hy}" z="${hz}"/>`,
    `      <vertex x="${hx}" y="${-hy}" z="${hz}"/>`,
    `      <vertex x="${hx}" y="${hy}" z="${hz}"/>`,
    `      <vertex x="${-hx}" y="${hy}" z="${hz}"/>`,
    '    </vertices>',
    '    <triangles>',
    '      <triangle v1="0" v2="2" v3="1"/><triangle v1="0" v2="3" v3="2"/>',
    '      <triangle v1="4" v2="5" v3="6"/><triangle v1="4" v2="6" v3="7"/>',
    '    </triangles>',
    '  </mesh></object></resources>',
    '  <build><item objectid="1"/></build>',
    '</model>',
  ].join('\n');
}

export function generateUrdfXml(partName: string, specs: EvaluatedSolidSpecs, joints: AssemblyJoint[]): string {
  const massKg = (specs.massLbs * 0.453592).toFixed(4);
  const jointXml = joints
    .map(
      (j) =>
        `  <joint name="${j.id}" type="${j.type === 'Revolute' ? 'revolute' : j.type === 'Slider' ? 'prismatic' : 'fixed'}">\n    <parent link="${j.partA}"/>\n    <child link="${j.partB}"/>\n    <limit lower="${j.min}" upper="${j.max}" effort="100" velocity="10"/>\n  </joint>`,
    )
    .join('\n');
  return [
    '<?xml version="1.0"?>',
    `<robot name="${partName.replace(/\s+/g, '_').toLowerCase()}">`,
    '  <link name="base_link">',
    '    <inertial>',
    `      <mass value="${massKg}"/>`,
    '      <inertia ixx="0.02" ixy="0" ixz="0" iyy="0.02" iyz="0" izz="0.04"/>',
    '    </inertial>',
    '    <visual><geometry>',
    `      <box size="${(specs.widthIn * 0.0254).toFixed(4)} ${(specs.heightIn * 0.0254).toFixed(4)} ${(specs.depthIn * 0.0254).toFixed(4)}"/>`,
    '    </geometry></visual>',
    '  </link>',
    jointXml,
    '</robot>',
  ].join('\n');
}

export function generateDraftDxf(
  version: 'R12' | 'R2000',
  entities: DraftEntity[],
  layers: DraftLayer[],
): string {
  const acVer = version === 'R12' ? 'AC1009' : 'AC1015';
  const lines: string[] = [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$ACADVER',
    '1', acVer,
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'ENTITIES',
  ];

  const layerNameMap = new Map(layers.map((l) => [l.id, l.name.toUpperCase().replace(/\s+/g, '_')]));

  for (const e of entities) {
    const layerName = layerNameMap.get(e.layerId) ?? '0';
    if (e.kind === 'Circle') {
      lines.push('0', 'CIRCLE', '8', layerName, '10', e.x1.toFixed(4), '20', e.y1.toFixed(4), '40', (e.r ?? 1).toFixed(4));
    } else if (e.kind === 'Rectangle') {
      const pts: Array<[number, number, number, number]> = [
        [e.x1, e.y1, e.x2, e.y1],
        [e.x2, e.y1, e.x2, e.y2],
        [e.x2, e.y2, e.x1, e.y2],
        [e.x1, e.y2, e.x1, e.y1],
      ];
      for (const [ax, ay, bx, by] of pts) {
        lines.push('0', 'LINE', '8', layerName, '10', ax.toFixed(4), '20', ay.toFixed(4), '11', bx.toFixed(4), '21', by.toFixed(4));
      }
    } else if (e.kind === 'Text') {
      lines.push('0', 'TEXT', '8', layerName, '10', e.x1.toFixed(4), '20', e.y1.toFixed(4), '40', '0.25', '1', e.text ?? 'NOTE');
    } else {
      lines.push('0', 'LINE', '8', layerName, '10', e.x1.toFixed(4), '20', e.y1.toFixed(4), '11', e.x2.toFixed(4), '21', e.y2.toFixed(4));
    }
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\n');
}

export function parseDraftDxf(dxfText: string, defaultLayerId: string): DraftEntity[] {
  const tokens = dxfText.split(/\r?\n/).map((s) => s.trim());
  const imported: DraftEntity[] = [];
  let idx = 0;
  while (idx < tokens.length - 1) {
    if (tokens[idx] === '0' && tokens[idx + 1] === 'LINE') {
      idx += 2;
      let x1 = 0, y1 = 0, x2 = 4, y2 = 4;
      while (idx < tokens.length - 1 && tokens[idx] !== '0') {
        const code = tokens[idx];
        const val = Number(tokens[idx + 1]);
        if (code === '10' && !Number.isNaN(val)) x1 = val;
        if (code === '20' && !Number.isNaN(val)) y1 = val;
        if (code === '11' && !Number.isNaN(val)) x2 = val;
        if (code === '21' && !Number.isNaN(val)) y2 = val;
        idx += 2;
      }
      imported.push({
        id: `dxf-${Date.now()}-${imported.length}`,
        layerId: defaultLayerId,
        kind: 'Line',
        x1,
        y1,
        x2,
        y2,
      });
      continue;
    }
    if (tokens[idx] === '0' && tokens[idx + 1] === 'CIRCLE') {
      idx += 2;
      let x1 = 0, y1 = 0, r = 1;
      while (idx < tokens.length - 1 && tokens[idx] !== '0') {
        const code = tokens[idx];
        const val = Number(tokens[idx + 1]);
        if (code === '10' && !Number.isNaN(val)) x1 = val;
        if (code === '20' && !Number.isNaN(val)) y1 = val;
        if (code === '40' && !Number.isNaN(val)) r = val;
        idx += 2;
      }
      imported.push({
        id: `dxf-${Date.now()}-${imported.length}`,
        layerId: defaultLayerId,
        kind: 'Circle',
        x1,
        y1,
        x2: x1 + r,
        y2: y1,
        r,
      });
      continue;
    }
    idx++;
  }
  return imported;
}

// ============================================================================
// 6. Workspace FEA (Static Stress / Modal / Thermal) & CAM G-Code
// ============================================================================

export interface FeaSimulationOutput {
  minStressKsi: number;
  maxStressKsi: number;
  factorOfSafety: number;
  nodeCount: number;
  elementCount: number;
  modalFrequenciesHz: [number, number, number];
  thermalMinF: number;
  thermalMaxF: number;
}

export function runWorkspaceSimulation(
  forceLbf: number,
  meshDensity: 'Coarse' | 'Medium' | 'Fine',
  yieldKsi = 40, // 6061-T6 default
  areaIn2 = 2.4,
): FeaSimulationOutput {
  const nominalKsi = Math.abs(forceLbf) / Math.max(0.25, areaIn2) / 1000;
  const densityFactor = meshDensity === 'Fine' ? 1.12 : meshDensity === 'Medium' ? 1.04 : 0.96;
  const maxStressKsi = Number(Math.max(1.2, nominalKsi * 2.85 * densityFactor + 4.2).toFixed(2));
  const minStressKsi = Number(Math.max(0.2, maxStressKsi * 0.08).toFixed(2));
  const factorOfSafety = Number((yieldKsi / maxStressKsi).toFixed(2));
  const nodeCount = meshDensity === 'Fine' ? 48200 : meshDensity === 'Medium' ? 14800 : 3900;
  const elementCount = meshDensity === 'Fine' ? 29400 : meshDensity === 'Medium' ? 8900 : 2150;

  return {
    minStressKsi,
    maxStressKsi,
    factorOfSafety,
    nodeCount,
    elementCount,
    modalFrequenciesHz: [
      Number((184.5 * (meshDensity === 'Fine' ? 0.99 : 1.0)).toFixed(1)),
      Number((412.8 * (meshDensity === 'Fine' ? 0.995 : 1.0)).toFixed(1)),
      Number((768.2).toFixed(1)),
    ],
    thermalMinF: 145,
    thermalMaxF: 1350,
  };
}

export interface CamToolpathSegment {
  x: number;
  y: number;
  z: number;
  rapid: boolean;
}

export function generateCamToolpath(
  strategy: '2D Adaptive' | 'Pocket' | 'Contour' | 'Drilling' | 'Facing',
  stockX: number,
  stockY: number,
  toolDia: number,
  depthIn: number,
): CamToolpathSegment[] {
  const segs: CamToolpathSegment[] = [];
  const margin = Math.max(0.2, toolDia * 0.55);
  const minX = margin;
  const maxX = Math.max(minX + 0.5, stockX - margin);
  const minY = margin;
  const maxY = Math.max(minY + 0.5, stockY - margin);

  if (strategy === 'Drilling') {
    const xs = [stockX * 0.2, stockX * 0.5, stockX * 0.8];
    const cy = stockY * 0.5;
    for (const x of xs) {
      segs.push({ x, y: cy, z: 0.25, rapid: true });
      segs.push({ x, y: cy, z: -depthIn, rapid: false });
      segs.push({ x, y: cy, z: 0.25, rapid: true });
    }
    return segs;
  }

  if (strategy === 'Contour') {
    segs.push({ x: minX, y: minY, z: 0.25, rapid: true });
    segs.push({ x: minX, y: minY, z: -depthIn, rapid: false });
    segs.push({ x: maxX, y: minY, z: -depthIn, rapid: false });
    segs.push({ x: maxX, y: maxY, z: -depthIn, rapid: false });
    segs.push({ x: minX, y: maxY, z: -depthIn, rapid: false });
    segs.push({ x: minX, y: minY, z: -depthIn, rapid: false });
    segs.push({ x: minX, y: minY, z: 0.25, rapid: true });
    return segs;
  }

  // Facing / Pocket / 2D Adaptive raster/trochoidal pass
  const step = Math.max(0.25, toolDia * (strategy === '2D Adaptive' ? 0.35 : 0.65));
  segs.push({ x: minX, y: minY, z: 0.25, rapid: true });
  segs.push({ x: minX, y: minY, z: -depthIn, rapid: false });
  let dir = 1;
  for (let y = minY; y <= maxY + 0.001; y += step) {
    const clampedY = Math.min(maxY, y);
    if (dir > 0) {
      segs.push({ x: maxX, y: clampedY, z: -depthIn, rapid: false });
    } else {
      segs.push({ x: minX, y: clampedY, z: -depthIn, rapid: false });
    }
    dir *= -1;
  }
  segs.push({ x: minX, y: minY, z: 0.25, rapid: true });
  return segs;
}

export function generateGCode(input: {
  wcs: 'G54' | 'G55' | 'G56';
  strategy: string;
  toolName: string;
  spindleRpm: number;
  feedRateIpm: number;
  segments: CamToolpathSegment[];
}): string {
  const lines = [
    '%',
    `O3501 (POLYFORGE CAM - ${input.strategy.toUpperCase()})`,
    '(WARNING: Verify on the machine before running.)',
    `G90 G20 G17 G40 G49 G80`,
    `${input.wcs}`,
    `T1 M06 (${input.toolName})`,
    `S${Math.round(input.spindleRpm)} M03`,
    'M08',
  ];

  for (const s of input.segments) {
    if (s.rapid) {
      lines.push(`G00 X${s.x.toFixed(4)} Y${s.y.toFixed(4)} Z${s.z.toFixed(4)}`);
    } else {
      lines.push(`G01 X${s.x.toFixed(4)} Y${s.y.toFixed(4)} Z${s.z.toFixed(4)} F${input.feedRateIpm.toFixed(1)}`);
    }
  }

  lines.push('G00 Z1.0000', 'M09', 'M05', 'G28 G91 Z0.', 'M30', '%');
  return lines.join('\n');
}

// ============================================================================
// 7. Render Material Library & Swatches (Pantone / RAL)
// ============================================================================

export const STUDIO_MATERIALS: StudioMaterialDef[] = [
  { id: 'mat-polished-al', name: 'Polished Aluminum', category: 'Metals', color: '#eaf1f7', metalness: 0.98, roughness: 0.08, ior: 1.39, clearcoat: 0.82, bump: false },
  { id: 'mat-brushed-steel', name: 'Brushed Steel', category: 'Metals', color: '#b8c2ce', metalness: 0.94, roughness: 0.26, ior: 2.50, clearcoat: 0.15, bump: true },
  { id: 'mat-cast-iron', name: 'Cast Iron', category: 'Metals', color: '#39404a', metalness: 0.45, roughness: 0.84, ior: 2.20, clearcoat: 0.0, bump: true },
  { id: 'mat-chrome', name: 'Chrome', category: 'Metals', color: '#f4f8fc', metalness: 1.0, roughness: 0.04, ior: 2.95, clearcoat: 0.95, bump: false },
  { id: 'mat-brass', name: 'Brass', category: 'Metals', color: '#d9a43d', metalness: 0.92, roughness: 0.21, ior: 1.50, clearcoat: 0.25, bump: false },
  { id: 'mat-copper', name: 'Copper', category: 'Metals', color: '#d66c2d', metalness: 0.93, roughness: 0.22, ior: 1.15, clearcoat: 0.20, bump: true },
  { id: 'mat-chevy-orange', name: 'Chevy Orange', category: 'Paints', color: '#e34a10', metalness: 0.10, roughness: 0.24, ior: 1.50, clearcoat: 0.88, bump: true },
  { id: 'mat-paint-black', name: 'Black', category: 'Paints', color: '#141920', metalness: 0.18, roughness: 0.22, ior: 1.50, clearcoat: 0.78, bump: false },
  { id: 'mat-primer-grey', name: 'Primer Grey', category: 'Paints', color: '#7d8590', metalness: 0.05, roughness: 0.62, ior: 1.48, clearcoat: 0.05, bump: true },
  { id: 'mat-plastics', name: 'Plastics (PA66-GF30)', category: 'Plastics', color: '#242b35', metalness: 0.02, roughness: 0.44, ior: 1.52, clearcoat: 0.18, bump: false },
  { id: 'mat-rubber', name: 'Rubber (Viton)', category: 'Rubber', color: '#14171c', metalness: 0.0, roughness: 0.95, ior: 1.46, clearcoat: 0.0, bump: false },
  { id: 'mat-glass', name: 'Optical Glass', category: 'Glass', color: '#dbeafe', metalness: 0.0, roughness: 0.04, ior: 1.52, clearcoat: 1.0, bump: false },
];

export const COLOR_SWATCHES = {
  RAL: [
    { code: 'RAL 2004', name: 'Pure Orange', hex: '#e34a10' },
    { code: 'RAL 9005', name: 'Jet Black', hex: '#14171c' },
    { code: 'RAL 7035', name: 'Light Grey', hex: '#9ea6b0' },
    { code: 'RAL 5015', name: 'Sky Blue', hex: '#1d6fd6' },
    { code: 'RAL 1023', name: 'Traffic Yellow', hex: '#eab308' },
  ],
  Pantone: [
    { code: 'PMS 172 C', name: 'Engine Red-Orange', hex: '#fa4616' },
    { code: 'PMS 877 C', name: 'Billet Silver', hex: '#a8b1bc' },
    { code: 'PMS 286 C', name: 'Anodize Blue', hex: '#0032a0' },
    { code: 'PMS 871 C', name: 'Phoenix Gold', hex: '#b48a3e' },
    { code: 'PMS Black C', name: 'Satin Charcoal', hex: '#23272c' },
  ],
};

// ============================================================================
// 8. Hardware Capabilities Specification & Live Machine Check
// ============================================================================

export interface HardwareTierSpec {
  id: 'Minimum' | 'Recommended' | '8K Studio';
  title: string;
  subtitle: string;
  cpu: string;
  ram: string;
  gpu: string;
  storage: string;
  display: string;
  network: string;
  canDo: string[];
  cannotDo: string[];
}

export const HARDWARE_TIERS: HardwareTierSpec[] = [
  {
    id: 'Minimum',
    title: 'MINIMUM',
    subtitle: 'Modeling and 1080p',
    cpu: '4-core CPU',
    ram: '8 GB RAM',
    gpu: 'Integrated graphics with WebGL2',
    storage: '10 GB free space on an SSD',
    display: '1080p display; any modern browser',
    network: 'Standard connection',
    canDo: [
      'Full parametric modeling',
      '2D drafting & DXF R12/R2000',
      'Assemblies & joint articulation',
      '1080p stills and 1080p video export',
    ],
    cannotDo: [
      'Real-time hardware ray tracing',
      '4K or 8K export (buttons show "needs Recommended tier or better")',
    ],
  },
  {
    id: 'Recommended',
    title: 'RECOMMENDED',
    subtitle: 'Real-time ray tracing and 4K',
    cpu: '8-core / 16-thread CPU',
    ram: '32 GB RAM',
    gpu: 'Dedicated GPU with 8 GB VRAM & hardware ray-tracing cores',
    storage: 'NVMe SSD with 50 GB free',
    display: '4K display, color-accurate',
    network: 'Wired network for sharing',
    canDo: [
      'Everything in Minimum',
      '16-bit HalfFloat HDR framebuffer + PMREM reflections + SSAO/Bloom/Bokeh DoF',
      '4K stills (3840×2160) & 4K video',
      'FEA simulation on medium meshes & CAM toolpath simulation',
    ],
    cannotDo: [
      '8K stills & 8K video export (requires 8K Studio tier)',
      'True BVH path-tracing, multi-bounce GI, refractive caustics & 16-bit EXR export (not yet built)',
    ],
  },
  {
    id: '8K Studio',
    title: '8K STUDIO',
    subtitle: '8K rendering and video',
    cpu: '16-core CPU',
    ram: '64 GB RAM',
    gpu: 'Dedicated GPU with 16–24 GB VRAM & hardware ray-tracing cores',
    storage: 'NVMe SSD with 100 GB free',
    display: '8K-capable display, color-accurate',
    network: 'Wired network',
    canDo: [
      'Everything in Recommended',
      '8K stills (7680×4320) and 8K video',
      'Heavy FEA meshes (Fine density)',
      'Full assemblies with live motion studies',
    ],
    cannotDo: [
      'True BVH path-tracing, multi-bounce GI, refractive caustics & 16-bit EXR export (not yet built)',
    ],
  },
];

export const MODULE_HARDWARE_MAP = [
  { module: 'Modeler', requirement: 'CPU cores for live rebuilds, RAM for large assemblies' },
  { module: 'Draft', requirement: 'CPU and display resolution for sheets' },
  { module: 'Workspace Simulation', requirement: 'CPU cores plus RAM for mesh density' },
  { module: 'CAM', requirement: 'CPU for toolpath calculation' },
  { module: 'Render', requirement: 'WebGL2 GPU VRAM for HalfFloat HDR, PMREM, SSAO, Bloom & Bokeh DoF' },
  { module: 'Video', requirement: 'GPU plus RAM plus SSD speed for 4K/8K WebM capture' },
];

export function evaluateMachineHardware(probe: {
  cpuCores: number | null;
  deviceMemoryGb: number | null;
  gpuRenderer: string | null;
  screenWidth: number | null;
  screenHeight: number | null;
  devicePixelRatio: number | null;
}): HardwareCheckResult {
  const gpu = probe.gpuRenderer ?? '';
  const isSoftwareGl =
    !probe.gpuRenderer ||
    /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);

  const cores = probe.cpuCores ?? 0;
  const effWidth = (probe.screenWidth ?? 0) * (probe.devicePixelRatio ?? 1);

  let detectedTier: HardwareCheckResult['detectedTier'] = 'Minimum';
  if (!isSoftwareGl && cores >= 16 && effWidth >= 3840) {
    detectedTier = '8K Studio';
  } else if (!isSoftwareGl && cores >= 8) {
    detectedTier = 'Recommended';
  }

  const availableFeatures = [
    'Full parametric modeling & sketch constraint solver',
    '2D drafting, sheet views & DXF R12/R2000 import/export',
    'Assembly joints, interference check & coarse/medium FEA preview',
    'CAM toolpath simulation & G-code generation',
    '1080p still renders, Substance procedural grains, & AR/VR .glb export',
  ];

  const degradedFeatures: Array<{ feature: string; reason: string }> = [];
  if (detectedTier === 'Minimum') {
    const why = isSoftwareGl
      ? 'Software WebGL or no hardware GPU reported by this browser.'
      : `Reported ${cores || 'unknown'} CPU cores; Recommended tier needs 8+ cores and dedicated GPU.`;
    degradedFeatures.push(
      { feature: 'HalfFloat HDR + SSAO/Bokeh Post-Processing', reason: `Graded down to PBR raster preview — ${why}` },
      { feature: '4K Still & 4K Video Export', reason: 'Disabled — needs Recommended tier or better.' },
      { feature: '8K Still & 8K Video Export', reason: 'Disabled — needs 8K Studio tier.' },
    );
  } else if (detectedTier === 'Recommended') {
    availableFeatures.push('16-bit HalfFloat HDR framebuffer, PMREM reflections & Bokeh DoF', '4K stills & 4K WebM capture');
    degradedFeatures.push({
      feature: '8K Still & 8K Video Export',
      reason: 'Disabled — needs 8K Studio tier (16-core CPU, 64 GB RAM, 16–24 GB VRAM GPU).',
    });
  } else {
    availableFeatures.push(
      '16-bit HalfFloat HDR framebuffer, PMREM reflections & Bokeh DoF',
      '4K & 8K stills and WebM capture',
      'Heavy Fine-mesh FEA simulation',
    );
  }

  return {
    ...probe,
    isSoftwareGl,
    detectedTier,
    availableFeatures,
    degradedFeatures,
  };
}

// ============================================================================
// 9. Initial Shared Cross-Module State & Config Presets
// ============================================================================

export function applyConfigVariant(
  variant: ConfigVariantId,
  params: NamedParameter[],
): NamedParameter[] {
  return resolveParameters(
    params.map((p) => {
      if (variant === 'verified-baseline') {
        if (p.name === 'rod_length') return { ...p, expression: '5.700', provenance: 'SOURCED' };
        if (p.name === 'extrude_depth') return { ...p, expression: '0.625', provenance: 'SOURCED' };
        if (p.name === 'quench') return { ...p, expression: '0.054', provenance: 'DERIVED' };
      } else {
        if (p.name === 'rod_length') return { ...p, expression: '5.150', provenance: 'CONCEPT' };
        if (p.name === 'extrude_depth') return { ...p, expression: '0.500', provenance: 'CONCEPT' };
        if (p.name === 'quench') return { ...p, expression: '0.054', provenance: 'DERIVED' };
      }
      return p;
    }),
  );
}

export function createInitialStudioState(): PolyForgeStudioState {
  const baseParams: NamedParameter[] = [
    { name: 'bore_dia', expression: '4.000', valueIn: 4.0, unit: 'in', provenance: 'SOURCED', note: 'SBC 350 cylinder bore' },
    { name: 'stroke', expression: '3.480', valueIn: 3.48, unit: 'in', provenance: 'SOURCED', note: 'Crankshaft stroke' },
    { name: 'rod_length', expression: '5.150', valueIn: 5.15, unit: 'in', provenance: 'CONCEPT', note: 'Rev B prototype rod (Verified Baseline = 5.700)' },
    { name: 'deck_height', expression: '9.025', valueIn: 9.025, unit: 'in', provenance: 'SOURCED', note: 'SBC block deck height' },
    { name: 'apex_height', expression: 'deck_height * 1.41421356', valueIn: 12.763277, unit: 'in', provenance: 'DERIVED', note: 'Derived 90 deg V8 deck apex (not 12.765)' },
    { name: 'wall', expression: 'bore_dia * 0.08', valueIn: 0.32, unit: 'in', provenance: 'DERIVED', note: 'Parametric cylinder wall rule' },
    { name: 'flange_w', expression: '2.500', valueIn: 2.5, unit: 'in', provenance: 'SOURCED', note: 'Header/head flange width' },
    { name: 'extrude_depth', expression: '0.500', valueIn: 0.5, unit: 'in', provenance: 'CONCEPT', note: 'Parametric flange boss depth' },
    { name: 'manifold_h', expression: '3.6875', valueIn: 3.6875, unit: 'in', provenance: "NEEDING RAY'S MEASUREMENT", note: 'Weiand #7136 3.6875" -> 12.7125" stack vs 12.763277" apex (delta 0.0508")' },
    { name: 'spring_turns', expression: '6', valueIn: 6, unit: 'in', provenance: 'CONCEPT', note: 'Camless valve return spring coils' },
    { name: 'spring_pitch', expression: '0.350', valueIn: 0.35, unit: 'in', provenance: 'CONCEPT', note: 'Helical spring pitch' },
    { name: 'quench', expression: '0.054', valueIn: 0.054, unit: 'in', provenance: 'DERIVED', note: '0.015 deck + 0.039 MLS gasket' },
  ];

  const initialSketchEntities: SketchEntity[] = [
    { id: 'sk-rect', kind: 'rectangle', x1: -1.25, y1: -2.0, x2: 1.25, y2: 2.0, construction: false, fixed: true, label: 'Flange Profile' },
    { id: 'sk-bore', kind: 'circle', x1: 0, y1: 0, x2: 0.75, y2: 0, r: 0.75, construction: false, label: 'Center Port Bore' },
    { id: 'sk-axis', kind: 'line', x1: -1.6, y1: 0, x2: 1.6, y2: 0, construction: true, label: 'Datum Centerline' },
  ];

  const initialConstraints: SketchConstraint[] = [
    { id: 'c-fix', type: 'Fix', entityIds: ['sk-rect'] },
    { id: 'c-conc', type: 'Concentric', entityIds: ['sk-rect', 'sk-bore'] },
  ];

  const initialDimensions: SketchDimension[] = [
    { id: 'dim-w', type: 'Linear-H', entityId: 'sk-rect', label: 'Flange Width', valueIn: 2.5, locked: true },
    { id: 'dim-h', type: 'Linear-V', entityId: 'sk-rect', label: 'Flange Height', valueIn: 4.0, locked: true },
    { id: 'dim-d', type: 'Diameter', entityId: 'sk-bore', label: 'Port Bore Dia', valueIn: 1.5, locked: true },
  ];

  const initialFeatures: FeatureNode[] = [
    { id: 'ft-1', name: 'Base Sketch (Flange)', kind: 'Sketch', suppressed: false, params: {} },
    { id: 'ft-2', name: 'Extrude Flange Boss', kind: 'Extrude', suppressed: false, params: { depthIn: 0.5, extrudeMode: 'Blind' } },
    { id: 'ft-3', name: 'Valve Return Spring Coil', kind: 'Coil', suppressed: false, params: { coilTurns: 6, coilPitchIn: 0.35, coilDiaIn: 1.45 } },
    { id: 'ft-4', name: 'Mounting Bolt Hole (3/8-16 UNC)', kind: 'Hole', suppressed: false, params: { holeDiaIn: 0.375, holeStandard: '3/8-16 UNC', holeStyle: 'Tap' } },
    { id: 'ft-5', name: 'Edge Fillet R0.125"', kind: 'Fillet', suppressed: false, params: { filletRadiusIn: 0.125, tangentChain: true } },
    { id: 'ft-6', name: 'Linear Bolt Pattern (3x)', kind: 'Pattern', suppressed: false, params: { patternType: 'Linear', patternCount: 3, patternSpacingIn: 1.1 } },
  ];

  return {
    units: 'in',
    activeConfig: 'rev-b',
    activePlane: 'Block Deck Face (9.025")',
    sketchEntities: initialSketchEntities,
    sketchConstraints: initialConstraints,
    sketchDimensions: initialDimensions,
    features: initialFeatures,
    rollbackIndex: initialFeatures.length - 1,
    parameters: resolveParameters(baseParams),
    parts: [
      { id: 'block', name: 'Engine Block (Chevy Orange)', visible: true, materialId: 'mat-chevy-orange', opacity: 1, positionOffset: [0, 0, 0], sizeInches: [24, 14, 16] },
      { id: 'camless-heads', name: 'Camless Solenoid Heads (16x)', visible: true, materialId: 'mat-brushed-steel', opacity: 1, positionOffset: [0, 0, 0], sizeInches: [19.685, 6, 8] },
      { id: 'intake', name: 'Weiand #7136 Blower Manifold', visible: true, materialId: 'mat-polished-al', opacity: 1, positionOffset: [0, 0, 0], sizeInches: [18, 7, 10] },
      { id: 'headers', name: 'Tubular Headers (304SS)', visible: true, materialId: 'mat-brass', opacity: 1, positionOffset: [0, 0, 0], sizeInches: [20, 6, 6] },
      { id: 'pulleys', name: 'Front Drive & 0.5x Cam Sprocket', visible: true, materialId: 'mat-chrome', opacity: 1, positionOffset: [0, 0, 0], sizeInches: [10, 10, 4] },
      { id: 'radiator', name: 'Aluminum Finned Radiator', visible: true, materialId: 'mat-polished-al', opacity: 1, positionOffset: [0, 0, 0], sizeInches: [24.5, 16.5, 2.25] },
      { id: 'custom-part', name: 'Modeled Parametric Part (Live)', visible: true, materialId: 'mat-polished-al', opacity: 1, positionOffset: [0, 0, 0], sizeInches: [2.5, 4.0, 0.5] },
    ],
    joints: [
      { id: 'jnt-crank', name: 'Crankshaft Revolute', type: 'Revolute', partA: 'Engine Block', partB: 'Crankshaft', value: 0, min: 0, max: 720, unit: 'deg' },
      { id: 'jnt-piston', name: 'Piston #1 Slider', type: 'Slider', partA: 'Cylinder Bore #1', partB: 'Piston #1', value: 1.74, min: 0, max: 3.48, unit: 'in' },
      { id: 'jnt-valve', name: 'Solenoid Valve Cylindrical', type: 'Cylindrical', partA: 'Performer Head', partB: 'Intake Valve #1', value: 0.25, min: 0, max: 0.65, unit: 'in' },
      { id: 'jnt-manifold', name: 'Manifold Seat Rigid/Offset', type: 'Rigid', partA: 'Deck Apex (12.763277")', partB: 'Weiand #7136', value: 0, min: -0.6, max: 0.6, unit: 'in' },
      { id: 'jnt-ball', name: 'Throttle Linkage Ball', type: 'Ball', partA: 'Blower Hat', partB: 'Linkage Rod', value: 12, min: -45, max: 45, unit: 'deg' },
    ],
    selectedPartId: 'custom-part',
    activeSpacePartId: 'custom-flange',
    activeAlloyId: 'alloy-6061-t6',
    spaceDesignLoadLbf: 1850,
    verifiedDims: {
      widthVerified: true,
      heightVerified: true,
      depthVerified: false,
      holeVerified: false,
    },
    studioPreset: 'Dark Studio',
    hdriEnv: 'Studio',
    hdriRotationDeg: 25,
    hdriIntensity: 1.15,
    causticsEnabled: true,
    rayTraceReflections: true,
    globalIllumination: true,
    softShadows: true,
    ambientOcclusion: true,
    denoise: true,
    cameraProjection: 'Perspective',
    focalLengthMm: 50,
    fStop: 5.6,
    focusPartId: 'custom-part',
    turntableAuto: false,
    sunTimeOfDay: 13.5,
    lights: [
      { id: 'lt-key', name: 'Key Softbox', type: 'Key', enabled: true, intensity: 2.2, color: '#fff6ea', position: [4.8, 7.4, 4.8] },
      { id: 'lt-fill', name: 'Cool Fill Light', type: 'Fill', enabled: true, intensity: 0.9, color: '#cfe4ff', position: [-5.2, 3.8, 3.6] },
      { id: 'lt-rim', name: 'Rim Strip', type: 'Rim', enabled: true, intensity: 1.35, color: '#e2f0ff', position: [-2.5, 4.6, -5.6] },
    ],
    hdrPins: [
      { id: 'pin-1', u: 0.52, v: 0.22, brightness: 1.4, color: '#fff7ed' },
      { id: 'pin-2', u: 0.22, v: 0.42, brightness: 0.9, color: '#bae6fd' },
    ],
    explodeFactor: 0,
    sectionCutEnabled: false,
    sectionCutPos: 0.1,
    runCyclePlaying: false,
    runCycleRpm: 1800,
    slowMoFactor: 1,
    dofEnabled: false,
    motionBlurShutter: 0.2,
    titleCardEnabled: true,
    titleCardText: 'SBC 350 REV B — LIVE PARAMETRIC ASSEMBLY',
    fadeInOut: true,
  };
}

export type StudioSceneSubject = 'full-studio' | 'space-part-only';

export function resolveStudioPreviewSubject(opts: {
  moduleKind: 'modeler' | 'render' | 'workspace' | 'video';
  selectedPartId: string;
  activeSpacePartId: SpacePartTemplateId;
  modelerSubPanel?: string;
  override?: 'auto' | StudioSceneSubject;
}): StudioSceneSubject {
  if (opts.override === 'space-part-only' || opts.override === 'full-studio') {
    return opts.override;
  }
  if (opts.moduleKind === 'modeler') {
    if (opts.modelerSubPanel === 'assemblies') {
      return 'full-studio';
    }
    return opts.selectedPartId === 'custom-part' ? 'space-part-only' : 'full-studio';
  }
  if (opts.selectedPartId === 'custom-part' && opts.activeSpacePartId !== 'custom-flange') {
    return 'space-part-only';
  }
  return 'full-studio';
}

