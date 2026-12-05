import { ProvenanceTag } from './sbc350Data';

export interface CatalogVehicleEntry {
  id: string;
  index: number;
  year: number;
  make: string;
  model: string;
  region: 'North America' | 'Europe' | 'Asia-Pacific';
  category:
    | 'Veteran / Brass'
    | 'Classic / Hot Rod'
    | 'Muscle / Pony'
    | 'Truck / 4x4'
    | 'Modern Performance'
    | 'Aerospace / Track';
  engine: string;
  engineFamily: string;
  displacementCi: number;
  hp: number;
  torqueLbFt: number;
  transmissionPairing: string;
  supplier: string;
  partCount: number;
  provenance: ProvenanceTag;
  load3dEngineId?: string;
}

export const CATALOG_VEHICLES_42: CatalogVehicleEntry[] = [
  { id: 'veh-01', index: 1, year: 1908, make: 'Ford', model: 'Model T Touring', region: 'North America', category: 'Veteran / Brass', engine: '2.9L L-Head Inline-4', engineFamily: 'Ford Model T I4', displacementCi: 176.7, hp: 20, torqueLbFt: 83, transmissionPairing: '2-Speed Planetary Band', supplier: 'Ford Dearborn Heritage', partCount: 142, provenance: 'SOURCED' },
  { id: 'veh-02', index: 2, year: 1914, make: 'Cadillac', model: 'Type 51 Roadster', region: 'North America', category: 'Veteran / Brass', engine: '314 ci L-Head V8', engineFamily: 'Cadillac Early V8', displacementCi: 314.0, hp: 70, torqueLbFt: 165, transmissionPairing: '3-Speed Sliding Gear', supplier: 'Cadillac Detroit Works', partCount: 186, provenance: 'SOURCED' },
  { id: 'veh-03', index: 3, year: 1923, make: 'Duesenberg', model: 'Model A Phaeton', region: 'North America', category: 'Veteran / Brass', engine: '260 ci SOHC Straight-8', engineFamily: 'Duesenberg Inline-8', displacementCi: 260.0, hp: 88, torqueLbFt: 178, transmissionPairing: '3-Speed Manual', supplier: 'Indianapolis Vintage Coach', partCount: 214, provenance: 'SOURCED' },
  { id: 'veh-04', index: 4, year: 1929, make: 'Ford', model: 'Model A Coupe', region: 'North America', category: 'Classic / Hot Rod', engine: '200.5 ci L-Head I4', engineFamily: 'Ford Model A I4', displacementCi: 200.5, hp: 40, torqueLbFt: 128, transmissionPairing: '3-Speed Unsynchronized', supplier: 'Ray Ironworks Vintage Ref', partCount: 198, provenance: 'SOURCED' },
  { id: 'veh-05', index: 5, year: 1932, make: 'Ford', model: "Deuce Roadster (Ray's SBC Swap)", region: 'North America', category: 'Classic / Hot Rod', engine: 'SBC 350 Camless + Weiand 6-71', engineFamily: 'Chevy Small-Block Gen I', displacementCi: 349.85, hp: 385, torqueLbFt: 414, transmissionPairing: 'TH350', supplier: 'Ray Ironworks / Weiand #7136', partCount: 312, provenance: 'SOURCED', load3dEngineId: 'SBC 350' },
  { id: 'veh-06', index: 6, year: 1936, make: 'Cord', model: '810 Westchester', region: 'North America', category: 'Classic / Hot Rod', engine: '288.6 ci Lycoming V8', engineFamily: 'Lycoming 90° V8', displacementCi: 288.6, hp: 125, torqueLbFt: 220, transmissionPairing: '4-Speed Pre-Selector FWD', supplier: 'Auburn Cord Spares', partCount: 245, provenance: 'SOURCED' },
  { id: 'veh-07', index: 7, year: 1940, make: 'Ford', model: 'Deluxe Coupe Hot Rod', region: 'North America', category: 'Classic / Hot Rod', engine: 'SBC 350 MPFI Camless (Provisional)', engineFamily: 'Chevy Small-Block Gen I', displacementCi: 349.85, hp: 408, torqueLbFt: 431, transmissionPairing: 'TH400 Billet', supplier: 'Performer 60909 / Quantum Lab', partCount: 318, provenance: 'CONCEPT', load3dEngineId: 'QM-V8-CAMLESS' },
  { id: 'veh-08', index: 8, year: 1949, make: 'Oldsmobile', model: 'Rocket 88 Club Sedan', region: 'North America', category: 'Classic / Hot Rod', engine: '303 ci Rocket OHV V8', engineFamily: 'Oldsmobile OHV V8', displacementCi: 303.7, hp: 135, torqueLbFt: 263, transmissionPairing: 'Hydra-Matic 4-Speed', supplier: 'Lansing Powertrain Archive', partCount: 260, provenance: 'SOURCED' },
  { id: 'veh-09', index: 9, year: 1955, make: 'Chevrolet', model: 'Bel Air Sport Coupe', region: 'North America', category: 'Classic / Hot Rod', engine: '265 ci Turbo-Fire SBC V8', engineFamily: 'Chevy Small-Block Gen I', displacementCi: 265.0, hp: 180, torqueLbFt: 260, transmissionPairing: 'Powerglide', supplier: 'GM Flint Heritage', partCount: 274, provenance: 'SOURCED' },
  { id: 'veh-10', index: 10, year: 1957, make: 'Chevrolet', model: 'Bel Air Fuelie', region: 'North America', category: 'Classic / Hot Rod', engine: '283 ci Rochester FI V8', engineFamily: 'Chevy Small-Block Gen I', displacementCi: 283.0, hp: 283, torqueLbFt: 290, transmissionPairing: 'T-10 4-Speed Manual', supplier: 'GM / Danchuk Classic', partCount: 289, provenance: 'SOURCED' },
  { id: 'veh-11', index: 11, year: 1962, make: 'Chevrolet', model: 'Corvette C1 327', region: 'North America', category: 'Classic / Hot Rod', engine: 'SBC 327 High-Rev V8', engineFamily: 'Chevy Small-Block Gen I', displacementCi: 327.0, hp: 350, torqueLbFt: 360, transmissionPairing: 'M21 Muncie', supplier: 'St. Louis Corvette Plant', partCount: 294, provenance: 'SOURCED', load3dEngineId: 'SBC 327' },
  { id: 'veh-12', index: 12, year: 1965, make: 'Ford', model: 'Shelby GT350 Fastback', region: 'North America', category: 'Muscle / Pony', engine: '289 ci HiPo K-Code V8', engineFamily: 'Ford Windsor V8', displacementCi: 289.0, hp: 306, torqueLbFt: 329, transmissionPairing: 'Borg-Warner T-10 4-Spd', supplier: 'Shelby American Venice', partCount: 302, provenance: 'SOURCED' },
  { id: 'veh-13', index: 13, year: 1967, make: 'Chevrolet', model: 'Camaro Z/28', region: 'North America', category: 'Muscle / Pony', engine: '302 ci DZ SBC V8', engineFamily: 'Chevy Small-Block Gen I', displacementCi: 302.0, hp: 290, torqueLbFt: 290, transmissionPairing: 'M21 Muncie', supplier: 'GM Norwood / Muncie', partCount: 310, provenance: 'SOURCED', load3dEngineId: 'SBC 327' },
  { id: 'veh-14', index: 14, year: 1969, make: 'Chevrolet', model: 'Camaro ZL1 COPO', region: 'North America', category: 'Muscle / Pony', engine: 'ZL1 427 All-Aluminum Big-Block', engineFamily: 'Chevy Big-Block Mark IV', displacementCi: 427.0, hp: 430, torqueLbFt: 450, transmissionPairing: 'M22 RockCrusher / TH400', supplier: 'GM Tonawanda / Winters', partCount: 334, provenance: 'SOURCED', load3dEngineId: 'ZL1 427' },
  { id: 'veh-15', index: 15, year: 1970, make: 'Chevrolet', model: 'Chevelle SS 454 LS6', region: 'North America', category: 'Muscle / Pony', engine: 'BBC 454 Big-Block V8', engineFamily: 'Chevy Big-Block Mark IV', displacementCi: 454.0, hp: 425, torqueLbFt: 500, transmissionPairing: 'TH400 Billet', supplier: 'GM Tonawanda / Holley', partCount: 342, provenance: 'SOURCED', load3dEngineId: 'BBC 454' },
  { id: 'veh-16', index: 16, year: 1971, make: 'Plymouth', model: 'Hemi Cuda 426', region: 'North America', category: 'Muscle / Pony', engine: '426 ci Street Hemi V8', engineFamily: 'Chrysler Hemi Gen II', displacementCi: 426.0, hp: 425, torqueLbFt: 490, transmissionPairing: 'A727 TorqueFlite / A833', supplier: 'Mopar Performance', partCount: 328, provenance: 'SOURCED' },
  { id: 'veh-17', index: 17, year: 1973, make: 'Chevrolet', model: 'K10 4x4 Shortbed', region: 'North America', category: 'Truck / 4x4', engine: 'SBC 350 Rev B Prototype', engineFamily: 'Chevy Small-Block Gen I', displacementCi: 350.0, hp: 275, torqueLbFt: 325.4, transmissionPairing: '6L80E', supplier: 'GM / NP205 Transfer Case', partCount: 356, provenance: 'SOURCED', load3dEngineId: 'SBC 350' },
  { id: 'veh-18', index: 18, year: 1976, make: 'Chevrolet', model: 'C10 Scottsdale', region: 'North America', category: 'Truck / 4x4', engine: 'SBC 400 Siamese-Bore V8', engineFamily: 'Chevy Small-Block Gen I', displacementCi: 400.0, hp: 365, torqueLbFt: 430, transmissionPairing: 'TH350', supplier: 'GM Flint / LMC Truck', partCount: 320, provenance: 'SOURCED', load3dEngineId: 'SBC 400' },
  { id: 'veh-19', index: 19, year: 1979, make: 'Porsche', model: '911 Turbo (930)', region: 'Europe', category: 'Classic / Hot Rod', engine: '3.3L Air-Cooled Flat-6 Turbo', engineFamily: 'Porsche Mezger Flat-6', displacementCi: 201.3, hp: 265, torqueLbFt: 291, transmissionPairing: '4-Speed 930 Manual', supplier: 'Stuttgart Zuffenhausen', partCount: 364, provenance: 'SOURCED' },
  { id: 'veh-20', index: 20, year: 1984, make: 'Chevrolet', model: 'C10 Pro-Street Stroker', region: 'North America', category: 'Truck / 4x4', engine: 'SBC 383 Stroker V8', engineFamily: 'Chevy Small-Block Gen I', displacementCi: 383.1, hp: 440, torqueLbFt: 465, transmissionPairing: 'TH400 Billet', supplier: 'Eagle 4340 / Summit Racing', partCount: 348, provenance: 'CONCEPT', load3dEngineId: 'SBC 383 Stroker' },
  { id: 'veh-21', index: 21, year: 1987, make: 'Buick', model: 'GNX Turbo Coupe', region: 'North America', category: 'Muscle / Pony', engine: '3.8L Garrett T3 Turbo V6', engineFamily: 'Buick 90° V6', displacementCi: 231.0, hp: 276, torqueLbFt: 360, transmissionPairing: '200-4R', supplier: 'ASC McLaren / Garrett', partCount: 332, provenance: 'SOURCED' },
  { id: 'veh-22', index: 22, year: 1991, make: 'Honda', model: 'NSX NA1', region: 'Asia-Pacific', category: 'Modern Performance', engine: '3.0L C30A VTEC V6', engineFamily: 'Honda C-Series V6', displacementCi: 181.7, hp: 270, torqueLbFt: 210, transmissionPairing: '5-Speed Manual', supplier: 'Tochigi Engineering', partCount: 388, provenance: 'SOURCED' },
  { id: 'veh-23', index: 23, year: 1994, make: 'Chevrolet', model: 'Impala SS', region: 'North America', category: 'Muscle / Pony', engine: 'LT1 350 Reverse-Cool V8', engineFamily: 'Chevy Small-Block Gen II', displacementCi: 350.0, hp: 300, torqueLbFt: 335, transmissionPairing: '4L60E', supplier: 'GM Arlington / OptiSpark', partCount: 344, provenance: 'SOURCED', load3dEngineId: 'LT1 350' },
  { id: 'veh-24', index: 24, year: 1997, make: 'Toyota', model: 'Supra Twin Turbo Mk4', region: 'Asia-Pacific', category: 'Modern Performance', engine: '3.0L 2JZ-GTE I6 Twin-Turbo', engineFamily: 'Toyota JZ Inline-6', displacementCi: 182.9, hp: 320, torqueLbFt: 315, transmissionPairing: 'Getrag V160 6-Speed', supplier: 'Yamaha / Denso Japan', partCount: 396, provenance: 'SOURCED' },
  { id: 'veh-25', index: 25, year: 2002, make: 'BMW', model: 'M3 E46 Coupe', region: 'Europe', category: 'Modern Performance', engine: '3.2L S54 Inline-6 (ITB)', engineFamily: 'BMW S54 DOHC I6', displacementCi: 198.1, hp: 333, torqueLbFt: 262, transmissionPairing: '6-Speed Getrag 420G', supplier: 'BMW M GmbH', partCount: 412, provenance: 'SOURCED' },
  { id: 'veh-26', index: 26, year: 2004, make: 'Ford', model: 'SVT Mustang Cobra Terminator', region: 'North America', category: 'Muscle / Pony', engine: '4.6L DOHC Eaton Blower V8', engineFamily: 'Ford Modular 32V V8', displacementCi: 281.0, hp: 390, torqueLbFt: 390, transmissionPairing: 'T56 6-SPD', supplier: 'Tremec / Eaton M112', partCount: 378, provenance: 'SOURCED' },
  { id: 'veh-27', index: 27, year: 2006, make: 'Dodge', model: 'Viper SRT-10 Coupe', region: 'North America', category: 'Modern Performance', engine: '8.3L All-Aluminum V10', engineFamily: 'Chrysler Viper V10', displacementCi: 505.0, hp: 510, torqueLbFt: 535, transmissionPairing: 'T-56 Magnum', supplier: 'Conner Ave / Tremec', partCount: 418, provenance: 'SOURCED' },
  { id: 'veh-28', index: 28, year: 2008, make: 'Chevrolet', model: 'Corvette Z06 C6', region: 'North America', category: 'Modern Performance', engine: 'LS7 7.0L Dry-Sump Ti-Rod V8', engineFamily: 'GM LS Small-Block Gen IV', displacementCi: 427.0, hp: 505, torqueLbFt: 470, transmissionPairing: 'T-56 Magnum / TR6060', supplier: 'GM Wixom Performance Build', partCount: 430, provenance: 'SOURCED', load3dEngineId: 'LS7 7.0L' },
  { id: 'veh-29', index: 29, year: 2010, make: 'Chevrolet', model: 'Camaro SS Restomod', region: 'North America', category: 'Modern Performance', engine: 'LS3 6.2L V8', engineFamily: 'GM LS Small-Block Gen IV', displacementCi: 376.0, hp: 430, torqueLbFt: 424, transmissionPairing: 'T-56 Magnum', supplier: 'GM Performance / Tremec', partCount: 405, provenance: 'SOURCED', load3dEngineId: 'LS3 6.2L' },
  { id: 'veh-30', index: 30, year: 2012, make: 'Cadillac', model: 'CTS-V Coupe', region: 'North America', category: 'Modern Performance', engine: 'LSA 6.2L Eaton TVS1900 V8', engineFamily: 'GM LS Supercharged V8', displacementCi: 376.0, hp: 556, torqueLbFt: 551, transmissionPairing: '6L90E / TR6060', supplier: 'GM / Eaton TVS', partCount: 442, provenance: 'SOURCED', load3dEngineId: 'LSA 6.2L SC' },
  { id: 'veh-31', index: 31, year: 2014, make: 'Nissan', model: 'GT-R R35 Track Edition', region: 'Asia-Pacific', category: 'Modern Performance', engine: '3.8L VR38DETT V6 Twin-Turbo', engineFamily: 'Nissan VR V6', displacementCi: 231.9, hp: 545, torqueLbFt: 463, transmissionPairing: 'BorgWarner 6-Spd DCT', supplier: 'Yokohama Takumi Build', partCount: 468, provenance: 'SOURCED' },
  { id: 'veh-32', index: 32, year: 2016, make: 'Ford', model: 'Mustang Shelby GT350R', region: 'North America', category: 'Modern Performance', engine: '5.2L Voodoo Flat-Plane V8', engineFamily: 'Ford Coyote/Voodoo V8', displacementCi: 315.0, hp: 526, torqueLbFt: 429, transmissionPairing: 'Tremec TR-3160 6-Spd', supplier: 'Ford Flat Rock / Tremec', partCount: 422, provenance: 'SOURCED' },
  { id: 'veh-33', index: 33, year: 2018, make: 'Dodge', model: 'Challenger SRT Demon', region: 'North America', category: 'Muscle / Pony', engine: '6.2L Hemi IHI Blower V8', engineFamily: 'Chrysler Gen III Hemi', displacementCi: 376.0, hp: 808, torqueLbFt: 717, transmissionPairing: 'ZF 8HP90', supplier: 'ZF Friedrichshafen / Mopar', partCount: 454, provenance: 'SOURCED' },
  { id: 'veh-34', index: 34, year: 2019, make: 'Aston Martin', model: 'DBS Superleggera', region: 'Europe', category: 'Modern Performance', engine: '5.2L Twin-Turbo V12', engineFamily: 'Aston Martin AE31 V12', displacementCi: 317.6, hp: 715, torqueLbFt: 664, transmissionPairing: 'ZF 8HP90', supplier: 'ZF / Cologne Engine Plant', partCount: 490, provenance: 'SOURCED' },
  { id: 'veh-35', index: 35, year: 2020, make: 'Chevrolet', model: 'Corvette Stingray C8 Z51', region: 'North America', category: 'Modern Performance', engine: '6.2L LT2 Dry-Sump V8', engineFamily: 'GM Small-Block Gen V', displacementCi: 376.0, hp: 495, torqueLbFt: 470, transmissionPairing: '8-Speed Dual-Clutch', supplier: 'Tremec TR-9080 / Bowling Green', partCount: 476, provenance: 'SOURCED', load3dEngineId: 'LS3 6.2L' },
  { id: 'veh-36', index: 36, year: 2021, make: 'Ram', model: '1500 TRX 4x4 Baja', region: 'North America', category: 'Truck / 4x4', engine: '6.2L Supercharged Hemi V8', engineFamily: 'Chrysler Gen III Hemi', displacementCi: 376.0, hp: 702, torqueLbFt: 650, transmissionPairing: 'ZF 8HP90', supplier: 'ZF / BorgWarner 48-13', partCount: 465, provenance: 'SOURCED' },
  { id: 'veh-37', index: 37, year: 2022, make: 'Porsche', model: '911 GT3 RS (992)', region: 'Europe', category: 'Aerospace / Track', engine: '4.0L Naturally Aspirated Flat-6', engineFamily: 'Porsche 9A2 Evo', displacementCi: 243.9, hp: 518, torqueLbFt: 342, transmissionPairing: '7-Speed PDK Dual-Clutch', supplier: 'Porsche Weissach', partCount: 512, provenance: 'SOURCED' },
  { id: 'veh-38', index: 38, year: 2023, make: 'Chevrolet', model: 'Corvette Z06 C8', region: 'North America', category: 'Modern Performance', engine: '5.5L LT6 Flat-Plane V8', engineFamily: 'GM Gemini V8', displacementCi: 333.0, hp: 670, torqueLbFt: 460, transmissionPairing: '8-Speed Dual-Clutch', supplier: 'Tremec M1L DCT / Bowling Green', partCount: 504, provenance: 'SOURCED' },
  { id: 'veh-39', index: 39, year: 2024, make: 'Ford', model: 'Mustang Dark Horse', region: 'North America', category: 'Muscle / Pony', engine: '5.0L Gen-4 Coyote V8', engineFamily: 'Ford Coyote V8', displacementCi: 307.0, hp: 500, torqueLbFt: 418, transmissionPairing: 'T-56 Magnum / TR-3160', supplier: 'Ford Essex / Tremec', partCount: 436, provenance: 'SOURCED' },
  { id: 'veh-40', index: 40, year: 2025, make: 'Chevrolet', model: 'Corvette ZR1 Twin-Turbo', region: 'North America', category: 'Modern Performance', engine: '5.5L LT7 Twin-Turbo V8', engineFamily: 'GM Gemini V8', displacementCi: 333.0, hp: 1064, torqueLbFt: 828, transmissionPairing: '8-Speed Dual-Clutch', supplier: 'Tremec Heavy-Duty DCT', partCount: 548, provenance: 'SOURCED' },
  { id: 'veh-41', index: 41, year: 2025, make: 'AeroForge', model: 'Boxer UAV Aux-Power Testbed', region: 'North America', category: 'Aerospace / Track', engine: 'AeroForge 2.4L Flat-4 Boxer (Concept)', engineFamily: 'AeroForge Billet Boxer', displacementCi: 146.0, hp: 220, torqueLbFt: 205, transmissionPairing: '9310 Carburized', supplier: 'PolyForge Aerospace Billet Shop', partCount: 284, provenance: 'CONCEPT', load3dEngineId: 'AERO-TURB-4' },
  { id: 'veh-42', index: 42, year: 2026, make: 'Quantum / Ray Ironworks', model: "Ray's Camless Street/Strip Coupe", region: 'North America', category: 'Classic / Hot Rod', engine: 'SBC 350 Camless + Weiand #7136', engineFamily: 'Chevy Small-Block Camless', displacementCi: 349.85, hp: 385, torqueLbFt: 414, transmissionPairing: 'TH400 Billet', supplier: 'Ray Ironworks + Performer 60909', partCount: 336, provenance: 'SOURCED', load3dEngineId: 'SBC 350' },
];

