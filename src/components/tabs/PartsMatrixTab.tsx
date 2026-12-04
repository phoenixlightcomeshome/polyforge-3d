import { useState } from 'react';
import { AlertTriangle, Box } from 'lucide-react';
import {
  MANIFOLD_FIT_DATA,
  PARTS_MATRIX_ROWS,
  ProvenanceTag,
} from '../../data/sbc350Data';
import { PreviewPartModel, RealisticPartViewport } from '../three/RealisticPartViewport';

interface PartsMatrixTabProps {
  onJumpToBenchPart?: (partId: string) => void;
}

const PREVIEW_OPTIONS: Array<{ id: PreviewPartModel; label: string; benchPartId: string }> = [
  { id: 'blower-manifold', label: 'Weiand 6-71 (#7136)', benchPartId: 'intake' },
  { id: 'camless-head', label: 'Performer 60909 Camless Head', benchPartId: 'camless-heads' },
  { id: 'gasket-mls', label: 'SBC Head Gasket (QF-* placeholder)', benchPartId: 'block' },
  { id: 'intake-gasket', label: 'Intake Gasket (#7201 / #1256)', benchPartId: 'intake' },
  { id: 'cylinder-bore', label: 'Cylinder Bore Gauge', benchPartId: 'block' },
];

function ProvenanceBadge({ tag }: { tag: ProvenanceTag }) {
  const cls =
    tag === 'SOURCED'
      ? 'text-emerald-300 border-emerald-500/40 bg-emerald-950/30'
      : tag === 'DERIVED'
        ? 'text-sky-300 border-sky-500/40 bg-sky-950/30'
        : tag === 'CONCEPT'
          ? 'text-amber-300 border-amber-500/40 bg-amber-950/30'
          : 'text-rose-300 border-rose-500/40 bg-rose-950/30';
  return (
    <span className={`inline-block font-mono text-[10px] px-1.5 py-0.5 border rounded-sm whitespace-nowrap ${cls}`}>
      {tag}
    </span>
  );
}

