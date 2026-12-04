import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Square,
  RotateCcw,
  Ruler,
  Sun,
  Moon,
  Tag,
  Sparkles,
  ScanEye,
  Wind,
  Camera,
} from 'lucide-react';
import {
  ACTIVE_ENGINE_BASELINE,
  AEROFORGE_ENGINES_12,
  CameraPreset,
  ENGINE_3D_PROFILES,
  ENGINE_PARTS,
  EngineViewMode,
} from '../../data/sbc350Data';
import { calculateCrankKinematics, CrankKinematics } from '../../utils/engineMath';
import {
  evaluateWeiand7136HeightAudit,
  simulateAirflowAndFuel,
  simulateBearingThermalAndOil,
  simulateCoolantCircuit,
} from '../../utils/engineThermalFlow';
import { SubPartSelectionInfo } from '../three/engineAssemblyBuilder';
import {
  EngineBenchViewport,
  MeasureReadout,
  ProjectedCalloutPoint,
  StudioBackdropMode,
} from '../three/EngineBenchViewport';
import { QualityTier } from '../three/showroomPbrRenderer';

interface BenchTabProps {
  selectedEngineId: string;
  onSelectEngine: (engineId: string) => void;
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
}

const CAMERA_PRESETS: CameraPreset[] = ['FRONT', 'TOP', 'ISO'];
const VIEW_MODES: EngineViewMode[] = [
  'PBR',
  'CUTAWAY / X-RAY',
  'FEA STRESS',
  'THERMAL',
  'GD&T CLASH',
];

