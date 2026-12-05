import { computeEngineDerivedSpecs, ParametricEngineSpec } from '../data/parametricEngines';
import { RAYS_VERIFIED_BASELINE } from '../data/sbc350Data';
import {
  evaluateToleranceStackAndRingGap,
  SavedBuildLike,
  ToleranceStackReport,
} from '../utils/engineSimulation';
import { EvaluatedSolidSpecs } from '../utils/studioEngine';

export interface ParametricSolidParams {
  boreIn: number;
  strokeIn: number;
  deckHeightIn: number;
  rodLengthIn: number;
  camLiftIn: number;
  cylinders?: number;
  bankAngleDeg?: number;
  layout?: 'V' | 'Inline' | 'Boxer';
}

export interface ParametricEngineSolidSummary {
  sweptDisplacementIn3: number;
  sweptDisplacementCc: number;
  blockSolidVolumeIn3: number;
  blockSolidVolumeCc: number;
  headPairSolidVolumeIn3: number;
  headPairSolidVolumeCc: number;
  rotatingAndRodSolidVolumeIn3: number;
  totalMetalVolumeIn3: number;
  totalMetalVolumeCc: number;
  estimatedDryMassLbs: number;
  rodStrokeRatio: number;
  pistonPinCompressionHeightIn: number;
  recommendedMinWallIn: number;
  blockLengthIn: number;
  provenance: 'CALCULATED';
}

export function computeParametricEngineSolidVolumes(
  params: ParametricSolidParams,
  blockDensityLbIn3 = 0.26, // ASTM A48 Class 30 Cast Iron default (0.098 for Aluminum 356)
  headDensityLbIn3 = 0.098,
): ParametricEngineSolidSummary {
  const bore = Math.max(2.0, params.boreIn);
  const stroke = Math.max(2.0, params.strokeIn);
  const deck = Math.max(6.5, params.deckHeightIn);
  const rod = Math.max(4.0, params.rodLengthIn);
  const camLift = Math.max(0.25, params.camLiftIn);
  const cyl = Math.max(1, Math.round(params.cylinders ?? 8));
  const layout = params.layout ?? 'V';
  const cylPerBank = layout === 'Inline' ? cyl : Math.max(1, Math.round(cyl / 2));

  const boreRadius = bore / 2;
  const boreArea = Math.PI * boreRadius * boreRadius;
  const sweptDisplacementIn3 = Number((boreArea * stroke * cyl).toFixed(3));
  const sweptDisplacementCc = Number((sweptDisplacementIn3 * 16.387064).toFixed(1));

  // Parametric block envelope minus swept cylinder & coolant jacket cavities
  const wallIn = Math.max(0.28, bore * 0.085);
  const borePitchIn = bore + wallIn * 1.25;
  const blockLengthIn = Number(((cylPerBank - 1) * borePitchIn + bore + 2.4).toFixed(3));
  const bankWidthIn = bore + wallIn * 2.4;
  const deckSectionHeightIn = Math.max(4.0, deck - stroke * 0.5);
  const grossBlockBankVol = (layout === 'Inline' ? 1 : 2) * blockLengthIn * bankWidthIn * deckSectionHeightIn * 0.62;
  const cylinderHollowVol = boreArea * (stroke + 1.25) * cyl;
  const coolantJacketHollowFactor = 0.28;
  const blockSolidVolumeIn3 = Number(
    Math.max(45, (grossBlockBankVol - cylinderHollowVol) * (1 - coolantJacketHollowFactor)).toFixed(2),
  );
  const blockSolidVolumeCc = Number((blockSolidVolumeIn3 * 16.387064).toFixed(1));

  // Cylinder heads (two banks for V/Boxer, one for Inline) sized from bore pitch and cam/valve lift envelope
  const headBanks = layout === 'Inline' ? 1 : 2;
  const headHeightIn = 3.95 + Math.max(0, (camLift - 0.48) * 1.4);
  const headSolidFactor = 0.44;
  const headPairSolidVolumeIn3 = Number(
    (headBanks * (blockLengthIn - 0.8) * (bore + 1.15) * headHeightIn * headSolidFactor).toFixed(2),
  );
  const headPairSolidVolumeCc = Number((headPairSolidVolumeIn3 * 16.387064).toFixed(1));

  // Rotating kit (forged crank + H/I-beam rods + pistons scaled by rod length & bore)
  const crankCounterweightVol = (stroke * 0.72) * 14.5 * cyl * 0.45;
  const rodVolEach = 1.45 * rod + 2.1;
  const pistonVolEach = boreArea * 0.92;
  const rotatingAndRodSolidVolumeIn3 = Number(
    (crankCounterweightVol + cyl * (rodVolEach + pistonVolEach)).toFixed(2),
  );

  const totalMetalVolumeIn3 = Number(
    (blockSolidVolumeIn3 + headPairSolidVolumeIn3 + rotatingAndRodSolidVolumeIn3).toFixed(2),
  );
  const totalMetalVolumeCc = Number((totalMetalVolumeIn3 * 16.387064).toFixed(1));

  const estimatedDryMassLbs = Number(
    (
      blockSolidVolumeIn3 * blockDensityLbIn3 +
      headPairSolidVolumeIn3 * headDensityLbIn3 +
      rotatingAndRodSolidVolumeIn3 * 0.283 +
      42 // intake/oil pan/timing/fasteners dress allowance
    ).toFixed(1),
  );

  const pistonPinCompressionHeightIn = Number((deck - (stroke / 2 + rod + 0.015)).toFixed(3));
  const rodStrokeRatio = Number((rod / stroke).toFixed(3));
  const recommendedMinWallIn = Number((bore * 0.062).toFixed(3));

  return {
    sweptDisplacementIn3,
    sweptDisplacementCc,
    blockSolidVolumeIn3,
    blockSolidVolumeCc,
    headPairSolidVolumeIn3,
    headPairSolidVolumeCc,
    rotatingAndRodSolidVolumeIn3,
    totalMetalVolumeIn3,
    totalMetalVolumeCc,
    estimatedDryMassLbs,
    rodStrokeRatio,
    pistonPinCompressionHeightIn,
    recommendedMinWallIn,
    blockLengthIn,
    provenance: 'CALCULATED',
  };
}

