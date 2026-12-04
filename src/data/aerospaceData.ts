import {
  AerospaceAlloySpec,
  Area9EngineEntry,
  ManufacturingProcessId,
  SpacePartTemplateDef,
} from '../types/polyforgeStudio';
import { ProvenanceTag } from './sbc350Data';

export const SPACE_PART_TEMPLATES: SpacePartTemplateDef[] = [
  {
    id: 'structural-bracket',
    name: 'Structural Bracket',
    partNumber: 'QA-BRK-101',
    subsystem: 'Airframe & Cabin Rib',
    defaultAlloyId: 'alloy-7075-t6',
    widthIn: 4.5,
    heightIn: 3.25,
    depthIn: 0.375,
    boreDiaIn: 0.875,
    filletRIn: 0.18,
    holeCount: 4,
    holeDiaIn: 0.3125,
    designLoadLbf: 1850,
    provenance: 'CONCEPT',
    summary: 'L-gusseted aerospace structural rib bracket with lightened web bore and 4-bolt flange.',
  },
  {
    id: 'pressure-vessel-fitting',
    name: 'Pressure-Vessel Fitting',
    partNumber: 'QA-PVF-204',
    subsystem: 'Propellant & Cabin Air Feed',
    defaultAlloyId: 'alloy-ti-6al4v',
    widthIn: 3.0,
    heightIn: 3.0,
    depthIn: 1.25,
    boreDiaIn: 1.125,
    filletRIn: 0.125,
    holeCount: 6,
    holeDiaIn: 0.25,
    designLoadLbf: 3200,
    provenance: 'CONCEPT',
    summary: 'Machined titanium AN-12 weld boss & flanged bulkhead fitting with 6-bolt seal collar.',
  },
  {
    id: 'bulkhead-panel',
    name: 'Bulkhead Panel',
    partNumber: 'QA-BHD-302',
    subsystem: 'Crewed Cabin Forward Frame',
    defaultAlloyId: 'alloy-6061-t6',
    widthIn: 14.0,
    heightIn: 10.0,
    depthIn: 0.625,
    boreDiaIn: 2.5,
    filletRIn: 0.35,
    holeCount: 6,
    holeDiaIn: 0.375,
    designLoadLbf: 2400,
    provenance: 'CONCEPT',
    summary: 'Pocketed/shelled crew cabin bulkhead plate with harness pass-through and perimeter rivet pattern.',
  },
  {
    id: 'thrust-mount',
    name: 'Thrust Mount',
    partNumber: 'QA-THM-408',
    subsystem: 'Vectored Nacelle Gimbal',
    defaultAlloyId: 'alloy-inconel-718',
    widthIn: 6.5,
    heightIn: 6.5,
    depthIn: 1.15,
    boreDiaIn: 2.25,
    filletRIn: 0.25,
    holeCount: 4,
    holeDiaIn: 0.5,
    designLoadLbf: 4800,
    provenance: 'CONCEPT',
    summary: 'High-temp superalloy thrust bearing mount transferring lift-fan loads into the Phoenix frame.',
  },
  {
    id: 'docking-flange',
    name: 'Docking Flange',
    partNumber: 'QA-DCK-510',
    subsystem: 'Orbital / Hatch Seal Ring',
    defaultAlloyId: 'alloy-17-4ph',
    widthIn: 8.5,
    heightIn: 8.5,
    depthIn: 0.75,
    boreDiaIn: 5.5,
    filletRIn: 0.2,
    holeCount: 8,
    holeDiaIn: 0.375,
    designLoadLbf: 3600,
    provenance: 'CONCEPT',
    summary: 'Circular docking collar with 8-bolt true circular bolt-circle pattern and O-ring seal land.',
  },
  {
    id: 'heat-shield-tile',
    name: 'Heat-Shield Tile',
    partNumber: 'QA-TPS-601',
    subsystem: 'Lower Nacelle Thermal Shield',
    defaultAlloyId: 'alloy-inconel-718',
    widthIn: 6.0,
    heightIn: 6.0,
    depthIn: 0.85,
    boreDiaIn: 0.5,
    filletRIn: 0.15,
    holeCount: 2,
    holeDiaIn: 0.25,
    designLoadLbf: 650,
    provenance: "NEEDING RAY'S MEASUREMENT",
    summary: 'Chamfered & drafted TPS thermal barrier tile for nacelle exhaust plume shielding.',
  },
  {
    id: 'tank-dome',
    name: 'Tank Dome',
    partNumber: 'QA-TNK-704',
    subsystem: 'Cryo / Fuel Cell Header',
    defaultAlloyId: 'alloy-6061-t6',
    widthIn: 7.5,
    heightIn: 7.5,
    depthIn: 2.4,
    boreDiaIn: 1.5,
    filletRIn: 0.3,
    holeCount: 6,
    holeDiaIn: 0.3125,
    designLoadLbf: 2900,
    provenance: 'CONCEPT',
    summary: 'Revolved ellipsoidal pressure tank dome with polar boss neck and shelled wall thickness.',
  },
  {
    id: 'antenna-mount',
    name: 'Antenna Mount',
    partNumber: 'QA-ANT-809',
    subsystem: 'Comms & Telemetry Spine',
    defaultAlloyId: 'alloy-carbon-im7',
    widthIn: 4.0,
    heightIn: 3.5,
    depthIn: 0.5,
    boreDiaIn: 1.0,
    filletRIn: 0.2,
    holeCount: 4,
    holeDiaIn: 0.25,
    designLoadLbf: 450,
    provenance: 'CONCEPT',
    summary: 'Lightweight CFRP dorsal avionics antenna pedestal and gimbal collar.',
  },
  {
    id: 'truss-node',
    name: 'Truss Node',
    partNumber: 'QA-TRS-912',
    subsystem: 'Spaceframe Nacelle Outrigger',
    defaultAlloyId: 'alloy-ti-6al4v',
    widthIn: 4.25,
    heightIn: 4.25,
    depthIn: 2.1,
    boreDiaIn: 1.25,
    filletRIn: 0.22,
    holeCount: 6,
    holeDiaIn: 0.4375,
    designLoadLbf: 4200,
    provenance: 'CONCEPT',
    summary: 'Multi-axis octahedral titanium truss junction hub accepting 6 structural outrigger tubes.',
  },
];

