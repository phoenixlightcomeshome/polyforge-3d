import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Gauge,
  GitCompare,
  Layers,
  Moon,
  Play,
  RotateCcw,
  Ruler,
  ScanEye,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Sun,
  Tag,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
  AlertTriangle,
} from 'lucide-react';
import {
  AEROFORGE_ENGINES_12,
  CameraPreset,
  ENGINE_3D_PROFILES,
  ENGINE_PARTS,
  EngineViewMode,
} from '../../data/sbc350Data';
import {
  auditEngineVerification,
  computeEngineDerivedSpecs,
  PARAMETRIC_ENGINE_PRESETS,
  ParametricEngineSpec,
  resolveParametricEngine,
} from '../../data/parametricEngines';
import { AutoPartKnowledgeItem } from '../../data/autoPartsKnowledge';
import { UploadedImageAsset } from '../../data/sharedAssets';
import { calculateCrankKinematics, CrankKinematics } from '../../utils/engineMath';
import {
  evaluateWeiand7136HeightAudit,
  simulateAirflowAndFuel,
  simulateBearingThermalAndOil,
  simulateCoolantCircuit,
} from '../../utils/engineThermalFlow';
import {
  ASSEMBLY_STEPS,
  DYNO_MODEL_ASSUMPTIONS,
  DynoBaselineId,
  DynoRunSheetRow,
  appendDynoRunSheetRow,
  evaluateDynoPullPoint,
  FailureFaultMode,
  FAULT_ASSUMPTIONS_DISCLOSURE,
  generateDynoRunSheetCsv,
  generateModeledDynoCurve,
  simulateWhatIfFault,
} from '../../utils/engineSimulation';
import { PowertrainLayoutType } from '../../data/aeroforgeCatalog';
import { triggerTextFileDownload } from '../../utils/exportGenerators';
import { SynthesizedEngineAudio } from '../../utils/engineSound';
import { SubPartSelectionInfo } from '../three/engineAssemblyBuilder';
import {
  EngineBenchViewport,
  MeasureReadout,
  ProjectedCalloutPoint,
  ProjectedSpatialNode,
  StudioBackdropMode,
} from '../three/EngineBenchViewport';
import { AutoPartsLoaderPanel } from '../shared/AutoPartsLoaderPanel';
import { DesignDrawerAssetUpload } from '../shared/DesignDrawerAssetUpload';
import { QualityTier } from '../three/showroomPbrRenderer';

interface BenchTabProps {
  selectedEngineId: string;
  onSelectEngine: (engineId: string) => void;
  loadedEngineSpec?: ParametricEngineSpec;
  onSelectEngineSpec?: (spec: ParametricEngineSpec) => void;
  loadedAutoPart?: AutoPartKnowledgeItem | null;
  onSelectAutoPart?: (part: AutoPartKnowledgeItem | null) => void;
  uploadedImages?: UploadedImageAsset[];
  onUploadImage?: (asset: UploadedImageAsset) => void;
  onRemoveImage?: (id: string) => void;
  activePartPhotoId?: string | null;
  onSelectPartPhoto?: (id: string | null) => void;
  loadedGearboxId?: string;
  powertrainConfig?: {
    layout: PowertrainLayoutType;
    boreIn: number;
    strokeIn: number;
    bankAngleDeg: number;
    firingOrder: string;
  };
  onLiveTelemetrySync?: (sync: { running: boolean; rpm: number; crankAngleDeg: number }) => void;
  appliedSpec: {
    horsepower: number;
    torqueLbFt: number;
    redlineRpm: number;
    compressionRatio: number;
    appliedCount: number;
  };
  selectedPartId: string | null;
  onSelectPart: (partId: string | null) => void;
  forcedViewMode?: { mode: EngineViewMode; seq: number } | null;
  forcedAssemblyStep?: { stepIndex: number; seq: number } | null;
  faultMode?: FailureFaultMode;
  onChangeFaultMode?: (mode: FailureFaultMode) => void;
  onOpenBuildsCompare?: () => void;
}

const CAMERA_PRESETS: CameraPreset[] = ['FRONT', 'TOP', 'ISO'];
const VIEW_MODES: EngineViewMode[] = [
  'PBR',
  'CUTAWAY / X-RAY',
  'FEA STRESS',
  'THERMAL',
  'GD&T CLASH',
];
const FAULT_MODES: FailureFaultMode[] = [
  'Nominal',
  'Overheating',
  'Low Oil Pressure',
  'Running Lean',
];

