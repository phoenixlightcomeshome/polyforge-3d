import { useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import { DRAWINGS_BOM, DRAWINGS_REGISTER, TabId } from '../../data/sbc350Data';
import { generatePartsBomCsv, triggerTextFileDownload } from '../../utils/exportGenerators';

interface DrawingsTabProps {
  onOpenSheet: (tab: TabId) => void;
  onOpenDrawingRoom: (sheetNo: string) => void;
}

export function DrawingsTab({ onOpenSheet, onOpenDrawingRoom }: DrawingsTabProps) {
  const [confirmExportOpen, setConfirmExportOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const totalBomWeight = DRAWINGS_BOM.reduce(
    (sum, item) => sum + item.qty * item.unitWeightLbs,
    0,
  );

  const handleExportBom = () => {
    const csv = generatePartsBomCsv(
      DRAWINGS_BOM.map((b) => ({
        partNumber: b.partNumber,
        name: b.description,
        material: b.material,
        qty: b.qty,
        massLbs: b.unitWeightLbs,
        threadPitch: `DWG ${b.drawingRef}`,
        torqueFtLb: 0,
        clearanceSpec: 'Verify uncalibrated / provisional sheets before shop release',
        provenance: b.partNumber.startsWith('QF-') ? "CONCEPT / NEEDING RAY'S MEASUREMENT" : 'SOURCED',
      })),
    );
    triggerTextFileDownload('sbc350-drawings-bom.csv', csv, 'text/csv');
    setConfirmExportOpen(false);
    setExportStatus('Exported Drawings BOM (.csv) with provenance & unmeasured sheet warnings.');
  };

  return (
    <div className="space-y-5">
      {confirmExportOpen && (
        <div
          data-testid="drawings-export-warning-gate"
          className="border border-rose-500/60 bg-rose-950/35 rounded-md p-3.5 font-mono text-xs flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-0.5">
            <div className="text-rose-200 font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              PRE-EXPORT DRAWING VERIFICATION WARNING
            </div>
            <div className="text-[11px] text-rose-100/90">
              Several sheets carry PROVISIONAL / MEASUREMENT NEEDED / QF-* placeholder geometry (head bolt pattern, Weiand #7136 0.0508&quot; stack delta, photo-estimated spans). Verify calipers before cutting steel.
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportBom}
              className="px-3 py-1.5 bg-amber-400 text-slate-950 font-bold rounded-sm cursor-pointer"
            >
              Acknowledge &amp; Download BOM
            </button>
            <button
              type="button"
              onClick={() => setConfirmExportOpen(false)}
              className="px-3 py-1.5 border border-[#2a3b50] text-slate-300 rounded-sm cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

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
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmExportOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-mono text-xs bg-[#0b1017] border border-amber-500/50 text-amber-300 hover:bg-amber-500/15 rounded-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" /> Export BOM CSV
            </button>
            <button
              type="button"
              data-testid="open-drawing-room-iso-btn"
              onClick={() => onOpenDrawingRoom('SHT-01')}
              className="px-3 py-1.5 font-mono text-xs bg-emerald-500/15 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/25 rounded-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              Drawing Room (ISO 128 &amp; Future Draw)
            </button>
            <button
              type="button"
              onClick={() => onOpenSheet('drawing-sheet')}
              className="px-3 py-1.5 font-mono text-xs bg-sky-500/15 border border-sky-500/50 text-sky-300 hover:bg-sky-500/25 rounded-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              Open Active Sheet (SHT-01)
            </button>
          </div>
        </div>
        {exportStatus && (
          <div className="px-4 py-1.5 border-b border-[#1c2838] font-mono text-[11px] text-emerald-300">
            {exportStatus}
          </div>
        )}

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
