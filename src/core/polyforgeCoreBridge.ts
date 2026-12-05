// polyforge-app/src/core/polyforgeCoreBridge.ts
import {
  SECTION_IDS,
  SBC_350_VERIFIED_BASELINE,
  evaluateManufacturingGate,
  resolveSpecProvenance,
  verifiedSpec,
  derivedSpec,
  conceptSpec,
  unmappedSpec,
  type GateCheckResult,
  type ProvenanceTag as CoreProvenanceTag,
  type SectionId,
  type SourcedSpec,
} from './invariants';
import {
  BASELINE_TWIN_PARAMS,
  solveLivingBlueprint,
  type EngineTwinParams,
  type LivingBlueprintSnapshot,
} from './livingBlueprint';
import {
  CoutureAppKernel,
  type CoutureFeatureModule,
  type CoutureModuleContext,
} from '../devtools/coutureRegistry';
import {
  ACTIVE_ENGINE_BASELINE,
  AEROFORGE_ENGINES_12,
  ENGINE_CATALOG,
  ENGINE_PARTS,
  RAYS_VERIFIED_BASELINE,
  SPEC_LEDGER_ENTRIES,
  WORKBENCH_TABS,
  type EnginePartSpec,
  type SpecLedgerRow,
} from '../data/sbc350Data';
import {
  ENGINE_ANCHOR_PROFILES,
  auditSbc350AnchorConsistency,
  type AnchorAuditReport,
} from '../utils/engineMath';
import {
  DYNO_MODEL_ASSUMPTIONS,
  ENGINE_RELATIONSHIPS,
  FAULT_ASSUMPTIONS_DISCLOSURE,
  generateModeledDynoCurve,
  simulateWhatIfFault,
  validatePartsRelationships,
  type DynoCurveOptions,
  type DynoCurveResult,
  type FailureFaultMode,
  type FaultSimulationInput,
  type FaultSimulationOutput,
  type RelationshipIntegrityReport,
} from '../utils/engineSimulation';

export const PART_SECTION_MAPPING_STATUS = 'PENDING_RAYS_DECISION' as const;

export interface WorkbenchLockAudit {
  readonly workbenchTabCount: number;
  readonly coreSectionCount: number;
  readonly all14WorkbenchTabsIndexed: boolean;
  readonly all14CoreSectionsPresent: boolean;
  readonly partSectionMappingStatus: typeof PART_SECTION_MAPPING_STATUS;
}

export function auditWorkbenchAndSectionLocks(): WorkbenchLockAudit {
  const indexedTabs = WORKBENCH_TABS.filter((t) => typeof t.index === 'number');
  return {
    workbenchTabCount: WORKBENCH_TABS.length,
    coreSectionCount: SECTION_IDS.length,
    all14WorkbenchTabsIndexed:
      WORKBENCH_TABS.length === 14 && indexedTabs.length === 14,
    all14CoreSectionsPresent: SECTION_IDS.length === 14,
    partSectionMappingStatus: PART_SECTION_MAPPING_STATUS,
  };
}

export interface LedgerBlockerSummary {
  readonly ledgerUnmeasuredRows: ReadonlyArray<SpecLedgerRow>;
  readonly nonVerifiedParts: ReadonlyArray<EnginePartSpec>;
}

export function collectUnverifiedAppBlockers(): LedgerBlockerSummary {
  return {
    ledgerUnmeasuredRows: SPEC_LEDGER_ENTRIES.filter(
      (row) => row.provenance === "NEEDING RAY'S MEASUREMENT",
    ),
    nonVerifiedParts: ENGINE_PARTS.filter((part) => part.status !== 'VERIFIED'),
  };
}

