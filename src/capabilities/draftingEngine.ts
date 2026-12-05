import {
  auditEngineVerification,
  computeEngineDerivedSpecs,
  ParametricEngineSpec,
} from '../data/parametricEngines';
import {
  auditPartKnowledgeVerification,
  AutoPartKnowledgeItem,
} from '../data/autoPartsKnowledge';
import { DRAWINGS_BOM, DRAWINGS_REGISTER } from '../data/sbc350Data';
import { SPACE_PART_TEMPLATES } from '../data/aerospaceData';
import { EvaluatedSolidSpecs } from '../utils/studioEngine';
import { computeParametricEngineSolidVolumes } from './cadKernel';

export interface AsmeOrthographicSheetOptions {
  engine: ParametricEngineSpec;
  solidSpecs?: EvaluatedSolidSpecs;
  autoPart?: AutoPartKnowledgeItem | null;
  activeSpacePartId?: string | null;
  revision?: string;
  units?: 'in' | 'mm';
  projection?: 'Third-Angle' | 'First-Angle';
  sheetSize?: 'A4' | 'A3' | 'A2' | 'A1' | 'A0';
  scale?: string;
}

export interface GeneratedDraftingSheet {
  sheetId: string;
  title: string;
  partNumber: string;
  revision: string;
  standard: 'ASME Y14.5M-2018';
  projection: 'Third-Angle' | 'First-Angle';
  units: 'in' | 'mm';
  releaseEligible: boolean;
  unmappedBlockers: string[];
  svgMarkup: string;
  gdtCallouts: Array<{
    feature: string;
    symbol: string;
    tolerance: string;
    datums: string;
  }>;
}

function fmtDim(inches: number, units: 'in' | 'mm', decimalsIn = 3): string {
  if (units === 'mm') return `${(inches * 25.4).toFixed(2)} mm`;
  return `${inches.toFixed(decimalsIn)}"`;
}

