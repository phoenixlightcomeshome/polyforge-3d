import { ChangeEvent, MouseEvent as ReactMouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Download,
  FileCode2,
  FolderOpen,
  Layers,
  Lock,
  Plane,
  Rocket,
  Ruler,
  Save,
  ShieldCheck,
  Unlock,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  AEROSPACE_MATRIX_ALLOYS,
  AREA9_ENGINES_96,
  MANUFACTURING_PROCESSES,
  PHOENIX_CRAFT_SPECS,
  SPACE_PART_TEMPLATES,
} from '../../data/aerospaceData';
import {
  AEROFORGE_TRANSMISSIONS_20,
  AERO_MATERIALS,
  ENGINEERING_STANDARDS_REF,
  ProvenanceTag,
} from '../../data/sbc350Data';
import {
  AerospaceModuleId,
  HardwareCheckResult,
  ManufacturingProcessId,
  PolyForgeStudioState,
  SketchConstraintType,
  SpacePartTemplateId,
  StudioModuleId,
} from '../../types/polyforgeStudio';
import {
  applySpacePartTemplateToState,
  buildAerospaceMbdPacket,
  evaluateAerospaceToleranceStack,
  evaluateArea9FitCheck,
  evaluateShopReleaseGate,
  evaluateSpacePartMechanics,
  findArea9Engine,
  parseImportedPacketToState,
} from '../../utils/aerospaceEngine';
import {
  EvaluatedSolidSpecs,
  formatUnitValue,
  generateCamToolpath,
  generateDraftDxf,
  generateGCode,
  resolveParameters,
} from '../../utils/studioEngine';
import {
  generateGasketAsciiStl,
  triggerTextFileDownload,
} from '../../utils/exportGenerators';
import {
  auditEngineVerification,
  ParametricEngineSpec,
} from '../../data/parametricEngines';
import { StudioCameraPreset, StudioModelerViewport } from '../studio/StudioModelerViewport';
import { PhoenixCameraView, PhoenixHoverViewport } from '../three/PhoenixHoverViewport';
import { RealisticEngineViewport } from '../three/RealisticEngineViewport';

interface AerospaceStudioTabProps {
  studioState: PolyForgeStudioState;
  solidSpecs: EvaluatedSolidSpecs;
  hardwareCheck: HardwareCheckResult;
  onChangeStudioState: (updater: (prev: PolyForgeStudioState) => PolyForgeStudioState) => void;
  selectedEngineId: string;
  loadedEngineSpec?: ParametricEngineSpec;
  selectedTransmissionId: string;
  onSelectEngine: (id: string) => void;
  onSelectTransmission: (id: string) => void;
  onJumpToStudioModule: (mod: StudioModuleId) => void;
}

type DesignRoomTab = 'inspect' | 'draw' | 'scale-photo' | 'measure' | 'transfer' | 'save-load';

interface SavedAerospaceProject {
  id: string;
  name: string;
  savedAt: string;
  partId: SpacePartTemplateId;
  alloyId: string;
  widthIn: number;
  heightIn: number;
  depthIn: number;
  studioState: PolyForgeStudioState;
}

const AERO_PROJECTS_KEY = 'polyforge_aerospace_projects_v1';

const AERO_MODULES: Array<{
  id: AerospaceModuleId;
  num: string;
  label: string;
  subtitle: string;
  icon: typeof Rocket;
}> = [
  { id: 'space-parts', num: '1', label: 'Space Parts', subtitle: '9 Parametric Templates', icon: Rocket },
  { id: 'materials', num: '2', label: 'Materials Matrix', subtitle: '6 Alloys & Certs', icon: Layers },
  { id: 'area9', num: '3', label: 'Area 9 Engines', subtitle: '96 Models & Fit-Check', icon: Wrench },
  { id: 'phoenix-craft', num: '4', label: 'Phoenix Craft', subtitle: 'Crewed Hover Vehicle', icon: Plane },
  { id: 'manufacturing', num: '5', label: 'MFG & Shop Gate', subtitle: '5 Routes · CAM Gate', icon: FileCode2 },
  { id: 'design-room', num: '6', label: 'Design Room', subtitle: 'Photo Scale · Draw · I/O', icon: Compass },
  { id: 'standards', num: '7', label: 'Standards', subtitle: 'ASME Y14.5 · Stack-Up', icon: ShieldCheck },
];

const DESIGN_ROOM_TABS: Array<{ id: DesignRoomTab; label: string }> = [
  { id: 'inspect', label: 'Inspect' },
  { id: 'draw', label: 'Draw' },
  { id: 'scale-photo', label: 'Scale Photo' },
  { id: 'measure', label: 'Measure' },
  { id: 'transfer', label: 'Transfer' },
  { id: 'save-load', label: 'Save / Load' },
];

function provenanceStyle(tag: ProvenanceTag): string {
  if (tag === 'SOURCED') return 'border-emerald-500/60 bg-emerald-500/10 text-emerald-300';
  if (tag === 'DERIVED') return 'border-sky-500/60 bg-sky-500/10 text-sky-300';
  if (tag === 'CONCEPT') return 'border-amber-500/60 bg-amber-500/10 text-amber-300';
  return 'border-rose-500/70 bg-rose-500/15 text-rose-300';
}

function readSavedAeroProjects(): SavedAerospaceProject[] {
  try {
    const raw = window.localStorage.getItem(AERO_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedAerospaceProject[]) : [];
  } catch {
    return [];
  }
}

