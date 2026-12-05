import { MFG_MATRIX_PARTS } from '../data/sbc350Data';
import { CamToolpathSegment, generateGCode } from '../utils/studioEngine';

export interface StockMaterialSpec {
  id: string;
  code: string;
  name: string;
  recommendedSfmCarbide: number;
  recommendedSfmHss: number;
  chipLoadPerToothIn: number;
  densityLbIn3: number;
  coolantMode: 'Flood M08' | 'Mist/Air Blast M07' | 'High-Pressure Flood M08';
}

export const CAM_STOCK_MATERIALS: StockMaterialSpec[] = [
  {
    id: 'al-6061',
    code: 'AMS 4027 / 6061-T6',
    name: '6061-T6 Billet Aluminum',
    recommendedSfmCarbide: 850,
    recommendedSfmHss: 280,
    chipLoadPerToothIn: 0.0028,
    densityLbIn3: 0.098,
    coolantMode: 'Flood M08',
  },
  {
    id: 'al-7075',
    code: 'AMS 4045 / 7075-T6',
    name: '7075-T651 Aerospace Aluminum',
    recommendedSfmCarbide: 720,
    recommendedSfmHss: 240,
    chipLoadPerToothIn: 0.0024,
    densityLbIn3: 0.101,
    coolantMode: 'Flood M08',
  },
  {
    id: 'ci-a48',
    code: 'ASTM A48 Class 30',
    name: 'Grey Cast Iron (Engine Block)',
    recommendedSfmCarbide: 320,
    recommendedSfmHss: 95,
    chipLoadPerToothIn: 0.003,
    densityLbIn3: 0.26,
    coolantMode: 'Mist/Air Blast M07',
  },
  {
    id: 'ss-17-4ph',
    code: 'AMS 5643 / 17-4PH',
    name: '17-4PH Stainless Steel',
    recommendedSfmCarbide: 220,
    recommendedSfmHss: 65,
    chipLoadPerToothIn: 0.0016,
    densityLbIn3: 0.282,
    coolantMode: 'High-Pressure Flood M08',
  },
  {
    id: 'ti-6al4v',
    code: 'AMS 4911 / Ti-6Al-4V',
    name: 'Ti-6Al-4V Grade 5 Titanium',
    recommendedSfmCarbide: 175,
    recommendedSfmHss: 45,
    chipLoadPerToothIn: 0.0014,
    densityLbIn3: 0.16,
    coolantMode: 'High-Pressure Flood M08',
  },
];

export interface CutterGeometrySpec {
  id: string;
  name: string;
  diameterIn: number;
  flutes: number;
  fluteLengthIn: number;
  stickoutIn: number;
  substrate: 'Carbide' | 'HSS';
}

export interface CamGateEvaluationInput {
  stockMaterialConfirmed: boolean;
  cutterGeometryConfirmed: boolean;
  calipersVerified: boolean;
  engineCanRunCam: boolean;
  partCanReleaseForShop: boolean;
  cutter: CutterGeometrySpec;
  cutDepthIn: number;
}

export interface CamGateEvaluationResult {
  allowed: boolean;
  blockingReasons: string[];
  warnings: string[];
  stickoutRatio: number;
}

export function evaluateCamToolingGate(
  input: CamGateEvaluationInput,
): CamGateEvaluationResult {
  const blockingReasons: string[] = [];
  const warnings: string[] = [];

  if (!input.engineCanRunCam) {
    blockingReasons.push('Active engine contains UNMAPPED / unverified dimensions');
  }
  if (!input.partCanReleaseForShop) {
    blockingReasons.push('Loaded auto/space part contains UNMAPPED specs');
  }
  if (!input.stockMaterialConfirmed) {
    blockingReasons.push('Stock alloy & fixture block dimensions not yet confirmed');
  }
  if (!input.cutterGeometryConfirmed) {
    blockingReasons.push('Cutter geometry (dia / flutes / LOC / stickout) not yet confirmed');
  }
  if (!input.calipersVerified) {
    blockingReasons.push('Physical caliper verification not confirmed');
  }

  if (input.cutDepthIn > input.cutter.fluteLengthIn) {
    blockingReasons.push(
      `Cut depth (${input.cutDepthIn.toFixed(3)}") exceeds cutter flute length (${input.cutter.fluteLengthIn.toFixed(3)}")`,
    );
  }
  if (input.cutDepthIn > input.cutter.stickoutIn) {
    blockingReasons.push(
      `Cut depth (${input.cutDepthIn.toFixed(3)}") exceeds tool holder stickout (${input.cutter.stickoutIn.toFixed(3)}") — holder collision risk`,
    );
  }

  const stickoutRatio = Number((input.cutter.stickoutIn / Math.max(0.05, input.cutter.diameterIn)).toFixed(2));
  if (stickoutRatio > 5.0) {
    warnings.push(`High L/D stickout ratio (${stickoutRatio}:1) — reduce radial engagement to prevent chatter.`);
  }

  return {
    allowed: blockingReasons.length === 0,
    blockingReasons,
    warnings,
    stickoutRatio,
  };
}

