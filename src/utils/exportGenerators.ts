export interface SketchExportInput {
  partName: string;
  partNumber: string;
  widthIn: number;
  heightIn: number;
  filletIn: number;
  holeDiaIn: number;
  thicknessIn: number;
  holeCount: number;
  volumeIn3: number;
  estWeightLbs: number;
}

export const STEP_EXPORT_CAPABILITY = {
  supportedFormats: ['ASCII STL (.stl)', 'AutoCAD R12 DXF (.dxf)', '2D Laser SVG (.svg)', 'BOM CSV (.csv)', 'Spec Sheet JSON/MD'],
  nurbsStepStatus: 'NOT YET WORKING' as const,
  nurbsStepNote:
    'True ISO-10303-21 STEP B-rep / NURBS surface kernel export is NOT YET WORKING in browser runtime; use STL / DXF / SVG / BOM CSV above.',
};

export function generateGasketMbdJson(input: SketchExportInput): string {
  const packet = {
    schema: 'PolyForge3D.MBD.v1',
    studio: 'QUANTUM STUDIO — SBC 350 REV B PROTOTYPE',
    exportedAt: new Date().toISOString(),
    partName: input.partName,
    partNumber: input.partNumber,
    units: 'inches',
    dimensions: {
      widthIn: input.widthIn,
      heightIn: input.heightIn,
      cornerFilletIn: input.filletIn,
      holeDiameterIn: input.holeDiaIn,
      plateThicknessIn: input.thicknessIn,
      holePatternCount: input.holeCount,
    },
    dfm: {
      volumeIn3: input.volumeIn3,
      estWeightLbs: input.estWeightLbs,
      status: 'DFM ADVISORY READY',
      diagnosticFlag: '1 unclosed profile',
    },
    warnings: ['uncalibrated — do not quote tolerances', 'TDC HEIGHT UNMEASURED'],
  };
  return JSON.stringify(packet, null, 2);
}

/**
 * Generates an ASCII STL representation of the rectangular extruded gasket plate bounding solid.
 */
export function generateGasketAsciiStl(input: SketchExportInput): string {
  const hx = input.widthIn / 2;
  const hy = input.heightIn / 2;
  const hz = input.thicknessIn;

  const tris: Array<[[number, number, number], [number, number, number], [number, number, number], [number, number, number]]> = [
    // Bottom (z=0)
    [[0, 0, -1], [-hx, -hy, 0], [hx, hy, 0], [hx, -hy, 0]],
    [[0, 0, -1], [-hx, -hy, 0], [-hx, hy, 0], [hx, hy, 0]],
    // Top (z=hz)
    [[0, 0, 1], [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz]],
    [[0, 0, 1], [-hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]],
    // Front (-hy)
    [[0, -1, 0], [-hx, -hy, 0], [hx, -hy, 0], [hx, -hy, hz]],
    [[0, -1, 0], [-hx, -hy, 0], [hx, -hy, hz], [-hx, -hy, hz]],
    // Back (+hy)
    [[0, 1, 0], [-hx, hy, 0], [hx, hy, hz], [hx, hy, 0]],
    [[0, 1, 0], [-hx, hy, 0], [-hx, hy, hz], [hx, hy, hz]],
    // Left (-hx)
    [[-1, 0, 0], [-hx, -hy, 0], [-hx, hy, hz], [-hx, hy, 0]],
    [[-1, 0, 0], [-hx, -hy, 0], [-hx, -hy, hz], [-hx, hy, hz]],
    // Right (+hx)
    [[1, 0, 0], [hx, -hy, 0], [hx, hy, 0], [hx, hy, hz]],
    [[1, 0, 0], [hx, -hy, 0], [hx, hy, hz], [hx, -hy, hz]],
  ];

  const lines = [`solid ${input.partNumber}`];
  for (const [n, v1, v2, v3] of tris) {
    lines.push(`  facet normal ${n[0]} ${n[1]} ${n[2]}`);
    lines.push('    outer loop');
    lines.push(`      vertex ${v1[0].toFixed(4)} ${v1[1].toFixed(4)} ${v1[2].toFixed(4)}`);
    lines.push(`      vertex ${v2[0].toFixed(4)} ${v2[1].toFixed(4)} ${v2[2].toFixed(4)}`);
    lines.push(`      vertex ${v3[0].toFixed(4)} ${v3[1].toFixed(4)} ${v3[2].toFixed(4)}`);
    lines.push('    endloop');
    lines.push('  endfacet');
  }
  lines.push(`endsolid ${input.partNumber}`);
  return lines.join('\n');
}