export function generateAsmeOrthographicSheet(
  opts: AsmeOrthographicSheetOptions,
): GeneratedDraftingSheet {
  const {
    engine,
    solidSpecs,
    autoPart = null,
    activeSpacePartId = null,
    revision = 'REV B',
    units = 'in',
    projection = 'Third-Angle',
    sheetSize = 'A3',
    scale = '1:2',
  } = opts;

  const engineAudit = auditEngineVerification(engine);
  const partAudit = autoPart ? auditPartKnowledgeVerification(autoPart) : null;
  const derived = computeEngineDerivedSpecs(engine);
  const solidVols = computeParametricEngineSolidVolumes({
    boreIn: engine.boreIn,
    strokeIn: engine.strokeIn,
    deckHeightIn: engine.deckHeightIn ?? 9.025,
    rodLengthIn: engine.rodLengthIn ?? 5.7,
    camLiftIn: 0.48,
    cylinders: engine.cylinders,
    bankAngleDeg: engine.bankAngleDeg,
    layout: engine.layout,
  });

  const blockers: string[] = [
    ...engineAudit.unmappedFields.map((u) => `${u.label} (${u.status})`),
    ...(partAudit ? partAudit.unmappedSpecs.map((u) => `${u.label} (${u.status})`) : []),
  ];
  const releaseEligible = blockers.length === 0;

  const isSpacePlate = Boolean(activeSpacePartId && activeSpacePartId !== 'custom-flange' && solidSpecs);
  const isPlateSubject = Boolean(autoPart || isSpacePlate);
  const envW = autoPart
    ? autoPart.dimensionsIn.lengthIn
    : isSpacePlate && solidSpecs
      ? solidSpecs.widthIn
      : solidVols.blockLengthIn;
  const envH = autoPart
    ? autoPart.dimensionsIn.heightIn
    : isSpacePlate && solidSpecs
      ? solidSpecs.heightIn
      : derived.deckApexIn ?? (engine.deckHeightIn ?? 9.025) * 1.414;
  const envD = autoPart
    ? autoPart.dimensionsIn.widthIn
    : isSpacePlate && solidSpecs
      ? solidSpecs.depthIn
      : engine.layout === 'Inline'
        ? engine.boreIn + 3.2
        : (engine.deckHeightIn ?? 9.025) * 1.55;

  const title = autoPart
    ? `${autoPart.partNumber} · ${autoPart.name}`
    : `${engine.id} · ${engine.layout}-${engine.cylinders} (${derived.displacementCid} CID)`;
  const partNumber = autoPart?.partNumber ?? engine.id;
  const sheetId = autoPart ? `SHT-${autoPart.partNumber}` : `SHT-ASME-${engine.id.replace(/[^A-Z0-9]+/gi, '')}`;

  const gdtCallouts = [
    {
      feature: 'Primary Deck / Mounting Datum',
      symbol: '⌓ Flatness',
      tolerance: units === 'mm' ? '0.05 mm' : '0.0020"',
      datums: '[A]',
    },
    {
      feature: isPlateSubject ? 'Bolt Circle True Position' : 'Cylinder Bore Perpendicularity',
      symbol: isPlateSubject ? '⌖ Position' : '⊥ Perp',
      tolerance: isPlateSubject ? (units === 'mm' ? 'Ø 0.13 mm' : 'Ø 0.0050"') : (units === 'mm' ? '0.04 mm' : '0.0015"'),
      datums: '[A][B][C]',
    },
    {
      feature: isPlateSubject ? 'Profile Surface Envelope' : 'Main Journal Concentricity',
      symbol: isPlateSubject ? '⌒ Profile' : '◎ Concentricity',
      tolerance: units === 'mm' ? '0.08 mm' : '0.0030"',
      datums: '[A][B]',
    },
  ];

  // Dynamic scaled geometry sizes for SVG orthographic boxes
  const maxDim = Math.max(envW, envH, envD, 1);
  const fw = Math.max(85, Math.min(240, (envW / maxDim) * 230));
  const fh = Math.max(70, Math.min(180, (envH / maxDim) * 175));
  const fd = Math.max(55, Math.min(180, (envD / maxDim) * 175));

  const frontX = 75;
  const frontY = 305;
  const topX = 75;
  const topY = 75;
  const sideX = 420;
  const sideY = 305;
  const isoCx = 665;
  const isoCy = 175;

  const cylCnt = Math.min(6, Math.max(2, derived.cylindersPerBank));
  const cylR = Math.max(10, Math.min(20, (fw / cylCnt) * 0.33));

  const cylTopMarks = Array.from({ length: cylCnt }).map((_, idx) => {
    const cx = topX + ((idx + 0.5) / cylCnt) * fw;
    const cy = topY + fd / 2;
    return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${cylR.toFixed(1)}" fill="none" stroke="#38bdf8" stroke-width="1.3" />`;
  });

  const isoW = fw * 0.48;
  const isoH = fh * 0.48;
  const isoD = fd * 0.42;

  const svgMarkup = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" style="width:100%;height:auto;display:block">`,
    `  <rect width="1200" height="720" fill="#07111e" />`,
    `  <rect x="14" y="14" width="1172" height="692" fill="none" stroke="#60a5fa" stroke-width="2" />`,
    `  <rect x="22" y="22" width="1156" height="676" fill="none" stroke="#1e3a5f" stroke-width="1" />`,
    `  <!-- ASME Y14.5M-2018 ORTHOGRAPHIC 3-VIEW + ISOMETRIC (${projection}) -->`,
    `  <!-- TOP VIEW (PLANFORM) -->`,
    `  <text x="${topX}" y="55" fill="#7dd3fc" font-family="IBM Plex Mono, monospace" font-size="12" font-weight="bold">TOP PLAN VIEW (${projection.toUpperCase()})</text>`,
    `  <rect x="${topX}" y="${topY}" width="${fw.toFixed(1)}" height="${fd.toFixed(1)}" fill="rgba(56,189,248,0.06)" stroke="#e2e8f0" stroke-width="1.8" />`,
    `  <line x1="${topX - 10}" y1="${(topY + fd / 2).toFixed(1)}" x2="${(topX + fw + 10).toFixed(1)}" y2="${(topY + fd / 2).toFixed(1)}" stroke="#f59e0b" stroke-dasharray="10 4 2 4" stroke-width="1" />`,
    ...cylTopMarks,
    `  <text x="${(topX + fw / 2).toFixed(1)}" y="${(topY + fd + 18).toFixed(1)}" fill="#38bdf8" font-family="IBM Plex Mono, monospace" font-size="11" text-anchor="middle">SPAN W: ${fmtDim(envW, units)} · DEPTH D: ${fmtDim(envD, units)}</text>`,

    `  <!-- FRONT VIEW (ELEVATION) -->`,
    `  <text x="${frontX}" y="${frontY - 14}" fill="#7dd3fc" font-family="IBM Plex Mono, monospace" font-size="12" font-weight="bold">FRONT ELEVATION [DATUM A]</text>`,
    `  <rect x="${frontX}" y="${frontY}" width="${fw.toFixed(1)}" height="${fh.toFixed(1)}" fill="rgba(56,189,248,0.07)" stroke="#e2e8f0" stroke-width="1.8" />`,
    `  <line x1="${frontX}" y1="${frontY + fh * 0.35}" x2="${(frontX + fw).toFixed(1)}" y2="${frontY + fh * 0.35}" stroke="#64748b" stroke-dasharray="5 3" stroke-width="1" />`,
    `  <rect x="${frontX - 28}" y="${(frontY + fh - 16).toFixed(1)}" width="18" height="18" fill="#07111e" stroke="#e2e8f0" stroke-width="1.2" />`,
    `  <text x="${frontX - 19}" y="${(frontY + fh - 3).toFixed(1)}" fill="#e2e8f0" font-family="IBM Plex Mono, monospace" font-size="11" text-anchor="middle">A</text>`,
    `  <text x="${(frontX + fw / 2).toFixed(1)}" y="${(frontY + fh + 20).toFixed(1)}" fill="#34d399" font-family="IBM Plex Mono, monospace" font-size="11" text-anchor="middle">${isPlateSubject ? `THICK/HEIGHT: ${fmtDim(envH, units)}` : `BORE ${fmtDim(engine.boreIn, units)} × STROKE ${fmtDim(engine.strokeIn, units)} · APEX ${derived.deckApexIn != null ? fmtDim(derived.deckApexIn, units) : 'UNMAPPED'}`}</text>`,

    `  <!-- RIGHT-SIDE VIEW -->`,
    `  <text x="${sideX}" y="${sideY - 14}" fill="#7dd3fc" font-family="IBM Plex Mono, monospace" font-size="12" font-weight="bold">RIGHT SIDE PROFILE</text>`,
    `  <rect x="${sideX}" y="${sideY}" width="${fd.toFixed(1)}" height="${fh.toFixed(1)}" fill="rgba(245,158,11,0.06)" stroke="#e2e8f0" stroke-width="1.8" />`,
    `  <polygon points="${sideX},${sideY + fh * 0.72} ${(sideX + fd * 0.5).toFixed(1)},${sideY + 12} ${(sideX + fd).toFixed(1)},${sideY + fh * 0.72}" fill="none" stroke="#f59e0b" stroke-width="1.3" stroke-dasharray="4 3" />`,
    `  <text x="${(sideX + fd / 2).toFixed(1)}" y="${(sideY + fh + 20).toFixed(1)}" fill="#fbbf24" font-family="IBM Plex Mono, monospace" font-size="11" text-anchor="middle">H: ${fmtDim(envH, units)} × D: ${fmtDim(envD, units)}</text>`,

    `  <!-- ISOMETRIC PROJECTION -->`,
    `  <text x="535" y="55" fill="#fbbf24" font-family="IBM Plex Mono, monospace" font-size="12" font-weight="bold">ISOMETRIC VIEW (ACTIVE 3D ENVELOPE)</text>`,
    `  <g transform="translate(${isoCx}, ${isoCy})">`,
    `    <polygon points="0,${-isoH * 0.55} ${isoW * 0.85},${-isoH * 0.15} ${isoW * 0.85},${isoH * 0.55} 0,${isoH * 0.95} ${-isoD * 0.75},${isoH * 0.45} ${-isoD * 0.75},${-isoH * 0.25}" fill="rgba(56,189,248,0.10)" stroke="#38bdf8" stroke-width="1.8" />`,
    `    <polyline points="0,${-isoH * 0.55} 0,${isoH * 0.95}" fill="none" stroke="#e2e8f0" stroke-width="1.3" />`,
    `    <polyline points="${-isoD * 0.75},${-isoH * 0.25} 0,${isoH * 0.18} ${isoW * 0.85},${-isoH * 0.15}" fill="none" stroke="#e2e8f0" stroke-width="1.3" />`,
    `  </g>`,

    `  <!-- GD&T FEATURE CONTROL FRAMES -->`,
    `  <g transform="translate(815, 50)">`,
    `    <rect x="0" y="0" width="345" height="235" fill="#0b1524" stroke="#334155" stroke-width="1.5" />`,
    `    <text x="12" y="24" fill="#38bdf8" font-family="IBM Plex Mono, monospace" font-size="12" font-weight="bold">GD&amp;T CALLOUTS (ASME Y14.5M-2018)</text>`,
    ...gdtCallouts.map(
      (g, idx) =>
        `    <g transform="translate(12, ${42 + idx * 54})"><rect x="0" y="0" width="320" height="42" fill="#07101c" stroke="#475569" /><text x="8" y="16" fill="#cbd5e1" font-family="IBM Plex Mono, monospace" font-size="10">${g.feature}</text><text x="8" y="34" fill="#fbbf24" font-family="IBM Plex Mono, monospace" font-size="11" font-weight="bold">[${g.symbol} | ${g.tolerance} | ${g.datums}]</text></g>`,
    ),
    `  </g>`,

    `  <!-- TITLE BLOCK & REVISION & RELEASE GATE -->`,
    `  <g transform="translate(760, 495)">`,
    `    <rect x="0" y="0" width="400" height="190" fill="#0b1524" stroke="#60a5fa" stroke-width="1.6" />`,
    `    <line x1="0" y1="36" x2="400" y2="36" stroke="#334155" />`,
    `    <line x1="0" y1="84" x2="400" y2="84" stroke="#334155" />`,
    `    <line x1="0" y1="136" x2="400" y2="136" stroke="#334155" />`,
    `    <text x="12" y="23" fill="#38bdf8" font-family="IBM Plex Mono, monospace" font-size="11" font-weight="bold">POLYFORGE 3D · ASME Y14.5M-2018 SHEET</text>`,
    `    <text x="12" y="54" fill="#f8fafc" font-family="IBM Plex Mono, monospace" font-size="11" font-weight="bold">${title.slice(0, 46)}</text>`,
    `    <text x="12" y="72" fill="#94a3b8" font-family="IBM Plex Mono, monospace" font-size="10">PART: ${partNumber} · ${sheetId} · ${revision} · UNITS: ${units.toUpperCase()}</text>`,
    `    <text x="12" y="102" fill="#34d399" font-family="IBM Plex Mono, monospace" font-size="10">SOLID METAL VOL: ${solidVols.totalMetalVolumeIn3} in³ (${solidVols.totalMetalVolumeCc} cc) · EST WT: ${solidVols.estimatedDryMassLbs} lbs</text>`,
    `    <text x="12" y="122" fill="#cbd5e1" font-family="IBM Plex Mono, monospace" font-size="10">SHEET: ${sheetSize} · SCALE ${scale} · ${projection.toUpperCase()} · CAM RULE: cam=crank*0.5</text>`,
    `    <text x="12" y="160" fill="${releaseEligible ? '#34d399' : '#fb7185'}" font-family="IBM Plex Mono, monospace" font-size="11" font-weight="bold">${releaseEligible ? 'SHOP RELEASE: ELIGIBLE (VERIFY CALIPERS BEFORE CUT)' : `RELEASE BLOCKED: ${blockers.length} UNMAPPED SPEC(S)`}</text>`,
    `    <text x="12" y="178" fill="#fbbf24" font-family="IBM Plex Mono, monospace" font-size="9.5">ALL ESTIMATES FLAGGED · SOURCED SPECS REMAIN SOURCED</text>`,
    `  </g>`,
    `</svg>`,
  ].join('\n');

  return {
    sheetId,
    title,
    partNumber,
    revision,
    standard: 'ASME Y14.5M-2018',
    projection,
    units,
    releaseEligible,
    unmappedBlockers: blockers,
    svgMarkup,
    gdtCallouts,
  };
}

