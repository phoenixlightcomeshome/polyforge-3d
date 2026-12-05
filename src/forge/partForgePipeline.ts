// src/forge/partForgePipeline.ts
import {
  type SectionId,
  type SourcedSpec,
  verifiedSpec,
  unmappedSpec,
  evaluateManufacturingGate,
} from '../core/invariants';

export type ForgeInput =
  | { kind: 'measurement'; partName: string; section: SectionId; outerDiaIn: number; thicknessIn: number; source: string }
  | { kind: 'idea'; partName: string; section: SectionId; notes: string }
  | { kind: 'photo_stub'; partName: string; section: SectionId; filename: string };

export interface ForgedPartArtifact {
  readonly partId: string;
  readonly specs: SourcedSpec<unknown>[];
  readonly svgBlueprint: string;
  readonly camAllowed: boolean;
  readonly releaseForShopAllowed: boolean;
  readonly gcodePreview: string;
  readonly blockers: string[];
}

export function forgePartFromInput(
  input: ForgeInput,
  loadedSections: ReadonlySet<SectionId>
): ForgedPartArtifact {
  const partId = `FORGE-${Date.now().toString(36).toUpperCase()}`;

  const specs: SourcedSpec<unknown>[] =
    input.kind === 'measurement'
      ? [
          verifiedSpec(`${partId}.od`, 'Outer Diameter', input.outerDiaIn, 'in', input.source, input.section),
          verifiedSpec(`${partId}.thk`, 'Wall/Flange Thickness', input.thicknessIn, 'in', input.source, input.section),
        ]
      : [
          unmappedSpec<number>(
            `${partId}.od`,
            'Outer Diameter',
            'in',
            input.section,
            `Ingested via ${input.kind}; requires verified caliper/CMM measurement`
          ),
          unmappedSpec<number>(
            `${partId}.thk`,
            'Thickness',
            'in',
            input.section,
            `Ingested via ${input.kind}; requires verified material & tolerance`
          ),
        ];

  const gate = evaluateManufacturingGate(specs, loadedSections);
  const od = typeof specs[0].value === 'number' ? specs[0].value : 4.0;
  const thk = typeof specs[1].value === 'number' ? specs[1].value : 0.375;

  const svgBlueprint = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">
  <rect width="240" height="160" fill="#090c10"/>
  <circle cx="120" cy="80" r="${Math.min(60, od * 10)}" fill="none" stroke="${
    gate.camAllowed ? '#34d399' : '#f87171'
  }" stroke-width="2"/>
  <text x="12" y="20" fill="#e5e7eb" font-size="10" font-family="monospace">${input.partName} [${partId}]</text>
  <text x="12" y="146" fill="${gate.camAllowed ? '#34d399' : '#f87171'}" font-size="10" font-family="monospace">
    ${gate.camAllowed ? `VERIFIED OD=${od}" THK=${thk}"` : 'UNMAPPED - CAM & SHOP RELEASE BLOCKED'}
  </text>
</svg>`.trim();

  const gcodePreview = gate.camAllowed
    ? [
        `(FORGED PART ${partId} - VERIFIED)`,
        `G90 G20 G17`,
        `G00 X0.000 Y0.000 Z0.250`,
        `G01 Z-${thk.toFixed(3)} F12.0`,
        `G02 I${(od / 2).toFixed(3)} J0.000 F24.0`,
        `M30`,
      ].join('\n')
    : `BLOCKED: Resolve UNMAPPED specs before CAM generation:\n` +
      gate.unmappedBlockers.map((b) => ` - ${b.label} (${b.source})`).join('\n');

  return {
    partId,
    specs,
    svgBlueprint,
    camAllowed: gate.camAllowed,
    releaseForShopAllowed: gate.releaseForShopAllowed,
    gcodePreview,
    blockers: gate.unmappedBlockers.map((b) => b.source),
  };
}
