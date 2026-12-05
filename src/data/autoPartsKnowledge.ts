export type AutoSystemDomain =
  | 'Engine'
  | 'Drivetrain'
  | 'Suspension'
  | 'Steering'
  | 'Brakes'
  | 'Electrical'
  | 'Fuel'
  | 'Cooling'
  | 'Exhaust'
  | 'Body & Chassis';

export const AUTO_SYSTEM_DOMAINS: AutoSystemDomain[] = [
  'Engine',
  'Drivetrain',
  'Suspension',
  'Steering',
  'Brakes',
  'Electrical',
  'Fuel',
  'Cooling',
  'Exhaust',
  'Body & Chassis',
];

export type AutoPart3dArchetype =
  | 'crankshaft'
  | 'piston'
  | 'conrod'
  | 'cylinder-head'
  | 'transmission-bellhousing'
  | 'differential-axle'
  | 'driveshaft-ujoint'
  | 'coilover-strut'
  | 'control-arm'
  | 'sway-bar'
  | 'steering-rack'
  | 'steering-knuckle'
  | 'brake-rotor-caliper'
  | 'brake-master-cylinder'
  | 'alternator'
  | 'starter-motor'
  | 'ecu-harness'
  | 'fuel-rail-injectors'
  | 'fuel-pump-regulator'
  | 'radiator-core'
  | 'water-pump'
  | 'tubular-header'
  | 'muffler-cat'
  | 'chassis-crossmember'
  | 'roll-cage-hoop';

export interface AutoPartSpecField {
  label: string;
  value: string | number | null;
  unit?: string;
  standard?: string;
  status: 'SOURCED' | 'DERIVED' | 'UNMAPPED';
}

export interface AutoPartKnowledgeItem {
  id: string;
  partNumber: string;
  name: string;
  system: AutoSystemDomain;
  subsystemLocation: string;
  assemblyPartIdMatch: string; // maps to EngineBenchViewport partId when inspected on engine
  part3dArchetype: AutoPart3dArchetype;
  summary: string;
  howItWorksInVehicle: string;
  materialSpec: string;
  fitToleranceSpec: string;
  fastenerSpec: string;
  weightLbs: number | null;
  dimensionsIn: {
    lengthIn: number;
    widthIn: number;
    heightIn: number;
    boreOrDiaIn: number;
  };
  specs: AutoPartSpecField[];
}

export interface AutoPartVerificationAudit {
  sourcedCount: number;
  derivedCount: number;
  unmappedSpecs: AutoPartSpecField[];
  canReleaseForShop: boolean;
}

