import { useState } from 'react';
import { Check } from 'lucide-react';
import { MODIFY_UPGRADES } from '../../data/sbc350Data';
import { applyUpgradesToSpec } from '../../utils/engineMath';

interface ModifyTabProps {
  appliedUpgradeIds: string[];
  onApplyUpgrades: (nextIds: string[]) => void;
}

export function ModifyTab({ appliedUpgradeIds, onApplyUpgrades }: ModifyTabProps) {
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

  return (
    <div className="space-y-4">
      {/* Top Action & Projection Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-[#243244] bg-[#0e151f] rounded-md px-4 py-3">
        <div>
          <h2 className="font-mono text-xs font-semibold tracking-wider text-sky-300">
            PERFORMANCE UPGRADE CATALOG (12 PACKAGES)
          </h2>
          <p className="font-mono text-[11px] text-slate-400 mt-0.5">
            Select hardware upgrades to preview projected deltas (CONCEPT catalog prices &amp; output projections) and apply to the active SBC 350 build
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
