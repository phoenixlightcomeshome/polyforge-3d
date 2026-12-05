import { useMemo, useState } from 'react';
import { AlertTriangle, Download, Lock, ShieldCheck } from 'lucide-react';
import { DRAWINGS_BOM, DRAWINGS_REGISTER, TabId } from '../../data/sbc350Data';
import {
  auditEngineVerification,
  ParametricEngineSpec,
  resolveParametricEngine,
} from '../../data/parametricEngines';
import {
  auditPartKnowledgeVerification,
  AutoPartKnowledgeItem,
} from '../../data/autoPartsKnowledge';
import { generatePartsBomCsv, triggerTextFileDownload } from '../../utils/exportGenerators';
import { generateShopBuildPacket } from '../../capabilities/draftingEngine';

interface DrawingsTabProps {
  loadedEngineSpec?: ParametricEngineSpec;
  loadedAutoPart?: AutoPartKnowledgeItem | null;
  onOpenSheet: (tab: TabId) => void;
  onOpenDrawingRoom: (sheetNo: string) => void;
}

export function DrawingsTab({
  loadedEngineSpec,
  loadedAutoPart = null,
  onOpenSheet,
  onOpenDrawingRoom,
}: DrawingsTabProps) {
  const effectiveEngine = useMemo(
    () => loadedEngineSpec ?? resolveParametricEngine('SBC 350'),
    [loadedEngineSpec],
  );
  const engineAudit = useMemo(
    () => auditEngineVerification(effectiveEngine),
    [effectiveEngine],
  );
  const partAudit = useMemo(
    () => (loadedAutoPart ? auditPartKnowledgeVerification(loadedAutoPart) : null),
    [loadedAutoPart],
  );
  const releaseAllowed =
    engineAudit.canReleaseForShop && (partAudit ? partAudit.canReleaseForShop : true);

  const [confirmExportOpen, setConfirmExportOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const totalBomWeight = DRAWINGS_BOM.reduce(
    (sum, item) => sum + item.qty * item.unitWeightLbs,
    0,
  );

  const handleExportBom = () => {
    if (!releaseAllowed) return;
    const csv = generatePartsBomCsv(
      DRAWINGS_BOM.map((b) => ({
        partNumber: b.partNumber,
        name: b.description,
        material: b.material,
        qty: b.qty,
        massLbs: b.unitWeightLbs,
        threadPitch: `DWG ${b.drawingRef}`,
        torqueFtLb: 0,
        clearanceSpec: `Active Engine: ${effectiveEngine.name}`,
        provenance: b.partNumber.startsWith('QF-') ? "CONCEPT / NEEDING RAY'S MEASUREMENT" : 'SOURCED',
      })),
    );
    triggerTextFileDownload(
      `${effectiveEngine.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-drawings-bom.csv`,
      csv,
      'text/csv',
    );
    setConfirmExportOpen(false);
    setExportStatus(`Exported Drawings BOM (.csv) for ${effectiveEngine.name}.`);
  };

  const handleExportBuildPacket = () => {
    if (!releaseAllowed) {
      setConfirmExportOpen(true);
      return;
    }
    const packet = generateShopBuildPacket({
      engine: effectiveEngine,
      autoPart: loadedAutoPart,
      units: 'in',
      revision: 'REV B',
    });
    triggerTextFileDownload(
      `${effectiveEngine.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-shop-build-packet.html`,
      packet.htmlDocument,
      'text/html',
    );
    setConfirmExportOpen(false);
    setExportStatus(`Exported Shop Build Packet (.html) — BOM + ASME Y14.5M-2018 3-View + GD&T for ${effectiveEngine.name}.`);
  };

  return (
    <div className="space-y-5">
      {/* Parametric Release-for-Shop Verification Status */}
      <div
        data-testid="drawings-release-audit-banner"
        className={`border rounded-md p-3 font-mono text-xs flex flex-wrap items-center justify-between gap-2 ${
          releaseAllowed
            ? 'border-emerald-500/45 bg-emerald-950/20 text-emerald-200'
            : 'border-rose-500/60 bg-rose-950/30 text-rose-200'
        }`}
      >
        <div className="flex items-center gap-2">
          {releaseAllowed ? (
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <Lock className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>
            <strong>RELEASE-FOR-SHOP GATE ({effectiveEngine.name}):</strong>{' '}
            {engineAudit.summary}
            {partAudit && !partAudit.canReleaseForShop
              ? ` · Part UNMAPPED: ${partAudit.unmappedSpecs.map((u) => u.label).join(', ')}`
              : ''}
          </span>
        </div>
        <span className="text-[10px] font-bold">
          {releaseAllowed ? 'VERIFIED / RELEASE ELIGIBLE' : 'HARD BLOCKED (UNVERIFIED)'}
        </span>
      </div>

      {confirmExportOpen && (
        <div
          data-testid="drawings-export-warning-gate"
          className="border border-rose-500/60 bg-rose-950/35 rounded-md p-3.5 font-mono text-xs flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-0.5">
            <div className="text-rose-200 font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              {releaseAllowed
                ? 'PRE-EXPORT DRAWING VERIFICATION'
                : 'RELEASE FOR SHOP BLOCKED — UNVERIFIED / UNMAPPED DIMENSIONS'}
            </div>
            <div className="text-[11px] text-rose-100/90">
              {releaseAllowed
                ? 'Active parametric engine and part dimensions verified. Note: QF-* prototype rows remain marked CONCEPT in CSV.'
                : `No CAM or Release-for-Shop while any dimension is UNMAPPED or unverified: ${[
                    ...engineAudit.unmappedFields.map((u) => `${u.label} (${u.status})`),
                    ...(partAudit ? partAudit.unmappedSpecs.map((u) => `${u.label} (${u.status})`) : []),
                  ].join(', ')}`}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!releaseAllowed}
              onClick={handleExportBom}
              className={`px-3 py-1.5 font-bold rounded-sm ${
                releaseAllowed
                  ? 'bg-amber-400 text-slate-950 cursor-pointer'
                  : 'bg-[#1a2230] text-slate-500 border border-[#2a3648] cursor-not-allowed'
              }`}
            >
              {releaseAllowed ? 'Download BOM CSV' : 'Blocked (Verify Dimensions First)'}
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
              {effectiveEngine.name} · Rev A · Issued 2026-12-03 · Click any sheet row to open in Drawing Room (QF-* numbers are CONCEPT placeholders)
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
              data-testid="drawings-export-build-packet-btn"
              onClick={handleExportBuildPacket}
              className={`inline-flex items-center gap-1 px-3 py-1.5 font-mono text-xs rounded-sm border whitespace-nowrap shrink-0 cursor-pointer ${
                releaseAllowed
                  ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-[#151c26] border-rose-500/50 text-rose-300 hover:bg-rose-950/30'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              {releaseAllowed ? 'Build Packet (.html)' : 'Build Packet (UNMAPPED Locked)'}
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