export function calculateFeedsAndSpeeds(
  stock: StockMaterialSpec,
  cutter: CutterGeometrySpec,
): { recommendedRpm: number; recommendedFeedIpm: number; sfm: number } {
  const sfm = cutter.substrate === 'Carbide' ? stock.recommendedSfmCarbide : stock.recommendedSfmHss;
  const rawRpm = (sfm * 3.8197) / Math.max(0.0625, cutter.diameterIn);
  const recommendedRpm = Math.min(18000, Math.max(600, Math.round(rawRpm / 50) * 50));
  const recommendedFeedIpm = Number(
    (recommendedRpm * cutter.flutes * stock.chipLoadPerToothIn).toFixed(1),
  );
  return { recommendedRpm, recommendedFeedIpm, sfm };
}

export function compileToolingGatedRs274Program(params: {
  wcs: 'G54' | 'G55' | 'G56';
  strategy: string;
  stock: StockMaterialSpec;
  stockDimsIn: [number, number, number];
  cutter: CutterGeometrySpec;
  spindleRpm: number;
  feedRateIpm: number;
  cutDepthIn: number;
  segments: CamToolpathSegment[];
  gate: CamGateEvaluationResult;
}): string {
  const rawBody = generateGCode({
    wcs: params.wcs,
    strategy: params.strategy,
    toolName: params.cutter.name,
    spindleRpm: params.spindleRpm,
    feedRateIpm: params.feedRateIpm,
    segments: params.segments,
  });

  const setupHeader = [
    `(RS-274D SETUP SHEET · STOCK: ${params.stock.code} ${params.stockDimsIn.map((n) => n.toFixed(3)).join('x')} IN)`,
    `(CUTTER: ${params.cutter.name} | DIA=${params.cutter.diameterIn.toFixed(4)}" | FL=${params.cutter.flutes} | LOC=${params.cutter.fluteLengthIn.toFixed(3)}" | STICKOUT=${params.cutter.stickoutIn.toFixed(3)}")`,
    `(COOLANT: ${params.stock.coolantMode} | DOC=${params.cutDepthIn.toFixed(3)}" | L/D=${params.gate.stickoutRatio}:1)`,
  ];

  if (!params.gate.allowed) {
    return [
      '(RS-274 OUTPUT LOCKED BY TOOLING/STOCK/UNMAPPED GATE)',
      ...params.gate.blockingReasons.map((r) => `(LOCK REASON: ${r})`),
      ...setupHeader,
      '(Verify cutter geometry, stock alloy, calipers & UNMAPPED dimensions before machine execution.)',
    ].join('\n');
  }

  const lines = rawBody.split('\n');
  return [lines[0], lines[1], ...setupHeader, ...lines.slice(2)].join('\n');
}

export function generateCamShopCutPacket(params: {
  engineName: string;
  revision: string;
  wcs: 'G54' | 'G55' | 'G56';
  strategy: string;
  stock: StockMaterialSpec;
  stockDimsIn: [number, number, number];
  cutter: CutterGeometrySpec;
  spindleRpm: number;
  feedRateIpm: number;
  cutDepthIn: number;
  rs274Program: string;
  gate: CamGateEvaluationResult;
}): string {
  const totalCost = MFG_MATRIX_PARTS.reduce((s, p) => s + p.unitCost, 0);
  return JSON.stringify(
    {
      schema: 'PolyForge3D.ShopCutPacket.v1',
      generatedAt: new Date().toISOString(),
      engineName: params.engineName,
      revision: params.revision,
      units: 'inches',
      gateAllowed: params.gate.allowed,
      blockingReasons: params.gate.blockingReasons,
      stockMaterial: params.stock,
      stockEnvelopeIn: params.stockDimsIn,
      cutterGeometry: params.cutter,
      machiningParameters: {
        wcs: params.wcs,
        strategy: params.strategy,
        spindleRpm: params.spindleRpm,
        feedRateIpm: params.feedRateIpm,
        cutDepthIn: params.cutDepthIn,
      },
      mfgMatrixSummary: {
        routedPartCount: MFG_MATRIX_PARTS.length,
        totalConceptCostUsd: totalCost,
        parts: MFG_MATRIX_PARTS,
      },
      rs274Program: params.gate.allowed ? params.rs274Program : 'LOCKED UNTIL GATE PASSES',
    },
    null,
    2,
  );
}