export interface GearboxConfigSpec {
  id: string;
  name: string;
  shortLabel: string;
  type: 'Manual' | 'Sequential Dog-Ring' | 'Planetary Auto' | 'Dual-Clutch (DCT)';
  speeds: number;
  firstGear: number;
  gearRatios: number[];
  maxTorqueLbFt: number;
  dryWeightLbs: number;
  bellhousing: string;
  caseMaterial: string;
  gearAlloy: string;
  sourceRef: string;
  provenance: ProvenanceTag;
  casingLengthIn: number;
  caseColor: string;
  isCoreFive: boolean;
  notes: string;
}

export const GEARBOX_CONFIGS: GearboxConfigSpec[] = [
  {
    id: 'TH350',
    name: 'GM Turbo-Hydramatic 350 (Ray Bench Baseline)',
    shortLabel: 'TH350',
    type: 'Planetary Auto',
    speeds: 3,
    firstGear: 2.52,
    gearRatios: [2.52, 1.52, 1.0],
    maxTorqueLbFt: 1200,
    dryWeightLbs: 120,
    bellhousing: 'SBC / BBC Chevy 6-Bolt',
    caseMaterial: '380 Die-Cast Aluminum',
    gearAlloy: '8620 Case-Hardened Planetary',
    sourceRef: 'GM Hydra-Matic / Active Bench Baseline',
    provenance: 'SOURCED',
    casingLengthIn: 21.75,
    caseColor: '#94a3b8',
    isCoreFive: false,
    notes: 'Matches current SBC 350 Drivetrain Torque Matrix baseline (2.52 1st × 1.35 stall converter).',
  },
  {
    id: 'T56 Magnum',
    name: 'T-56 Magnum (Tremec 6-Speed Manual)',
    shortLabel: 'T-56 Magnum',
    type: 'Manual',
    speeds: 6,
    firstGear: 2.97,
    gearRatios: [2.97, 2.07, 1.43, 1.0, 0.8, 0.63],
    maxTorqueLbFt: 1400,
    dryWeightLbs: 135,
    bellhousing: 'QuickTime RM-8020 SBC SFI Steel',
    caseMaterial: 'A356 Ribbed Aluminum',
    gearAlloy: '4615 / 8620 Nickel-Chromoly',
    sourceRef: 'Tremec TUET11009 / SAE J1349 Continuous 700 lb-ft, 1400 shock',
    provenance: 'SOURCED',
    casingLengthIn: 24.4,
    caseColor: '#cbd5e1',
    isCoreFive: true,
    notes: 'Double-cone synchronizers, 31-spline output shaft, close/wide ratio sets for SBC 350 street-track builds.',
  },
  {
    id: '9310 Carburized',
    name: '9310 Carburized (6-Speed Aerospace Dog-Ring Sequential)',
    shortLabel: '9310 Carburized',
    type: 'Sequential Dog-Ring',
    speeds: 6,
    firstGear: 2.68,
    gearRatios: [2.68, 1.94, 1.51, 1.22, 1.0, 0.84],
    maxTorqueLbFt: 1250,
    dryWeightLbs: 112,
    bellhousing: '7075-T6 Billet CNC Dry-Sump Adapter',
    caseMaterial: 'Mag-Alloy / Billet 7075-T6',
    gearAlloy: 'AMS 6265 SAE 9310 Vacuum-Carburized (60 HRC)',
    sourceRef: 'AMS 6265 / SAE 9310 Motorsport Gearset Spec',
    provenance: 'CONCEPT',
    casingLengthIn: 22.1,
    caseColor: '#64748b',
    isCoreFive: true,
    notes: 'Straight-cut / 6° helical aerospace 9310 steel gears with shot-peened root fillets and billet shift drum.',
  },
  {
    id: 'ZF 8HP90',
    name: 'ZF 8HP90 (8-Speed Heavy-Duty Planetary Auto)',
    shortLabel: 'ZF 8HP90',
    type: 'Planetary Auto',
    speeds: 8,
    firstGear: 4.71,
    gearRatios: [4.71, 3.14, 2.11, 1.67, 1.28, 1.0, 0.84, 0.67],
    maxTorqueLbFt: 1650,
    dryWeightLbs: 192,
    bellhousing: 'Adapter Plate to SBC Flange (NEEDS RAY CHECK)',
    caseMaterial: 'High-Pressure Cast Aluminum + Integrated Cooler',
    gearAlloy: 'Hardened Chromoly 4-Planetary Sets',
    sourceRef: 'ZF Friedrichshafen 8HP90 Spec (900 Nm / 664 lb-ft cont; 1,650 shock)',
    provenance: 'SOURCED',
    casingLengthIn: 25.8,
    caseColor: '#475569',
    isCoreFive: true,
    notes: '200ms shift speed, lockup converter, wide 7.03 total ratio spread; requires aftermarket CAN TCU for SBC.',
  },
  {
    id: '8-Speed Dual-Clutch',
    name: '8-Speed Dual-Clutch (TR-9080 Style Wet DCT)',
    shortLabel: '8-Speed Dual-Clutch',
    type: 'Dual-Clutch (DCT)',
    speeds: 8,
    firstGear: 3.32,
    gearRatios: [3.32, 2.19, 1.56, 1.18, 0.91, 0.72, 0.57, 0.45],
    maxTorqueLbFt: 1350,
    dryWeightLbs: 210,
    bellhousing: 'Custom SBC-to-DCT Billet Adapter Bell',
    caseMaterial: 'Vacuum Die-Cast AlSi9Cu3',
    gearAlloy: '20MnCr5 / 8620 Induction-Hardened',
    sourceRef: 'Tremec TR-9080 / SAE Dual-Clutch Reference',
    provenance: 'SOURCED',
    casingLengthIn: 26.2,
    caseColor: '#9ca3af',
    isCoreFive: true,
    notes: 'Pre-selected odd/even twin-layshaft wet clutch packs (<100ms shifts); requires standalone DCT controller.',
  },
  {
    id: 'TH400 Billet',
    name: 'TH400 Billet (Turbo-Hydramatic 400 Billet Internals)',
    shortLabel: 'TH400 Billet',
    type: 'Planetary Auto',
    speeds: 3,
    firstGear: 2.48,
    gearRatios: [2.48, 1.48, 1.0],
    maxTorqueLbFt: 1850,
    dryWeightLbs: 138,
    bellhousing: 'Chevy V8 Universal / SFI Reid Super-Bell',
    caseMaterial: 'Reinforced 356 Aluminum + Billet Forward Drum',
    gearAlloy: '300M Input Shaft + Billet Sprag Carrier',
    sourceRef: 'GM TH400 + 300M Billet Drum Drag/Strip Rating',
    provenance: 'SOURCED',
    casingLengthIn: 24.3,
    caseColor: '#d97706',
    isCoreFive: true,
    notes: 'Built for boosted Weiand 6-71 SBC launches with transbrake option and 300M input/intermediate shafts.',
  },
];

