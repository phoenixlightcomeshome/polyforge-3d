import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cpu,
  FileSpreadsheet,
  Gauge,
  Info,
  Layers,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  AERO_CRITERIA,
  AERO_MATERIALS,
  AEROFORGE_ENGINES_12,
  AEROFORGE_LESSONS_12,
  AEROFORGE_MODELS_38,
  AEROFORGE_TRANSMISSIONS_20,
  AEROSPACE_ALLOYS,
  CAD_MODULES_REGISTRY,
  DESIGN_METHODS_REF,
  ENGINE_BLOCK_7_TABS,
  ENGINEERING_STANDARDS_REF,
  FUTURE_DRAW_MODULES,
  MANIFOLD_FIT_DATA,
  MANIFOLD_SEQUENCE_16,
  ProvenanceTag,
  RAYS_VERIFIED_BASELINE,
  SPEC_LEDGER_ENTRIES,
  TOLERANCE_GRADES_REF,
} from '../../data/sbc350Data';
import {
  calculateCircularFlangeBoltPattern,
  calculateCrankKinematics,
  evaluateSelfChecks,
  evaluateToleranceFitCheck,
  ToleranceFitCheckResult,
} from '../../utils/engineMath';
import { PreviewPartModel, RealisticPartViewport } from '../three/RealisticPartViewport';
import { RealisticEngineViewport } from '../three/RealisticEngineViewport';

type RefSubTab = 'Materials' | 'Design Methods' | 'Standards' | 'Tolerance' | 'Processes';
type StudioSection =
  | 'overview'
  | 'catalog'
  | 'engine-block'
  | 'manifold-seq'
  | 'dyno-powertrain'
  | 'future-draw'
  | 'cad-modules'
  | 'tools-lessons';

const REF_TABS: RefSubTab[] = [
  'Materials',
  'Design Methods',
  'Standards',
  'Tolerance',
  'Processes',
];

const STUDIO_SECTIONS: Array<{ id: StudioSection; label: string; icon: typeof Layers }> = [
  { id: 'overview', label: 'Matrix & Reference', icon: Layers },
  { id: 'catalog', label: 'Catalog (38 Models)', icon: FileSpreadsheet },
  { id: 'engine-block', label: 'Engine Block (7 Tabs)', icon: Wrench },
  { id: 'manifold-seq', label: 'Manifold Seq (16)', icon: Cpu },
  { id: 'dyno-powertrain', label: 'Dyno Lab & Powertrain', icon: Gauge },
  { id: 'future-draw', label: 'Future Draw + Auto Matrix', icon: Layers },
  { id: 'cad-modules', label: 'CAD Modules & Self-Check', icon: ShieldCheck },
  { id: 'tools-lessons', label: 'Tools (12 Lessons)', icon: BookOpen },
];

interface AeroMatrixTabProps {
  selectedEngineId: string;
  selectedTransmissionId: string;
  onSelectEngine: (engineId: string) => void;
  onSelectTransmission: (transId: string) => void;
  onOpenDrawingRoom?: (sheetNo: string) => void;
}

