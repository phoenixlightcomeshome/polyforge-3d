import { useCallback, useEffect, useMemo, useState } from 'react';
import { Cpu, FolderKanban, FolderOpen, Layers, Save } from 'lucide-react';
import {
  DEFAULT_TUNE_PARAMS,
  EngineViewMode,
  MODIFY_UPGRADES,
  TabId,
  TuneParams,
  WORKBENCH_TABS,
} from './data/sbc350Data';
import {
  GEARBOX_CONFIGS,
  POWERTRAIN_PRESETS,
  PowertrainLayoutType,
} from './data/aeroforgeCatalog';
import { applyUpgradesToSpec } from './utils/engineMath';
import { FailureFaultMode } from './utils/engineSimulation';
import { BenchTab } from './components/tabs/BenchTab';
import { CalibrateTab } from './components/tabs/CalibrateTab';
import { SketchBuildTab } from './components/tabs/SketchBuildTab';
import { PartsMatrixTab } from './components/tabs/PartsMatrixTab';
import { DrawingSheetTab } from './components/tabs/DrawingSheetTab';
import { DrawingsTab } from './components/tabs/DrawingsTab';
import { MfgMatrixTab } from './components/tabs/MfgMatrixTab';
import { TuneTab } from './components/tabs/TuneTab';
import { EngineConfigTab } from './components/tabs/EngineConfigTab';
import { ModifyTab } from './components/tabs/ModifyTab';
import { DrivetrainTab } from './components/tabs/DrivetrainTab';
import { AeroMatrixTab } from './components/tabs/AeroMatrixTab';
import { PolyForgeStudioTab } from './components/tabs/PolyForgeStudioTab';
import { AerospaceStudioTab } from './components/tabs/AerospaceStudioTab';
import { DrawingRoomView } from './components/tabs/DrawingRoomView';
import { BuildsLibraryView, SavedBuildRecord } from './components/tabs/BuildsLibraryView';
import { LibraryMatrixView } from './components/tabs/LibraryMatrixView';
import { LivingStageView } from './components/tabs/LivingStageView';
import {
  HardwareCheckResult,
  PolyForgeStudioState,
  StudioModuleId,
} from './types/polyforgeStudio';
import {
  buildEvaluatedSolidSpecs,
  createInitialStudioState,
} from './utils/studioEngine';
import { probeBrowserHardware } from './components/studio/HardwareCapabilitiesPanel';
import {
  ParametricEngineSpec,
  resolveParametricEngine,
} from './data/parametricEngines';
import {
  AUTO_PARTS_KNOWLEDGE,
  AutoPartKnowledgeItem,
} from './data/autoPartsKnowledge';
import {
  Uploaded3dFileAsset,
  UploadedImageAsset,
} from './data/sharedAssets';

export interface SharedPowertrainConfig {
  layout: PowertrainLayoutType;
  boreIn: number;
  strokeIn: number;
  bankAngleDeg: number;
  firingOrder: string;
}

export interface LiveEngineTelemetrySync {
  running: boolean;
  rpm: number;
  crankAngleDeg: number;
}

const STORAGE_KEY = 'polyforge3d_saved_builds_v1';

function readSavedBuildsFromStorage(): SavedBuildRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedBuildRecord[]) : [];
  } catch {
    return [];
  }
}

function GoldPhoenixEmblem() {
  return (
    <svg
      data-testid="gold-phoenix-emblem"
      viewBox="0 0 36 36"
      className="w-7 h-7 shrink-0"
      aria-label="Quantum Studio Gold Phoenix Emblem"
    >
      <defs>
        <linearGradient id="phoenix-gold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <rect
        x="1.5"
        y="1.5"
        width="33"
        height="33"
        rx="4"
        fill="#0d141d"
        stroke="url(#phoenix-gold)"
        strokeWidth="1.25"
      />
      <path
        d="M18 11 C14 7, 7 7, 5 11 C9 12, 11 14, 13 17 C9 15, 7 16, 6 19 C10 19, 13 20, 16 22 L18 28 L20 22 C23 20, 26 19, 30 19 C29 16, 27 15, 23 17 C25 14, 27 12, 31 11 C29 7, 22 7, 18 11 Z"
        fill="url(#phoenix-gold)"
      />
      <path d="M18 5 L20.2 10 L18 13 L15.8 10 Z" fill="#fef08a" />
      <path d="M18 23 L15 30 L18 27.5 L21 30 Z" fill="#f59e0b" />
    </svg>
  );
}