export type PowertrainLayoutType = 'V6' | 'V8' | 'V10' | 'V12';

export interface PowertrainArchitecturePreset {
  type: PowertrainLayoutType;
  cylinders: number;
  defaultBoreIn: number;
  defaultStrokeIn: number;
  defaultBankAngleDeg: number;
  availableBankAngles: number[];
  defaultFiringOrder: string;
  firingOrderOptions: string[];
  linked3dEngineId: string;
  defaultGearboxId: string;
  provenance: ProvenanceTag;
  note: string;
}

export const POWERTRAIN_PRESETS: Record<PowertrainLayoutType, PowertrainArchitecturePreset> = {
  V6: {
    type: 'V6',
    cylinders: 6,
    defaultBoreIn: 3.800,
    defaultStrokeIn: 3.400,
    defaultBankAngleDeg: 90,
    availableBankAngles: [60, 90],
    defaultFiringOrder: '1-6-5-4-3-2',
    firingOrderOptions: ['1-6-5-4-3-2', '1-2-3-4-5-6'],
    linked3dEngineId: 'LT1 350',
    defaultGearboxId: 'ZF 8HP90',
    provenance: 'CONCEPT',
    note: '90° or 60° V6 envelope derived by 3-cylinder/bank scaling for compact hot-rod packaging.',
  },
  V8: {
    type: 'V8',
    cylinders: 8,
    defaultBoreIn: 4.000,
    defaultStrokeIn: 3.480,
    defaultBankAngleDeg: 90,
    availableBankAngles: [90, 72],
    defaultFiringOrder: '1-8-4-3-6-5-7-2',
    firingOrderOptions: ['1-8-4-3-6-5-7-2', '1-8-7-2-6-5-4-3'],
    linked3dEngineId: 'SBC 350',
    defaultGearboxId: 'TH350',
    provenance: 'SOURCED',
    note: "Ray's Verified Camless SBC 350 default: 4.000 × 3.480 in = 349.85 CID, 90° bank, 1-8-4-3-6-5-7-2, cam = crank × 0.5.",
  },
  V10: {
    type: 'V10',
    cylinders: 10,
    defaultBoreIn: 4.000,
    defaultStrokeIn: 3.880,
    defaultBankAngleDeg: 90,
    availableBankAngles: [72, 90],
    defaultFiringOrder: '1-10-9-4-3-6-5-8-7-2',
    firingOrderOptions: ['1-10-9-4-3-6-5-8-7-2', '1-6-5-10-2-7-3-8-4-9'],
    linked3dEngineId: 'BBC 454',
    defaultGearboxId: 'T56 Magnum',
    provenance: 'CONCEPT',
    note: 'Extended 10-cylinder V-block architecture paired with T-56 Magnum or 9310 Carburized sequential box.',
  },
  V12: {
    type: 'V12',
    cylinders: 12,
    defaultBoreIn: 3.660,
    defaultStrokeIn: 2.950,
    defaultBankAngleDeg: 60,
    availableBankAngles: [60, 65],
    defaultFiringOrder: '1-7-5-11-3-9-6-12-2-8-4-10',
    firingOrderOptions: ['1-7-5-11-3-9-6-12-2-8-4-10', '1-12-5-8-3-10-6-7-2-11-4-9'],
    linked3dEngineId: 'ZL1 427',
    defaultGearboxId: '8-Speed Dual-Clutch',
    provenance: 'CONCEPT',
    note: 'Even-firing 60° V12 balanced configuration paired with ZF 8HP90 or 8-Speed Dual-Clutch.',
  },
};