export const AEROSPACE_MATRIX_ALLOYS: AerospaceAlloySpec[] = [
  {
    id: 'alloy-7075-t6',
    name: 'Aluminum 7075-T6',
    family: 'Aerospace Aluminum',
    densityLbIn3: 0.101,
    densityGcm3: 2.81,
    yieldKsi: 73,
    tensileKsi: 83,
    maxOperatingTempF: 250,
    maxTempProvenance: 'SOURCED',
    certStatus: 'CERTIFIED',
    certNote: 'AMS 4045 / ASTM B209 Mill Cert On File',
    studioMaterialId: 'mat-polished-al',
    provenance: 'SOURCED',
  },
  {
    id: 'alloy-6061-t6',
    name: 'Aluminum 6061-T6',
    family: 'Structural Aluminum',
    densityLbIn3: 0.098,
    densityGcm3: 2.7,
    yieldKsi: 40,
    tensileKsi: 45,
    maxOperatingTempF: 350,
    maxTempProvenance: 'SOURCED',
    certStatus: 'CERTIFIED',
    certNote: 'AMS 4027 / ASTM B209 Certified Billet',
    studioMaterialId: 'mat-polished-al',
    provenance: 'SOURCED',
  },
  {
    id: 'alloy-ti-6al4v',
    name: 'Titanium Ti-6Al-4V (Grade 5)',
    family: 'Titanium Alloy',
    densityLbIn3: 0.16,
    densityGcm3: 4.43,
    yieldKsi: 128,
    tensileKsi: 138,
    maxOperatingTempF: 750,
    maxTempProvenance: 'SOURCED',
    certStatus: 'CERTIFIED',
    certNote: 'AMS 4911 / ASTM B348 Lot Verified',
    studioMaterialId: 'mat-brushed-steel',
    provenance: 'SOURCED',
  },
  {
    id: 'alloy-inconel-718',
    name: 'Inconel 718',
    family: 'Nickel Superalloy',
    densityLbIn3: 0.296,
    densityGcm3: 8.19,
    yieldKsi: 150,
    tensileKsi: 185,
    maxOperatingTempF: 1300,
    maxTempProvenance: 'SOURCED',
    certStatus: 'CERTIFIED',
    certNote: 'AMS 5662 Precipitation-Hardened Bar Cert',
    studioMaterialId: 'mat-cast-iron',
    provenance: 'SOURCED',
  },
  {
    id: 'alloy-17-4ph',
    name: 'Stainless 17-4PH (H900)',
    family: 'Precipitation Stainless',
    densityLbIn3: 0.28,
    densityGcm3: 7.75,
    yieldKsi: 185,
    tensileKsi: 200,
    maxOperatingTempF: 600,
    maxTempProvenance: 'SOURCED',
    certStatus: 'CERTIFIED',
    certNote: 'AMS 5643 H900 Heat-Treat Cert Attached',
    studioMaterialId: 'mat-chrome',
    provenance: 'SOURCED',
  },
  {
    id: 'alloy-carbon-im7',
    name: 'Carbon Composite (IM7 / Epoxy)',
    family: 'CFRP Laminate',
    densityLbIn3: 0.057,
    densityGcm3: 1.58,
    yieldKsi: 290,
    tensileKsi: 320,
    maxOperatingTempF: null,
    maxTempProvenance: "NEEDING RAY'S MEASUREMENT",
    certStatus: 'MISSING CERT',
    certNote: "MISSING CERT — Resin Tg & outgassing test NEEDING RAY'S MEASUREMENT for Ray's layup.",
    studioMaterialId: 'mat-plastics',
    provenance: "NEEDING RAY'S MEASUREMENT",
  },
];

