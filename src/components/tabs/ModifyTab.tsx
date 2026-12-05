import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { MODIFY_UPGRADES, RAYS_VERIFIED_BASELINE } from '../../data/sbc350Data';
import {
  computeEngineDerivedSpecs,
  ParametricEngineSpec,
  resolveParametricEngine,
} from '../../data/parametricEngines';
import { applyUpgradesToSpec } from '../../utils/engineMath';
import { evaluateToleranceStackAndRingGap } from '../../utils/engineSimulation';

interface ModifyTabProps {
  appliedUpgradeIds: string[];
  onApplyUpgrades: (nextIds: string[]) => void;
  loadedEngineSpec?: ParametricEngineSpec;
}

export function ModifyTab({
  appliedUpgradeIds,
  onApplyUpgrades,
  loadedEngineSpec,
}: ModifyTabProps) {
  const effectiveEngine = useMemo(
    () => loadedEngineSpec ?? resolveParametricEngine('SBC 350'),
    [loadedEngineSpec],
  );
  const derivedEngine = useMemo(
    () => computeEngineDerivedSpecs(effectiveEngine),
    [effectiveEngine],
  );
  const [stagedIds, setStagedIds] = useState<string[]>(appliedUpgradeIds);

  const toggleUpgrade = (id: string) => {
    setStagedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  // APPLY stays disabled until a selection is made (or differs from applied state when already applied)
  const hasSelection = stagedIds.length > 0;
  const stagedDiffersFromApplied =
    stagedIds.length !== appliedUpgradeIds.length ||
    stagedIds.some((id) => !appliedUpgradeIds.includes(id));

  const applyDisabled = !hasSelection || !stagedDiffersFromApplied;
  const previewSpec = applyUpgradesToSpec(stagedIds, MODIFY_UPGRADES);

  const liveClearance = useMemo(() => {
    const liftIn =
      0.48 +
      (stagedIds.includes('cam') ? 0.08 : 0) +
      (stagedIds.includes('rockers') ? 0.03 : 0);
    const strokeIn = stagedIds.includes('stroker')
      ? effectiveEngine.strokeIn + 0.27
      : effectiveEngine.strokeIn;
    const cylTemp = stagedIds.includes('blower') || effectiveEngine.boostPsi > 0 ? 225 : 205;
    return evaluateToleranceStackAndRingGap({
      boreIn: effectiveEngine.boreIn,
      valveLiftIn: liftIn,
      coldTopRingGapIn: 0.022,
      coldSecondRingGapIn: 0.024,
      cylinderWallTempF: cylTemp,
      gasketThicknessIn:
        effectiveEngine.gasketThicknessIn ?? RAYS_VERIFIED_BASELINE.gasketThicknessIn,
      deckClearanceIn: stagedIds.includes('mill')
        ? 0.005
        : effectiveEngine.deckClearanceIn ?? RAYS_VERIFIED_BASELINE.deckClearanceIn,
      rodLengthIn: effectiveEngine.rodLengthIn ?? RAYS_VERIFIED_BASELINE.rodLengthIn,
      strokeIn,
    });
  }, [stagedIds, effectiveEngine]);

  return (
    <div className="space-y-4">
      {/* Top Action & Projection Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-[#243244] bg-[#0e151f] rounded-md px-4 py-3">
        <div>
          <h2 className="font-mono text-xs font-semibold tracking-wider text-sky-300">
            PERFORMANCE UPGRADE CATALOG (12 PACKAGES · ACTIVE: {effectiveEngine.name})
          </h2>
          <p className="font-mono text-[11px] text-slate-400 mt-0.5">
            Select hardware upgrades for {effectiveEngine.layout}-{effectiveEngine.cylinders} ({derivedEngine.displacementCid} CID · Bore {effectiveEngine.boreIn.toFixed(3)}&quot; × Stroke {effectiveEngine.strokeIn.toFixed(3)}&quot;) to preview projected deltas (CONCEPT catalog prices &amp; projections)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 font-mono text-xs">
          <div className="tabular-nums">
            <span className="text-slate-400 mr-2">STAGED COST:</span>
            <span className="text-slate-100 font-semibold">
              ${previewSpec.totalUpgradeCost.toLocaleString()}
            </span>
          </div>
          <div className="tabular-nums">
            <span className="text-slate-400 mr-2">PROJECTED:</span>
            <span className="text-sky-300 font-semibold">
              {previewSpec.horsepower} hp / {previewSpec.torqueLbFt.toFixed(1)} lb-ft
            </span>
          </div>
          <div className="flex items-center gap-2">
            {stagedIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setStagedIds([]);
                  onApplyUpgrades([]);
                }}
                className="px-3 py-1.5 border border-[#2c3b4f] text-slate-300 hover:border-slate-400 rounded-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                Clear All
              </button>
            )}
            <button
              type="button"
              disabled={applyDisabled}
              onClick={() => onApplyUpgrades(stagedIds)}
              className={`px-4 py-1.5 font-semibold rounded-sm border transition-colors whitespace-nowrap shrink-0 ${
                applyDisabled
                  ? 'bg-[#131b26] border-[#223042] text-slate-500 cursor-not-allowed'
                  : 'bg-sky-500 border-sky-400 text-slate-950 hover:bg-sky-400 cursor-pointer'
              }`}
            >
              APPLY
            </button>
          </div>
        </div>
      </div>

      {/* Live Clearance & Envelope Feedback Strip */}
      <div
        data-testid="modify-live-clearance"
        className="grid grid-cols-1 md:grid-cols-4 gap-2 border border-[#243244] bg-[#0b1017] rounded-md px-4 py-2.5 font-mono text-[11px] tabular-nums"
      >
        <div>
          <span className="text-slate-400">QUENCH (CALCULATED): </span>
          <span className="text-sky-300 font-semibold">{liveClearance.quenchIn.toFixed(3)}&quot;</span>
        </div>
        <div>
          <span className="text-slate-400">PTV MARGIN: </span>
          <span className={liveClearance.ptvStatus === 'PASS' ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}>
            {liveClearance.pistonToValveClearanceIn.toFixed(3)}&quot; ({liveClearance.ptvStatus})
          </span>
        </div>
        <div>
          <span className="text-slate-400">HOT RING GAP: </span>
          <span className={liveClearance.ringGapStatus === 'PASS' ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}>
            {liveClearance.hotTopRingGapIn.toFixed(3)}&quot; ({liveClearance.ringGapStatus})
          </span>
        </div>
        <div>
          <span className="text-slate-400">ROD SWEEP: </span>
          <span className={liveClearance.rodSweepStatus === 'PASS' ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
            {liveClearance.rodToBlockSweepMarginIn.toFixed(3)}&quot; ({liveClearance.rodSweepStatus})
          </span>
        </div>
      </div>

      {/* Sisters #3: Explicit Bounding-Box & Clearance Interference Checks */}
      {(() => {
        const hasCam = stagedIds.includes('cam');
        const hasRockers = stagedIds.includes('rockers');
        const hasBlower = stagedIds.includes('blower');
        const hasHeads = stagedIds.includes('heads');
        const hasStroker = stagedIds.includes('stroker');
        const hasHeaders = stagedIds.includes('headers');

        const actuatorClearanceIn = 0.62 - (hasCam ? 0.08 : 0) - (hasRockers ? 0.09 : 0) - (hasBlower ? 0.22 : 0) + (hasHeads ? 0.06 : 0);
        const actuatorStatus = actuatorClearanceIn < 0.28 ? 'COLLISION FLAG' : actuatorClearanceIn < 0.42 ? 'TIGHT' : 'CLEAR';

        const accessoryStatus = hasBlower || hasHeaders ? 'VERIFY OFFSET (0.0508" Δ)' : 'CLEAR';
        const drivetrainAngleDeg = 2.4 + (hasStroker || previewSpec.torqueLbFt > 420 ? 0.9 : 0);
        const drivetrainStatus = drivetrainAngleDeg > 3.0 ? 'VERIFY U-JOINT / TH350 MOUNT' : 'CLEAR (≤ 3.0°)';

        return (
          <div
            data-testid="modify-interference-panel"
            className="grid grid-cols-1 md:grid-cols-3 gap-2 border border-[#243244] bg-[#0e151f] rounded-md px-4 py-2.5 font-mono text-[10px]"
          >
            <div className="space-y-0.5">
              <div className="flex justify-between">
                <span className="text-slate-400">HEAD / CAMLESS ACTUATOR ENVELOPE</span>
                <span className={actuatorStatus === 'CLEAR' ? 'text-emerald-300 font-semibold' : actuatorStatus === 'TIGHT' ? 'text-amber-300 font-semibold' : 'text-rose-300 font-bold'}>
                  {actuatorStatus}
                </span>
              </div>
              <div className="text-slate-300 tabular-nums">
                Overhead solenoid rail / blower snout clearance: {actuatorClearanceIn.toFixed(2)}&quot; (CALCULATED)
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="flex justify-between">
                <span className="text-slate-400">ACCESSORY BRACKETS &amp; FEAD</span>
                <span className={accessoryStatus === 'CLEAR' ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                  {accessoryStatus}
                </span>
              </div>
              <div className="text-slate-300">
                Alternator / water pump / Weiand #7136 pulley plane audit
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="flex justify-between">
                <span className="text-slate-400">DRIVETRAIN ANGLE &amp; TH350 FIT</span>
                <span className={drivetrainAngleDeg > 3.0 ? 'text-amber-300 font-semibold' : 'text-emerald-300 font-semibold'}>
                  {drivetrainStatus}
                </span>
              </div>
              <div className="text-slate-300 tabular-nums">
                Working angle {drivetrainAngleDeg.toFixed(1)}° @ {previewSpec.torqueLbFt.toFixed(0)} lb-ft vs TH350 ref
              </div>
            </div>
          </div>
        );
      })()}

      {/* 12-Upgrade Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {MODIFY_UPGRADES.map((item) => {
          const isStaged = stagedIds.includes(item.id);
          const isCommitted = appliedUpgradeIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleUpgrade(item.id)}
              aria-pressed={isStaged}
              className={`text-left border rounded-md p-4 transition-colors cursor-pointer flex flex-col justify-between ${
                isStaged
                  ? 'border-sky-400 bg-sky-500/10'
                  : 'border-[#243244] bg-[#0e151f] hover:border-slate-500'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                  <span className="text-sky-300 font-semibold">
                    {item.key} · {item.category}
                  </span>
                  <span className="text-slate-100 font-semibold tabular-nums">
                    ${item.cost.toLocaleString()}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-100 mt-1.5">{item.name}</div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{item.summary}</p>
              </div>

              <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-[#1e2a3a] font-mono text-[11px]">
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="text-emerald-400">+{item.hpDelta} hp</span>
                  <span className="text-amber-300">+{item.torqueDelta} lb-ft</span>
                  {item.compressionDelta !== 0 && (
                    <span className="text-slate-300">+{item.compressionDelta} CR</span>
                  )}
                </div>
                <span
                  className={`inline-flex items-center gap-1 ${
                    isCommitted
                      ? 'text-emerald-400'
                      : isStaged
                        ? 'text-sky-300'
                        : 'text-slate-500'
                  }`}
                >
                  {isStaged && <Check className="w-3.5 h-3.5" />}
                  {isCommitted ? 'APPLIED' : isStaged ? 'SELECTED' : 'SELECT'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
