import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Download,
  GitBranch,
  Sliders,
  Wrench,
} from 'lucide-react';
import {
  ACTIVE_ENGINE_BASELINE,
  ENGINE_PARTS,
  MANIFOLD_FIT_DATA,
  PARTS_MATRIX_ROWS,
  ProvenanceTag,
  RAYS_VERIFIED_BASELINE,
} from '../../data/sbc350Data';
import {
  ENGINE_RELATIONSHIPS,
  evaluateToleranceStackAndRingGap,
  validatePartsRelationships,
} from '../../utils/engineSimulation';
import {
  generateBracketSvgProfile,
  generateGasketAsciiStl,
  generateGasketDxf,
  generateMachineSpecSheetJson,
  generateMachineSpecSheetMd,
  generatePartsBomCsv,
  STEP_EXPORT_CAPABILITY,
  triggerTextFileDownload,
} from '../../utils/exportGenerators';
import { PreviewPartModel, RealisticPartViewport } from '../three/RealisticPartViewport';
import { VehicleCatalogBrowser } from '../shared/VehicleCatalogBrowser';

interface PartsMatrixTabProps {
  selectedEngineId?: string;
  onLoadCatalogIn3d?: (engineId: string, transPairing?: string, label?: string) => void;
  onJumpToBenchPart?: (partId: string) => void;
  onJumpToAssemblyStep?: (stepIndex: number) => void;
}

const PREVIEW_OPTIONS: Array<{ id: PreviewPartModel; label: string; benchPartId: string }> = [
  { id: 'blower-manifold', label: 'Weiand 6-71 (#7136)', benchPartId: 'intake' },
  { id: 'camless-head', label: 'Performer 60909 Camless Head', benchPartId: 'camless-heads' },
  { id: 'gasket-mls', label: 'SBC Head Gasket (QF-* placeholder)', benchPartId: 'block' },
  { id: 'intake-gasket', label: 'Intake Gasket (#7201 / #1256)', benchPartId: 'intake' },
  { id: 'cylinder-bore', label: 'Cylinder Bore Gauge', benchPartId: 'block' },
];

const PART_TO_ASSEMBLY_STEP_IDX: Record<string, number> = {
  block: 0,
  pulleys: 1,
  'camless-heads': 2,
  intake: 3,
  headers: 4,
  starter: 5,
  fan: 6,
  radiator: 6,
};

function ProvenanceBadge({ tag }: { tag: ProvenanceTag | string }) {
  const upper = tag.toUpperCase();
  const cls =
    upper === 'SOURCED' || upper === 'MEASURED'
      ? 'text-emerald-300 border-emerald-500/40 bg-emerald-950/30'
      : upper === 'DERIVED' || upper === 'CALCULATED'
        ? 'text-sky-300 border-sky-500/40 bg-sky-950/30'
        : upper === 'CONCEPT' || upper === 'ASSUMED' || upper === 'ILLUSTRATIVE'
          ? 'text-amber-300 border-amber-500/40 bg-amber-950/30'
          : 'text-rose-300 border-rose-500/40 bg-rose-950/30';
  return (
    <span className={`inline-block font-mono text-[10px] px-1.5 py-0.5 border rounded-sm whitespace-nowrap ${cls}`}>
      {tag}
    </span>
  );
}