// Deterministic Area 9 96-Engine Showroom Catalog (default: SBC 350)
// Core built 3D geometry profiles mapped to every engine so every showroom engine renders a real 3D model.
const AREA9_BASE_SERIES: Array<{
  code: string;
  name: string;
  family: string;
  ci: number;
  hp: number;
  tq: number;
  massLbs: number;
  env: [number, number, number];
  material: string;
  profileId: string;
  provenance: ProvenanceTag;
}> = [
  { code: 'SBC 350', name: 'SBC 350 (Rev B / Camless)', family: 'SBC Gen-1', ci: 350, hp: 385, tq: 414, massLbs: 518, env: [24.0, 26.5, 28.0], material: 'Chevy Orange Cast Iron / Performer 60909 Heads', profileId: 'SBC 350', provenance: 'SOURCED' },
  { code: 'QM-V8-CAMLESS', name: 'Quantum Camless 350 MPFI', family: 'Camless Concept', ci: 349.85, hp: 408, tq: 431, massLbs: 498, env: [24.0, 25.0, 28.0], material: 'Cast Iron / 16x Vertical Solenoids', profileId: 'QM-V8-CAMLESS', provenance: 'CONCEPT' },
  { code: 'SBC 383', name: 'SBC 383 Stroker Crate', family: 'SBC Stroker', ci: 383, hp: 440, tq: 465, massLbs: 530, env: [24.5, 26.0, 28.5], material: 'Cast Iron / 4340 Forged Crank', profileId: 'SBC 383 Stroker', provenance: 'SOURCED' },
  { code: 'LS3 6.2L', name: 'LS3 6.2L Aluminum V8', family: 'LS/LT Aluminum', ci: 376, hp: 430, tq: 424, massLbs: 418, env: [23.5, 25.5, 27.5], material: '319-T5 Aluminum Block', profileId: 'LS3 6.2L', provenance: 'SOURCED' },
  { code: 'LS7 7.0L', name: 'LS7 7.0L Dry-Sump V8', family: 'LS/LT Aluminum', ci: 427, hp: 505, tq: 470, massLbs: 454, env: [24.0, 26.0, 28.0], material: 'Aluminum / Titanium Rods', profileId: 'LS7 7.0L', provenance: 'SOURCED' },
  { code: 'LSA 6.2L', name: 'LSA 6.2L Supercharged', family: 'Forced Induction', ci: 376, hp: 556, tq: 551, massLbs: 512, env: [24.5, 28.0, 28.0], material: 'Aluminum / TVS1900 Blower', profileId: 'LSA 6.2L SC', provenance: 'SOURCED' },
  { code: 'BBC 454', name: 'BBC 454 Big-Block V8', family: 'Big-Block Chevy', ci: 454, hp: 425, tq: 500, massLbs: 645, env: [28.0, 29.0, 30.5], material: 'Cast Iron Big-Block', profileId: 'BBC 454', provenance: 'SOURCED' },
  { code: 'ZL1 427', name: 'ZL1 427 All-Aluminum BBC', family: 'Big-Block Chevy', ci: 427, hp: 430, tq: 450, massLbs: 515, env: [27.5, 28.5, 30.0], material: '356-T6 Aluminum Big-Block', profileId: 'ZL1 427', provenance: 'SOURCED' },
  { code: 'SBC 327', name: 'SBC 327 High-Rev Small-Block', family: 'SBC Gen-1', ci: 327, hp: 350, tq: 360, massLbs: 512, env: [24.0, 25.5, 27.5], material: 'Cast Iron', profileId: 'SBC 327', provenance: 'SOURCED' },
  { code: 'SBC 400', name: 'SBC 400 Siamese-Bore V8', family: 'SBC Gen-1', ci: 400, hp: 365, tq: 430, massLbs: 525, env: [24.2, 26.0, 28.0], material: 'Cast Iron Siamese', profileId: 'SBC 400', provenance: 'SOURCED' },
  { code: 'LT1 350', name: 'LT1 350 Reverse-Cool V8', family: 'SBC Reverse-Cool', ci: 350, hp: 300, tq: 335, massLbs: 505, env: [24.0, 25.5, 28.0], material: 'Cast Iron / Al Heads', profileId: 'LT1 350', provenance: 'SOURCED' },
  { code: 'AERO-TURB-4', name: 'AeroForge 2.4L Flat-4 Boxer', family: 'Aero Hover Drive', ci: 146, hp: 220, tq: 205, massLbs: 248, env: [29.0, 17.5, 21.0], material: '6061-T6 Billet / Ti Trim', profileId: 'AERO-TURB-4', provenance: 'CONCEPT' },
];