// ============================================================================
// Indexed Manifold Mesh + Watertight Euler/Twinned-Edge Validator & STL Export
// ============================================================================

export interface IndexedManifoldMesh {
  name: string;
  units: 'inches';
  vertices: Array<[number, number, number]>;
  triangles: Array<[number, number, number]>; // CCW outward winding
}

export interface ManifoldValidationReport {
  isWatertight: boolean;
  vertexCount: number;
  edgeCount: number;
  triangleCount: number;
  eulerCharacteristic: number; // V - E + F
  boundaryEdges: number;
  nonManifoldEdges: number;
  signedVolumeIn3: number;
  notes: string;
}

export function buildExtrudedManifoldPlateMesh(
  name: string,
  specs: Pick<EvaluatedSolidSpecs, 'widthIn' | 'heightIn' | 'depthIn' | 'holeCount' | 'holeDiaIn'>,
): IndexedManifoldMesh {
  const hx = Math.max(0.1, specs.widthIn) / 2;
  const hy = Math.max(0.1, specs.heightIn) / 2;
  const hz = Math.max(0.05, specs.depthIn);

  // If center bore hole requested, build a closed watertight hollow rectangular prism with square-chamfered center bore (genus 1)
  // Otherwise closed manifold prism (genus 0). Both have 0 boundary edges and 0 non-manifold edges.
  if (specs.holeCount > 0 && specs.holeDiaIn > 0.05 && specs.holeDiaIn < Math.min(specs.widthIn, specs.heightIn) * 0.72) {
    const segs = 16;
    const holeR = specs.holeDiaIn * 0.5;
    const vertices: Array<[number, number, number]> = [];
    const triangles: Array<[number, number, number]> = [];

    // Outer loop: 16 boundary points mapped onto rectangle [-hx, hx] x [-hy, hy] at same angular rays
    // Inner loop: 16 circle points at radius holeR
    // Bottom ring z=0: outer [0..segs-1], inner [segs..2*segs-1]
    // Top ring z=hz: outer [2*segs..3*segs-1], inner [3*segs..4*segs-1]
    const outerPts: Array<[number, number]> = [];
    const innerPts: Array<[number, number]> = [];
    for (let i = 0; i < segs; i++) {
      const theta = (i / segs) * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      const tx = Math.abs(c) > 1e-6 ? hx / Math.abs(c) : 1e9;
      const ty = Math.abs(s) > 1e-6 ? hy / Math.abs(s) : 1e9;
      const scaleRect = Math.min(tx, ty);
      outerPts.push([c * scaleRect, s * scaleRect]);
      innerPts.push([c * holeR, s * holeR]);
    }

    for (const [x, y] of outerPts) vertices.push([x, y, 0]);
    for (const [x, y] of innerPts) vertices.push([x, y, 0]);
    for (const [x, y] of outerPts) vertices.push([x, y, hz]);
    for (const [x, y] of innerPts) vertices.push([x, y, hz]);

    const bo = (i: number) => i % segs;
    const bi = (i: number) => segs + (i % segs);
    const to = (i: number) => 2 * segs + (i % segs);
    const ti = (i: number) => 3 * segs + (i % segs);

    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      // Top annulus (+Z normal): CCW -> to(i), to(j), ti(j) and to(i), ti(j), ti(i)
      // Wait: to is larger radius than ti. Radial out from inner->outer, tangent is theta+.
      // Vector (to - ti) is outward radial (+r). (to(j) - to(i)) is +theta.
      // Cross(r, theta) = +Z. So (ti(i), to(i), to(j)) has normal +Z!
      triangles.push([ti(i), to(i), to(j)]);
      triangles.push([ti(i), to(j), ti(j)]);

      // Bottom annulus (-Z normal): opposite winding
      triangles.push([bi(i), bo(j), bo(i)]);
      triangles.push([bi(i), bi(j), bo(j)]);

      // Outer sidewall (normal outward): (bo(i), bo(j), to(j)) -> (bo(j)-bo(i)) is +theta, (to-bo) is +Z, Cross(+theta, +Z) = +r (outward!)
      triangles.push([bo(i), bo(j), to(j)]);
      triangles.push([bo(i), to(j), to(i)]);

      // Inner bore wall (normal inward toward center): (bi(i), ti(j), bi(j)) -> Cross(+Z, +theta) = -r (into hole, away from solid!)
      triangles.push([bi(i), ti(j), bi(j)]);
      triangles.push([bi(i), ti(i), ti(j)]);
    }

    return { name, units: 'inches', vertices, triangles };
  }

  // Closed rectangular solid (genus 0)
  const vertices: Array<[number, number, number]> = [
    [-hx, -hy, 0], // 0
    [hx, -hy, 0],  // 1
    [hx, hy, 0],   // 2
    [-hx, hy, 0],  // 3
    [-hx, -hy, hz], // 4
    [hx, -hy, hz],  // 5
    [hx, hy, hz],   // 6
    [-hx, hy, hz],  // 7
  ];
  const triangles: Array<[number, number, number]> = [
    [0, 2, 1], [0, 3, 2], // bottom (-Z)
    [4, 5, 6], [4, 6, 7], // top (+Z)
    [0, 1, 5], [0, 5, 4], // front (-Y)
    [2, 3, 7], [2, 7, 6], // back (+Y)
    [3, 0, 4], [3, 4, 7], // left (-X)
    [1, 2, 6], [1, 6, 5], // right (+X)
  ];
  return { name, units: 'inches', vertices, triangles };
}