export function buildLockedBaselineSpecs(): SourcedSpec<unknown>[] {
  const coreSpecs = Object.values(SBC_350_VERIFIED_BASELINE.specs);
  const additionalBaselineSpecs: SourcedSpec<unknown>[] = [
    verifiedSpec(
      'sbc350.rodLength',
      'Connecting Rod Length',
      RAYS_VERIFIED_BASELINE.rodLengthIn,
      'in',
      'RAYS_VERIFIED_BASELINE (SOURCED)',
      '02_CRANK_RODS_PISTONS',
      'SOURCED',
    ),
    verifiedSpec(
      'sbc350.deckHeight',
      'Block Deck Height',
      RAYS_VERIFIED_BASELINE.deckHeightIn,
      'in',
      'RAYS_VERIFIED_BASELINE (SOURCED)',
      '01_BLOCK_SHORT_ASSEMBLY',
      'SOURCED',
    ),
    verifiedSpec(
      'sbc350.gasketThickness',
      'Head Gasket Compressed Thickness',
      RAYS_VERIFIED_BASELINE.gasketThicknessIn,
      'in',
      'RAYS_VERIFIED_BASELINE (SOURCED)',
      '03_CYLINDER_HEADS',
      'SOURCED',
    ),
    derivedSpec(
      'sbc350.quench',
      'Piston-to-Head Quench Distance',
      RAYS_VERIFIED_BASELINE.quenchIn,
      'in',
      'Derived from .039" gasket + .015" deck clearance (RAYS_VERIFIED_BASELINE)',
      '01_BLOCK_SHORT_ASSEMBLY',
    ),
    conceptSpec(
      'sbc350.mpfiProjectionHp',
      'MPFI Projected Peak Horsepower',
      RAYS_VERIFIED_BASELINE.mpfiHp,
      'hp',
      RAYS_VERIFIED_BASELINE.mpfiLabel,
      '11_DYNO_PERFORMANCE',
    ),
    unmappedSpec<number>(
      'sbc350.weiand7136ApexGap',
      'Weiand #7136 Deck-to-Apex Fitment (12.7125" stack vs 12.763277" apex)',
      'in',
      '05_INDUCTION_FUEL',
      'Δ 0.0508" discrepancy (sl-14) — requires physical measurement before CAM cut',
      "NEEDING RAY'S MEASUREMENT",
    ),
  ];
  const revBSeparateCard = conceptSpec(
    'revB.prototypeReference',
    ACTIVE_ENGINE_BASELINE.designation,
    `${ACTIVE_ENGINE_BASELINE.horsepower} hp / ${ACTIVE_ENGINE_BASELINE.torqueLbFt} lb-ft @ ${ACTIVE_ENGINE_BASELINE.rodLengthIn}" rod`,
    'tune-card',
    'Separate Rev B prototype tune card (never overwrites locked 385/414 baseline)',
    '11_DYNO_PERFORMANCE',
  );
  return [...coreSpecs, ...additionalBaselineSpecs, revBSeparateCard];
}

export interface ManufacturingGateAuditInput {
  readonly specs?: ReadonlyArray<SourcedSpec<unknown>>;
  readonly loadedSections?: ReadonlySet<SectionId>;
  readonly includeLedgerBlockers?: boolean;
}

export interface FullManufacturingGateReport {
  readonly relationshipIntegrity: RelationshipIntegrityReport;
  readonly specGate: GateCheckResult;
  readonly ledgerUnmeasuredRows: ReadonlyArray<SpecLedgerRow>;
  readonly nonVerifiedParts: ReadonlyArray<EnginePartSpec>;
  readonly camAllowed: boolean;
  readonly releaseForShopAllowed: boolean;
  readonly partSectionMappingStatus: typeof PART_SECTION_MAPPING_STATUS;
  readonly blockers: ReadonlyArray<{ id: string; source: string; provenance: CoreProvenanceTag }>;
}

export function evaluateFullManufacturingGate(
  input: ManufacturingGateAuditInput = {},
): FullManufacturingGateReport {
  const relationshipIntegrity = validatePartsRelationships(ENGINE_RELATIONSHIPS);
  const specs = input.specs ?? buildLockedBaselineSpecs();
  const loadedSections = input.loadedSections ?? new Set<SectionId>(SECTION_IDS);
  const includeLedgerBlockers = input.includeLedgerBlockers ?? true;
  const specGate = evaluateManufacturingGate(specs, loadedSections);
  const appBlockers = includeLedgerBlockers
    ? collectUnverifiedAppBlockers()
    : { ledgerUnmeasuredRows: [], nonVerifiedParts: [] };
  const blockers: Array<{ id: string; source: string; provenance: CoreProvenanceTag }> = [
    ...specGate.unmappedBlockers.map((s) => ({
      id: s.id,
      source: s.source,
      provenance: resolveSpecProvenance(s),
    })),
    ...appBlockers.ledgerUnmeasuredRows.map((row) => ({
      id: row.id,
      source: `${row.parameter}: ${row.value}`,
      provenance: "NEEDING RAY'S MEASUREMENT" as CoreProvenanceTag,
    })),
    ...appBlockers.nonVerifiedParts.map((part) => ({
      id: part.id,
      source: `${part.name} (${part.status}): ${part.gdtNote}`,
      provenance: "NEEDING RAY'S MEASUREMENT" as CoreProvenanceTag,
    })),
  ];
  const gatePassed =
    relationshipIntegrity.passedReleaseGate &&
    specGate.camAllowed &&
    specGate.releaseForShopAllowed &&
    appBlockers.ledgerUnmeasuredRows.length === 0 &&
    appBlockers.nonVerifiedParts.length === 0;
  return {
    relationshipIntegrity,
    specGate,
    ledgerUnmeasuredRows: appBlockers.ledgerUnmeasuredRows,
    nonVerifiedParts: appBlockers.nonVerifiedParts,
    camAllowed: gatePassed,
    releaseForShopAllowed: gatePassed,
    partSectionMappingStatus: PART_SECTION_MAPPING_STATUS,
    blockers,
  };
}

export interface DynoSimulationModuleInput {
  readonly dyno: DynoCurveOptions;
  readonly faultMode?: FailureFaultMode;
  readonly faultInput?: FaultSimulationInput;
}