function ProvenanceTagBadge({ tag }: { tag: ProvenanceTag }) {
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

export function AeroMatrixTab({
  selectedEngineId,
  selectedTransmissionId,
  onSelectEngine,
  onSelectTransmission,
  onOpenDrawingRoom,
}: AeroMatrixTabProps) {
  const [studioSection, setStudioSection] = useState<StudioSection>('overview');
  const [activeRef, setActiveRef] = useState<RefSubTab>('Materials');
  const [nominalInput, setNominalInput] = useState('4.000');
  const [toleranceInput, setToleranceInput] = useState('0.0020');
  const [fitResult, setFitResult] = useState<ToleranceFitCheckResult>(() =>
    evaluateToleranceFitCheck(4.0, 0.002),
  );
  const [activeBlockTabId, setActiveBlockTabId] = useState<string>(ENGINE_BLOCK_7_TABS[0].id);
  const [ledgerFilter, setLedgerFilter] = useState<'ALL' | ProvenanceTag>('ALL');
  const [catalogPreview, setCatalogPreview] = useState<PreviewPartModel>('orange-block');
  const [dynoMode, setDynoMode] = useState<'revb' | 'carb' | 'mpfi'>('carb');
  const [axleRatio, setAxleRatio] = useState(3.73);

  const selectedEngine =
    AEROFORGE_ENGINES_12.find((e) => e.id === selectedEngineId) ?? AEROFORGE_ENGINES_12[0];
  const selectedTrans =
    AEROFORGE_TRANSMISSIONS_20.find((t) => t.id === selectedTransmissionId) ??
    AEROFORGE_TRANSMISSIONS_20[0];

  const selfChecks = useMemo(
    () =>
      evaluateSelfChecks({
        camAngleSampleCrank90: calculateCrankKinematics(90, 2000, 3.48, 5.7).camAngleDeg,
        deckApexHeightIn: MANIFOLD_FIT_DATA.derivedDeckApexIn,
        portSpacingDerived: false,
        boltCircleScope: calculateCircularFlangeBoltPattern(3.25, 6).scope,
        unmeasuredGapCount: MANIFOLD_FIT_DATA.measurementGaps.length,
        verifiedAlloyCount: AEROSPACE_ALLOYS.length,
      }),
    [],
  );

  const filteredLedger =
    ledgerFilter === 'ALL'
      ? SPEC_LEDGER_ENTRIES
      : SPEC_LEDGER_ENTRIES.filter((entry) => entry.provenance === ledgerFilter);

  const handleFitCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const nom = Number.parseFloat(nominalInput);
    const tol = Number.parseFloat(toleranceInput);
    setFitResult(evaluateToleranceFitCheck(nom, tol));
  };

  const dynoOutput =
    dynoMode === 'revb'
      ? { label: 'SBC 350 Rev B Prototype Tune', hp: 275, tq: 325.4, note: 'CONCEPT / prototype tune' }
      : dynoMode === 'carb'
        ? { label: "Ray's Verified Baseline (Carb)", hp: RAYS_VERIFIED_BASELINE.carbHp, tq: RAYS_VERIFIED_BASELINE.carbTq, note: 'SOURCED' }
        : { label: "MPFI Projection", hp: RAYS_VERIFIED_BASELINE.mpfiHp, tq: RAYS_VERIFIED_BASELINE.mpfiTq, note: RAYS_VERIFIED_BASELINE.mpfiLabel };

  const axleTorque = dynoOutput.tq * selectedTrans.firstGear * axleRatio;

  return (
    <div className="space-y-4">
      {/* Compliance & Geometry Advisory Flags (Always Visible) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 font-mono text-xs">
        <div className="border border-amber-500/45 bg-amber-950/20 rounded-md px-3.5 py-2.5">
          <div className="text-[10px] text-amber-300">MATERIAL TRACEABILITY</div>
          <div className="inline-flex items-center gap-1.5 text-amber-400 font-semibold mt-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />2 missing material certs
          </div>
        </div>
        <div className="border border-rose-500/45 bg-rose-950/20 rounded-md px-3.5 py-2.5">
          <div className="text-[10px] text-rose-300">REGULATORY LINKAGE</div>
          <div className="inline-flex items-center gap-1.5 text-rose-400 font-semibold mt-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            no design standards linked
          </div>
        </div>
        <div className="border border-amber-500/45 bg-amber-950/20 rounded-md px-3.5 py-2.5">
          <div className="text-[10px] text-amber-300">GD&amp;T AUDIT</div>
          <div className="inline-flex items-center gap-1.5 text-amber-400 font-semibold mt-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />1 tolerance unverified
          </div>
        </div>
        <div className="border border-rose-500/45 bg-rose-950/20 rounded-md px-3.5 py-2.5">
          <div className="text-[10px] text-rose-300">KINEMATIC GEOMETRY FLAG</div>
          <div className="inline-flex items-center gap-1.5 text-rose-400 font-semibold mt-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Rod Ratio 1.48:1 outside the 1.50–1.80 preferred range
          </div>
        </div>
      </div>

      {/* AeroForge Design Studio Module Bar */}
      <div className="border border-[#243244] bg-[#0e151f] rounded-md p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {STUDIO_SECTIONS.map(({ id, label, icon: Icon }) => {
            const active = studioSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setStudioSection(id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-xs rounded-sm border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                    : 'bg-[#0b1017] border-[#243244] text-slate-300 hover:border-slate-500'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>
        {onOpenDrawingRoom && (
          <button
            type="button"
            onClick={() => onOpenDrawingRoom('SHT-01')}
            className="px-2.5 py-1.5 font-mono text-xs border border-amber-500/50 bg-amber-950/20 text-amber-300 hover:bg-amber-950/40 rounded-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            Open Drawing Room
          </button>
        )}
      </div>

      {/* SECTION 1 (DEFAULT): Matrix & Reference + Packet 3 Powertrain Dropdowns */}
      {studioSection === 'overview' && (
        <>
          <section className="border border-[#243244] bg-[#0e151f] rounded-md overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#243244] bg-[#101721]">
              <div>
                <h2 className="font-mono text-xs font-semibold tracking-wider text-amber-300">
                  QUANTUM AEROSPACE DESIGN STUDIO — POWERTRAIN CATALOG &amp; SHOWROOM
                </h2>
                <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                  Built from AeroForge engineblock packet 3 library ({AEROFORGE_MODELS_38.length} models · {AEROFORGE_ENGINES_12.length} engines · {AEROFORGE_TRANSMISSIONS_20.length} transmissions; Area 9 unwired in live v20) · Defaults: SBC 350 / TH350
                </p>
              </div>
              <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                ACTIVE PAIR: {selectedEngine.name} + {selectedTrans.id}
              </span>
            </div>

            <div className="p-4 grid grid-cols-1 lg:grid-cols-[320px_1fr_330px] gap-4">
              <div className="space-y-3 font-mono text-xs border border-[#243244] bg-[#0b1017] p-3.5 rounded-sm">
                <div>
                  <label htmlFor="catalog-engine-select" className="block text-[10px] text-slate-400 mb-1">
                    ENGINE CATALOG ({AEROFORGE_ENGINES_12.length} ENGINES)
                  </label>
                  <select
                    id="catalog-engine-select"
                    value={selectedEngineId}
                    onChange={(e) => onSelectEngine(e.target.value)}
                    className="w-full px-2.5 py-2 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm focus:outline-none focus:border-sky-400"
                  >
                    {AEROFORGE_ENGINES_12.map((eng) => (
                      <option key={eng.id} value={eng.id}>
                        {eng.name} ({eng.ci} ci · {eng.hp} hp)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="catalog-trans-select" className="block text-[10px] text-slate-400 mb-1">
                    TRANSMISSION CATALOG ({AEROFORGE_TRANSMISSIONS_20.length} UNITS)
                  </label>
                  <select
                    id="catalog-trans-select"
                    value={selectedTransmissionId}
                    onChange={(e) => onSelectTransmission(e.target.value)}
                    className="w-full px-2.5 py-2 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm focus:outline-none focus:border-sky-400"
                  >
                    {AEROFORGE_TRANSMISSIONS_20.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.name} (1st {tr.firstGear.toFixed(2)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-2 border-t border-[#1e2a3a] space-y-1 text-[11px] tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Selected Engine Output</span>
                    <span className="text-sky-300 font-semibold">
                      {selectedEngine.hp} hp / {selectedEngine.tq} lb-ft
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Selected Trans 1st Gear</span>
                    <span className="text-slate-200">
                      {selectedTrans.firstGear.toFixed(2)}:1 (Limit {selectedTrans.maxTorqueLbFt} lb-ft)
                    </span>
                  </div>
                </div>
              </div>

              <div className="border border-[#243244] bg-[#0b1017] rounded-sm overflow-hidden">
                <div className="px-3.5 py-2 border-b border-[#243244] bg-[#111925] font-mono text-[11px] text-slate-300 font-semibold flex justify-between">
                  <span>ENGINE SHOWROOM ({AEROFORGE_ENGINES_12.length} PACKET 3 ENGINES)</span>
                  <span className="text-slate-400">Click row to pair &amp; render live</span>
                </div>
                <div className="divide-y divide-[#1b2736] max-h-[220px] overflow-y-auto">
                  {AEROFORGE_ENGINES_12.map((eng) => {
                    const isSelected = eng.id === selectedEngineId;
                    return (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() => onSelectEngine(eng.id)}
                        className={`w-full text-left px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs transition-colors cursor-pointer ${
                          isSelected ? 'bg-sky-500/15' : 'hover:bg-[#101823]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className={`font-semibold ${isSelected ? 'text-sky-300' : 'text-slate-100'}`}>
                            {eng.name}
                          </span>
                          <span className="text-[11px] text-slate-400">{eng.material}</span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] tabular-nums">
                          <span className="text-slate-300">{eng.ci} ci</span>
                          <span className="text-sky-300">{eng.hp} hp</span>
                          <span className="text-slate-200">{eng.tq} lb-ft</span>
                          <ProvenanceTagBadge tag={eng.provenance} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border border-[#243244] bg-[#0b1017] rounded-sm p-2.5 flex flex-col gap-2 font-mono text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-sky-300 font-semibold">LIVE 3D ENGINE</span>
                  <span className="text-amber-300">{selectedEngine.name}</span>
                </div>
                <RealisticEngineViewport engineId={selectedEngineId} heightClass="h-[200px]" />
              </div>
            </div>
          </section>

          {/* 8-Criteria Aero & Packaging Design Matrix */}
          <section className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#243244] bg-[#101721]">
              <h2 className="font-mono text-xs font-semibold tracking-wider text-sky-300">
                AERO &amp; POWERTRAIN PACKAGING DESIGN MATRIX (8 CRITERIA)
              </h2>
              <span className="font-mono text-[11px] text-slate-400">WEIGHTED SUM = 100%</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#243244] bg-[#111925] font-mono text-[11px] text-slate-400">
                    <th className="py-2.5 px-4 font-semibold">CRITERION</th>
                    <th className="py-2.5 px-4 font-semibold">TARGET ENVELOPE</th>
                    <th className="py-2.5 px-4 font-semibold">CURRENT ESTIMATE</th>
                    <th className="py-2.5 px-4 font-semibold text-right">WEIGHT</th>
                    <th className="py-2.5 px-4 font-semibold">STATUS</th>
                    <th className="py-2.5 px-4 font-semibold">RATIONALE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b2736] text-xs">
                  {AERO_CRITERIA.map((row) => (
                    <tr key={row.id} className="hover:bg-[#101823]">
                      <td className="py-2.5 px-4 font-semibold text-slate-100 whitespace-nowrap">
                        {row.criterion}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-300 tabular-nums whitespace-nowrap">
                        {row.target}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-sky-300 tabular-nums whitespace-nowrap">
                        {row.currentEstimate}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-right text-slate-300 tabular-nums">
                        {row.weightPct}%
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold whitespace-nowrap">
                        <span
                          className={
                            row.status === 'PASS'
                              ? 'text-emerald-400'
                              : row.status === 'ADVISORY'
                                ? 'text-amber-400'
                                : 'text-rose-400'
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-300">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 5 Reference Sub-Tabs */}
          <section className="border border-[#243244] bg-[#0e151f] rounded-md overflow-hidden">
            <div className="flex flex-wrap items-center gap-1 px-4 py-2.5 border-b border-[#243244] bg-[#101721]">
              {REF_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveRef(tab)}
                  className={`px-3 py-1.5 font-mono text-xs rounded-sm border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    activeRef === tab
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-[#0b1017] border-[#243244] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {tab === 'Materials' ? 'Materials (12)' : tab}
                </button>
              ))}
            </div>

            <div className="p-4">
              {activeRef === 'Materials' && (
                <div className="space-y-5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border border-sky-500/40 bg-sky-950/20 px-3.5 py-2.5 rounded-sm mb-3">
                      <div className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-sky-300">
                        <Info className="w-4 h-4 shrink-0" />
                        Typical published reference values — NOT Ray&apos;s measured data.
                      </div>
                      <span className="font-mono text-[11px] text-slate-400">
                        AEROSPACE MATERIALS REFERENCE MATRIX ({AEROSPACE_ALLOYS.length} ALLOYS)
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#243244] font-mono text-[11px] text-slate-400">
                            <th className="py-2 px-3 font-semibold">ALLOY</th>
                            <th className="py-2 px-3 font-semibold">FAMILY</th>
                            <th className="py-2 px-3 font-semibold text-right">DENSITY (g/cm³)</th>
                            <th className="py-2 px-3 font-semibold text-right">DENSITY (lb/in³)</th>
                            <th className="py-2 px-3 font-semibold text-right">TENSILE (KSI)</th>
                            <th className="py-2 px-3 font-semibold text-right">YIELD (KSI)</th>
                            <th className="py-2 px-3 font-semibold">TYPICAL USE</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1b2736] text-xs font-mono">
                          {AEROSPACE_ALLOYS.map((alloy) => (
                            <tr key={alloy.alloy} className="hover:bg-[#121b27]">
                              <td className="py-2 px-3 text-sky-300 font-semibold whitespace-nowrap">
                                {alloy.alloy}
                              </td>
                              <td className="py-2 px-3 text-slate-300 whitespace-nowrap">
                                {alloy.family}
                              </td>
                              <td className="py-2 px-3 text-right text-slate-300 tabular-nums">
                                {alloy.densityGcm3.toFixed(2)}
                              </td>
                              <td className="py-2 px-3 text-right text-slate-300 tabular-nums">
                                {alloy.densityLbIn3.toFixed(3)}
                              </td>
                              <td className="py-2 px-3 text-right text-slate-100 tabular-nums">
                                {alloy.tensileKsi}
                              </td>
                              <td className="py-2 px-3 text-right text-slate-100 tabular-nums">
                                {alloy.yieldKsi}
                              </td>
                              <td className="py-2 px-3 font-sans text-slate-300">
                                {alloy.typicalUse}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="border-t border-[#243244] pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2 font-mono text-xs">
                      <span className="text-amber-300 font-semibold">
                        SBC 350 REV B PROTOTYPE MATERIAL TRACEABILITY (RAY&apos;S PARTS)
                      </span>
                      <span className="text-amber-400">2 missing material certs</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#243244] font-mono text-[11px] text-slate-400">
                            <th className="py-1.5 px-3 font-semibold">CODE</th>
                            <th className="py-1.5 px-3 font-semibold">PROTOTYPE MATERIAL</th>
                            <th className="py-1.5 px-3 font-semibold text-right">YIELD (KSI)</th>
                            <th className="py-1.5 px-3 font-semibold text-right">MAX TEMP (°F)</th>
                            <th className="py-1.5 px-3 font-semibold">CERT STATUS</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1b2736] text-xs font-mono">
                          {AERO_MATERIALS.map((mat) => (
                            <tr key={mat.code} className="hover:bg-[#121b27]">
                              <td className="py-1.5 px-3 text-sky-300">{mat.code}</td>
                              <td className="py-1.5 px-3 font-sans text-slate-200">{mat.name}</td>
                              <td className="py-1.5 px-3 text-right text-slate-300 tabular-nums">
                                {mat.yieldKsi}
                              </td>
                              <td className="py-1.5 px-3 text-right text-slate-300 tabular-nums">
                                {mat.maxTempF}
                              </td>
                              <td className="py-1.5 px-3">
                                <span
                                  className={
                                    mat.certStatus === 'CERTIFIED'
                                      ? 'text-emerald-400'
                                      : 'text-amber-400 font-semibold'
                                  }
                                >
                                  {mat.certStatus}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {activeRef === 'Design Methods' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border border-sky-500/40 bg-sky-950/20 px-3.5 py-2 rounded-sm font-mono text-xs">
                    <span className="text-sky-300 font-semibold">
                      REFERENCE MATERIAL — ENGINEERING DESIGN METHODS ({DESIGN_METHODS_REF.length})
                    </span>
                    <span className="text-slate-400">General studio methodology · NOT Ray&apos;s measured data</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
                    {DESIGN_METHODS_REF.map((method) => (
                      <div
                        key={method.name}
                        className="border border-[#243244] bg-[#0b1017] p-3.5 rounded-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sky-300 font-semibold">{method.name}</span>
                          <span className="text-[10px] text-slate-400">{method.domain}</span>
                        </div>
                        <p className="font-sans text-slate-300 mt-1.5 leading-relaxed">
                          {method.description}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="border border-rose-500/40 bg-rose-950/15 p-3 rounded-sm font-mono text-xs text-rose-300">
                    Active Prototype Note: Rod Ratio 1.48:1 outside the 1.50–1.80 preferred range — elevated piston side-loading at high RPM.
                  </div>
                </div>
              )}

              {activeRef === 'Standards' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border border-sky-500/40 bg-sky-950/20 px-3.5 py-2 rounded-sm font-mono text-xs">
                    <span className="text-sky-300 font-semibold">
                      REFERENCE LIBRARY — ENGINEERING STANDARDS (NOT RAY&apos;S DATA)
                    </span>
                    <span className="text-rose-300 font-semibold">Prototype Flag: no design standards linked</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#243244] font-mono text-[11px] text-slate-400">
                          <th className="py-2 px-3 font-semibold">STANDARD</th>
                          <th className="py-2 px-3 font-semibold">TITLE</th>
                          <th className="py-2 px-3 font-semibold">SCOPE / COVERAGE</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1b2736] text-xs font-mono">
                        {ENGINEERING_STANDARDS_REF.map((std) => (
                          <tr key={std.code} className="hover:bg-[#121b27]">
                            <td className="py-2.5 px-3 text-sky-300 font-semibold whitespace-nowrap">
                              {std.code}
                            </td>
                            <td className="py-2.5 px-3 text-slate-100 whitespace-nowrap">
                              {std.title}
                            </td>
                            <td className="py-2.5 px-3 font-sans text-slate-300">{std.coverage}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeRef === 'Tolerance' && (
                <div className="space-y-4 font-mono text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border border-sky-500/40 bg-sky-950/20 px-3.5 py-2 rounded-sm">
                    <span className="text-sky-300 font-semibold">
                      REFERENCE TABLE — STANDARD TOLERANCE GRADES &amp; MACHINING LIMITS
                    </span>
                    <span className="text-amber-300">
                      Prototype Flag: 1 tolerance unverified
                    </span>
                  </div>

                  <div className="border border-[#2a3b50] bg-[#0b1017] p-4 rounded-sm space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-amber-300 tracking-wider">
                        INTERACTIVE FIT-CHECK TOOL
                      </h3>
                      <span className="text-[11px] text-slate-400">
                        Validates nominal &amp; bilateral tolerance against PolyForge 3D machining checks
                      </span>
                    </div>

                    <form onSubmit={handleFitCheck} className="flex flex-wrap items-end gap-3">
                      <div>
                        <label htmlFor="fit-nominal-input" className="block text-[10px] text-slate-400 mb-1">
                          NOMINAL SIZE (IN)
                        </label>
                        <input
                          id="fit-nominal-input"
                          type="number"
                          step="0.0001"
                          value={nominalInput}
                          onChange={(e) => setNominalInput(e.target.value)}
                          className="w-40 px-3 py-1.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums focus:outline-none focus:border-sky-400"
                        />
                      </div>
                      <div>
                        <label htmlFor="fit-tolerance-input" className="block text-[10px] text-slate-400 mb-1">
                          TOLERANCE (± IN)
                        </label>
                        <input
                          id="fit-tolerance-input"
                          type="number"
                          step="0.0001"
                          value={toleranceInput}
                          onChange={(e) => setToleranceInput(e.target.value)}
                          className="w-40 px-3 py-1.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums focus:outline-none focus:border-sky-400"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-1.5 bg-sky-500 text-slate-950 font-semibold rounded-sm hover:bg-sky-400 cursor-pointer"
                      >
                        Check
                      </button>
                    </form>

                    <div
                      data-testid="fit-check-result"
                      className={`border px-3.5 py-2.5 rounded-sm flex flex-wrap items-center justify-between gap-3 ${
                        fitResult.passesAppChecks
                          ? 'border-emerald-500/45 bg-emerald-950/20'
                          : 'border-rose-500/45 bg-rose-950/20'
                      }`}
                    >
                      <div>
                        <div className="text-[10px] text-slate-400">FIT CLASS</div>
                        <div className="text-slate-100 font-semibold">{fitResult.fitClass}</div>
                        <div
                          className={`mt-0.5 inline-flex items-center gap-1.5 ${
                            fitResult.passesAppChecks ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {fitResult.passesAppChecks ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {fitResult.message}
                        </div>
                      </div>
                      {fitResult.valid && (
                        <div className="text-right tabular-nums">
                          <div className="text-[10px] text-slate-400">LIMIT ENVELOPE</div>
                          <div className="text-sky-300 font-semibold">
                            {fitResult.minLimitIn.toFixed(4)}&quot; – {fitResult.maxLimitIn.toFixed(4)}&quot;
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#243244] text-[11px] text-slate-400">
                          <th className="py-2 px-3 font-semibold">GRADE</th>
                          <th className="py-2 px-3 font-semibold">PROCESS</th>
                          <th className="py-2 px-3 font-semibold">TYPICAL TOLERANCE</th>
                          <th className="py-2 px-3 font-semibold">APPLICATION NOTES</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1b2736]">
                        {TOLERANCE_GRADES_REF.map((tg) => (
                          <tr key={tg.grade} className="hover:bg-[#121b27]">
                            <td className="py-2 px-3 text-sky-300 font-semibold whitespace-nowrap">
                              {tg.grade}
                            </td>
                            <td className="py-2 px-3 text-slate-100 whitespace-nowrap">{tg.process}</td>
                            <td className="py-2 px-3 text-emerald-300 tabular-nums whitespace-nowrap">
                              {tg.typicalRangeIn}
                            </td>
                            <td className="py-2 px-3 font-sans text-slate-300">{tg.notes}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeRef === 'Processes' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-xs">
                  <div className="border border-[#243244] bg-[#0b1017] p-3 rounded-sm">
                    <div className="text-sky-300 font-semibold">Waterjet + Precision Stamping</div>
                    <div className="text-slate-400 mt-1">Applied to SBC Head Gasket MLS plates · Tolerance ±0.005&quot;</div>
                  </div>
                  <div className="border border-[#243244] bg-[#0b1017] p-3 rounded-sm">
                    <div className="text-sky-300 font-semibold">5-Axis CNC Machining + Sand Cast</div>
                    <div className="text-slate-400 mt-1">Applied to Weiand #7136 / Intake Manifold · Port blend ±0.010&quot;</div>
                  </div>
                  <div className="border border-[#243244] bg-[#0b1017] p-3 rounded-sm">
                    <div className="text-sky-300 font-semibold">CNC Deck Milling &amp; Plateau Hone</div>
                    <div className="text-slate-400 mt-1">Applied to Class 30 Iron Block · Surface 32 Ra µin</div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </>
      )}

      {/* SECTION 2: Catalog (38 Models / 12 Engines / 20 Transmissions — Packet 3) */}
      {studioSection === 'catalog' && (
        <section className="space-y-4">
          <div className="border border-amber-500/40 bg-amber-950/15 px-4 py-2.5 rounded-md font-mono text-xs text-amber-200 flex flex-wrap justify-between gap-2">
            <span>
              HONESTY NOTE: Built directly from AeroForge &quot;engineblock packet 3&quot; library (38 models, 12 engines, 20 transmissions). Area 9 was unwired in live v20 app.
            </span>
            <span className="text-sky-300">Defaults: SBC 350 + TH350</span>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4">
            <div className="border border-[#243244] bg-[#0b1017] rounded-md p-4 space-y-3">
              <h3 className="font-mono text-xs font-semibold text-sky-300">
                38-MODEL ASSEMBLY CATALOG (PACKET 3)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono text-[11px]">
                {AEROFORGE_MODELS_38.map((item) => (
                  <div
                    key={item}
                    className="border border-[#1f2d3e] bg-[#0e151f] px-2.5 py-1.5 rounded-sm text-slate-200 truncate"
                  >
                    {item}
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-[#243244] bg-[#0e151f] rounded-md p-3.5 space-y-2.5 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="text-sky-300 font-semibold">LIVE ENGINE SHOWROOM (12)</span>
                <span className="text-amber-300">{selectedEngine.name}</span>
              </div>
              <select
                aria-label="Catalog Area 9 live engine selector"
                value={selectedEngineId}
                onChange={(e) => onSelectEngine(e.target.value)}
                className="w-full px-2 py-1.5 bg-[#090d12] border border-[#2a3b50] text-sky-300 rounded-sm"
              >
                {AEROFORGE_ENGINES_12.map((eng) => (
                  <option key={eng.id} value={eng.id}>
                    {eng.name} ({eng.ci} ci · {eng.hp} hp)
                  </option>
                ))}
              </select>
              <RealisticEngineViewport engineId={selectedEngineId} heightClass="h-[220px]" />

              <div className="text-slate-400 text-[10px] pt-2 border-t border-[#1e2a3a]">
                INDIVIDUAL PART PBR INSPECTOR
              </div>
              <div className="flex flex-wrap gap-1">
                {(['orange-block', 'camless-head', 'blower-manifold', 'header-flange'] as PreviewPartModel[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCatalogPreview(m)}
                    className={`px-2 py-1 text-[10px] border rounded-sm cursor-pointer ${
                      catalogPreview === m
                        ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                        : 'bg-[#0b1017] border-[#243244] text-slate-300'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <RealisticPartViewport model={catalogPreview} heightClass="h-[180px]" />
            </div>
          </div>
        </section>
      )}

      {/* SECTION 3: Engine Block Page (7 Tabs) */}
      {studioSection === 'engine-block' && (
        <section className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
          <div className="flex flex-wrap items-center gap-1.5 px-4 py-2.5 border-b border-[#243244] bg-[#101721]">
            {ENGINE_BLOCK_7_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveBlockTabId(t.id)}
                className={`px-2.5 py-1 font-mono text-xs border rounded-sm cursor-pointer ${
                  activeBlockTabId === t.id
                    ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                    : 'bg-[#0b1017] border-[#243244] text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-4 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-4">
            {(() => {
              const tab =
                ENGINE_BLOCK_7_TABS.find((t) => t.id === activeBlockTabId) ??
                ENGINE_BLOCK_7_TABS[0];
              return (
                <div className="border border-[#243244] bg-[#0e151f] p-4 rounded-sm space-y-3 font-mono text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-sky-300">{tab.title}</h3>
                    <ProvenanceTagBadge tag={tab.provenance} />
                  </div>
                  <p className="font-sans text-sm text-slate-200 leading-relaxed">{tab.body}</p>
                  <div className="pt-2 border-t border-[#1d2938] text-[11px] text-slate-400">
                    Derived Deck Intersection Apex: 12.763277 in above crank centerline (supersedes stale 12.765&quot;).
                  </div>
                </div>
              );
            })()}
            <RealisticPartViewport
              model={activeBlockTabId === 'solenoids' || activeBlockTabId === 'heads' ? 'camless-head' : activeBlockTabId === 'valley' ? 'blower-manifold' : 'orange-block'}
              heightClass="h-[240px]"
            />
          </div>
        </section>
      )}

      {/* SECTION 4: Manifold Sequence (Section 6 — 16 Modules) */}
      {studioSection === 'manifold-seq' && (
        <section className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-4">
          <div className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
            <div className="px-4 py-3 border-b border-[#243244] bg-[#101721] flex justify-between font-mono text-xs">
              <span className="text-sky-300 font-semibold">
                MANIFOLD SEQUENCE — SECTION 6 (16 MODULES)
              </span>
              <span className="text-slate-400">Weiand #7136 / Performer 60909</span>
            </div>
            <div className="divide-y divide-[#1b2736] font-mono text-xs">
              {MANIFOLD_SEQUENCE_16.map((m) => (
                <div key={m.step} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500 tabular-nums w-6">{String(m.step).padStart(2, '0')}</span>
                    <span className="text-slate-100">{m.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ProvenanceTagBadge tag={m.provenance} />
                    <span
                      className={`text-[11px] font-semibold ${
                        m.status === 'VERIFIED'
                          ? 'text-emerald-400'
                          : m.status === 'NOT YET WORKING'
                            ? 'text-rose-400'
                            : m.status === "NEEDING RAY'S MEASUREMENT"
                              ? 'text-amber-300'
                              : 'text-sky-300'
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[#243244] bg-[#0e151f] rounded-md p-3.5 space-y-3 font-mono text-xs">
            <div className="text-sky-300 font-semibold">WEIAND 6-71 (#7136) PBR MODEL</div>
            <RealisticPartViewport model="blower-manifold" heightClass="h-[240px]" />
            <div className="text-[11px] text-rose-300 border border-rose-500/40 bg-rose-950/20 p-2.5 rounded-sm">
              Items 15–16 (CMM Probe &amp; Live 5-Axis CNC stream) are explicitly NOT YET WORKING.
            </div>
          </div>
        </section>
      )}

      {/* SECTION 5: Dyno Lab & Powertrain */}
      {studioSection === 'dyno-powertrain' && (
        <section className="border border-[#243244] bg-[#0b1017] rounded-md p-4 space-y-4 font-mono text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243244] pb-3">
            <div>
              <h3 className="text-sky-300 font-semibold">DYNO LAB &amp; POWERTRAIN ANALYZER</h3>
              <p className="text-[11px] text-slate-400">
                Compare Prototype Rev B (275 hp), Ray&apos;s Verified Carb (385 HP), and Provisional MPFI (408 HP)
              </p>
            </div>
            <div className="flex gap-1.5">
              {[
                { id: 'revb' as const, label: 'Rev B Tune (275 HP)' },
                { id: 'carb' as const, label: "Ray's Carb (385 HP)" },
                { id: 'mpfi' as const, label: 'MPFI (408 HP PROVISIONAL)' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDynoMode(opt.id)}
                  className={`px-2.5 py-1 border rounded-sm cursor-pointer ${
                    dynoMode === opt.id
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-[#0e151f] border-[#243244] text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 tabular-nums">
            <div className="border border-[#243244] bg-[#0e151f] p-3 rounded-sm">
              <div className="text-[10px] text-slate-400">ACTIVE CURVE</div>
              <div className="text-slate-100 font-semibold mt-1">{dynoOutput.label}</div>
              <div className="text-[10px] text-amber-300 mt-1">{dynoOutput.note}</div>
            </div>
            <div className="border border-[#243244] bg-[#0e151f] p-3 rounded-sm">
              <div className="text-[10px] text-slate-400">PEAK HORSEPOWER</div>
              <div className="text-lg text-sky-300 font-bold mt-1">{dynoOutput.hp} HP</div>
            </div>
            <div className="border border-[#243244] bg-[#0e151f] p-3 rounded-sm">
              <div className="text-[10px] text-slate-400">PEAK TORQUE</div>
              <div className="text-lg text-emerald-300 font-bold mt-1">{dynoOutput.tq} lb-ft</div>
            </div>
            <div className="border border-[#243244] bg-[#0e151f] p-3 rounded-sm">
              <div className="text-[10px] text-slate-400">AXLE TORQUE ({selectedTrans.id} × {axleRatio.toFixed(2)})</div>
              <div className="text-lg text-amber-300 font-bold mt-1">{axleTorque.toFixed(0)} lb-ft</div>
              <input
                type="range"
                min={2.73}
                max={4.88}
                step={0.05}
                value={axleRatio}
                onChange={(e) => setAxleRatio(Number(e.target.value))}
                className="cad-slider w-full mt-1"
              />
            </div>
          </div>
        </section>
      )}

      {/* SECTION 6: Future Draw + Auto Matrix */}
      {studioSection === 'future-draw' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
          {FUTURE_DRAW_MODULES.map((m) => (
            <div key={m.id} className="border border-[#243244] bg-[#0b1017] p-4 rounded-md space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sky-300 font-semibold">{m.title}</span>
                <span
                  className={`text-[11px] font-semibold ${
                    m.status === 'ACTIVE'
                      ? 'text-emerald-400'
                      : m.status === 'NOT YET WORKING'
                        ? 'text-rose-400'
                        : 'text-amber-300'
                  }`}
                >
                  {m.status}
                </span>
              </div>
              <div className="text-[10px] text-slate-500">{m.packet}</div>
              <p className="font-sans text-slate-300">{m.note}</p>
            </div>
          ))}
        </section>
      )}

      {/* SECTION 7: CAD Modules, specLedger & selfCheck */}
      {studioSection === 'cad-modules' && (
        <div className="space-y-4 font-mono text-xs">
          {/* 6 Active CAD Modules */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {CAD_MODULES_REGISTRY.map((mod) => (
              <div key={mod.id} className="border border-[#243244] bg-[#0b1017] p-3.5 rounded-md space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-sky-300 font-semibold">{mod.name}</span>
                  <span className="text-emerald-400 text-[10px] font-semibold">{mod.status}</span>
                </div>
                <div className="text-[10px] text-amber-300">Location: {mod.where}</div>
                <p className="font-sans text-[11px] text-slate-300">{mod.description}</p>
              </div>
            ))}
          </div>

          {/* selfCheck Automated Integrity Panel */}
          <section className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#243244] bg-[#101721] flex justify-between">
              <span className="text-emerald-300 font-semibold">
                selfCheck — LIVE ENGINEERING CONSISTENCY AUDIT ({selfChecks.length} CHECKS)
              </span>
              <span className="text-slate-400">PASS / UNVERIFIED</span>
            </div>
            <div className="divide-y divide-[#1b2736]">
              {selfChecks.map((chk) => (
                <div key={chk.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-slate-100 font-semibold">{chk.label}</div>
                    <div className="text-[11px] text-slate-400">{chk.detail}</div>
                  </div>
                  <span
                    className={`font-semibold ${
                      chk.status === 'PASS' ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {chk.status}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* specLedger Provenance Table */}
          <section className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#243244] bg-[#101721] flex flex-wrap items-center justify-between gap-2">
              <span className="text-sky-300 font-semibold">
                specLedger — PROVENANCE-TAGGED DIMENSION LEDGER ({filteredLedger.length})
              </span>
              <div className="flex flex-wrap gap-1">
                {(['ALL', 'SOURCED', 'DERIVED', 'CONCEPT', "NEEDING RAY'S MEASUREMENT"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setLedgerFilter(f)}
                    className={`px-2 py-0.5 text-[10px] border rounded-sm cursor-pointer ${
                      ledgerFilter === f
                        ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                        : 'bg-[#0b1017] border-[#243244] text-slate-300'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#243244] bg-[#111925] text-[10px] text-slate-400">
                    <th className="py-2 px-3">CATEGORY</th>
                    <th className="py-2 px-3">PARAMETER</th>
                    <th className="py-2 px-3">VALUE</th>
                    <th className="py-2 px-3">PART / REF</th>
                    <th className="py-2 px-3">PROVENANCE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b2736] text-xs">
                  {filteredLedger.map((row) => (
                    <tr key={row.id} className="hover:bg-[#101823]">
                      <td className="py-2 px-3 text-slate-400">{row.category}</td>
                      <td className="py-2 px-3 text-slate-100">{row.parameter}</td>
                      <td className="py-2 px-3 text-sky-300 tabular-nums">{row.value}</td>
                      <td className="py-2 px-3 text-slate-300">{row.partNumber}</td>
                      <td className="py-2 px-3">
                        <ProvenanceTagBadge tag={row.provenance} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 8: Tools (12 Engineering Lessons) */}
      {studioSection === 'tools-lessons' && (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 font-mono text-xs">
          {AEROFORGE_LESSONS_12.map((lesson) => (
            <div key={lesson.num} className="border border-[#243244] bg-[#0b1017] p-3.5 rounded-md space-y-1.5">
              <div className="text-sky-300 font-semibold">
                LESSON {String(lesson.num).padStart(2, '0')} · {lesson.title}
              </div>
              <p className="font-sans text-xs text-slate-300 leading-relaxed">{lesson.summary}</p>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
