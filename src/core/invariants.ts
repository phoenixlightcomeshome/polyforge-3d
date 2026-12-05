// src/core/invariants.ts
export const SECTION_IDS = [
  '01_BLOCK_SHORT_ASSEMBLY',
  '02_CRANK_RODS_PISTONS',
  '03_CYLINDER_HEADS',
  '04_VALVETRAIN_CAM',
  '05_INDUCTION_FUEL',
  '06_EXHAUST_HEADERS',
  '07_COOLING_THERMAL',
  '08_LUBRICATION_OILING',
  '09_IGNITION_ELECTRONICS',
  '10_ACCESSORY_DRIVE',
  '11_DYNO_PERFORMANCE',
  '12_TWIN_TELEMETRY',
  '13_FORGE_INGESTION',
  '14_CAM_SHOP_RELEASE',
] as const;

export type SectionId = (typeof SECTION_IDS)[number];

export type SpecStatus = 'VERIFIED' | 'ESTIMATED' | 'UNMAPPED';

export const PROVENANCE_TAGS = [
  'SOURCED',
  'DERIVED',
  'CONCEPT',
  "NEEDING RAY'S MEASUREMENT",
] as const;

export type ProvenanceTag = (typeof PROVENANCE_TAGS)[number];

export interface SourcedSpec<T> {
  readonly id: string;
  readonly label: string;
  readonly value: T | null;
  readonly unit: string;
  readonly status: SpecStatus;
  readonly provenance?: ProvenanceTag;
  readonly source: string;
  readonly section: SectionId;
}

export function resolveSpecProvenance(spec: SourcedSpec<unknown>): ProvenanceTag {
  if (spec.provenance) return spec.provenance;
  if (spec.status === 'UNMAPPED' || spec.value === null) {
    return "NEEDING RAY'S MEASUREMENT";
  }
  return spec.status === 'ESTIMATED' ? 'CONCEPT' : 'SOURCED';
}

export function verifiedSpec<T>(
  id: string,
  label: string,
  value: T,
  unit: string,
  source: string,
  section: SectionId,
  provenance: ProvenanceTag = 'SOURCED'
): SourcedSpec<T> {
  return Object.freeze({
    id,
    label,
    value,
    unit,
    status: 'VERIFIED',
    provenance,
    source,
    section,
  });
}

export function derivedSpec<T>(
  id: string,
  label: string,
  value: T,
  unit: string,
  source: string,
  section: SectionId
): SourcedSpec<T> {
  return Object.freeze({
    id,
    label,
    value,
    unit,
    status: 'VERIFIED',
    provenance: 'DERIVED',
    source,
    section,
  });
}

export function conceptSpec<T>(
  id: string,
  label: string,
  value: T,
  unit: string,
  source: string,
  section: SectionId
): SourcedSpec<T> {
  return Object.freeze({
    id,
    label,
    value,
    unit,
    status: 'ESTIMATED',
    provenance: 'CONCEPT',
    source,
    section,
  });
}

export function unmappedSpec<T = number>(
  id: string,
  label: string,
  unit: string,
  section: SectionId,
  reason = 'Awaiting verified shop measurement or spec sheet',
  provenance: ProvenanceTag = "NEEDING RAY'S MEASUREMENT"
): SourcedSpec<T> {
  return Object.freeze({
    id,
    label,
    value: null,
    unit,
    status: 'UNMAPPED',
    provenance,
    source: `UNMAPPED: ${reason}`,
    section,
  });
}

export const SBC_350_VERIFIED_BASELINE = Object.freeze({
  engineId: 'SBC-350-BASELINE-LOCKED',
  firingOrder: Object.freeze([1, 8, 4, 3, 6, 5, 7, 2] as const),
  specs: Object.freeze({
    peakHorsepower: verifiedSpec(
      'sbc350.peakHp',
      'Peak Horsepower',
      385,
      'hp',
      'Verified Baseline Lock (SBC 350)',
      '11_DYNO_PERFORMANCE',
      'SOURCED'
    ),
    peakTorque: verifiedSpec(
      'sbc350.peakTq',
      'Peak Torque',
      414,
      'lb-ft',
      'Verified Baseline Lock (SBC 350)',
      '11_DYNO_PERFORMANCE',
      'SOURCED'
    ),
    bore: verifiedSpec(
      'sbc350.bore',
      'Cylinder Bore',
      4.0,
      'in',
      'SBC 350 Standard Casting Spec',
      '01_BLOCK_SHORT_ASSEMBLY',
      'SOURCED'
    ),
    stroke: verifiedSpec(
      'sbc350.stroke',
      'Crankshaft Stroke',
      3.48,
      'in',
      'SBC 350 Standard Crank Spec',
      '02_CRANK_RODS_PISTONS',
      'SOURCED'
    ),
    displacement: derivedSpec(
      'sbc350.displacement',
      'Total Displacement',
      349.85,
      'cu in',
      'Derived from verified 4.000" x 3.480" geometry',
      '01_BLOCK_SHORT_ASSEMBLY'
    ),
    deckClearance: unmappedSpec<number>(
      'sbc350.deckClearance',
      'Piston-to-Deck Clearance',
      'in',
      '01_BLOCK_SHORT_ASSEMBLY',
      'Requires dial-indicator shop check before CAM cut',
      "NEEDING RAY'S MEASUREMENT"
    ),
  }),
});

export interface GateCheckResult {
  readonly camAllowed: boolean;
  readonly releaseForShopAllowed: boolean;
  readonly unmappedBlockers: ReadonlyArray<SourcedSpec<unknown>>;
  readonly missingSections: ReadonlyArray<SectionId>;
}

export function evaluateManufacturingGate(
  activeSpecs: ReadonlyArray<SourcedSpec<unknown>>,
  loadedSections: ReadonlySet<SectionId>
): GateCheckResult {
  const unmappedBlockers = activeSpecs.filter(
    (s) =>
      s.status === 'UNMAPPED' ||
      s.value === null ||
      s.provenance === "NEEDING RAY'S MEASUREMENT"
  );
  const missingSections = SECTION_IDS.filter((id) => !loadedSections.has(id));
  const passed = unmappedBlockers.length === 0 && missingSections.length === 0;

  return {
    camAllowed: passed,
    releaseForShopAllowed: passed,
    unmappedBlockers,
    missingSections,
  };
}