/**
 * Generates an AutoCAD R12-compatible ASCII DXF with outer perimeter polyline and 3-hole circles.
 */
export function generateGasketDxf(input: SketchExportInput): string {
  const hw = input.widthIn / 2;
  const hh = input.heightIn / 2;
  const r = input.holeDiaIn / 2;
  const holeXs = [-hw * 0.6, 0, hw * 0.6];

  const lines: string[] = [
    '0', 'SECTION', '2', 'HEADER', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
    // Outer boundary rectangle (4 LINE entities)
    '0', 'LINE', '8', 'OUTER_PROFILE', '10', (-hw).toFixed(4), '20', (-hh).toFixed(4), '11', hw.toFixed(4), '21', (-hh).toFixed(4),
    '0', 'LINE', '8', 'OUTER_PROFILE', '10', hw.toFixed(4), '20', (-hh).toFixed(4), '11', hw.toFixed(4), '21', hh.toFixed(4),
    '0', 'LINE', '8', 'OUTER_PROFILE', '10', hw.toFixed(4), '20', hh.toFixed(4), '11', (-hw).toFixed(4), '21', hh.toFixed(4),
    '0', 'LINE', '8', 'OUTER_PROFILE', '10', (-hw).toFixed(4), '20', hh.toFixed(4), '11', (-hw).toFixed(4), '21', (-hh).toFixed(4),
  ];

  for (const hx of holeXs) {
    lines.push(
      '0', 'CIRCLE', '8', 'HOLE_PATTERN', '10', hx.toFixed(4), '20', '0.0000', '40', r.toFixed(4),
    );
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\n');
}

export interface BomCsvRowInput {
  partNumber: string;
  name: string;
  material: string;
  qty: number;
  massLbs: number;
  threadPitch: string;
  torqueFtLb: number;
  clearanceSpec: string;
  provenance: string;
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function generatePartsBomCsv(rows: BomCsvRowInput[]): string {
  const header = [
    'Item',
    'PartNumber',
    'Name',
    'Material',
    'Qty',
    'UnitMassLbs',
    'ThreadPitch',
    'TorqueFtLb',
    'ClearanceSpec',
    'Provenance',
  ].join(',');
  const lines = rows.map((r, i) =>
    [
      i + 1,
      escapeCsvCell(r.partNumber),
      escapeCsvCell(r.name),
      escapeCsvCell(r.material),
      r.qty,
      r.massLbs.toFixed(2),
      escapeCsvCell(r.threadPitch),
      r.torqueFtLb,
      escapeCsvCell(r.clearanceSpec),
      escapeCsvCell(r.provenance),
    ].join(','),
  );
  return [header, ...lines].join('\n');
}

export function generateMachineSpecSheetJson(input: {
  engineName: string;
  baselineNote: string;
  camRule: string;
  derivedApexIn: number;
  weiandDiscrepancyNote: string;
  parts: BomCsvRowInput[];
}): string {
  return JSON.stringify(
    {
      schema: 'PolyForge3D.MachineSpecSheet.v1',
      generatedAt: new Date().toISOString(),
      engineName: input.engineName,
      baselineNote: input.baselineNote,
      kinematicRule: input.camRule,
      derivedDeckApexIn: input.derivedApexIn,
      discrepancyAlert: input.weiandDiscrepancyNote,
      stepExportStatus: STEP_EXPORT_CAPABILITY.nurbsStepStatus,
      parts: input.parts,
    },
    null,
    2,
  );
}

export function generateMachineSpecSheetMd(input: {
  engineName: string;
  baselineNote: string;
  camRule: string;
  derivedApexIn: number;
  weiandDiscrepancyNote: string;
  parts: BomCsvRowInput[];
}): string {
  const lines = [
    `# Machine Spec Sheet — ${input.engineName}`,
    '',
    `- **Baseline:** ${input.baselineNote}`,
    `- **Cam Rule:** ${input.camRule}`,
    `- **Derived Deck Apex:** ${input.derivedApexIn.toFixed(6)} in (DERIVED)`,
    `- **Known Discrepancy:** ${input.weiandDiscrepancyNote}`,
    `- **CAD Boundary:** STL / DXF R12 / 2D SVG / CSV / JSON ready; NURBS STEP export is ${STEP_EXPORT_CAPABILITY.nurbsStepStatus}.`,
    '',
    '| # | Part Number | Component | Thread Pitch | Torque (ft-lb) | Clearance / Spec | Provenance |',
    '|---|---|---|---|---|---|---|',
  ];
  input.parts.forEach((p, i) => {
    lines.push(
      `| ${i + 1} | ${p.partNumber} | ${p.name} | ${p.threadPitch} | ${p.torqueFtLb} | ${p.clearanceSpec} | ${p.provenance} |`,
    );
  });
  return lines.join('\n');
}

export function generateBracketSvgProfile(input: {
  partName: string;
  partNumber: string;
  widthIn: number;
  heightIn: number;
  filletIn: number;
  holeDiaIn: number;
  holeCount: number;
  thicknessIn: number;
  rev?: string;
}): string {
  const scale = 32; // 32 SVG px per inch
  const pad = 70;
  const wPx = input.widthIn * scale;
  const hPx = input.heightIn * scale;
  const rCorner = Math.min(input.filletIn, Math.min(input.widthIn, input.heightIn) * 0.45) * scale;
  const holeR = (input.holeDiaIn / 2) * scale;
  const holeCount = Math.max(1, Math.min(8, Math.round(input.holeCount)));
  const svgW = Math.round(wPx + pad * 2);
  const svgH = Math.round(hPx + pad * 2 + 64);

  const holeCircles: string[] = [];
  for (let i = 0; i < holeCount; i++) {
    const frac = holeCount === 1 ? 0.5 : (i + 0.5) / holeCount;
    const hx = pad + frac * wPx;
    const hy = pad + hPx / 2;
    holeCircles.push(
      `<circle cx="${hx.toFixed(2)}" cy="${hy.toFixed(2)}" r="${holeR.toFixed(2)}" fill="none" stroke="#ff0000" stroke-width="1.2" />`,
    );
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">`,
    `  <rect width="100%" height="100%" fill="#0b1017" />`,
    `  <!-- 2D LASER / WATERJET CUT PROFILE (UNITS: INCHES) -->`,
    `  <rect x="${pad}" y="${pad}" width="${wPx.toFixed(2)}" height="${hPx.toFixed(2)}" rx="${rCorner.toFixed(2)}" ry="${rCorner.toFixed(2)}" fill="none" stroke="#00ff88" stroke-width="1.6" />`,
    ...holeCircles.map((c) => `  ${c}`),
    `  <!-- DIMENSION CALLOUTS -->`,
    `  <line x1="${pad}" y1="${pad - 20}" x2="${(pad + wPx).toFixed(2)}" y2="${pad - 20}" stroke="#38bdf8" stroke-width="1" />`,
    `  <text x="${(pad + wPx / 2).toFixed(2)}" y="${pad - 26}" fill="#38bdf8" font-family="monospace" font-size="12" text-anchor="middle">WIDTH: ${input.widthIn.toFixed(3)} in (UNITS: INCH · ${input.rev ?? 'REV B'})</text>`,
    `  <text x="${pad}" y="${(pad + hPx + 28).toFixed(2)}" fill="#cbd5e1" font-family="monospace" font-size="11">${input.partNumber} · ${input.partName} · H ${input.heightIn.toFixed(3)} in × T ${input.thicknessIn.toFixed(3)} in · ${holeCount}× Ø${input.holeDiaIn.toFixed(3)} in</text>`,
    `  <text x="${pad}" y="${(pad + hPx + 46).toFixed(2)}" fill="#f59e0b" font-family="monospace" font-size="10">OUTER CUT: #00FF88 · INTERNAL HOLES: #FF0000 · VERIFY CALIBRATED CALIPER DIMS BEFORE LASER CUT</text>`,
    `</svg>`,
  ].join('\n');
}

export function triggerTextFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function triggerBinaryDownload(filename: string, bytes: Uint8Array, mimeType: string): void {
  const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