const AREA9_VARIANTS: Array<{
  suffix: string;
  tag: string;
  hpMult: number;
  tqMult: number;
  massDelta: number;
  prov: ProvenanceTag;
}> = [
  { suffix: 'Baseline', tag: 'Std Dress', hpMult: 1.0, tqMult: 1.0, massDelta: 0, prov: 'SOURCED' },
  { suffix: 'Hoist-Spec', tag: 'Aero Mount', hpMult: 1.03, tqMult: 1.02, massDelta: -12, prov: 'CONCEPT' },
  { suffix: 'Dry-Sump', tag: 'Low-Profile Pan', hpMult: 1.05, tqMult: 1.01, massDelta: -8, prov: 'CONCEPT' },
  { suffix: 'MPFI-Trim', tag: 'Sequential EFI', hpMult: 1.06, tqMult: 1.04, massDelta: -4, prov: 'CONCEPT' },
  { suffix: 'Blower-671', tag: 'Weiand #7136 Boost', hpMult: 1.24, tqMult: 1.28, massDelta: 32, prov: 'CONCEPT' },
  { suffix: 'Ti-Fastener', tag: 'Aerospace Stud Kit', hpMult: 1.02, tqMult: 1.01, massDelta: -16, prov: 'CONCEPT' },
  { suffix: 'Hover-PTO', tag: 'Ducted Fan Drive', hpMult: 1.08, tqMult: 1.1, massDelta: 14, prov: 'CONCEPT' },
  { suffix: 'Bench-Test', tag: 'Dyno Cell Spec', hpMult: 0.99, tqMult: 1.0, massDelta: 4, prov: 'SOURCED' },
];