export interface DynoSimulationModuleOutput {
  readonly curve: DynoCurveResult;
  readonly fault: FaultSimulationOutput | null;
  readonly curveModelNote: string;
  readonly anchorAudit: AnchorAuditReport;
}

export const livingBlueprintModule: CoutureFeatureModule<
  EngineTwinParams,
  LivingBlueprintSnapshot
> = {
  id: 'polyforge.living-blueprint',
  section: '12_TWIN_TELEMETRY',
  version: '2.0.0',
  solve(state: EngineTwinParams, ctx: CoutureModuleContext): LivingBlueprintSnapshot {
    const snapshot = solveLivingBlueprint(state);
    for (const s of [...snapshot.derivedSpecs, ...snapshot.modeledSpecs]) {
      ctx.registerSpec(s);
    }
    ctx.emitTelemetry('telemetry:living-blueprint', {
      peakHp: snapshot.peakHp,
      peakTorqueLbFt: snapshot.peakTorqueLbFt,
      deltaFromBaselineHp: snapshot.deltaFromBaselineHp,
      deltaFromBaselineTq: snapshot.deltaFromBaselineTq,
      bandHarmonyIndex: snapshot.bandHarmonyIndex,
      modelScopeNote: snapshot.modelScopeNote,
    });
    return snapshot;
  },
};

export const dynoSimulationModule: CoutureFeatureModule<
  DynoSimulationModuleInput,
  DynoSimulationModuleOutput
> = {
  id: 'polyforge.dyno-simulation',
  section: '11_DYNO_PERFORMANCE',
  version: '2.0.0',
  solve(
    state: DynoSimulationModuleInput,
    ctx: CoutureModuleContext,
  ): DynoSimulationModuleOutput {
    const curve = generateModeledDynoCurve(state.dyno);
    const fault = state.faultInput
      ? simulateWhatIfFault(state.faultMode ?? state.dyno.faultMode ?? 'Nominal', state.faultInput)
      : null;
    const anchorAudit = auditSbc350AnchorConsistency({
      catalogEntries: ENGINE_CATALOG,
      aeroforgeEngines: AEROFORGE_ENGINES_12,
    });
    ctx.emitTelemetry('telemetry:dyno-simulation', {
      baselineId: curve.baselineId,
      peakHp: curve.peakHp,
      peakHpRpm: curve.peakHpRpm,
      peakTorqueLbFt: curve.peakTorqueLbFt,
      peakTorqueRpm: curve.peakTorqueRpm,
      curveProvenance: curve.curveProvenance,
      assumptionsCount: DYNO_MODEL_ASSUMPTIONS.length,
    });
    if (fault) {
      ctx.emitTelemetry('telemetry:fault-simulation', {
        faultMode: fault.faultMode,
        severity: fault.severity,
        disclosure: FAULT_ASSUMPTIONS_DISCLOSURE,
      });
    }
    return {
      curve,
      fault,
      curveModelNote:
        'Illustrative smooth torque-envelope curve & lumped-parameter fault model (NOT measured dyno cell logs).',
      anchorAudit,
    };
  },
};

export const manufacturingGateModule: CoutureFeatureModule<
  ManufacturingGateAuditInput,
  FullManufacturingGateReport
> = {
  id: 'polyforge.manufacturing-gate',
  section: '14_CAM_SHOP_RELEASE',
  version: '2.0.0',
  solve(
    state: ManufacturingGateAuditInput,
    ctx: CoutureModuleContext,
  ): FullManufacturingGateReport {
    const report = evaluateFullManufacturingGate(state);
    const specs = state.specs ?? buildLockedBaselineSpecs();
    for (const s of specs) {
      ctx.registerSpec(s);
    }
    ctx.emitTelemetry('telemetry:manufacturing-gate', {
      camAllowed: report.camAllowed ? 1 : 0,
      releaseForShopAllowed: report.releaseForShopAllowed ? 1 : 0,
      blockerCount: report.blockers.length,
      partSectionMappingStatus: report.partSectionMappingStatus,
    });
    return report;
  },
};

export function createPolyForgeKernel(): CoutureAppKernel {
  return new CoutureAppKernel()
    .registerModule(livingBlueprintModule)
    .registerModule(dynoSimulationModule)
    .registerModule(manufacturingGateModule);
}

export function getPolyForgeBaselineSummary() {
  return {
    verifiedBaseline: ENGINE_ANCHOR_PROFILES['verified-baseline'],
    revBPrototype: ENGINE_ANCHOR_PROFILES['rev-b-prototype'],
    twinAtBaseline: solveLivingBlueprint(BASELINE_TWIN_PARAMS),
    workbenchLock: auditWorkbenchAndSectionLocks(),
    anchorAudit: auditSbc350AnchorConsistency({
      catalogEntries: ENGINE_CATALOG,
      aeroforgeEngines: AEROFORGE_ENGINES_12,
    }),
  };
}