export interface ShopBuildPacket {
  schema: 'PolyForge3D.BuildPacket.v1';
  generatedAt: string;
  revision: string;
  units: 'in' | 'mm';
  standard: 'ASME Y14.5M-2018';
  engineId: string;
  engineName: string;
  releaseEligible: boolean;
  unmappedBlockers: string[];
  drawingRegisterCount: number;
  partsList: typeof DRAWINGS_BOM;
  drawingRegister: typeof DRAWINGS_REGISTER;
  activeSheet: Omit<GeneratedDraftingSheet, 'svgMarkup'> & { svgMarkupIncluded: boolean };
  svgMarkup: string;
  htmlDocument: string;
}

export function generateShopBuildPacket(opts: AsmeOrthographicSheetOptions): ShopBuildPacket {
  const sheet = generateAsmeOrthographicSheet(opts);
  const units = opts.units ?? 'in';
  const revision = opts.revision ?? 'REV B';

  const bomRowsHtml = DRAWINGS_BOM.map(
    (b) =>
      `<tr><td>${b.item}</td><td>${b.partNumber}</td><td>${b.description}</td><td>${b.material}</td><td>${b.qty}</td><td>${b.unitWeightLbs.toFixed(2)} lb</td><td>${b.drawingRef}</td></tr>`,
  ).join('');

  const htmlDocument = [
    '<!DOCTYPE html>',
    '<html lang="en"><head><meta charset="utf-8">',
    `<title>PolyForge Build Packet — ${sheet.partNumber} (${revision})</title>`,
    '<style>body{font-family:monospace;background:#090d12;color:#e2e8f0;margin:24px;}h1,h2{color:#38bdf8;}table{width:100%;border-collapse:collapse;margin:12px 0;}th,td{border:1px solid #334155;padding:6px 8px;text-align:left;font-size:12px;}th{background:#111925;}.warn{padding:10px;border:1px solid #f43f5e;background:#2a0f18;color:#fecdd3;margin:12px 0;}.ok{padding:10px;border:1px solid #10b981;background:#0a261d;color:#a7f3d0;margin:12px 0;}</style>',
    '</head><body>',
    `<h1>POLYFORGE 3D BUILD PACKET — ${sheet.title}</h1>`,
    `<p><strong>Standard:</strong> ${sheet.standard} · <strong>Revision:</strong> ${revision} · <strong>Units:</strong> ${units.toUpperCase()} · <strong>Projection:</strong> ${sheet.projection}</p>`,
    sheet.releaseEligible
      ? `<div class="ok">SHOP RELEASE ELIGIBLE — Verify physical calipers on machine before cutting.</div>`
      : `<div class="warn"><strong>NO RELEASE FOR SHOP / NO CAM:</strong> Blocked by UNMAPPED specs: ${sheet.unmappedBlockers.join(', ')}</div>`,
    '<h2>1. Orthographic 3-View + Isometric Sheet</h2>',
    sheet.svgMarkup,
    '<h2>2. Bill of Materials (BOM)</h2>',
    '<table><thead><tr><th>#</th><th>Part No.</th><th>Description</th><th>Material</th><th>Qty</th><th>Unit Wt</th><th>DWG Ref</th></tr></thead><tbody>',
    bomRowsHtml,
    '</tbody></table>',
    '<h2>3. GD&T Control Schedule</h2>',
    `<ul>${sheet.gdtCallouts.map((g) => `<li><strong>${g.feature}:</strong> ${g.symbol} ${g.tolerance} ${g.datums}</li>`).join('')}</ul>`,
    '</body></html>',
  ].join('\n');

  const { svgMarkup, ...sheetMeta } = sheet;
  return {
    schema: 'PolyForge3D.BuildPacket.v1',
    generatedAt: new Date().toISOString(),
    revision,
    units,
    standard: 'ASME Y14.5M-2018',
    engineId: opts.engine.id,
    engineName: opts.engine.name,
    releaseEligible: sheet.releaseEligible,
    unmappedBlockers: sheet.unmappedBlockers,
    drawingRegisterCount: DRAWINGS_REGISTER.length + SPACE_PART_TEMPLATES.length * 0,
    partsList: DRAWINGS_BOM,
    drawingRegister: DRAWINGS_REGISTER,
    activeSheet: { ...sheetMeta, svgMarkupIncluded: true },
    svgMarkup,
    htmlDocument,
  };
}