export function BenchTab({
  selectedEngineId,
  onSelectEngine,
  loadedEngineSpec,
  onSelectEngineSpec,
  loadedAutoPart = null,
  onSelectAutoPart,
  uploadedImages = [],
  onUploadImage,
  onRemoveImage,
  activePartPhotoId = null,
  onSelectPartPhoto,
  loadedGearboxId = 'TH350',
  powertrainConfig,
  onLiveTelemetrySync,
  appliedSpec,
  selectedPartId,
  onSelectPart,
  forcedViewMode,
  forcedAssemblyStep,
  faultMode: externalFaultMode,
  onChangeFaultMode,
  onOpenBuildsCompare,
}: BenchTabProps) {
  const [viewMode, setViewMode] = useState<EngineViewMode>('PBR');
  useEffect(() => {
    if (forcedViewMode) {
      setViewMode(forcedViewMode.mode);
    }
  }, [forcedViewMode]);

  const [localFaultMode, setLocalFaultMode] = useState<FailureFaultMode>('Nominal');
  const activeFaultMode = externalFaultMode ?? localFaultMode;
  const setFaultMode = (mode: FailureFaultMode) => {
    setLocalFaultMode(mode);
    onChangeFaultMode?.(mode);
  };

  const [studioBg, setStudioBg] = useState<StudioBackdropMode>('dark');
  const [quality, setQuality] = useState<QualityTier>('high');
  const [showCallouts, setShowCallouts] = useState<boolean>(false);
  const [calloutPts, setCalloutPts] = useState<ProjectedCalloutPoint[]>([]);
  const [showSpatialSpecs, setShowSpatialSpecs] = useState<boolean>(false);
  const [spatialNodes, setSpatialNodes] = useState<ProjectedSpatialNode[]>([]);
  const [activeSpatialNodeId, setActiveSpatialNodeId] = useState<string | null>(null);
  const [autoPartsDrawerOpen, setAutoPartsDrawerOpen] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('ISO');
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [runCycle, setRunCycle] = useState(false);
  const [cycleRpm, setCycleRpm] = useState(2000);
  const [loadPct, setLoadPct] = useState(65);
  const [showAirFuelFlow, setShowAirFuelFlow] = useState(false);
  const [showPhotoRef, setShowPhotoRef] = useState(false);

  // Part D1: Synthesized Web Audio state
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioVol, setAudioVol] = useState(0.45);
  const audioRef = useRef<SynthesizedEngineAudio | null>(null);

  // Part D2: Live Dyno Pull & 2-Second Session Run Sheet state (session-only, max 60 rows)
  const [dynoOpen, setDynoOpen] = useState(false);
  const [dynoBaseline, setDynoBaseline] = useState<DynoBaselineId>('ray-carb');
  const [dynoPullRunning, setDynoPullRunning] = useState(false);
  const [dynoAssumptionsOpen, setDynoAssumptionsOpen] = useState(false);
  const [dynoRunSheet, setDynoRunSheet] = useState<DynoRunSheetRow[]>([]);
  const runSheetSeqRef = useRef(0);
  const [benchSimAssumptionsOpen, setBenchSimAssumptionsOpen] = useState(false);

  // Part D4: Step-by-Step Assembly & Explode state
  const [assemblyOpen, setAssemblyOpen] = useState(false);
  const [assemblyStepIdx, setAssemblyStepIdx] = useState(0);
  const [assemblyAutoPlaying, setAssemblyAutoPlaying] = useState(false);
  const [explodePct, setExplodePct] = useState(0);

  useEffect(() => {
    if (forcedAssemblyStep) {
      setAssemblyOpen(true);
      setAssemblyStepIdx(
        Math.max(0, Math.min(ASSEMBLY_STEPS.length - 1, forcedAssemblyStep.stepIndex)),
      );
      setAssemblyAutoPlaying(false);
    }
  }, [forcedAssemblyStep]);

  const effectiveEngineSpec = useMemo(
    () => loadedEngineSpec ?? resolveParametricEngine(selectedEngineId),
    [loadedEngineSpec, selectedEngineId],
  );
  const derivedEngineSpecs = useMemo(
    () => computeEngineDerivedSpecs(effectiveEngineSpec),
    [effectiveEngineSpec],
  );
  const engineAudit = useMemo(
    () => auditEngineVerification(effectiveEngineSpec),
    [effectiveEngineSpec],
  );

  const [kinematics, setKinematics] = useState<CrankKinematics>(() =>
    calculateCrankKinematics(0, 2000, effectiveEngineSpec.strokeIn, effectiveEngineSpec.rodLengthIn ?? 5.7),
  );

  // Sync kinematics, RPM ceiling, and dyno baseline when active engine changes (prevents stale telemetry drift)
  useEffect(() => {
    const clampedRpm = Math.max(650, Math.min(cycleRpm, effectiveEngineSpec.redlineRpm));
    if (clampedRpm !== cycleRpm) {
      setCycleRpm(clampedRpm);
    }
    setKinematics((prev) =>
      calculateCrankKinematics(
        prev.crankAngleDeg,
        clampedRpm,
        effectiveEngineSpec.strokeIn,
        effectiveEngineSpec.rodLengthIn ?? 5.7,
      ),
    );
    setDynoBaseline(effectiveEngineSpec.id === 'SBC 350' ? 'ray-carb' : 'catalog');
    // Only reset baseline/kinematics on actual engine change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveEngineSpec.id, effectiveEngineSpec.strokeIn, effectiveEngineSpec.rodLengthIn, effectiveEngineSpec.redlineRpm]);

  const [selectedSubPart, setSelectedSubPart] = useState<SubPartSelectionInfo | null>(null);
  const [measureActive, setMeasureActive] = useState(false);
  const [measureResetTrigger, setMeasureResetTrigger] = useState(0);
  const [measureReadout, setMeasureReadout] = useState<MeasureReadout>({
    hasPoints: true,
    pointCount: 2,
    distanceIn: 24.0,
    angleDeg: 0.0,
  });
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(860);

  const activeCatalogEngine =
    AEROFORGE_ENGINES_12.find((e) => e.id === effectiveEngineSpec.id) ?? AEROFORGE_ENGINES_12[0];
  const activeProfile = ENGINE_3D_PROFILES[effectiveEngineSpec.id] ?? ENGINE_3D_PROFILES['SBC 350'];

  const weiandAudit = useMemo(() => evaluateWeiand7136HeightAudit(), []);
  const faultSim = useMemo(
    () =>
      simulateWhatIfFault(activeFaultMode, {
        rpm: cycleRpm,
        loadPct,
      }),
    [activeFaultMode, cycleRpm, loadPct],
  );
  const coolantState = useMemo(
    () =>
      simulateCoolantCircuit({
        rpm: cycleRpm,
        loadPct,
        baseEctF: 192,
        baseCoolantF: 190,
        displacementCid: derivedEngineSpecs.displacementCid,
        cylinders: effectiveEngineSpec.cylinders,
        boostPsi: effectiveEngineSpec.boostPsi,
        redlineRpm: effectiveEngineSpec.redlineRpm,
        blockMaterial: effectiveEngineSpec.blockMaterial,
      }),
    [
      cycleRpm,
      loadPct,
      derivedEngineSpecs.displacementCid,
      effectiveEngineSpec.cylinders,
      effectiveEngineSpec.boostPsi,
      effectiveEngineSpec.redlineRpm,
      effectiveEngineSpec.blockMaterial,
    ],
  );
  const bearingState = useMemo(
    () =>
      simulateBearingThermalAndOil({
        rpm: cycleRpm,
        loadPct,
        baseOilTempF: 200,
        baseOilPressurePsi: 45,
        displacementCid: derivedEngineSpecs.displacementCid,
        boostPsi: effectiveEngineSpec.boostPsi,
        redlineRpm: effectiveEngineSpec.redlineRpm,
        compressionRatio: effectiveEngineSpec.compressionRatio,
      }),
    [
      cycleRpm,
      loadPct,
      derivedEngineSpecs.displacementCid,
      effectiveEngineSpec.boostPsi,
      effectiveEngineSpec.redlineRpm,
      effectiveEngineSpec.compressionRatio,
    ],
  );
  const airFuelState = useMemo(
    () =>
      simulateAirflowAndFuel({
        rpm: cycleRpm,
        crankAngleDeg: kinematics.crankAngleDeg,
        displacementCid: derivedEngineSpecs.displacementCid,
        boostPsi: effectiveEngineSpec.boostPsi,
        cylinders: effectiveEngineSpec.cylinders,
        firingOrder: effectiveEngineSpec.firingOrder,
        redlineRpm: effectiveEngineSpec.redlineRpm,
        vePct: 100,
        afr: activeFaultMode === 'Nominal' ? 12.0 : faultSim.afr,
        fuelPressurePsi: activeFaultMode === 'Nominal' ? 45 : faultSim.fuelPressurePsi,
        fuelPumpOn: true,
      }),
    [
      cycleRpm,
      kinematics.crankAngleDeg,
      derivedEngineSpecs.displacementCid,
      effectiveEngineSpec.boostPsi,
      effectiveEngineSpec.cylinders,
      effectiveEngineSpec.firingOrder,
      effectiveEngineSpec.redlineRpm,
      activeFaultMode,
      faultSim.afr,
      faultSim.fuelPressurePsi,
    ],
  );

  const dynoCurve = useMemo(
    () =>
      generateModeledDynoCurve({
        baselineId: dynoBaseline,
        redlineRpm:
          dynoBaseline === 'rev-b'
            ? appliedSpec.redlineRpm
            : dynoBaseline === 'catalog'
              ? effectiveEngineSpec.redlineRpm
              : 6200,
        peakHpOverride:
          dynoBaseline === 'rev-b'
            ? appliedSpec.horsepower
            : dynoBaseline === 'catalog'
              ? effectiveEngineSpec.peakHp
              : undefined,
        peakTorqueOverride:
          dynoBaseline === 'rev-b'
            ? appliedSpec.torqueLbFt
            : dynoBaseline === 'catalog'
              ? effectiveEngineSpec.peakTqLbFt
              : undefined,
        faultMode: activeFaultMode,
      }),
    [
      dynoBaseline,
      appliedSpec.horsepower,
      appliedSpec.torqueLbFt,
      appliedSpec.redlineRpm,
      effectiveEngineSpec.redlineRpm,
      effectiveEngineSpec.peakHp,
      effectiveEngineSpec.peakTqLbFt,
      activeFaultMode,
    ],
  );

  const liveDynoPt = useMemo(
    () => evaluateDynoPullPoint(cycleRpm, dynoCurve),
    [cycleRpm, dynoCurve],
  );

  // Sync Web Audio Synthesizer cleanly
  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = new SynthesizedEngineAudio();
    }
    audioRef.current.update(cycleRpm, runCycle, audioVol, audioMuted);
  }, [runCycle, cycleRpm, audioMuted, audioVol]);

  useEffect(() => {
    return () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  // Sync live engine state to App.tsx for Drivetrain / Engine Config sync banner
  useEffect(() => {
    onLiveTelemetrySync?.({
      running: runCycle,
      rpm: cycleRpm,
      crankAngleDeg: kinematics.crankAngleDeg,
    });
  }, [runCycle, cycleRpm, kinematics.crankAngleDeg, onLiveTelemetrySync]);

  // Ref snapshot so the 2-second Session Run Sheet timer always reads fresh telemetry
  const telemetrySnapRef = useRef({
    cycleRpm,
    liveDynoPt,
    faultSim,
    coolantState,
    bearingState,
    activeFaultMode,
    dynoCurve,
  });
  telemetrySnapRef.current = {
    cycleRpm,
    liveDynoPt,
    faultSim,
    coolantState,
    bearingState,
    activeFaultMode,
    dynoCurve,
  };

  const appendRunSheetSample = () => {
    const snap = telemetrySnapRef.current;
    const nextSeq = runSheetSeqRef.current + 1;
    runSheetSeqRef.current = nextSeq;
    const isFault = snap.activeFaultMode !== 'Nominal';
    const row: DynoRunSheetRow = {
      seq: nextSeq,
      elapsedSec: nextSeq * 2,
      timestampLabel: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      rpm: snap.cycleRpm,
      torqueLbFt: snap.liveDynoPt.torqueLbFt,
      horsepower: snap.liveDynoPt.horsepower,
      boostPsi: snap.liveDynoPt.boostPsi,
      afr: snap.liveDynoPt.afr,
      egtF: snap.liveDynoPt.egtF,
      oilPsi: isFault ? snap.faultSim.oilPressurePsi : snap.bearingState.oilPressurePsi,
      coolantF: isFault ? snap.faultSim.ectF : snap.coolantState.thermostatOutletF,
      baselineLabel: snap.dynoCurve.anchorLabel,
      faultMode: snap.activeFaultMode,
      provenance: 'MODELED (Session Only)',
    };
    setDynoRunSheet((prev) => appendDynoRunSheetRow(prev, row, 60));
  };

  // Record 1 row every 2 seconds while engine is running in Run Cycle or Dyno Pull
  useEffect(() => {
    if (!runCycle && !dynoPullRunning) return;
    appendRunSheetSample();
    const timer = window.setInterval(appendRunSheetSample, 2000);
    return () => window.clearInterval(timer);
  }, [runCycle, dynoPullRunning]);

  // Dyno Pull Sweep Animation (sweeps 1500 RPM -> Redline while Run Cycle drives engine)
  useEffect(() => {
    if (!dynoPullRunning) return;
    setRunCycle(true);
    let rpmCursor = 1500;
    setCycleRpm(1500);
    const stepTimer = window.setInterval(() => {
      rpmCursor += 150;
      if (rpmCursor >= dynoCurve.redlineRpm) {
        setCycleRpm(dynoCurve.redlineRpm);
        setDynoPullRunning(false);
        window.clearInterval(stepTimer);
      } else {
        setCycleRpm(rpmCursor);
      }
    }, 110);
    return () => window.clearInterval(stepTimer);
  }, [dynoPullRunning, dynoCurve.redlineRpm]);

  // Step-by-Step Assembly Auto-Advance
  useEffect(() => {
    if (!assemblyAutoPlaying || !assemblyOpen) return;
    const t = window.setInterval(() => {
      setAssemblyStepIdx((prev) => {
        if (prev >= ASSEMBLY_STEPS.length - 1) {
          setAssemblyAutoPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 2400);
    return () => window.clearInterval(t);
  }, [assemblyAutoPlaying, assemblyOpen]);

  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;
    const syncSize = () => {
      if (el.clientWidth > 0) setCanvasWidth(el.clientWidth);
    };
    syncSize();
    const obs = new ResizeObserver(syncSize);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const selectedPart = ENGINE_PARTS.find((p) => p.id === selectedPartId) ?? null;
  const activeAssemblyStep = ASSEMBLY_STEPS[assemblyStepIdx] ?? ASSEMBLY_STEPS[0];

  const handleCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setPresetTrigger((n) => n + 1);
  };

  const handleClearSelection = () => {
    onSelectPart(null);
    setSelectedSubPart(null);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_370px] gap-4 h-full min-h-[660px]">
      {/* Left: 3D Engine Viewport + Controls Bar */}
      <div className="flex flex-col border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#243244] bg-[#101721]">
          <div className="flex items-center gap-1" role="group" aria-label="Camera presets">
            <span className="font-mono text-[10px] text-slate-400 mr-1">CAM</span>
            {CAMERA_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleCameraPreset(preset)}
                className={`px-2 py-1 font-mono text-[11px] rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  cameraPreset === preset
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-[#0b1017] border-[#253346] text-slate-300 hover:border-slate-500'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Render view modes">
            <span className="font-mono text-[10px] text-slate-400 mr-1">MODE</span>
            {VIEW_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-2 py-1 font-mono text-[11px] rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === mode
                    ? mode === 'CUTAWAY / X-RAY'
                      ? 'bg-emerald-400 text-slate-950 border-emerald-300 font-semibold'
                      : 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                    : 'bg-[#0b1017] border-[#253346] text-slate-300 hover:border-slate-500'
                }`}
              >
                {mode === 'CUTAWAY / X-RAY' ? (
                  <span className="inline-flex items-center gap-1">
                    <ScanEye className="w-3 h-3" />
                    CUTAWAY / X-RAY
                  </span>
                ) : (
                  mode
                )}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Quality Toggle: High / Balanced */}
            <button
              type="button"
              data-testid="bench-quality-toggle"
              onClick={() => setQuality((q) => (q === 'high' ? 'balanced' : 'high'))}
              title="Toggle Studio High / Balanced rendering quality"
              className={`inline-flex items-center gap-1 px-2 py-1 font-mono text-[11px] rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                quality === 'high'
                  ? 'bg-sky-500/15 border-sky-400/70 text-sky-200 font-semibold'
                  : 'bg-[#0b1017] border-[#253346] text-slate-300'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              {quality === 'high' ? 'HIGH' : 'BALANCED'}
            </button>

            {/* Labeled Technical Callouts Overlay Toggle */}
            <button
              type="button"
              data-testid="bench-callouts-toggle"
              onClick={() => setShowCallouts((v) => !v)}
              aria-pressed={showCallouts}
              title="Toggle labeled engineering callouts (13 camless & manifold features)"
              className={`inline-flex items-center gap-1 px-2 py-1 font-mono text-[11px] rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showCallouts
                  ? 'bg-amber-400 text-slate-950 border-amber-300 font-semibold'
                  : 'bg-[#0b1017] border-[#253346] text-slate-300 hover:border-amber-400/60'
              }`}
            >
              <Tag className="w-3 h-3" />
              CALLOUTS
            </button>

            <button
              type="button"
              data-testid="bench-spatial-specs-toggle"
              onClick={() => {
                setShowSpatialSpecs((v) => {
                  const next = !v;
                  if (!next) setActiveSpatialNodeId(null);
                  return next;
                });
              }}
              aria-pressed={showSpatialSpecs}
              title="Display engine specifications, standards, and subsystem functionality right on the 3D engine locations"
              className={`inline-flex items-center gap-1 px-2 py-1 font-mono text-[11px] rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showSpatialSpecs
                  ? 'bg-emerald-400 text-slate-950 border-emerald-300 font-semibold'
                  : 'bg-[#0b1017] border-[#253346] text-emerald-300 hover:border-emerald-400/60'
              }`}
            >
              <Crosshair className="w-3 h-3" />
              SPATIAL SPECS
            </button>

            <button
              type="button"
              data-testid="bench-autoparts-toggle"
              onClick={() => setAutoPartsDrawerOpen((o) => !o)}
              aria-pressed={autoPartsDrawerOpen}
              title="Browse & load verified parts across all 10 automobile systems into 3D"
              className={`inline-flex items-center gap-1 px-2 py-1 font-mono text-[11px] rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                autoPartsDrawerOpen || loadedAutoPart
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                  : 'bg-[#0b1017] border-[#253346] text-sky-300 hover:border-sky-400/60'
              }`}
            >
              <Layers className="w-3 h-3" />
              PARTS (10 SYS)
            </button>

            <button
              type="button"
              onClick={() => setStudioBg((prev) => (prev === 'dark' ? 'white' : 'dark'))}
              title="Toggle Dark Bench / White Studio background"
              className={`inline-flex items-center gap-1 px-2 py-1 font-mono text-[11px] rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                studioBg === 'white'
                  ? 'bg-slate-100 text-slate-950 border-slate-300 font-semibold'
                  : 'bg-[#0b1017] border-[#253346] text-slate-300 hover:border-slate-400'
              }`}
            >
              {studioBg === 'white' ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
              {studioBg === 'white' ? 'WHITE STUDIO' : 'DARK BENCH'}
            </button>

            <button
              type="button"
              data-testid="bench-airfuel-toggle"
              onClick={() => setShowAirFuelFlow((prev) => !prev)}
              aria-pressed={showAirFuelFlow}
              title="Toggle 3D Airflow Streamlines & Sequential 1-8-4-3-6-5-7-2 Fuel Spray"
              className={`inline-flex items-center gap-1 px-2 py-1 font-mono text-[11px] rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showAirFuelFlow
                  ? 'bg-cyan-400 text-slate-950 border-cyan-300 font-semibold'
                  : 'bg-[#0b1017] border-[#253346] text-slate-200 hover:border-cyan-400/60'
              }`}
            >
              <Wind className="w-3 h-3" />
              AIRFLOW &amp; FUEL
            </button>

            <button
              type="button"
              data-testid="bench-photoref-toggle"
              onClick={() => setShowPhotoRef((prev) => !prev)}
              aria-pressed={showPhotoRef}
              title="Compare against Ray's SBC 350 photo or uploaded part/reference photos"
              className={`inline-flex items-center gap-1 px-2 py-1 font-mono text-[11px] rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showPhotoRef
                  ? 'bg-rose-400 text-slate-950 border-rose-300 font-semibold'
                  : 'bg-[#0b1017] border-[#253346] text-slate-200 hover:border-rose-400/60'
              }`}
            >
              <Camera className="w-3 h-3" />
              PHOTO REF
            </button>

            <button
              type="button"
              onClick={() => setMeasureActive((prev) => !prev)}
              aria-pressed={measureActive}
              className={`inline-flex items-center gap-1 px-2.5 py-1 font-mono text-[11px] font-semibold rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                measureActive
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-[#0b1017] border-[#253346] text-slate-200 hover:border-amber-400/60'
              }`}
            >
              <Ruler className="w-3 h-3" />
              MEASURE
            </button>

            <button
              type="button"
              onClick={() => setRunCycle((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 font-mono text-[11px] font-semibold rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                runCycle
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-sky-500/15 text-sky-300 border-sky-500/60 hover:bg-sky-500/25'
              }`}
            >
              {runCycle ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {runCycle ? 'STOP CYCLE' : 'RUN CYCLE'}
            </button>
          </div>
        </div>

        {/* Live Parametric Engine Selector Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-[#1c2838] bg-[#0c131d] font-mono text-[11px]">
          <div className="flex items-center gap-2">
            <label htmlFor="bench-engine-select" className="text-slate-400">
              PARAMETRIC ENGINE:
            </label>
            <select
              id="bench-engine-select"
              data-testid="bench-engine-select"
              value={effectiveEngineSpec.id}
              onChange={(e) => {
                const preset = resolveParametricEngine(e.target.value);
                onSelectEngine(preset.id);
                onSelectEngineSpec?.(preset);
                setSelectedSubPart(null);
              }}
              className="px-2.5 py-1 bg-[#090d12] border border-[#2a3b50] text-sky-300 font-semibold rounded-sm focus:outline-none focus:border-sky-400"
            >
              {PARAMETRIC_ENGINE_PRESETS.map((eng) => (
                <option key={eng.id} value={eng.id}>
                  {eng.name} ({computeEngineDerivedSpecs(eng).displacementCid} ci · {eng.layout}-{eng.cylinders})
                </option>
              ))}
              {!PARAMETRIC_ENGINE_PRESETS.some((p) => p.id === effectiveEngineSpec.id) && (
                <option value={effectiveEngineSpec.id}>
                  {effectiveEngineSpec.name} ({derivedEngineSpecs.displacementCid} ci · Custom Loaded)
                </option>
              )}
            </select>
            <span
              data-testid="bench-engine-verification-pill"
              className={`px-1.5 py-0.5 text-[9px] rounded-xs border ${
                engineAudit.canReleaseForShop
                  ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-300'
                  : 'border-rose-500/60 bg-rose-950/35 text-rose-300'
              }`}
            >
              {engineAudit.canReleaseForShop
                ? 'ALL SPECS SOURCED/DERIVED'
                : `${engineAudit.unmappedFields.length} UNMAPPED · CAM LOCKED`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-slate-400">
            <span className="text-amber-300 font-semibold">
              {effectiveEngineSpec.layout}-{effectiveEngineSpec.cylinders} ({effectiveEngineSpec.bankAngleDeg}°) ·{' '}
              {effectiveEngineSpec.boreIn.toFixed(3)}&quot; × {effectiveEngineSpec.strokeIn.toFixed(3)}&quot; · Gearbox:{' '}
              {loadedGearboxId}
            </span>
            <span className="truncate max-w-[300px]">· {effectiveEngineSpec.notes || activeProfile.description}</span>
          </div>
        </div>

        {/* Part D Feature Strip: Sound (SYNTHESIZED), Dyno Pull, What-If Faults, Assembly & Explode */}
        <div
          data-testid="bench-feature-bar"
          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-[#1c2838] bg-[#0a1019] font-mono text-[11px]"
        >
          {/* Sound Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="bench-audio-mute"
              onClick={() => setAudioMuted((m) => !m)}
              title="Toggle synthesized V8 + 6-71 blower engine sound"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm border cursor-pointer whitespace-nowrap shrink-0 ${
                !audioMuted && runCycle
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-[#0b1017] border-[#253346] text-slate-300'
              }`}
            >
              {audioMuted ? <VolumeX className="w-3 h-3 text-rose-300" /> : <Volume2 className="w-3 h-3" />}
              {audioMuted ? 'MUTED' : 'SOUND'}
            </button>
            <span
              data-testid="bench-audio-synthesized-badge"
              className="px-1.5 py-0.5 text-[10px] border border-amber-500/40 bg-amber-950/30 text-amber-300 rounded-sm whitespace-nowrap shrink-0"
              title="Procedural Web Audio firing-order V8 + 6-71 blower harmonic synthesis (not a recording of Ray's engine)"
            >
              SYNTHESIZED
            </span>
            <input
              type="range"
              aria-label="Engine audio volume"
              data-testid="bench-audio-volume"
              min={0}
              max={1}
              step={0.05}
              value={audioVol}
              onChange={(e) => setAudioVol(Number(e.target.value))}
              className="cad-slider w-16"
            />
          </div>

          {/* What-If Failure Simulator Presets */}
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Failure Simulation">
            <span className="text-[10px] text-slate-400 mr-0.5 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3 text-amber-400" />
              FAULT:
            </span>
            {FAULT_MODES.map((fm) => {
              const isSelected = activeFaultMode === fm;
              return (
                <button
                  key={fm}
                  type="button"
                  data-testid={`bench-fault-${fm.toLowerCase().replace(/\s+/g, '-')}`}
                  onClick={() => setFaultMode(fm)}
                  className={`px-2 py-0.5 text-[10px] rounded-sm border cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? fm === 'Nominal'
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                        : 'bg-rose-500 text-slate-950 border-rose-400 font-bold'
                      : 'bg-[#0b1017] border-[#253346] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {fm}
                </button>
              );
            })}
          </div>

          {/* Dyno Pull, Step-by-Step Assembly, Explode & Compare */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="bench-dyno-toggle"
              onClick={() => setDynoOpen((o) => !o)}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] rounded-sm border cursor-pointer whitespace-nowrap shrink-0 ${
                dynoOpen
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-bold'
                  : 'bg-[#0b1017] border-[#253346] text-sky-300 hover:border-sky-400'
              }`}
            >
              <Gauge className="w-3 h-3" />
              DYNO PULL
            </button>

            <button
              type="button"
              data-testid="bench-assembly-toggle"
              onClick={() => setAssemblyOpen((o) => !o)}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] rounded-sm border cursor-pointer whitespace-nowrap shrink-0 ${
                assemblyOpen
                  ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                  : 'bg-[#0b1017] border-[#253346] text-amber-300 hover:border-amber-400'
              }`}
            >
              <Wrench className="w-3 h-3" />
              ASSEMBLY (7)
            </button>

            <label className="inline-flex items-center gap-1 text-[10px] text-slate-300">
              <span>EXPLODE</span>
              <input
                type="range"
                aria-label="Explode assembly"
                data-testid="bench-explode-slider"
                min={0}
                max={100}
                step={5}
                value={explodePct}
                onChange={(e) => setExplodePct(Number(e.target.value))}
                className="cad-slider w-16"
              />
              <span className="tabular-nums w-7 text-right">{explodePct}%</span>
            </label>

            {onOpenBuildsCompare && (
              <button
                type="button"
                data-testid="bench-compare-builds"
                onClick={onOpenBuildsCompare}
                className="inline-flex items-center gap-1 px-2 py-1 text-[10px] rounded-sm border bg-[#0b1017] border-[#253346] text-slate-300 hover:border-sky-400 cursor-pointer whitespace-nowrap shrink-0"
              >
                <GitCompare className="w-3 h-3" />
                COMPARE
              </button>
            )}
          </div>
        </div>

        {/* Slim 1-line Fault Status Strip so 3D engine stays visible above the fold */}
        {activeFaultMode !== 'Nominal' && (
          <div
            data-testid="bench-fault-banner"
            className="px-3.5 py-1.5 border-b border-rose-500/60 bg-rose-950/55 font-mono text-[11px] flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="text-rose-200 font-bold truncate">{faultSim.diagnosisTitle}</span>
              <span className="hidden md:inline text-rose-100/80 text-[10px] truncate">
                — {faultSim.diagnosisDetail}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFaultMode('Nominal')}
              className="px-2 py-0.5 bg-rose-500 text-slate-950 font-bold text-[10px] rounded-sm cursor-pointer shrink-0"
            >
              Reset Nominal
            </button>
          </div>
        )}

        {/* Optional Side-by-Side Photo Reference Comparison Strip (Ray's Baseline + Uploaded Part/Ref Photos) */}
        {showPhotoRef && (() => {
          const activeUploadedPhoto = uploadedImages.find((img) => img.id === activePartPhotoId) ?? null;
          const imgSrc = activeUploadedPhoto
            ? activeUploadedPhoto.dataUrl
            : '/assets/aistudio/4751_16_o7og_8441df2f.webp';
          return (
            <div
              data-testid="bench-photo-ref-panel"
              className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-3 p-3 border-b border-[#243244] bg-[#0b121b]"
            >
              <img
                src={imgSrc}
                alt={activeUploadedPhoto ? activeUploadedPhoto.name : "Ray's real camless SBC 350 hot rod visual truth reference"}
                className="w-full h-40 object-cover rounded-sm border border-[#2c3f57]"
              />
              <div className="font-mono text-[11px] space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1d2b3c] pb-1">
                  <span className="text-rose-300 font-semibold">
                    {activeUploadedPhoto
                      ? `UPLOADED REF PHOTO — ${activeUploadedPhoto.name}`
                      : "VISUAL TRUTH AUDIT — RAY'S REAL CAMLESS SBC 350 PHOTO"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {uploadedImages.length > 0 && onSelectPartPhoto && (
                      <select
                        aria-label="Select reference photo"
                        value={activePartPhotoId ?? ''}
                        onChange={(e) => onSelectPartPhoto(e.target.value || null)}
                        className="px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-200 rounded-sm text-[10px]"
                      >
                        <option value="">Ray SBC 350 Baseline Photo</option>
                        {uploadedImages.map((im) => (
                          <option key={im.id} value={im.id}>
                            {im.name} ({im.category})
                          </option>
                        ))}
                      </select>
                    )}
                    <span className="text-[10px] text-emerald-300">
                      {activeUploadedPhoto ? 'USER UPLOADED REF' : 'SOURCED VISUAL SPEC'}
                    </span>
                  </div>
                </div>
                {activeUploadedPhoto ? (
                  <div className="text-[10px] text-slate-300 space-y-1">
                    <div>
                      Source Drawer: {activeUploadedPhoto.uploadedFrom} · Category: {activeUploadedPhoto.category} ·{' '}
                      {activeUploadedPhoto.width ?? '?'}×{activeUploadedPhoto.height ?? '?'}px
                    </div>
                    <div className="text-slate-400">
                      Comparing uploaded reference photo side-by-side with live parametric 3D model ({effectiveEngineSpec.name}).
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-slate-300 text-[10px]">
                      <div>• 16 vertical overhead solenoids (E-I-I-E-E-I-I-E), base coil springs, blue caps, black top rails</div>
                      <div>• Weiand #7136 ribbed 6-71 blower + forward polished horn + twin-barrel bugcatcher + braided AN lines</div>
                      <div>• Slotted front crank hub stator w/ visible copper windings + vented 8-ribbed copper alternator + belt</div>
                      <div>• Chevy Orange block, round billet front timing cover, water pump, thermostat neck, finned front radiator</div>
                    </div>
                    <div className="text-[10px] text-amber-300 pt-0.5">
                      {weiandAudit.note}
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })()}

        {/* 3D Canvas Container */}
        <div ref={canvasWrapRef} className="relative h-[430px] lg:h-[465px] bg-[#090e14]">
          <EngineBenchViewport
            selectedEngineId={effectiveEngineSpec}
            viewMode={viewMode}
            studioBg={studioBg}
            quality={quality}
            showCallouts={showCallouts}
            showSpatialSpecs={showSpatialSpecs}
            cameraPreset={cameraPreset}
            presetTrigger={presetTrigger}
            selectedPartId={selectedPartId}
            onSelectPart={(pid) => {
              onSelectPart(pid);
              if (!pid) setSelectedSubPart(null);
            }}
            onSelectSubPart={setSelectedSubPart}
            runCycle={runCycle}
            cycleRpm={cycleRpm}
            showAirFuelFlow={showAirFuelFlow}
            loadPct={loadPct}
            faultMode={activeFaultMode}
            explodedAmount={explodePct / 100}
            assemblyVisiblePartIds={assemblyOpen ? activeAssemblyStep.activePartIds : null}
            assemblyActivePartId={assemblyOpen ? activeAssemblyStep.partId : null}
            assemblyTargetPartId={assemblyOpen ? activeAssemblyStep.attachToPartId : null}
            onKinematicsUpdate={setKinematics}
            measureActive={measureActive}
            measureResetTrigger={measureResetTrigger}
            onMeasureUpdate={setMeasureReadout}
            onCalloutsProjected={setCalloutPts}
            onSpatialNodesProjected={setSpatialNodes}
          />

          {/* Projected 3D Callout Leader Lines Overlay */}
          {showCallouts && calloutPts.length > 0 && (() => {
            const leftItems = new Set([1, 2, 5, 7, 12]);
            const boxW = Math.min(220, Math.max(165, Math.floor(canvasWidth * 0.25)));
            let leftRow = 0;
            let rightRow = 0;
            const layoutPts = calloutPts.map((pt) => {
              const onLeft = leftItems.has(pt.itemNo);
              const rowIdx = onLeft ? leftRow++ : rightRow++;
              const topPx = 42 + rowIdx * 48;
              const leftPx = 14;
              const rightPx = 14;
              const anchorX = onLeft ? leftPx + boxW : Math.max(boxW + 40, canvasWidth - rightPx - boxW);
              const anchorY = topPx + 12;
              return { pt, onLeft, topPx, anchorX, anchorY, boxW };
            });

            return (
              <div
                data-testid="bench-callouts-overlay"
                className="absolute inset-0 pointer-events-none overflow-hidden"
              >
                <svg className="w-full h-full">
                  {layoutPts.map(({ pt, anchorX, anchorY }) => {
                    if (!pt.visible) return null;
                    const active = selectedPartId === pt.partId;
                    const strokeColor = active
                      ? '#0284c7'
                      : studioBg === 'white'
                        ? '#0f172a'
                        : '#fbbf24';
                    return (
                      <g key={pt.id}>
                        <line
                          x1={pt.sx}
                          y1={pt.sy}
                          x2={anchorX}
                          y2={anchorY}
                          stroke={strokeColor}
                          strokeWidth={active ? 1.8 : 1.2}
                          strokeOpacity={0.88}
                        />
                        <circle
                          cx={pt.sx}
                          cy={pt.sy}
                          r="3.8"
                          fill="#f59e0b"
                          stroke="#090d12"
                          strokeWidth="1.2"
                        />
                      </g>
                    );
                  })}
                </svg>
                {layoutPts.map(({ pt, onLeft, topPx, boxW: bw }) => {
                  if (!pt.visible) return null;
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => {
                        onSelectPart(pt.partId);
                        setSelectedSubPart({
                          partId: pt.partId,
                          subPartLabel: pt.label,
                          subPartMaterial: pt.material,
                          subPartDimensions: pt.specNote,
                          subPartNote: `Callout #${pt.itemNo} on MANIFOLD AND HEAD UNIT - SBC 350 CAMLESS`,
                        });
                      }}
                      style={{
                        top: `${topPx}px`,
                        left: onLeft ? '14px' : undefined,
                        right: onLeft ? undefined : '14px',
                        width: `${bw}px`,
                      }}
                      className={`absolute pointer-events-auto text-left px-2 py-1 rounded-sm border font-mono text-[10px] leading-tight transition-colors cursor-pointer ${
                        selectedPartId === pt.partId
                          ? 'bg-sky-950 border-sky-400 text-sky-200'
                          : 'bg-[#0b1017]/95 border-amber-500/70 text-slate-100 hover:border-sky-400'
                      }`}
                    >
                      <span className="text-amber-300 font-bold mr-1">#{pt.itemNo}</span>
                      {pt.label}
                    </button>
                  );
                })}
              </div>
            );
          })()}

          {/* Spatial Specs & Functionality Interactive Pins Overlay */}
          {showSpatialSpecs && spatialNodes.length > 0 && (() => {
            const activeNode =
              spatialNodes.find((n) => n.id === activeSpatialNodeId) ??
              spatialNodes[0];
            return (
              <div
                data-testid="bench-spatial-specs-overlay"
                className="absolute inset-0 pointer-events-none overflow-hidden"
              >
                {spatialNodes.map((node) => {
                  if (!node.visible) return null;
                  const isActive = activeNode?.id === node.id;
                  const hasUnmapped = node.specs.some(
                    (s) => s.provenance === 'UNMAPPED' || s.provenance === "NEEDING RAY'S MEASUREMENT",
                  );
                  return (
                    <button
                      key={node.id}
                      type="button"
                      data-testid={`spatial-pin-${node.id}`}
                      onClick={() => {
                        setActiveSpatialNodeId(node.id);
                        onSelectPart(node.partId);
                      }}
                      style={{
                        left: `${Math.min(Math.max(48, node.sx), Math.max(120, canvasWidth - 95))}px`,
                        top: `${Math.min(Math.max(36, node.sy), 390)}px`,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 pointer-events-auto px-2 py-0.5 rounded-sm border font-mono text-[9px] font-bold shadow cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-emerald-400 text-slate-950 border-white'
                          : hasUnmapped
                            ? 'bg-rose-950/95 text-rose-200 border-rose-400 hover:bg-rose-900'
                            : 'bg-[#0b1017]/95 text-emerald-300 border-emerald-500/70 hover:border-emerald-300'
                      }`}
                    >
                      {node.title}
                    </button>
                  );
                })}

                {activeNode && (
                  <div
                    data-testid="bench-spatial-spec-card"
                    className="pointer-events-auto absolute right-3 top-3 w-[315px] max-w-[92%] bg-[#090e15]/95 border border-emerald-400/70 rounded-sm p-2.5 font-mono text-[10px] space-y-1.5 shadow-xl"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-[#1f2e40] pb-1">
                      <div>
                        <div className="text-emerald-300 font-bold">{activeNode.title}</div>
                        <div className="text-[9px] text-amber-300">{activeNode.subsystem}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowSpatialSpecs(false)}
                        className="text-slate-400 hover:text-slate-200 text-[9px] cursor-pointer"
                      >
                        Close
                      </button>
                    </div>

                    <div className="space-y-1">
                      {activeNode.specs.map((sp) => (
                        <div key={sp.label} className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="text-slate-300">{sp.label}</span>
                          <div className="flex items-center gap-1 tabular-nums">
                            <span
                              className={
                                sp.provenance === 'UNMAPPED' || sp.provenance === "NEEDING RAY'S MEASUREMENT"
                                  ? 'text-rose-300 font-bold'
                                  : 'text-sky-200 font-semibold'
                              }
                            >
                              {sp.value}
                            </span>
                            <span
                              className={`px-1 py-0.5 text-[8px] rounded-xs border ${
                                sp.provenance === 'SOURCED'
                                  ? 'border-emerald-500/40 text-emerald-300'
                                  : sp.provenance === 'DERIVED'
                                    ? 'border-sky-500/40 text-sky-300'
                                    : 'border-rose-500/50 text-rose-300'
                              }`}
                            >
                              {sp.provenance}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="p-1.5 bg-[#0e1622] border border-[#1f2e40] rounded-xs text-[9px] text-amber-200">
                      STD: {activeNode.standardNote}
                    </div>
                    <div className="p-1.5 bg-[#0c141d] border border-emerald-500/30 rounded-xs text-[9px] text-slate-200 leading-relaxed">
                      <span className="text-emerald-300 font-semibold">HOW IT WORKS: </span>
                      {activeNode.functionSummary}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Showroom Corner Tag (minimal top-left indicator) */}
          <div className="absolute left-3 top-3 bg-[#0d141d]/95 border border-[#243244] px-2.5 py-1 rounded-sm pointer-events-none font-mono text-[10px] text-slate-300">
            {effectiveEngineSpec.name} · {quality === 'high' ? 'Studio High HDRI' : 'Balanced'} · Click any part or SPATIAL SPECS
          </div>

          {measureActive && (
            <div
              data-testid="bench-measure-readout"
              className="absolute right-3 bottom-3 bg-[#0d141d] border border-amber-400/60 px-3.5 py-2.5 rounded-sm font-mono text-xs shadow-lg"
            >
              <div className="flex items-center justify-between gap-4 border-b border-[#243244] pb-1.5 mb-1.5">
                <span className="text-[10px] font-semibold text-amber-300 tracking-wider">
                  3D MEASURE TOOL
                </span>
                <button
                  type="button"
                  onClick={() => setMeasureResetTrigger((n) => n + 1)}
                  className="text-[10px] text-sky-300 hover:text-sky-200 cursor-pointer"
                >
                  Pick New Points
                </button>
              </div>
              {measureReadout.hasPoints ? (
                <div className="grid grid-cols-2 gap-4 tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-400">DISTANCE</div>
                    <div
                      data-testid="measure-distance-value"
                      className="text-sm font-semibold text-amber-300"
                    >
                      {measureReadout.distanceIn.toFixed(2)} in
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">ANGLE</div>
                    <div
                      data-testid="measure-angle-value"
                      className="text-sm font-semibold text-slate-100"
                    >
                      {measureReadout.angleDeg.toFixed(1)}°
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-slate-300">
                  {measureReadout.pointCount === 1
                    ? 'Point 1 set — click second surface point'
                    : 'Click two points on the 3D engine model'}
                </div>
              )}
            </div>
          )}

          {viewMode === 'CUTAWAY / X-RAY' && (
            <div
              data-testid="bench-cutaway-legend"
              className="absolute left-3 bottom-3 bg-[#0d141d] border border-emerald-400/60 px-3 py-2 rounded-sm pointer-events-none font-mono text-[10px] text-emerald-300"
            >
              CUTAWAY / X-RAY · SOLID FORGED CRANK, RODS, RINGED PISTONS, SLEEVES &amp; 16 VALVES ACTIVE
            </div>
          )}

          {viewMode === 'FEA STRESS' && (
            <div className="absolute left-3 bottom-3 bg-[#0d141d] border border-[#243244] px-3 py-2 rounded-sm pointer-events-none">
              <div className="font-mono text-[10px] text-slate-300 mb-1">
                VON MISES FEA STRESS HEAT MAP (KSI)
              </div>
              <div className="w-48 h-2.5 rounded-xs bg-gradient-to-r from-blue-600 via-emerald-400 via-yellow-400 to-red-500" />
              <div className="flex justify-between font-mono text-[10px] text-slate-400 mt-1 tabular-nums">
                <span>2.0</span>
                <span>16.0</span>
                <span>31.2 MAX</span>
              </div>
            </div>
          )}

          {viewMode === 'THERMAL' && (
            <div className="absolute left-3 bottom-3 bg-[#0d141d] border border-[#243244] px-3 py-2 rounded-sm pointer-events-none">
              <div className="font-mono text-[10px] text-slate-300 mb-1">
                THERMAL STEADY-STATE MAP (°F)
              </div>
              <div className="w-48 h-2.5 rounded-xs bg-gradient-to-r from-sky-500 via-amber-400 to-red-600" />
              <div className="flex justify-between font-mono text-[10px] text-slate-400 mt-1 tabular-nums">
                <span>145°F</span>
                <span>450°F</span>
                <span>1,350°F</span>
              </div>
            </div>
          )}

          {viewMode === 'GD&T CLASH' && (
            <div className="absolute left-3 bottom-3 bg-[#0d141d] border border-amber-500/50 px-3 py-2 rounded-sm pointer-events-none">
              <div className="font-mono text-[10px] text-amber-300">
                GD&amp;T DATUM ENVELOPE · CHECK FLANGE CLEARANCE ON INTAKE/HEADERS
              </div>
            </div>
          )}
        </div>

        {/* 10-Domain Automobile Parts Knowledge Drawer (Load Any Verified Part into 3D) */}
        {(autoPartsDrawerOpen || loadedAutoPart) && onSelectAutoPart && (
          <div className="border-t border-sky-500/40 bg-[#080d14] p-3">
            <AutoPartsLoaderPanel
              selectedAutoPartId={loadedAutoPart?.id ?? null}
              onSelectAutoPart={onSelectAutoPart}
              onLocateOnEngine={(assemblyPartId) => {
                onSelectPart(assemblyPartId);
                setShowSpatialSpecs(true);
              }}
              compact
            />
          </div>
        )}

        {/* Part D4: Step-by-Step Bolt-by-Bolt Assembly Drawer (below 3D viewport so highlight & torque specs show together) */}
        {assemblyOpen && (
          <div
            data-testid="bench-assembly-drawer"
            className="p-3 border-t border-amber-500/40 bg-[#0d141f] font-mono text-[11px] space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.5 bg-amber-400 text-slate-950 font-bold text-[10px] rounded-sm">
                  STEP {activeAssemblyStep.stepNumber} / {ASSEMBLY_STEPS.length}
                </span>
                <span className="text-slate-100 font-semibold">{activeAssemblyStep.title}</span>
                <span className="text-[9px] px-1 border border-emerald-500/40 text-emerald-300 rounded-sm">
                  {activeAssemblyStep.provenance}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={assemblyStepIdx === 0}
                  onClick={() => {
                    setAssemblyAutoPlaying(false);
                    setAssemblyStepIdx((i) => Math.max(0, i - 1));
                  }}
                  className="inline-flex items-center gap-0.5 px-2 py-1 border border-[#253346] text-slate-200 disabled:opacity-40 rounded-sm cursor-pointer"
                >
                  <ChevronLeft className="w-3 h-3" /> Prev
                </button>
                <button
                  type="button"
                  data-testid="bench-assembly-next"
                  disabled={assemblyStepIdx === ASSEMBLY_STEPS.length - 1}
                  onClick={() => {
                    setAssemblyAutoPlaying(false);
                    setAssemblyStepIdx((i) => Math.min(ASSEMBLY_STEPS.length - 1, i + 1));
                  }}
                  className="inline-flex items-center gap-0.5 px-2 py-1 bg-sky-500 text-slate-950 font-bold disabled:opacity-40 rounded-sm cursor-pointer"
                >
                  Next <ChevronRight className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setAssemblyAutoPlaying((a) => !a)}
                  className={`px-2 py-1 border rounded-sm text-[10px] cursor-pointer ${
                    assemblyAutoPlaying
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold'
                      : 'border-[#253346] text-slate-300'
                  }`}
                >
                  {assemblyAutoPlaying ? 'Pause' : 'Auto'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAssemblyAutoPlaying(false);
                    setAssemblyOpen(false);
                  }}
                  className="px-2 py-1 border border-[#253346] text-slate-400 hover:text-slate-200 rounded-sm cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 text-[10px]">
              <div className="p-2 border border-[#1f2d3f] bg-[#080d13] rounded-sm">
                <div className="text-sky-300">FASTENERS &amp; THREAD</div>
                <div className="text-slate-200">{activeAssemblyStep.fasteners}</div>
                <div className="text-slate-400">{activeAssemblyStep.threadPitch}</div>
              </div>
              <div className="p-2 border border-[#1f2d3f] bg-[#080d13] rounded-sm">
                <div className="text-amber-300">TORQUE SPEC</div>
                <div className="text-slate-100 font-semibold">{activeAssemblyStep.torqueSpec}</div>
              </div>
              <div className="p-2 border border-[#1f2d3f] bg-[#080d13] rounded-sm">
                <div className="text-emerald-300">CLEARANCE / CHECK</div>
                <div className="text-slate-200">{activeAssemblyStep.clearanceCheck}</div>
              </div>
              <div className="p-2 border border-[#1f2d3f] bg-[#080d13] rounded-sm">
                <div className="text-slate-400">HIGHLIGHT TARGET</div>
                <div className="text-sky-300">Part: {activeAssemblyStep.partId}</div>
                <div className="text-amber-300">
                  Mounts To: {activeAssemblyStep.attachToPartId ?? 'Primary Datum (Block)'}
                </div>
              </div>
            </div>
            <div className="text-[10px] text-slate-300">{activeAssemblyStep.instruction}</div>
          </div>
        )}

        {/* Part D2: Live Dyno Pull Drawer (below 3D viewport so engine run & curve view cleanly together) */}
        {dynoOpen && (() => {
          const toX = (rpm: number) => 44 + ((rpm - 1500) / Math.max(1000, dynoCurve.redlineRpm - 1500)) * 460;
          const maxAxis = Math.max(500, Math.ceil(Math.max(dynoCurve.peakHp, dynoCurve.peakTorqueLbFt) / 50) * 50);
          const toY = (val: number) => 156 - (val / maxAxis) * 130;
          const hpPath = dynoCurve.points
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.rpm).toFixed(1)} ${toY(p.horsepower).toFixed(1)}`)
            .join(' ');
          const tqPath = dynoCurve.points
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.rpm).toFixed(1)} ${toY(p.torqueLbFt).toFixed(1)}`)
            .join(' ');
          const cursorX = toX(Math.min(dynoCurve.redlineRpm, Math.max(1500, cycleRpm)));

          return (
            <div
              data-testid="bench-dyno-panel"
              className="p-3 border-t border-[#243244] bg-[#0b121b] font-mono text-[11px] space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sky-300 font-bold">DYNO PULL</span>
                  <select
                    aria-label="Dyno baseline selection"
                    data-testid="bench-dyno-baseline"
                    value={dynoBaseline}
                    onChange={(e) => setDynoBaseline(e.target.value as DynoBaselineId)}
                    className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm text-[10px]"
                  >
                    <option value="ray-carb">Ray Verified Carb (385 HP / 414 TQ)</option>
                    <option value="ray-mpfi">Ray Provisional MPFI (408 HP / 431 TQ)</option>
                    <option value="rev-b">Rev B Prototype + Upgrades ({appliedSpec.horsepower} HP)</option>
                    <option value="catalog">Selected Engine ({activeCatalogEngine.name})</option>
                  </select>
                  <span className="text-[9px] px-1.5 py-0.5 border border-emerald-500/40 text-emerald-300 rounded-sm">
                    {dynoCurve.anchorProvenance} ANCHOR / {dynoCurve.curveProvenance} CURVE
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="bench-start-dyno-pull"
                    onClick={() => setDynoPullRunning((r) => !r)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm font-bold text-[10px] cursor-pointer ${
                      dynoPullRunning
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                    }`}
                  >
                    {dynoPullRunning ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    {dynoPullRunning ? 'STOP PULL' : 'START DYNO PULL'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDynoAssumptionsOpen((v) => !v)}
                    className="px-2 py-1 border border-[#253346] text-slate-300 text-[10px] rounded-sm cursor-pointer"
                  >
                    {dynoAssumptionsOpen ? 'Hide Assumptions' : 'Assumptions'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[1fr_240px] gap-3 items-center">
                <svg
                  viewBox="0 0 530 180"
                  className="w-full h-36 bg-[#080c12] border border-[#1d2b3c] rounded-sm"
                  role="img"
                  aria-label="Live Dyno Torque and Horsepower Curve"
                >
                  {[100, 200, 300, 400, 500].filter((v) => v <= maxAxis).map((v) => (
                    <g key={v}>
                      <line x1="44" y1={toY(v)} x2="504" y2={toY(v)} stroke="#1b2636" strokeWidth="1" />
                      <text x="38" y={toY(v) + 3} fill="#64748b" fontSize="9" textAnchor="end">
                        {v}
                      </text>
                    </g>
                  ))}
                  <line x1="44" y1="156" x2="504" y2="156" stroke="#334155" strokeWidth="1.2" />
                  <path d={tqPath} fill="none" stroke="#f59e0b" strokeWidth="2.2" />
                  <path d={hpPath} fill="none" stroke="#38bdf8" strokeWidth="2.2" />
                  <line x1={cursorX} y1="18" x2={cursorX} y2="156" stroke="#10b981" strokeWidth="1.5" strokeDasharray="3 2" />
                  <circle cx={cursorX} cy={toY(liveDynoPt.horsepower)} r="3.5" fill="#38bdf8" />
                  <circle cx={cursorX} cy={toY(liveDynoPt.torqueLbFt)} r="3.5" fill="#f59e0b" />
                  {[1500, 2500, 3500, 4500, 5500].map((r) => (
                    <text key={r} x={toX(r)} y="170" fill="#94a3b8" fontSize="9" textAnchor="middle">
                      {r}
                    </text>
                  ))}
                  <text x="52" y="20" fill="#38bdf8" fontSize="9">
                    HP PEAK {dynoCurve.peakHp} @ {dynoCurve.peakHpRpm}
                  </text>
                  <text x="200" y="20" fill="#f59e0b" fontSize="9">
                    TQ PEAK {dynoCurve.peakTorqueLbFt} @ {dynoCurve.peakTorqueRpm}
                  </text>
                </svg>

                <div className="grid grid-cols-2 gap-1.5 text-[10px] tabular-nums">
                  <div className="p-2 border border-[#1d2b3c] bg-[#080c12] rounded-sm">
                    <div className="text-slate-400">LIVE HP</div>
                    <div data-testid="dyno-live-hp" className="text-sm font-bold text-sky-300">
                      {liveDynoPt.horsepower} hp
                    </div>
                  </div>
                  <div className="p-2 border border-[#1d2b3c] bg-[#080c12] rounded-sm">
                    <div className="text-slate-400">LIVE TORQUE</div>
                    <div data-testid="dyno-live-tq" className="text-sm font-bold text-amber-300">
                      {liveDynoPt.torqueLbFt} lb-ft
                    </div>
                  </div>
                  <div className="p-2 border border-[#1d2b3c] bg-[#080c12] rounded-sm">
                    <div className="text-slate-400">BOOST</div>
                    <div className="text-slate-100 font-semibold">{liveDynoPt.boostPsi.toFixed(1)} PSI</div>
                  </div>
                  <div className="p-2 border border-[#1d2b3c] bg-[#080c12] rounded-sm">
                    <div className="text-slate-400">AFR / EGT</div>
                    <div
                      className={`font-semibold ${
                        faultSim.alerts.afrRed || faultSim.alerts.egtRed ? 'text-rose-300' : 'text-emerald-300'
                      }`}
                    >
                      {liveDynoPt.afr.toFixed(1)} · {liveDynoPt.egtF}°F
                    </div>
                  </div>
                </div>
              </div>

              {dynoAssumptionsOpen && (
                <div className="p-2 border border-amber-500/35 bg-amber-950/20 rounded-sm text-[10px] text-amber-200 space-y-0.5">
                  <div className="font-semibold">MODELED DYNO ASSUMPTIONS:</div>
                  {DYNO_MODEL_ASSUMPTIONS.map((line) => (
                    <div key={line}>• {line}</div>
                  ))}
                </div>
              )}

              {/* 2-Second Session Run Sheet (max 60 rows, newest last, session-only) */}
              <div
                data-testid="dyno-session-run-sheet"
                className="border border-[#1d2b3c] bg-[#080c12] rounded-sm overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[#1d2b3c] bg-[#0e1520] text-[10px]">
                  <div className="flex items-center gap-2">
                    <span className="text-sky-300 font-bold">
                      SESSION RUN SHEET ({dynoRunSheet.length}/60 ROWS · 2s INTERVAL)
                    </span>
                    <span className="px-1.5 py-0.5 border border-amber-500/40 bg-amber-950/30 text-amber-300 rounded-xs">
                      MODELED · SESSION-ONLY · NEWEST LAST
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="dyno-log-snapshot-btn"
                      onClick={appendRunSheetSample}
                      className="px-2 py-0.5 bg-[#101824] border border-sky-500/50 text-sky-300 hover:bg-sky-500/15 rounded-xs cursor-pointer"
                    >
                      Log Row Now
                    </button>
                    <button
                      type="button"
                      data-testid="dyno-export-csv-btn"
                      disabled={dynoRunSheet.length === 0}
                      onClick={() =>
                        triggerTextFileDownload(
                          'polyforge-dyno-run-sheet.csv',
                          generateDynoRunSheetCsv(dynoRunSheet),
                          'text/csv',
                        )
                      }
                      className="px-2 py-0.5 bg-sky-500 text-slate-950 font-bold disabled:opacity-40 rounded-xs cursor-pointer"
                    >
                      Export CSV
                    </button>
                    <button
                      type="button"
                      data-testid="dyno-clear-sheet-btn"
                      onClick={() => {
                        setDynoRunSheet([]);
                        runSheetSeqRef.current = 0;
                      }}
                      className="px-2 py-0.5 border border-[#2a3b50] text-slate-300 hover:text-rose-300 rounded-xs cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                {dynoRunSheet.length === 0 ? (
                  <div className="px-3 py-2 text-[10px] text-slate-400">
                    Start RUN CYCLE or START DYNO PULL to auto-record 1 modeled telemetry row every 2 seconds (caps at 60 rows, newest last).
                  </div>
                ) : (
                  <div className="max-h-36 overflow-auto">
                    <table className="w-full text-left border-collapse text-[10px] tabular-nums">
                      <thead className="sticky top-0 bg-[#101721] text-slate-400 border-b border-[#1d2b3c]">
                        <tr>
                          <th className="py-1 px-2">#</th>
                          <th className="py-1 px-2">TIME</th>
                          <th className="py-1 px-2 text-right">RPM</th>
                          <th className="py-1 px-2 text-right">TQ</th>
                          <th className="py-1 px-2 text-right">HP</th>
                          <th className="py-1 px-2 text-right">BOOST</th>
                          <th className="py-1 px-2 text-right">AFR</th>
                          <th className="py-1 px-2 text-right">EGT</th>
                          <th className="py-1 px-2 text-right">OIL PSI</th>
                          <th className="py-1 px-2 text-right">ECT</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#15202e]">
                        {dynoRunSheet.map((row) => (
                          <tr key={row.seq} className="hover:bg-[#0e1622]">
                            <td className="py-1 px-2 text-slate-500">{row.seq}</td>
                            <td className="py-1 px-2 text-slate-300">{row.timestampLabel}</td>
                            <td className="py-1 px-2 text-right text-sky-300 font-semibold">{row.rpm}</td>
                            <td className="py-1 px-2 text-right text-amber-300">{row.torqueLbFt.toFixed(1)}</td>
                            <td className="py-1 px-2 text-right text-emerald-300 font-semibold">{row.horsepower.toFixed(1)}</td>
                            <td className="py-1 px-2 text-right text-slate-200">{row.boostPsi.toFixed(1)}</td>
                            <td className="py-1 px-2 text-right text-slate-200">{row.afr.toFixed(1)}</td>
                            <td className="py-1 px-2 text-right text-slate-300">{row.egtF}°F</td>
                            <td className="py-1 px-2 text-right text-slate-300">{row.oilPsi}</td>
                            <td className="py-1 px-2 text-right text-slate-300">{row.coolantF}°F</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {activeFaultMode !== 'Nominal' && (
          <div className="px-3.5 py-1.5 border-t border-rose-500/30 bg-[#0d1118] font-mono text-[9px] text-amber-200/80">
            {FAULT_ASSUMPTIONS_DISCLOSURE}
          </div>
        )}

        {/* Live Cycle Telemetry Bar (includes Saved Cam Rule: 0.5x crank speed) */}
        <div className="grid grid-cols-2 sm:grid-cols-7 gap-3 px-4 py-3 border-t border-[#243244] bg-[#0e151f]">
          <div>
            <div className="font-mono text-[10px] text-slate-400">CRANK ANGLE</div>
            <div
              data-testid="live-crank-angle"
              className="font-mono text-sm font-semibold text-sky-300 tabular-nums"
            >
              {kinematics.crankAngleDeg.toFixed(1)}°
            </div>
          </div>
          <div>
            <div className="font-mono text-[10px] text-slate-400" title="Saved Cam Rule: cam = crank × 0.5">
              CAM ANGLE (0.5×)
            </div>
            <div
              data-testid="live-cam-angle"
              className="font-mono text-sm font-semibold text-amber-300 tabular-nums"
            >
              {kinematics.camAngleDeg.toFixed(1)}°
            </div>
          </div>
          <div>
            <div className="font-mono text-[10px] text-slate-400">PISTON HEIGHT</div>
            <div
              data-testid="live-piston-height"
              className="font-mono text-sm font-semibold text-slate-100 tabular-nums"
            >
              {kinematics.pistonHeightIn.toFixed(3)} in
            </div>
          </div>
          <div>
            <div className="font-mono text-[10px] text-slate-400">PISTON VELOCITY</div>
            <div
              data-testid="live-piston-velocity"
              className="font-mono text-sm font-semibold text-slate-100 tabular-nums"
            >
              {Math.abs(kinematics.pistonVelocityFtMin).toFixed(0)} ft/min
            </div>
          </div>
          <div>
            <div className="font-mono text-[10px] text-slate-400">FIRING CYLINDER</div>
            <div className="font-mono text-sm font-semibold text-emerald-400 tabular-nums">
              CYL #{kinematics.activeFiringCylinder}
            </div>
          </div>
          <div className="flex flex-col justify-center">
            <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 mb-1">
              <label htmlFor="cycle-rpm-slider">CYCLE RPM</label>
              <span className="text-slate-200 tabular-nums">{cycleRpm.toLocaleString()}</span>
            </div>
            <input
              id="cycle-rpm-slider"
              type="range"
              min={650}
              max={Math.max(5500, effectiveEngineSpec.redlineRpm)}
              step={50}
              value={Math.min(cycleRpm, Math.max(5500, effectiveEngineSpec.redlineRpm))}
              onChange={(e) => setCycleRpm(Number(e.target.value))}
              className="cad-slider w-full"
            />
          </div>
          <div className="flex flex-col justify-center">
            <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 mb-1">
              <label htmlFor="engine-load-slider">ENGINE LOAD</label>
              <span className="text-amber-300 tabular-nums">{loadPct}%</span>
            </div>
            <input
              id="engine-load-slider"
              data-testid="bench-load-slider"
              type="range"
              min={10}
              max={100}
              step={5}
              value={loadPct}
              onChange={(e) => setLoadPct(Number(e.target.value))}
              className="cad-slider w-full"
            />
          </div>
        </div>

        {/* Coolant Circuit, Bearings & Oil, Airflow/Fuel, and Weiand #7136 Stack Audit (with Fault Red Gauges) */}
        <div
          data-testid="bench-fluid-thermal-bar"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2 px-4 py-2.5 border-t border-[#1c2838] bg-[#0b1119] font-mono text-[10px]"
        >
          {(() => {
            const isFault = activeFaultMode !== 'Nominal';
            const ectDisplay = isFault ? faultSim.ectF : coolantState.thermostatOutletF;
            const gpmDisplay = isFault ? faultSim.coolantFlowGpm : coolantState.flowGpm;
            const hotspotDisplay = isFault ? faultSim.hotspotTempF : coolantState.exhaustPortTempF;
            const oilPsiDisplay = isFault ? faultSim.oilPressurePsi : bearingState.oilPressurePsi;
            const oilTempDisplay = isFault ? faultSim.oilTempF : bearingState.oilTempF;
            const mainBrgDisplay = isFault ? faultSim.mainBearingTempF : bearingState.mainBearingTempF;
            const rodBrgDisplay = isFault ? faultSim.rodBearingTempF : bearingState.rodBearingTempF;
            const camBrgDisplay = isFault ? faultSim.camBearingTempF : bearingState.camBearingTempF;
            const afrDisplay = isFault ? faultSim.afr : airFuelState.afr;
            const fuelPsiDisplay = isFault ? faultSim.fuelPressurePsi : airFuelState.fuelPressurePsi;
            const egtDisplay = isFault ? faultSim.egtF : Math.round(1080 + (cycleRpm / 6200) * 320);

            return (
              <>
                <div
                  data-testid="bench-coolant-tile"
                  className={`p-2 border rounded-sm space-y-0.5 ${
                    faultSim.alerts.coolantRed
                      ? 'border-rose-500 bg-rose-950/45 text-rose-100'
                      : 'border-[#1f2d3f] bg-[#0e1520]'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between gap-1 font-semibold whitespace-nowrap ${
                      faultSim.alerts.coolantRed ? 'text-rose-300' : 'text-sky-300'
                    }`}
                  >
                    <span>
                      COOLANT ({ectDisplay}°F ECT){faultSim.alerts.coolantRed ? ' · RED ALERT' : ''}
                    </span>
                    <span className="tabular-nums">{gpmDisplay} GPM</span>
                  </div>
                  <div className="text-slate-200 tabular-nums">
                    Pump {coolantState.waterPumpTempF}°F → Block {ectDisplay}°F → Hotspot {hotspotDisplay}°F
                  </div>
                  <div className="text-slate-400 tabular-nums">
                    Radiator Δ {coolantState.radiatorDropF}°F · T-Stat {ectDisplay}°F
                  </div>
                </div>

                <div
                  data-testid="bench-oil-tile"
                  className={`p-2 border rounded-sm space-y-0.5 ${
                    faultSim.alerts.oilRed || faultSim.alerts.bearingRed
                      ? 'border-rose-500 bg-rose-950/45 text-rose-100'
                      : 'border-[#1f2d3f] bg-[#0e1520]'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between gap-1 font-semibold whitespace-nowrap ${
                      faultSim.alerts.oilRed || faultSim.alerts.bearingRed ? 'text-rose-300' : 'text-amber-300'
                    }`}
                  >
                    <span>
                      BEARINGS · {faultSim.alerts.oilRed ? 'LOW OIL PRESS' : bearingState.thermalAlert}
                    </span>
                    <span className="tabular-nums">
                      {oilPsiDisplay} PSI · {bearingState.oilFlowGpm} GPM
                    </span>
                  </div>
                  <div className="text-slate-200 tabular-nums">
                    Main {mainBrgDisplay}°F · Rod {rodBrgDisplay}°F · Cam {camBrgDisplay}°F
                  </div>
                  <div className="text-slate-400 tabular-nums">
                    Oil Sump {oilTempDisplay}°F (Baseline 200°F / 45 PSI)
                  </div>
                </div>

                <div
                  data-testid="bench-airfuel-tile"
                  className={`p-2 border rounded-sm space-y-0.5 ${
                    faultSim.alerts.afrRed || faultSim.alerts.egtRed
                      ? 'border-rose-500 bg-rose-950/45 text-rose-100'
                      : 'border-[#1f2d3f] bg-[#0e1520]'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between gap-1 font-semibold whitespace-nowrap ${
                      faultSim.alerts.afrRed || faultSim.alerts.egtRed ? 'text-rose-300' : 'text-cyan-300'
                    }`}
                  >
                    <span>AIRFLOW &amp; FUEL{faultSim.alerts.afrRed ? ' · LEAN ALERT' : ''}</span>
                    <span className="tabular-nums">{airFuelState.airflowCfm} CFM</span>
                  </div>
                  <div className="text-slate-200 tabular-nums">
                    Fuel {fuelPsiDisplay} PSI · {afrDisplay.toFixed(1)} AFR · EGT {egtDisplay}°F
                  </div>
                  <div className="text-slate-400 tabular-nums">
                    Active Spray: CYL #{airFuelState.activeFiringCylinder} ({airFuelState.fuelPulseDutyPct}% duty)
                  </div>
                </div>
              </>
            );
          })()}

          <div className="p-2 border border-rose-500/35 bg-rose-950/15 rounded-sm space-y-0.5">
            <div className="flex items-center justify-between gap-1 text-rose-300 font-semibold">
              <span className="whitespace-nowrap">WEIAND #7136 AUDIT</span>
              <span className="text-[9px] px-1 border border-rose-500/40 rounded-xs whitespace-nowrap">
                NEEDS MEASUREMENT
              </span>
            </div>
            <div className="text-slate-200 tabular-nums">
              9.025&quot; + 3.6875&quot; = {weiandAudit.summedStackHeightIn.toFixed(4)}&quot; vs{' '}
              {weiandAudit.derivedDeckApexIn}&quot;
            </div>
            <div className="text-amber-300 tabular-nums">
              Δ {weiandAudit.discrepancyIn.toFixed(4)}&quot; flagged ({weiandAudit.provenance})
            </div>
          </div>
        </div>

        {/* Sisters #5: Visible Simulation Assumptions & Simplified Equations Panel */}
        <div
          data-testid="bench-sim-assumptions-bar"
          className="px-4 py-1.5 border-t border-[#1b2736] bg-[#0a1017] font-mono text-[10px] text-slate-300 space-y-1.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-400">
              Saved Cam Rule: Camshaft &amp; cam timing sprocket rotate at 0.5× crank angle (1:2 ratio).
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                data-testid="bench-sim-equations-toggle"
                onClick={() => setBenchSimAssumptionsOpen((v) => !v)}
                className="px-2 py-0.5 rounded-sm border border-amber-500/40 bg-amber-950/20 text-amber-200 hover:border-amber-400 cursor-pointer"
              >
                {benchSimAssumptionsOpen ? 'Hide Sim Equations & Assumptions' : 'Sim Equations & Assumptions (Illustrative)'}
              </button>
              <span className="text-sky-300">SOURCED / DERIVED / CONCEPT / NEEDING RAY&apos;S MEASUREMENT tracked</span>
            </div>
          </div>

          {benchSimAssumptionsOpen && (
            <div
              data-testid="bench-sim-equations-panel"
              className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2 pt-1.5 border-t border-[#1c2838] text-[10px]"
            >
              <div className="p-2 border border-[#1f2d3f] bg-[#0e1520] rounded-sm space-y-0.5">
                <div className="text-sky-300 font-semibold">COOLANT FLOW (ILLUSTRATIVE)</div>
                <div className="text-slate-200">GPM = 6.2 + (RPM / 1000) × 9.75</div>
                <div className="text-slate-400">
                  T_hot = T_ect + (Load × 0.62) + (RPM / 6200) × 38°F; not CFD.
                </div>
              </div>
              <div className="p-2 border border-[#1f2d3f] bg-[#0e1520] rounded-sm space-y-0.5">
                <div className="text-amber-300 font-semibold">BEARING HEAT &amp; OIL (ILLUSTRATIVE)</div>
                <div className="text-slate-200">T_rod = T_sump + Load×0.28 + RPM/120 − Cooling</div>
                <div className="text-slate-400">
                  Oil PSI drops dynamically when Sump &gt; 220°F viscosity thinning; not FEA.
                </div>
              </div>
              <div className="p-2 border border-[#1f2d3f] bg-[#0e1520] rounded-sm space-y-0.5">
                <div className="text-cyan-300 font-semibold">AIRFLOW / FUEL / DYNO (MODELED)</div>
                <div className="text-slate-200">CFM = (CID×RPM/3456)×VE×PR; HP = TQ×RPM/5252</div>
                <div className="text-slate-400">
                  Anchored to Ray&apos;s 385/414 or 408/431 provisional peaks; not dyno sheet.
                </div>
              </div>
              <div className="p-2 border border-[#1f2d3f] bg-[#0e1520] rounded-sm space-y-0.5">
                <div className="text-rose-300 font-semibold">FAILURE SIMULATOR (EDUCATIONAL)</div>
                <div className="text-slate-200">Lumped-parameter coupled thermal/AFR offsets</div>
                <div className="text-slate-400">
                  Demonstrates coolant, oil &amp; AFR interdependence — verify physical sensors.
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Active Engine Readout + Clickable Parts List + Photo Uploads */}
      <div className="flex flex-col gap-4">
        <section className="border border-[#243244] bg-[#0e151f] rounded-md p-4">
          <div className="flex items-center justify-between border-b border-[#243244] pb-2.5 mb-3">
            <h2 className="font-mono text-xs font-semibold tracking-wider text-sky-300">
              {effectiveEngineSpec.name.toUpperCase()}
            </h2>
            {appliedSpec.appliedCount > 0 && (
              <span className="font-mono text-[11px] text-emerald-400">
                +{appliedSpec.appliedCount} MODS
              </span>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-xs">
            <div>
              <dt className="text-[10px] text-slate-400">CONFIGURATION</dt>
              <dd className="text-slate-100 font-medium">
                {effectiveEngineSpec.layout}-{effectiveEngineSpec.cylinders} ({effectiveEngineSpec.bankAngleDeg}°)
              </dd>
            </div>
            <div>
              <dt className="text-[10px] text-slate-400">DISPLACEMENT</dt>
              <dd className="text-slate-100 font-medium tabular-nums">
                {derivedEngineSpecs.displacementCid} ci ({derivedEngineSpecs.displacementLiters}L)
              </dd>
            </div>
            <div>
              <dt className="text-[10px] text-slate-400">BORE × STROKE</dt>
              <dd className="text-slate-100 font-medium tabular-nums">
                {effectiveEngineSpec.boreIn.toFixed(3)}&quot; × {effectiveEngineSpec.strokeIn.toFixed(3)}&quot;
              </dd>
            </div>
            <div>
              <dt className="text-[10px] text-slate-400">PEAK POWER</dt>
              <dd className="text-sky-300 font-semibold tabular-nums">
                {effectiveEngineSpec.id === 'SBC 350' ? appliedSpec.horsepower : effectiveEngineSpec.peakHp} hp
              </dd>
            </div>
            <div>
              <dt className="text-[10px] text-slate-400">PEAK TORQUE</dt>
              <dd className="text-slate-100 font-medium tabular-nums">
                {(effectiveEngineSpec.id === 'SBC 350' ? appliedSpec.torqueLbFt : effectiveEngineSpec.peakTqLbFt).toFixed(1)} lb-ft
              </dd>
            </div>
            <div>
              <dt className="text-[10px] text-slate-400">DECK / QUENCH</dt>
              <dd className="text-emerald-300 font-medium tabular-nums">
                {effectiveEngineSpec.deckHeightIn != null ? `${effectiveEngineSpec.deckHeightIn.toFixed(3)}"` : 'UNMAPPED'} /{' '}
                {derivedEngineSpecs.quenchIn != null ? `${derivedEngineSpecs.quenchIn.toFixed(3)}"` : 'UNMAPPED'}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[10px] text-slate-400">FIRING ORDER &amp; INDUCTION</dt>
              <dd className="text-slate-100 font-medium tabular-nums">
                {effectiveEngineSpec.firingOrder} · {effectiveEngineSpec.inductionLabel}
              </dd>
            </div>
          </dl>

          <div
            data-testid="bench-engine-audit-status"
            className={`mt-3 pt-2 border-t border-[#243244] font-mono text-[10px] flex items-center gap-1.5 ${
              engineAudit.canReleaseForShop ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {engineAudit.canReleaseForShop ? (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{engineAudit.summary}</span>
          </div>
        </section>

        {onUploadImage && (
          <DesignDrawerAssetUpload
            title="WORKBENCH PART & REF PHOTO UPLOADS"
            uploadedImages={uploadedImages}
            activeImageId={activePartPhotoId}
            defaultCategory="part-photo"
            uploadedFrom="bench"
            onUploadImage={onUploadImage}
            onSelectImage={(id) => {
              onSelectPartPhoto?.(id);
              if (id) setShowPhotoRef(true);
            }}
            onRemoveImage={onRemoveImage}
            compact
          />
        )}

        <section className="flex-1 flex flex-col border border-[#243244] bg-[#0e151f] rounded-md overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#243244] bg-[#111925]">
            <h3 className="font-mono text-xs font-semibold text-slate-200">
              ASSEMBLY PARTS ({ENGINE_PARTS.length})
            </h3>
            {(selectedPartId || selectedSubPart) && (
              <button
                type="button"
                onClick={handleClearSelection}
                className="inline-flex items-center gap-1 font-mono text-[11px] text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Clear
              </button>
            )}
          </div>

          <div className="divide-y divide-[#1d2938] overflow-y-auto max-h-[250px]">
            {ENGINE_PARTS.map((part) => {
              const isSelected = selectedPartId === part.id;
              return (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => {
                    const next = isSelected ? null : part.id;
                    onSelectPart(next);
                    if (!next) setSelectedSubPart(null);
                  }}
                  className={`w-full text-left px-4 py-2 transition-colors cursor-pointer ${
                    isSelected ? 'bg-sky-500/15' : 'hover:bg-[#141e2b]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-100 truncate">
                      {part.name}
                    </span>
                    <span
                      className={`font-mono text-[10px] shrink-0 ${
                        part.status === 'VERIFIED'
                          ? 'text-emerald-400'
                          : part.status === 'PROVISIONAL'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {part.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                    <span>
                      {part.partNumber}
                      {part.partNumber.startsWith('QF-') ? ' (placeholder)' : ''}
                    </span>
                    <span>{part.massLbs.toFixed(1)} lbs</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Clickable 3D Sub-Part & Assembly Detail Panel */}
          <div
            data-testid="bench-part-detail-panel"
            className="mt-auto border-t border-[#243244] bg-[#0a1017] p-3.5 font-mono text-[11px] space-y-1.5"
          >
            {selectedPart ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sky-300 font-semibold">{selectedPart.name}</span>
                  <span
                    className={`text-[10px] font-semibold ${
                      selectedPart.status === 'VERIFIED'
                        ? 'text-emerald-400'
                        : selectedPart.status === 'PROVISIONAL'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {selectedPart.status}
                  </span>
                </div>
                {selectedSubPart && (
                  <div className="border border-amber-500/40 bg-amber-950/20 px-2.5 py-1.5 rounded-sm space-y-0.5">
                    <div className="text-[10px] text-amber-300 font-semibold">
                      CLICKED 3D PART: {selectedSubPart.subPartLabel}
                    </div>
                    <div className="text-slate-200">Material: {selectedSubPart.subPartMaterial}</div>
                    <div className="text-slate-300">Dims: {selectedSubPart.subPartDimensions}</div>
                    <div className="text-slate-400">{selectedSubPart.subPartNote}</div>
                  </div>
                )}
                <div className="text-slate-200">Material: {selectedPart.material}</div>
                <div className="text-slate-300">Dimensions: {selectedPart.dimensions}</div>
                <div className="text-slate-400 tabular-nums">
                  Peak FEA: {selectedPart.stressPeakKsi} ksi · Peak Temp: {selectedPart.tempPeakF}°F
                </div>
                <div className="text-slate-400">{selectedPart.gdtNote}</div>
              </>
            ) : (
              <div className="text-slate-400">
                Click any part in the 3D viewport (solenoids, springs, pistons, crank, Weiand #7136 ribs, headers, radiator, bolts) or list above to inspect its material, dimensions &amp; status.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