export interface ManufacturerLibraryEntry {
  id: string;
  name: string;
  region: 'North America' | 'Europe' | 'Asia-Pacific';
  yearsCovered: string;
  families: string[];
  standardsLinked: string;
  modelCountInCatalog: number;
  provenance: ProvenanceTag;
}

export const AUTO_MATRIX_MANUFACTURERS: ManufacturerLibraryEntry[] = [
  { id: 'mfg-chevy', name: 'Chevrolet / GM Performance', region: 'North America', yearsCovered: '1955–2025', families: ['Gen I SBC', 'Gen II LT', 'Gen IV LS', 'Gen V LT/Gemini', 'Mark IV Big-Block'], standardsLinked: 'SAE J1349, ASME Y14.5', modelCountInCatalog: 17, provenance: 'SOURCED' },
  { id: 'mfg-ford', name: 'Ford / Shelby', region: 'North America', yearsCovered: '1908–2024', families: ['Model T/A I4', 'Windsor 289', 'Modular 32V', 'Coyote/Voodoo'], standardsLinked: 'SAE J429, ASME Y14.5', modelCountInCatalog: 7, provenance: 'SOURCED' },
  { id: 'mfg-mopar', name: 'Chrysler / Dodge / Plymouth', region: 'North America', yearsCovered: '1971–2021', families: ['426 Hemi', 'Viper V10', 'Gen III Hellcat/Demon'], standardsLinked: 'SAE J1349, ANSI B1.1', modelCountInCatalog: 4, provenance: 'SOURCED' },
  { id: 'mfg-cadillac', name: 'Cadillac', region: 'North America', yearsCovered: '1914–2012', families: ['Type 51 Early V8', 'LSA Supercharged V8'], standardsLinked: 'SAE J1349', modelCountInCatalog: 2, provenance: 'SOURCED' },
  { id: 'mfg-porsche', name: 'Porsche AG', region: 'Europe', yearsCovered: '1979–2022', families: ['930 Flat-6 Turbo', '9A2 Evo GT3 Flat-6'], standardsLinked: 'ISO 128, DIN EN', modelCountInCatalog: 2, provenance: 'SOURCED' },
  { id: 'mfg-bmw-aston', name: 'BMW / Aston Martin', region: 'Europe', yearsCovered: '2002–2019', families: ['S54 Inline-6', 'AE31 5.2L V12'], standardsLinked: 'ISO 2768, ISO 128', modelCountInCatalog: 2, provenance: 'SOURCED' },
  { id: 'mfg-jp', name: 'Honda / Toyota / Nissan', region: 'Asia-Pacific', yearsCovered: '1991–2014', families: ['C30A V6', '2JZ-GTE I6', 'VR38DETT V6'], standardsLinked: 'JIS B 0021, ISO 128', modelCountInCatalog: 3, provenance: 'SOURCED' },
  { id: 'mfg-ray', name: 'Ray Ironworks & PolyForge Aero', region: 'North America', yearsCovered: '1932–2026', families: ['SBC 350 Camless + Weiand #7136', 'AeroForge Billet Boxer'], standardsLinked: 'ASME Y14.5-2018, SAE J429', modelCountInCatalog: 5, provenance: 'SOURCED' },
];

