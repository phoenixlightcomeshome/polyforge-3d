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
