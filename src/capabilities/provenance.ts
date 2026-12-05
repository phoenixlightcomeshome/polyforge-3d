import {
  auditEngineVerification,
  computeEngineDerivedSpecs,
  ENGINE_DIMENSION_LABELS,
  EngineDimensionKey,
  ParametricEngineSpec,
} from '../data/parametricEngines';
import {
  auditPartKnowledgeVerification,
  AutoPartKnowledgeItem,
} from '../data/autoPartsKnowledge';

export type ProvenanceTag = 'measured' | 'sourced' | 'calculated' | 'assumed' | 'unmapped';

export interface ProvenanceRecord {
  id: string;
  label: string;
  valueDisplay: string;
  unit: string;
  tag: ProvenanceTag;
  source: string;
  conflictFlag?: string;
}

export interface ProvenanceAuditReport {
  engineId: string;
  engineName: string;
  partNumber: string | null;
  records: ProvenanceRecord[];
  counts: Record<ProvenanceTag, number>;
  conflicts: ProvenanceRecord[];
  unmappedBlockers: ProvenanceRecord[];
  canRunCam: boolean;
  canReleaseForShop: boolean;
  verdict: string;
}

function mapLegacyStatusToTag(status: string): ProvenanceTag {
  const s = status.toUpperCase();
  if (s.includes('MEASURED')) return 'measured';
  if (s === 'SOURCED') return 'sourced';
  if (s === 'DERIVED' || s === 'CALCULATED') return 'calculated';
  if (s === 'CONCEPT' || s === 'ASSUMED' || s === 'ILLUSTRATIVE') return 'assumed';
  return 'unmapped';
}

export function buildProvenanceAudit(
  engine: ParametricEngineSpec,
  autoPart?: AutoPartKnowledgeItem | null,
): ProvenanceAuditReport {
  const engineAudit = auditEngineVerification(engine);
  const derived = computeEngineDerivedSpecs(engine);
  const partAudit = autoPart ? auditPartKnowledgeVerification(autoPart) : null;

  const records: ProvenanceRecord[] = [];
  const keys = Object.keys(ENGINE_DIMENSION_LABELS) as EngineDimensionKey[];

  for (const key of keys) {
    const rawVal = engine[key];
    const prov = engine.provenance[key];
    const unit =
      key === 'chamberCc'
        ? 'cc'
        : key === 'valveAngleDeg'
          ? 'deg'
          : key === 'headBoltPattern'
            ? 'pattern'
            : 'in';

    let tag: ProvenanceTag = rawVal === null ? 'unmapped' : mapLegacyStatusToTag(prov?.status ?? 'UNMAPPED');
    if (prov?.status === "NEEDING RAY'S MEASUREMENT") {
      tag = 'unmapped';
    }

    let conflictFlag: string | undefined;
    if (key === 'deckHeightIn' && engine.id.startsWith('SBC 350') && derived.deckApexIn != null) {
      conflictFlag = `Weiand #7136 stack (12.7125") vs derived 90° apex (${derived.deckApexIn.toFixed(6)}") = Δ 0.0508" mismatch`;
    }
    if (tag === 'unmapped') {
      conflictFlag = conflictFlag ?? 'Missing verified measurement — blocks CAM & Release-for-Shop';
    }

    records.push({
      id: `eng-${key}`,
      label: ENGINE_DIMENSION_LABELS[key],
      valueDisplay: rawVal === null ? 'UNMAPPED' : typeof rawVal === 'number' ? rawVal.toFixed(4) : String(rawVal),
      unit,
      tag,
      source: prov?.source ?? 'No source recorded',
      conflictFlag,
    });
  }

  // Add calculated kinematic & envelope provenance records
  records.push(
    {
      id: 'calc-displacement',
      label: 'Total Swept Displacement',
      valueDisplay: `${derived.displacementCid}`,
      unit: 'in³',
      tag: 'calculated',
      source: 'π/4 × bore² × stroke × cylinders',
    },
    {
      id: 'calc-apex',
      label: 'Derived Block Deck Apex Height',
      valueDisplay: derived.deckApexIn != null ? derived.deckApexIn.toFixed(6) : 'UNMAPPED',
      unit: 'in',
      tag: derived.deckApexIn != null ? 'calculated' : 'unmapped',
      source: engine.layout === 'V' ? `deckHeight / cos(${engine.bankAngleDeg / 2}°)` : 'Inline/Boxer deck datum',
      conflictFlag:
        engine.id.startsWith('SBC 350')
          ? 'Verify 0.0508" gap against Weiand #7136 catalog stack (12.7125" vs 12.763277")'
          : undefined,
    },
    {
      id: 'calc-quench',
      label: 'Total Quench Distance',
      valueDisplay: derived.quenchIn != null ? derived.quenchIn.toFixed(4) : 'UNMAPPED',
      unit: 'in',
      tag: derived.quenchIn != null ? 'calculated' : 'unmapped',
      source: 'gasketThicknessIn + deckClearanceIn',
    },
    {
      id: 'assumed-cam-lobe-profile',
      label: 'Default Baseline Overlap Lift Ratio',
      valueDisplay: '0.28',
      unit: 'ratio',
      tag: 'assumed',
      source: 'Heuristic PTV overlap model until cam card / solenoid profile measured',
      conflictFlag: 'Verify physical piston-to-valve clearance with clay/dial indicator',
    },
  );

  if (autoPart) {
    const partTag: ProvenanceTag =
      partAudit && !partAudit.canReleaseForShop
        ? 'unmapped'
        : partAudit && partAudit.derivedCount > 0 && partAudit.sourcedCount === 0
          ? 'calculated'
          : 'sourced';
    records.push({
      id: `part-${autoPart.id}-dims`,
      label: `${autoPart.partNumber} Envelope (${autoPart.name})`,
      valueDisplay: `${autoPart.dimensionsIn.lengthIn.toFixed(2)} × ${autoPart.dimensionsIn.widthIn.toFixed(2)} × ${autoPart.dimensionsIn.heightIn.toFixed(2)}`,
      unit: 'in',
      tag: partTag,
      source: autoPart.fitToleranceSpec,
      conflictFlag:
        partAudit && !partAudit.canReleaseForShop
          ? `Part has ${partAudit.unmappedSpecs.length} UNMAPPED dimensions`
          : undefined,
    });
  }

  const counts: Record<ProvenanceTag, number> = {
    measured: 0,
    sourced: 0,
    calculated: 0,
    assumed: 0,
    unmapped: 0,
  };
  for (const r of records) counts[r.tag] += 1;

  const conflicts = records.filter((r) => Boolean(r.conflictFlag));
  const unmappedBlockers = records.filter((r) => r.tag === 'unmapped');
  const canRelease = engineAudit.canReleaseForShop && (partAudit ? partAudit.canReleaseForShop : true);

  return {
    engineId: engine.id,
    engineName: engine.name,
    partNumber: autoPart?.partNumber ?? null,
    records,
    counts,
    conflicts,
    unmappedBlockers,
    canRunCam: canRelease,
    canReleaseForShop: canRelease,
    verdict: canRelease
      ? `PROVENANCE CLEAR (${counts.sourced} sourced, ${counts.calculated} calculated, ${conflicts.length} advisory conflicts)`
      : `CAM & SHOP RELEASE LOCKED — ${unmappedBlockers.length} UNMAPPED spec(s)`,
  };
}