export function validateWatertightManifold(mesh: IndexedManifoldMesh): ManifoldValidationReport {
  const directedCounts = new Map<string, number>();
  const undirectedCounts = new Map<string, number>();

  for (const [a, b, c] of mesh.triangles) {
    const edges: Array<[number, number]> = [
      [a, b],
      [b, c],
      [c, a],
    ];
    for (const [u, v] of edges) {
      const dk = `${u}->${v}`;
      directedCounts.set(dk, (directedCounts.get(dk) ?? 0) + 1);
      const uk = u < v ? `${u}-${v}` : `${v}-${u}`;
      undirectedCounts.set(uk, (undirectedCounts.get(uk) ?? 0) + 1);
    }
  }

  let boundaryEdges = 0;
  let nonManifoldEdges = 0;
  for (const [dk, count] of directedCounts.entries()) {
    if (count > 1) nonManifoldEdges += 1;
    const [u, v] = dk.split('->');
    const twin = `${v}->${u}`;
    if (!directedCounts.has(twin)) {
      boundaryEdges += 1;
    }
  }
  for (const count of undirectedCounts.values()) {
    if (count !== 2) {
      if (count > 2) nonManifoldEdges += 1;
    }
  }

  // Compute exact signed volume via divergence theorem: sum(dot(v0, cross(v1, v2)) / 6)
  let signedVol = 0;
  for (const [i0, i1, i2] of mesh.triangles) {
    const a = mesh.vertices[i0];
    const b = mesh.vertices[i1];
    const c = mesh.vertices[i2];
    const cx = b[1] * c[2] - b[2] * c[1];
    const cy = b[2] * c[0] - b[0] * c[2];
    const cz = b[0] * c[1] - b[1] * c[0];
    signedVol += (a[0] * cx + a[1] * cy + a[2] * cz) / 6;
  }

  const vertexCount = mesh.vertices.length;
  const edgeCount = undirectedCounts.size;
  const triangleCount = mesh.triangles.length;
  const eulerCharacteristic = vertexCount - edgeCount + triangleCount;
  const isWatertight =
    triangleCount >= 4 &&
    boundaryEdges === 0 &&
    nonManifoldEdges === 0 &&
    signedVol > 0.0001;

  return {
    isWatertight,
    vertexCount,
    edgeCount,
    triangleCount,
    eulerCharacteristic,
    boundaryEdges,
    nonManifoldEdges,
    signedVolumeIn3: Number(signedVol.toFixed(4)),
    notes: isWatertight
      ? `WATERTIGHT MANIFOLD VERIFIED · χ=${eulerCharacteristic} · ${triangleCount} tris · ${boundaryEdges} open edges · Vol ${signedVol.toFixed(3)} in³`
      : `NON-MANIFOLD OR OPEN MESH · ${boundaryEdges} boundary edges · ${nonManifoldEdges} non-manifold edges`,
  };
}