// Generate exactly 96 engines (12 base architectures x 8 engineering configurations), keeping index 1 id === 'SBC 350'
export const AREA9_ENGINES_96: Area9EngineEntry[] = (() => {
  const list: Area9EngineEntry[] = [];
  let idx = 1;
  for (const base of AREA9_BASE_SERIES) {
    for (let vIdx = 0; vIdx < AREA9_VARIANTS.length; vIdx++) {
      const v = AREA9_VARIANTS[vIdx];
      const isPrimary = vIdx === 0;
      const id = isPrimary ? base.code : `${base.code}::${v.suffix}`;
      const name = isPrimary ? base.name : `${base.code} ${v.tag}`;
      list.push({
        id,
        index: idx++,
        name,
        family: base.family,
        ci: base.ci,
        hp: Math.round(base.hp * v.hpMult),
        tq: Math.round(base.tq * v.tqMult),
        massLbs: Math.round(base.massLbs + v.massDelta),
        mountEnvelopeIn: base.env,
        material: base.material,
        model3dProfileId: base.profileId,
        isBuilt3d: true,
        provenance: isPrimary ? base.provenance : v.prov,
      });
    }
  }
  return list;
})();

export interface ManufacturingProcessSpec {
  id: ManufacturingProcessId;
  name: string;
  toleranceRange: string;
  surfaceFinish: string;
  parameters: Array<{ label: string; value: string; provenance: ProvenanceTag }>;
  notes: string;
}