const VALID_DIRECT_TABS: ReadonlySet<string> = new Set([
  ...WORKBENCH_TABS.map((t) => t.id),
  'drawing-room',
  'builds',
  'library-matrix',
  'living-stage',
]);

function resolveInitialTab(): TabId {
  try {
    const param = new URLSearchParams(window.location.search).get('tab');
    if (param && VALID_DIRECT_TABS.has(param)) {
      return param as TabId;
    }
  } catch {
    // Ignore URL parsing errors
  }
  return 'bench';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>(resolveInitialTab);
  const [benchSelectedPartId, setBenchSelectedPartId] = useState<string | null>(null);
  const [selectedRoomSheet, setSelectedRoomSheet] = useState<string>('SHT-01');
  const [appliedUpgradeIds, setAppliedUpgradeIds] = useState<string[]>([]);
  const [tuneParams, setTuneParams] = useState<TuneParams>(DEFAULT_TUNE_PARAMS);
  const [catalogEngineId, setCatalogEngineId] = useState<string>('SBC 350');
  const [catalogTransmissionId, setCatalogTransmissionId] = useState<string>('TH350');
  const [loadedGearbox3dId, setLoadedGearbox3dId] = useState<string>('TH350');
  const [powertrainConfig, setPowertrainConfig] = useState<SharedPowertrainConfig>(() => ({
    layout: 'V8',
    boreIn: POWERTRAIN_PRESETS.V8.defaultBoreIn,
    strokeIn: POWERTRAIN_PRESETS.V8.defaultStrokeIn,
    bankAngleDeg: POWERTRAIN_PRESETS.V8.defaultBankAngleDeg,
    firingOrder: POWERTRAIN_PRESETS.V8.defaultFiringOrder,
  }));
  const [liveEngineSync, setLiveEngineSync] = useState<LiveEngineTelemetrySync>({
    running: false,
    rpm: 2000,
    crankAngleDeg: 0,
  });
  const [savedBuilds, setSavedBuilds] = useState<SavedBuildRecord[]>(readSavedBuildsFromStorage);
  const [buildFlash, setBuildFlash] = useState<string | null>(null);
  const [forcedBenchView, setForcedBenchView] = useState<{ mode: EngineViewMode; seq: number } | null>(null);
  const [forcedAssemblyStep, setForcedAssemblyStep] = useState<{ stepIndex: number; seq: number } | null>(null);
  const [loadedEngineSpec, setLoadedEngineSpec] = useState<ParametricEngineSpec>(() =>
    resolveParametricEngine('SBC 350'),
  );
  const [loadedAutoPartId, setLoadedAutoPartId] = useState<string | null>(null);
  const [uploadedImages, setUploadedImages] = useState<UploadedImageAsset[]>([]);
  const [activeReferenceImageId, setActiveReferenceImageId] = useState<string | null>(null);
  const [activePartPhotoId, setActivePartPhotoId] = useState<string | null>(null);
  const [activeTextureImageId, setActiveTextureImageId] = useState<string | null>(null);
  const [activeBackdropImageId, setActiveBackdropImageId] = useState<string | null>(null);
  const [uploaded3dFiles, setUploaded3dFiles] = useState<Uploaded3dFileAsset[]>([]);
  const [active3dFileId, setActive3dFileId] = useState<string | null>(null);
  const [faultMode, setFaultMode] = useState<FailureFaultMode>('Nominal');

  const loadedAutoPart = useMemo<AutoPartKnowledgeItem | null>(
    () =>
      loadedAutoPartId
        ? AUTO_PARTS_KNOWLEDGE.find((p) => p.id === loadedAutoPartId) ?? null
        : null,
    [loadedAutoPartId],
  );

  // Unified shared PolyForge + Aerospace Studio state
  const [studioModule, setStudioModule] = useState<StudioModuleId>('modeler');
  const [studioState, setStudioState] = useState<PolyForgeStudioState>(createInitialStudioState);
  const [hardwareCheck, setHardwareCheck] = useState<HardwareCheckResult>(() =>
    probeBrowserHardware(),
  );

  const solidSpecs = useMemo(
    () =>
      buildEvaluatedSolidSpecs(
        studioState.features,
        studioState.rollbackIndex,
        studioState.parameters,
        studioState.sketchDimensions,
      ),
    [
      studioState.features,
      studioState.rollbackIndex,
      studioState.parameters,
      studioState.sketchDimensions,
    ],
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedBuilds));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [savedBuilds]);

  useEffect(() => {
    if (!buildFlash) return;
    const timer = window.setTimeout(() => setBuildFlash(null), 2600);
    return () => window.clearTimeout(timer);
  }, [buildFlash]);

  const appliedSpec = useMemo(
    () => applyUpgradesToSpec(appliedUpgradeIds, MODIFY_UPGRADES),
    [appliedUpgradeIds],
  );

  const handleCreateBuild = (name: string) => {
    const newRecord: SavedBuildRecord = {
      id: `build-${Date.now()}`,
      name,
      createdAt: '2026-12-04',
      horsepower: appliedSpec.horsepower,
      torqueLbFt: appliedSpec.torqueLbFt,
      compressionRatio: appliedSpec.compressionRatio,
      upgradeIds: [...appliedUpgradeIds],
      tuneParams: { ...tuneParams },
      catalogEngineId,
      catalogTransmissionId,
    };
    setSavedBuilds((prev) => [newRecord, ...prev]);
    setBuildFlash(`Saved "${name}"`);
  };

  const handleQuickSaveBuild = () => {
    const index = savedBuilds.length + 1;
    handleCreateBuild(`${catalogEngineId} Rev B #${index}`);
  };

  const handleLoadBuild = (build: SavedBuildRecord) => {
    setAppliedUpgradeIds(build.upgradeIds ?? []);
    if (build.tuneParams) setTuneParams(build.tuneParams);
    if (build.catalogEngineId) setCatalogEngineId(build.catalogEngineId);
    if (build.catalogTransmissionId) setCatalogTransmissionId(build.catalogTransmissionId);
    setBuildFlash(`Loaded "${build.name}"`);
    setActiveTab('engine-config');
  };

  const handleHeaderLoadLatest = () => {
    if (savedBuilds.length === 0) {
      setActiveTab('builds');
      return;
    }
    handleLoadBuild(savedBuilds[0]);
  };

  const handleDeleteBuild = (id: string) => {
    setSavedBuilds((prev) => prev.filter((b) => b.id !== id));
  };

  const handleImportBuilds = (imported: SavedBuildRecord[]) => {
    if (!imported.length) return;
    setSavedBuilds((prev) => {
      const existingIds = new Set(prev.map((b) => b.id));
      const fresh = imported.map((b, i) =>
        existingIds.has(b.id) ? { ...b, id: `${b.id}-imp-${Date.now()}-${i}` } : b,
      );
      return [...fresh, ...prev];
    });
    setBuildFlash(`Imported ${imported.length} build snapshot(s)`);
  };

  const handleOpenDrawingRoom = (sheetNo: string) => {
    setSelectedRoomSheet(sheetNo);
    setActiveTab('drawing-room');
  };

  const handleJumpToBenchPart = (partId: string) => {
    setBenchSelectedPartId(partId);
    setActiveTab('bench');
  };

  const handleJumpToAssemblyStep = (stepIndex: number) => {
    setForcedAssemblyStep((prev) => ({ stepIndex, seq: (prev?.seq ?? 0) + 1 }));
    setActiveTab('bench');
  };

  const handleJumpToBenchFea = () => {
    setForcedBenchView((prev) => ({ mode: 'FEA STRESS', seq: (prev?.seq ?? 0) + 1 }));
    setActiveTab('bench');
  };

  const handleJumpToStudioModule = (mod: StudioModuleId) => {
    setStudioModule(mod);
    setActiveTab('polyforge-studio');
    window.scrollTo({ top: 0 });
  };

  const syncSelectEngine = useCallback((idOrSpec: string | ParametricEngineSpec) => {
    const resolved = resolveParametricEngine(idOrSpec);
    setLoadedEngineSpec(resolved);
    setCatalogEngineId(resolved.id);
    const mappedLayout: PowertrainLayoutType =
      resolved.cylinders >= 12
        ? 'V12'
        : resolved.cylinders === 10
          ? 'V10'
          : resolved.cylinders <= 6
            ? 'V6'
            : 'V8';
    setPowertrainConfig({
      layout: mappedLayout,
      boreIn: resolved.boreIn,
      strokeIn: resolved.strokeIn,
      bankAngleDeg: resolved.bankAngleDeg,
      firingOrder: resolved.firingOrder,
    });
  }, []);

  const handleSelectAutoPart = useCallback((part: AutoPartKnowledgeItem | null) => {
    setLoadedAutoPartId(part ? part.id : null);
    if (part) {
      setBuildFlash(`Loaded ${part.system} part: ${part.name}`);
    }
  }, []);

  const handleUploadImage = useCallback((asset: UploadedImageAsset) => {
    setUploadedImages((prev) => [asset, ...prev]);
    if (asset.category === 'texture') {
      setActiveTextureImageId(asset.id);
    } else if (asset.category === 'backdrop') {
      setActiveBackdropImageId(asset.id);
    } else if (asset.category === 'part-photo') {
      setActivePartPhotoId(asset.id);
      setActiveReferenceImageId((prev) => prev ?? asset.id);
    } else {
      setActiveReferenceImageId(asset.id);
      setActivePartPhotoId((prev) => prev ?? asset.id);
    }
    setBuildFlash(`Uploaded image "${asset.name}" (${asset.category})`);
  }, []);

  const handleRemoveImage = useCallback((id: string) => {
    setUploadedImages((prev) => prev.filter((img) => img.id !== id));
    setActiveReferenceImageId((prev) => (prev === id ? null : prev));
    setActivePartPhotoId((prev) => (prev === id ? null : prev));
    setActiveTextureImageId((prev) => (prev === id ? null : prev));
    setActiveBackdropImageId((prev) => (prev === id ? null : prev));
  }, []);

  const handleUpload3dFile = useCallback((file: Uploaded3dFileAsset) => {
    setUploaded3dFiles((prev) => [file, ...prev]);
    setActive3dFileId(file.id);
    setBuildFlash(`Uploaded 3D/Asset file "${file.name}"`);
  }, []);

  const handleRemove3dFile = useCallback((id: string) => {
    setUploaded3dFiles((prev) => prev.filter((f) => f.id !== id));
    setActive3dFileId((prev) => (prev === id ? null : prev));
  }, []);

  const handleLoadCatalogIn3d = useCallback(
    (engineId: string, transPairing?: string, vehicleLabel?: string) => {
      syncSelectEngine(engineId);
      if (transPairing) {
        const matchedGb = GEARBOX_CONFIGS.find(
          (g) =>
            transPairing.toLowerCase().includes(g.id.toLowerCase()) ||
            transPairing.toLowerCase().includes(g.shortLabel.toLowerCase()),
        );
        if (matchedGb) {
          setLoadedGearbox3dId(matchedGb.id);
          setCatalogTransmissionId(matchedGb.id);
        }
      }
      setBuildFlash(
        `Loaded ${engineId}${vehicleLabel ? ` (${vehicleLabel})` : ''} into 3D Bench`,
      );
      setActiveTab('bench');
      window.scrollTo({ top: 0 });
    },
    [syncSelectEngine],
  );

  const handleLoadEngineIn3d = useCallback(
    (idOrSpec: string | ParametricEngineSpec) => {
      syncSelectEngine(idOrSpec);
      const label = typeof idOrSpec === 'string' ? idOrSpec : idOrSpec.name;
      setBuildFlash(`Loaded Powertrain ${label} into 3D Bench`);
      setActiveTab('bench');
      window.scrollTo({ top: 0 });
    },
    [syncSelectEngine],
  );

  const handleLoadGearboxIn3d = useCallback((gearboxId: string) => {
    setLoadedGearbox3dId(gearboxId);
    setCatalogTransmissionId(gearboxId);
    setBuildFlash(`Paired Gearbox ${gearboxId} with 3D Bench`);
  }, []);

  const handleLiveSync = useCallback((sync: LiveEngineTelemetrySync) => {
    setLiveEngineSync((prev) => {
      if (
        prev.running === sync.running &&
        prev.rpm === sync.rpm &&
        Math.abs(prev.crankAngleDeg - sync.crankAngleDeg) < 12
      ) {
        return prev;
      }
      return sync;
    });
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#090d12] text-slate-100">
      {/* Always-Visible Top Engineering Header */}
      <header className="sticky top-0 z-30 border-b border-[#243244] bg-[#0b1017]">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 min-h-12 py-1.5 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <GoldPhoenixEmblem />
            <h1 className="font-display text-sm sm:text-base font-bold tracking-wider text-sky-300 truncate">
              POLYFORGE 3D
            </h1>
            <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
              /
            </span>
            <span className="hidden lg:inline font-mono text-xs text-slate-300 truncate">
              SBC 350 REV B PROTOTYPE WORKBENCH &amp; STUDIO
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            {buildFlash && (
              <span
                data-testid="build-flash-status"
                className="hidden md:inline font-mono text-[11px] text-emerald-300 mr-1"
              >
                {buildFlash}
              </span>
            )}
            <button
              type="button"
              data-testid="nav-library-matrix-btn"
              onClick={() => {
                setActiveTab('library-matrix');
                window.scrollTo({ top: 0 });
              }}
              aria-pressed={activeTab === 'library-matrix'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-xs rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'library-matrix'
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                  : 'bg-[#101721] border-[#263549] text-slate-200 hover:border-sky-500/60'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Library Matrix
            </button>
            <button
              type="button"
              data-testid="nav-living-stage-btn"
              onClick={() => {
                setActiveTab('living-stage');
                window.scrollTo({ top: 0 });
              }}
              aria-pressed={activeTab === 'living-stage'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-xs rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'living-stage'
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                  : 'bg-[#101721] border-[#263549] text-slate-200 hover:border-sky-500/60'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              Living Stage
            </button>
            <button
              type="button"
              onClick={handleQuickSaveBuild}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-xs rounded-sm border bg-[#101721] border-[#263549] text-slate-200 hover:border-amber-400/70 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save Build
            </button>
            <button
              type="button"
              onClick={handleHeaderLoadLatest}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-xs rounded-sm border bg-[#101721] border-[#263549] text-slate-200 hover:border-sky-400/70 hover:text-sky-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Load Build
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('builds')}
              aria-pressed={activeTab === 'builds'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-xs rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'builds'
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                  : 'bg-[#101721] border-[#263549] text-slate-200 hover:border-sky-500/60'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5" />
              Builds ({savedBuilds.length})
            </button>
          </div>
        </div>

        {/* 14-Tab Workbench Navigation Bar */}
        <nav
          aria-label="Workbench Views"
          className="border-t border-[#1b2736] bg-[#0d131c]"
        >
          <div
            role="tablist"
            aria-label="SBC 350 Engineering Tabs"
            className="max-w-[1600px] mx-auto px-3 sm:px-5 flex flex-wrap items-center gap-1 py-1.5"
          >
            {WORKBENCH_TABS.map((tab) => {
              const isActive =
                activeTab === tab.id ||
                (activeTab === 'drawing-room' && tab.id === 'drawings');
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveTab(tab.id);
                    window.scrollTo({ top: 0 });
                  }}
                  className={`px-2 py-1 font-mono text-[11px] rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                      : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-[#141e2b]'
                  }`}
                >
                  <span className="text-slate-500 mr-1 tabular-nums">{tab.index})</span>
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Workbench Viewport */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-4">
        {activeTab === 'bench' && (
          <BenchTab
            selectedEngineId={catalogEngineId}
            onSelectEngine={syncSelectEngine}
            loadedEngineSpec={loadedEngineSpec}
            onSelectEngineSpec={syncSelectEngine}
            loadedAutoPart={loadedAutoPart}
            onSelectAutoPart={handleSelectAutoPart}
            uploadedImages={uploadedImages}
            onUploadImage={handleUploadImage}
            onRemoveImage={handleRemoveImage}
            activePartPhotoId={activePartPhotoId}
            onSelectPartPhoto={setActivePartPhotoId}
            loadedGearboxId={loadedGearbox3dId}
            powertrainConfig={powertrainConfig}
            onLiveTelemetrySync={handleLiveSync}
            appliedSpec={appliedSpec}
            selectedPartId={benchSelectedPartId}
            onSelectPart={setBenchSelectedPartId}
            forcedViewMode={forcedBenchView}
            forcedAssemblyStep={forcedAssemblyStep}
            faultMode={faultMode}
            onChangeFaultMode={setFaultMode}
            onOpenBuildsCompare={() => setActiveTab('builds')}
          />
        )}
        {activeTab === 'calibrate' && (
          <CalibrateTab
            loadedEngineSpec={loadedEngineSpec}
            uploadedImages={uploadedImages}
            activeReferenceImageId={activeReferenceImageId}
            onUploadImage={handleUploadImage}
            onSelectReferenceImage={setActiveReferenceImageId}
            onRemoveImage={handleRemoveImage}
          />
        )}
        {activeTab === 'sketch' && (
          <SketchBuildTab
            uploadedImages={uploadedImages}
            activeReferenceImageId={activeReferenceImageId}
            onUploadImage={handleUploadImage}
            onSelectReferenceImage={setActiveReferenceImageId}
            onRemoveImage={handleRemoveImage}
          />
        )}
        {activeTab === 'parts-matrix' && (
          <PartsMatrixTab
            selectedEngineId={catalogEngineId}
            loadedEngineSpec={loadedEngineSpec}
            loadedAutoPart={loadedAutoPart}
            onSelectAutoPart={handleSelectAutoPart}
            onLoadCatalogIn3d={handleLoadCatalogIn3d}
            onJumpToBenchPart={handleJumpToBenchPart}
            onJumpToAssemblyStep={handleJumpToAssemblyStep}
          />
        )}
        {activeTab === 'drawing-sheet' && (
          <DrawingSheetTab
            selectedEngineId={catalogEngineId}
            onSelectEngine={syncSelectEngine}
            loadedEngineSpec={loadedEngineSpec}
            loadedAutoPart={loadedAutoPart}
            onJumpToBenchPart={handleJumpToBenchPart}
            studioState={studioState}
            solidSpecs={solidSpecs}
          />
        )}
        {activeTab === 'drawings' && (
          <DrawingsTab
            loadedEngineSpec={loadedEngineSpec}
            loadedAutoPart={loadedAutoPart}
            onOpenSheet={setActiveTab}
            onOpenDrawingRoom={handleOpenDrawingRoom}
          />
        )}
        {activeTab === 'drawing-room' && (
          <DrawingRoomView
            sheetNo={selectedRoomSheet}
            onSelectSheet={setSelectedRoomSheet}
            onBackToRegister={() => setActiveTab('drawings')}
            onJumpToBenchPart={handleJumpToBenchPart}
            selectedEngineId={catalogEngineId}
            loadedEngineSpec={loadedEngineSpec}
            loadedAutoPart={loadedAutoPart}
            uploadedImages={uploadedImages}
            activeReferenceImageId={activeReferenceImageId}
            studioState={studioState}
            solidSpecs={solidSpecs}
          />
        )}
        {activeTab === 'mfg-matrix' && (
          <MfgMatrixTab
            loadedEngineSpec={loadedEngineSpec}
            loadedAutoPart={loadedAutoPart}
          />
        )}
        {activeTab === 'tune' && (
          <TuneTab
            tune={tuneParams}
            onChangeTune={setTuneParams}
            faultMode={faultMode}
            onChangeFaultMode={setFaultMode}
            loadedEngineSpec={loadedEngineSpec}
            onQuickSaveBuild={handleQuickSaveBuild}
            onOpenBuildsCompare={() => setActiveTab('builds')}
            savedBuildsCount={savedBuilds.length}
          />
        )}
        {activeTab === 'engine-config' && (
          <EngineConfigTab
            selectedEngineId={catalogEngineId}
            onSelectEngine={syncSelectEngine}
            loadedEngineSpec={loadedEngineSpec}
            onSelectEngineSpec={syncSelectEngine}
            powertrainConfig={powertrainConfig}
            onChangePowertrainConfig={setPowertrainConfig}
            loadedGearboxId={loadedGearbox3dId}
            onLoadEngineIn3d={handleLoadEngineIn3d}
            onLoadGearboxIn3d={handleLoadGearboxIn3d}
            liveEngineSync={liveEngineSync}
            appliedUpgradeIds={appliedUpgradeIds}
            appliedSpec={appliedSpec}
            onQuickSaveBuild={handleQuickSaveBuild}
            onOpenBuildsCompare={() => setActiveTab('builds')}
            savedBuildsCount={savedBuilds.length}
          />
        )}
        {activeTab === 'modify' && (
          <ModifyTab
            appliedUpgradeIds={appliedUpgradeIds}
            onApplyUpgrades={setAppliedUpgradeIds}
            loadedEngineSpec={loadedEngineSpec}
          />
        )}
        {activeTab === 'drivetrain' && (
          <DrivetrainTab
            powertrainConfig={powertrainConfig}
            onChangePowertrainConfig={setPowertrainConfig}
            selectedEngineId={catalogEngineId}
            loadedEngineSpec={loadedEngineSpec}
            loadedGearboxId={loadedGearbox3dId}
            onLoadEngineIn3d={handleLoadEngineIn3d}
            onLoadGearboxIn3d={handleLoadGearboxIn3d}
            onLoadCatalogIn3d={handleLoadCatalogIn3d}
            liveEngineSync={liveEngineSync}
          />
        )}
        {activeTab === 'aero-matrix' && (
          <AeroMatrixTab
            selectedEngineId={catalogEngineId}
            selectedTransmissionId={catalogTransmissionId}
            loadedEngineSpec={loadedEngineSpec}
            onSelectEngine={syncSelectEngine}
            onSelectEngineSpec={syncSelectEngine}
            loadedAutoPart={loadedAutoPart}
            onSelectAutoPart={handleSelectAutoPart}
            onSelectTransmission={(trId) => {
              setCatalogTransmissionId(trId);
              setLoadedGearbox3dId(trId);
            }}
            onLoadCatalogIn3d={handleLoadCatalogIn3d}
            onOpenDrawingRoom={handleOpenDrawingRoom}
          />
        )}
        {activeTab === 'polyforge-studio' && (
          <PolyForgeStudioTab
            studioState={studioState}
            solidSpecs={solidSpecs}
            hardwareCheck={hardwareCheck}
            activeModule={studioModule}
            onChangeModule={setStudioModule}
            onChangeStudioState={setStudioState}
            onRefreshHardware={() => setHardwareCheck(probeBrowserHardware())}
            onJumpToBenchFea={handleJumpToBenchFea}
            loadedEngineSpec={loadedEngineSpec}
            onLoadCustomEngineSpec={syncSelectEngine}
            loadedAutoPart={loadedAutoPart}
            uploadedImages={uploadedImages}
            onUploadImage={handleUploadImage}
            onRemoveImage={handleRemoveImage}
            activeTextureImageId={activeTextureImageId}
            onSelectTextureImage={setActiveTextureImageId}
            activeBackdropImageId={activeBackdropImageId}
            onSelectBackdropImage={setActiveBackdropImageId}
            uploaded3dFiles={uploaded3dFiles}
            active3dFileId={active3dFileId}
            onUpload3dFile={handleUpload3dFile}
            onSelect3dFile={setActive3dFileId}
            onRemove3dFile={handleRemove3dFile}
          />
        )}
        {activeTab === 'aerospace-studio' && (
          <AerospaceStudioTab
            studioState={studioState}
            solidSpecs={solidSpecs}
            hardwareCheck={hardwareCheck}
            onChangeStudioState={setStudioState}
            selectedEngineId={catalogEngineId}
            loadedEngineSpec={loadedEngineSpec}
            selectedTransmissionId={catalogTransmissionId}
            onSelectEngine={syncSelectEngine}
            onSelectTransmission={setCatalogTransmissionId}
            onJumpToStudioModule={handleJumpToStudioModule}
          />
        )}
        {activeTab === 'builds' && (
          <BuildsLibraryView
            builds={savedBuilds}
            currentSpec={appliedSpec}
            appliedUpgradeIds={appliedUpgradeIds}
            loadedEngineSpec={loadedEngineSpec}
            onCreateBuild={handleCreateBuild}
            onQuickSaveBuild={handleQuickSaveBuild}
            onLoadBuild={handleLoadBuild}
            onDeleteBuild={handleDeleteBuild}
            onImportBuilds={handleImportBuilds}
          />
        )}
        {activeTab === 'library-matrix' && (
          <LibraryMatrixView
            onJumpToTab={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0 });
            }}
          />
        )}
        {activeTab === 'living-stage' && (
          <LivingStageView
            onOpenLibraryMatrix={() => {
              setActiveTab('library-matrix');
              window.scrollTo({ top: 0 });
            }}
          />
        )}
      </main>
    </div>
  );
}