export interface CriticalFeatureToleranceRow {
  id: string;
  feature: string;
  datumRef: string;
  nominal: string;
  bilateralLimits: string;
  gdtSymbol: string;
  surfaceFinish: string;
  inspectionStd: string;
  provenance: ProvenanceTag;
}

export const DRAWING_ROOM_CRITICAL_FEATURES: CriticalFeatureToleranceRow[] = [
  { id: 'cf-1', feature: 'Cylinder Bore Diameter (Cyl 1–8)', datumRef: 'A | B', nominal: '4.0000 in', bilateralLimits: '+0.0008 / -0.0000 in', gdtSymbol: '⌖ Ø0.0015 [A][B] · Cylindricity 0.0005"', surfaceFinish: '16–22 Ra µin (Plateau Hone)', inspectionStd: '3-Point Dial Bore Gauge (Top/Mid/Skirt) — Verify Physical Bore', provenance: "NEEDING RAY'S MEASUREMENT" },
  { id: 'cf-2', feature: 'Main Housing Bore (Journals 1–5)', datumRef: 'A', nominal: '2.6410 in', bilateralLimits: '+0.0005 / -0.0005 in', gdtSymbol: '◎ Concentricity 0.0005" Line-Bore', surfaceFinish: '16 Ra µin', inspectionStd: 'Line-Hone Mandrel & Inside Micrometer', provenance: 'SOURCED' },
  { id: 'cf-3', feature: 'Block Deck Height (Crank CL to Deck)', datumRef: 'A (Crank CL)', nominal: '9.0250 in', bilateralLimits: '+0.0020 / -0.0020 in', gdtSymbol: '▱ Flatness 0.002" · ∥ Parallelism 0.0015"', surfaceFinish: '32 Ra µin (MLS Gasket Ready)', inspectionStd: 'BHJ Deck Truing Fixture + Digital Height Gauge', provenance: 'SOURCED' },
  { id: 'cf-4', feature: 'Crankshaft Main & Rod Journals', datumRef: 'Crank Axis', nominal: '2.4485 in / 2.0995 in', bilateralLimits: '±0.0003 in', gdtSymbol: '↗ Circular Runout 0.0005" TIR', surfaceFinish: '8 Ra µin (Micro-Polished)', inspectionStd: 'OD Micrometer & V-Block Dial Indicator', provenance: 'SOURCED' },
  { id: 'cf-5', feature: 'Deck Intersection Apex Above Crank CL', datumRef: '90° Bank Planes', nominal: '12.763277 in', bilateralLimits: '±0.0028 in (Derived)', gdtSymbol: '⌖ 0.003" [A]', surfaceFinish: 'N/A (Derived Envelope)', inspectionStd: 'Supersedes stale 12.765" value; cross-check Weiand #7136 Δ 0.0508"', provenance: 'DERIVED' },
  { id: 'cf-6', feature: 'Weiand #7136 Stack & Intake Port Spacing', datumRef: 'Deck + 23° Head', nominal: '3.6875 in Manifold', bilateralLimits: 'Δ 0.0508 in Stack Delta', gdtSymbol: '⌖ Port Position UNVERIFIED', surfaceFinish: '63 Ra µin Cast/Machined', inspectionStd: 'Calipers & Feeler Gauge Required — Do Not Derive Port Spacing', provenance: "NEEDING RAY'S MEASUREMENT" },
];