export function PartsMatrixTab({
  selectedEngineId = 'SBC 350',
  onLoadCatalogIn3d,
  onJumpToBenchPart,
  onJumpToAssemblyStep,
}: PartsMatrixTabProps) {
  const [previewModel, setPreviewModel] = useState<PreviewPartModel>('blower-manifold');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  // Tolerance Stack-Up & Thermal Ring End-Gap Analyzer inputs
  const [boreIn, setBoreIn] = useState(4.0);
  const [valveLiftIn, setValveLiftIn] = useState(0.48);
  const [coldTopGapIn, setColdTopGapIn] = useState(0.022);
  const [coldSecondGapIn, setColdSecondGapIn] = useState(0.024);
  const [cylWallTempF, setCylWallTempF] = useState(205);
  const [strokeIn, setStrokeIn] = useState(3.48);

  const activeOption =
    PREVIEW_OPTIONS.find((opt) => opt.id === previewModel) ?? PREVIEW_OPTIONS[0];

  const integrity = useMemo(() => validatePartsRelationships(ENGINE_RELATIONSHIPS), []);

  const toleranceReport = useMemo(
    () =>
      evaluateToleranceStackAndRingGap({
        boreIn,
        valveLiftIn,
        coldTopRingGapIn: coldTopGapIn,
        coldSecondRingGapIn: coldSecondGapIn,
        cylinderWallTempF: cylWallTempF,
        gasketThicknessIn: RAYS_VERIFIED_BASELINE.gasketThicknessIn,
        deckClearanceIn: RAYS_VERIFIED_BASELINE.deckClearanceIn,
        rodLengthIn: RAYS_VERIFIED_BASELINE.rodLengthIn,
        strokeIn,
      }),
    [boreIn, valveLiftIn, coldTopGapIn, coldSecondGapIn, cylWallTempF, strokeIn],
  );

  const bomExportRows = useMemo(
    () =>
      ENGINE_RELATIONSHIPS.map((rel) => {
        const part = ENGINE_PARTS.find((p) => p.id === rel.partId);
        return {
          partNumber: part?.partNumber ?? rel.partId.toUpperCase(),
          name: rel.partName,
          material: part?.material ?? 'Verified Shop Alloy',
          qty: 1,
          massLbs: part?.massLbs ?? 12.0,
          threadPitch: rel.threadPitch,
          torqueFtLb: rel.torqueFtLb,
          clearanceSpec: rel.clearanceSpec,
          provenance: rel.provenance,
        };
      }),
    [],
  );

  const bracketInput = {
    partName: 'Weiand 6-71 Billet Mounting Flange / MLS Plate',
    partNumber: 'QF-FLG-7136',
    widthIn: 6.25,
    heightIn: 3.125,
    filletIn: 0.25,
    holeDiaIn: 0.375,
    thicknessIn: 0.375,
    holeCount: 4,
    volumeIn3: 7.12,
    estWeightLbs: 0.71,
  };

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

      {/* PART E2: Parts-and-Relationships Tree + Automated Release Integrity Gate */}
      <section
        data-testid="parts-relationships-section"
        className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#243244] bg-[#101721]">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-sky-400" />
            <div>
              <h2 className="font-mono text-xs font-semibold tracking-wider text-sky-300">
                PARTS-AND-RELATIONSHIPS GRAPH &amp; ASSEMBLY INTEGRITY GATE
              </h2>
              <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                {integrity.summary}
              </p>
            </div>
          </div>
          <span
            data-testid="release-gate-badge"
            className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold px-2.5 py-1 border rounded-sm ${
              integrity.passedReleaseGate
                ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300'
                : 'border-rose-500/50 bg-rose-950/40 text-rose-300'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {integrity.passedReleaseGate ? 'RELEASE GATE PASS' : 'RELEASE GATE BLOCKED'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#243244] bg-[#111925] font-mono text-[11px] text-slate-400">
                <th className="py-2.5 px-4 font-semibold">ASSEMBLY NODE</th>
                <th className="py-2.5 px-4 font-semibold">ATTACHES TO</th>
                <th className="py-2.5 px-4 font-semibold">FASTENERS &amp; PITCH</th>
                <th className="py-2.5 px-4 font-semibold">TORQUE</th>
                <th className="py-2.5 px-4 font-semibold">CLEARANCE SPEC</th>
                <th className="py-2.5 px-4 font-semibold">PROVENANCE</th>
                <th className="py-2.5 px-4 font-semibold text-right">3D / BUILD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1c2838] text-xs font-mono">
              {ENGINE_RELATIONSHIPS.map((rel) => (
                <tr key={rel.id} className="hover:bg-[#101823]">
                  <td className="py-2.5 px-4 text-slate-100 font-semibold">
                    {rel.partName}
                    <div className="text-[10px] font-normal text-slate-400">{rel.mountInterface}</div>
                  </td>
                  <td className="py-2.5 px-4 text-amber-300 whitespace-nowrap">
                    {rel.attachToId ?? 'PRIMARY DATUM'}
                  </td>
                  <td className="py-2.5 px-4 text-slate-300">
                    <div>{rel.fasteners}</div>
                    <div className="text-[10px] text-slate-400">{rel.threadPitch}</div>
                  </td>
                  <td className="py-2.5 px-4 text-sky-300 whitespace-nowrap tabular-nums">
                    {rel.torqueFtLb} ft-lb
                  </td>
                  <td className="py-2.5 px-4 text-slate-300 text-[11px]">{rel.clearanceSpec}</td>
                  <td className="py-2.5 px-4">
                    <ProvenanceBadge tag={rel.provenance} />
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {onJumpToBenchPart && (
                        <button
                          type="button"
                          onClick={() => onJumpToBenchPart(rel.partId)}
                          className="px-2 py-1 text-[10px] border border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20 rounded-sm cursor-pointer"
                        >
                          Highlight
                        </button>
                      )}
                      {onJumpToAssemblyStep && (
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToAssemblyStep(PART_TO_ASSEMBLY_STEP_IDX[rel.partId] ?? 0)
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 text-[10px] border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 rounded-sm cursor-pointer"
                        >
                          <Wrench className="w-3 h-3" /> Step{' '}
                          {(PART_TO_ASSEMBLY_STEP_IDX[rel.partId] ?? 0) + 1}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* PART F: Tolerance Stack-Up, Thermal Ring End-Gap & Clearance Analyzer + Real CAD/Shop Exports */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.3fr_1fr] gap-4">
        <section
          data-testid="tolerance-stackup-section"
          className="border border-[#243244] bg-[#0b1017] rounded-md p-4 font-mono text-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243244] pb-2">
            <div className="flex items-center gap-1.5 text-sky-300 font-semibold">
              <Sliders className="w-4 h-4" />
              TOLERANCE STACK-UP &amp; THERMAL RING END-GAP ANALYZER
            </div>
            <ProvenanceBadge tag="Calculated" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[11px]">
            <label className="space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Bore Dia</span>
                <span className="text-slate-100 tabular-nums">{boreIn.toFixed(3)}&quot;</span>
              </div>
              <input
                type="range"
                min={3.98}
                max={4.06}
                step={0.01}
                value={boreIn}
                onChange={(e) => setBoreIn(Number(e.target.value))}
                className="cad-slider w-full"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Valve Lift</span>
                <span className="text-slate-100 tabular-nums">{valveLiftIn.toFixed(3)}&quot;</span>
              </div>
              <input
                type="range"
                min={0.39}
                max={0.68}
                step={0.01}
                value={valveLiftIn}
                onChange={(e) => setValveLiftIn(Number(e.target.value))}
                className="cad-slider w-full"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Cold Top Gap</span>
                <span className="text-slate-100 tabular-nums">{coldTopGapIn.toFixed(3)}&quot;</span>
              </div>
              <input
                type="range"
                min={0.01}
                max={0.032}
                step={0.001}
                value={coldTopGapIn}
                onChange={(e) => setColdTopGapIn(Number(e.target.value))}
                className="cad-slider w-full"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Cold 2nd Gap</span>
                <span className="text-slate-100 tabular-nums">{coldSecondGapIn.toFixed(3)}&quot;</span>
              </div>
              <input
                type="range"
                min={0.01}
                max={0.032}
                step={0.001}
                value={coldSecondGapIn}
                onChange={(e) => setColdSecondGapIn(Number(e.target.value))}
                className="cad-slider w-full"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Cyl Wall Temp</span>
                <span className="text-amber-300 tabular-nums">{cylWallTempF}°F</span>
              </div>
              <input
                type="range"
                min={170}
                max={320}
                step={5}
                value={cylWallTempF}
                onChange={(e) => setCylWallTempF(Number(e.target.value))}
                className="cad-slider w-full"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Stroke</span>
                <span className="text-slate-100 tabular-nums">{strokeIn.toFixed(2)}&quot;</span>
              </div>
              <input
                type="range"
                min={3.48}
                max={3.85}
                step={0.05}
                value={strokeIn}
                onChange={(e) => setStrokeIn(Number(e.target.value))}
                className="cad-slider w-full"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
            <div className="p-2.5 border border-[#243244] bg-[#0e151f] rounded-sm">
              <div className="text-[10px] text-slate-400">QUENCH STACK</div>
              <div className="text-sm font-bold text-sky-300">{toleranceReport.quenchIn.toFixed(3)}&quot;</div>
              <div className="text-[10px] text-emerald-400">{toleranceReport.quenchStatus}</div>
            </div>
            <div
              className={`p-2.5 border rounded-sm ${
                toleranceReport.ptvStatus === 'INTERFERENCE_RISK'
                  ? 'border-rose-500 bg-rose-950/35'
                  : 'border-[#243244] bg-[#0e151f]'
              }`}
            >
              <div className="text-[10px] text-slate-400">PISTON-TO-VALVE</div>
              <div className="text-sm font-bold text-slate-100">
                {toleranceReport.pistonToValveClearanceIn.toFixed(3)}&quot;
              </div>
              <div
                className={`text-[10px] font-semibold ${
                  toleranceReport.ptvStatus === 'PASS' ? 'text-emerald-400' : 'text-rose-300'
                }`}
              >
                {toleranceReport.ptvStatus}
              </div>
            </div>
            <div
              className={`p-2.5 border rounded-sm ${
                toleranceReport.ringGapStatus === 'BUTT_RISK'
                  ? 'border-rose-500 bg-rose-950/35'
                  : 'border-[#243244] bg-[#0e151f]'
              }`}
            >
              <div className="text-[10px] text-slate-400">HOT RING GAP (1 / 2)</div>
              <div className="text-sm font-bold text-slate-100">
                {toleranceReport.hotTopRingGapIn.toFixed(3)} / {toleranceReport.hotSecondRingGapIn.toFixed(3)}&quot;
              </div>
              <div
                className={`text-[10px] font-semibold ${
                  toleranceReport.ringGapStatus === 'PASS' ? 'text-emerald-400' : 'text-rose-300'
                }`}
              >
                {toleranceReport.ringGapStatus}
              </div>
            </div>
            <div className="p-2.5 border border-[#243244] bg-[#0e151f] rounded-sm">
              <div className="text-[10px] text-slate-400">ROD SWEEP MARGIN</div>
              <div className="text-sm font-bold text-slate-100">
                {toleranceReport.rodToBlockSweepMarginIn.toFixed(3)}&quot;
              </div>
              <div
                className={`text-[10px] font-semibold ${
                  toleranceReport.rodSweepStatus === 'PASS' ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {toleranceReport.rodSweepStatus}
              </div>
            </div>
          </div>

          <div className="text-[10px] text-amber-300">{toleranceReport.discrepancyNote}</div>
          <div className="text-[10px] text-slate-400">{toleranceReport.assumptions}</div>
        </section>

        {/* Real Shop & CAD Exports Panel */}
        <section
          data-testid="shop-cad-exports-section"
          className="border border-[#243244] bg-[#0b1017] rounded-md p-4 font-mono text-xs flex flex-col justify-between space-y-3"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#243244] pb-2">
              <span className="text-sky-300 font-semibold">SHOP &amp; CAD EXPORTS</span>
              <ProvenanceBadge tag="Sourced" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <button
                type="button"
                data-testid="export-bom-csv-btn"
                onClick={() => {
                  triggerTextFileDownload(
                    'sbc350-camless-bom-fasteners.csv',
                    generatePartsBomCsv(bomExportRows),
                    'text/csv',
                  );
                  setExportStatus('Downloaded BOM CSV (fasteners, thread pitches, torque & clearances).');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-sky-500 text-slate-950 font-semibold rounded-sm hover:bg-sky-400 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> BOM &amp; Torque (.csv)
              </button>

              <button
                type="button"
                data-testid="export-spec-json-btn"
                onClick={() => {
                  triggerTextFileDownload(
                    'sbc350-machine-spec-sheet.json',
                    generateMachineSpecSheetJson({
                      engineName: ACTIVE_ENGINE_BASELINE.designation,
                      baselineNote: '385 HP / 414 TQ carb (SOURCED); MPFI 408 HP / 431 TQ provisional',
                      camRule: 'cam = crank × 0.5',
                      derivedApexIn: 12.763277,
                      weiandDiscrepancyNote: toleranceReport.discrepancyNote,
                      parts: bomExportRows,
                    }),
                    'application/json',
                  );
                  setExportStatus('Downloaded Machine Spec Sheet (.json).');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#101721] border border-sky-500/50 text-sky-300 hover:bg-sky-500/15 rounded-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Machine Spec (.json)
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerTextFileDownload(
                    'sbc350-machine-spec-sheet.md',
                    generateMachineSpecSheetMd({
                      engineName: ACTIVE_ENGINE_BASELINE.designation,
                      baselineNote: '385 HP / 414 TQ carb (SOURCED); MPFI 408 HP / 431 TQ provisional',
                      camRule: 'cam = crank × 0.5',
                      derivedApexIn: 12.763277,
                      weiandDiscrepancyNote: toleranceReport.discrepancyNote,
                      parts: bomExportRows,
                    }),
                    'text/markdown',
                  );
                  setExportStatus('Downloaded Machine Spec Sheet (.md).');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#101721] border border-[#2a3b50] text-slate-200 hover:border-sky-400 rounded-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Spec Sheet (.md)
              </button>

              <button
                type="button"
                data-testid="export-laser-svg-btn"
                onClick={() => {
                  triggerTextFileDownload(
                    'qf-flg-7136-laser-profile.svg',
                    generateBracketSvgProfile(bracketInput),
                    'image/svg+xml',
                  );
                  setExportStatus('Downloaded 2D Laser/Waterjet Cut Profile (.svg).');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#101721] border border-[#2a3b50] text-emerald-300 hover:border-emerald-400 rounded-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> 2D Laser Profile (.svg)
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerTextFileDownload(
                    'qf-flg-7136-plate.stl',
                    generateGasketAsciiStl(bracketInput),
                    'application/sla',
                  );
                  setExportStatus('Downloaded ASCII STL mesh (qf-flg-7136-plate.stl).');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#101721] border border-[#2a3b50] text-slate-200 hover:border-sky-400 rounded-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> ASCII STL (.stl)
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerTextFileDownload(
                    'qf-flg-7136-pattern.dxf',
                    generateGasketDxf(bracketInput),
                    'application/dxf',
                  );
                  setExportStatus('Downloaded AutoCAD R12 DXF (qf-flg-7136-pattern.dxf).');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#101721] border border-[#2a3b50] text-slate-200 hover:border-sky-400 rounded-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> DXF R12 (.dxf)
              </button>
            </div>
          </div>

          <div
            data-testid="step-capability-notice"
            className="p-2.5 border border-amber-500/40 bg-amber-950/20 rounded-sm space-y-1 text-[10px]"
          >
            <div className="flex items-center justify-between text-amber-300 font-semibold">
              <span>ISO-10303-21 NURBS / B-REP STEP</span>
              <span className="px-1.5 py-0.5 bg-amber-500/20 border border-amber-400/50 rounded-xs">
                {STEP_EXPORT_CAPABILITY.nurbsStepStatus}
              </span>
            </div>
            <div className="text-slate-300">{STEP_EXPORT_CAPABILITY.nurbsStepNote}</div>
            {exportStatus && <div className="text-emerald-300 pt-1">{exportStatus}</div>}
          </div>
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

      {/* AEROFORGE 42-VEHICLE, ENGINE & SUPPLIER CATALOG (1908 MODEL T – TODAY) */}
      <VehicleCatalogBrowser
        selectedEngineId={selectedEngineId}
        onLoadIn3d={(engineId, transPairing, label) => {
          onLoadCatalogIn3d?.(engineId, transPairing, label);
        }}
      />
    </div>
  );
}

