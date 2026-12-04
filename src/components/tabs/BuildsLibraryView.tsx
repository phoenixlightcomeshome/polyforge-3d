import { useState } from 'react';
import { FolderOpen, Plus, Save, Trash2 } from 'lucide-react';
import { TuneParams } from '../../data/sbc350Data';

export interface SavedBuildRecord {
  id: string;
  name: string;
  createdAt: string;
  horsepower: number;
  torqueLbFt: number;
  compressionRatio: number;
  upgradeIds: string[];
  tuneParams?: TuneParams;
  catalogEngineId?: string;
  catalogTransmissionId?: string;
}

interface BuildsLibraryViewProps {
  builds: SavedBuildRecord[];
  currentSpec: {
    horsepower: number;
    torqueLbFt: number;
    compressionRatio: number;
  };
  appliedUpgradeIds: string[];
  onCreateBuild: (name: string) => void;
  onQuickSaveBuild: () => void;
  onLoadBuild: (build: SavedBuildRecord) => void;
  onDeleteBuild: (id: string) => void;
}

export function BuildsLibraryView({
  builds,
  currentSpec,
  appliedUpgradeIds,
  onCreateBuild,
  onQuickSaveBuild,
  onLoadBuild,
  onDeleteBuild,
}: BuildsLibraryViewProps) {
  const [creating, setCreating] = useState(false);
  const [buildName, setBuildName] = useState('SBC 350 Rev B Snapshot');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = buildName.trim();
    if (!trimmed) return;
    onCreateBuild(trimmed);
    setCreating(false);
    setBuildName(`SBC 350 Rev B Snapshot ${builds.length + 2}`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#243244] bg-[#0e151f] rounded-md px-4 py-3">
        <div>
          <h2 className="font-mono text-xs font-semibold tracking-wider text-sky-300">
            BUILDS LIBRARY — SBC 350 PROTOTYPE CONFIGURATIONS
          </h2>
          <p className="font-mono text-[11px] text-slate-400 mt-0.5">
            Persisted in browser localStorage · Save and recall workbench snapshots
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onQuickSaveBuild}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-xs font-semibold bg-[#101721] border border-sky-500/50 text-sky-300 hover:bg-sky-500/15 rounded-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            Save Build
          </button>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 font-mono text-xs font-semibold bg-sky-500 text-slate-950 hover:bg-sky-400 rounded-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Build
          </button>
        </div>
      </div>

      {creating && (
        <form
          onSubmit={handleSubmit}
          className="border border-sky-500/40 bg-[#0d1824] rounded-md p-4 flex flex-wrap items-end gap-3 font-mono text-xs"
        >
          <div className="flex-1 min-w-[240px]">
            <label htmlFor="new-build-name" className="block text-[10px] text-slate-300 mb-1">
              BUILD SNAPSHOT NAME
            </label>
            <input
              id="new-build-name"
              type="text"
              value={buildName}
              onChange={(e) => setBuildName(e.target.value)}
              className="w-full px-3 py-2 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm focus:outline-none focus:border-sky-400"
              placeholder="Enter build name..."
            />
          </div>
          <div className="text-[11px] text-slate-400 py-2 tabular-nums">
            {currentSpec.horsepower} hp · {currentSpec.torqueLbFt.toFixed(1)} lb-ft ·{' '}
            {appliedUpgradeIds.length} mods
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-sky-500 text-slate-950 font-semibold rounded-sm hover:bg-sky-400 cursor-pointer"
          >
            Save Snapshot
          </button>
          <button
            type="button"
            onClick={() => setCreating(false)}
            className="px-3 py-2 border border-[#2a3b50] text-slate-300 rounded-sm hover:border-slate-500 cursor-pointer"
          >
            Cancel
          </button>
        </form>
      )}

      {builds.length === 0 ? (
        <div className="border border-[#243244] bg-[#0b1017] rounded-md py-16 px-6 flex flex-col items-center justify-center text-center">
          <FolderOpen className="w-8 h-8 text-slate-500 mb-3" />
          <p className="font-mono text-sm font-semibold text-slate-200">No saved builds yet</p>
          <p className="font-mono text-xs text-slate-400 mt-1 max-w-md">
            Create a snapshot of your current SBC 350 Rev B hardware configuration and tuning parameters.
          </p>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 font-mono text-xs font-semibold bg-sky-500/15 border border-sky-500/60 text-sky-300 hover:bg-sky-500/25 rounded-sm cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Build
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {builds.map((b) => (
            <div
              key={b.id}
              data-testid={`saved-build-card-${b.id}`}
              className="border border-[#243244] bg-[#0e151f] rounded-md p-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-mono text-sm font-semibold text-slate-100">{b.name}</h3>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {b.createdAt}
                  </span>
                </div>
                {(b.catalogEngineId || b.catalogTransmissionId) && (
                  <div className="font-mono text-[11px] text-amber-300/90 mt-1">
                    {b.catalogEngineId ?? 'SBC 350'} / {b.catalogTransmissionId ?? 'TH350'} ·{' '}
                    {b.upgradeIds.length} mods
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2 mt-3 font-mono text-xs tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-400">POWER</div>
                    <div className="text-sky-300 font-semibold">{b.horsepower} hp</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">TORQUE</div>
                    <div className="text-slate-100">{b.torqueLbFt.toFixed(1)} lb-ft</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">COMP</div>
                    <div className="text-slate-100">{b.compressionRatio.toFixed(2)}:1</div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between mt-4 pt-3 border-t border-[#1e2a3a] font-mono text-xs">
                <button
                  type="button"
                  onClick={() => onLoadBuild(b)}
                  className="px-3 py-1 bg-sky-500/15 border border-sky-500/50 text-sky-300 hover:bg-sky-500/25 rounded-sm cursor-pointer"
                >
                  Load Build
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteBuild(b.id)}
                  aria-label={`Delete ${b.name}`}
                  className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