export function PartsMatrixTab({ onJumpToBenchPart }: PartsMatrixTabProps) {
  const [previewModel, setPreviewModel] = useState<PreviewPartModel>('blower-manifold');
  const activeOption =
    PREVIEW_OPTIONS.find((opt) => opt.id === previewModel) ?? PREVIEW_OPTIONS[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#243244] bg-[#0e151f] rounded-md px-4 py-3">
        <div>
          <h2 className="font-mono text-xs font-semibold tracking-wider text-sky-300">
            PARTS VERIFICATION MATRIX — SBC 350 REV B
          </h2>
          <p className="font-mono text-[11px] text-slate-400 mt-0.5">
            3 tracked assembly interfaces · QF-* part numbers are CONCEPT placeholders, not buyable OEM numbers
          </p>
        </div>
        <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
          <span className="text-emerald-400">1 VERIFIED</span>
          <span className="text-amber-400">1 PROVISIONAL</span>
          <span className="text-rose-400">1 MEASUREMENT NEEDED</span>
        </div>
      </div>

      {/* Top Split: Tracked 3 Parts Table + Live PBR Part Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4">
        <div className="border border-[#243244] bg-[#0b1017] rounded-md overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#243244] bg-[#111925] font-mono text-[11px] text-slate-400">
                <th className="py-3 px-4 font-semibold">PART NO.</th>
                <th className="py-3 px-4 font-semibold">PART / FEATURE</th>
                <th className="py-3 px-4 font-semibold">PROVENANCE</th>
                <th className="py-3 px-4 font-semibold">DATUM REF</th>
                <th className="py-3 px-4 font-semibold">SPECIFICATION</th>
                <th className="py-3 px-4 font-semibold">STATUS</th>
                <th className="py-3 px-4 font-semibold">ENGINEERING NOTE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1c2838] text-xs">
              {PARTS_MATRIX_ROWS.map((row) => (
                <tr key={row.partNumber} className="hover:bg-[#101823]">
                  <td className="py-3.5 px-4 font-mono text-sky-300 whitespace-nowrap">
                    {row.partNumber}
                    <div className="text-[10px] text-slate-500">(placeholder)</div>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-100 whitespace-nowrap">
                    {row.name}
                    <div className="text-[10px] font-normal text-slate-400">{row.material}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <ProvenanceBadge
                      tag={
                        row.status === 'MEASUREMENT NEEDED'
                          ? "NEEDING RAY'S MEASUREMENT"
                          : 'CONCEPT'
                      }
                    />
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-300">{row.datumRef}</td>
                  <td className="py-3.5 px-4 font-mono text-slate-200 tabular-nums">
                    {row.dimensionSpec}
                  </td>
                  <td className="py-3.5 px-4 font-mono font-semibold whitespace-nowrap">
                    <span
                      className={
                        row.status === 'VERIFIED'
                          ? 'text-emerald-400'
                          : row.status === 'PROVISIONAL'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                      }
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-300">{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Realistic PBR Part Preview Inspector */}
        <section className="border border-[#243244] bg-[#0e151f] rounded-md p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-semibold text-sky-300">
              PBR PART INSPECTOR
            </span>
            {onJumpToBenchPart && (
              <button
                type="button"
                onClick={() => onJumpToBenchPart(activeOption.benchPartId)}
                className="inline-flex items-center gap-1 font-mono text-[11px] px-2 py-1 border border-sky-500/50 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 rounded-sm cursor-pointer"
              >
                <Box className="w-3 h-3" />
                View in 3D Bench
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            {PREVIEW_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreviewModel(opt.id)}
                className={`px-2 py-1 font-mono text-[10px] border rounded-sm cursor-pointer ${
                  previewModel === opt.id
                    ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                    : 'bg-[#0b1017] border-[#243244] text-slate-300 hover:border-slate-500'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <RealisticPartViewport model={previewModel} heightClass="h-[220px]" />
        </section>
      </div>

      {/* MANIFOLD FIT SECTION (SOURCED / DERIVED / NEEDING RAY'S MEASUREMENT) */}
      <section
        data-testid="manifold-fit-section"
        className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#243244] bg-[#101721]">
          <div>
            <h2 className="font-mono text-xs font-semibold tracking-wider text-emerald-300">
              {MANIFOLD_FIT_DATA.title}
            </h2>
            <p className="font-mono text-[11px] text-slate-400 mt-0.5">
              {MANIFOLD_FIT_DATA.staleApexNote}
            </p>
          </div>
          <ProvenanceBadge tag="SOURCED" />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#243244] bg-[#111925] font-mono text-[11px] text-slate-400">
                <th className="py-2.5 px-4 font-semibold">COMPONENT / GEOMETRY</th>
                <th className="py-2.5 px-4 font-semibold">PART NO.</th>
                <th className="py-2.5 px-4 font-semibold">PROVENANCE</th>
                <th className="py-2.5 px-4 font-semibold">VERIFIED / DERIVED SPEC</th>
                <th className="py-2.5 px-4 font-semibold">FITMENT NOTE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1c2838] text-xs">
              {MANIFOLD_FIT_DATA.sourcedEntries.map((entry) => (
                <tr key={entry.id} className="hover:bg-[#101823]">
                  <td className="py-2.5 px-4 font-semibold text-slate-100 whitespace-nowrap">
                    {entry.item}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-sky-300 whitespace-nowrap">
                    {entry.partNumber}
                  </td>
                  <td className="py-2.5 px-4">
                    <ProvenanceBadge tag={entry.provenance} />
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-100 tabular-nums">
                    {entry.spec}
                  </td>
                  <td className="py-2.5 px-4 text-slate-300">{entry.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Unmeasured Gaps Flagged NEEDING RAY'S MEASUREMENT */}
        <div className="p-4 border-t border-[#243244] bg-[#0e141c] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
            <span className="inline-flex items-center gap-1.5 text-rose-300 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              MANIFOLD &amp; PORT GAPS — NEEDING RAY&apos;S MEASUREMENT
            </span>
            <span className="text-[11px] text-rose-300">
              Port spacing NOT FOUND — do NOT derive it from bore spacing (4.400&quot;)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 font-mono text-xs">
            {MANIFOLD_FIT_DATA.measurementGaps.map((gap) => (
              <div
                key={gap.id}
                className="border border-rose-500/40 bg-[#140e12] p-3 rounded-sm space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-100 font-semibold">{gap.feature}</span>
                  <ProvenanceBadge tag={gap.provenance} />
                </div>
                <div className="text-rose-300 font-semibold">{gap.currentDisplay}</div>
                <div className="font-sans text-[11px] text-slate-300">{gap.warning}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
