import { useMemo, useRef, useState } from 'react';
import { Download, FolderOpen, GitCompare, Plus, Save, Trash2, Upload } from 'lucide-react';
import { TuneParams } from '../../data/sbc350Data';
import { ParametricEngineSpec } from '../../data/parametricEngines';
import { computeBuildClearanceDiff } from '../../capabilities/cadKernel';
import { compareBuildSnapshots } from '../../utils/engineSimulation';
import { triggerTextFileDownload } from '../../utils/exportGenerators';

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
  loadedEngineSpec?: ParametricEngineSpec;
  onCreateBuild: (name: string) => void;
  onQuickSaveBuild: () => void;
  onLoadBuild: (build: SavedBuildRecord) => void;
  onDeleteBuild: (id: string) => void;
  onImportBuilds?: (records: SavedBuildRecord[]) => void;
}

export function BuildsLibraryView({
  builds,
  currentSpec,
  appliedUpgradeIds,
  loadedEngineSpec,
  onCreateBuild,
  onQuickSaveBuild,
  onLoadBuild,
  onDeleteBuild,
  onImportBuilds,
}: BuildsLibraryViewProps) {
  const [creating, setCreating] = useState(false);
  const [buildName, setBuildName] = useState('SBC 350 Rev B Snapshot');
  const [importStatus, setImportStatus] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const liveActiveRecord: SavedBuildRecord = useMemo(
    () => ({
      id: '__active__',
      name: `Active Workbench (${appliedUpgradeIds.length} mods)`,
      createdAt: 'LIVE',
      horsepower: currentSpec.horsepower,
      torqueLbFt: currentSpec.torqueLbFt,
      compressionRatio: currentSpec.compressionRatio,
      upgradeIds: appliedUpgradeIds,
    }),
    [appliedUpgradeIds, currentSpec],
  );

  const rayBaselineBranch: SavedBuildRecord = useMemo(
    () => ({
      id: '__rev_b_stock__',
      name: 'Rev B Stock Baseline (0 mods)',
      createdAt: 'BASELINE',
      horsepower: 275,
      torqueLbFt: 325.4,
      compressionRatio: 9.99,
      upgradeIds: [],
    }),
    [],
  );

  const comparePool = useMemo(() => {
    const list: SavedBuildRecord[] = [...builds, liveActiveRecord, rayBaselineBranch];
    return list;
  }, [builds, liveActiveRecord, rayBaselineBranch]);

  const [compareIdA, setCompareIdA] = useState<string>('__rev_b_stock__');
  const [compareIdB, setCompareIdB] = useState<string>('__active__');

  const resolvedA =
    comparePool.find((b) => b.id === compareIdA) ?? builds[1] ?? rayBaselineBranch;
  const resolvedB =
    comparePool.find((b) => b.id === compareIdB) ?? builds[0] ?? liveActiveRecord;

  const comparison = useMemo(
    () => compareBuildSnapshots(resolvedA, resolvedB),
    [resolvedA, resolvedB],
  );
  const clearanceDiff = useMemo(
    () => computeBuildClearanceDiff(resolvedA, resolvedB, loadedEngineSpec),
    [resolvedA, resolvedB, loadedEngineSpec],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = buildName.trim();
    if (!trimmed) return;
    onCreateBuild(trimmed);
    setCreating(false);
    setBuildName(`SBC 350 Rev B Snapshot ${builds.length + 2}`);
  };

  const handleExportJson = () => {
    const payload = {
      schema: 'polyforge.sbc350.builds.v1',
      exportedAt: new Date().toISOString(),
      builds,
    };
    triggerTextFileDownload(
      'polyforge_builds_snapshot.json',
      JSON.stringify(payload, null, 2),
      'application/json',
    );
    setImportStatus(`Exported ${builds.length} build snapshot(s) to polyforge_builds_snapshot.json.`);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? ''));
        const rawList = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.builds)
            ? parsed.builds
            : parsed && typeof parsed === 'object' && typeof parsed.name === 'string'
              ? [parsed]
              : [];

        const valid: SavedBuildRecord[] = (rawList as Partial<SavedBuildRecord>[])
          .filter(
            (item: Partial<SavedBuildRecord>): item is Partial<SavedBuildRecord> =>
              Boolean(item) && typeof item === 'object' && typeof item.name === 'string',
          )
          .map((item: Partial<SavedBuildRecord>, idx: number) => ({
            id: typeof item.id === 'string' && item.id ? item.id : `imp-${Date.now()}-${idx}`,
            name: String(item.name).slice(0, 80),
            createdAt:
              typeof item.createdAt === 'string' && item.createdAt
                ? item.createdAt
                : new Date().toLocaleTimeString(),
            horsepower: Number.isFinite(Number(item.horsepower)) ? Number(item.horsepower) : 275,
            torqueLbFt: Number.isFinite(Number(item.torqueLbFt)) ? Number(item.torqueLbFt) : 325.4,
            compressionRatio: Number.isFinite(Number(item.compressionRatio))
              ? Number(item.compressionRatio)
              : 9.99,
            upgradeIds: Array.isArray(item.upgradeIds)
              ? item.upgradeIds.filter((u: unknown): u is string => typeof u === 'string')
              : [],
            tuneParams: item.tuneParams,
            catalogEngineId: typeof item.catalogEngineId === 'string' ? item.catalogEngineId : undefined,
            catalogTransmissionId:
              typeof item.catalogTransmissionId === 'string' ? item.catalogTransmissionId : undefined,
          }));

        if (valid.length === 0) {
          setImportStatus('Import ignored — no valid build snapshot records found in JSON.');
          return;
        }
        onImportBuilds?.(valid);
        setCompareIdB(valid[0].id);
        setImportStatus(`Imported ${valid.length} build snapshot(s) from ${file.name}.`);
      } catch {
        setImportStatus(`Could not parse JSON snapshot file "${file.name}".`);
      } finally {
        e.target.value = '';
      }
    };
    reader.onerror = () => {
      setImportStatus(`Failed to read snapshot file "${file.name}".`);
      e.target.value = '';
    };
    try {
      reader.readAsText(file);
    } catch {
      setImportStatus(`Could not open snapshot file "${file.name}".`);
      e.target.value = '';
    }
  };

  // Dyno overlay SVG scales
  const maxVal = Math.max(
    450,
    ...comparison.dynoOverlay.map((pt) => Math.max(pt.hpA, pt.tqA, pt.hpB, pt.tqB)),
  );
  const toX = (rpm: number) => 48 + ((rpm - 1500) / Math.max(1000, 6200 - 1500)) * 520;
  const toY = (v: number) => 176 - (v / maxVal) * 146;

  const mkPath = (pick: (p: (typeof comparison.dynoOverlay)[number]) => number) =>
    comparison.dynoOverlay
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.rpm).toFixed(1)} ${toY(pick(p)).toFixed(1)}`)
      .join(' ');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#243244] bg-[#0e151f] rounded-md px-4 py-3">
        <div>
          <h2 className="font-mono text-xs font-semibold tracking-wider text-sky-300">
            BUILDS LIBRARY — SBC 350 PROTOTYPE CONFIGURATIONS &amp; A/B COMPARE
          </h2>
          <p className="font-mono text-[11px] text-slate-400 mt-0.5">
            Persisted in browser localStorage · JSON export/import &amp; side-by-side branch comparison
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            data-testid="builds-import-file-input"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            data-testid="builds-export-json-btn"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-xs bg-[#101721] border border-[#263549] text-slate-200 hover:border-emerald-400/70 hover:text-emerald-300 rounded-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export Builds (.json)
          </button>
          <button
            type="button"
            data-testid="builds-import-json-btn"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-xs bg-[#101721] border border-[#263549] text-slate-200 hover:border-amber-400/70 hover:text-amber-300 rounded-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Snapshot (.json)
          </button>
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

      {importStatus && (
        <div
          data-testid="builds-import-status"
          className="px-3.5 py-2 border border-sky-500/40 bg-[#0d1824] rounded-sm font-mono text-xs text-sky-200"
        >
          {importStatus}
        </div>
      )}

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

      {/* Side-by-Side Branch & Compare (A/B) */}
      <section
        data-testid="builds-compare-section"
        className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-[#243244] bg-[#101721]">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold text-amber-300">
            <GitCompare className="w-4 h-4" />
            BRANCH &amp; COMPARE — SIDE-BY-SIDE BUILD A / B DIFF
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <label className="flex items-center gap-1.5 text-slate-300">
              <span className="text-slate-400">BUILD A:</span>
              <select
                data-testid="compare-select-a"
                value={resolvedA.id}
                onChange={(e) => setCompareIdA(e.target.value)}
                className="bg-[#090d12] border border-[#2a3b50] text-sky-300 px-2 py-1 rounded-sm"
              >
                {comparePool.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <span className="text-slate-500">vs</span>
            <label className="flex items-center gap-1.5 text-slate-300">
              <span className="text-slate-400">BUILD B:</span>
              <select
                data-testid="compare-select-b"
                value={resolvedB.id}
                onChange={(e) => setCompareIdB(e.target.value)}
                className="bg-[#090d12] border border-[#2a3b50] text-amber-300 px-2 py-1 rounded-sm"
              >
                {comparePool.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="p-4 grid grid-cols-1 xl:grid-cols-[440px_1fr] gap-4 items-start">
          {/* Metric Diff Grid */}
          <div className="space-y-3 font-mono text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-2.5 border border-[#243244] bg-[#0e151f] rounded-sm">
                <div className="text-[10px] text-slate-400">DRESSED MASS DELTA</div>
                <div className="text-sm font-bold text-slate-100 tabular-nums mt-0.5">
                  {comparison.massDeltaLbs >= 0 ? `+${comparison.massDeltaLbs}` : comparison.massDeltaLbs} lb
                </div>
                <div className="text-[10px] text-slate-400 tabular-nums">
                  A: {comparison.massA} lb → B: {comparison.massB} lb
                </div>
              </div>
              <div className="p-2.5 border border-[#243244] bg-[#0e151f] rounded-sm">
                <div className="text-[10px] text-slate-400">CG SHIFT ESTIMATE</div>
                <div className="text-sm font-bold text-sky-300 tabular-nums mt-0.5">
                  {comparison.cgShiftIn >= 0 ? `+${comparison.cgShiftIn}` : comparison.cgShiftIn}" bias
                </div>
                <div className="text-[10px] text-slate-400">
                  {comparison.cgShiftIn > 0
                    ? 'Fwd/upward bias (blower mass)'
                    : comparison.cgShiftIn < 0
                      ? 'Lighter front/top end'
                      : 'Neutral longitudinal CG'}
                </div>
              </div>
              <div className="p-2.5 border border-[#243244] bg-[#0e151f] rounded-sm">
                <div className="text-[10px] text-slate-400">PEAK POWER / TORQUE Δ</div>
                <div
                  className={`text-sm font-bold tabular-nums mt-0.5 ${
                    comparison.hpDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {comparison.hpDelta >= 0 ? `+${comparison.hpDelta}` : comparison.hpDelta} hp ·{' '}
                  {comparison.tqDelta >= 0 ? `+${comparison.tqDelta}` : comparison.tqDelta} lb-ft
                </div>
                <div className="text-[10px] text-slate-400 tabular-nums">
                  {comparison.hpA}→{comparison.hpB} hp | {comparison.tqA}→{comparison.tqB} lb-ft
                </div>
              </div>
              <div className="p-2.5 border border-[#243244] bg-[#0e151f] rounded-sm">
                <div className="text-[10px] text-slate-400">TH350 1ST-GEAR TORQUE Δ</div>
                <div className="text-sm font-bold text-amber-300 tabular-nums mt-0.5">
                  {comparison.firstGearTorqueDelta >= 0
                    ? `+${comparison.firstGearTorqueDelta}`
                    : comparison.firstGearTorqueDelta}{' '}
                  lb-ft
                </div>
                <div className="text-[10px] text-slate-400 tabular-nums">
                  CR {comparison.compressionA}:1 → {comparison.compressionB}:1 (
                  {comparison.compressionDelta >= 0
                    ? `+${comparison.compressionDelta}`
                    : comparison.compressionDelta}
                  )
                </div>
              </div>
            </div>

            {/* Clearance Stack-Up Deltas (A → B) */}
            <div
              data-testid="builds-clearance-deltas"
              className="p-2.5 border border-[#243244] bg-[#0e151f] rounded-sm space-y-1.5 text-[10px]"
            >
              <div className="text-sky-300 font-semibold">CLEARANCE DELTAS (A → B · CALCULATED)</div>
              <div className="grid grid-cols-2 gap-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Quench Δ:</span>
                  <span className="text-slate-100">
                    {clearanceDiff.quenchDeltaIn >= 0 ? `+${clearanceDiff.quenchDeltaIn}` : clearanceDiff.quenchDeltaIn}&quot;
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">PTV Δ:</span>
                  <span className={clearanceDiff.reportB.ptvStatus === 'PASS' ? 'text-emerald-300' : 'text-rose-300'}>
                    {clearanceDiff.ptvDeltaIn >= 0 ? `+${clearanceDiff.ptvDeltaIn}` : clearanceDiff.ptvDeltaIn}&quot; ({clearanceDiff.reportB.pistonToValveClearanceIn.toFixed(3)}&quot;)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Rod Sweep Δ:</span>
                  <span className="text-slate-100">
                    {clearanceDiff.rodSweepDeltaIn >= 0 ? `+${clearanceDiff.rodSweepDeltaIn}` : clearanceDiff.rodSweepDeltaIn}&quot;
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Hot Ring Δ:</span>
                  <span className="text-amber-300">
                    {clearanceDiff.hotTopRingGapDeltaIn >= 0 ? `+${clearanceDiff.hotTopRingGapDeltaIn}` : clearanceDiff.hotTopRingGapDeltaIn}&quot;
                  </span>
                </div>
              </div>
            </div>

            <div className="p-2.5 border border-[#1d2939] bg-[#0d131c] rounded-sm space-y-1 text-[10px]">
              <div className="text-slate-300 font-semibold">PROVENANCE DISCLOSURE</div>
              {comparison.provenanceNotes.map((pn) => (
                <div key={pn.metric} className="flex items-center justify-between text-slate-400">
                  <span>{pn.metric}</span>
                  <span className="text-amber-300 uppercase">{pn.provenance}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Dual-Trace Dyno Overlay Chart */}
          <div className="border border-[#243244] bg-[#0e151f] rounded-sm p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] mb-2">
              <span className="text-slate-200 font-semibold">
                DUAL-TRACE DYNO OVERLAY (1,500–6,200 RPM · ILLUSTRATIVE)
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sky-400">-- HP A ({comparison.hpA})</span>
                <span className="text-sky-300 font-semibold">— HP B ({comparison.hpB})</span>
                <span className="text-amber-400">-- TQ A ({comparison.tqA})</span>
                <span className="text-amber-300 font-semibold">— TQ B ({comparison.tqB})</span>
              </div>
            </div>
            <svg
              viewBox="0 0 600 205"
              data-testid="builds-compare-dyno-svg"
              className="w-full h-auto"
            >
              {[150, 300, 450].map((v) => (
                <g key={v}>
                  <line x1="48" y1={toY(v)} x2="568" y2={toY(v)} stroke="#1c2838" strokeWidth="1" />
                  <text
                    x="42"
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
              <line x1="48" y1="176" x2="568" y2="176" stroke="#334155" strokeWidth="1.2" />
              <path
                d={mkPath((p) => p.tqA)}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="1.6"
                strokeDasharray="4 3"
                opacity={0.75}
              />
              <path
                d={mkPath((p) => p.hpA)}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="1.6"
                strokeDasharray="4 3"
                opacity={0.75}
              />
              <path d={mkPath((p) => p.tqB)} fill="none" stroke="#fbbf24" strokeWidth="2.4" />
              <path d={mkPath((p) => p.hpB)} fill="none" stroke="#7dd3fc" strokeWidth="2.4" />

              {[1500, 2500, 3700, 5000, 6200].map((rpm) => (
                <text
                  key={rpm}
                  x={toX(rpm)}
                  y="194"
                  fill="#94a3b8"
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                  textAnchor="middle"
                >
                  {rpm}
                </text>
              ))}
            </svg>
          </div>
        </div>
      </section>

      {builds.length === 0 ? (
        <div className="border border-[#243244] bg-[#0b1017] rounded-md py-12 px-6 flex flex-col items-center justify-center text-center">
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

              <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-[#1e2a3a] font-mono text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onLoadBuild(b)}
                    className="px-2.5 py-1 bg-sky-500/15 border border-sky-500/50 text-sky-300 hover:bg-sky-500/25 rounded-sm cursor-pointer"
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareIdA(b.id)}
                    className={`px-2 py-1 border rounded-sm cursor-pointer text-[10px] ${
                      resolvedA.id === b.id
                        ? 'bg-sky-500 text-slate-950 border-sky-400 font-bold'
                        : 'border-[#263549] text-slate-300 hover:border-sky-400'
                    }`}
                  >
                    Set A
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareIdB(b.id)}
                    className={`px-2 py-1 border rounded-sm cursor-pointer text-[10px] ${
                      resolvedB.id === b.id
                        ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                        : 'border-[#263549] text-slate-300 hover:border-amber-400'
                    }`}
                  >
                    Set B
                  </button>
                </div>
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
