import { useMemo } from 'react';
import { CheckCircle2, AlertTriangle, RotateCcw, Flame, Cpu } from 'lucide-react';
import { DEFAULT_TUNE_PARAMS, TuneParams } from '../../data/sbc350Data';
import {
  computeEngineDerivedSpecs,
  ParametricEngineSpec,
  resolveParametricEngine,
} from '../../data/parametricEngines';
import { evaluateTuneState } from '../../utils/engineMath';
import {
  FailureFaultMode,
  simulateWhatIfFault,
} from '../../utils/engineSimulation';

interface TuneTabProps {
  tune: TuneParams;
  onChangeTune: (next: TuneParams) => void;
  faultMode: FailureFaultMode;
  onChangeFaultMode: (mode: FailureFaultMode) => void;
  loadedEngineSpec?: ParametricEngineSpec;
  onQuickSaveBuild?: () => void;
  onOpenBuildsCompare?: () => void;
  savedBuildsCount?: number;
}

interface ArcGaugeProps {
  label: string;
  valueText: string;
  ratio: number;
  accent?: 'sky' | 'amber' | 'emerald' | 'rose';
}

function ArcGauge({ label, valueText, ratio, accent = 'sky' }: ArcGaugeProps) {
  const clamped = Math.min(1, Math.max(0, ratio));
  const r = 34;
  const c = 2 * Math.PI * r;
  const arcLen = c * 0.72;
  const dashOffset = arcLen * (1 - clamped);
  const strokeColor =
    accent === 'amber'
      ? '#f59e0b'
      : accent === 'emerald'
        ? '#10b981'
        : accent === 'rose'
          ? '#ef4444'
          : '#38bdf8';

  return (
    <div className="flex flex-col items-center justify-center border border-[#243244] bg-[#0b1017] rounded-md p-3">
      <svg width="92" height="76" viewBox="0 0 92 76" aria-hidden="true">
        <g transform="translate(46, 48) rotate(140)">
          <circle
            r={r}
            fill="none"
            stroke="#1e293b"
            strokeWidth="6"
            strokeDasharray={`${arcLen} ${c}`}
            strokeLinecap="round"
          />
          <circle
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth="6"
            strokeDasharray={`${arcLen} ${c}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
          />
        </g>
        <text
          x="46"
          y="49"
          fill="#f1f5f9"
          fontSize="12"
          fontWeight="700"
          fontFamily="IBM Plex Mono, monospace"
          textAnchor="middle"
        >
          {valueText}
        </text>
      </svg>
      <div className="font-mono text-[10px] text-slate-400 tracking-wide text-center mt-0.5">
        {label}
      </div>
    </div>
  );
}

export function TuneTab({
  tune,
  onChangeTune,
  faultMode,
  onChangeFaultMode,
  loadedEngineSpec,
  onQuickSaveBuild,
  onOpenBuildsCompare,
  savedBuildsCount = 0,
}: TuneTabProps) {
  const effectiveEngine = useMemo(
    () => loadedEngineSpec ?? resolveParametricEngine('SBC 350'),
    [loadedEngineSpec],
  );
  const derivedEngine = useMemo(
    () => computeEngineDerivedSpecs(effectiveEngine),
    [effectiveEngine],
  );
  const evaluation = evaluateTuneState(tune);
  const faultSim = simulateWhatIfFault(faultMode, {
    rpm: tune.rpm,
    loadPct: Math.round((tune.ve / 100) * 70),
  });

  const applyFaultScenario = (mode: FailureFaultMode) => {
    onChangeFaultMode(mode);
    if (mode === 'Nominal') {
      onChangeTune(DEFAULT_TUNE_PARAMS);
      return;
    }
    const sim = simulateWhatIfFault(mode, { rpm: tune.rpm, loadPct: 80 });
    onChangeTune({
      ...tune,
      afr: sim.afr,
      fuelPressurePsi: sim.fuelPressurePsi,
      oilPressurePsi: sim.oilPressurePsi,
      ectF: sim.ectF,
      oilTempF: sim.oilTempF,
      coolantF: sim.coolantF,
      egtF: sim.egtF,
    });
  };

  const updateField = <K extends keyof TuneParams>(key: K, val: TuneParams[K]) => {
    onChangeTune({ ...tune, [key]: val });
  };

  return (
    <div className="space-y-4">
      {/* Synced Parametric Engine Readout */}
      <div
        data-testid="tune-loaded-engine-bar"
        className="flex flex-wrap items-center justify-between gap-3 border border-[#243244] bg-[#0b1017] rounded-md px-4 py-2 font-mono text-xs"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Cpu className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-slate-400">ACTIVE ENGINE:</span>
          <strong className="text-sky-300">{effectiveEngine.name}</strong>
          <span className="text-slate-400 tabular-nums">
            ({effectiveEngine.layout}-{effectiveEngine.cylinders} · {derivedEngine.displacementCid} CID · Bore {effectiveEngine.boreIn.toFixed(3)}&quot; × Stroke {effectiveEngine.strokeIn.toFixed(3)}&quot;)
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] tabular-nums">
          <span className="text-emerald-300">
            REF: {effectiveEngine.peakHp} HP @ {effectiveEngine.peakHpRpm.toLocaleString()} / {effectiveEngine.peakTqLbFt} lb-ft
          </span>
          <span className="text-amber-300">
            REDLINE: {effectiveEngine.redlineRpm.toLocaleString()} RPM
          </span>
        </div>
      </div>

      {/* Coupled What-If / Failure Simulation Strip */}
      <div
        data-testid="tune-fault-strip"
        className={`flex flex-wrap items-center justify-between gap-3 border rounded-md px-4 py-2.5 font-mono text-xs ${
          faultMode !== 'Nominal' || tune.ectF >= 225 || tune.oilPressurePsi < 24 || tune.afr >= 14.6
            ? 'border-rose-500/70 bg-rose-950/25'
            : 'border-[#243244] bg-[#0e151f]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
            <Flame className="w-3.5 h-3.5" />
            WHAT-IF / FAILURE SIMULATOR:
          </span>
          {(['Nominal', 'Overheating', 'Low Oil Pressure', 'Running Lean'] as FailureFaultMode[]).map(
            (mode) => (
              <button
                key={mode}
                type="button"
                data-testid={`tune-fault-${mode.toLowerCase().replace(/\s+/g, '-')}`}
                onClick={() => applyFaultScenario(mode)}
                className={`px-2.5 py-1 text-[11px] rounded-sm border cursor-pointer ${
                  faultMode === mode
                    ? mode === 'Nominal'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                      : 'bg-rose-500 text-slate-950 border-rose-400 font-bold'
                    : 'bg-[#0b1017] border-[#263549] text-slate-300 hover:border-amber-400/60'
                }`}
              >
                {mode}
              </button>
            ),
          )}
        </div>
        <span
          className={`text-[10px] font-semibold ${
            faultMode === 'Nominal' ? 'text-emerald-300' : 'text-rose-300'
          }`}
        >
          {faultSim.diagnosisTitle}
        </span>
      </div>

      {/* Local Build Snapshots & A/B Compare Shortcut */}
      {(onQuickSaveBuild || onOpenBuildsCompare) && (
        <div
          data-testid="tune-builds-bar"
          className="flex flex-wrap items-center justify-between gap-2 border border-[#243244] bg-[#0b1017] rounded-md px-4 py-2 font-mono text-[11px]"
        >
          <span className="text-slate-300">
            LOCAL BUILD SNAPSHOTS &amp; A/B COMPARE (JSON):{' '}
            <strong className="text-sky-300">{savedBuildsCount} saved</strong>
          </span>
          <div className="flex items-center gap-2">
            {onQuickSaveBuild && (
              <button
                type="button"
                onClick={onQuickSaveBuild}
                className="px-2.5 py-1 bg-[#141e2b] hover:border-sky-400 border border-[#28374b] text-sky-200 rounded-sm cursor-pointer"
              >
                Save Snapshot
              </button>
            )}
            {onOpenBuildsCompare && (
              <button
                type="button"
                onClick={onOpenBuildsCompare}
                className="px-2.5 py-1 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400 text-sky-200 font-semibold rounded-sm cursor-pointer"
              >
                A/B Compare &amp; JSON Import/Export
              </button>
            )}
          </div>
        </div>
      )}

      {/* Top Gauges Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <ArcGauge
          label="RPM"
          valueText={tune.rpm.toLocaleString()}
          ratio={tune.rpm / Math.max(4500, effectiveEngine.redlineRpm)}
          accent={tune.rpm > effectiveEngine.redlineRpm * 0.94 ? 'rose' : 'sky'}
        />
        <ArcGauge
          label="OIL PSI"
          valueText={`${tune.oilPressurePsi} PSI`}
          ratio={tune.oilPressurePsi / 80}
          accent={tune.oilPressurePsi < 24 ? 'rose' : 'emerald'}
        />
        <ArcGauge
          label="ECT / COOLANT"
          valueText={`${tune.ectF}°F`}
          ratio={(tune.ectF - 140) / 130}
          accent={tune.ectF >= 225 ? 'rose' : tune.ectF >= 210 ? 'amber' : 'sky'}
        />
        <ArcGauge
          label="AFR"
          valueText={tune.afr.toFixed(1)}
          ratio={(tune.afr - 10) / 7}
          accent={tune.afr >= 14.6 ? 'rose' : tune.afr > 13 ? 'amber' : 'emerald'}
        />
        <ArcGauge
          label="BOOST"
          valueText={`${tune.boostPsi.toFixed(1)} PSI`}
          ratio={tune.boostPsi / 15}
          accent={tune.boostPsi > 0 ? 'amber' : 'sky'}
        />
        <ArcGauge
          label="EGT"
          valueText={`${tune.egtF.toLocaleString()}°F`}
          ratio={(tune.egtF - 800) / 950}
          accent={tune.egtF >= 1500 ? 'rose' : 'amber'}
        />
      </div>

      {/* Main Split: Sliders (Left) + Telemetry & ADVISORY MODEL Checklist (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_390px] gap-4">
        <section className="border border-[#243244] bg-[#0e151f] rounded-md p-4">
          <div className="flex items-center justify-between border-b border-[#243244] pb-2.5 mb-4">
            <h2 className="font-mono text-xs font-semibold text-sky-300">
              CALIBRATION SLIDERS &amp; SENSOR CHANNELS
            </h2>
            <button
              type="button"
              onClick={() => applyFaultScenario('Nominal')}
              className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-300 hover:text-sky-300 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Baseline
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 font-mono text-xs">
            {/* RPM */}
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="tune-rpm" className="text-slate-300">RPM</label>
                <span className="text-sky-300 tabular-nums">{tune.rpm.toLocaleString()}</span>
              </div>
              <input
                id="tune-rpm"
                type="range"
                min={650}
                max={6200}
                step={50}
                value={tune.rpm}
                onChange={(e) => updateField('rpm', Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* VE */}
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="tune-ve" className="text-slate-300">VE</label>
                <span className="text-sky-300 tabular-nums">{tune.ve.toFixed(1)}%</span>
              </div>
              <input
                id="tune-ve"
                type="range"
                min={45}
                max={115}
                step={0.5}
                value={tune.ve}
                onChange={(e) => updateField('ve', Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* Spark */}
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="tune-spark" className="text-slate-300">Spark</label>
                <span className="text-sky-300 tabular-nums">{tune.sparkDeg}°</span>
              </div>
              <input
                id="tune-spark"
                type="range"
                min={10}
                max={45}
                step={1}
                value={tune.sparkDeg}
                onChange={(e) => updateField('sparkDeg', Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* AFR */}
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="tune-afr" className="text-slate-300">AFR</label>
                <span className="text-sky-300 tabular-nums">{tune.afr.toFixed(1)}</span>
              </div>
              <input
                id="tune-afr"
                type="range"
                min={10.5}
                max={15.5}
                step={0.1}
                value={tune.afr}
                onChange={(e) => updateField('afr', Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* Boost */}
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="tune-boost" className="text-slate-300">Boost</label>
                <span className="text-sky-300 tabular-nums">{tune.boostPsi.toFixed(1)} PSI</span>
              </div>
              <input
                id="tune-boost"
                type="range"
                min={0}
                max={14}
                step={0.5}
                value={tune.boostPsi}
                onChange={(e) => updateField('boostPsi', Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* Fuel Pressure */}
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="tune-fp" className="text-slate-300">Fuel Pressure</label>
                <span className="text-sky-300 tabular-nums">{tune.fuelPressurePsi} psi</span>
              </div>
              <input
                id="tune-fp"
                type="range"
                min={0}
                max={75}
                step={1}
                value={tune.fuelPressurePsi}
                onChange={(e) => updateField('fuelPressurePsi', Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* Oil Pressure */}
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="tune-oilp" className="text-slate-300">Oil</label>
                <span className="text-sky-300 tabular-nums">{tune.oilPressurePsi} psi</span>
              </div>
              <input
                id="tune-oilp"
                type="range"
                min={15}
                max={80}
                step={1}
                value={tune.oilPressurePsi}
                onChange={(e) => updateField('oilPressurePsi', Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* ECT */}
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="tune-ect" className="text-slate-300">ECT</label>
                <span className="text-sky-300 tabular-nums">{tune.ectF}°F</span>
              </div>
              <input
                id="tune-ect"
                type="range"
                min={140}
                max={240}
                step={1}
                value={tune.ectF}
                onChange={(e) => updateField('ectF', Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* Oil Temp */}
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="tune-oilt" className="text-slate-300">Oil Temp</label>
                <span className="text-sky-300 tabular-nums">{tune.oilTempF}°F</span>
              </div>
              <input
                id="tune-oilt"
                type="range"
                min={140}
                max={265}
                step={1}
                value={tune.oilTempF}
                onChange={(e) => updateField('oilTempF', Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* Coolant */}
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="tune-coolant" className="text-slate-300">Coolant</label>
                <span className="text-sky-300 tabular-nums">{tune.coolantF}°F</span>
              </div>
              <input
                id="tune-coolant"
                type="range"
                min={140}
                max={235}
                step={1}
                value={tune.coolantF}
                onChange={(e) => updateField('coolantF', Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* EGT */}
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="tune-egt" className="text-slate-300">EGT</label>
                <span className="text-sky-300 tabular-nums">{tune.egtF.toLocaleString()}°F</span>
              </div>
              <input
                id="tune-egt"
                type="range"
                min={900}
                max={1650}
                step={10}
                value={tune.egtF}
                onChange={(e) => updateField('egtF', Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* Fuel Pump Switch */}
            <div className="flex items-center justify-between border border-[#243244] bg-[#0b1017] px-3 py-2 rounded-sm">
              <span className="text-slate-200">Fuel Pump</span>
              <button
                type="button"
                onClick={() => updateField('fuelPumpOn', !tune.fuelPumpOn)}
                className={`px-3 py-1 text-[11px] font-semibold border rounded-sm cursor-pointer ${
                  tune.fuelPumpOn
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                    : 'bg-rose-500/20 border-rose-500 text-rose-300'
                }`}
              >
                {tune.fuelPumpOn ? 'ACTIVE' : 'OFF'}
              </button>
            </div>
          </div>
        </section>

        {/* Right: Simulated Output + ADVISORY MODEL Checklist */}
        <div className="flex flex-col gap-4">
          <section className="border border-[#243244] bg-[#0e151f] rounded-md p-4">
            <div className="font-mono text-[10px] text-slate-400">INSTANTANEOUS DYNO ESTIMATE</div>
            <div className="grid grid-cols-2 gap-4 mt-2">
              <div>
                <div className="font-mono text-2xl font-bold text-sky-300 tabular-nums">
                  {evaluation.estimatedHp} hp
                </div>
                <div className="font-mono text-[11px] text-slate-400">@ {tune.rpm.toLocaleString()} rpm</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold text-slate-100 tabular-nums">
                  {evaluation.estimatedTorqueLbFt.toFixed(1)} lb-ft
                </div>
                <div className="font-mono text-[11px] text-slate-400">VE {tune.ve.toFixed(1)}%</div>
              </div>
            </div>
          </section>

          <section className="flex-1 border border-[#243244] bg-[#0e151f] rounded-md p-4">
            <div className="flex items-center justify-between border-b border-[#243244] pb-2.5 mb-3">
              <h3 className="font-mono text-xs font-semibold text-sky-300">ADVISORY MODEL</h3>
              <span className="font-mono text-[10px] text-slate-400">CALIBRATION CHECKLIST</span>
            </div>

            <ul className="space-y-2.5">
              {evaluation.checklist.map((item) => (
                <li
                  key={item.id}
                  className="border border-[#1f2c3d] bg-[#0b1017] p-2.5 rounded-sm"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-xs">
                    <span className="text-slate-100 font-medium inline-flex items-center gap-1.5">
                      {item.status === 'OK' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            item.status === 'WARN' ? 'text-rose-400' : 'text-amber-400'
                          }`}
                        />
                      )}
                      {item.label}
                    </span>
                    <span
                      className={`text-[10px] font-semibold ${
                        item.status === 'OK'
                          ? 'text-emerald-400'
                          : item.status === 'WARN'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-400 mt-1">{item.detail}</div>
                </li>
              ))}
            </ul>

            {/* Visible Simulation Assumptions Panel */}
            <div
              data-testid="tune-assumptions-box"
              className="mt-3 p-2.5 border border-amber-500/35 bg-[#0b1017] rounded-sm font-mono text-[10px] text-slate-300 space-y-1"
            >
              <div className="text-amber-300 font-semibold">
                SIMULATION ASSUMPTIONS &amp; UNCERTAINTY (ILLUSTRATIVE)
              </div>
              <p>{faultSim.assumptionsDisclosure}</p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
