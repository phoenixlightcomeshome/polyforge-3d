import { useState } from 'react';
import {
  ACTIVE_ENGINE_BASELINE,
  AEROFORGE_ENGINES_12,
  ENGINE_3D_PROFILES,
  MODIFY_UPGRADES,
  RAYS_VERIFIED_BASELINE,
} from '../../data/sbc350Data';
import {
  DYNO_MODEL_ASSUMPTIONS,
  generateModeledDynoCurve,
} from '../../utils/engineSimulation';
import { RealisticEngineViewport } from '../three/RealisticEngineViewport';

import {
  GEARBOX_CONFIGS,
  POWERTRAIN_PRESETS,
  PowertrainLayoutType,
} from '../../data/aeroforgeCatalog';
import { calculatePowertrainDisplacement } from '../../utils/engineSimulation';

interface EngineConfigTabProps {
  selectedEngineId?: string;
  onSelectEngine?: (engineId: string) => void;
  powertrainConfig?: {
    layout: PowertrainLayoutType;
    boreIn: number;
    strokeIn: number;
    bankAngleDeg: number;
    firingOrder: string;
  };
  onChangePowertrainConfig?: (next: {
    layout: PowertrainLayoutType;
    boreIn: number;
    strokeIn: number;
    bankAngleDeg: number;
    firingOrder: string;
  }) => void;
  loadedGearboxId?: string;
  onLoadEngineIn3d?: (engineId: string) => void;
  onLoadGearboxIn3d?: (gearboxId: string) => void;
  liveEngineSync?: { running: boolean; rpm: number; crankAngleDeg: number };
  appliedUpgradeIds: string[];
  appliedSpec: {
    totalUpgradeCost: number;
    horsepower: number;
    torqueLbFt: number;
    redlineRpm: number;
    compressionRatio: number;
    appliedCount: number;
  };
  onQuickSaveBuild?: () => void;
  onOpenBuildsCompare?: () => void;
  savedBuildsCount?: number;
}