export function AerospaceStudioTab({
  studioState,
  solidSpecs,
  hardwareCheck,
  onChangeStudioState,
  selectedEngineId,
  loadedEngineSpec,
  selectedTransmissionId,
  onSelectEngine,
  onSelectTransmission,
  onJumpToStudioModule,
}: AerospaceStudioTabProps) {
  const [activeModule, setActiveModule] = useState<AerospaceModuleId>('space-parts');
  const [cameraPreset, setCameraPreset] = useState<StudioCameraPreset>('ISO');
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [viewportMode, setViewportMode] = useState<'PBR' | 'CUTAWAY / X-RAY' | 'FEA STRESS' | 'THERMAL'>('PBR');
  const [constraintPick, setConstraintPick] = useState<SketchConstraintType>('Horizontal');

  // Module 3: Area 9 state
  const [engineFamilyFilter, setEngineFamilyFilter] = useState<string>('ALL');

  // Module 4: Phoenix Hover Vehicle state
  const [phoenixCamera, setPhoenixCamera] = useState<PhoenixCameraView>('EXTERIOR_ISO');
  const [phoenixCamTrigger, setPhoenixCamTrigger] = useState(0);
  const [hoverActive, setHoverActive] = useState(true);
  const [canopyOpen, setCanopyOpen] = useState(false);
  const [phoenixCutaway, setPhoenixCutaway] = useState(false);
  const [emptyDesignRoom, setEmptyDesignRoom] = useState(false);

  // Module 5: Manufacturing & Transfer state
  const [activeProcess, setActiveProcess] = useState<ManufacturingProcessId>('cnc');
  const [shopReleaseMsg, setShopReleaseMsg] = useState<string | null>(null);
  const [transferNotice, setTransferNotice] = useState<string | null>(null);
  const packetInputRef = useRef<HTMLInputElement | null>(null);

  // Module 6: Design Room & Drawing + Photo Scale + Measure + Save/Load
  const [roomTab, setRoomTab] = useState<DesignRoomTab>('inspect');
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [photoPoints, setPhotoPoints] = useState<Array<{ x: number; y: number }>>([
    { x: 90, y: 185 },
    { x: 430, y: 185 },
  ]);
  const [photoRefKnownIn, setPhotoRefKnownIn] = useState<number>(18.5);
  const [featurePoints, setFeaturePoints] = useState<Array<{ x: number; y: number }>>([
    { x: 205, y: 95 },
    { x: 315, y: 95 },
  ]);
  const [photoPickTarget, setPhotoPickTarget] = useState<'ref' | 'feature'>('ref');
  const [measurePts, setMeasurePts] = useState<Array<{ x: number; y: number }>>([
    { x: 85, y: 135 },
    { x: 355, y: 135 },
  ]);
  const [savedProjects, setSavedProjects] = useState<SavedAerospaceProject[]>(readSavedAeroProjects);
  const [projectNameInput, setProjectNameInput] = useState('Phoenix Bracket Rev-A');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const spaceGlbExportRef = useRef<(() => Promise<Blob | null>) | null>(null);

  useEffect(() => {
    return () => {
      if (uploadedPhotoUrl && uploadedPhotoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(uploadedPhotoUrl);
      }
    };
  }, [uploadedPhotoUrl]);

  // Module 7: Tolerance Stack-Up interactive rows
  const [stackRows, setStackRows] = useState([
    { id: 'stk-1', name: 'Datum Flange Machining Tolerance (IT8)', tolIn: 0.002 },
    { id: 'stk-2', name: 'Bulkhead Frame Weld Distortion (AWS D17.1)', tolIn: 0.015 },
    { id: 'stk-3', name: 'NASM Fastener Hole True Position', tolIn: 0.005 },
    { id: 'stk-4', name: 'Quench / Piston-to-Head Stack Margin', tolIn: 0.003 },
  ]);

  useEffect(() => {
    try {
      window.localStorage.setItem(AERO_PROJECTS_KEY, JSON.stringify(savedProjects));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedProjects]);

  const activeTemplate = useMemo(
    () => SPACE_PART_TEMPLATES.find((t) => t.id === studioState.activeSpacePartId) ?? null,
    [studioState.activeSpacePartId],
  );

  const activeAlloy = useMemo(
    () =>
      AEROSPACE_MATRIX_ALLOYS.find((a) => a.id === studioState.activeAlloyId) ??
      AEROSPACE_MATRIX_ALLOYS[1],
    [studioState.activeAlloyId],
  );

  const mechanics = useMemo(
    () => evaluateSpacePartMechanics(solidSpecs, activeAlloy, studioState.spaceDesignLoadLbf),
    [solidSpecs, activeAlloy, studioState.spaceDesignLoadLbf],
  );

  const baseShopGate = useMemo(
    () => evaluateShopReleaseGate(studioState.verifiedDims, activeTemplate?.provenance),
    [studioState.verifiedDims, activeTemplate?.provenance],
  );
  const engineAudit = useMemo(
    () => (loadedEngineSpec ? auditEngineVerification(loadedEngineSpec) : null),
    [loadedEngineSpec],
  );
  const shopGate = useMemo(() => {
    const engineBlockers =
      engineAudit && !engineAudit.canReleaseForShop
        ? engineAudit.unmappedFields.map((u) => `${loadedEngineSpec?.id ?? 'Engine'}: ${u.label} [${u.status}]`)
        : [];
    const unlocked = baseShopGate.unlocked && engineBlockers.length === 0;
    return {
      unlocked,
      unverifiedFields: [...baseShopGate.unverifiedFields, ...engineBlockers],
      reason: unlocked
        ? 'All CAD solid & loaded engine dimensions verified — eligible for CAM & Shop Release.'
        : 'No CAM and no Release-for-Shop while any dimension is unverified.',
    };
  }, [baseShopGate, engineAudit, loadedEngineSpec]);

  const selectedArea9Engine = useMemo(
    () => findArea9Engine(selectedEngineId),
    [selectedEngineId],
  );

  const area9Families = useMemo(() => {
    const fams = Array.from(new Set(AREA9_ENGINES_96.map((e) => e.family)));
    return ['ALL', ...fams];
  }, []);

  const filteredArea9Engines = useMemo(() => {
    if (engineFamilyFilter === 'ALL') return AREA9_ENGINES_96;
    return AREA9_ENGINES_96.filter((e) => e.family === engineFamilyFilter);
  }, [engineFamilyFilter]);

  const area9FitCheck = useMemo(
    () =>
      evaluateArea9FitCheck(
        solidSpecs,
        selectedArea9Engine,
        selectedTransmissionId,
        mechanics.massLbs,
        studioState.verifiedDims,
      ),
    [solidSpecs, selectedArea9Engine, selectedTransmissionId, mechanics.massLbs, studioState.verifiedDims],
  );

  const gcodePreview = useMemo(() => {
    const segments = generateCamToolpath(
      '2D Adaptive',
      solidSpecs.widthIn,
      solidSpecs.heightIn,
      0.375,
      solidSpecs.depthIn,
    );
    const code = generateGCode({
      wcs: 'G54',
      strategy: `${activeProcess.toUpperCase()} — Adaptive Clearing`,
      toolName: '3/8" 4FL Carbide Endmill',
      spindleRpm: activeAlloy.id.includes('ti') || activeAlloy.id.includes('inconel') ? 2200 : 7500,
      feedRateIpm: activeAlloy.id.includes('ti') || activeAlloy.id.includes('inconel') ? 16 : 45,
      segments,
    });
    return { code };
  }, [solidSpecs, activeAlloy.id, activeProcess]);

  const buildCurrentStlText = () =>
    generateGasketAsciiStl({
      partName: activeTemplate?.name ?? 'Space Part',
      partNumber: activeTemplate?.partNumber ?? 'QF-CUSTOM-01',
      widthIn: solidSpecs.widthIn,
      heightIn: solidSpecs.heightIn,
      filletIn: solidSpecs.filletRIn,
      holeDiaIn: solidSpecs.holeDiaIn,
      thicknessIn: solidSpecs.depthIn,
      holeCount: solidSpecs.holeCount,
      volumeIn3: mechanics.volumeIn3,
      estWeightLbs: mechanics.massLbs,
    });

  const buildCurrentDxfText = () =>
    generateDraftDxf(
      'R2000',
      [
        {
          id: 'aero-dxf-rect',
          layerId: 'lyr-obj',
          kind: 'Rectangle',
          x1: -solidSpecs.widthIn / 2,
          y1: -solidSpecs.heightIn / 2,
          x2: solidSpecs.widthIn / 2,
          y2: solidSpecs.heightIn / 2,
        },
        {
          id: 'aero-dxf-bore',
          layerId: 'lyr-obj',
          kind: 'Circle',
          x1: 0,
          y1: 0,
          x2: solidSpecs.holeDiaIn / 2,
          y2: 0,
          r: solidSpecs.holeDiaIn / 2,
        },
      ],
      [
        { id: 'lyr-obj', name: 'Object Lines', visible: true, locked: false, color: '#0f172a', lineweightMm: 0.5 },
      ],
    );

  const activeProcessSpec = useMemo(
    () => MANUFACTURING_PROCESSES.find((p) => p.id === activeProcess) ?? MANUFACTURING_PROCESSES[0],
    [activeProcess],
  );

  const stackSummary = useMemo(
    () => evaluateAerospaceToleranceStack(stackRows),
    [stackRows],
  );

  // Live dimension mutators that update shared studioState everywhere (Modeler, Draft, Render, Video, Aerospace)
  const updatePartDimension = (
    field: 'widthIn' | 'heightIn' | 'depthIn' | 'holeDiaIn' | 'filletRIn',
    rawVal: number,
  ) => {
    const val = Math.max(0.05, Number.isFinite(rawVal) ? rawVal : 0.5);
    onChangeStudioState((prev) => ({
      ...prev,
      sketchDimensions: prev.sketchDimensions.map((d) => {
        if (field === 'widthIn' && d.id === 'dim-w') return { ...d, valueIn: val };
        if (field === 'heightIn' && d.id === 'dim-h') return { ...d, valueIn: val };
        return d;
      }),
      features: prev.features.map((f) => {
        if (field === 'depthIn' && f.kind === 'Extrude') {
          return { ...f, params: { ...f.params, depthIn: val } };
        }
        if (field === 'holeDiaIn' && f.kind === 'Hole') {
          return { ...f, params: { ...f.params, holeDiaIn: val } };
        }
        if (field === 'filletRIn' && f.kind === 'Fillet') {
          return { ...f, params: { ...f.params, filletRadiusIn: val } };
        }
        return f;
      }),
      parameters: resolveParameters(
        prev.parameters.map((p) => {
          if (field === 'widthIn' && p.name === 'flange_w') return { ...p, expression: val.toFixed(3) };
          if (field === 'depthIn' && p.name === 'extrude_depth') return { ...p, expression: val.toFixed(3) };
          return p;
        }),
      ),
    }));
  };

  const applyAlloyToActivePart = (alloyId: string) => {
    const alloy = AEROSPACE_MATRIX_ALLOYS.find((a) => a.id === alloyId);
    if (!alloy) return;
    onChangeStudioState((prev) => ({
      ...prev,
      activeAlloyId: alloy.id,
      parts: prev.parts.map((pt) =>
        pt.id === 'custom-part' ? { ...pt, materialId: alloy.studioMaterialId } : pt,
      ),
    }));
  };

  const handlePacketImport = (rawText: string, format: 'mbd' | 'stl' | 'dxf') => {
    let outcomeMsg = '';
    onChangeStudioState((prev) => {
      const res = parseImportedPacketToState(rawText, format, prev);
      if (res.ok) {
        outcomeMsg = res.summary;
        return res.nextState;
      }
      outcomeMsg = `Import error: ${res.error}`;
      return prev;
    });
    window.setTimeout(() => setTransferNotice(outcomeMsg || 'Packet processed.'), 10);
  };

  const handleFileInputImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.toLowerCase();
    const format: 'mbd' | 'stl' | 'dxf' = ext.endsWith('.stl')
      ? 'stl'
      : ext.endsWith('.dxf')
        ? 'dxf'
        : 'mbd';
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handlePacketImport(reader.result, format);
      }
    };
    reader.onerror = () => {
      setTransferNotice(`Could not read "${file.name}". Verify file permissions and try again.`);
    };
    try {
      reader.readAsText(file);
    } catch {
      setTransferNotice(`Could not open "${file.name}".`);
    }
    e.target.value = '';
  };

  // Photo Scale calculations
  const refPxDist =
    photoPoints.length === 2
      ? Math.hypot(photoPoints[1].x - photoPoints[0].x, photoPoints[1].y - photoPoints[0].y)
      : 100;
  const featurePxDist =
    featurePoints.length === 2
      ? Math.hypot(featurePoints[1].x - featurePoints[0].x, featurePoints[1].y - featurePoints[0].y)
      : 50;
  const inPerPx = refPxDist > 1 ? photoRefKnownIn / refPxDist : 0.05;
  const scaledFeatureIn = Number((featurePxDist * inPerPx).toFixed(3));

  const handlePhotoSvgClick = (e: ReactMouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Number((((e.clientX - rect.left) / rect.width) * 520).toFixed(1));
    const y = Number((((e.clientY - rect.top) / rect.height) * 240).toFixed(1));
    if (photoPickTarget === 'ref') {
      setPhotoPoints((prev) => (prev.length >= 2 ? [{ x, y }] : [...prev, { x, y }]));
    } else {
      setFeaturePoints((prev) => (prev.length >= 2 ? [{ x, y }] : [...prev, { x, y }]));
    }
  };

  const handleMeasureSvgClick = (e: ReactMouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Number((((e.clientX - rect.left) / rect.width) * 440).toFixed(1));
    const y = Number((((e.clientY - rect.top) / rect.height) * 220).toFixed(1));
    setMeasurePts((prev) => (prev.length >= 2 ? [{ x, y }] : [...prev, { x, y }]));
  };

  const measureIn =
    measurePts.length === 2
      ? Number(
          (
            (Math.hypot(measurePts[1].x - measurePts[0].x, measurePts[1].y - measurePts[0].y) / 270) *
            solidSpecs.widthIn
          ).toFixed(3),
        )
      : 0;

  const missingCertCount =
    AEROSPACE_MATRIX_ALLOYS.filter((a) => a.certStatus === 'MISSING CERT').length +
    AERO_MATERIALS.filter((m) => m.certStatus === 'MISSING CERT').length;

  return (
    <div className="space-y-3" data-testid="aerospace-studio-tab">
      {/* Section 14 Unified Aerospace Header & Shared State Sync Ribbon */}
      <div className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
        <div className="px-4 py-2.5 bg-[#101721] border-b border-[#243244] flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-sm font-bold text-amber-300">
              14) QUANTUM AEROSPACE DESIGN STUDIO — SPACE PARTS &amp; CREWED PHOENIX CRAFT
            </div>
            <div className="font-mono text-[11px] text-slate-400">
              Shared single model state with PolyForge Modeler, Draft, Workspace, Render &amp; Video. Baseline: 385 HP (SOURCED) · Manifold Apex: 12.763277&quot; (DERIVED) · Cam = Crank × 0.5.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            <span className="px-2 py-0.5 rounded-sm border border-[#2c3c52] bg-[#0d141d] text-sky-300">
              Active Part: {activeTemplate?.name ?? 'Custom Flange Boss'} ({activeTemplate?.partNumber ?? 'QF-CUSTOM'})
            </span>
            <span className="px-2 py-0.5 rounded-sm border border-[#2c3c52] bg-[#0d141d] text-slate-200 tabular-nums">
              {formatUnitValue(solidSpecs.widthIn, studioState.units)} × {formatUnitValue(solidSpecs.heightIn, studioState.units)} × {formatUnitValue(solidSpecs.depthIn, studioState.units)}
            </span>
            <span className="px-2 py-0.5 rounded-sm border border-[#2c3c52] bg-[#0d141d] text-emerald-300 tabular-nums">
              Mass: {mechanics.massLbs} lbs · FoS {mechanics.factorOfSafety}×
            </span>
            <span
              data-testid="aerospace-gate-badge"
              className={`px-2 py-0.5 rounded-sm border font-bold ${
                shopGate.unlocked
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-rose-500/80 bg-rose-500/15 text-rose-200'
              }`}
            >
              {shopGate.unlocked ? 'SHOP GATE: UNLOCKED' : `SHOP GATE: LOCKED (${shopGate.unverifiedFields.length})`}
            </span>
          </div>
        </div>

        {/* Cross-Module Direct Sync Bar + Honest Studio Boundary */}
        <div className="px-4 py-1.5 bg-[#0d141d] border-b border-[#1d2837] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400 mr-1">SYNC TO STUDIO:</span>
            {(['modeler', 'draft', 'render', 'video'] as StudioModuleId[]).map((mod) => (
              <button
                key={mod}
                type="button"
                onClick={() => onJumpToStudioModule(mod)}
                className="px-2 py-0.5 rounded-sm border border-[#2a394e] bg-[#111a26] text-sky-300 hover:border-sky-400 hover:text-sky-100 uppercase cursor-pointer"
              >
                Open in {mod}
              </button>
            ))}
          </div>
          <div className="text-amber-300/90 font-semibold">
            This studio makes DESIGN real — building and flying a certified craft is a later step.
          </div>
        </div>

        {/* 7 Aerospace Studio Sub-Modules Navigation */}
        <div
          role="tablist"
          aria-label="Aerospace Studio Modules"
          className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1 p-2 bg-[#0d131c]"
        >
          {AERO_MODULES.map((m) => {
            const Icon = m.icon;
            const active = activeModule === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveModule(m.id)}
                className={`px-2.5 py-2 rounded-sm border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                    : 'bg-[#101721] border-[#223043] text-slate-400 hover:text-slate-100 hover:border-slate-500'
                }`}
              >
                <div className="flex items-center gap-1.5 font-mono text-xs font-semibold">
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-amber-300' : 'text-slate-500'}`} />
                  <span className="truncate">
                    {m.num}) {m.label}
                  </span>
                </div>
                <div className="font-mono text-[10px] text-slate-400 truncate mt-0.5">{m.subtitle}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* MODULE 1: SPACE PARTS DESIGNER */}
      {activeModule === 'space-parts' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
          {/* Left: 9 Parametric Space Part Templates */}
          <div className="xl:col-span-3 border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-2">
            <div className="flex items-center justify-between border-b border-[#1d2837] pb-2">
              <div className="font-mono text-xs font-bold text-slate-100">SPACE-PART TEMPLATES (9)</div>
              <span className="font-mono text-[10px] text-amber-300">Modeler-Synced</span>
            </div>
            <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
              {SPACE_PART_TEMPLATES.map((tpl) => {
                const selected = studioState.activeSpacePartId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    data-testid={`space-part-tpl-${tpl.id}`}
                    onClick={() =>
                      onChangeStudioState((prev) => applySpacePartTemplateToState(prev, tpl.id))
                    }
                    className={`w-full text-left p-2 rounded-sm border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-sky-500/15 border-sky-400 text-slate-100'
                        : 'bg-[#101721] border-[#223043] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 font-mono text-xs font-semibold">
                      <span>{tpl.name}</span>
                      <span className={`px-1 py-0.5 text-[9px] border rounded-sm ${provenanceStyle(tpl.provenance)}`}>
                        {tpl.provenance}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                      {tpl.partNumber} · {tpl.subsystem}
                    </div>
                    <div className="font-mono text-[10px] text-sky-300 mt-0.5 tabular-nums">
                      {tpl.widthIn}&quot; × {tpl.heightIn}&quot; × {tpl.depthIn}&quot; · {tpl.designLoadLbf} lbf
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center: Live Shared 3D Parametric Viewport */}
          <div className="xl:col-span-5 space-y-2">
            <div className="border border-[#243244] bg-[#0b1017] rounded-md p-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 font-mono text-[11px]">
                {(['ISO', 'FRONT', 'TOP', 'DETAIL'] as StudioCameraPreset[]).map((cam) => (
                  <button
                    key={cam}
                    type="button"
                    onClick={() => {
                      setCameraPreset(cam);
                      setPresetTrigger((n) => n + 1);
                    }}
                    className={`px-2 py-1 rounded-sm border cursor-pointer ${
                      cameraPreset === cam
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-[#101721] border-[#223043] text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {cam}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 font-mono text-[11px]">
                {(['PBR', 'CUTAWAY / X-RAY', 'FEA STRESS', 'THERMAL'] as const).map((vm) => (
                  <button
                    key={vm}
                    type="button"
                    onClick={() => setViewportMode(vm)}
                    className={`px-2 py-1 rounded-sm border cursor-pointer ${
                      viewportMode === vm
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#101721] border-[#223043] text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {vm}
                  </button>
                ))}
              </div>
            </div>

            <StudioModelerViewport
              studioState={studioState}
              solidSpecs={solidSpecs}
              activeEngineSpec={loadedEngineSpec}
              sceneSubject="space-part-only"
              viewMode={viewportMode}
              cameraPreset={cameraPreset}
              presetTrigger={presetTrigger}
              onSelectPart={(partId) =>
                partId && onChangeStudioState((prev) => ({ ...prev, selectedPartId: partId }))
              }
              onRegisterGlbExport={(fn) => {
                spaceGlbExportRef.current = fn;
              }}
              onAssetNotice={(msg) => setTransferNotice(msg)}
              heightClass="h-[460px]"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-[#0d141d] border border-[#243244] rounded-sm font-mono text-[10px]">
              <span className="text-emerald-300">
                ISOLATED PART VIEWPORT · Showing ONLY {activeTemplate?.partNumber ?? 'Space Part'} ({solidSpecs.widthIn.toFixed(2)}&quot; × {solidSpecs.heightIn.toFixed(2)}&quot; × {solidSpecs.depthIn.toFixed(2)}&quot;)
              </span>
              <button
                type="button"
                data-testid="space-part-export-glb-btn"
                onClick={async () => {
                  const blob = await spaceGlbExportRef.current?.();
                  if (!blob) {
                    setTransferNotice('Unable to serialize space part .glb mesh right now.');
                    return;
                  }
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${activeTemplate?.partNumber ?? 'space-part'}.glb`;
                  a.click();
                  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                  setTransferNotice(`Exported AR/VR-ready GLB (${activeTemplate?.partNumber ?? 'space-part'}.glb).`);
                }}
                className="px-2 py-0.5 bg-sky-500/20 border border-sky-400/70 text-sky-200 hover:bg-sky-500/30 rounded-sm cursor-pointer"
              >
                Export AR/VR .glb
              </button>
            </div>

            {/* Live Mass / Volume / FoS Readout Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
              <div className="p-2.5 bg-[#0b1017] border border-[#243244] rounded-sm">
                <div className="text-[10px] text-slate-400">LIVE VOLUME</div>
                <div className="text-sky-300 font-bold tabular-nums">{mechanics.volumeIn3} in³</div>
                <div className="text-[9px] text-slate-500">DERIVED (Shared 3D)</div>
              </div>
              <div className="p-2.5 bg-[#0b1017] border border-[#243244] rounded-sm">
                <div className="text-[10px] text-slate-400">PART MASS</div>
                <div className="text-emerald-300 font-bold tabular-nums">{mechanics.massLbs} lbs</div>
                <div className="text-[9px] text-slate-500">{activeAlloy.name}</div>
              </div>
              <div className="p-2.5 bg-[#0b1017] border border-[#243244] rounded-sm">
                <div className="text-[10px] text-slate-400">PEAK STRESS</div>
                <div className="text-amber-300 font-bold tabular-nums">{mechanics.peakStressKsi} ksi</div>
                <div className="text-[9px] text-slate-500">Load {studioState.spaceDesignLoadLbf} lbf</div>
              </div>
              <div className="p-2.5 bg-[#0b1017] border border-[#243244] rounded-sm">
                <div className="text-[10px] text-slate-400">FACTOR OF SAFETY</div>
                <div className={`font-bold tabular-nums ${mechanics.loadRatedPass ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {mechanics.factorOfSafety}× ({mechanics.loadRatedPass ? 'PASS ≥1.5' : 'LOW FoS'})
                </div>
                <div className="text-[9px] text-slate-500">Yield {activeAlloy.yieldKsi} ksi</div>
              </div>
            </div>
          </div>

          {/* Right: Modeler Tools (Sketch Constraints, Editable Dimensions, Timeline, Material Picker) */}
          <div className="xl:col-span-4 border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-3">
            <div className="flex items-center justify-between border-b border-[#1d2837] pb-2">
              <div className="font-mono text-xs font-bold text-slate-100">PARAMETRIC PARAMETERS &amp; TIMELINE</div>
              <span className="px-2 py-0.5 bg-slate-950 border border-emerald-500/60 text-emerald-300 font-mono text-[10px] rounded-sm">
                SOLVED · {studioState.sketchConstraints.length} CONSTRAINTS
              </span>
            </div>

            {/* Editable Part Dimensions */}
            <div className="grid grid-cols-2 gap-2 font-mono text-xs">
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">Width (in)</span>
                <input
                  type="number"
                  step="0.125"
                  min="0.5"
                  aria-label="Space Part Width (in)"
                  value={solidSpecs.widthIn}
                  onChange={(e) => updatePartDimension('widthIn', parseFloat(e.target.value))}
                  className="w-full px-2 py-1 bg-[#101721] border border-[#2a394e] rounded-sm text-slate-100 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">Height (in)</span>
                <input
                  type="number"
                  step="0.125"
                  min="0.5"
                  aria-label="Space Part Height (in)"
                  value={solidSpecs.heightIn}
                  onChange={(e) => updatePartDimension('heightIn', parseFloat(e.target.value))}
                  className="w-full px-2 py-1 bg-[#101721] border border-[#2a394e] rounded-sm text-slate-100 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">Extrude Depth (in)</span>
                <input
                  type="number"
                  step="0.0625"
                  min="0.1"
                  aria-label="Space Part Depth (in)"
                  value={solidSpecs.depthIn}
                  onChange={(e) => updatePartDimension('depthIn', parseFloat(e.target.value))}
                  className="w-full px-2 py-1 bg-[#101721] border border-[#2a394e] rounded-sm text-slate-100 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">Design Load (lbf)</span>
                <input
                  type="number"
                  step="100"
                  min="50"
                  aria-label="Space Part Design Load (lbf)"
                  value={studioState.spaceDesignLoadLbf}
                  onChange={(e) =>
                    onChangeStudioState((prev) => ({
                      ...prev,
                      spaceDesignLoadLbf: Math.max(50, parseFloat(e.target.value) || 500),
                    }))
                  }
                  className="w-full px-2 py-1 bg-[#101721] border border-[#2a394e] rounded-sm text-amber-200 tabular-nums"
                />
              </label>
            </div>

            {/* Aerospace Material Picker */}
            <label className="block space-y-1 font-mono text-xs">
              <span className="text-[10px] text-slate-400">Aerospace Alloy Material Picker</span>
              <select
                aria-label="Space Part Material Picker"
                value={studioState.activeAlloyId}
                onChange={(e) => applyAlloyToActivePart(e.target.value)}
                className="w-full px-2 py-1.5 bg-[#101721] border border-[#2a394e] rounded-sm text-slate-100"
              >
                {AEROSPACE_MATRIX_ALLOYS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} — {a.yieldKsi} ksi yield ({a.certStatus})
                  </option>
                ))}
              </select>
            </label>

            {/* Quick Sketch Constraint Tool */}
            <div className="p-2 bg-[#101721] border border-[#223043] rounded-sm space-y-1.5 font-mono text-[11px]">
              <div className="text-slate-300 font-semibold">Sketch Plane: {studioState.activePlane}</div>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Constraint Selector"
                  value={constraintPick}
                  onChange={(e) => setConstraintPick(e.target.value as SketchConstraintType)}
                  className="flex-1 px-2 py-1 bg-[#0b1017] border border-[#2a394e] rounded-sm text-slate-200"
                >
                  {(['Coincident', 'Horizontal', 'Vertical', 'Parallel', 'Perpendicular', 'Tangent', 'Concentric', 'Equal', 'Fix'] as SketchConstraintType[]).map(
                    (c) => (
                      <option key={c} value={c}>{c}</option>
                    ),
                  )}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    onChangeStudioState((prev) => ({
                      ...prev,
                      sketchConstraints: [
                        ...prev.sketchConstraints,
                        { id: `c-aero-${Date.now()}`, type: constraintPick, entityIds: ['sk-rect'] },
                      ],
                    }))
                  }
                  className="px-2.5 py-1 bg-sky-500/20 border border-sky-400 text-sky-200 rounded-sm cursor-pointer"
                >
                  + Constraint
                </button>
              </div>
            </div>

            {/* Parametric Build Timeline */}
            <div className="space-y-1 font-mono text-[11px]">
              <div className="text-slate-400 text-[10px]">PARAMETRIC TIMELINE (CLICK TO SUPPRESS/RESTORE)</div>
              <div className="max-h-[160px] overflow-y-auto space-y-1">
                {studioState.features.map((ft, idx) => (
                  <button
                    key={ft.id}
                    type="button"
                    onClick={() =>
                      onChangeStudioState((prev) => ({
                        ...prev,
                        features: prev.features.map((f) =>
                          f.id === ft.id ? { ...f, suppressed: !f.suppressed } : f,
                        ),
                      }))
                    }
                    className={`w-full px-2 py-1 rounded-sm border flex items-center justify-between text-left cursor-pointer ${
                      ft.suppressed
                        ? 'bg-[#090d12] border-slate-700 text-slate-500 line-through'
                        : 'bg-[#101721] border-[#243244] text-slate-200 hover:border-sky-400'
                    }`}
                  >
                    <span>{idx + 1}. {ft.name}</span>
                    <span className="text-[10px] text-sky-400">{ft.kind}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODULE 2: AEROSPACE MATERIALS MATRIX */}
      {activeModule === 'materials' && (
        <div className="space-y-3">
          <div className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
            <div className="px-4 py-2.5 bg-[#101721] border-b border-[#243244] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-mono text-sm font-bold text-slate-100">
                  AEROSPACE MATERIALS MATRIX — DENSITY · YIELD STRENGTH · OPERATING TEMP
                </h2>
                <p className="font-mono text-[11px] text-slate-400">
                  Any unverified or layup-dependent value is flagged NEEDING RAY&apos;S MEASUREMENT — never invented.
                </p>
              </div>
              <span className="px-2.5 py-1 border border-rose-500/70 bg-rose-500/15 text-rose-200 font-mono text-xs rounded-sm font-semibold">
                {missingCertCount} MATERIAL CERTS FLAGGED MISSING
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead className="bg-[#0d141d] text-slate-400 border-b border-[#243244]">
                  <tr>
                    <th className="px-3 py-2">Alloy / Composite</th>
                    <th className="px-3 py-2">Density</th>
                    <th className="px-3 py-2">Yield / Tensile</th>
                    <th className="px-3 py-2">Max Operating Temp</th>
                    <th className="px-3 py-2">Cert Status</th>
                    <th className="px-3 py-2">Provenance</th>
                    <th className="px-3 py-2 text-right">Apply</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b2736]">
                  {AEROSPACE_MATRIX_ALLOYS.map((alloy) => {
                    const isSelected = studioState.activeAlloyId === alloy.id;
                    return (
                      <tr
                        key={alloy.id}
                        className={isSelected ? 'bg-sky-500/10' : 'hover:bg-[#101721]'}
                      >
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-100">{alloy.name}</div>
                          <div className="text-[10px] text-slate-400">{alloy.family}</div>
                        </td>
                        <td className="px-3 py-2.5 tabular-nums text-slate-200">
                          {alloy.densityLbIn3.toFixed(3)} lb/in³ ({alloy.densityGcm3.toFixed(2)} g/cm³)
                        </td>
                        <td className="px-3 py-2.5 tabular-nums text-sky-300">
                          {alloy.yieldKsi} ksi yield / {alloy.tensileKsi} ksi UTS
                        </td>
                        <td className="px-3 py-2.5">
                          {alloy.maxOperatingTempF !== null ? (
                            <span className="text-emerald-300 tabular-nums">{alloy.maxOperatingTempF}°F</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-sm border border-rose-500/70 bg-rose-500/15 text-rose-300 text-[10px] font-bold">
                              NEEDING RAY&apos;S MEASUREMENT
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-sm border text-[10px] font-bold ${
                              alloy.certStatus === 'CERTIFIED'
                                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                                : 'border-rose-500/80 bg-rose-500/20 text-rose-200'
                            }`}
                          >
                            {alloy.certStatus}
                          </span>
                          <div className="text-[10px] text-slate-400 mt-0.5">{alloy.certNote}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`px-1.5 py-0.5 rounded-sm border text-[10px] ${provenanceStyle(alloy.provenance)}`}>
                            {alloy.provenance}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => applyAlloyToActivePart(alloy.id)}
                            className={`px-2.5 py-1 rounded-sm border text-[11px] cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                                : 'bg-[#101721] border-[#2c3d52] text-slate-200 hover:border-sky-400'
                            }`}
                          >
                            {isSelected ? 'ACTIVE' : 'Apply to Part'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Material Certs Audit Panel */}
          <div className="border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-2">
            <div className="font-mono text-xs font-bold text-amber-300">
              MATERIAL CERTS STATUS PANEL (ALL SHOP STOCK &amp; BENCH ALLOYS)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 font-mono text-[11px]">
              {AERO_MATERIALS.map((mat) => (
                <div
                  key={mat.code}
                  className={`p-2 rounded-sm border flex items-center justify-between gap-2 ${
                    mat.certStatus === 'MISSING CERT'
                      ? 'border-rose-500/70 bg-rose-500/10 text-rose-200'
                      : 'border-[#243244] bg-[#101721] text-slate-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{mat.code}: {mat.name}</div>
                    <div className="text-[10px] text-slate-400">{mat.yieldKsi} ksi · {mat.maxTempF}°F</div>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded-sm border text-[9px] shrink-0 font-bold ${
                      mat.certStatus === 'MISSING CERT'
                        ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                        : 'border-emerald-500/60 text-emerald-300'
                    }`}
                  >
                    {mat.certStatus}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODULE 3: AREA 9 ENGINES & TRANSMISSIONS (96 ENGINES) */}
      {activeModule === 'area9' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-5 border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-3">
            <div className="border-b border-[#1d2837] pb-2">
              <h2 className="font-mono text-sm font-bold text-slate-100">
                AREA 9 ENGINE SHOWROOM ({AREA9_ENGINES_96.length} BUILT 3D ENGINES)
              </h2>
              <p className="font-mono text-[11px] text-slate-400">
                Default: SBC 350 + TH350. Live envelope fit-check against current Space Part ({activeTemplate?.name ?? 'Custom Flange'}).
              </p>
            </div>

            <div className="space-y-2.5 font-mono text-xs">
              <label className="block space-y-1">
                <span className="text-[10px] text-slate-400">Filter Engine Family</span>
                <select
                  aria-label="Area 9 Family Filter"
                  value={engineFamilyFilter}
                  onChange={(e) => setEngineFamilyFilter(e.target.value)}
                  className="w-full px-2 py-1.5 bg-[#101721] border border-[#2a394e] rounded-sm text-slate-200"
                >
                  {area9Families.map((f) => (
                    <option key={f} value={f}>{f === 'ALL' ? `All Families (${AREA9_ENGINES_96.length})` : f}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] text-slate-400">Area 9 Engine Selector (96-Engine Library)</span>
                <select
                  aria-label="Area 9 Engine Selector"
                  data-testid="area9-engine-select"
                  value={selectedArea9Engine.id}
                  onChange={(e) => onSelectEngine(e.target.value)}
                  className="w-full px-2 py-1.5 bg-[#101721] border border-sky-500/60 rounded-sm text-sky-100"
                >
                  {filteredArea9Engines.map((eng) => (
                    <option key={eng.id} value={eng.id}>
                      #{String(eng.index).padStart(2, '0')} · {eng.name} ({eng.ci} CID · {eng.hp} HP) [3D]
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] text-slate-400">Transmission Selector (20 Units)</span>
                <select
                  aria-label="Area 9 Transmission Selector"
                  data-testid="area9-transmission-select"
                  value={selectedTransmissionId}
                  onChange={(e) => onSelectTransmission(e.target.value)}
                  className="w-full px-2 py-1.5 bg-[#101721] border border-[#2a394e] rounded-sm text-slate-100"
                >
                  {AEROFORGE_TRANSMISSIONS_20.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.name} — 1st {tr.firstGear}:1 · Max {tr.maxTorqueLbFt} lb-ft
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Selected Engine Telemetry */}
            <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm font-mono text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sky-300">{selectedArea9Engine.name}</span>
                <span className={`px-1.5 py-0.5 text-[10px] border rounded-sm ${provenanceStyle(selectedArea9Engine.provenance)}`}>
                  {selectedArea9Engine.provenance}
                </span>
              </div>
              <div className="text-[11px] text-slate-300 tabular-nums">
                {selectedArea9Engine.ci} CID · {selectedArea9Engine.hp} HP · {selectedArea9Engine.tq} lb-ft · {selectedArea9Engine.massLbs} lbs
              </div>
              <div className="text-[11px] text-slate-400">
                Material: {selectedArea9Engine.material} · 3D Model: {selectedArea9Engine.isBuilt3d ? 'BUILT 3D MODEL' : 'Proxy'}
              </div>
            </div>

            {/* Live Fit-Check Panel */}
            <div
              data-testid="area9-fit-check-card"
              className={`p-3 rounded-sm border font-mono text-xs space-y-2 ${
                area9FitCheck.verdict === 'FIT VERIFIED'
                  ? 'border-emerald-500/70 bg-emerald-500/10'
                  : area9FitCheck.verdict === 'INTERFERENCE'
                    ? 'border-rose-500/80 bg-rose-500/15'
                    : 'border-amber-500/70 bg-amber-500/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-100">PART FIT-CHECK VERDICT</span>
                <span className="font-bold text-amber-200">{area9FitCheck.verdict}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                <div>
                  <div className="text-slate-400 text-[10px]">CLEARANCE</div>
                  <div className="text-slate-100 font-semibold">{area9FitCheck.mountClearanceIn}&quot;</div>
                </div>
                <div>
                  <div className="text-slate-400 text-[10px]">TOTAL MASS</div>
                  <div className="text-slate-100 font-semibold">{area9FitCheck.combinedMassLbs} lbs</div>
                </div>
                <div>
                  <div className="text-slate-400 text-[10px]">HP / LB</div>
                  <div className="text-sky-300 font-semibold">{area9FitCheck.powerToWeightRatio}</div>
                </div>
              </div>
              <ul className="space-y-1 text-[10px] text-slate-300 list-disc pl-4">
                {area9FitCheck.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-2">
            <RealisticEngineViewport
              engineId={selectedArea9Engine.model3dProfileId}
              viewMode="PBR"
              onSelectPart={() => {}}
              heightClass="h-[520px]"
            />
          </div>
        </div>
      )}

      {/* MODULE 4: PHOENIX HOVER VEHICLE (CREWED FLYING CRAFT) */}
      {activeModule === 'phoenix-craft' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-8 space-y-2">
            <div className="border border-[#243244] bg-[#0b1017] rounded-md p-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'EXTERIOR_ISO', label: 'Exterior Iso' },
                    { id: 'CABIN_INTERIOR', label: 'Cabin Interior' },
                    { id: 'FRONT', label: 'Front' },
                    { id: 'TOP', label: 'Top' },
                  ] as Array<{ id: PhoenixCameraView; label: string }>
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => {
                      setPhoenixCamera(cam.id);
                      setPhoenixCamTrigger((n) => n + 1);
                      setEmptyDesignRoom(false);
                    }}
                    className={`px-2.5 py-1 rounded-sm border cursor-pointer ${
                      phoenixCamera === cam.id && !emptyDesignRoom
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-[#101721] border-[#223043] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setHoverActive((v) => !v)}
                  className={`px-2.5 py-1 rounded-sm border cursor-pointer ${
                    hoverActive
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-[#101721] border-[#223043] text-slate-400'
                  }`}
                >
                  {hoverActive ? 'Thrusters: ON' : 'Thrusters: OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setCanopyOpen((v) => !v)}
                  className={`px-2.5 py-1 rounded-sm border cursor-pointer ${
                    canopyOpen
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#101721] border-[#223043] text-slate-300'
                  }`}
                >
                  {canopyOpen ? 'Close Canopy' : 'Open Canopy'}
                </button>
                <button
                  type="button"
                  onClick={() => setPhoenixCutaway((v) => !v)}
                  className={`px-2.5 py-1 rounded-sm border cursor-pointer ${
                    phoenixCutaway
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#101721] border-[#223043] text-slate-300'
                  }`}
                >
                  Cutaway Hull
                </button>
                <button
                  type="button"
                  onClick={() => setEmptyDesignRoom((v) => !v)}
                  className={`px-2.5 py-1 rounded-sm border cursor-pointer ${
                    emptyDesignRoom
                      ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                      : 'bg-[#101721] border-[#223043] text-slate-300'
                  }`}
                >
                  {emptyDesignRoom ? 'Load Phoenix Craft' : 'Empty Room'}
                </button>
              </div>
            </div>

            <PhoenixHoverViewport
              cameraView={phoenixCamera}
              viewTrigger={phoenixCamTrigger}
              hoverActive={hoverActive}
              canopyOpen={canopyOpen}
              cutawayMode={phoenixCutaway}
              emptyRoom={emptyDesignRoom}
              activeSpacePartId={studioState.activeSpacePartId}
              solidSpecs={solidSpecs}
              heightClass="h-[500px]"
            />
          </div>

          <div className="lg:col-span-4 border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-3 font-mono text-xs">
            <div className="border-b border-[#1d2837] pb-2">
              <div className="text-amber-300 font-bold text-sm">{PHOENIX_CRAFT_SPECS.designation}</div>
              <div className="text-emerald-300 text-[11px] font-semibold mt-0.5">
                {PHOENIX_CRAFT_SPECS.classification}
              </div>
            </div>

            <div className="space-y-2 text-[11px]">
              <div className="p-2 bg-[#101721] border border-[#243244] rounded-sm">
                <div className="text-slate-400 text-[10px]">CABIN ARCHITECTURE</div>
                <div className="text-slate-100">{PHOENIX_CRAFT_SPECS.crewCapacity}</div>
                <div className="text-amber-300 mt-0.5">{PHOENIX_CRAFT_SPECS.cabinDimsEstimate}</div>
              </div>
              <div className="p-2 bg-[#101721] border border-[#243244] rounded-sm">
                <div className="text-slate-400 text-[10px]">PROPULSION &amp; ENVELOPE</div>
                <div className="text-slate-100">{PHOENIX_CRAFT_SPECS.propulsionLayout}</div>
                <div className="text-slate-300 mt-0.5">{PHOENIX_CRAFT_SPECS.overallEnvelopeEstimate}</div>
                <div className="text-amber-300 mt-0.5">{PHOENIX_CRAFT_SPECS.emptyWeightEstimate}</div>
              </div>
              <div className="p-2 bg-[#101721] border border-[#243244] rounded-sm">
                <div className="text-slate-400 text-[10px]">GOLD PHOENIX EMBLEM &amp; MOUNTED PART</div>
                <div className="text-slate-200">{PHOENIX_CRAFT_SPECS.emblemNote}</div>
                <div className="text-sky-300 mt-1">
                  Starboard Hardpoint Synced: {activeTemplate?.name ?? 'Custom Flange'} ({solidSpecs.widthIn.toFixed(2)}&quot; × {solidSpecs.heightIn.toFixed(2)}&quot;)
                </div>
              </div>
            </div>

            {/* Required Render Invention Guard */}
            <div
              data-testid="render-invention-guard"
              className="p-3 rounded-sm border border-amber-500/70 bg-amber-500/10 text-amber-200 text-[11px] space-y-1"
            >
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                RENDER PROVENANCE GUARD
              </div>
              <p>{PHOENIX_CRAFT_SPECS.renderInventionGuard}</p>
            </div>
          </div>
        </div>
      )}

      {/* MODULE 5: MANUFACTURING PROCESSES & VERIFICATION GATE */}
      {activeModule === 'manufacturing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          {/* Left: 5 Manufacturing Processes */}
          <div className="lg:col-span-5 border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-3 font-mono text-xs">
            <div className="font-bold text-slate-100 border-b border-[#1d2837] pb-2">
              5 MANUFACTURING PROCESSES &amp; TOLERANCES
            </div>
            <div className="space-y-1.5">
              {MANUFACTURING_PROCESSES.map((proc) => (
                <button
                  key={proc.id}
                  type="button"
                  onClick={() => setActiveProcess(proc.id)}
                  className={`w-full text-left p-2 rounded-sm border cursor-pointer ${
                    activeProcess === proc.id
                      ? 'bg-sky-500/15 border-sky-400 text-slate-100'
                      : 'bg-[#101721] border-[#223043] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="font-semibold">{proc.name}</div>
                  <div className="text-[10px] text-sky-300 mt-0.5">
                    Tol: {proc.toleranceRange} · Finish: {proc.surfaceFinish}
                  </div>
                </button>
              ))}
            </div>

            <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-1.5">
              <div className="font-bold text-amber-300">{activeProcessSpec.name}</div>
              <div className="text-[11px] text-slate-300">{activeProcessSpec.notes}</div>
              <div className="space-y-1 pt-1">
                {activeProcessSpec.parameters.map((param) => (
                  <div key={param.label} className="flex items-center justify-between gap-2 text-[11px] border-t border-[#1c2635] pt-1">
                    <span className="text-slate-400">{param.label}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-100">{param.value}</span>
                      <span className={`px-1 text-[9px] border rounded-sm ${provenanceStyle(param.provenance)}`}>
                        {param.provenance}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Shop Release Verification Gate + CAM G-Code + Bidirectional MBD/STL/DXF */}
          <div className="lg:col-span-7 space-y-3 font-mono text-xs">
            <div className="border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1d2837] pb-2">
                <div className="flex items-center gap-2 font-bold text-slate-100">
                  {shopGate.unlocked ? (
                    <Unlock className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Lock className="w-4 h-4 text-rose-400" />
                  )}
                  CAM &amp; RELEASE-FOR-SHOP VERIFICATION GATE
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="verify-all-dims-btn"
                    onClick={() =>
                      onChangeStudioState((prev) => ({
                        ...prev,
                        verifiedDims: {
                          widthVerified: true,
                          heightVerified: true,
                          depthVerified: true,
                          holeVerified: true,
                        },
                      }))
                    }
                    className="px-2.5 py-1 bg-emerald-500/20 border border-emerald-400 text-emerald-200 rounded-sm text-[11px] cursor-pointer"
                  >
                    Verify All 4 Dimensions
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeStudioState((prev) => ({
                        ...prev,
                        verifiedDims: {
                          widthVerified: true,
                          heightVerified: true,
                          depthVerified: false,
                          holeVerified: false,
                        },
                      }))
                    }
                    className="px-2 py-1 bg-[#101721] border border-[#2a394e] text-slate-300 rounded-sm text-[11px] cursor-pointer"
                  >
                    Reset Lock
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { key: 'widthVerified', label: `Width ${solidSpecs.widthIn.toFixed(3)}"` },
                    { key: 'heightVerified', label: `Height ${solidSpecs.heightIn.toFixed(3)}"` },
                    { key: 'depthVerified', label: `Depth ${solidSpecs.depthIn.toFixed(3)}"` },
                    { key: 'holeVerified', label: `Hole Ø${solidSpecs.holeDiaIn.toFixed(3)}"` },
                  ] as const
                ).map((item) => {
                  const checked = studioState.verifiedDims[item.key];
                  return (
                    <label
                      key={item.key}
                      className={`p-2 rounded-sm border flex items-center gap-2 cursor-pointer ${
                        checked
                          ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200'
                          : 'border-rose-500/60 bg-rose-500/10 text-rose-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          onChangeStudioState((prev) => ({
                            ...prev,
                            verifiedDims: { ...prev.verifiedDims, [item.key]: e.target.checked },
                          }))
                        }
                      />
                      <span className="text-[11px]">{item.label}</span>
                    </label>
                  );
                })}
              </div>

              <div
                className={`p-2.5 rounded-sm border text-[11px] ${
                  shopGate.unlocked
                    ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-500/80 bg-rose-500/15 text-rose-200'
                }`}
              >
                {shopGate.unlocked
                  ? shopGate.reason
                  : 'No CAM and no Release-for-Shop while any dimension is unverified.'}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-amber-300 font-semibold text-[11px]">
                  Verify on the machine before running.
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="release-for-shop-btn"
                    disabled={!shopGate.unlocked}
                    onClick={() =>
                      setShopReleaseMsg(
                        `RELEASED FOR SHOP: ${activeTemplate?.partNumber ?? 'CUSTOM'} (${activeAlloy.name}) — Verify on the machine before running.`,
                      )
                    }
                    className={`px-3 py-1.5 rounded-sm border font-semibold ${
                      shopGate.unlocked
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400 cursor-pointer'
                        : 'bg-[#101721] border-slate-700 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Release-for-Shop
                  </button>
                  <button
                    type="button"
                    data-testid="export-gcode-btn"
                    disabled={!shopGate.unlocked}
                    onClick={() =>
                      triggerTextFileDownload(
                        `${activeTemplate?.partNumber ?? 'polyforge'}-verify-on-machine.nc`,
                        `; Verify on the machine before running.\n${gcodePreview.code}`,
                        'text/plain',
                      )
                    }
                    className={`px-3 py-1.5 rounded-sm border inline-flex items-center gap-1.5 ${
                      shopGate.unlocked
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200 cursor-pointer'
                        : 'bg-[#101721] border-slate-700 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" /> Export G-Code (.NC)
                  </button>
                </div>
              </div>

              {shopReleaseMsg && (
                <div className="p-2 bg-emerald-500/15 border border-emerald-400 text-emerald-200 rounded-sm text-[11px]">
                  {shopReleaseMsg}
                </div>
              )}

              <pre className="p-2.5 bg-[#070a0f] border border-[#1d2837] rounded-sm text-[10px] text-slate-300 max-h-[150px] overflow-y-auto">
                {shopGate.unlocked
                  ? `; Verify on the machine before running.\n${gcodePreview.code}`
                  : '; CAM G-CODE LOCKED — No CAM and no Release-for-Shop while any dimension is unverified.'}
              </pre>
            </div>

            {/* Bidirectional Transfer: MBD JSON + STL + DXF */}
            <div className="border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-2.5">
              <div className="font-bold text-slate-100">
                BIDIRECTIONAL MBD JSON + STL + DXF TRANSFER WITH 3D MODEL
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    triggerTextFileDownload(
                      `${activeTemplate?.partNumber ?? 'part'}.mbd.json`,
                      buildAerospaceMbdPacket(studioState, solidSpecs, activeAlloy, mechanics),
                      'application/json',
                    )
                  }
                  className="px-2.5 py-1.5 bg-[#101721] border border-[#2a394e] text-sky-300 rounded-sm inline-flex items-center gap-1.5 hover:border-sky-400 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export MBD JSON
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextFileDownload(
                      `${activeTemplate?.partNumber ?? 'part'}.stl`,
                      buildCurrentStlText(),
                      'model/stl',
                    )
                  }
                  className="px-2.5 py-1.5 bg-[#101721] border border-[#2a394e] text-emerald-300 rounded-sm inline-flex items-center gap-1.5 hover:border-emerald-400 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export STL
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextFileDownload(
                      `${activeTemplate?.partNumber ?? 'part'}.dxf`,
                      buildCurrentDxfText(),
                      'application/dxf',
                    )
                  }
                  className="px-2.5 py-1.5 bg-[#101721] border border-[#2a394e] text-amber-300 rounded-sm inline-flex items-center gap-1.5 hover:border-amber-400 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export DXF
                </button>

                <input
                  ref={packetInputRef}
                  type="file"
                  accept=".json,.stl,.dxf"
                  onChange={handleFileInputImport}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => packetInputRef.current?.click()}
                  className="px-2.5 py-1.5 bg-sky-500/20 border border-sky-400 text-sky-200 rounded-sm inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" /> Import MBD / STL / DXF File
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handlePacketImport(
                      JSON.stringify({
                        partId: 'docking-flange',
                        partName: 'Docking Flange Packet Sync',
                        alloyId: 'alloy-ti-6al4v',
                        dimensions: { widthIn: 9.25, heightIn: 9.25, depthIn: 0.875, holeDiaIn: 0.4375 },
                      }),
                      'mbd',
                    )
                  }
                  className="px-2.5 py-1.5 bg-[#101721] border border-[#2c3d52] text-slate-200 rounded-sm hover:border-amber-400 cursor-pointer"
                >
                  Round-Trip Test MBD Import
                </button>
              </div>
              {transferNotice && (
                <div className="p-2 bg-sky-500/10 border border-sky-500/50 text-sky-200 rounded-sm text-[11px]">
                  {transferNotice}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODULE 6: DESIGN ROOM & DRAWING */}
      {activeModule === 'design-room' && (
        <div className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden font-mono text-xs">
          {/* Always-Visible Plain-Verb Room Tabs */}
          <div className="px-3 py-2 bg-[#101721] border-b border-[#243244] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Design Room Plain-Verb Tabs">
              {DESIGN_ROOM_TABS.map((rt) => (
                <button
                  key={rt.id}
                  type="button"
                  role="tab"
                  aria-selected={roomTab === rt.id}
                  onClick={() => setRoomTab(rt.id)}
                  className={`px-3 py-1.5 rounded-sm border font-semibold cursor-pointer ${
                    roomTab === rt.id
                      ? 'bg-sky-500 text-slate-950 border-sky-400'
                      : 'bg-[#0b1017] border-[#263549] text-slate-300 hover:border-sky-400'
                  }`}
                >
                  {rt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setEmptyDesignRoom((v) => !v)}
              className={`px-2.5 py-1 rounded-sm border text-[11px] cursor-pointer ${
                emptyDesignRoom
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                  : 'bg-[#0b1017] border-[#263549] text-slate-300'
              }`}
            >
              {emptyDesignRoom ? 'Load First Product: Phoenix Hover Craft' : 'Reset to Empty Design Room'}
            </button>
          </div>

          <div className="p-3">
            {/* Room Tab 1: INSPECT */}
            {roomTab === 'inspect' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-7">
                  <PhoenixHoverViewport
                    cameraView={phoenixCamera}
                    viewTrigger={phoenixCamTrigger}
                    hoverActive={hoverActive}
                    canopyOpen={canopyOpen}
                    cutawayMode={phoenixCutaway}
                    emptyRoom={emptyDesignRoom}
                    activeSpacePartId={studioState.activeSpacePartId}
                    solidSpecs={solidSpecs}
                    heightClass="h-[420px]"
                  />
                </div>
                <div className="lg:col-span-5 space-y-2.5">
                  <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm">
                    <div className="text-amber-300 font-bold">
                      {emptyDesignRoom ? 'EMPTY DESIGN ROOM READY' : 'FIRST PRODUCT: PHOENIX HOVER CRAFT'}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Room tabs stay visible at all times. Toggle Empty Room or inspect the active Space Part below in sync with Modeler, Draft, Render, and Video.
                    </div>
                  </div>
                  <StudioModelerViewport
                    studioState={studioState}
                    solidSpecs={solidSpecs}
                    sceneSubject="space-part-only"
                    onAssetNotice={(msg) => setTransferNotice(msg)}
                    heightClass="h-[310px]"
                  />
                </div>
              </div>
            )}

            {/* Room Tab 2: DRAW (Bidirectional Technical Drawing Sheet) */}
            {roomTab === 'draw' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-4 space-y-2.5 p-3 bg-[#101721] border border-[#243244] rounded-sm">
                  <div className="font-bold text-sky-300">BIDIRECTIONAL DRAWING -&gt; 3D MODEL</div>
                  <p className="text-[11px] text-slate-400">
                    Edit any drawing callout below to update the 3D solid live across Aerospace Studio &amp; PolyForge Studio.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Sheet Width (in)</span>
                      <input
                        type="number"
                        step="0.125"
                        value={solidSpecs.widthIn}
                        onChange={(e) => updatePartDimension('widthIn', parseFloat(e.target.value))}
                        className="w-full px-2 py-1 bg-[#0b1017] border border-[#2a394e] rounded-sm text-slate-100 tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Sheet Height (in)</span>
                      <input
                        type="number"
                        step="0.125"
                        value={solidSpecs.heightIn}
                        onChange={(e) => updatePartDimension('heightIn', parseFloat(e.target.value))}
                        className="w-full px-2 py-1 bg-[#0b1017] border border-[#2a394e] rounded-sm text-slate-100 tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Extrude Depth (in)</span>
                      <input
                        type="number"
                        step="0.0625"
                        value={solidSpecs.depthIn}
                        onChange={(e) => updatePartDimension('depthIn', parseFloat(e.target.value))}
                        className="w-full px-2 py-1 bg-[#0b1017] border border-[#2a394e] rounded-sm text-slate-100 tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Bolt Hole Ø (in)</span>
                      <input
                        type="number"
                        step="0.03125"
                        value={solidSpecs.holeDiaIn}
                        onChange={(e) => updatePartDimension('holeDiaIn', parseFloat(e.target.value))}
                        className="w-full px-2 py-1 bg-[#0b1017] border border-[#2a394e] rounded-sm text-slate-100 tabular-nums"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => onJumpToStudioModule('draft')}
                    className="w-full py-1.5 bg-sky-500/20 border border-sky-400 text-sky-200 rounded-sm cursor-pointer"
                  >
                    Open Full QCAD Draft Sheet
                  </button>
                </div>

                <div className="lg:col-span-8 bg-[#f8fafc] border border-slate-400 rounded-sm p-2">
                  <svg viewBox="0 0 560 280" className="w-full h-[360px]" aria-label="Bidirectional Engineering Drawing">
                    <rect x="6" y="6" width="548" height="268" fill="#ffffff" stroke="#0f172a" strokeWidth="1.5" />
                    <text x="18" y="24" fontSize="11" fill="#0f172a" fontWeight="bold" fontFamily="monospace">
                      ASME Y14.5 THIRD-ANGLE · {activeTemplate?.name ?? 'Custom Flange'} ({activeAlloy.name})
                    </text>

                    {/* Front View */}
                    <g transform="translate(45, 55)">
                      <rect
                        x="0"
                        y="0"
                        width={Math.min(180, solidSpecs.widthIn * 16)}
                        height={Math.min(140, solidSpecs.heightIn * 16)}
                        rx={Math.min(16, solidSpecs.filletRIn * 16)}
                        fill="#e2e8f0"
                        stroke="#0f172a"
                        strokeWidth="1.6"
                      />
                      <circle
                        cx={Math.min(180, solidSpecs.widthIn * 16) / 2}
                        cy={Math.min(140, solidSpecs.heightIn * 16) / 2}
                        r={Math.max(8, Math.min(45, solidSpecs.holeDiaIn * 18))}
                        fill="#ffffff"
                        stroke="#0f172a"
                        strokeWidth="1.2"
                      />
                      <text x="0" y="-8" fontSize="9" fill="#0369a1" fontFamily="monospace">
                        FRONT · W = {solidSpecs.widthIn.toFixed(3)}&quot; × H = {solidSpecs.heightIn.toFixed(3)}&quot;
                      </text>
                    </g>

                    {/* Side View */}
                    <g transform="translate(310, 55)">
                      <rect
                        x="0"
                        y="0"
                        width={Math.max(18, Math.min(110, solidSpecs.depthIn * 36))}
                        height={Math.min(140, solidSpecs.heightIn * 16)}
                        fill="#cbd5e1"
                        stroke="#0f172a"
                        strokeWidth="1.6"
                      />
                      <text x="0" y="-8" fontSize="9" fill="#0369a1" fontFamily="monospace">
                        SIDE · DEPTH = {solidSpecs.depthIn.toFixed(3)}&quot;
                      </text>
                    </g>

                    {/* Title Block */}
                    <rect x="315" y="218" width="232" height="48" fill="#f1f5f9" stroke="#0f172a" strokeWidth="1" />
                    <text x="323" y="234" fontSize="9" fill="#0f172a" fontWeight="bold" fontFamily="monospace">
                      MASS: {mechanics.massLbs} lbs · FoS {mechanics.factorOfSafety}×
                    </text>
                    <text x="323" y="249" fontSize="8.5" fill="#334155" fontFamily="monospace">
                      GATE: {shopGate.unlocked ? 'VERIFIED' : 'NEEDING RAY\'S MEASUREMENT'}
                    </text>
                  </svg>
                </div>
              </div>
            )}

            {/* Room Tab 3: SCALE PHOTO (Image-to-3D Chain) */}
            {roomTab === 'scale-photo' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-4 space-y-2.5 p-3 bg-[#101721] border border-[#243244] rounded-sm">
                  <div className="font-bold text-amber-300">PHOTO SCALE ROOM (IMAGE-TO-3D CHAIN)</div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPhotoPickTarget('ref')}
                      className={`px-2 py-1 rounded-sm border cursor-pointer ${
                        photoPickTarget === 'ref'
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-[#0b1017] border-[#263549] text-slate-300'
                      }`}
                    >
                      1. Pick Calibration Span ({photoPoints.length}/2)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoPickTarget('feature')}
                      className={`px-2 py-1 rounded-sm border cursor-pointer ${
                        photoPickTarget === 'feature'
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-[#0b1017] border-[#263549] text-slate-300'
                      }`}
                    >
                      2. Pick Feature Span ({featurePoints.length}/2)
                    </button>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-400">Known Calibration Reference (in)</span>
                    <input
                      type="number"
                      step="0.25"
                      min="0.5"
                      value={photoRefKnownIn}
                      onChange={(e) => setPhotoRefKnownIn(Math.max(0.5, parseFloat(e.target.value) || 10))}
                      className="w-full px-2 py-1 bg-[#0b1017] border border-[#2a394e] rounded-sm text-amber-200 tabular-nums"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-400">Upload Reference Photo (Optional)</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          try {
                            const nextUrl = URL.createObjectURL(f);
                            setUploadedPhotoUrl(nextUrl);
                          } catch {
                            setTransferNotice(`Could not read photo "${f.name}".`);
                          }
                        }
                        e.target.value = '';
                      }}
                      className="w-full text-[11px] text-slate-300"
                    />
                  </label>

                  <div className="p-2 bg-[#0b1017] border border-[#263549] rounded-sm space-y-1 tabular-nums">
                    <div>Scale: {inPerPx.toFixed(5)} in/px ({refPxDist.toFixed(1)} px span)</div>
                    <div className="text-sky-300 font-bold">
                      Measured Feature -&gt; {scaledFeatureIn.toFixed(3)}&quot;
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid="push-photo-scale-btn"
                    onClick={() => updatePartDimension('widthIn', scaledFeatureIn)}
                    className="w-full py-1.5 bg-emerald-500 text-slate-950 font-bold rounded-sm border border-emerald-400 cursor-pointer"
                  >
                    Push {scaledFeatureIn.toFixed(3)}&quot; to 3D Model Width
                  </button>
                </div>

                <div className="lg:col-span-8 bg-[#070a0f] border border-[#243244] rounded-sm p-2">
                  <svg
                    viewBox="0 0 520 240"
                    onClick={handlePhotoSvgClick}
                    className="w-full h-[320px] cursor-crosshair bg-[#0d141d]"
                    aria-label="Photo Scale Calibration Canvas"
                  >
                    {uploadedPhotoUrl ? (
                      <image href={uploadedPhotoUrl} x="0" y="0" width="520" height="240" preserveAspectRatio="xMidYMid meet" />
                    ) : (
                      <g>
                        <rect x="65" y="135" width="390" height="42" rx="18" fill="#1e293b" stroke="#64748b" />
                        <polygon points="150,135 205,78 315,78 365,135" fill="#334155" stroke="#94a3b8" />
                        <circle cx="120" cy="145" r="24" fill="#0f172a" stroke="#f59e0b" />
                        <circle cx="400" cy="145" r="24" fill="#0f172a" stroke="#f59e0b" />
                        <text x="16" y="20" fontSize="10" fill="#94a3b8" fontFamily="monospace">
                          BUILT-IN PHOENIX REFERENCE PROFILE (CLICK TO RE-PLACE POINTS)
                        </text>
                      </g>
                    )}

                    {photoPoints.length === 2 && (
                      <line
                        x1={photoPoints[0].x}
                        y1={photoPoints[0].y}
                        x2={photoPoints[1].x}
                        y2={photoPoints[1].y}
                        stroke="#f59e0b"
                        strokeWidth="2"
                      />
                    )}
                    {photoPoints.map((pt, i) => (
                      <circle key={`ref-${i}`} cx={pt.x} cy={pt.y} r="5" fill="#f59e0b" />
                    ))}

                    {featurePoints.length === 2 && (
                      <line
                        x1={featurePoints[0].x}
                        y1={featurePoints[0].y}
                        x2={featurePoints[1].x}
                        y2={featurePoints[1].y}
                        stroke="#38bdf8"
                        strokeWidth="2.5"
                      />
                    )}
                    {featurePoints.map((pt, i) => (
                      <circle key={`feat-${i}`} cx={pt.x} cy={pt.y} r="5" fill="#38bdf8" />
                    ))}
                  </svg>
                </div>
              </div>
            )}

            {/* Room Tab 4: MEASURE */}
            {roomTab === 'measure' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-5 p-3 bg-[#101721] border border-[#243244] rounded-sm space-y-2">
                  <div className="font-bold text-sky-300 flex items-center gap-1.5">
                    <Ruler className="w-4 h-4" /> CALIPER MEASURE &amp; FIT-CHECK TOOL
                  </div>
                  <div className="text-slate-300 tabular-nums">
                    Caliper Pick Distance: <span className="text-emerald-300 font-bold">{measureIn}&quot;</span>
                  </div>
                  <div className="p-2 bg-[#0b1017] border border-[#263549] rounded-sm space-y-1">
                    <div>Active Engine: {selectedArea9Engine.name}</div>
                    <div>Transmission: {selectedTransmissionId}</div>
                    <div>Fit-Check Verdict: <span className="text-amber-300 font-bold">{area9FitCheck.verdict}</span></div>
                    <div>Mount Rail Clearance: {area9FitCheck.mountClearanceIn}&quot;</div>
                  </div>
                </div>
                <div className="lg:col-span-7 bg-[#070a0f] border border-[#243244] rounded-sm p-2">
                  <svg
                    viewBox="0 0 440 220"
                    onClick={handleMeasureSvgClick}
                    className="w-full h-[260px] cursor-crosshair bg-[#0d141d]"
                    aria-label="Interactive Measure Canvas"
                  >
                    <rect x="85" y="45" width="270" height="130" rx="8" fill="#1e293b" stroke="#64748b" />
                    <circle cx="220" cy="110" r="34" fill="#0f172a" stroke="#38bdf8" />
                    {measurePts.length === 2 && (
                      <line
                        x1={measurePts[0].x}
                        y1={measurePts[0].y}
                        x2={measurePts[1].x}
                        y2={measurePts[1].y}
                        stroke="#10b981"
                        strokeWidth="2.5"
                      />
                    )}
                    {measurePts.map((pt, i) => (
                      <circle key={i} cx={pt.x} cy={pt.y} r="5" fill="#10b981" />
                    ))}
                    <text x="14" y="20" fontSize="10" fill="#94a3b8" fontFamily="monospace">
                      CLICK ANY TWO POINTS TO MEASURE IN-SCALE · LAST: {measureIn}&quot;
                    </text>
                  </svg>
                </div>
              </div>
            )}

            {/* Room Tab 5: TRANSFER */}
            {roomTab === 'transfer' && (
              <div className="space-y-3">
                <div className="text-slate-300">
                  Bidirectional Transfer Packet (MBD JSON + STL + DXF) updates the live 3D model, Draft sheet, Render, and Video simultaneously.
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      triggerTextFileDownload(
                        `${activeTemplate?.partNumber ?? 'part'}.mbd.json`,
                        buildAerospaceMbdPacket(studioState, solidSpecs, activeAlloy, mechanics),
                        'application/json',
                      )
                    }
                    className="px-3 py-1.5 bg-[#101721] border border-[#2a394e] text-sky-300 rounded-sm cursor-pointer"
                  >
                    Export MBD JSON
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerTextFileDownload(
                        `${activeTemplate?.partNumber ?? 'part'}.stl`,
                        buildCurrentStlText(),
                        'model/stl',
                      )
                    }
                    className="px-3 py-1.5 bg-[#101721] border border-[#2a394e] text-emerald-300 rounded-sm cursor-pointer"
                  >
                    Export STL
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerTextFileDownload(
                        `${activeTemplate?.partNumber ?? 'part'}.dxf`,
                        buildCurrentDxfText(),
                        'application/dxf',
                      )
                    }
                    className="px-3 py-1.5 bg-[#101721] border border-[#2a394e] text-amber-300 rounded-sm cursor-pointer"
                  >
                    Export DXF
                  </button>
                  <button
                    type="button"
                    onClick={() => packetInputRef.current?.click()}
                    className="px-3 py-1.5 bg-sky-500/20 border border-sky-400 text-sky-200 rounded-sm cursor-pointer"
                  >
                    Import MBD / STL / DXF
                  </button>
                </div>
              </div>
            )}

            {/* Room Tab 6: SAVE / LOAD */}
            {roomTab === 'save-load' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    aria-label="Project Name"
                    value={projectNameInput}
                    onChange={(e) => setProjectNameInput(e.target.value)}
                    className="px-2.5 py-1.5 bg-[#101721] border border-[#2a394e] rounded-sm text-slate-100 min-w-[240px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const rec: SavedAerospaceProject = {
                        id: `aero-${Date.now()}`,
                        name: projectNameInput.trim() || `Project ${savedProjects.length + 1}`,
                        savedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
                        partId: studioState.activeSpacePartId,
                        alloyId: studioState.activeAlloyId,
                        widthIn: solidSpecs.widthIn,
                        heightIn: solidSpecs.heightIn,
                        depthIn: solidSpecs.depthIn,
                        studioState,
                      };
                      setSavedProjects((prev) => [rec, ...prev]);
                      setSaveNotice(`Saved "${rec.name}" to Aerospace Library.`);
                    }}
                    className="px-3 py-1.5 bg-emerald-500 text-slate-950 font-bold rounded-sm border border-emerald-400 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Aerospace Project
                  </button>
                </div>

                {saveNotice && (
                  <div className="p-2 bg-emerald-500/15 border border-emerald-500/60 text-emerald-200 rounded-sm">
                    {saveNotice}
                  </div>
                )}

                <div className="space-y-1.5">
                  {savedProjects.length === 0 ? (
                    <div className="text-slate-400">No saved Aerospace Studio projects yet — click Save Aerospace Project above.</div>
                  ) : (
                    savedProjects.map((proj) => (
                      <div
                        key={proj.id}
                        className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-slate-100">{proj.name}</div>
                          <div className="text-[10px] text-slate-400">
                            {proj.savedAt} · {proj.partId} · {proj.widthIn}&quot;×{proj.heightIn}&quot;×{proj.depthIn}&quot;
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onChangeStudioState(() => proj.studioState);
                            setSaveNotice(`Loaded "${proj.name}" into active workspace.`);
                          }}
                          className="px-2.5 py-1 bg-sky-500/20 border border-sky-400 text-sky-200 rounded-sm inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5" /> Load Project
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODULE 7: STANDARDS & QUALITY */}
      {activeModule === 'standards' && (
        <div className="space-y-3 font-mono text-xs">
          {/* Honest Boundary Banner */}
          <div
            data-testid="aerospace-honest-boundary"
            className="p-3 rounded-md border border-amber-400/80 bg-amber-500/15 text-amber-100 flex items-center gap-2.5 font-semibold"
          >
            <ShieldCheck className="w-5 h-5 text-amber-300 shrink-0" />
            <span>This studio makes DESIGN real — building and flying a certified craft is a later step.</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* ASME Y14.5 & Aerospace Standards */}
            <div className="lg:col-span-6 border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-2">
              <div className="font-bold text-slate-100 border-b border-[#1d2837] pb-2">
                ASME Y14.5 &amp; AEROSPACE STANDARDS
              </div>
              <div className="space-y-1.5">
                {[
                  ...ENGINEERING_STANDARDS_REF,
                  {
                    code: 'AS9100D / NASA-STD-5001B',
                    title: 'Aerospace Quality Management & Structural Factors of Safety',
                    coverage: 'Defines traceability, material certs, and manned flight FoS verification workflows.',
                  },
                ].map((std) => (
                  <div key={std.code} className="p-2 bg-[#101721] border border-[#243244] rounded-sm">
                    <div className="font-bold text-sky-300">{std.code} — {std.title}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{std.coverage}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Interactive Tolerance Stack-Up + Material Certs Summary */}
            <div className="lg:col-span-6 space-y-3">
              <div className="border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-2.5">
                <div className="font-bold text-slate-100 border-b border-[#1d2837] pb-2">
                  TOLERANCE STACK-UP PANEL (WORST-CASE &amp; RSS)
                </div>
                <div className="space-y-1.5">
                  {stackRows.map((row) => (
                    <div key={row.id} className="flex items-center justify-between gap-2 bg-[#101721] p-2 border border-[#243244] rounded-sm">
                      <span className="text-slate-300 text-[11px]">{row.name}</span>
                      <input
                        type="number"
                        step="0.0005"
                        min="0"
                        value={row.tolIn}
                        onChange={(e) => {
                          const val = Math.max(0, parseFloat(e.target.value) || 0);
                          setStackRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, tolIn: val } : r)),
                          );
                        }}
                        className="w-24 px-2 py-0.5 bg-[#0b1017] border border-[#2a394e] rounded-sm text-sky-300 text-right tabular-nums"
                      />
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 tabular-nums">
                  <div className="p-2 bg-[#101721] border border-[#243244] rounded-sm">
                    <div className="text-[10px] text-slate-400">WORST-CASE STACK</div>
                    <div className="text-amber-300 font-bold">±{stackSummary.worstCasePlusMinusIn.toFixed(4)}&quot;</div>
                  </div>
                  <div className="p-2 bg-[#101721] border border-[#243244] rounded-sm">
                    <div className="text-[10px] text-slate-400">RSS STATISTICAL</div>
                    <div className="text-emerald-300 font-bold">±{stackSummary.rssPlusMinusIn.toFixed(4)}&quot;</div>
                  </div>
                </div>
                <div className="text-[11px] text-slate-400">
                  Engine Quench Anchor: 0.054&quot; (DERIVED) · Manifold Apex: 12.763277&quot; (DERIVED) · Cam = Crank × 0.5
                </div>
              </div>

              <div className="border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-2">
                <div className="font-bold text-rose-300">
                  MATERIAL CERTS SUMMARY ({missingCertCount} MISSING CERTS FLAGGED)
                </div>
                <div className="space-y-1 text-[11px]">
                  {AEROSPACE_MATRIX_ALLOYS.map((a) => (
                    <div key={a.id} className="flex items-center justify-between gap-2 border-b border-[#1b2736] py-1">
                      <span className="text-slate-200">{a.name}</span>
                      <span className={a.certStatus === 'CERTIFIED' ? 'text-emerald-300' : 'text-rose-300 font-bold'}>
                        {a.certStatus}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
