import { useEffect, useMemo, useState } from 'react';
import { FolderKanban, FolderOpen, Save } from 'lucide-react';
import {
  DEFAULT_TUNE_PARAMS,
  EngineViewMode,
  MODIFY_UPGRADES,
  TabId,
  TuneParams,
  WORKBENCH_TABS,
} from './data/sbc350Data';
import { applyUpgradesToSpec } from './utils/engineMath';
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

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('bench');
  const [benchSelectedPartId, setBenchSelectedPartId] = useState<string | null>(null);
  const [selectedRoomSheet, setSelectedRoomSheet] = useState<string>('SHT-01');
  const [appliedUpgradeIds, setAppliedUpgradeIds] = useState<string[]>([]);
  const [tuneParams, setTuneParams] = useState<TuneParams>(DEFAULT_TUNE_PARAMS);
  const [catalogEngineId, setCatalogEngineId] = useState<string>('SBC 350');
  const [catalogTransmissionId, setCatalogTransmissionId] = useState<string>('TH350');
  const [savedBuilds, setSavedBuilds] = useState<SavedBuildRecord[]>(readSavedBuildsFromStorage);
  const [buildFlash, setBuildFlash] = useState<string | null>(null);
  const [forcedBenchView, setForcedBenchView] = useState<{ mode: EngineViewMode; seq: number } | null>(null);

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

  const handleOpenDrawingRoom = (sheetNo: string) => {
    setSelectedRoomSheet(sheetNo);
    setActiveTab('drawing-room');
  };

  const handleJumpToBenchPart = (partId: string) => {
    setBenchSelectedPartId(partId);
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

  return (
    <div className="min-h-screen flex flex-col bg-[#090d12] text-slate-100">
      {/* Always-Visible Top Engineering Header */}
      <header className="sticky top-0 z-30 border-b border-[#243244] bg-[#0b1017]">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <GoldPhoenixEmblem />
            <h1 className="font-display text-sm sm:text-base font-bold tracking-wider text-sky-300 truncate">
              POLYFORGE 3D
            </h1>
            <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
              /
            </span>
            <span className="hidden md:inline font-mono text-xs text-slate-300 truncate">
              SBC 350 REV B PROTOTYPE WORKBENCH &amp; STUDIO
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
            onSelectEngine={setCatalogEngineId}
            appliedSpec={appliedSpec}
            selectedPartId={benchSelectedPartId}
            onSelectPart={setBenchSelectedPartId}
            forcedViewMode={forcedBenchView}
          />
        )}
        {activeTab === 'calibrate' && <CalibrateTab />}
        {activeTab === 'sketch' && <SketchBuildTab />}
        {activeTab === 'parts-matrix' && (
          <PartsMatrixTab onJumpToBenchPart={handleJumpToBenchPart} />
        )}
        {activeTab === 'drawing-sheet' && (
          <DrawingSheetTab
            selectedEngineId={catalogEngineId}
            onSelectEngine={setCatalogEngineId}
            onJumpToBenchPart={handleJumpToBenchPart}
          />
        )}
        {activeTab === 'drawings' && (
          <DrawingsTab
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
          />
        )}
        {activeTab === 'mfg-matrix' && <MfgMatrixTab />}
        {activeTab === 'tune' && <TuneTab tune={tuneParams} onChangeTune={setTuneParams} />}
        {activeTab === 'engine-config' && (
          <EngineConfigTab
            selectedEngineId={catalogEngineId}
            onSelectEngine={setCatalogEngineId}
            appliedUpgradeIds={appliedUpgradeIds}
            appliedSpec={appliedSpec}
          />
        )}
        {activeTab === 'modify' && (
          <ModifyTab
            appliedUpgradeIds={appliedUpgradeIds}
            onApplyUpgrades={setAppliedUpgradeIds}
          />
        )}
        {activeTab === 'drivetrain' && <DrivetrainTab />}
        {activeTab === 'aero-matrix' && (
          <AeroMatrixTab
            selectedEngineId={catalogEngineId}
            selectedTransmissionId={catalogTransmissionId}
            onSelectEngine={setCatalogEngineId}
            onSelectTransmission={setCatalogTransmissionId}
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
          />
        )}
        {activeTab === 'aerospace-studio' && (
          <AerospaceStudioTab
            studioState={studioState}
            solidSpecs={solidSpecs}
            hardwareCheck={hardwareCheck}
            onChangeStudioState={setStudioState}
            selectedEngineId={catalogEngineId}
            selectedTransmissionId={catalogTransmissionId}
            onSelectEngine={setCatalogEngineId}
            onSelectTransmission={setCatalogTransmissionId}
            onJumpToStudioModule={handleJumpToStudioModule}
          />
        )}
        {activeTab === 'builds' && (
          <BuildsLibraryView
            builds={savedBuilds}
            currentSpec={appliedSpec}
            appliedUpgradeIds={appliedUpgradeIds}
            onCreateBuild={handleCreateBuild}
            onQuickSaveBuild={handleQuickSaveBuild}
            onLoadBuild={handleLoadBuild}
            onDeleteBuild={handleDeleteBuild}
          />
        )}
      </main>
    </div>
  );
}