export function BenchTab({
  selectedEngineId,
  onSelectEngine,
  appliedSpec,
  selectedPartId,
  onSelectPart,
  forcedViewMode,
}: BenchTabProps) {
  const [viewMode, setViewMode] = useState<EngineViewMode>('PBR');
  useEffect(() => {
    if (forcedViewMode) {
      setViewMode(forcedViewMode.mode);
    }
  }, [forcedViewMode]);
  const [studioBg, setStudioBg] = useState<StudioBackdropMode>('dark');
  const [quality, setQuality] = useState<QualityTier>('high');
  const [showCallouts, setShowCallouts] = useState<boolean>(false);
  const [calloutPts, setCalloutPts] = useState<ProjectedCalloutPoint[]>([]);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('ISO');
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [runCycle, setRunCycle] = useState(false);
  const [cycleRpm, setCycleRpm] = useState(2000);
  const [loadPct, setLoadPct] = useState(65);
  const [showAirFuelFlow, setShowAirFuelFlow] = useState(false);
  const [showPhotoRef, setShowPhotoRef] = useState(false);
  const [kinematics, setKinematics] = useState<CrankKinematics>(() =>
    calculateCrankKinematics(0, 2000, 3.48, 5.7),
  );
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

  const weiandAudit = useMemo(() => evaluateWeiand7136HeightAudit(), []);
  const coolantState = useMemo(
    () => simulateCoolantCircuit({ rpm: cycleRpm, loadPct, baseEctF: 192, baseCoolantF: 190 }),
    [cycleRpm, loadPct],
  );
  const bearingState = useMemo(
    () =>
      simulateBearingThermalAndOil({
        rpm: cycleRpm,
        loadPct,
        baseOilTempF: 200,
        baseOilPressurePsi: 45,
      }),
    [cycleRpm, loadPct],
  );
  const airFuelState = useMemo(
    () =>
      simulateAirflowAndFuel({
        rpm: cycleRpm,
        crankAngleDeg: kinematics.crankAngleDeg,
        boostPsi: selectedEngineId === 'SBC 350' ? 6.5 : 0,
        vePct: 100,
        afr: 12.0,
        fuelPressurePsi: 45,
        fuelPumpOn: true,
      }),
    [cycleRpm, kinematics.crankAngleDeg, selectedEngineId],
  );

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
  const activeCatalogEngine =
    AEROFORGE_ENGINES_12.find((e) => e.id === selectedEngineId) ?? AEROFORGE_ENGINES_12[0];
  const activeProfile = ENGINE_3D_PROFILES[selectedEngineId] ?? ENGINE_3D_PROFILES['SBC 350'];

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
              title="Compare against Ray's real camless SBC 350 hot-rod reference photo"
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

        {/* Live Engine Type Selector Strip (All 12 Packet 3 Engines Selectable Live) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-[#1c2838] bg-[#0c131d] font-mono text-[11px]">
          <div className="flex items-center gap-2">
            <label htmlFor="bench-engine-select" className="text-slate-400">
              LIVE ENGINE TYPE (12):
            </label>
            <select
              id="bench-engine-select"
              data-testid="bench-engine-select"
              value={selectedEngineId}
              onChange={(e) => {
                onSelectEngine(e.target.value);
                setSelectedSubPart(null);
              }}
              className="px-2.5 py-1 bg-[#090d12] border border-[#2a3b50] text-sky-300 font-semibold rounded-sm focus:outline-none focus:border-sky-400"
            >
              {AEROFORGE_ENGINES_12.map((eng) => (
                <option key={eng.id} value={eng.id}>
                  {eng.name} ({eng.ci} ci · {eng.hp} hp)
                </option>
              ))}
            </select>
          </div>
          <span className="text-slate-400 truncate max-w-[540px]">{activeProfile.description}</span>
        </div>

        {/* Optional Side-by-Side Photo Reference Comparison Strip */}
        {showPhotoRef && (
          <div
            data-testid="bench-photo-ref-panel"
            className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-3 p-3 border-b border-[#243244] bg-[#0b121b]"
          >
            <img
              src={`${import.meta.env.BASE_URL}assets/aistudio/4751_16_o7og_8441df2f.webp`}
              alt="Ray's real camless SBC 350 hot rod visual truth reference"
              className="w-full h-40 object-cover rounded-sm border border-[#2c3f57]"
            />
            <div className="font-mono text-[11px] space-y-1.5">
              <div className="flex items-center justify-between border-b border-[#1d2b3c] pb-1">
                <span className="text-rose-300 font-semibold">
                  VISUAL TRUTH AUDIT — RAY&apos;S REAL CAMLESS SBC 350 PHOTO
                </span>
                <span className="text-[10px] text-emerald-300">SOURCED VISUAL SPEC</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-slate-300 text-[10px]">
                <div>• 16 vertical overhead solenoids (E-I-I-E-E-I-I-E), base coil springs, blue caps, black top rails</div>
                <div>• Weiand #7136 ribbed 6-71 blower + forward polished horn + twin-barrel bugcatcher + braided AN lines</div>
                <div>• Slotted front crank hub stator w/ visible copper windings + vented 8-ribbed copper alternator + belt</div>
                <div>• Chevy Orange block, round billet front timing cover, water pump, thermostat neck, finned front radiator</div>
              </div>
              <div className="text-[10px] text-amber-300 pt-0.5">
                {weiandAudit.note}
              </div>
            </div>
          </div>
        )}

        {/* 3D Canvas Container */}
        <div ref={canvasWrapRef} className="relative flex-1 min-h-[440px] bg-[#090e14]">
          <EngineBenchViewport
            selectedEngineId={selectedEngineId}
            viewMode={viewMode}
            studioBg={studioBg}
            quality={quality}
            showCallouts={showCallouts}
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
            onKinematicsUpdate={setKinematics}
            measureActive={measureActive}
            measureResetTrigger={measureResetTrigger}
            onMeasureUpdate={setMeasureReadout}
            onCalloutsProjected={setCalloutPts}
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

          {/* Showroom Corner Tag (minimal top-left indicator) */}
          <div className="absolute left-3 top-3 bg-[#0d141d]/95 border border-[#243244] px-2.5 py-1 rounded-sm pointer-events-none font-mono text-[10px] text-slate-300">
            {activeCatalogEngine.name} · {quality === 'high' ? 'Studio High HDRI' : 'Balanced'} · Click any part to inspect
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
              max={6200}
              step={50}
              value={cycleRpm}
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

        {/* Coolant Circuit, Bearings & Oil, Airflow/Fuel, and Weiand #7136 Stack Audit */}
        <div
          data-testid="bench-fluid-thermal-bar"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2 px-4 py-2.5 border-t border-[#1c2838] bg-[#0b1119] font-mono text-[10px]"
        >
          <div className="p-2 border border-[#1f2d3f] bg-[#0e1520] rounded-sm space-y-0.5">
            <div className="flex items-center justify-between gap-1 text-sky-300 font-semibold whitespace-nowrap">
              <span>COOLANT (192°F ECT)</span>
              <span className="tabular-nums">{coolantState.flowGpm} GPM</span>
            </div>
            <div className="text-slate-300 tabular-nums">
              Pump {coolantState.waterPumpTempF}°F → Block {coolantState.blockJacketTempF}°F → Chambers{' '}
              {coolantState.chamberHotspotTempF}°F
            </div>
            <div className="text-slate-400 tabular-nums">
              Exh Port {coolantState.exhaustPortTempF}°F · T-Stat {coolantState.thermostatOutletF}°F · Δ{' '}
              {coolantState.radiatorDropF}°F
            </div>
          </div>

          <div className="p-2 border border-[#1f2d3f] bg-[#0e1520] rounded-sm space-y-0.5">
            <div className="flex items-center justify-between gap-1 text-amber-300 font-semibold whitespace-nowrap">
              <span>BEARINGS · {bearingState.thermalAlert}</span>
              <span className="tabular-nums">
                {bearingState.oilPressurePsi} PSI · {bearingState.oilFlowGpm} GPM
              </span>
            </div>
            <div className="text-slate-300 tabular-nums">
              Main {bearingState.mainBearingTempF}°F · Rod {bearingState.rodBearingTempF}°F · Cam{' '}
              {bearingState.camBearingTempF}°F
            </div>
            <div className="text-slate-400 tabular-nums">
              Oil Sump {bearingState.oilTempF}°F (Baseline 200°F / 45 PSI)
            </div>
          </div>

          <div className="p-2 border border-[#1f2d3f] bg-[#0e1520] rounded-sm space-y-0.5">
            <div className="flex items-center justify-between gap-1 text-cyan-300 font-semibold whitespace-nowrap">
              <span>AIRFLOW &amp; FUEL</span>
              <span className="tabular-nums">{airFuelState.airflowCfm} CFM</span>
            </div>
            <div className="text-slate-300 tabular-nums">
              Throat {airFuelState.intakeVelocityFtSec} ft/s · Fuel {airFuelState.fuelPressurePsi} PSI ·{' '}
              {airFuelState.afr.toFixed(1)} AFR
            </div>
            <div className="text-slate-400 tabular-nums">
              Active Spray: CYL #{airFuelState.activeFiringCylinder} ({airFuelState.fuelPulseDutyPct}% duty)
            </div>
          </div>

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

        <div className="px-4 py-1.5 border-t border-[#1b2736] bg-[#0a1017] font-mono text-[10px] text-slate-400 flex flex-wrap justify-between gap-2">
          <span>Saved Cam Rule: Camshaft &amp; cam timing sprocket rotate at 0.5× crank angle (1:2 ratio).</span>
          <span className="text-sky-300">SOURCED / DERIVED / CONCEPT / NEEDING RAY&apos;S MEASUREMENT tracked</span>
        </div>
      </div>

      {/* Right Column: Active Engine Readout + Clickable Parts List & Detail Inspector */}
      <div className="flex flex-col gap-4">
        <section className="border border-[#243244] bg-[#0e151f] rounded-md p-4">
          <div className="flex items-center justify-between border-b border-[#243244] pb-2.5 mb-3">
            <h2 className="font-mono text-xs font-semibold tracking-wider text-sky-300">
              {ACTIVE_ENGINE_BASELINE.designation}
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
              <dd className="text-slate-100 font-medium">{ACTIVE_ENGINE_BASELINE.architecture}</dd>
            </div>
            <div>
              <dt className="text-[10px] text-slate-400">DISPLACEMENT</dt>
              <dd className="text-slate-100 font-medium tabular-nums">
                {ACTIVE_ENGINE_BASELINE.displacementCi} ci
              </dd>
            </div>
            <div>
              <dt className="text-[10px] text-slate-400">COMPRESSION</dt>
              <dd className="text-slate-100 font-medium tabular-nums">
                {ACTIVE_ENGINE_BASELINE.compressionBaseline} compression
              </dd>
            </div>
            <div>
              <dt className="text-[10px] text-slate-400">PEAK POWER</dt>
              <dd className="text-sky-300 font-semibold tabular-nums">
                {appliedSpec.horsepower} hp
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[10px] text-slate-400">PEAK TORQUE</dt>
              <dd className="text-slate-100 font-medium tabular-nums">
                {appliedSpec.torqueLbFt.toFixed(1)} lb-ft @ 3,700 rpm
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[10px] text-slate-400">FIRING ORDER</dt>
              <dd className="text-slate-100 font-medium tabular-nums">
                firing order {ACTIVE_ENGINE_BASELINE.firingOrder}
              </dd>
            </div>
          </dl>

          {selectedEngineId !== 'SBC 350' && (
            <div
              data-testid="bench-catalog-engine-readout"
              className="mt-3 pt-2.5 border-t border-[#243244] font-mono text-[11px] flex items-center justify-between text-amber-300"
            >
              <span>VIEWPORT: {activeCatalogEngine.name}</span>
              <span className="tabular-nums">
                {activeCatalogEngine.ci} ci · {activeCatalogEngine.hp} hp
              </span>
            </div>
          )}
        </section>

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
