import {
  SECTION_IDS,
  type SectionId,
  unmappedSpec,
  verifiedSpec,
} from '../core/invariants';
import type { MatrixPartNode } from './zipClusterEngine';
import { ENGINE_PARTS, RAYS_VERIFIED_BASELINE } from '../data/sbc350Data';
import { SPACE_PART_TEMPLATES } from '../data/aerospaceData';
import { AUTO_PARTS_KNOWLEDGE } from '../data/autoPartsKnowledge';

const LBS_TO_KG = 0.45359237;

function lbsToKg(lbs: number): number {
  return Number((lbs * LBS_TO_KG).toFixed(2));
}

/**
 * Maps existing 14-section PolyForge 3D + Aerospace Studio records into MatrixPartNode[].
 * Unverified shop measurements and missing material certs are preserved honestly as unmappedSpec(...).
 */
export function build14SectionMatrixNodes(): MatrixPartNode[] {
  const blockPart = ENGINE_PARTS.find((p) => p.id === 'block');
  const headPart = ENGINE_PARTS.find((p) => p.id === 'camless-heads');
  const intakePart = ENGINE_PARTS.find((p) => p.id === 'intake');
  const headerPart = ENGINE_PARTS.find((p) => p.id === 'headers');
  const pulleyPart = ENGINE_PARTS.find((p) => p.id === 'pulleys');
  const radPart = ENGINE_PARTS.find((p) => p.id === 'radiator');
  const starterPart = ENGINE_PARTS.find((p) => p.id === 'starter');
  const fanPart = ENGINE_PARTS.find((p) => p.id === 'fan');

  const crankKnowledge = AUTO_PARTS_KNOWLEDGE.find((p) => p.id === 'part-eng-forged-crank-350');
  const pistonKnowledge = AUTO_PARTS_KNOWLEDGE.find((p) => p.id === 'part-eng-forged-piston-4000');
  const rodKnowledge = AUTO_PARTS_KNOWLEDGE.find((p) => p.id === 'part-eng-hbeam-rod-5700');

  const heatShieldSpace = SPACE_PART_TEMPLATES.find((t) => t.id === 'heat-shield-tile');
  const dockingFlangeSpace = SPACE_PART_TEMPLATES.find((t) => t.id === 'docking-flange');

  return [
    // 01_BLOCK_SHORT_ASSEMBLY
    {
      partId: blockPart?.partNumber ?? 'GM-3970010-B',
      name: blockPart?.name ?? 'Engine Block (Chevy Orange 90° V8)',
      section: '01_BLOCK_SHORT_ASSEMBLY',
      clusterKey: 'short-block.casting',
      massKg: verifiedSpec(
        'sec01.block.mass',
        'Block Mass',
        lbsToKg(blockPart?.massLbs ?? 162.4),
        'kg',
        'SBC 350 Rev B Bill of Materials',
        '01_BLOCK_SHORT_ASSEMBLY',
      ),
      primaryDim: verifiedSpec(
        'sec01.block.bore',
        'Cylinder Bore',
        RAYS_VERIFIED_BASELINE.boreIn,
        'in',
        "Ray's Verified Baseline (SOURCED)",
        '01_BLOCK_SHORT_ASSEMBLY',
      ),
      material: verifiedSpec(
        'sec01.block.mat',
        'Block Alloy',
        'Class 30 Grey Cast Iron',
        'grade',
        'GM-3970010-B Spec',
        '01_BLOCK_SHORT_ASSEMBLY',
      ),
    },
    {
      partId: 'QF-BR-350-B',
      name: 'Cylinder Bore Sleeve Inspection Gauge',
      section: '01_BLOCK_SHORT_ASSEMBLY',
      clusterKey: 'short-block.bore-check',
      massKg: verifiedSpec(
        'sec01.boregauge.mass',
        'Gauge Mass',
        lbsToKg(1.15),
        'kg',
        'Parts Matrix Ref',
        '01_BLOCK_SHORT_ASSEMBLY',
      ),
      primaryDim: unmappedSpec<number>(
        'sec01.boregauge.dim',
        'Measured Bore Diameter',
        'in',
        '01_BLOCK_SHORT_ASSEMBLY',
        'MEASUREMENT NEEDED — bore gauge check at top, mid, and skirt pending',
      ),
      material: verifiedSpec(
        'sec01.boregauge.mat',
        'Sleeve Material',
        'Cast-Iron Cylinder Sleeve',
        'grade',
        'Parts Matrix Ref',
        '01_BLOCK_SHORT_ASSEMBLY',
      ),
    },

    // 02_CRANK_RODS_PISTONS
    {
      partId: crankKnowledge?.partNumber ?? '4340-SBC-3480',
      name: crankKnowledge?.name ?? '4340 Forged Crankshaft (3.480" Stroke)',
      section: '02_CRANK_RODS_PISTONS',
      clusterKey: 'rotating.crankshaft',
      massKg: verifiedSpec(
        'sec02.crank.mass',
        'Crankshaft Mass',
        lbsToKg(crankKnowledge?.weightLbs ?? 51.5),
        'kg',
        'Auto Parts Knowledge Base (SOURCED)',
        '02_CRANK_RODS_PISTONS',
      ),
      primaryDim: verifiedSpec(
        'sec02.crank.stroke',
        'Crankshaft Stroke',
        RAYS_VERIFIED_BASELINE.strokeIn,
        'in',
        "Ray's Verified Baseline (SOURCED)",
        '02_CRANK_RODS_PISTONS',
      ),
      material: verifiedSpec(
        'sec02.crank.mat',
        'Crank Material',
        '4340 Chromoly Steel Forging',
        'grade',
        'Auto Parts Knowledge Base',
        '02_CRANK_RODS_PISTONS',
      ),
    },
    {
      partId: pistonKnowledge?.partNumber ?? '4032-FLT-4000',
      name: pistonKnowledge?.name ?? '4032-T6 Forged Flat-Top Piston',
      section: '02_CRANK_RODS_PISTONS',
      clusterKey: 'rotating.pistons',
      massKg: verifiedSpec(
        'sec02.piston.mass',
        'Piston Unit Mass',
        lbsToKg(pistonKnowledge?.weightLbs ?? 1.12),
        'kg',
        'Auto Parts Knowledge Base (SOURCED)',
        '02_CRANK_RODS_PISTONS',
      ),
      primaryDim: verifiedSpec(
        'sec02.piston.skirt',
        'Finished Skirt Diameter',
        3.9965,
        'in',
        '4.000" Bore Fit Spec (SOURCED)',
        '02_CRANK_RODS_PISTONS',
      ),
      material: verifiedSpec(
        'sec02.piston.mat',
        'Piston Alloy',
        '4032-T6 Forged Aluminum',
        'grade',
        'Auto Parts Knowledge Base',
        '02_CRANK_RODS_PISTONS',
      ),
    },
    {
      partId: rodKnowledge?.partNumber ?? '4340-HB-5700',
      name: rodKnowledge?.name ?? '5.700" H-Beam Forged Connecting Rod',
      section: '02_CRANK_RODS_PISTONS',
      clusterKey: 'rotating.rods',
      massKg: verifiedSpec(
        'sec02.rod.mass',
        'Rod Mass',
        lbsToKg(rodKnowledge?.weightLbs ?? 1.34),
        'kg',
        'Auto Parts Knowledge Base',
        '02_CRANK_RODS_PISTONS',
      ),
      primaryDim: unmappedSpec<number>(
        'sec02.rod.boltStretch',
        'ARP Rod Bolt Stretch Check',
        'in',
        '02_CRANK_RODS_PISTONS',
        'Requires micrometer bolt-stretch measurement before final torque',
      ),
      material: verifiedSpec(
        'sec02.rod.mat',
        'Rod Alloy',
        '4340 Chromoly Steel Shot-Peened',
        'grade',
        'Auto Parts Knowledge Base',
        '02_CRANK_RODS_PISTONS',
      ),
    },

    // 03_CYLINDER_HEADS
    {
      partId: headPart?.partNumber ?? 'Performer 60909',
      name: headPart?.name ?? 'Camless Solenoid Heads (16× Vertical)',
      section: '03_CYLINDER_HEADS',
      clusterKey: 'topend.heads',
      massKg: verifiedSpec(
        'sec03.heads.mass',
        'Cylinder Head Pair Mass',
        lbsToKg(headPart?.massLbs ?? 44.0),
        'kg',
        'Edelbrock Performer 60909 Spec',
        '03_CYLINDER_HEADS',
      ),
      primaryDim: verifiedSpec(
        'sec03.heads.length',
        'Head Casting Length',
        19.685,
        'in',
        '500 mm Performer 60909 Spec (SOURCED)',
        '03_CYLINDER_HEADS',
      ),
      material: verifiedSpec(
        'sec03.heads.mat',
        'Head Alloy',
        '356-T6 Cast Aluminum',
        'grade',
        'Certified AMS 4217',
        '03_CYLINDER_HEADS',
      ),
    },
    {
      partId: 'CAL-TDC-HEIGHT',
      name: 'Cylinder Head TDC Height & Chamber Audit',
      section: '03_CYLINDER_HEADS',
      clusterKey: 'topend.tdc-audit',
      massKg: verifiedSpec(
        'sec03.tdc.mass',
        'Head Gasket Stack Mass',
        lbsToKg(1.75),
        'kg',
        'QF-HG-350-A Ref',
        '03_CYLINDER_HEADS',
      ),
      primaryDim: unmappedSpec<number>(
        'sec03.tdc.height',
        'TDC Height',
        'in',
        '03_CYLINDER_HEADS',
        'TDC HEIGHT UNMEASURED in Calibrate Tab',
      ),
      material: verifiedSpec(
        'sec03.tdc.mat',
        'MLS Gasket Material',
        '301 Full-Hard Stainless Steel / Viton',
        'grade',
        'Certified MAT-06',
        '03_CYLINDER_HEADS',
      ),
    },

    // 04_VALVETRAIN_CAM
    {
      partId: 'VALVE-SOL-16X',
      name: '16× Vertical Solenoids & 23° Valve Train (E-I-I-E)',
      section: '04_VALVETRAIN_CAM',
      clusterKey: 'valvetrain.solenoids',
      massKg: verifiedSpec(
        'sec04.sol.mass',
        'Solenoid Valvetrain Mass',
        4.2,
        'kg',
        'Camless Head Assembly Spec',
        '04_VALVETRAIN_CAM',
      ),
      primaryDim: verifiedSpec(
        'sec04.sol.intakeDia',
        'Intake Valve Head Diameter',
        1.94,
        'in',
        'Performer 60909 Valve Spec (SOURCED)',
        '04_VALVETRAIN_CAM',
      ),
      material: verifiedSpec(
        'sec04.sol.mat',
        'Spring / Valve Alloy',
        'Chrome-Silicon Springs / 21-4N Stainless',
        'grade',
        'Valvetrain Spec',
        '04_VALVETRAIN_CAM',
      ),
    },

    // 05_INDUCTION_FUEL
    {
      partId: intakePart?.partNumber ?? 'Weiand #7136',
      name: intakePart?.name ?? 'Weiand 6-71 Blower Manifold (#7136)',
      section: '05_INDUCTION_FUEL',
      clusterKey: 'induction.manifold',
      massKg: verifiedSpec(
        'sec05.intake.mass',
        'Manifold Mass',
        lbsToKg(intakePart?.massLbs ?? 28.4),
        'kg',
        'Weiand #7136 Spec',
        '05_INDUCTION_FUEL',
      ),
      primaryDim: unmappedSpec<number>(
        'sec05.intake.stackCheck',
        'Manifold Port Spacing & Δ0.0508" Stack Audit',
        'in',
        '05_INDUCTION_FUEL',
        "12.7125\" stack vs 12.763277\" apex (Δ0.0508\") — NEEDING RAY'S MEASUREMENT",
      ),
      material: verifiedSpec(
        'sec05.intake.mat',
        'Manifold Alloy',
        '356-T6 Cast Aluminum',
        'grade',
        'Weiand #7136 Spec',
        '05_INDUCTION_FUEL',
      ),
    },
    {
      partId: 'QF-IG-350-C',
      name: 'SBC Intake Gasket (#7201 Port Profile)',
      section: '05_INDUCTION_FUEL',
      clusterKey: 'induction.gasket',
      massKg: verifiedSpec(
        'sec05.gasket.mass',
        'Intake Gasket Mass',
        lbsToKg(0.42),
        'kg',
        'Drawings BOM Ref',
        '05_INDUCTION_FUEL',
      ),
      primaryDim: verifiedSpec(
        'sec05.gasket.port',
        'Port Height (#7201)',
        2.09,
        'in',
        'Fel-Pro / #7201 Port Spec (SOURCED)',
        '05_INDUCTION_FUEL',
      ),
      material: unmappedSpec<string>(
        'sec05.gasket.mat',
        'Aramid Fiber Composite Cert',
        'cert',
        '05_INDUCTION_FUEL',
        'MISSING CERT flagged in Materials Matrix (MAT-08)',
      ),
    },

    // 06_EXHAUST_HEADERS
    {
      partId: headerPart?.partNumber ?? 'QF-HDR-1625',
      name: headerPart?.name ?? 'Tubular Exhaust Headers (4-1)',
      section: '06_EXHAUST_HEADERS',
      clusterKey: 'exhaust.headers',
      massKg: verifiedSpec(
        'sec06.headers.mass',
        'Headers Pair Mass',
        lbsToKg(headerPart?.massLbs ?? 26.8),
        'kg',
        'SBC 350 Rev B BOM',
        '06_EXHAUST_HEADERS',
      ),
      primaryDim: verifiedSpec(
        'sec06.headers.od',
        'Primary Tube OD',
        1.625,
        'in',
        'SHT-05 Header Flange Drawing (SOURCED)',
        '06_EXHAUST_HEADERS',
      ),
      material: verifiedSpec(
        'sec06.headers.mat',
        'Header Alloy',
        '304 Stainless Steel (Certified)',
        'grade',
        'AWS D17.1 / ASTM A240',
        '06_EXHAUST_HEADERS',
      ),
    },

    // 07_COOLING_THERMAL
    {
      partId: radPart?.partNumber ?? 'QF-RAD-350-AL',
      name: radPart?.name ?? 'Finned Aluminum Radiator & Hoses',
      section: '07_COOLING_THERMAL',
      clusterKey: 'cooling.radiator',
      massKg: verifiedSpec(
        'sec07.rad.mass',
        'Radiator Mass',
        lbsToKg(radPart?.massLbs ?? 12.8),
        'kg',
        'SBC 350 Cooling BOM',
        '07_COOLING_THERMAL',
      ),
      primaryDim: verifiedSpec(
        'sec07.rad.width',
        'Core Width',
        24.5,
        'in',
        'Radiator Spec Sheet (SOURCED)',
        '07_COOLING_THERMAL',
      ),
      material: verifiedSpec(
        'sec07.rad.mat',
        'Radiator Alloy',
        'Louvered 3003 Aluminum Core',
        'grade',
        'ASTM B209',
        '07_COOLING_THERMAL',
      ),
    },
    {
      partId: fanPart?.partNumber ?? 'QF-FAN-175',
      name: fanPart?.name ?? 'Cooling Fan (6-Blade)',
      section: '07_COOLING_THERMAL',
      clusterKey: 'cooling.fan',
      massKg: verifiedSpec(
        'sec07.fan.mass',
        'Cooling Fan Mass',
        lbsToKg(fanPart?.massLbs ?? 4.1),
        'kg',
        'SBC 350 Cooling BOM',
        '07_COOLING_THERMAL',
      ),
      primaryDim: verifiedSpec(
        'sec07.fan.dia',
        'Swept Fan Diameter',
        17.5,
        'in',
        'SHT-07 FEAD Spec',
        '07_COOLING_THERMAL',
      ),
      material: unmappedSpec<string>(
        'sec07.fan.mat',
        'Glass-Filled Nylon PA66-GF30 Cert',
        'cert',
        '07_COOLING_THERMAL',
        'MISSING CERT flagged in Materials Matrix (MAT-12)',
      ),
    },

    // 08_LUBRICATION_OILING
    {
      partId: 'OIL-SUMP-HV350',
      name: 'High-Volume Oil Pump & Baffled Sump Pan',
      section: '08_LUBRICATION_OILING',
      clusterKey: 'oiling.sump',
      massKg: verifiedSpec(
        'sec08.oil.mass',
        'Oiling Assembly Mass',
        3.4,
        'kg',
        'Engine Lubrication BOM',
        '08_LUBRICATION_OILING',
      ),
      primaryDim: verifiedSpec(
        'sec08.oil.clearance',
        'Static Sump Ground Clearance',
        4.4,
        'in',
        'Aero Matrix Criteria ac-6 (SOURCED)',
        '08_LUBRICATION_OILING',
      ),
      material: verifiedSpec(
        'sec08.oil.mat',
        'Pump & Pan Material',
        'Cast Iron Pump / Stamped 1010 Steel Sump',
        'grade',
        'Lubrication Spec',
        '08_LUBRICATION_OILING',
      ),
    },

    // 09_IGNITION_ELECTRONICS
    {
      partId: 'ECU-SOL-HARNESS',
      name: 'Camless Solenoid ECU Driver & Waterproof Loom',
      section: '09_IGNITION_ELECTRONICS',
      clusterKey: 'electronics.ecu',
      massKg: verifiedSpec(
        'sec09.ecu.mass',
        'ECU & Harness Mass',
        2.8,
        'kg',
        'Ignition & Solenoid Spec',
        '09_IGNITION_ELECTRONICS',
      ),
      primaryDim: verifiedSpec(
        'sec09.ecu.fuelPsi',
        'Nominal Rail Fuel Pressure',
        45.0,
        'psi',
        'Default Tune Baseline (SOURCED)',
        '09_IGNITION_ELECTRONICS',
      ),
      material: verifiedSpec(
        'sec09.ecu.mat',
        'Enclosure & Loom',
        '6061-T6 Anodized Housing / TXL Copper',
        'grade',
        'SAE J1128',
        '09_IGNITION_ELECTRONICS',
      ),
    },

    // 10_ACCESSORY_DRIVE
    {
      partId: pulleyPart?.partNumber ?? 'QF-FEAD-350',
      name: pulleyPart?.name ?? 'Front Drive, 0.5× Cam Sprocket & Alternator',
      section: '10_ACCESSORY_DRIVE',
      clusterKey: 'fead.pulleys',
      massKg: verifiedSpec(
        'sec10.fead.mass',
        'FEAD Assembly Mass',
        lbsToKg(pulleyPart?.massLbs ?? 14.5),
        'kg',
        'FEAD BOM (SOURCED)',
        '10_ACCESSORY_DRIVE',
      ),
      primaryDim: verifiedSpec(
        'sec10.fead.damper',
        'Harmonic Damper Diameter',
        6.75,
        'in',
        'SHT-06 Crankshaft Snout Drawing',
        '10_ACCESSORY_DRIVE',
      ),
      material: verifiedSpec(
        'sec10.fead.mat',
        'FEAD Alloy',
        '6061-T6 Billet Aluminum / Machined Steel',
        'grade',
        'Certified MAT-03',
        '10_ACCESSORY_DRIVE',
      ),
    },

    // 11_DYNO_PERFORMANCE
    {
      partId: 'SBC-350-DYNO-385',
      name: 'SBC 350 Locked Dyno Baseline (385 hp / 414 lb-ft)',
      section: '11_DYNO_PERFORMANCE',
      clusterKey: 'dyno.baseline',
      massKg: verifiedSpec(
        'sec11.dyno.mass',
        'Dressed Engine Mass',
        lbsToKg(518.4),
        'kg',
        'Aero Criteria ac-4 Dressed Weight',
        '11_DYNO_PERFORMANCE',
      ),
      primaryDim: verifiedSpec(
        'sec11.dyno.hp',
        'Locked Peak Horsepower',
        385,
        'hp',
        'Verified Baseline Lock (SBC 350)',
        '11_DYNO_PERFORMANCE',
      ),
      material: verifiedSpec(
        'sec11.dyno.mat',
        'Dyno Spec Anchor',
        'SAE J1349 Corrected Baseline',
        'std',
        'SBC 350 Dyno Sheet v1',
        '11_DYNO_PERFORMANCE',
      ),
    },

    // 12_TWIN_TELEMETRY
    {
      partId: 'TWIN-TELEM-NODE',
      name: 'Living Blueprint Twin Telemetry Sensor Bus',
      section: '12_TWIN_TELEMETRY',
      clusterKey: 'twin.telemetry',
      massKg: verifiedSpec(
        'sec12.twin.mass',
        'Sensor Harness Mass',
        0.95,
        'kg',
        'Twin Telemetry Package',
        '12_TWIN_TELEMETRY',
      ),
      primaryDim: verifiedSpec(
        'sec12.twin.rpm',
        'Nominal Cruise Twin RPM',
        2800,
        'rpm',
        'BASELINE_TWIN_PARAMS (Reduced-Order Model)',
        '12_TWIN_TELEMETRY',
      ),
      material: verifiedSpec(
        'sec12.twin.mat',
        'Sensor Spec',
        'K-Type EGT / Piezo Knock / Hall Crank',
        'grade',
        'Telemetry BOM',
        '12_TWIN_TELEMETRY',
      ),
    },

    // 13_FORGE_INGESTION
    {
      partId: 'QF-FLG-7136',
      name: 'PolyForge Isolated Billet Flange Plate (Tab 13)',
      section: '13_FORGE_INGESTION',
      clusterKey: 'forge.flange',
      massKg: verifiedSpec(
        'sec13.flange.mass',
        'Flange Plate Mass',
        lbsToKg(0.71),
        'kg',
        'Parametric CAD Kernel Volume',
        '13_FORGE_INGESTION',
      ),
      primaryDim: verifiedSpec(
        'sec13.flange.width',
        'Flange Width',
        6.25,
        'in',
        'PolyForge Modeler Parameter',
        '13_FORGE_INGESTION',
      ),
      material: verifiedSpec(
        'sec13.flange.mat',
        'Flange Alloy',
        '6061-T6 Billet Aluminum',
        'grade',
        'Certified MAT-03',
        '13_FORGE_INGESTION',
      ),
    },
    {
      partId: heatShieldSpace?.partNumber ?? 'QA-TPS-601',
      name: heatShieldSpace?.name ?? 'Heat-Shield Tile (Space Part)',
      section: '13_FORGE_INGESTION',
      clusterKey: 'forge.space-part',
      massKg: verifiedSpec(
        'sec13.tps.mass',
        'Heat-Shield Tile Mass',
        1.4,
        'kg',
        'Aerospace Data Template',
        '13_FORGE_INGESTION',
      ),
      primaryDim: unmappedSpec<number>(
        'sec13.tps.plumeClearance',
        'Exhaust Plume Edge Clearance',
        'in',
        '13_FORGE_INGESTION',
        "NEEDING RAY'S MEASUREMENT — Aerospace Space Part QA-TPS-601",
      ),
      material: verifiedSpec(
        'sec13.tps.mat',
        'Superalloy',
        'Inconel 718',
        'grade',
        'AMS 5662',
        '13_FORGE_INGESTION',
      ),
    },

    // 14_CAM_SHOP_RELEASE
    {
      partId: starterPart?.partNumber ?? 'QF-STR-168T',
      name: 'Bellhousing Mount & 168-Tooth Starter Interface',
      section: '14_CAM_SHOP_RELEASE',
      clusterKey: 'release.bellhousing',
      massKg: verifiedSpec(
        'sec14.starter.mass',
        'Starter Unit Mass',
        lbsToKg(starterPart?.massLbs ?? 9.6),
        'kg',
        'SHT-08 Bellhousing BOM',
        '14_CAM_SHOP_RELEASE',
      ),
      primaryDim: verifiedSpec(
        'sec14.starter.clearance',
        'Pinion Clearance Nominal',
        0.035,
        'in',
        'SHT-08 Spec (0.025"-0.045")',
        '14_CAM_SHOP_RELEASE',
      ),
      material: verifiedSpec(
        'sec14.starter.mat',
        'Housing Alloy',
        'Cast Iron / Brushed Al Solenoid',
        'grade',
        'QF-STR-168T Spec',
        '14_CAM_SHOP_RELEASE',
      ),
    },
    {
      partId: dockingFlangeSpace?.partNumber ?? 'QA-DCK-510',
      name: dockingFlangeSpace?.name ?? 'Docking Flange (Tab 14 Isolated Part)',
      section: '14_CAM_SHOP_RELEASE',
      clusterKey: 'release.space-flange',
      massKg: verifiedSpec(
        'sec14.docking.mass',
        'Docking Flange Mass',
        3.8,
        'kg',
        'Aerospace Space Part Template',
        '14_CAM_SHOP_RELEASE',
      ),
      primaryDim: verifiedSpec(
        'sec14.docking.width',
        'Collar Outer Width',
        dockingFlangeSpace?.widthIn ?? 8.5,
        'in',
        'QA-DCK-510 Template Spec',
        '14_CAM_SHOP_RELEASE',
      ),
      material: verifiedSpec(
        'sec14.docking.mat',
        'Flange Alloy',
        '17-4PH (H900) Precipitation Stainless',
        'grade',
        'AMS 5643 Certified',
        '14_CAM_SHOP_RELEASE',
      ),
    },
  ];
}

export function countPopulatedSections(nodes: MatrixPartNode[]): Set<SectionId> {
  const present = new Set<SectionId>();
  for (const n of nodes) {
    if (SECTION_IDS.includes(n.section)) {
      present.add(n.section);
    }
  }
  return present;
}