export function EngineConfigTab({
  selectedEngineId = 'SBC 350',
  onSelectEngine,
  powertrainConfig,
  onChangePowertrainConfig,
  loadedGearboxId = 'TH350',
  onLoadEngineIn3d,
  onLoadGearboxIn3d,
  liveEngineSync,
  appliedUpgradeIds,
  appliedSpec,
  onQuickSaveBuild,
  onOpenBuildsCompare,
  savedBuildsCount = 0,
}: EngineConfigTabProps) {
  const [dynoBaseline, setDynoBaseline] = useState<'rev-b' | 'ray-carb' | 'ray-mpfi'>('rev-b');
  const activeUpgrades = MODIFY_UPGRADES.filter((u) => appliedUpgradeIds.includes(u.id));
  const activeCatalogEngine =
    AEROFORGE_ENGINES_12.find((e) => e.id === selectedEngineId) ?? AEROFORGE_ENGINES_12[0];
  const activeProfile = ENGINE_3D_PROFILES[selectedEngineId] ?? ENGINE_3D_PROFILES['SBC 350'];
  const activeLayout = powertrainConfig?.layout ?? 'V8';
  const activePreset = POWERTRAIN_PRESETS[activeLayout];
  const activePowertrainCid =
    activeLayout === 'V8' &&
    Math.abs((powertrainConfig?.boreIn ?? 4.0) - 4.0) < 0.001 &&
    Math.abs((powertrainConfig?.strokeIn ?? 3.48) - 3.48) < 0.001
      ? RAYS_VERIFIED_BASELINE.displacementCid
      : calculatePowertrainDisplacement(
          powertrainConfig?.boreIn ?? activePreset.defaultBoreIn,
          powertrainConfig?.strokeIn ?? activePreset.defaultStrokeIn,
          activePreset.cylinders,
        );

  const revBaseCurve = generateModeledDynoCurve({
    baselineId: 'rev-b',
    peakHpOverride: 275,
    peakTorqueOverride: 325.4,
    redlineRpm: 6200,
  });

  const activeModeledCurve = generateModeledDynoCurve({
    baselineId: dynoBaseline,
    peakHpOverride: dynoBaseline === 'rev-b' ? appliedSpec.horsepower : undefined,
    peakTorqueOverride: dynoBaseline === 'rev-b' ? appliedSpec.torqueLbFt : undefined,
    redlineRpm: dynoBaseline === 'rev-b' ? appliedSpec.redlineRpm : 6200,
  });

  const maxYAxis = Math.max(500, activeModeledCurve.peakHp + 60, activeModeledCurve.peakTorqueLbFt + 60);
  const toX = (rpm: number) => 56 + ((rpm - 1500) / (6200 - 1500)) * 500;
  const toY = (val: number) => 210 - (val / maxYAxis) * 170;

  const baseHpPath = revBaseCurve.points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.rpm).toFixed(1)} ${toY(p.horsepower).toFixed(1)}`)
    .join(' ');
  const baseTqPath = revBaseCurve.points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.rpm).toFixed(1)} ${toY(p.torqueLbFt).toFixed(1)}`)
    .join(' ');

  const activeHpPath = activeModeledCurve.points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.rpm).toFixed(1)} ${toY(p.horsepower).toFixed(1)}`)
    .join(' ');
  const activeTqPath = activeModeledCurve.points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.rpm).toFixed(1)} ${toY(p.torqueLbFt).toFixed(1)}`)
    .join(' ');

  return (
    <div className="space-y-4">
      {(onQuickSaveBuild || onOpenBuildsCompare) && (
        <div
          data-testid="config-builds-bar"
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
      {/* Shared Powertrain Layout + Gearbox + Live 3D Bench Telemetry Sync */}
      <div
        data-testid="engine-config-powertrain-sync"
        className="flex flex-wrap items-center justify-between gap-2 border border-[#243244] bg-[#0b1017] rounded-md px-4 py-2.5 font-mono text-[11px]"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-amber-300 font-semibold">POWERTRAIN SYNC:</span>
          {(['V6', 'V8', 'V10', 'V12'] as PowertrainLayoutType[]).map((lay) => (
            <button
              key={lay}
              type="button"
              onClick={() => {
                const p = POWERTRAIN_PRESETS[lay];
                onChangePowertrainConfig?.({
                  layout: lay,
                  boreIn: p.defaultBoreIn,
                  strokeIn: p.defaultStrokeIn,
                  bankAngleDeg: p.defaultBankAngleDeg,
                  firingOrder: p.defaultFiringOrder,
                });
              }}
              className={`px-2 py-0.5 border rounded-sm cursor-pointer ${
                activeLayout === lay
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-bold'
                  : 'bg-[#0e151f] border-[#263549] text-slate-300'
              }`}
            >
              {lay}
            </button>
          ))}
          <span className="text-emerald-300 tabular-nums font-semibold">
            {activePowertrainCid} CID · {powertrainConfig?.bankAngleDeg ?? 90}° ·{' '}
            {powertrainConfig?.firingOrder ?? '1-8-4-3-6-5-7-2'}
          </span>
          <span className="text-slate-400 tabular-nums">
            · BENCH CLOCK: {liveEngineSync?.running ? 'RUNNING' : 'STANDBY'} @{' '}
            {(liveEngineSync?.rpm ?? 2000).toLocaleString()} RPM
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pair gearbox with engine configuration"
            value={loadedGearboxId}
            onChange={(e) => onLoadGearboxIn3d?.(e.target.value)}
            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-amber-300 rounded-sm text-[11px]"
          >
            {GEARBOX_CONFIGS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.shortLabel} ({g.speeds}-spd · {g.maxTorqueLbFt} lb-ft)
              </option>
            ))}
          </select>
          {onLoadEngineIn3d && (
            <button
              type="button"
              onClick={() => onLoadEngineIn3d(selectedEngineId)}
              className="px-2.5 py-1 bg-sky-500 text-slate-950 font-bold rounded-sm hover:bg-sky-400 cursor-pointer"
            >
              Load Engine in 3D
            </button>
          )}
        </div>
      </div>

      {/* Live 12-Engine Type Selector + Interactive 3D Studio Preview */}
      <section
        data-testid="engine-config-live-3d"
        className="border border-[#243244] bg-[#0e151f] rounded-md overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-[#243244] bg-[#101721] font-mono text-xs">
          <div>
            <h2 className="font-semibold tracking-wider text-amber-300">
              LIVE ENGINE CONFIGURATION &amp; 3D STUDIO PREVIEW (12 ENGINE TYPES)
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">{activeProfile.description}</p>
          </div>
          {onSelectEngine && (
            <div className="flex items-center gap-2">
              <label htmlFor="config-engine-select" className="text-[10px] text-slate-400">
                SELECT ENGINE:
              </label>
              <select
                id="config-engine-select"
                data-testid="config-engine-select"
                value={selectedEngineId}
                onChange={(e) => onSelectEngine(e.target.value)}
                className="px-2.5 py-1.5 bg-[#090d12] border border-[#2a3b50] text-sky-300 font-semibold rounded-sm"
              >
                {AEROFORGE_ENGINES_12.map((eng) => (
                  <option key={eng.id} value={eng.id}>
                    {eng.name} ({eng.ci} ci · {eng.hp} hp)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div className="p-3 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-center">
          <RealisticEngineViewport engineId={selectedEngineId} heightClass="h-[250px]" />
          <dl className="border border-[#243244] bg-[#0b1017] rounded-sm divide-y divide-[#1b2736] font-mono text-xs">
            <div className="px-3 py-2 flex justify-between">
              <dt className="text-slate-400">ACTIVE 3D MODEL</dt>
              <dd className="text-sky-300 font-semibold">{activeCatalogEngine.name}</dd>
            </div>
            <div className="px-3 py-2 flex justify-between">
              <dt className="text-slate-400">DISPLACEMENT</dt>
              <dd className="text-slate-100 tabular-nums">{activeCatalogEngine.ci} ci</dd>
            </div>
            <div className="px-3 py-2 flex justify-between">
              <dt className="text-slate-400">OUTPUT</dt>
              <dd className="text-emerald-300 tabular-nums">
                {activeCatalogEngine.hp} hp / {activeCatalogEngine.tq} lb-ft
              </dd>
            </div>
            <div className="px-3 py-2 flex justify-between">
              <dt className="text-slate-400">BLOCK ALLOY</dt>
              <dd className="text-slate-200">{activeCatalogEngine.material}</dd>
            </div>
            <div className="px-3 py-2 flex justify-between">
              <dt className="text-slate-400">LAYOUT / INDUCTION</dt>
              <dd className="text-amber-300">
                {activeProfile.layout} · {activeProfile.induction}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_420px] gap-4">
        {/* Left: Prototype Current Tune (kept cleanly separated from Ray's Verified Baseline) */}
        <section className="border border-[#243244] bg-[#0e151f] rounded-md overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#243244] bg-[#101721]">
            <div>
              <h2 className="font-mono text-xs font-semibold tracking-wider text-sky-300">
                PROTOTYPE CURRENT TUNE — SBC 350 REV B
              </h2>
              <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                Existing Rev B prototype tune (kept separate from Ray&apos;s Verified Baseline below)
              </p>
            </div>
            <span className="font-mono text-xs text-amber-300 tabular-nums">
              {appliedSpec.appliedCount > 0
                ? `${appliedSpec.appliedCount} UPGRADES ACTIVE`
                : 'PROTOTYPE TUNE · CONCEPT'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#1e2a3a]">
            <dl className="divide-y divide-[#1b2736] font-mono text-xs">
              <div className="flex justify-between px-4 py-3">
                <dt className="text-slate-400">ENGINE FAMILY</dt>
                <dd className="text-slate-100 font-semibold">SBC 350 · V8</dd>
              </div>
              <div className="flex justify-between px-4 py-3">
                <dt className="text-slate-400">BLOCK ARCHITECTURE</dt>
                <dd className="text-slate-100">{ACTIVE_ENGINE_BASELINE.blockMaterial}</dd>
              </div>
              <div className="flex justify-between px-4 py-3">
                <dt className="text-slate-400">ROTATING ASSEMBLY</dt>
                <dd className="text-slate-100">{ACTIVE_ENGINE_BASELINE.internals}</dd>
              </div>
              <div className="flex justify-between px-4 py-3">
                <dt className="text-slate-400">COMPRESSION RATIO</dt>
                <dd className="text-sky-300 font-semibold tabular-nums">
                  current tune {appliedSpec.compressionRatio.toFixed(2)}:1 / baseline{' '}
                  {ACTIVE_ENGINE_BASELINE.compressionBaseline}
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3">
                <dt className="text-slate-400">FIRING ORDER</dt>
                <dd className="text-slate-100 tabular-nums">
                  firing order {ACTIVE_ENGINE_BASELINE.firingOrder}
                </dd>
              </div>
            </dl>

            <dl className="divide-y divide-[#1b2736] font-mono text-xs">
              <div className="flex justify-between px-4 py-3">
                <dt className="text-slate-400">RATED POWER (REV B)</dt>
                <dd className="text-sky-300 font-semibold tabular-nums">
                  {appliedSpec.horsepower} hp @ 5,500 rpm
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3">
                <dt className="text-slate-400">PEAK TORQUE (REV B)</dt>
                <dd className="text-slate-100 font-semibold tabular-nums">
                  {appliedSpec.torqueLbFt.toFixed(1)} lb-ft @ 3,700 rpm
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3">
                <dt className="text-slate-400">REDLINE LIMIT</dt>
                <dd className="text-amber-300 font-semibold tabular-nums">
                  {appliedSpec.redlineRpm.toLocaleString()} rpm redline
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3">
                <dt className="text-slate-400">FUEL CELL CAPACITY</dt>
                <dd className="text-slate-100 tabular-nums">
                  {ACTIVE_ENGINE_BASELINE.fuelCapacityGal} gal fuel
                </dd>
              </div>
              <div className="flex justify-between px-4 py-3">
                <dt className="text-slate-400">REV B BORE × STROKE / ROD</dt>
                <dd className="text-slate-100 tabular-nums">
                  4.00&quot; × 3.48&quot; / 5.15&quot; (1.48:1)
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Right: Dyno Curve Plot */}
        <section
          data-testid="engine-config-dyno-card"
          className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden flex flex-col"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#243244] bg-[#101721]">
            <h3 className="font-mono text-xs font-semibold text-slate-200">
              DYNO TORQUE &amp; POWER ENVELOPE
            </h3>
            <div className="flex items-center gap-1 font-mono text-[10px]">
              {(
                [
                  { id: 'rev-b', label: 'Rev B + Mods' },
                  { id: 'ray-carb', label: 'Ray Carb (385/414)' },
                  { id: 'ray-mpfi', label: 'Ray MPFI (408/431)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`config-dyno-baseline-${opt.id}`}
                  onClick={() => setDynoBaseline(opt.id)}
                  className={`px-2 py-0.5 rounded-sm border cursor-pointer ${
                    dynoBaseline === opt.id
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200 font-semibold'
                      : 'bg-[#090d12] border-[#263549] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 flex-1 flex flex-col items-center justify-center">
            <svg viewBox="0 0 600 250" className="w-full h-auto">
              {[100, 200, 300, 400].map((v) => (
                <g key={v}>
                  <line
                    x1="56"
                    y1={toY(v)}
                    x2="560"
                    y2={toY(v)}
                    stroke="#1c2838"
                    strokeWidth="1"
                  />
                  <text
                    x="48"
                    y={toY(v) + 4}
                    fill="#64748b"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                    textAnchor="end"
                  >
                    {v}
                  </text>
                </g>
              ))}
              <line x1="56" y1="210" x2="560" y2="210" stroke="#334155" strokeWidth="1.5" />
              <line x1="56" y1="30" x2="56" y2="210" stroke="#334155" strokeWidth="1.5" />

              {dynoBaseline === 'rev-b' && appliedSpec.appliedCount > 0 && (
                <>
                  <path
                    d={baseTqPath}
                    fill="none"
                    stroke="#64748b"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                  />
                  <path
                    d={baseHpPath}
                    fill="none"
                    stroke="#475569"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                  />
                </>
              )}

              <path d={activeTqPath} fill="none" stroke="#f59e0b" strokeWidth="2.4" />
              <path d={activeHpPath} fill="none" stroke="#38bdf8" strokeWidth="2.4" />

              {[1500, 2500, 3700, 5000, 6200].map((rpm) => (
                <text
                  key={rpm}
                  x={toX(rpm)}
                  y="228"
                  fill="#94a3b8"
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                  textAnchor="middle"
                >
                  {rpm}
                </text>
              ))}

              <g fontFamily="IBM Plex Mono, monospace" fontSize="10">
                <line x1="330" y1="22" x2="350" y2="22" stroke="#f59e0b" strokeWidth="2.4" />
                <text x="356" y="25" fill="#cbd5e1">
                  TQ ({activeModeledCurve.peakTorqueLbFt} lb-ft)
                </text>
                <line x1="472" y1="22" x2="492" y2="22" stroke="#38bdf8" strokeWidth="2.4" />
                <text x="498" y="25" fill="#cbd5e1">
                  HP ({activeModeledCurve.peakHp})
                </text>
              </g>
            </svg>

            <div
              data-testid="config-dyno-assumptions"
              className="mt-2 w-full p-2.5 bg-[#101721] border border-[#243244] rounded-sm font-mono text-[10px] space-y-1 text-slate-300"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-sky-300 font-semibold">
                <span>{activeModeledCurve.anchorLabel}</span>
                <span className="text-amber-300">
                  ANCHOR: {activeModeledCurve.anchorProvenance.toUpperCase()} · CURVE:{' '}
                  {activeModeledCurve.curveProvenance.toUpperCase()}
                </span>
              </div>
              {DYNO_MODEL_ASSUMPTIONS.map((note, idx) => (
                <p key={idx} className="text-slate-400 leading-snug">
                  • {note}
                </p>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Ray's Verified Baseline (SOURCED) + Stock Engine Standard */}
      <section
        data-testid="rays-verified-baseline"
        className="border border-emerald-500/40 bg-[#0b131b] rounded-md overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-emerald-500/30 bg-[#0f1a24]">
          <div>
            <h2 className="font-mono text-xs font-semibold tracking-wider text-emerald-300">
              {RAYS_VERIFIED_BASELINE.title}
            </h2>
            <p className="font-mono text-[11px] text-slate-300 mt-0.5">
              Direct camless SBC 350 hardware geometry &amp; dyno measurements (kept distinct from Rev B 275 hp tune)
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-emerald-400 border border-emerald-500/50 bg-emerald-950/30 px-2.5 py-1">
            {RAYS_VERIFIED_BASELINE.provenance}
          </span>
        </div>

        <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 font-mono text-xs">
          {/* Ray's 349.85 CID Baseline */}
          <div className="border border-[#243244] bg-[#0e151f] rounded-sm overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#243244] bg-[#111925] flex justify-between">
              <span className="text-sky-300 font-semibold">VERIFIED ROTATING &amp; QUENCH SPEC</span>
              <span className="text-emerald-400">SOURCED</span>
            </div>
            <dl className="grid grid-cols-2 divide-y divide-[#1b2736] text-xs">
              <div className="px-3.5 py-2 flex justify-between border-r border-[#1b2736]">
                <dt className="text-slate-400">Bore</dt>
                <dd className="text-slate-100 font-semibold tabular-nums">{RAYS_VERIFIED_BASELINE.boreIn.toFixed(3)}&quot;</dd>
              </div>
              <div className="px-3.5 py-2 flex justify-between">
                <dt className="text-slate-400">Stroke</dt>
                <dd className="text-slate-100 font-semibold tabular-nums">{RAYS_VERIFIED_BASELINE.strokeIn.toFixed(3)}&quot;</dd>
              </div>
              <div className="px-3.5 py-2 flex justify-between border-r border-[#1b2736]">
                <dt className="text-slate-400">Rods</dt>
                <dd className="text-slate-100 font-semibold tabular-nums">{RAYS_VERIFIED_BASELINE.rodLengthIn.toFixed(3)}&quot;</dd>
              </div>
              <div className="px-3.5 py-2 flex justify-between">
                <dt className="text-slate-400">Deck</dt>
                <dd className="text-slate-100 font-semibold tabular-nums">{RAYS_VERIFIED_BASELINE.deckHeightIn.toFixed(3)}&quot;</dd>
              </div>
              <div className="px-3.5 py-2 flex justify-between border-r border-[#1b2736]">
                <dt className="text-slate-400">Chambers</dt>
                <dd className="text-slate-100 font-semibold tabular-nums">{RAYS_VERIFIED_BASELINE.chamberCc}cc</dd>
              </div>
              <div className="px-3.5 py-2 flex justify-between">
                <dt className="text-slate-400">Gasket</dt>
                <dd className="text-slate-100 font-semibold tabular-nums">.039&quot;</dd>
              </div>
              <div className="px-3.5 py-2 flex justify-between border-r border-[#1b2736]">
                <dt className="text-slate-400">Deck Clearance</dt>
                <dd className="text-slate-100 font-semibold tabular-nums">.015&quot;</dd>
              </div>
              <div className="px-3.5 py-2 flex justify-between">
                <dt className="text-slate-400">Quench (DERIVED)</dt>
                <dd className="text-sky-300 font-semibold tabular-nums">{RAYS_VERIFIED_BASELINE.quenchIn.toFixed(3)}&quot;</dd>
              </div>
              <div className="col-span-2 px-3.5 py-2.5 flex justify-between bg-[#0b1017]">
                <dt className="text-slate-400">Displacement (DERIVED)</dt>
                <dd className="text-emerald-300 font-bold tabular-nums">{RAYS_VERIFIED_BASELINE.displacementCid} CID</dd>
              </div>
              <div className="col-span-2 px-3.5 py-2.5 flex justify-between bg-[#0b1017]">
                <dt className="text-slate-400">Carb Dyno Output (SOURCED)</dt>
                <dd className="text-emerald-300 font-semibold tabular-nums">
                  {RAYS_VERIFIED_BASELINE.carbHp} HP / {RAYS_VERIFIED_BASELINE.carbTq} TQ carb
                </dd>
              </div>
              <div className="col-span-2 px-3.5 py-2.5 flex flex-wrap justify-between gap-2 bg-[#14100a]">
                <dt className="text-amber-300">MPFI Projection</dt>
                <dd className="text-amber-300 font-semibold tabular-nums">
                  MPFI {RAYS_VERIFIED_BASELINE.mpfiHp} HP / {RAYS_VERIFIED_BASELINE.mpfiTq} TQ ({RAYS_VERIFIED_BASELINE.mpfiLabel})
                </dd>
              </div>
            </dl>
          </div>

          {/* Stock Engine Standard + Camless Head Actuation */}
          <div className="border border-[#243244] bg-[#0e151f] rounded-sm overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#243244] bg-[#111925] flex justify-between">
              <span className="text-sky-300 font-semibold">STOCK ENGINE STANDARD &amp; CAMLESS VALVETRAIN</span>
              <span className="text-emerald-400">SOURCED</span>
            </div>
            <dl className="grid grid-cols-2 divide-y divide-[#1b2736] text-xs">
              <div className="px-3.5 py-2 flex justify-between border-r border-[#1b2736]">
                <dt className="text-slate-400">Stock Bore / Stroke</dt>
                <dd className="text-slate-100 tabular-nums">
                  {RAYS_VERIFIED_BASELINE.stockStandard.bore} / {RAYS_VERIFIED_BASELINE.stockStandard.stroke}
                </dd>
              </div>
              <div className="px-3.5 py-2 flex justify-between">
                <dt className="text-slate-400">Bore Spacing</dt>
                <dd className="text-slate-100 font-semibold tabular-nums">
                  {RAYS_VERIFIED_BASELINE.stockStandard.boreSpacing}
                </dd>
              </div>
              <div className="px-3.5 py-2 flex justify-between border-r border-[#1b2736]">
                <dt className="text-slate-400">Intake / Exhaust Valve</dt>
                <dd className="text-slate-100 tabular-nums">
                  {RAYS_VERIFIED_BASELINE.stockStandard.intakeValve} / {RAYS_VERIFIED_BASELINE.stockStandard.exhaustValve}
                </dd>
              </div>
              <div className="px-3.5 py-2 flex justify-between">
                <dt className="text-slate-400">Stock Chambers</dt>
                <dd className="text-slate-100 tabular-nums">{RAYS_VERIFIED_BASELINE.stockStandard.chambers}</dd>
              </div>
              <div className="px-3.5 py-2 flex justify-between border-r border-[#1b2736]">
                <dt className="text-slate-400">Valve Angle</dt>
                <dd className="text-slate-100 tabular-nums">{RAYS_VERIFIED_BASELINE.stockStandard.valveAngle}</dd>
              </div>
              <div className="px-3.5 py-2 flex justify-between">
                <dt className="text-slate-400">Spark Plugs</dt>
                <dd className="text-slate-100 tabular-nums">{RAYS_VERIFIED_BASELINE.stockStandard.sparkPlugs}</dd>
              </div>
              <div className="col-span-2 px-3.5 py-2.5 flex justify-between bg-[#0b1017]">
                <dt className="text-slate-400">Actuation</dt>
                <dd className="text-sky-300 font-semibold">{RAYS_VERIFIED_BASELINE.stockStandard.actuation}</dd>
              </div>
              <div className="col-span-2 px-3.5 py-2.5 flex justify-between bg-[#0b1017]">
                <dt className="text-slate-400">Valve Order</dt>
                <dd className="text-slate-100 font-semibold tabular-nums">{RAYS_VERIFIED_BASELINE.stockStandard.valveOrder}</dd>
              </div>
              <div className="col-span-2 px-3.5 py-2.5 flex justify-between bg-[#0b1017]">
                <dt className="text-slate-400">Head Length</dt>
                <dd className="text-emerald-300 font-semibold tabular-nums">
                  {RAYS_VERIFIED_BASELINE.stockStandard.headLengthMm}mm = {RAYS_VERIFIED_BASELINE.stockStandard.headLengthIn} in
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Applied Upgrades Summary */}
      <section className="border border-[#243244] bg-[#0e151f] rounded-md p-4">
        <div className="flex items-center justify-between border-b border-[#243244] pb-2 mb-3 font-mono text-xs">
          <span className="text-slate-200 font-semibold">
            APPLIED HARDWARE MODIFICATIONS ({activeUpgrades.length})
          </span>
          <span className="text-sky-300 tabular-nums">
            ADDED COST: ${appliedSpec.totalUpgradeCost.toLocaleString()} (CONCEPT)
          </span>
        </div>
        {activeUpgrades.length === 0 ? (
          <p className="font-mono text-xs text-slate-400">
            Baseline SBC 350 Rev B prototype tune active (275 hp @ 5,500 rpm · 325.4 lb-ft @ 3,700 rpm). Select upgrades in the Modify tab to project deltas.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-xs">
            {activeUpgrades.map((u) => (
              <div key={u.id} className="border border-[#243244] bg-[#0b1017] p-3 rounded-sm">
                <div className="flex justify-between text-sky-300 font-semibold">
                  <span>{u.key}</span>
                  <span>+${u.cost.toLocaleString()}</span>
                </div>
                <div className="text-slate-200 mt-1">{u.name}</div>
                <div className="text-emerald-400 text-[11px] mt-1 tabular-nums">
                  +{u.hpDelta} hp · +{u.torqueDelta} lb-ft
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
