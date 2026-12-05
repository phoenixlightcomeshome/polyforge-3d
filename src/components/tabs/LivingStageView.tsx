import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  Flame,
  RotateCcw,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  BASELINE_TWIN_PARAMS,
  type EngineTwinParams,
  solveLivingBlueprint,
} from '../../core/livingBlueprint';
import { SBC_350_VERIFIED_BASELINE } from '../../core/invariants';
import { CoutureAppKernel } from '../../devtools/coutureRegistry';
import { EngineBandSynth } from '../../audio/engineBandSynth';
import { WebGPULivingStage } from '../../gfx/WebGPUStage';

interface TelemetryLogItem {
  id: number;
  channel: string;
  summary: string;
}

interface LivingStageViewProps {
  onOpenLibraryMatrix?: () => void;
}

export function LivingStageView({ onOpenLibraryMatrix }: LivingStageViewProps) {
  const stageMountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<WebGPULivingStage | null>(null);
  const synthRef = useRef<EngineBandSynth | null>(null);
  const kernelRef = useRef<CoutureAppKernel | null>(null);
  const logSeqRef = useRef(0);

  const [params, setParams] = useState<EngineTwinParams>(BASELINE_TWIN_PARAMS);
  const [gpuBackend, setGpuBackend] = useState<'Initializing...' | 'WebGPU' | 'WebGL2' | 'Unavailable'>('Initializing...');
  const [stageError, setStageError] = useState<string | null>(null);
  const [audioActive, setAudioActive] = useState(false);
  const [telemetryLogs, setTelemetryLogs] = useState<TelemetryLogItem[]>([]);
  const [registeredKernelSpecs, setRegisteredKernelSpecs] = useState<
    Array<{ id: string; label: string; value: unknown; unit: string }>
  >([]);

  const snapshot = useMemo(() => solveLivingBlueprint(params), [params]);

  const currentRpmPoint = useMemo(() => {
    let closest = snapshot.dynoCurve[0];
    let bestDiff = Infinity;
    for (const pt of snapshot.dynoCurve) {
      const diff = Math.abs(pt.rpm - params.rpm);
      if (diff < bestDiff) {
        bestDiff = diff;
        closest = pt;
      }
    }
    return closest;
  }, [snapshot.dynoCurve, params.rpm]);

  // Initialize CoutureAppKernel once
  useEffect(() => {
    const kernel = new CoutureAppKernel();
    kernel.registerModule({
      id: 'living-blueprint-solver',
      section: '12_TWIN_TELEMETRY',
      version: '2026.1',
      solve: (input: EngineTwinParams, ctx) => {
        const result = solveLivingBlueprint(input);
        ctx.emitTelemetry('blueprint.solve', {
          peakHp: result.peakHp,
          peakTq: result.peakTorqueLbFt,
          harmony: result.bandHarmonyIndex,
          cid: result.displacementCuIn,
        });
        for (const spec of result.derivedSpecs) {
          ctx.registerSpec(spec);
        }
        return result;
      },
    });
    kernel.registerModule({
      id: 'thermal-flow-telemetry',
      section: '07_COOLING_THERMAL',
      version: '2026.1',
      solve: (input: { rpm: number; bearingTempC: number; coolantFlowGpm: number }, ctx) => {
        ctx.emitTelemetry('stage.thermal', {
          rpm: input.rpm,
          bearingTempC: input.bearingTempC,
          coolantGpm: input.coolantFlowGpm,
        });
        return input;
      },
    });

    const unsub = kernel.onTelemetry((channel, payload) => {
      const id = ++logSeqRef.current;
      const summary = Object.entries(payload)
        .map(([k, v]) => `${k}=${v}`)
        .join(' · ');
      setTelemetryLogs((prev) => [{ id, channel, summary }, ...prev].slice(0, 6));
    });

    kernelRef.current = kernel;
    return () => {
      unsub();
      kernelRef.current = null;
    };
  }, []);

  // Run kernel modules on param change
  useEffect(() => {
    const kernel = kernelRef.current;
    if (!kernel) return;
    kernel.runModule('living-blueprint-solver', params);
    kernel.runModule('thermal-flow-telemetry', {
      rpm: params.rpm,
      bearingTempC: currentRpmPoint?.bearingTempC ?? 92,
      coolantFlowGpm: params.coolantFlowGpm,
    });
    setRegisteredKernelSpecs(
      kernel.getAllRegisteredSpecs().map((s) => ({
        id: s.id,
        label: s.label,
        value: s.value,
        unit: s.unit,
      })),
    );
  }, [params, currentRpmPoint?.bearingTempC]);

  // Mount WebGPULivingStage once in dedicated empty ref container
  useEffect(() => {
    const container = stageMountRef.current;
    if (!container) return;
    let cancelled = false;
    let stage: WebGPULivingStage | null = null;

    try {
      stage = new WebGPULivingStage(container);
      stageRef.current = stage;
      stage
        .init()
        .then(({ backend }) => {
          if (cancelled) return;
          setGpuBackend(backend);
          stage?.updateState({
            rpm: params.rpm,
            bearingTempC: currentRpmPoint?.bearingTempC ?? 92,
            coolantFlowGpm: params.coolantFlowGpm,
            throttlePct: params.throttlePct,
          });
        })
        .catch((err) => {
          if (cancelled) return;
          setGpuBackend('Unavailable');
          setStageError(err instanceof Error ? err.message : 'Unable to initialize WebGPU/WebGL2 stage');
        });
    } catch (err) {
      setGpuBackend('Unavailable');
      setStageError(err instanceof Error ? err.message : 'Unable to construct WebGPU stage');
    }

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        stage?.resize(entry.contentRect.width, entry.contentRect.height);
      }
    });
    ro.observe(container);

    return () => {
      cancelled = true;
      ro.disconnect();
      stage?.dispose();
      stageRef.current = null;
    };
    // Mount once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync live uniforms to WebGPULivingStage & audio synth
  useEffect(() => {
    stageRef.current?.updateState({
      rpm: params.rpm,
      bearingTempC: currentRpmPoint?.bearingTempC ?? 92,
      coolantFlowGpm: params.coolantFlowGpm,
      throttlePct: params.throttlePct,
    });
    if (audioActive && synthRef.current) {
      synthRef.current.update(params.rpm, params.throttlePct, snapshot.bandHarmonyIndex);
    }
  }, [
    params.rpm,
    params.coolantFlowGpm,
    params.throttlePct,
    currentRpmPoint?.bearingTempC,
    audioActive,
    snapshot.bandHarmonyIndex,
  ]);

  // Cleanup audio synth on unmount
  useEffect(() => {
    return () => {
      synthRef.current?.stop();
      synthRef.current = null;
    };
  }, []);

  const handleToggleAudio = async () => {
    if (audioActive) {
      synthRef.current?.stop();
      synthRef.current = null;
      setAudioActive(false);
      return;
    }
    const synth = new EngineBandSynth();
    await synth.start();
    synth.update(params.rpm, params.throttlePct, snapshot.bandHarmonyIndex);
    synthRef.current = synth;
    setAudioActive(true);
  };

  // Build SVG polyline points for HP and Torque curves
  const svgChart = useMemo(() => {
    const pts = snapshot.dynoCurve;
    const minRpm = 1500;
    const maxRpm = 6500;
    const maxY = Math.max(550, snapshot.peakHp * 1.12, snapshot.peakTorqueLbFt * 1.12);
    const toX = (rpm: number) => 42 + ((rpm - minRpm) / (maxRpm - minRpm)) * 460;
    const toY = (val: number) => 176 - (val / maxY) * 150;

    const hpPoints = pts.map((p) => `${toX(p.rpm).toFixed(1)},${toY(p.hp).toFixed(1)}`).join(' ');
    const tqPoints = pts.map((p) => `${toX(p.rpm).toFixed(1)},${toY(p.torqueLbFt).toFixed(1)}`).join(' ');
    const markerX = toX(params.rpm);
    return { hpPoints, tqPoints, markerX, maxY };
  }, [snapshot, params.rpm]);

  return (
    <div className="space-y-4" data-testid="living-stage-view">
      {/* Header & Honest Engineering Boundaries */}
      <div className="border border-[#243244] bg-[#0b1017] rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-[#101721] border-b border-[#243244] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-mono text-sm font-bold text-sky-300">
              WEBGPU LIVING STAGE · LIVING BLUEPRINT · COUTURE KERNEL &amp; BAND SYNTH
            </h2>
            <p className="font-mono text-[11px] text-slate-400">
              Anchored to locked SBC 350 Baseline ({SBC_350_VERIFIED_BASELINE.specs.peakHorsepower.value} hp /{' '}
              {SBC_350_VERIFIED_BASELINE.specs.peakTorque.value} lb-ft) · Firing Order 1-8-4-3-6-5-7-2
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <span
              data-testid="webgpu-backend-badge"
              className="px-2.5 py-1 rounded-sm border border-sky-500/50 bg-sky-500/15 text-sky-200 font-semibold"
            >
              GFX BACKEND: {gpuBackend}
            </span>
            <button
              type="button"
              data-testid="band-synth-toggle-btn"
              onClick={handleToggleAudio}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-sm border font-semibold cursor-pointer ${
                audioActive
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-[#2a394e] bg-[#0d141d] text-slate-200 hover:border-sky-400'
              }`}
            >
              {audioActive ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              {audioActive ? 'Stop Band Synth' : 'Start Band Synth'}
            </button>
            {onOpenLibraryMatrix && (
              <button
                type="button"
                onClick={onOpenLibraryMatrix}
                className="px-2.5 py-1 rounded-sm border border-[#2a394e] bg-[#0d141d] text-slate-200 hover:border-amber-400 cursor-pointer"
              >
                Open Library Matrix
              </button>
            )}
          </div>
        </div>

        {/* Explicit Honest Labels Strip */}
        <div
          data-testid="living-stage-honest-labels"
          className="px-4 py-2 bg-amber-950/20 border-b border-amber-500/30 font-mono text-[11px] text-amber-200 flex flex-wrap items-center gap-x-5 gap-y-1"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            HONEST MODELS:
          </span>
          <span>Living Blueprint: reduced-order parametric model (NOT 1D GT-Power / 3D FEA)</span>
          <span>Band Synth: procedural Web Audio (not sampled acoustics)</span>
          <span>Flow Tracers: particle streamlines only (no Navier-Stokes CFD)</span>
        </div>
      </div>

      {/* Main Grid: 3D WebGPU/TSL Viewport + Living Blueprint Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: WebGPULivingStage Canvas */}
        <div className="xl:col-span-7 border border-[#243244] bg-[#07090d] rounded-xl overflow-hidden flex flex-col">
          <div className="px-3.5 py-2 bg-[#0d131c] border-b border-[#1d2837] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
            <span className="text-slate-200 font-semibold">
              TSL BILLET THERMAL BLOCK &amp; 1,200 STREAMLINE TRACERS
            </span>
            <div className="flex items-center gap-3 text-[10px]">
              <span className="text-sky-300">Air Intake</span>
              <span className="text-amber-300">Fuel Atomization</span>
              <span className="text-emerald-300">Coolant Circuit</span>
            </div>
          </div>

          {stageError ? (
            <div className="h-[380px] flex items-center justify-center p-6 font-mono text-xs text-rose-300">
              Stage initialization note: {stageError}
            </div>
          ) : (
            <div
              ref={stageMountRef}
              data-testid="webgpu-living-stage-canvas"
              className="w-full h-[380px] relative"
            />
          )}

          {/* Live Readout Ribbon below 3D Stage */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 bg-[#0b1017] border-t border-[#1d2837] font-mono text-xs tabular-nums">
            <div>
              <div className="text-[10px] text-slate-400">DISPLACEMENT</div>
              <div className="text-sky-300 font-bold">{snapshot.displacementCuIn} cu in</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">PEAK HP (DELTA)</div>
              <div className="text-emerald-300 font-bold">
                {snapshot.peakHp} hp ({snapshot.deltaFromBaselineHp >= 0 ? '+' : ''}
                {snapshot.deltaFromBaselineHp})
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">PEAK TORQUE</div>
              <div className="text-amber-300 font-bold">
                {snapshot.peakTorqueLbFt} lb-ft ({snapshot.deltaFromBaselineTq >= 0 ? '+' : ''}
                {snapshot.deltaFromBaselineTq})
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">BEARING TEMP</div>
              <div className="text-rose-300 font-bold flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" />
                {currentRpmPoint?.bearingTempC ?? 92} °C
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">BAND HARMONY</div>
              <div className="text-sky-200 font-bold" data-testid="band-harmony-readout">
                {snapshot.bandHarmonyIndex} / 100
              </div>
            </div>
          </div>
        </div>

        {/* Right: Parametric Twin Controls + Dyno Curve */}
        <div className="xl:col-span-5 space-y-4">
          <section className="border border-[#243244] bg-[#0b1017] rounded-xl p-4 space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-[#1d2837] pb-2">
              <span className="font-bold text-slate-100 inline-flex items-center gap-1.5">
                <Wind className="w-4 h-4 text-sky-400" />
                LIVING BLUEPRINT TWIN CONTROLS
              </span>
              <button
                type="button"
                onClick={() => setParams(BASELINE_TWIN_PARAMS)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#2a394e] bg-[#101721] text-[10px] text-slate-300 hover:border-sky-400 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset 385/414 Baseline
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-[11px]">
              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>RPM</span>
                  <span className="text-sky-300 font-bold tabular-nums">{params.rpm} rpm</span>
                </div>
                <input
                  type="range"
                  aria-label="Twin Engine RPM"
                  min={1500}
                  max={6500}
                  step={100}
                  value={params.rpm}
                  onChange={(e) => setParams((p) => ({ ...p, rpm: Number(e.target.value) }))}
                  className="cad-slider w-full"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Throttle</span>
                  <span className="text-amber-300 font-bold tabular-nums">{params.throttlePct}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Twin Throttle Percentage"
                  min={5}
                  max={100}
                  step={5}
                  value={params.throttlePct}
                  onChange={(e) => setParams((p) => ({ ...p, throttlePct: Number(e.target.value) }))}
                  className="cad-slider w-full"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Bore (in)</span>
                  <span className="text-slate-100 tabular-nums">{params.boreIn.toFixed(3)}&quot;</span>
                </div>
                <input
                  type="range"
                  aria-label="Twin Bore Inches"
                  min={3.9}
                  max={4.15}
                  step={0.01}
                  value={params.boreIn}
                  onChange={(e) => setParams((p) => ({ ...p, boreIn: Number(e.target.value) }))}
                  className="cad-slider w-full"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Stroke (in)</span>
                  <span className="text-slate-100 tabular-nums">{params.strokeIn.toFixed(2)}&quot;</span>
                </div>
                <input
                  type="range"
                  aria-label="Twin Stroke Inches"
                  min={3.25}
                  max={3.85}
                  step={0.02}
                  value={params.strokeIn}
                  onChange={(e) => setParams((p) => ({ ...p, strokeIn: Number(e.target.value) }))}
                  className="cad-slider w-full"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Runner Length</span>
                  <span className="text-slate-100 tabular-nums">{params.intakeRunnerLengthIn.toFixed(1)}&quot;</span>
                </div>
                <input
                  type="range"
                  aria-label="Intake Runner Length"
                  min={6.5}
                  max={16.0}
                  step={0.5}
                  value={params.intakeRunnerLengthIn}
                  onChange={(e) => setParams((p) => ({ ...p, intakeRunnerLengthIn: Number(e.target.value) }))}
                  className="cad-slider w-full"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Cam Duration</span>
                  <span className="text-slate-100 tabular-nums">{params.camDurationDeg}°</span>
                </div>
                <input
                  type="range"
                  aria-label="Cam Duration Degrees"
                  min={204}
                  max={254}
                  step={2}
                  value={params.camDurationDeg}
                  onChange={(e) => setParams((p) => ({ ...p, camDurationDeg: Number(e.target.value) }))}
                  className="cad-slider w-full"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Compression</span>
                  <span className="text-slate-100 tabular-nums">{params.compressionRatio.toFixed(1)}:1</span>
                </div>
                <input
                  type="range"
                  aria-label="Compression Ratio"
                  min={8.8}
                  max={11.8}
                  step={0.1}
                  value={params.compressionRatio}
                  onChange={(e) => setParams((p) => ({ ...p, compressionRatio: Number(e.target.value) }))}
                  className="cad-slider w-full"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-slate-400">
                  <span>Coolant Flow</span>
                  <span className="text-emerald-300 tabular-nums">{params.coolantFlowGpm} GPM</span>
                </div>
                <input
                  type="range"
                  aria-label="Coolant Flow GPM"
                  min={15}
                  max={60}
                  step={1}
                  value={params.coolantFlowGpm}
                  onChange={(e) => setParams((p) => ({ ...p, coolantFlowGpm: Number(e.target.value) }))}
                  className="cad-slider w-full"
                />
              </label>
            </div>
          </section>

          {/* Reduced-Order Dyno Curve SVG */}
          <section className="border border-[#243244] bg-[#0b1017] rounded-xl p-3.5 font-mono text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                REDUCED-ORDER DYNO CURVE (BASELINE 385/414)
              </span>
              <span className="text-[10px] text-slate-400">
                Firing: {(params.rpm / 15).toFixed(1)} Hz · VE {(currentRpmPoint?.volumetricEfficiency ?? 0.9).toFixed(2)}
              </span>
            </div>
            <svg viewBox="0 0 520 200" className="w-full h-[180px] bg-[#070b10] border border-[#1c2838] rounded-sm" aria-label="Living Blueprint Dyno Curve">
              <line x1="42" y1="26" x2="42" y2="176" stroke="#243244" />
              <line x1="42" y1="176" x2="502" y2="176" stroke="#243244" />
              <line x1={svgChart.markerX} y1="26" x2={svgChart.markerX} y2="176" stroke="#38bdf8" strokeDasharray="3 3" opacity="0.6" />
              <polyline fill="none" stroke="#34d399" strokeWidth="2.5" points={svgChart.hpPoints} />
              <polyline fill="none" stroke="#f59e0b" strokeWidth="2.5" points={svgChart.tqPoints} />
              <text x="50" y="20" fill="#34d399" fontSize="10" fontFamily="monospace">
                HP (Peak {snapshot.peakHp})
              </text>
              <text x="175" y="20" fill="#f59e0b" fontSize="10" fontFamily="monospace">
                TQ lb-ft (Peak {snapshot.peakTorqueLbFt})
              </text>
              <text x="42" y="192" fill="#94a3b8" fontSize="9" fontFamily="monospace">1500</text>
              <text x="260" y="192" fill="#94a3b8" fontSize="9" fontFamily="monospace">4000 RPM</text>
              <text x="475" y="192" fill="#94a3b8" fontSize="9" fontFamily="monospace">6500</text>
            </svg>
          </section>
        </div>
      </div>

      {/* Bottom Row: BOM Delta Updates + CoutureAppKernel Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 font-mono text-xs">
        <section className="border border-[#243244] bg-[#0b1017] rounded-xl p-4 space-y-2.5">
          <div className="font-bold text-slate-100">TWIN BOM PARAMETER UPDATES</div>
          <div className="space-y-1.5">
            {snapshot.bomUpdates.map((item) => (
              <div
                key={item.partId}
                className="p-2.5 bg-[#101721] border border-[#223043] rounded-sm flex items-center justify-between gap-2"
              >
                <div>
                  <span className="text-sky-300 font-semibold">{item.partId}</span>
                  <span className="text-slate-300 ml-2">{item.dimensionLabel}</span>
                </div>
                <span
                  className={`px-2 py-0.5 text-[10px] rounded-sm border ${
                    item.specStatus === 'VERIFIED'
                      ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-300'
                      : 'border-amber-500/50 bg-amber-950/30 text-amber-300'
                  }`}
                >
                  {item.specStatus}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="border border-[#243244] bg-[#0b1017] rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-100 inline-flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-sky-400" />
              COUTURE KERNEL TELEMETRY &amp; REGISTERED SPECS ({registeredKernelSpecs.length})
            </span>
          </div>
          <div className="space-y-1 max-h-[128px] overflow-y-auto">
            {telemetryLogs.map((ev) => (
              <div
                key={ev.id}
                className="px-2.5 py-1.5 bg-[#101721] border border-[#223043] rounded-sm text-[11px] flex items-center justify-between gap-2"
              >
                <span className="text-sky-300 font-semibold">{ev.channel}</span>
                <span className="text-slate-300 truncate">{ev.summary}</span>
              </div>
            ))}
          </div>
          {registeredKernelSpecs.length > 0 && (
            <div className="pt-1.5 border-t border-[#1d2837] space-y-1">
              {registeredKernelSpecs.map((spec) => (
                <div
                  key={spec.id}
                  data-testid={`kernel-spec-${spec.id}`}
                  className="px-2.5 py-1.5 bg-[#0e1520] border border-[#223043] rounded-sm text-[11px] flex items-center justify-between gap-2"
                >
                  <span className="text-slate-300">{spec.label} ({spec.id})</span>
                  <span className="text-emerald-300 font-semibold tabular-nums">
                    {String(spec.value)} {spec.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
