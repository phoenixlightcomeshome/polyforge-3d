import { useMemo, useState } from 'react';
import { AlertTriangle, Download, Lock, ShieldCheck } from 'lucide-react';
import { MFG_MATRIX_PARTS } from '../../data/sbc350Data';
import {
  auditEngineVerification,
  computeManufacturingStandardsForEngine,
  ParametricEngineSpec,
  resolveParametricEngine,
} from '../../data/parametricEngines';
import {
  auditPartKnowledgeVerification,
  AutoPartKnowledgeItem,
} from '../../data/autoPartsKnowledge';
import { generatePartsBomCsv, triggerTextFileDownload } from '../../utils/exportGenerators';
import { generateShopBuildPacket } from '../../capabilities/draftingEngine';
import { PreviewPartModel, RealisticPartViewport } from '../three/RealisticPartViewport';

const MFG_MODEL_MAP: Record<string, PreviewPartModel> = {
  'mfg-1': 'gasket-mls',
  'mfg-2': 'blower-manifold',
  'mfg-3': 'orange-block',
};

interface MfgMatrixTabProps {
  loadedEngineSpec?: ParametricEngineSpec;
  loadedAutoPart?: AutoPartKnowledgeItem | null;
}

export function MfgMatrixTab({
  loadedEngineSpec,
  loadedAutoPart = null,
}: MfgMatrixTabProps) {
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
  const mfgStandards = useMemo(
    () => computeManufacturingStandardsForEngine(effectiveEngine),
    [effectiveEngine],
  );
  const releaseAllowed =
    engineAudit.canReleaseForShop && (partAudit ? partAudit.canReleaseForShop : true);

  const [selectedMfgId, setSelectedMfgId] = useState<string>('mfg-1');
  const [confirmGateOpen, setConfirmGateOpen] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const totalCost = MFG_MATRIX_PARTS.reduce((sum, part) => sum + part.unitCost, 0);
  const selectedPart = MFG_MATRIX_PARTS.find((p) => p.id === selectedMfgId) ?? MFG_MATRIX_PARTS[0];

  const handleExportMfgPacket = () => {
    if (!releaseAllowed) return;
    const csv = generatePartsBomCsv(
      MFG_MATRIX_PARTS.map((p) => ({
        partNumber: p.partNumber,
        name: p.partName,
        material: p.material,
        qty: 1,
        massLbs: 15,
        threadPitch: p.process,
        torqueFtLb: p.unitCost,
        clearanceSpec: `${p.leadTime} · ${mfgStandards.cylinderBoreToleranceIn}`,
        provenance: p.partNumber.startsWith('QF-') ? "CONCEPT / NEEDING RAY'S MEASUREMENT" : 'SOURCED',
      })),
    );
    triggerTextFileDownload(
      `${effectiveEngine.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-mfg-routing-packet.csv`,
      csv,
      'text/csv',
    );
    setConfirmGateOpen(false);
    setExportNotice(`Exported Mfg Routing Packet (.csv) for ${effectiveEngine.name}.`);
  };

  const handleExportShopCutHtmlPacket = () => {
    if (!releaseAllowed) {
      setConfirmGateOpen(true);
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
    setConfirmGateOpen(false);
    setExportNotice(`Exported Full Shop Build Packet (.html) for ${effectiveEngine.name}.`);
  };

  return (
    <div className="space-y-4">
      {/* Parametric Release-for-Shop Verification Status */}
      <div
        data-testid="mfg-release-audit-banner"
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
            <strong>SHOP RELEASE &amp; STANDARDS AUDIT ({effectiveEngine.name}):</strong>{' '}
            {engineAudit.summary} · {mfgStandards.cylinderBoreToleranceIn}
            {partAudit && !partAudit.canReleaseForShop
              ? ` · Part UNMAPPED: ${partAudit.unmappedSpecs.map((u) => u.label).join(', ')}`
              : ''}
          </span>
        </div>
        <span className="text-[10px] font-bold">
          {releaseAllowed ? 'CAM & RELEASE ELIGIBLE' : 'HARD BLOCKED (UNVERIFIED)'}
        </span>
      </div>

      {/* Top Manufacturing Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="border border-[#243244] bg-[#0e151f] rounded-md p-4">
          <div className="font-mono text-[10px] text-slate-400">ROUTED PART PACKAGES</div>
          <div className="font-mono text-xl font-bold text-slate-100 mt-1 tabular-nums">
            {MFG_MATRIX_PARTS.length} ROUTED PARTS
          </div>
          <div className="font-mono text-xs text-slate-400 mt-1">
            {effectiveEngine.fitToleranceStandard}
          </div>
        </div>

        <div className="border border-[#243244] bg-[#0e151f] rounded-md p-4">
          <div className="font-mono text-[10px] text-slate-400">ROUTING TOPOLOGY</div>
          <div className="font-mono text-xl font-bold text-sky-300 mt-1">
            PROCESS MIX 2
          </div>
          <div className="font-mono text-xs text-slate-400 mt-1">
            {mfgStandards.deckFlatnessGdt}
          </div>
        </div>

        <div className="border border-sky-500/40 bg-[#0d1824] rounded-md p-4">
          <div className="font-mono text-[10px] text-sky-300">ROLLUP ESTIMATE (CONCEPT)</div>
          <div className="font-mono text-xl font-bold text-slate-100 mt-1 tabular-nums">
            TOTAL COST ${totalCost.toLocaleString()}
          </div>
          <div className="font-mono text-xs text-slate-400 mt-1">
            $1,350 + $3,000 + $8,400 prototype batch
          </div>
        </div>
      </div>

      {/* Pre-Export Warning Gate Banner */}
      {confirmGateOpen && (
        <div
          data-testid="mfg-export-warning-gate"
          className="border border-rose-500/60 bg-rose-950/35 rounded-md p-3.5 font-mono text-xs flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-0.5">
            <div className="text-rose-200 font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              {releaseAllowed
                ? 'PRE-EXPORT MANUFACTURING STANDARDS CONFIRMATION'
                : 'RELEASE FOR SHOP / CAM BLOCKED — UNVERIFIED DIMENSIONS'}
            </div>
            <div className="text-[11px] text-rose-100/90">
              {releaseAllowed
                ? 'Active engine and part specs are SOURCED/DERIVED. Prototype QF-* tooling entries remain tagged CONCEPT.'
                : `No Release-for-Shop or CAM packet export while any dimension is unverified: ${[
                    ...engineAudit.unmappedFields.map((u) => `${u.label} (${u.status})`),
                    ...(partAudit ? partAudit.unmappedSpecs.map((u) => `${u.label} (${u.status})`) : []),
                  ].join(', ')}`}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="mfg-confirm-export-btn"
              disabled={!releaseAllowed}
              onClick={handleExportMfgPacket}
              className={`px-3 py-1.5 font-bold rounded-sm ${
                releaseAllowed
                  ? 'bg-amber-400 text-slate-950 cursor-pointer'
                  : 'bg-[#1a2230] text-slate-500 border border-[#2a3648] cursor-not-allowed'
              }`}
            >
              {releaseAllowed ? 'Download Routing CSV' : 'Blocked (UNMAPPED Specs)'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmGateOpen(false)}
              className="px-3 py-1.5 border border-[#2a3b50] text-slate-300 rounded-sm cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-4">
        {/* MFG Matrix Table */}
        <section className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#243244] bg-[#101721]">
            <h2 className="font-mono text-xs font-semibold tracking-wider text-slate-100">
              MANUFACTURING ROUTING MATRIX
            </h2>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-sky-300">PROCESS MIX 2 · CONCEPT</span>
              <button
                type="button"
                data-testid="mfg-export-packet-btn"
                onClick={() => setConfirmGateOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 font-mono text-[11px] bg-sky-500/15 border border-sky-500/50 text-sky-300 hover:bg-sky-500/25 rounded-sm cursor-pointer"
              >
                <Download className="w-3 h-3" /> Export Routing CSV
              </button>
              <button
                type="button"
                data-testid="mfg-export-build-packet-btn"
                onClick={handleExportShopCutHtmlPacket}
                className={`inline-flex items-center gap-1 px-2.5 py-1 font-mono text-[11px] border rounded-sm cursor-pointer ${
                  releaseAllowed
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/25'
                    : 'bg-[#151c26] border-rose-500/50 text-rose-300 hover:bg-rose-950/30'
                }`}
              >
                <Download className="w-3 h-3" />
                {releaseAllowed ? 'Shop Build Packet (.html)' : 'Packet (UNMAPPED)'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#243244] bg-[#111925] font-mono text-[11px] text-slate-400">
                  <th className="py-3 px-4 font-semibold">PART NO.</th>
                  <th className="py-3 px-4 font-semibold">ROUTED PART</th>
                  <th className="py-3 px-4 font-semibold">PROCESS</th>
                  <th className="py-3 px-4 font-semibold">PROVENANCE</th>
                  <th className="py-3 px-4 font-semibold">LEAD TIME</th>
                  <th className="py-3 px-4 font-semibold text-right">UNIT COST</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b2736] text-xs">
                {MFG_MATRIX_PARTS.map((part) => {
                  const isSelected = part.id === selectedMfgId;
                  return (
                    <tr
                      key={part.id}
                      onClick={() => setSelectedMfgId(part.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-sky-500/15' : 'hover:bg-[#101823]'
                      }`}
                    >
                      <td className="py-3.5 px-4 font-mono text-sky-300 whitespace-nowrap">
                        {part.partNumber}
                        {part.partNumber.startsWith('QF-') && (
                          <div className="text-[10px] text-amber-300">(placeholder)</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-100">
                        {part.partName}
                        <div className="font-mono text-[10px] font-normal text-slate-400">
                          {part.material} · {part.vendorClass}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-200">{part.process}</td>
                      <td className="py-3.5 px-4 font-mono text-[10px]">
                        <span className="px-1.5 py-0.5 border border-amber-500/40 bg-amber-950/30 text-amber-300 rounded-sm whitespace-nowrap">
                          {part.partNumber.startsWith('QF-') ? "CONCEPT / NEEDS MEASURE" : 'CONCEPT ESTIMATE'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-amber-300 tabular-nums whitespace-nowrap">
                        {part.leadTime}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-right font-semibold text-slate-100 tabular-nums whitespace-nowrap">
                        ${part.unitCost.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#2a3b50] bg-[#101824] font-mono text-xs">
                  <td colSpan={4} className="py-3 px-4 text-slate-400">
                    PROCESS MIX 2 · ALL LEAD TIMES 3–5 WK · CONCEPT BUDGET
                  </td>
                  <td className="py-3 px-4 text-right font-semibold text-sky-300">TOTAL COST</td>
                  <td className="py-3 px-4 text-right font-bold text-slate-100 tabular-nums">
                    ${totalCost.toLocaleString()}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          {exportNotice && (
            <div className="px-4 py-2 border-t border-[#1c2838] font-mono text-[11px] text-emerald-300">
              {exportNotice}
            </div>
          )}
        </section>

        {/* Realistic PBR Preview of Selected Manufacturing Part */}
        <section className="border border-[#243244] bg-[#0e151f] rounded-md p-3.5 flex flex-col gap-2.5 font-mono text-xs">
          <div className="flex items-center justify-between">
            <span className="text-sky-300 font-semibold">ROUTED PART PBR PREVIEW</span>
            <span className="text-[10px] text-amber-300">CONCEPT</span>
          </div>
          <RealisticPartViewport
            model={MFG_MODEL_MAP[selectedPart.id] ?? 'gasket-mls'}
            heightClass="h-[220px]"
          />
          <div className="text-[11px] text-slate-200 font-semibold">{selectedPart.partName}</div>
          <div className="text-[10px] text-slate-400">
            Click any row to inspect geometry in studio PBR.
          </div>
        </section>
      </div>
    </div>
  );
}