export const DRAWING_ROOM_MATERIALS_BREAKDOWN = [
  { subsystem: 'Block & Caps (GM-3970010-B)', alloy: 'Class 30 Grey Iron', massLbs: 162.4, yieldKsi: 32, maxTempF: 850, pctMass: 49.4, provenance: 'SOURCED' as ProvenanceTag },
  { subsystem: 'Camless Heads (Performer 60909)', alloy: '356-T6 Cast Aluminum', massLbs: 44.0, yieldKsi: 24, maxTempF: 400, pctMass: 13.4, provenance: 'SOURCED' as ProvenanceTag },
  { subsystem: 'Weiand #7136 Blower & Horn', alloy: 'Polished 356-T6 Aluminum', massLbs: 28.4, yieldKsi: 24, maxTempF: 350, pctMass: 8.6, provenance: 'SOURCED' as ProvenanceTag },
  { subsystem: '4-into-1 Tubular Headers', alloy: '304 Stainless Steel', massLbs: 26.8, yieldKsi: 35, maxTempF: 1500, pctMass: 8.2, provenance: 'SOURCED' as ProvenanceTag },
  { subsystem: 'Crank / 5.700" Rods / Pistons', alloy: '4340 Chromoly & 4032-T6', massLbs: 41.2, yieldKsi: 135, maxTempF: 900, pctMass: 12.5, provenance: 'SOURCED' as ProvenanceTag },
  { subsystem: 'FEAD / Alternator / Radiator / Fan', alloy: '6061-T6 / Copper / 3003 Al', massLbs: 25.9, yieldKsi: 40, maxTempF: 350, pctMass: 7.9, provenance: 'SOURCED' as ProvenanceTag },
];