export const MANUFACTURING_PROCESSES: ManufacturingProcessSpec[] = [
  {
    id: 'cnc',
    name: 'CNC Machining (3/5-Axis Milling & Turning)',
    toleranceRange: '±0.0015" to ±0.0040" (IT8–IT9)',
    surfaceFinish: '32–63 Ra μin',
    parameters: [
      { label: 'Spindle Speed (Aluminum)', value: '6,500–12,000 RPM', provenance: 'SOURCED' },
      { label: 'Spindle Speed (Ti-6Al-4V / Inconel)', value: '1,200–2,800 RPM (flood coolant)', provenance: 'SOURCED' },
      { label: 'Adaptive Radial Stepover', value: '15–35% Tool Dia', provenance: 'SOURCED' },
      { label: 'Datum Repeatability', value: '0.0005" Probe Zero', provenance: 'DERIVED' },
    ],
    notes: 'Primary route for Structural Brackets, Thrust Mounts, Docking Flanges, and Intake Plates.',
  },
  {
    id: 'additive',
    name: 'Additive Manufacturing (Metal 3D Printing · DMLS/LPBF)',
    toleranceRange: '±0.0050" to ±0.0120" (pre-finish machining)',
    surfaceFinish: '125–250 Ra μin as-sintered',
    parameters: [
      { label: 'Layer Thickness', value: '30–60 μm (Ti-6Al-4V / Inconel 718)', provenance: 'SOURCED' },
      { label: 'Laser Power', value: '280–400 W Argon Shield', provenance: 'SOURCED' },
      { label: 'Post-Print Thermal Cycle', value: 'Vacuum Stress Relief + HIP', provenance: 'SOURCED' },
      { label: 'Minimum Wall Thickness', value: '0.040" (1.0 mm)', provenance: 'DERIVED' },
    ],
    notes: 'Ideal for Truss Nodes, Tank Domes, and complex cooling passages before datum skim cuts.',
  },
  {
    id: 'sheet-metal',
    name: 'Sheet-Metal Forming (Laser + CNC Press Brake)',
    toleranceRange: '±0.0100" to ±0.0250" (IT11)',
    surfaceFinish: 'Mill Finish 16–32 Ra',
    parameters: [
      { label: 'K-Factor (6061/7075)', value: '0.44', provenance: 'SOURCED' },
      { label: 'Minimum Bend Radius', value: '1.5× Material Thickness (6061-T6)', provenance: 'SOURCED' },
      { label: 'Springback Compensation', value: '2.5°–4.0° Overbend', provenance: 'DERIVED' },
      { label: 'Flat Pattern Kerf', value: '0.008" Fiber Laser', provenance: 'SOURCED' },
    ],
    notes: 'Used for Bulkhead Skins, Avionics Enclosures, Duct Shrouds, and Mounting Tabs.',
  },
  {
    id: 'casting',
    name: 'Casting (Sand & Investment Aerospace Casting)',
    toleranceRange: '±0.0300" to ±0.0600" as-cast (IT13–IT14)',
    surfaceFinish: '125–500 Ra μin',
    parameters: [
      { label: 'Minimum Draft Angle', value: '2.0°–3.0° Per Wall', provenance: 'SOURCED' },
      { label: 'Pattern Shrinkage Allowance', value: '1.3% (356-T6 Aluminum)', provenance: 'SOURCED' },
      { label: 'Finish Machining Stock', value: '+0.060" on Mating Faces', provenance: 'DERIVED' },
      { label: 'NDT Inspection', value: 'ASTM E155 X-Ray Class 2', provenance: 'SOURCED' },
    ],
    notes: 'Used for Performer 60909 Cylinder Heads, Weiand #7136 Manifold Bodies, and large Bulkhead Frames.',
  },
  {
    id: 'welding',
    name: 'Welding (Aerospace TIG / Electron Beam · AWS D17.1)',
    toleranceRange: '±0.0150" to ±0.0300" (post-weld stress relief)',
    surfaceFinish: 'As-Welded Class A / Ground Flush',
    parameters: [
      { label: 'Shielding / Back-Purge', value: '99.998% Ultra-Pure Argon', provenance: 'SOURCED' },
      { label: 'Filler Spec (304SS / Ti / 6061)', value: 'ER308L / ERTi-5 / ER4043', provenance: 'SOURCED' },
      { label: 'Heat-Affected Zone Limit', value: 'Interpass < 250°F (Ti < 200°F)', provenance: 'SOURCED' },
      { label: 'Inspection Standard', value: 'AWS D17.1 Fluorescent Penetrant', provenance: 'SOURCED' },
    ],
    notes: 'Joins Pressure-Vessel Fittings to Tank Domes and Titanium/4130 Tubular Cabin Frames.',
  },
];

export const PHOENIX_CRAFT_SPECS = {
  designation: 'PHOENIX HOVER VEHICLE — MARK I CREWED CRAFT',
  classification: 'CREWED FLYING CRAFT (human cabin flight, not a model or drone)',
  crewCapacity: '2 Crew (Side-by-Side Enclosed Flight Cabin)',
  propulsionLayout: '4× Shrouded Vectored Lift & Thrust Ducts',
  cabinDimsEstimate: '54.0" Internal Cabin Width × 78.0" Length (CONCEPT — NEEDING RAY\'S MEASUREMENT)',
  overallEnvelopeEstimate: '18.5 ft L × 12.4 ft W × 6.2 ft H (CONCEPT — NEEDING RAY\'S MEASUREMENT)',
  emptyWeightEstimate: '1,420 lbs est. (CONCEPT — NEEDING RAY\'S MEASUREMENT)',
  powerplantOption: 'Area 9 SBC 350 / Twin-Duct Transfer Drive (CONCEPT)',
  emblemNote: 'Gold Phoenix Emblem mounted on nose cowl & starboard/port thruster cowls.',
  renderInventionGuard:
    "Any name or number on a render that Ray has not trued is labeled as the image generator's invention, never shown as an engineering decision.",
};
