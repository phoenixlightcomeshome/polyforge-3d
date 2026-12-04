import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { DRIVETRAIN_PATTERNS } from '../../data/sbc350Data';

export function DrivetrainTab() {
  const [filterMode, setFilterMode] = useState<'ALL' | 'FLAGGED' | string>('ALL');

  const classes = Array.from(new Set(DRIVETRAIN_PATTERNS.map((p) => p.vehicleClass)));
  const flaggedCount = DRIVETRAIN_PATTERNS.filter((p) => p.overRatedTorque).length;

  const visibleRows = DRIVETRAIN_PATTERNS.filter((row) => {
    if (filterMode === 'ALL') return true;
    if (filterMode === 'FLAGGED') return row.overRatedTorque;
    return row.vehicleClass === filterMode;
  });

  return (
    <div className="space-y-4">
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