export interface DataPackRecord {
  id: string;
  packetName: string;
  scope: string;
  recordsCount: number;
  standardRef: string;
  status: 'INSTALLED' | 'LOCKED — AWAITING RAY GO';
  provenance: ProvenanceTag;
  note: string;
}

export const AUTO_MATRIX_DATA_PACKS: DataPackRecord[] = [
  { id: 'dp-1', packetName: 'Packet 1: SBC 350 Verified Baseline & Rev B', scope: 'Engine block, camless 60909 head geometry, crank/rod kinematics, Weiand #7136 audit', recordsCount: 18, standardRef: 'ASME Y14.5-2018 · SAE J1349', status: 'INSTALLED', provenance: 'SOURCED', note: 'Active default workbench dataset with cam = crank × 0.5 & 12.763277" apex.' },
  { id: 'dp-2', packetName: 'Packet 2: Aerospace Alloys & Space Parts', scope: '12 verified alloys (7075-T6, Ti-6Al-4V, Inconel 718, 17-4PH) & 10 parametric templates', recordsCount: 22, standardRef: 'MMPDS / ASTM / AWS D17.1', status: 'INSTALLED', provenance: 'SOURCED', note: 'Includes Phoenix Aerospace fuselage bulkheads & Space Parts Designer.' },
  { id: 'dp-3', packetName: 'Packet 3: AeroForge 42-Vehicle + Engine/Gearbox Library', scope: '42 historical/modern vehicles (1908 Model T–2026), 12 3D engines, 20+ gearboxes incl. core 5', recordsCount: 74, standardRef: 'SAE J429 · ASME Y14.5 · ISO 128', status: 'INSTALLED', provenance: 'SOURCED', note: 'Shared across Parts Matrix, Drivetrain Powertrain & Auto Matrix.' },
  { id: 'dp-4', packetName: 'Packet 4: Ray Physical Caliper Measurement Packet', scope: 'Head bolt coordinates, intake port centerlines, Weiand #7136 footprint & Δ 0.0508" check', recordsCount: 7, standardRef: 'Physical Shop Verification Gate', status: 'LOCKED — AWAITING RAY GO', provenance: "NEEDING RAY'S MEASUREMENT", note: 'Grows in packets only on Ray’s go; required to unlock CAM NC / Release-for-Shop.' },
  { id: 'dp-5', packetName: 'Packet 5: Heavy Diesel & Aircraft Piston Expansion', scope: 'Cummins 6BT / Duramax LBZ / Lycoming IO-540 / Continental O-470 templates', recordsCount: 0, standardRef: 'FAA / SAE ARP — Future Packet', status: 'LOCKED — AWAITING RAY GO', provenance: 'CONCEPT', note: 'Staged for next packet approval — grows in packets only on Ray’s go.' },
];