export function exportManifoldBinaryStl(mesh: IndexedManifoldMesh): Uint8Array {
  const byteLen = 84 + mesh.triangles.length * 50;
  const buf = new ArrayBuffer(byteLen);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const header = `PolyForge Watertight STL (${mesh.name})`.slice(0, 79);
  for (let i = 0; i < header.length; i++) bytes[i] = header.charCodeAt(i);
  view.setUint32(80, mesh.triangles.length, true);

  let offset = 84;
  for (const [i0, i1, i2] of mesh.triangles) {
    const a = mesh.vertices[i0];
    const b = mesh.vertices[i1];
    const c = mesh.vertices[i2];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    const vals = [nx, ny, nz, a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]];
    for (const val of vals) {
      view.setFloat32(offset, val, true);
      offset += 4;
    }
    view.setUint16(offset, 0, true);
    offset += 2;
  }
  return bytes;
}

// ============================================================================
// Build Snapshot Clearance Deltas for A/B Branch & Compare
// ============================================================================

export interface BuildClearanceDiff {
  quenchA: number;
  quenchB: number;
  quenchDeltaIn: number;
  ptvA: number;
  ptvB: number;
  ptvDeltaIn: number;
  rodSweepA: number;
  rodSweepB: number;
  rodSweepDeltaIn: number;
  hotTopRingGapA: number;
  hotTopRingGapB: number;
  hotTopRingGapDeltaIn: number;
  reportA: ToleranceStackReport;
  reportB: ToleranceStackReport;
}

