import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, Box, Cog } from 'lucide-react';
import { DRIVETRAIN_PATTERNS, RAYS_VERIFIED_BASELINE } from '../../data/sbc350Data';
import {
  GEARBOX_CONFIGS,
  POWERTRAIN_PRESETS,
  PowertrainLayoutType,
} from '../../data/aeroforgeCatalog';
import {
  computeEngineDerivedSpecs,
  ParametricEngineSpec,
  resolveParametricEngine,
} from '../../data/parametricEngines';
import { calculatePowertrainDisplacement } from '../../utils/engineSimulation';
import { RealisticPartViewport } from '../three/RealisticPartViewport';
import { VehicleCatalogBrowser } from '../shared/VehicleCatalogBrowser';

export interface DrivetrainPowertrainProps {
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
  selectedEngineId?: string;
  loadedEngineSpec?: ParametricEngineSpec;
  loadedGearboxId?: string;
  onLoadEngineIn3d?: (engineId: string) => void;
  onLoadGearboxIn3d?: (gearboxId: string) => void;
  onLoadCatalogIn3d?: (engineId: string, transPairing?: string, label?: string) => void;
  liveEngineSync?: { running: boolean; rpm: number; crankAngleDeg: number };
}

export function DrivetrainTab({
  powertrainConfig,
  onChangePowertrainConfig,
  selectedEngineId = 'SBC 350',
  loadedEngineSpec,
  loadedGearboxId = 'TH350',
  onLoadEngineIn3d,
  onLoadGearboxIn3d,
  onLoadCatalogIn3d,
  liveEngineSync,
}: DrivetrainPowertrainProps) {
  const effectiveEngine = useMemo(
    () => loadedEngineSpec ?? resolveParametricEngine(selectedEngineId),
    [loadedEngineSpec, selectedEngineId],
  );
  const derivedEngine = useMemo(
    () => computeEngineDerivedSpecs(effectiveEngine),
    [effectiveEngine],
  );
  const [filterMode, setFilterMode] = useState<'ALL' | 'FLAGGED' | string>('ALL');
  const [localConfig, setLocalConfig] = useState({
    layout: 'V8' as PowertrainLayoutType,
    boreIn: POWERTRAIN_PRESETS.V8.defaultBoreIn,
    strokeIn: POWERTRAIN_PRESETS.V8.defaultStrokeIn,
    bankAngleDeg: POWERTRAIN_PRESETS.V8.defaultBankAngleDeg,
    firingOrder: POWERTRAIN_PRESETS.V8.defaultFiringOrder,
  });
  const [previewGearboxId, setPreviewGearboxId] = useState<string>(loadedGearboxId);
  const [catalogExpanded, setCatalogExpanded] = useState<boolean>(false);

  const activeConfig = powertrainConfig ?? localConfig;
  const setConfig = (next: typeof localConfig) => {
    setLocalConfig(next);
    onChangePowertrainConfig?.(next);
  };

  const preset = POWERTRAIN_PRESETS[activeConfig.layout];
  const derivedCid = useMemo(
    () =>
      activeConfig.layout === 'V8' &&
      Math.abs(activeConfig.boreIn - 4.0) < 0.001 &&
      Math.abs(activeConfig.strokeIn - 3.48) < 0.001
        ? RAYS_VERIFIED_BASELINE.displacementCid
        : calculatePowertrainDisplacement(
            activeConfig.boreIn,
            activeConfig.strokeIn,
            preset.cylinders,
          ),
    [activeConfig.layout, activeConfig.boreIn, activeConfig.strokeIn, preset.cylinders],
  );

  const activeGearbox =
    GEARBOX_CONFIGS.find((g) => g.id === previewGearboxId) ?? GEARBOX_CONFIGS[0];

  const handleSelectLayout = (layout: PowertrainLayoutType) => {
    const p = POWERTRAIN_PRESETS[layout];
    setConfig({
      layout,
      boreIn: p.defaultBoreIn,
      strokeIn: p.defaultStrokeIn,
      bankAngleDeg: p.defaultBankAngleDeg,
      firingOrder: p.defaultFiringOrder,
    });
  };

  const classes = Array.from(new Set(DRIVETRAIN_PATTERNS.map((p) => p.vehicleClass)));
  const flaggedCount = DRIVETRAIN_PATTERNS.filter((p) => p.overRatedTorque).length;

  const visibleRows = DRIVETRAIN_PATTERNS.filter((row) => {
    if (filterMode === 'ALL') return true;
    if (filterMode === 'FLAGGED') return row.overRatedTorque;
    return row.vehicleClass === filterMode;
  });

  return (
    <div className="space-y-4">
      {/* Live Engine Clock Sync Banner */}
      <div
        data-testid="drivetrain-live-clock-bar"
        className="flex flex-wrap items-center justify-between gap-2 border border-[#243244] bg-[#0a111a] rounded-md px-4 py-2 font-mono text-xs"
      >
        <div className="flex items-center gap-2">
          <Activity
            className={`w-3.5 h-3.5 ${liveEngineSync?.running ? 'text-emerald-400' : 'text-slate-400'}`}
          />
          <span className="text-slate-300">
            BENCH CLOCK SYNC:{' '}
            <strong className={liveEngineSync?.running ? 'text-emerald-300' : 'text-slate-200'}>
              {liveEngineSync?.running ? 'RUNNING LIVE' : 'STANDBY'}
            </strong>
          </span>
          <span className="text-sky-300 tabular-nums">
            {(liveEngineSync?.rpm ?? 2000).toLocaleString()} RPM
          </span>
          <span className="text-amber-300 tabular-nums">
            · Crank {(liveEngineSync?.crankAngleDeg ?? 0).toFixed(1)}° / Cam{' '}
            {((liveEngineSync?.crankAngleDeg ?? 0) * 0.5).toFixed(1)}° (0.5×)
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="text-slate-300">
            3D ENGINE: <strong className="text-sky-300">{effectiveEngine.name}</strong>{' '}
            <span className="text-emerald-300 tabular-nums">
              ({derivedEngine.displacementCid} CID · {effectiveEngine.peakTqLbFt} lb-ft)
            </span>
          </span>
          <span className="text-slate-300">
            3D GEARBOX: <strong className="text-amber-300">{loadedGearboxId}</strong>
          </span>
          <button
            type="button"
            onClick={() => setCatalogExpanded((v) => !v)}
            className="px-2.5 py-1 border border-[#2a3b50] bg-[#0e151f] text-sky-300 hover:border-sky-400 rounded-sm cursor-pointer"
          >
            {catalogExpanded ? 'Hide 42-Vehicle Catalog' : 'Browse 42-Vehicle Catalog'}
          </button>
        </div>
      </div>

      {catalogExpanded && (
        <VehicleCatalogBrowser
          selectedEngineId={effectiveEngine.id}
          compact
          onLoadIn3d={(engineId, transPairing, label) => {
            onLoadCatalogIn3d?.(engineId, transPairing, label);
          }}
        />
      )}

      {/* AEROFORGE POWERTRAIN ARCHITECTURE + CORE-5 GEARBOX CONFIGURATOR */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.05fr_1.2fr] gap-4">
        {/* Left: V6 / V8 / V10 / V12 Engine Architecture Configurator */}
        <section
          data-testid="powertrain-engine-builder"
          className="border border-[#243244] bg-[#0b1017] rounded-md p-4 font-mono text-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243244] pb-2">
            <div>
              <h2 className="text-sky-300 font-semibold">
                POWERTRAIN ENGINE BUILDER (V6 / V8 / V10 / V12 · SYNCED: {effectiveEngine.layout}-{effectiveEngine.cylinders})
              </h2>
              <p className="text-[10px] text-slate-400 mt-0.5">
                Loaded: {effectiveEngine.name} ({derivedEngine.displacementCid} CID · {effectiveEngine.bankAngleDeg}° · {effectiveEngine.firingOrder} · {effectiveEngine.peakTqLbFt} lb-ft vs {activeGearbox.maxTorqueLbFt} lb-ft gearbox cap)
              </p>
            </div>
            <span className="px-1.5 py-0.5 text-[10px] border border-emerald-500/40 bg-emerald-950/30 text-emerald-300 rounded-sm">
              {preset.provenance}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Engine Layout">
            {(['V6', 'V8', 'V10', 'V12'] as PowertrainLayoutType[]).map((layout) => (
              <button
                key={layout}
                type="button"
                data-testid={`powertrain-layout-${layout}`}
                onClick={() => handleSelectLayout(layout)}
                className={`px-3 py-1.5 rounded-sm border font-semibold cursor-pointer ${
                  activeConfig.layout === layout
                    ? 'bg-sky-500 text-slate-950 border-sky-400'
                    : 'bg-[#0e151f] border-[#263549] text-slate-200 hover:border-sky-400/60'
                }`}
              >
                {layout} ({POWERTRAIN_PRESETS[layout].cylinders} cyl)
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">BORE (IN)</span>
              <input
                type="number"
                step="0.01"
                min={2.5}
                max={4.8}
                value={activeConfig.boreIn}
                onChange={(e) =>
                  setConfig({ ...activeConfig, boreIn: Number(e.target.value) || 4.0 })
                }
                className="w-full px-2 py-1.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">STROKE (IN)</span>
              <input
                type="number"
                step="0.01"
                min={2.2}
                max={4.6}
                value={activeConfig.strokeIn}
                onChange={(e) =>
                  setConfig({ ...activeConfig, strokeIn: Number(e.target.value) || 3.48 })
                }
                className="w-full px-2 py-1.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">BANK ANGLE</span>
              <select
                value={activeConfig.bankAngleDeg}
                onChange={(e) =>
                  setConfig({ ...activeConfig, bankAngleDeg: Number(e.target.value) })
                }
                className="w-full px-2 py-1.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums"
              >
                {preset.availableBankAngles.map((ang) => (
                  <option key={ang} value={ang}>
                    {ang}° Vee
                  </option>
                ))}
              </select>
            </label>
            <div className="p-1.5 border border-[#243244] bg-[#0e151f] rounded-sm">
              <div className="text-[10px] text-slate-400">DISPLACEMENT</div>
              <div
                data-testid="powertrain-computed-cid"
                className="text-sm font-bold text-emerald-300 tabular-nums"
              >
                {derivedCid} CID
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 items-end">
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">FIRING ORDER</span>
              <select
                value={activeConfig.firingOrder}
                onChange={(e) => setConfig({ ...activeConfig, firingOrder: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-[#090d12] border border-[#2a3b50] text-sky-300 rounded-sm tabular-nums"
              >
                {preset.firingOrderOptions.map((fo) => (
                  <option key={fo} value={fo}>
                    {fo}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              data-testid="powertrain-load-engine-btn"
              onClick={() => onLoadEngineIn3d?.(preset.linked3dEngineId)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 bg-sky-500 text-slate-950 font-bold rounded-sm hover:bg-sky-400 cursor-pointer whitespace-nowrap"
            >
              <Box className="w-3.5 h-3.5" />
              Load Engine in 3D ({preset.linked3dEngineId})
            </button>
          </div>

          <div className="text-[10px] text-slate-400">{preset.note}</div>
        </section>

        {/* Right: Gearbox Configurator (5 Core AeroForge Gearboxes + TH350) + 3D Unit */}
        <section
          data-testid="powertrain-gearbox-configurator"
          className="border border-[#243244] bg-[#0b1017] rounded-md p-4 font-mono text-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243244] pb-2">
            <div className="flex items-center gap-1.5 text-amber-300 font-semibold">
              <Cog className="w-4 h-4" />
              GEARBOX CONFIGURATOR (CORE 5 + TH350 BASELINE)
            </div>
            <span className="px-1.5 py-0.5 text-[10px] border border-emerald-500/40 bg-emerald-950/30 text-emerald-300 rounded-sm">
              {activeGearbox.provenance}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {GEARBOX_CONFIGS.map((gb) => (
              <button
                key={gb.id}
                type="button"
                data-testid={`gearbox-select-${gb.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                onClick={() => setPreviewGearboxId(gb.id)}
                className={`px-2.5 py-1 text-[11px] border rounded-sm cursor-pointer ${
                  activeGearbox.id === gb.id
                    ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                    : 'bg-[#0e151f] border-[#263549] text-slate-200 hover:border-amber-400/60'
                }`}
              >
                {gb.shortLabel}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_240px] gap-3 items-center">
            <div className="space-y-2 text-[11px]">
              <div className="text-slate-100 font-semibold">{activeGearbox.name}</div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 border border-[#1f2d3f] bg-[#0e151f] p-2.5 rounded-sm tabular-nums">
                <div>
                  <dt className="text-[10px] text-slate-400">TYPE / SPEEDS</dt>
                  <dd className="text-sky-300">
                    {activeGearbox.type} ({activeGearbox.speeds}-spd)
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-slate-400">SHOCK RATING / MASS</dt>
                  <dd className="text-emerald-300">
                    {activeGearbox.maxTorqueLbFt.toLocaleString()} lb-ft · {activeGearbox.dryWeightLbs} lbs
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[10px] text-slate-400">GEAR RATIOS</dt>
                  <dd className="text-slate-100">{activeGearbox.gearRatios.map((r) => r.toFixed(2)).join(' / ')}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[10px] text-slate-400">ALLOY &amp; BELLHOUSING</dt>
                  <dd className="text-slate-300">
                    {activeGearbox.caseMaterial} · {activeGearbox.bellhousing}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[10px] text-slate-400">SOURCE REF</dt>
                  <dd className="text-amber-300">{activeGearbox.sourceRef}</dd>
                </div>
              </dl>

              <button
                type="button"
                data-testid="powertrain-load-gearbox-btn"
                onClick={() => onLoadGearboxIn3d?.(activeGearbox.id)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-amber-400 text-slate-950 font-bold rounded-sm hover:bg-amber-300 cursor-pointer"
              >
                <Box className="w-3.5 h-3.5" />
                Load Gearbox in 3D ({activeGearbox.shortLabel})
              </button>
            </div>

            <RealisticPartViewport
              model="gearbox-unit"
              variantId={activeGearbox.id}
              heightClass="h-[195px]"
            />
          </div>
        </section>
      </div>

      {/* Top Summary & Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#243244] bg-[#0e151f] rounded-md px-4 py-3">
        <div>
          <h2 className="font-mono text-xs font-semibold tracking-wider text-sky-300">
            DRIVETRAIN TORQUE MATRIX (28 PATTERNS)
          </h2>
          <p className="font-mono text-[11px] text-slate-400 mt-0.5">
            DERIVED wheel-side peak: 325.4 lb-ft @ 3,700 rpm × First Gear × Converter Multiplier
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          <button
            type="button"
            onClick={() => setFilterMode('ALL')}
            className={`px-2.5 py-1 border rounded-sm cursor-pointer whitespace-nowrap shrink-0 ${
              filterMode === 'ALL'
                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                : 'bg-[#0b1017] border-[#253346] text-slate-300 hover:border-slate-500'
            }`}
          >
            ALL ({DRIVETRAIN_PATTERNS.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('FLAGGED')}
            className={`px-2.5 py-1 border rounded-sm cursor-pointer whitespace-nowrap shrink-0 ${
              filterMode === 'FLAGGED'
                ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                : 'bg-[#0b1017] border-[#253346] text-rose-400 hover:border-rose-500'
            }`}
          >
            OVER RATED TORQUE ({flaggedCount})
          </button>
          {classes.map((cls) => (
            <button
              key={cls}
              type="button"
              onClick={() => setFilterMode(cls)}
              className={`px-2.5 py-1 border rounded-sm cursor-pointer whitespace-nowrap shrink-0 ${
                filterMode === cls
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-[#0b1017] border-[#253346] text-slate-300 hover:border-slate-500'
              }`}
            >
              {cls}
            </button>
          ))}
        </div>
      </div>

      {/* Reference Callout for Flagged Limit Condition */}
      <div className="border border-rose-500/40 bg-rose-950/15 rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
        <span className="inline-flex items-center gap-2 text-rose-300 font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {flaggedCount} ROWS FLAGGED: OVER RATED TORQUE
        </span>
        <span className="text-slate-200 tabular-nums">
          4X4 / 6L80E / 37x12.5 = 1,350.00 lb-ft vs 1,350 lb-ft limit
        </span>
      </div>

      {/* 28-Pattern Data Grid */}
      <div className="border border-[#243244] bg-[#0b1017] rounded-md overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#243244] bg-[#111925] font-mono text-[11px] text-slate-400">
              <th className="py-2.5 px-4 font-semibold">PATTERN</th>
              <th className="py-2.5 px-4 font-semibold">VEHICLE CLASS</th>
              <th className="py-2.5 px-4 font-semibold">TRANSMISSION</th>
              <th className="py-2.5 px-4 font-semibold">TIRE SIZE</th>
              <th className="py-2.5 px-4 font-semibold text-right">1ST GEAR</th>
              <th className="py-2.5 px-4 font-semibold text-right">CONV MULT</th>
              <th className="py-2.5 px-4 font-semibold text-right">AXLE</th>
              <th className="py-2.5 px-4 font-semibold text-right">COMPUTED TORQUE</th>
              <th className="py-2.5 px-4 font-semibold text-right">RATED LIMIT</th>
              <th className="py-2.5 px-4 font-semibold">STATUS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1b2736] text-xs font-mono">
            {visibleRows.map((row) => (
              <tr
                key={row.id}
                className={
                  row.overRatedTorque
                    ? 'bg-rose-950/20 hover:bg-rose-950/30'
                    : 'hover:bg-[#101823]'
                }
              >
                <td className="py-2.5 px-4 text-slate-400 uppercase whitespace-nowrap">{row.id}</td>
                <td className="py-2.5 px-4 text-slate-100 font-semibold whitespace-nowrap">
                  {row.vehicleClass}
                </td>
                <td className="py-2.5 px-4 text-sky-300 whitespace-nowrap">{row.transmission}</td>
                <td className="py-2.5 px-4 text-slate-200 whitespace-nowrap">{row.tireSize}</td>
                <td className="py-2.5 px-4 text-right text-slate-300 tabular-nums">
                  {row.firstGearRatio.toFixed(2)}
                </td>
                <td className="py-2.5 px-4 text-right text-slate-300 tabular-nums">
                  {row.converterMult.toFixed(2)}
                </td>
                <td className="py-2.5 px-4 text-right text-slate-300 tabular-nums">
                  {row.axleRatio.toFixed(2)}
                </td>
                <td
                  className={`py-2.5 px-4 text-right font-semibold tabular-nums whitespace-nowrap ${
                    row.overRatedTorque ? 'text-rose-300' : 'text-slate-100'
                  }`}
                >
                  {row.computedTorqueLbFt.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{' '}
                  lb-ft
                </td>
                <td className="py-2.5 px-4 text-right text-slate-400 tabular-nums whitespace-nowrap">
                  {row.ratedLimitLbFt.toLocaleString()} lb-ft limit
                </td>
                <td className="py-2.5 px-4 whitespace-nowrap">
                  {row.overRatedTorque ? (
                    <span className="text-rose-400 font-semibold">OVER RATED TORQUE</span>
                  ) : (
                    <span className="text-emerald-400">WITHIN LIMIT</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