export const PARTS_CATEGORIES_SUMMARY = [
  { category: 'Top End & Valvetrain', count: 16, standard: 'SAE J429 Grade 8 / ASME Y14.5', featured: '16× Vertical Overhead Solenoids, Performer 60909 23° Heads, 1.94"/1.50" Valves, Springs' },
  { category: 'Induction & Boost', count: 11, standard: 'Holley/Weiand Flange Envelope', featured: 'Weiand #7136 6-71 Blower Manifold (3.6875"), #7161 2x4 Adapter, #7201 / #1256 Gaskets' },
  { category: 'Short Block & Rotating', count: 14, standard: 'GM-3970010-B / 4340 Billet', featured: '4.000" Bore, 3.480" Stroke, 5.700" Rods, 9.025" Deck, 0.054" Quench, 4.400" Bore Pitch' },
  { category: 'Transmissions & Drivetrain', count: 25, standard: 'SFI 4.1 / SAE J1349 Torque', featured: 'T-56 Magnum, 9310 Carburized, ZF 8HP90, 8-Speed Dual-Clutch, TH400 Billet, TH350' },
  { category: 'Cooling, FEAD & Exhaust', count: 12, standard: 'AWS D17.1 304SS / SAE Hose', featured: 'Copper Stator Crank Hub, Vented Alternator, Finned Al Radiator, 4-1 304SS Headers' },
  { category: 'Aerospace Structural & TPS', count: 10, standard: 'NASA / MMPDS / ISO 128', featured: 'Docking Flange, Thrust Mount, Bulkhead Panel, Heat-Shield Tile, Tank Dome, Truss Node' },
];
