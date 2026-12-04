import {
  ACTIVE_ENGINE_BASELINE,
  AEROFORGE_ENGINES_12,
  ENGINE_3D_PROFILES,
  MODIFY_UPGRADES,
  RAYS_VERIFIED_BASELINE,
} from '../../data/sbc350Data';
import { RealisticEngineViewport } from '../three/RealisticEngineViewport';

interface EngineConfigTabProps {
  selectedEngineId?: string;
  onSelectEngine?: (engineId: string) => void;
  appliedUpgradeIds: string[];
  appliedSpec: {
    totalUpgradeCost: number;
    horsepower: number;
    torqueLbFt: number;
    redlineRpm: number;
    compressionRatio: number;
    appliedCount: number;
  };
}

export function EngineConfigTab({
  selectedEngineId = 'SBC 350',
  onSelectEngine,
  appliedUpgradeIds,
  appliedSpec,
}: EngineConfigTabProps) {
  const activeUpgrades = MODIFY_UPGRADES.filter((u) => appliedUpgradeIds.includes(u.id));
  const activeCatalogEngine =
    AEROFORGE_ENGINES_12.find((e) => e.id === selectedEngineId) ?? AEROFORGE_ENGINES_12[0];
  const activeProfile = ENGINE_3D_PROFILES[selectedEngineId] ?? ENGINE_3D_PROFILES['SBC 350'];

  const rpmPoints = [1500, 2200, 3000, 3700, 4500, 5200, 5500, 6200];
  const baseTqShape = [0.76, 0.86, 0.95, 1.0, 0.94, 0.85, 0.805, 0.69];

  const baseCoords = rpmPoints.map((rpm, i) => {
    const tq = 325.4 * baseTqShape[i];
    const hp = (tq * rpm) / 5252;
    return { rpm, tq, hp };
  });

  const modScaleHp = appliedSpec.horsepower / 275;

  const toX = (rpm: number) => 56 + ((rpm - 1500) / (6200 - 1500)) * 500;
  const toY = (val: number) => 210 - (val / 500) * 170;

  const baseHpPath = baseCoords
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.rpm).toFixed(1)} ${toY(p.hp).toFixed(1)}`)
    .join(' ');
  const baseTqPath = baseCoords
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.rpm).toFixed(1)} ${toY(p.tq).toFixed(1)}`)
    .join(' ');

  const modHpPath = baseCoords
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${toX(p.rpm).toFixed(1)} ${toY(p.hp * modScaleHp).toFixed(1)}`,
    )
    .join(' ');

  return (
    <div className="space-y-4">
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
        <section className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#243244] bg-[#101721]">
            <h3 className="font-mono text-xs font-semibold text-slate-200">
              DYNO TORQUE &amp; POWER ENVELOPE
            </h3>
            <span className="font-mono text-[10px] text-slate-400">1,500–6,200 RPM</span>
          </div>

          <div className="p-3 flex-1 flex items-center justify-center">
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

              <path d={baseTqPath} fill="none" stroke="#f59e0b" strokeWidth="2.2" />
              <path d={baseHpPath} fill="none" stroke="#38bdf8" strokeWidth="2.2" />

              {appliedSpec.appliedCount > 0 && (
                <path
                  d={modHpPath}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2"
                  strokeDasharray="5 3"
                />
              )}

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
                <line x1="360" y1="22" x2="380" y2="22" stroke="#f59e0b" strokeWidth="2.2" />
                <text x="386" y="25" fill="#cbd5e1">TQ (lb-ft)</text>
                <line x1="465" y1="22" x2="485" y2="22" stroke="#38bdf8" strokeWidth="2.2" />
                <text x="491" y="25" fill="#cbd5e1">HP</text>
              </g>
            </svg>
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