export const AUTO_PARTS_KNOWLEDGE: AutoPartKnowledgeItem[] = [
  // 1. ENGINE
  {
    id: 'part-eng-forged-crank-350',
    partNumber: '4340-SBC-3480',
    name: '4340 Forged Crankshaft (3.480" Stroke)',
    system: 'Engine',
    subsystemLocation: 'Lower Crankcase Main Saddles (Datum A)',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'crankshaft',
    summary: 'Crossplane 90° forged steel crankshaft converting piston combustion thrust into rotational torque.',
    howItWorksInVehicle:
      'Main journals ride in pressurized oil wedges inside the 5 block saddles while crankpins offset by half the stroke (1.740") swing connecting rods and drive the front timing gear and rear flywheel.',
    materialSpec: '4340 Chromoly Steel Forging (Nitride Hardened)',
    fitToleranceSpec: 'ISO 286 IT5 Journal Roundness ±0.0002" · 0.0022" Main Oil Clearance',
    fastenerSpec: '7/16"-20 UNF Flywheel Bolts · 7/16"-20 Harmonic Damper Bolt (65 ft-lb)',
    weightLbs: 51.5,
    dimensionsIn: { lengthIn: 24.75, widthIn: 7.2, heightIn: 7.2, boreOrDiaIn: 2.45 },
    specs: [
      { label: 'Stroke', value: 3.48, unit: 'in', standard: 'GM SBC Gen-I', status: 'SOURCED' },
      { label: 'Main Journal Dia', value: 2.45, unit: 'in', standard: 'ANSI B4.1 IT5', status: 'SOURCED' },
      { label: 'Rod Journal Dia', value: 2.1, unit: 'in', standard: 'ANSI B4.1 IT5', status: 'SOURCED' },
      { label: 'End Play Spec', value: '0.004 - 0.006', unit: 'in', standard: 'Thrust #5', status: 'SOURCED' },
    ],
  },
  {
    id: 'part-eng-forged-piston-4000',
    partNumber: '4032-FLT-4000',
    name: '4032-T6 Forged Flat-Top Piston & Ring Pack',
    system: 'Engine',
    subsystemLocation: 'Cylinder Bore #1-#8 (0.015" Below Deck)',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'piston',
    summary: 'High-silicon forged aluminum piston sealing combustion pressure up to 1,200+ PSI.',
    howItWorksInVehicle:
      'Seals cylinder combustion above 1/16" moly rings while transferring vertical gas force through the 0.927" wrist pin into the connecting rod; maintains 0.054" quench with the .039" MLS gasket.',
    materialSpec: '4032-T6 Forged Aluminum Alloy (Low-Expansion)',
    fitToleranceSpec: 'Piston-to-Wall 0.0030" · Ring End Gap 0.018" Top / 0.020" 2nd',
    fastenerSpec: '0.927" Tool Steel Floating Wrist Pin w/ Double Spirolox',
    weightLbs: 1.12,
    dimensionsIn: { lengthIn: 3.997, widthIn: 3.997, heightIn: 2.95, boreOrDiaIn: 3.997 },
    specs: [
      { label: 'Finished Skirt Dia', value: 3.9965, unit: 'in', standard: '4.000" Bore Fit', status: 'SOURCED' },
      { label: 'Compression Height', value: 1.56, unit: 'in', standard: '9.025" Deck Stack', status: 'DERIVED' },
      { label: 'Quench Total', value: 0.054, unit: 'in', standard: '0.039 + 0.015', status: 'DERIVED' },
      { label: 'Wrist Pin Dia', value: 0.927, unit: 'in', standard: 'GM SBC Standard', status: 'SOURCED' },
    ],
  },
  {
    id: 'part-eng-hbeam-rod-5700',
    partNumber: '4340-HB-5700',
    name: '5.700" H-Beam Forged Connecting Rod',
    system: 'Engine',
    subsystemLocation: 'Crankpin Journal to Piston Pin',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'conrod',
    summary: 'Forged 4340 steel H-beam link articulating between reciprocating piston and rotating crankpin.',
    howItWorksInVehicle:
      'Governs rod-to-stroke ratio (1.64 on 3.48" stroke) which sets piston dwell at TDC, cylinder wall side-loading thrust, and bottom-end skirt sweep clearance.',
    materialSpec: '4340 Chromoly Steel · Shot-Peened',
    fitToleranceSpec: 'Big-End Housing Bore 2.2247" ±0.0005" · Side Clearance 0.015"-0.022"',
    fastenerSpec: 'ARP 2000 7/16"-20 Cap Screws · 0.0058" Bolt Stretch',
    weightLbs: 1.41,
    dimensionsIn: { lengthIn: 8.6, widthIn: 3.1, heightIn: 1.2, boreOrDiaIn: 2.225 },
    specs: [
      { label: 'Center-to-Center', value: 5.7, unit: 'in', standard: "Ray's Verified", status: 'SOURCED' },
      { label: 'Big-End Bore', value: 2.2247, unit: 'in', standard: 'ANSI B4.1 IT5', status: 'SOURCED' },
      { label: 'Rod Ratio (3.48")', value: 1.64, unit: 'L/S', standard: 'Kinematics', status: 'DERIVED' },
      { label: 'Beam Pan Clearance', value: null, unit: 'in', standard: 'Block Sweep', status: 'UNMAPPED' },
    ],
  },
  {
    id: 'part-eng-head-60909',
    partNumber: 'EDL-60909',
    name: 'Edelbrock Performer #60909 23° Aluminum Cylinder Head',
    system: 'Engine',
    subsystemLocation: 'Left & Right Bank Decks (12.763" Apex Line)',
    assemblyPartIdMatch: 'camless-heads',
    part3dArchetype: 'cylinder-head',
    summary: '356-T6 aluminum 64cc chamber head sealing top of cylinder bores and routing intake/exhaust gas flow.',
    howItWorksInVehicle:
      'Houses 1.94" intake and 1.50" exhaust valves, spark plugs, and internal coolant water jackets; converts intake plenum charge into turbulent cylinder fill and scavenges exhaust into headers.',
    materialSpec: '356-T6 Heat-Treated Cast Aluminum',
    fitToleranceSpec: 'Deck Flatness 0.002" (ASME Y14.5) · Valve Guide 0.0012"-0.0018"',
    fastenerSpec: '7/16"-14 UNC Head Bolts (65 ft-lb Wet Torque Sequence)',
    weightLbs: 24.5,
    dimensionsIn: { lengthIn: 19.685, widthIn: 7.5, heightIn: 5.2, boreOrDiaIn: 1.94 },
    specs: [
      { label: 'Overall Length', value: 19.685, unit: 'in (500mm)', standard: 'SBC Head Spec', status: 'SOURCED' },
      { label: 'Chamber Volume', value: 64, unit: 'cc', standard: 'Performer #60909', status: 'SOURCED' },
      { label: 'Intake / Exhaust Valves', value: '1.94 / 1.50', unit: 'in', standard: '23° SBC', status: 'SOURCED' },
      { label: 'Head Bolt Coords', value: null, unit: 'in', standard: 'Camless Deck Bridge', status: 'UNMAPPED' },
    ],
  },

  // 2. DRIVETRAIN
  {
    id: 'part-drv-th350',
    partNumber: 'GM-TH350-BOP',
    name: 'TH350 3-Speed Automatic Transmission & Bellhousing',
    system: 'Drivetrain',
    subsystemLocation: 'Rear Block Dowel Interface (Z = -1.24)',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'transmission-bellhousing',
    summary: '3-speed planetary automatic transmission mating GM V8 6-bolt bellhousing flange.',
    howItWorksInVehicle:
      'Multiplies engine torque through torque converter stall and 2.52:1 1st gear ratio, transferring up to 450 lb-ft rated input torque into the driveshaft slip yoke.',
    materialSpec: 'Die-Cast 380 Aluminum Case w/ Steel Planetary Carrier',
    fitToleranceSpec: 'Bellhousing Runout <= 0.005" TIR to Crank Flange [Datum C]',
    fastenerSpec: '6x 3/8"-16 UNC Grade 8 Bellhousing Bolts (35 ft-lb)',
    weightLbs: 120.0,
    dimensionsIn: { lengthIn: 27.625, widthIn: 16.5, heightIn: 16.5, boreOrDiaIn: 14.125 },
    specs: [
      { label: 'Case Length (Short Tail)', value: 27.625, unit: 'in', standard: 'GM TH350', status: 'SOURCED' },
      { label: '1st / 2nd / 3rd Ratios', value: '2.52 / 1.52 / 1.00', unit: 'ratio', standard: 'OEM Gearset', status: 'SOURCED' },
      { label: 'Rated Input Torque', value: 450, unit: 'lb-ft', standard: 'Heavy-Duty Sprag', status: 'SOURCED' },
      { label: 'Crossmember Mount Span', value: null, unit: 'in', standard: 'Frame Specific', status: 'UNMAPPED' },
    ],
  },
  {
    id: 'part-drv-ford9-diff',
    partNumber: 'F9-373-TRULOC',
    name: '9-Inch Heavy-Duty Differential & Axle Assembly',
    system: 'Drivetrain',
    subsystemLocation: 'Rear Axle Centerline (Between Leaf/4-Link Mounts)',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'differential-axle',
    summary: 'Hypoid ring-and-pinion third member splitting driveshaft torque to left and right rear axles.',
    howItWorksInVehicle:
      'Turns longitudinal driveshaft rotation 90° and multiplies torque by the final drive ratio (3.73:1) while allowing differential speed across corners.',
    materialSpec: 'Nodular Cast Iron Housing / 8620 Carburized Gear Steel',
    fitToleranceSpec: 'Ring Gear Backlash 0.008"-0.012" · Pinion Preload 15-25 in-lb',
    fastenerSpec: '10x 3/8"-24 Ring Gear Bolts (55 ft-lb w/ Loctite 271)',
    weightLbs: 98.0,
    dimensionsIn: { lengthIn: 56.0, widthIn: 11.5, heightIn: 10.5, boreOrDiaIn: 9.0 },
    specs: [
      { label: 'Ring Gear Diameter', value: 9.0, unit: 'in', standard: 'SAE Hypoid', status: 'SOURCED' },
      { label: 'Final Drive Ratio', value: 3.73, unit: ':1', standard: '41-11 Tooth', status: 'SOURCED' },
      { label: 'Axle Spline Count', value: 31, unit: 'splines', standard: 'SAE Involute', status: 'SOURCED' },
      { label: 'Wheel Flange-to-Flange', value: null, unit: 'in', standard: 'Chassis Track Width', status: 'UNMAPPED' },
    ],
  },
  {
    id: 'part-drv-driveshaft',
    partNumber: 'DS-1350-CM',
    name: '3.5" Chromoly Driveshaft w/ 1350 U-Joints',
    system: 'Drivetrain',
    subsystemLocation: 'Transmission Tailshaft to Pinion Yoke',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'driveshaft-ujoint',
    summary: 'Dynamically balanced tubular shaft transmitting multiplied gearbox torque to rear axle.',
    howItWorksInVehicle:
      'Absorbs rear suspension vertical travel via dual 1350 universal joints (must hold operating angle <= 3.0° to avoid torsional vibration) and front transmission slip yoke.',
    materialSpec: '4130 Drawn-Over-Mandrel (DOM) Chromoly Tubing',
    fitToleranceSpec: 'Tube Runout <= 0.010" TIR · G6.3 Dynamic Balance @ 6,500 RPM',
    fastenerSpec: '4x 5/16"-24 12-Point U-Joint Strap Bolts (17 ft-lb)',
    weightLbs: 21.0,
    dimensionsIn: { lengthIn: 48.0, widthIn: 3.5, heightIn: 3.5, boreOrDiaIn: 3.5 },
    specs: [
      { label: 'Tube Outer Dia', value: 3.5, unit: 'in', standard: '0.083" Wall 4130', status: 'SOURCED' },
      { label: 'U-Joint Series', value: 'Spicer 1350', unit: '3.625" cap span', standard: 'SAE J901', status: 'SOURCED' },
      { label: 'Max Working Angle', value: 3.0, unit: 'deg', standard: 'NVH Limit', status: 'SOURCED' },
      { label: 'Center-to-Center Length', value: null, unit: 'in', standard: 'Wheelbase Specific', status: 'UNMAPPED' },
    ],
  },

  // 3. SUSPENSION
  {
    id: 'part-susp-coilover',
    partNumber: 'SUS-CO-450',
    name: 'Double-Adjustable Aluminum Coilover Damper',
    system: 'Suspension',
    subsystemLocation: 'Front Control Arm Pocket to Upper Frame Tower',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'coilover-strut',
    summary: 'Monotube nitrogen-charged shock absorber paired with calibrated helical ride spring.',
    howItWorksInVehicle:
      'Supports static corner weight on the 450 lb/in coil spring while hydraulic shim stacks dissipate kinetic wheel bump & rebound energy to maintain tire contact patch.',
    materialSpec: '6061-T6 Hard-Anodized Body / Chrome-Silicon Spring',
    fitToleranceSpec: '1/2"-20 Spherical Bearing Radial Play <= 0.002"',
    fastenerSpec: '1/2"-20 UNF Grade 8 Shock Mount Bolts (55 ft-lb)',
    weightLbs: 7.4,
    dimensionsIn: { lengthIn: 14.5, widthIn: 3.25, heightIn: 3.25, boreOrDiaIn: 2.5 },
    specs: [
      { label: 'Spring Rate', value: 450, unit: 'lb/in', standard: 'SAE Spring Spec', status: 'SOURCED' },
      { label: 'Spring ID', value: 2.5, unit: 'in', standard: 'Standard Coilover', status: 'SOURCED' },
      { label: 'Stroke Travel', value: 4.5, unit: 'in', standard: '14.5" Extended / 10.0" Comp', status: 'SOURCED' },
      { label: 'Motion Ratio', value: null, unit: 'ratio', standard: 'Arm Geometry Pending', status: 'UNMAPPED' },
    ],
  },
  {
    id: 'part-susp-tubular-aarm',
    partNumber: 'SUS-UCA-SLA',
    name: 'Tubular 4130 Upper & Lower SLA Control Arms',
    system: 'Suspension',
    subsystemLocation: 'Front Frame Crossmember to Steering Upright',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'control-arm',
    summary: 'Unequal-length Short-Long Arm (SLA) geometry controlling camber gain and caster stability.',
    howItWorksInVehicle:
      'Locates wheel hub in lateral & longitudinal planes during braking and cornering while inducing negative camber in bump travel.',
    materialSpec: '1.0" × 0.095" 4130 Chromoly TIG-Welded Tubing',
    fitToleranceSpec: 'ASME Y14.5 Pivot Axis Coaxiality 0.010" · Delrin Bushing Press Fit',
    fastenerSpec: '1/2"-20 Grade 8 Pivot Bolts · Moog K772 Screw-In Ball Joint',
    weightLbs: 6.8,
    dimensionsIn: { lengthIn: 13.5, widthIn: 11.2, heightIn: 2.1, boreOrDiaIn: 1.0 },
    specs: [
      { label: 'Static Caster Target', value: '+4.5', unit: 'deg', standard: 'Street/Track SLA', status: 'SOURCED' },
      { label: 'Tube Wall', value: 0.095, unit: 'in', standard: '4130 Chromoly', status: 'SOURCED' },
      { label: 'Pivot Center Span', value: null, unit: 'in', standard: 'Crossmember Width', status: 'UNMAPPED' },
    ],
  },
  {
    id: 'part-susp-swaybar',
    partNumber: 'SUS-ARB-1125',
    name: '1-1/8" Hollow Splined Anti-Roll Sway Bar',
    system: 'Suspension',
    subsystemLocation: 'Front Frame Rails Linking Lower Control Arms',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'sway-bar',
    summary: 'Torsional spring bar reducing body roll during lateral cornering acceleration.',
    howItWorksInVehicle:
      'Twists elastically only when left and right wheels move differentially (body roll), transferring load across axle without stiffening dual-wheel ride bumps.',
    materialSpec: '4130 Heat-Treated Torsion Tube (0.188" Wall)',
    fitToleranceSpec: '48-Spline 1.125" End Engagements · Zero-Bind Heim Links',
    fastenerSpec: '3/8"-16 U-Clamp Frame Brackets + 3/8"-24 Heim Jam Nuts',
    weightLbs: 11.2,
    dimensionsIn: { lengthIn: 36.0, widthIn: 12.0, heightIn: 1.125, boreOrDiaIn: 1.125 },
    specs: [
      { label: 'Bar OD', value: 1.125, unit: 'in', standard: '48-Spline Torsion', status: 'SOURCED' },
      { label: 'Arm Lever Length', value: 10.5, unit: 'in', standard: 'Adjustable 3-Hole', status: 'SOURCED' },
      { label: 'Frame Rail Mount Span', value: null, unit: 'in', standard: 'Chassis Width', status: 'UNMAPPED' },
    ],
  },

  // 4. STEERING
  {
    id: 'part-str-rack-pinion',
    partNumber: 'STR-RACK-25',
    name: 'Quick-Ratio Hydraulic Rack-and-Pinion Steering Gear',
    system: 'Steering',
    subsystemLocation: 'Front Crossmember Behind/Ahead of Axle CL',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'steering-rack',
    summary: '2.5-turn lock-to-lock rack converting steering column rotation into lateral tie-rod travel.',
    howItWorksInVehicle:
      'Pinion gear drives toothed linear rack bar; inner/outer tie rods push steering knuckle arms to turn front wheels while keeping Ackerman and bump-steer tolerances inside ±0.030".',
    materialSpec: '356-T6 Aluminum Housing / Induction-Hardened Alloy Rack Bar',
    fitToleranceSpec: 'Ackermann Geometry Verified · Hydraulic Relief 1,250 PSI Max',
    fastenerSpec: '1/2"-13 Crossmember Clamp Bolts · 9/16"-18 Tie-Rod Ends',
    weightLbs: 16.5,
    dimensionsIn: { lengthIn: 24.5, widthIn: 4.5, heightIn: 4.5, boreOrDiaIn: 1.1 },
    specs: [
      { label: 'Lock-to-Lock Turns', value: 2.5, unit: 'turns', standard: 'Quick Ratio', status: 'SOURCED' },
      { label: 'Rack Travel Total', value: 5.25, unit: 'in', standard: '2.625" per side', status: 'SOURCED' },
      { label: 'Input Spline', value: '3/4"-36', unit: 'spline', standard: 'SAE Steering Shaft', status: 'SOURCED' },
      { label: 'Bump-Steer Pivot Offset', value: null, unit: 'in', standard: 'LCA Inner Pivot Sync', status: 'UNMAPPED' },
    ],
  },
  {
    id: 'part-str-knuckle',
    partNumber: 'STR-KNK-7075',
    name: 'Forged Spindle / Steering Knuckle Upright',
    system: 'Steering',
    subsystemLocation: 'Front Wheel Hub Carrier (Between Ball Joints)',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'steering-knuckle',
    summary: 'Central front upright supporting wheel hub bearing, brake caliper bracket, and tie-rod steering arm.',
    howItWorksInVehicle:
      'Connects upper and lower ball joints to define steering kingpin inclination angle (KPI) while carrying full braking torque, cornering G-load, and vertical unsprung weight.',
    materialSpec: 'Forged 4140 Chromoly / 7075-T6 Billet Upright',
    fitToleranceSpec: 'Bearing Snout 1.3748" ±0.0003" · Taper Ream 7° (1.5"/ft)',
    fastenerSpec: 'Castle Nuts + Cotter Pins (55 ft-lb Lower / 45 ft-lb Upper)',
    weightLbs: 12.4,
    dimensionsIn: { lengthIn: 10.2, widthIn: 6.4, heightIn: 11.8, boreOrDiaIn: 1.375 },
    specs: [
      { label: 'Kingpin Inclination', value: 7.5, unit: 'deg', standard: 'GM Metric Spindle', status: 'SOURCED' },
      { label: 'Ball Joint Taper', value: '7 deg (1.5 in/ft)', unit: 'taper', standard: 'SAE J490', status: 'SOURCED' },
      { label: 'Caliper Ear Spacing', value: 5.25, unit: 'in', standard: 'Radial/Lug Mount', status: 'SOURCED' },
    ],
  },

  // 5. BRAKES
  {
    id: 'part-brk-rotor-caliper',
    partNumber: 'BRK-1300-6P',
    name: '13.0" Slotted Vented Rotor & 6-Piston Forged Caliper',
    system: 'Brakes',
    subsystemLocation: 'Wheel Hub Flange & Spindle Caliper Ears',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'brake-rotor-caliper',
    summary: 'Two-piece directional-vane disc brake rotor clamped by differential-bore 6-piston aluminum caliper.',
    howItWorksInVehicle:
      'Pascal hydraulic line pressure (800–1,400 PSI) forces opposing caliper pistons onto semi-metallic pads, converting vehicle kinetic energy into heat radiated through curved rotor cooling vanes.',
    materialSpec: 'G3500 High-Carbon Iron Rotor / Forged 2014-T6 Caliper',
    fitToleranceSpec: 'Rotor Lateral Runout <= 0.002" TIR · Rotor Thickness Var <= 0.0005"',
    fastenerSpec: '1/2"-20 ARP Wheel Studs + 12mm Caliper Radial Mount Studs (75 ft-lb)',
    weightLbs: 22.8,
    dimensionsIn: { lengthIn: 13.0, widthIn: 13.0, heightIn: 2.75, boreOrDiaIn: 13.0 },
    specs: [
      { label: 'Rotor Diameter', value: 13.0, unit: 'in', standard: 'SAE Disc Spec', status: 'SOURCED' },
      { label: 'Rotor Thickness', value: 1.1, unit: 'in', standard: '36-Vane Directional', status: 'SOURCED' },
      { label: 'Wheel Bolt Circle', value: '5 x 4.75', unit: 'in', standard: 'GM Car Pattern', status: 'SOURCED' },
      { label: 'Wheel Spoke Clearance', value: null, unit: 'in', standard: 'Rim Backspace Check', status: 'UNMAPPED' },
    ],
  },
  {
    id: 'part-brk-master-cyl',
    partNumber: 'BRK-MC-100',
    name: '1.00" Dual-Circuit Tandem Master Cylinder',
    system: 'Brakes',
    subsystemLocation: 'Driver Firewall / Pedal Box Pushrod',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'brake-master-cylinder',
    summary: 'Split front/rear hydraulic pressure generator delivering up to 1,250 PSI line pressure.',
    howItWorksInVehicle:
      'Pedal leverage (6.2:1) drives primary and secondary pistons inside a precision-honed 1.00" bore, keeping front and rear brake circuits hydraulically isolated per FMVSS 105.',
    materialSpec: 'Hard-Anodized 6061-T6 Billet Body / EPDM Cup Seals',
    fitToleranceSpec: 'Bore Surface Finish Ra <= 8 uin · 0.040" Free Pushrod Play',
    fastenerSpec: '3/8"-16 Firewall Studs + 3/8"-24 Inverted Flare AN-3 Ports',
    weightLbs: 4.1,
    dimensionsIn: { lengthIn: 7.8, widthIn: 3.6, heightIn: 4.4, boreOrDiaIn: 1.0 },
    specs: [
      { label: 'Piston Bore Dia', value: 1.0, unit: 'in', standard: 'FMVSS 105 Split', status: 'SOURCED' },
      { label: 'Recommended Pedal Ratio', value: '6.2 : 1', unit: 'ratio', standard: 'Manual Disc/Disc', status: 'SOURCED' },
      { label: 'Fluid Spec', value: 'DOT 4 (446°F Dry)', unit: 'glycol', standard: 'FMVSS 116', status: 'SOURCED' },
    ],
  },

  // 6. ELECTRICAL
  {
    id: 'part-elc-alt-140a',
    partNumber: 'ELC-10SI-140A',
    name: '140A 3-Phase Vented Alternator (Copper Stator)',
    system: 'Electrical',
    subsystemLocation: 'Right-Front Block Accessory Bracket (Z = +1.12)',
    assemblyPartIdMatch: 'pulleys',
    part3dArchetype: 'alternator',
    summary: 'Belt-driven 3-phase AC-to-DC charging generator powering ignition, fuel pumps, and solenoid drivers.',
    howItWorksInVehicle:
      'Driven at 2.1× crank speed via front accessory belt; rotating field rotor induces 3-phase current in exposed copper stator windings, rectified to regulated 14.2V DC.',
    materialSpec: '356 Die-Cast Aluminum Frame / OFHC Copper Windings',
    fitToleranceSpec: 'Pulley Coplanarity Within ±0.015" · Rotor Air Gap 0.012"',
    fastenerSpec: '3/8"-16 Pivot Bolt + 5/16"-18 Tensioner Heim Bolt',
    weightLbs: 12.6,
    dimensionsIn: { lengthIn: 6.4, widthIn: 5.5, heightIn: 5.5, boreOrDiaIn: 5.3 },
    specs: [
      { label: 'Peak Output', value: 140, unit: 'Amps @ 14.2V', standard: 'SAE J56', status: 'SOURCED' },
      { label: 'Drive Pulley Ratio', value: 2.1, unit: ':1 crank', standard: 'Ø3.15" Sheave', status: 'SOURCED' },
      { label: 'Min Charge Wire Gauge', value: '4 AWG', unit: 'copper', standard: '150A Fuse Protected', status: 'SOURCED' },
    ],
  },
  {
    id: 'part-elc-starter-168t',
    partNumber: 'ELC-STR-HT168',
    name: 'Gear-Reduction High-Torque Starter (168-Tooth)',
    system: 'Electrical',
    subsystemLocation: 'Lower Right Block Skirt / Flywheel Ring Gear',
    assemblyPartIdMatch: 'starter',
    part3dArchetype: 'starter-motor',
    summary: '4.4:1 planetary gear-reduction starter engaging 168-tooth flywheel ring gear.',
    howItWorksInVehicle:
      '12V solenoid throws hardened 11-tooth pinion forward to mesh cleanly at 0.025"-0.045" backlash with flywheel teeth, cranking up to 11.5:1 compression SBC/BBC engines.',
    materialSpec: 'Billet 6061 Mount Block / Copper Commutator',
    fitToleranceSpec: 'Pinion-to-Ring Lash 0.025"-0.045" · Minimum 0.125" Clearance',
    fastenerSpec: '2x 3/8"-16 Knurled Starter Bolts (35 ft-lb)',
    weightLbs: 8.8,
    dimensionsIn: { lengthIn: 8.4, widthIn: 4.5, heightIn: 4.5, boreOrDiaIn: 3.1 },
    specs: [
      { label: 'Cranking Torque', value: 200, unit: 'ft-lb output', standard: '4.4:1 Reduction', status: 'SOURCED' },
      { label: 'Ring Gear Match', value: '168-Tooth (14.125")', unit: 'OD', standard: 'GM Staggered Mount', status: 'SOURCED' },
      { label: 'Pinion Lash', value: '0.025 - 0.045', unit: 'in', standard: 'Feeler Shim Spec', status: 'SOURCED' },
    ],
  },
  {
    id: 'part-elc-ecu-harness',
    partNumber: 'ELC-ECU-8SEQ',
    name: 'Sequential EFI & Camless Solenoid ECU Harness (IP67)',
    system: 'Electrical',
    subsystemLocation: 'Top Head Rails, Crank Trigger & Bulkhead Connectors',
    assemblyPartIdMatch: 'camless-heads',
    part3dArchetype: 'ecu-harness',
    summary: 'Closed-loop wideband ECU and mil-spec harness driving 8 fuel injectors and 16 valve solenoids.',
    howItWorksInVehicle:
      'Reads 36-1 crank position, cam phase (0.5× crank), MAP, TPS, and ECT to fire sequential fuel & spark in exact 1-8-4-3-6-5-7-2 order within 0.1° crank timing accuracy.',
    materialSpec: 'Raychem DR-25 Heat-Shrink Loom / Deutsch DT IP67 Plugs',
    fitToleranceSpec: 'Crank VR Sensor Air Gap 0.030"-0.040" · Peak-Hold 8A/2A Driver',
    fastenerSpec: 'Deutsch DT 2-Pin Sealed Locks · 1/4"-20 Ground Star Ring',
    weightLbs: 6.2,
    dimensionsIn: { lengthIn: 14.0, widthIn: 8.5, heightIn: 3.2, boreOrDiaIn: 1.2 },
    specs: [
      { label: 'Connector Rating', value: 'IP67 Deutsch DT', unit: 'sealed', standard: 'SAE J2030', status: 'SOURCED' },
      { label: 'Injector Outputs', value: 8, unit: 'sequential', standard: '1-8-4-3-6-5-7-2', status: 'SOURCED' },
      { label: 'Solenoid Harness Routing', value: null, unit: 'in', standard: 'Firewall Bulkhead', status: 'UNMAPPED' },
    ],
  },

  // 7. FUEL
  {
    id: 'part-fuel-rail-42lb',
    partNumber: 'FUL-AN8-42LB',
    name: '-8 AN Billet EFI Fuel Rail & 42 lb/hr EV14 Injectors',
    system: 'Fuel',
    subsystemLocation: 'Cylinder Head Intake Port Roof (Left & Right Banks)',
    assemblyPartIdMatch: 'camless-heads',
    part3dArchetype: 'fuel-rail-injectors',
    summary: 'Hard-anodized -8 AN fuel rails supplying 43.5 PSI atomized fuel to 8 top-feed EV14 injectors.',
    howItWorksInVehicle:
      'Maintains uniform rail pressure across all 8 cylinders while injectors meter pulse-width fuel mass proportional to MAP air density for stoichiometric/WOT 12.0 AFR.',
    materialSpec: 'Black Anodized 6061-T6 Extrusion / Stainless EV14 Body',
    fitToleranceSpec: 'O-Ring Bore 14mm ±0.002" · Operating Pressure 43.5–58 PSI',
    fastenerSpec: '3/4"-16 UNF (-8 AN) O-Ring Boss Fittings · PTFE Braided Line',
    weightLbs: 4.6,
    dimensionsIn: { lengthIn: 19.685, widthIn: 2.4, heightIn: 2.6, boreOrDiaIn: 0.69 },
    specs: [
      { label: 'Flow Rate @ 43.5 PSI', value: 42, unit: 'lb/hr (440 cc/min)', standard: 'SAE J1832', status: 'SOURCED' },
      { label: 'Rail Thread Port', value: '-8 AN (3/4-16 ORB)', unit: 'fitting', standard: 'SAE J1926', status: 'SOURCED' },
      { label: 'Max Horsepower Support', value: 640, unit: 'HP @ 80% DC', standard: 'BSFC 0.50 NA', status: 'DERIVED' },
    ],
  },
  {
    id: 'part-fuel-pump-reg',
    partNumber: 'FUL-340LPH-REG',
    name: '340 LPH EFI Pump & Boost-Referenced Regulator',
    system: 'Fuel',
    subsystemLocation: 'Fuel Tank Pickup & Rear Bulkhead Return Block',
    assemblyPartIdMatch: 'camless-heads',
    part3dArchetype: 'fuel-pump-regulator',
    summary: 'High-pressure turbine fuel pump paired with 1:1 manifold-referenced bypass pressure regulator.',
    howItWorksInVehicle:
      'Holds constant 43.5 PSI differential across injector tips even under supercharger boost by raising rail pressure 1 PSI per 1 PSI of intake boost.',
    materialSpec: 'Billet 6061-T6 Anodized Regulator / Viton Diaphragm',
    fitToleranceSpec: '1:1 Boost Reference Tracking ±0.5 PSI · 10-Micron Pre-Injector Filter',
    fastenerSpec: '-8 AN Feed / -6 AN Return JIC 37° Flare',
    weightLbs: 3.1,
    dimensionsIn: { lengthIn: 6.5, widthIn: 3.5, heightIn: 4.5, boreOrDiaIn: 1.5 },
    specs: [
      { label: 'Free Flow Rating', value: 340, unit: 'L/hr @ 40 PSI', standard: 'E85 / Gasoline', status: 'SOURCED' },
      { label: 'Base Rail Pressure', value: 43.5, unit: 'PSI (3.0 Bar)', standard: '1:1 Boost Ref', status: 'SOURCED' },
      { label: 'Tank-to-Engine Run Length', value: null, unit: 'ft', standard: 'Chassis Plumbing', status: 'UNMAPPED' },
    ],
  },

  // 8. COOLING
  {
    id: 'part-cool-radiator',
    partNumber: 'COL-RAD-245',
    name: '24.5" Low-Mount 2-Row Brazed Aluminum Radiator',
    system: 'Cooling',
    subsystemLocation: 'Forward Engine Cradle Frame (Z = +2.24)',
    assemblyPartIdMatch: 'radiator',
    part3dArchetype: 'radiator-core',
    summary: 'Crossflow dual-pass brazed aluminum heat exchanger sized for 500+ HP thermal rejection.',
    howItWorksInVehicle:
      'Receives 192°F coolant from thermostat housing into driver side tank, sheds ~3,600–6,000 BTU/min across louvered fins to return 170°F coolant into the water pump suction port.',
    materialSpec: '3003 Brazed Aluminum Louvered Core / 5052 TIG Tanks',
    fitToleranceSpec: '20 PSI Pressure Test Verified · 16 PSI Billet Cap Relief',
    fastenerSpec: '1/4" NPT Brass Drain Petcock · 1.50"/1.75" Beaded Spigots',
    weightLbs: 15.8,
    dimensionsIn: { lengthIn: 24.5, widthIn: 2.25, heightIn: 9.5, boreOrDiaIn: 1.75 },
    specs: [
      { label: 'Core Dimensions', value: '24.5 x 9.5 x 2.25', unit: 'in', standard: '2-Row 1.0" Tubes', status: 'SOURCED' },
      { label: 'Cap Relief Pressure', value: 16, unit: 'PSI', standard: '252°F Boil Point', status: 'SOURCED' },
      { label: 'Upper/Lower Hose Neck', value: '1.50 / 1.75', unit: 'in OD', standard: 'SAE J20 Coolant', status: 'SOURCED' },
      { label: 'Core Support Bracket Span', value: null, unit: 'in', standard: 'Frame Rail Fit', status: 'UNMAPPED' },
    ],
  },
  {
    id: 'part-cool-water-pump',
    partNumber: 'COL-WP-SBC-HF',
    name: 'High-Flow Cast Aluminum Short Water Pump (1.25×)',
    system: 'Cooling',
    subsystemLocation: 'Front Block Face Over Timing Cover (Z = +1.29)',
    assemblyPartIdMatch: 'radiator',
    part3dArchetype: 'water-pump',
    summary: '8-vane CNC curved impeller pump circulating 35–58 GPM through cylinder block & head jackets.',
    howItWorksInVehicle:
      'Belt-driven 1.25× crank speed draws cooled water from lower radiator hose and pressurizes left and right block coolant galleries simultaneously.',
    materialSpec: '356-T6 Cast Aluminum Housing / Billet Impeller',
    fitToleranceSpec: '5.625" Short-Pump Block-to-Hub Depth · 0.030" Impeller Clearance',
    fastenerSpec: '4x 3/8"-16 Flange Bolts w/ Thread Sealant (30 ft-lb)',
    weightLbs: 6.9,
    dimensionsIn: { lengthIn: 8.5, widthIn: 5.625, heightIn: 6.2, boreOrDiaIn: 1.75 },
    specs: [
      { label: 'Block-to-Hub Depth', value: 5.625, unit: 'in', standard: 'Short SBC Pump', status: 'SOURCED' },
      { label: 'Flow Capacity', value: 42, unit: 'GPM @ 3000 RPM', standard: 'Cavitation Tested', status: 'SOURCED' },
      { label: 'Overdrive Ratio', value: 1.25, unit: ':1 crank', standard: 'Pulley Pair', status: 'SOURCED' },
    ],
  },

  // 9. EXHAUST
  {
    id: 'part-exh-header-304',
    partNumber: 'EXH-HDR-175',
    name: '1-3/4" Equal-Length 304SS Tubular Headers',
    system: 'Exhaust',
    subsystemLocation: 'Outer Left & Right Cylinder Head Exhaust Ports',
    assemblyPartIdMatch: 'headers',
    part3dArchetype: 'tubular-header',
    summary: 'Mandrel-bent 304 stainless 4-into-1 primary tubes scavenging combustion pulse waves.',
    howItWorksInVehicle:
      'Times exhaust pressure waves at merge collector to create low-pressure suction during valve overlap, evacuating residual exhaust gas and boosting mid-to-high RPM torque.',
    materialSpec: '16-Gauge 304 Stainless Steel / 3/8" CNC Port Flange',
    fitToleranceSpec: 'Flange Flatness 0.005" · 3.00" V-Band / 3-Bolt Collector',
    fastenerSpec: '12x 3/8"-16 Grade 8 Header Bolts (25 ft-lb)',
    weightLbs: 28.0,
    dimensionsIn: { lengthIn: 24.0, widthIn: 8.5, heightIn: 11.5, boreOrDiaIn: 1.75 },
    specs: [
      { label: 'Primary Tube OD', value: 1.75, unit: 'in', standard: '16ga 304SS', status: 'SOURCED' },
      { label: 'Collector Outlet', value: 3.0, unit: 'in OD', standard: 'Merge Spike', status: 'SOURCED' },
      { label: 'Flange Thickness', value: 0.375, unit: 'in', standard: '3/8" CNC Machined', status: 'SOURCED' },
      { label: 'Steering Shaft Clearance', value: null, unit: 'in', standard: 'Chassis Bay Fit', status: 'UNMAPPED' },
    ],
  },
  {
    id: 'part-exh-muffler',
    partNumber: 'EXH-MUF-300SS',
    name: '3.0" Straight-Through 304SS Perforated Muffler',
    system: 'Exhaust',
    subsystemLocation: 'Underbody Mid-Chassis Tunnel Ahead of Rear Axle',
    assemblyPartIdMatch: 'headers',
    part3dArchetype: 'muffler-cat',
    summary: 'Stainless basalt-packed acoustic resonator attenuating exhaust bark with minimal backpressure.',
    howItWorksInVehicle:
      'Perforated 3.0" straight core allows laminar exhaust flow at WOT (< 1.5 PSI backpressure) while high-frequency acoustic pulses expand into high-temp basalt fiber.',
    materialSpec: '304 Stainless Steel / Basalt Acoustic Packing (1,800°F)',
    fitToleranceSpec: '3.00" Slip/V-Band Lap Tolerance ±0.010"',
    fastenerSpec: '3.0" Stainless T-Bolt Band Clamps (45 ft-lb)',
    weightLbs: 9.4,
    dimensionsIn: { lengthIn: 18.0, widthIn: 9.0, heightIn: 4.5, boreOrDiaIn: 3.0 },
    specs: [
      { label: 'Inlet / Outlet ID', value: 3.0, unit: 'in', standard: 'Straight-Through', status: 'SOURCED' },
      { label: 'Case Length', value: 14.0, unit: 'in (18" OAL)', standard: '4.5"x9" Oval', status: 'SOURCED' },
      { label: 'Backpressure @ 400 HP', value: 1.1, unit: 'PSI', standard: 'Flowbench', status: 'DERIVED' },
    ],
  },

  // 10. BODY & CHASSIS
  {
    id: 'part-chs-crossmember',
    partNumber: 'CHS-XMEM-4130',
    name: 'Tubular 4130 Engine Cradle & Transmission Crossmember',
    system: 'Body & Chassis',
    subsystemLocation: 'Engine Motor Mount Pads & TH350 Tail Mount',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'chassis-crossmember',
    summary: 'Structural boxed/tubular frame crossmember reacting engine torque twist and drivetrain alignment.',
    howItWorksInVehicle:
      'Anchors block side motor mounts (polyurethane/solid bushings) and transmission rear pad so engine/gearbox centerline stays fixed under 400+ lb-ft launch torque.',
    materialSpec: '4130 Chromoly / 1018 DOM Structural Steel',
    fitToleranceSpec: 'Mount Bolt Span ±0.030" · Maintains <= 3.0° Driveline Working Angle',
    fastenerSpec: '7/16"-14 Frame Rail Grade 8 Bolts · 3/8"-16 Bell/Motor Mounts',
    weightLbs: 19.5,
    dimensionsIn: { lengthIn: 31.5, widthIn: 6.5, heightIn: 4.8, boreOrDiaIn: 1.625 },
    specs: [
      { label: 'Tube OD x Wall', value: '1.625 x 0.120', unit: 'in', standard: '4130 DOM', status: 'SOURCED' },
      { label: 'Max Torque Reaction', value: 1650, unit: 'lb-ft', standard: 'FEA Verified', status: 'DERIVED' },
      { label: 'Frame Rail Inner Width', value: null, unit: 'in', standard: 'Vehicle Frame Spec', status: 'UNMAPPED' },
    ],
  },
  {
    id: 'part-chs-rollhoop',
    partNumber: 'CHS-NHRA-8PT',
    name: 'NHRA-Spec 1.75" × 0.134" Main Roll Hoop & Firewall Halo',
    system: 'Body & Chassis',
    subsystemLocation: 'B-Pillar Cabin Floor Plates to Rear Shock Towers',
    assemblyPartIdMatch: 'block',
    part3dArchetype: 'roll-cage-hoop',
    summary: 'Mandrel-bent DOM/chromoly safety cell stiffening chassis torsional rigidity and driver protection.',
    howItWorksInVehicle:
      'Triangulates front subframe torque loads into rear axle suspension pickups while providing rollover survival cell certified per NHRA/SFI chassis guidelines.',
    materialSpec: '1020 DOM (0.134" Wall) or 4130 Chromoly (0.083" Wall)',
    fitToleranceSpec: 'Bend Radius >= 3× Tube OD · 6" × 6" × 0.125" Floor Backing Plates',
    fastenerSpec: 'Full 360° TIG/MIG Perimeter Welds to Outrigger Frame Rails',
    weightLbs: 48.0,
    dimensionsIn: { lengthIn: 52.0, widthIn: 42.0, heightIn: 44.0, boreOrDiaIn: 1.75 },
    specs: [
      { label: 'Main Hoop OD', value: 1.75, unit: 'in', standard: 'NHRA / SFI 25.5', status: 'SOURCED' },
      { label: 'DOM Min Wall', value: 0.134, unit: 'in', standard: 'NHRA Rulebook', status: 'SOURCED' },
      { label: 'Cabin Roof Clearance', value: null, unit: 'in', standard: 'Body Shell Dependent', status: 'UNMAPPED' },
    ],
  },
];

export function auditPartKnowledgeVerification(
  part: AutoPartKnowledgeItem,
): AutoPartVerificationAudit {
  let sourcedCount = 0;
  let derivedCount = 0;
  const unmappedSpecs: AutoPartSpecField[] = [];

  for (const s of part.specs) {
    if (s.value === null || s.status === 'UNMAPPED') {
      unmappedSpecs.push(s);
    } else if (s.status === 'DERIVED') {
      derivedCount += 1;
    } else {
      sourcedCount += 1;
    }
  }

  return {
    sourcedCount,
    derivedCount,
    unmappedSpecs,
    canReleaseForShop: unmappedSpecs.length === 0,
  };
}