function deriveSnapshotToleranceReport(
  build: SavedBuildLike,
  engine?: ParametricEngineSpec,
): ToleranceStackReport {
  const upgrades = build.upgradeIds ?? build.selectedUpgradeIds ?? [];
  const baseBore = engine?.boreIn ?? RAYS_VERIFIED_BASELINE.boreIn;
  const baseStroke = engine?.strokeIn ?? RAYS_VERIFIED_BASELINE.strokeIn;
  const baseRod = engine?.rodLengthIn ?? RAYS_VERIFIED_BASELINE.rodLengthIn;
  const baseGasket = engine?.gasketThicknessIn ?? RAYS_VERIFIED_BASELINE.gasketThicknessIn;
  const baseDeckClearance = engine?.deckClearanceIn ?? RAYS_VERIFIED_BASELINE.deckClearanceIn;

  const boreIn = baseBore + (upgrades.includes('stroker') ? 0.03 : 0);
  const strokeIn = baseStroke + (upgrades.includes('stroker') ? 0.27 : 0);
  const rodLengthIn = baseRod + (upgrades.includes('stroker') ? 0.3 : 0);
  const valveLiftIn = 0.48 + (upgrades.includes('cam') ? 0.08 : 0) + (upgrades.includes('rockers') ? 0.03 : 0);
  const deckClearanceIn = upgrades.includes('mill') ? Math.max(0.004, baseDeckClearance - 0.01) : baseDeckClearance;
  const boostPsi = build.tuneParams?.boostPsi ?? (upgrades.includes('blower') ? 6.5 : engine?.boostPsi ?? 0);
  const cylinderWallTempF = boostPsi > 0 ? 225 : 205;

  return evaluateToleranceStackAndRingGap({
    boreIn,
    valveLiftIn,
    coldTopRingGapIn: 0.022,
    coldSecondRingGapIn: 0.024,
    cylinderWallTempF,
    gasketThicknessIn: baseGasket,
    deckClearanceIn,
    rodLengthIn,
    strokeIn,
  });
}

export function computeBuildClearanceDiff(
  buildA: SavedBuildLike,
  buildB: SavedBuildLike,
  engine?: ParametricEngineSpec,
): BuildClearanceDiff {
  const reportA = deriveSnapshotToleranceReport(buildA, engine);
  const reportB = deriveSnapshotToleranceReport(buildB, engine);

  return {
    quenchA: reportA.quenchIn,
    quenchB: reportB.quenchIn,
    quenchDeltaIn: Number((reportB.quenchIn - reportA.quenchIn).toFixed(4)),
    ptvA: reportA.pistonToValveClearanceIn,
    ptvB: reportB.pistonToValveClearanceIn,
    ptvDeltaIn: Number((reportB.pistonToValveClearanceIn - reportA.pistonToValveClearanceIn).toFixed(4)),
    rodSweepA: reportA.rodToBlockSweepMarginIn,
    rodSweepB: reportB.rodToBlockSweepMarginIn,
    rodSweepDeltaIn: Number((reportB.rodToBlockSweepMarginIn - reportA.rodToBlockSweepMarginIn).toFixed(3)),
    hotTopRingGapA: reportA.hotTopRingGapIn,
    hotTopRingGapB: reportB.hotTopRingGapIn,
    hotTopRingGapDeltaIn: Number((reportB.hotTopRingGapIn - reportA.hotTopRingGapIn).toFixed(4)),
    reportA,
    reportB,
  };
}

export function describeActiveEngineDerived(engine: ParametricEngineSpec) {
  return computeEngineDerivedSpecs(engine);
}
