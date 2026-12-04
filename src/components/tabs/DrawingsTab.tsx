import { DRAWINGS_BOM, DRAWINGS_REGISTER, TabId } from '../../data/sbc350Data';

interface DrawingsTabProps {
  onOpenSheet: (tab: TabId) => void;
  onOpenDrawingRoom: (sheetNo: string) => void;
}

export function DrawingsTab({ onOpenSheet, onOpenDrawingRoom }: DrawingsTabProps) {
  const totalBomWeight = DRAWINGS_BOM.reduce(
    (sum, item) => sum + item.qty * item.unitWeightLbs,
    0,
  );

  return (
    <div className="space-y-5">
      {/* Drawing Sheets Register (8 sheets, Rev A, 2026-12-03) */}
      <section className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#243244] bg-[#101721]">
          <div>
            <h2 className="font-mono text-xs font-semibold tracking-wider text-sky-300">
              ENGINEERING DRAWINGS REGISTER (8 SHEETS)
            </h2>
            <p className="font-mono text-[11px] text-slate-400 mt-0.5">
              SBC 350 Rev B Prototype Package · All sheets Rev A · Issued 2026-12-03 · Click any sheet row to open in Drawing Room (QF-* numbers are CONCEPT placeholders)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenSheet('drawing-sheet')}
            className="px-3 py-1.5 font-mono text-xs bg-sky-500/15 border border-sky-500/50 text-sky-300 hover:bg-sky-500/25 rounded-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            Open Active Sheet (SHT-01)
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#243244] bg-[#111925] font-mono text-[11px] text-slate-400">
                <th className="py-2.5 px-4 font-semibold">SHEET</th>
                <th className="py-2.5 px-4 font-semibold">DRAWING TITLE</th>
                <th className="py-2.5 px-4 font-semibold">PART NO.</th>
                <th className="py-2.5 px-4 font-semibold">REV</th>
                <th className="py-2.5 px-4 font-semibold">DATE</th>
                <th className="py-2.5 px-4 font-semibold">SCALE</th>
                <th className="py-2.5 px-4 font-semibold">VERIFICATION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b2736] text-xs font-mono">
              {DRAWINGS_REGISTER.map((sheet) => (
                <tr
                  key={sheet.sheetNo}
                  onClick={() => onOpenDrawingRoom(sheet.sheetNo)}
                  className="hover:bg-[#132030] cursor-pointer transition-colors"
                >
                  <td className="py-2.5 px-4 text-sky-300 whitespace-nowrap underline decoration-sky-500/40">
                    {sheet.sheetNo}
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-100 whitespace-nowrap">
                    {sheet.title}
                  </td>
                  <td className="py-2.5 px-4 text-slate-300 whitespace-nowrap">
                    {sheet.partNumber}
                  </td>
                  <td className="py-2.5 px-4 text-slate-200 whitespace-nowrap">{sheet.rev}</td>
                  <td className="py-2.5 px-4 text-slate-300 tabular-nums whitespace-nowrap">
                    {sheet.date}
                  </td>
                  <td className="py-2.5 px-4 text-slate-300 tabular-nums whitespace-nowrap">
                    {sheet.scale}
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <span
                      className={
                        sheet.status === 'VERIFIED'
                          ? 'text-emerald-400'
                          : sheet.status === 'PROVISIONAL'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                      }
                    >
                      {sheet.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bill of Materials (BOM) Table */}
      <section className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#243244] bg-[#101721]">
          <h3 className="font-mono text-xs font-semibold tracking-wider text-slate-100">
            BILL OF MATERIALS (BOM)
          </h3>
          <span className="font-mono text-xs text-slate-300 tabular-nums">
            SUBASSEMBLY MASS: {totalBomWeight.toFixed(2)} lbs
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#243244] bg-[#111925] font-mono text-[11px] text-slate-400">
                <th className="py-2.5 px-4 font-semibold">ITEM</th>
                <th className="py-2.5 px-4 font-semibold">PART NO.</th>
                <th className="py-2.5 px-4 font-semibold">DESCRIPTION</th>
                <th className="py-2.5 px-4 font-semibold">MATERIAL</th>
                <th className="py-2.5 px-4 font-semibold text-right">QTY</th>
                <th className="py-2.5 px-4 font-semibold text-right">UNIT WT (LBS)</th>
                <th className="py-2.5 px-4 font-semibold text-right">EXT WT (LBS)</th>
                <th className="py-2.5 px-4 font-semibold">DWG REF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b2736] text-xs">
              {DRAWINGS_BOM.map((row) => (
                <tr key={row.item} className="hover:bg-[#101823]">
                  <td className="py-2.5 px-4 font-mono text-slate-400 tabular-nums">{row.item}</td>
                  <td className="py-2.5 px-4 font-mono text-sky-300 whitespace-nowrap">
                    {row.partNumber}
                  </td>
                  <td className="py-2.5 px-4 text-slate-100">{row.description}</td>
                  <td className="py-2.5 px-4 text-slate-300">{row.material}</td>
                  <td className="py-2.5 px-4 font-mono text-right text-slate-200 tabular-nums">
                    {row.qty}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-right text-slate-300 tabular-nums">
                    {row.unitWeightLbs.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-right text-slate-100 font-semibold tabular-nums">
                    {(row.qty * row.unitWeightLbs).toFixed(2)}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-400">{row.drawingRef}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
