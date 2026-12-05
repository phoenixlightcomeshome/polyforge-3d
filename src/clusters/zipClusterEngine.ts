// src/clusters/zipClusterEngine.ts
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import {
  SECTION_IDS,
  type SectionId,
  type SourcedSpec,
  SBC_350_VERIFIED_BASELINE,
} from '../core/invariants';

export interface MatrixPartNode {
  readonly partId: string;
  readonly name: string;
  readonly section: SectionId;
  readonly clusterKey: string;
  readonly massKg: SourcedSpec<number>;
  readonly primaryDim: SourcedSpec<number>;
  readonly material: SourcedSpec<string>;
}

export interface ZipClusterManifest {
  readonly schemaVersion: '2026.1';
  readonly baselineLock: string;
  readonly baselineHp: number;
  readonly baselineTq: number;
  readonly createdAtIso: string;
  readonly sectionsPresent: SectionId[];
  readonly totalParts: number;
  readonly unmappedCount: number;
}

export interface HydratedCluster {
  manifest: ZipClusterManifest;
  partsBySection: Map<SectionId, MatrixPartNode[]>;
  allSpecs: SourcedSpec<unknown>[];
}

/**
 * Bundles parts, specs, and section matrices into compressed ZIP clusters using fflate.
 */
export function buildSectionZipCluster(parts: MatrixPartNode[]): Uint8Array {
  const grouped: Record<string, MatrixPartNode[]> = {};
  for (const id of SECTION_IDS) grouped[id] = [];
  for (const part of parts) {
    grouped[part.section].push(part);
  }

  const allSpecs = parts.flatMap((p) => [p.massKg, p.primaryDim, p.material]);
  const unmappedCount = allSpecs.filter((s) => s.status === 'UNMAPPED' || s.value === null).length;

  const manifest: ZipClusterManifest = {
    schemaVersion: '2026.1',
    baselineLock: SBC_350_VERIFIED_BASELINE.engineId,
    baselineHp: SBC_350_VERIFIED_BASELINE.specs.peakHorsepower.value!,
    baselineTq: SBC_350_VERIFIED_BASELINE.specs.peakTorque.value!,
    createdAtIso: new Date().toISOString(),
    sectionsPresent: [...SECTION_IDS],
    totalParts: parts.length,
    unmappedCount,
  };

  const archiveTree: Record<string, Uint8Array> = {
    'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
    'baseline/sbc350_locked.json': strToU8(JSON.stringify(SBC_350_VERIFIED_BASELINE, null, 2)),
  };

  for (const sectionId of SECTION_IDS) {
    archiveTree[`clusters/${sectionId}.json`] = strToU8(
      JSON.stringify(grouped[sectionId], null, 2)
    );
  }

  return zipSync(archiveTree, { level: 6 });
}

/**
 * Hydrates a .ecluster.zip bundle and verifies all 14 sections remain intact.
 */
export function hydrateSectionZipCluster(zipBytes: Uint8Array): HydratedCluster {
  const files = unzipSync(zipBytes);
  const manifestRaw = files['manifest.json'];
  if (!manifestRaw) throw new Error('Invalid cluster archive: missing manifest.json');

  const manifest = JSON.parse(strFromU8(manifestRaw)) as ZipClusterManifest;
  const partsBySection = new Map<SectionId, MatrixPartNode[]>();
  const allSpecs: SourcedSpec<unknown>[] = [
    ...Object.values(SBC_350_VERIFIED_BASELINE.specs),
  ];

  for (const sectionId of SECTION_IDS) {
    const entry = files[`clusters/${sectionId}.json`];
    if (!entry) {
      throw new Error(`Cluster integrity failure: missing section ${sectionId}`);
    }
    const nodes = JSON.parse(strFromU8(entry)) as MatrixPartNode[];
    partsBySection.set(sectionId, nodes);
    for (const node of nodes) {
      allSpecs.push(node.massKg, node.primaryDim, node.material);
    }
  }

  return { manifest, partsBySection, allSpecs };
}
