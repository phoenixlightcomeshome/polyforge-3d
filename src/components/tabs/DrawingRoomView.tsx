import { useMemo, useState } from 'react';
import { ArrowLeft, Box, Download, Eye, FileText, Layers, Ruler, ShieldAlert } from 'lucide-react';
import {
  DRAWING_ROOM_DETAILS,
  DRAWINGS_REGISTER,
  MANIFOLD_FIT_DATA,
  RAYS_VERIFIED_BASELINE,
} from '../../data/sbc350Data';
import {
  DRAWING_ROOM_CRITICAL_FEATURES,
  DRAWING_ROOM_MATERIALS_BREAKDOWN,
} from '../../data/aeroforgeCatalog';
import { PolyForgeStudioState, ProjectionAngle } from '../../types/polyforgeStudio';
import { EvaluatedSolidSpecs } from '../../utils/studioEngine';
import { generateDrawingRoomBlueprintSvg } from '../../utils/engineSimulation';
import { triggerTextFileDownload } from '../../utils/exportGenerators';
import {
  auditEngineVerification,
  computeEngineDerivedSpecs,
  ParametricEngineSpec,
  resolveParametricEngine,
} from '../../data/parametricEngines';
import {
  auditPartKnowledgeVerification,
  AutoPartKnowledgeItem,
} from '../../data/autoPartsKnowledge';
import { UploadedImageAsset } from '../../data/sharedAssets';
import { FutureDrawWorkspace, exportSvgStringAsPng } from '../shared/FutureDrawWorkspace';
import { RealisticEngineViewport } from '../three/RealisticEngineViewport';
import { PreviewPartModel, RealisticPartViewport } from '../three/RealisticPartViewport';

type RoomTab = 'View' | 'Measure' | 'Notes' | 'Export' | 'ISO 128 Blueprint' | 'Future Draw';

const ROOM_TABS: Array<{ id: RoomTab; icon: typeof Eye }> = [
  { id: 'View', icon: Eye },
  { id: 'Measure', icon: Ruler },
  { id: 'Notes', icon: FileText },
  { id: 'Export', icon: Download },
  { id: 'ISO 128 Blueprint', icon: Layers },
  { id: 'Future Draw', icon: ShieldAlert },
];

const SHEET_TO_PBR_MODEL: Record<string, { model: PreviewPartModel; benchPartId: string }> = {
  'SHT-01': { model: 'gasket-mls', benchPartId: 'block' },
  'SHT-02': { model: 'intake-gasket', benchPartId: 'intake' },
  'SHT-03': { model: 'cylinder-bore', benchPartId: 'block' },
  'SHT-04': { model: 'orange-block', benchPartId: 'block' },
  'SHT-05': { model: 'header-flange', benchPartId: 'headers' },
  'SHT-06': { model: 'orange-block', benchPartId: 'pulleys' },
  'SHT-07': { model: 'camless-head', benchPartId: 'camless-heads' },
  'SHT-08': { model: 'blower-manifold', benchPartId: 'intake' },
};

const ISO_SCALES = ['1:50', '1:20', '1:10', '1:5', '1:2', '1:1'];

interface DrawingRoomViewProps {
  sheetNo: string;
  onSelectSheet: (sheetNo: string) => void;
  onBackToRegister: () => void;
  onJumpToBenchPart?: (partId: string) => void;
  selectedEngineId?: string;
  loadedEngineSpec?: ParametricEngineSpec;
  loadedAutoPart?: AutoPartKnowledgeItem | null;
  uploadedImages?: UploadedImageAsset[];
  activeReferenceImageId?: string | null;
  studioState?: PolyForgeStudioState;
  solidSpecs?: EvaluatedSolidSpecs;
}

export function DrawingRoomView({
  sheetNo,
  onSelectSheet,
  onBackToRegister,
  onJumpToBenchPart,
  selectedEngineId = 'SBC 350',
  loadedEngineSpec,
  loadedAutoPart = null,
  uploadedImages = [],
  activeReferenceImageId = null,
  studioState,
  solidSpecs,
}: DrawingRoomViewProps) {
  const effectiveEngine = useMemo(
    () => loadedEngineSpec ?? resolveParametricEngine(selectedEngineId),
    [loadedEngineSpec, selectedEngineId],
  );
  const derivedEngine = useMemo(() => computeEngineDerivedSpecs(effectiveEngine), [effectiveEngine]);
  const engineAudit = useMemo(() => auditEngineVerification(effectiveEngine), [effectiveEngine]);
  const partAudit = useMemo(
    () => (loadedAutoPart ? auditPartKnowledgeVerification(loadedAutoPart) : null),
    [loadedAutoPart],
  );
  const activeUploadedRef = uploadedImages.find((im) => im.id === activeReferenceImageId) ?? null;
  const [roomTab, setRoomTab] = useState<RoomTab>('View');
  const [showDatums, setShowDatums] = useState(true);
  const [exportNote, setExportNote] = useState<string | null>(null);

  // ISO 128 / ASME Y14.5 Blueprint interactive controls & 9 toggles
  const [isoStandard, setIsoStandard] = useState<'ASME Y14.5-2018' | 'ISO 128-20'>('ASME Y14.5-2018');
  const [isoScale, setIsoScale] = useState<string>('1:5');
  const [isoProjection, setIsoProjection] = useState<ProjectionAngle>('Third-Angle');
  const [toggleSheet, setToggleSheet] = useState(true);
  const [toggleReference, setToggleReference] = useState(true);
  const [toggleShowroom, setToggleShowroom] = useState(false);
  const [toggleCadModules, setToggleCadModules] = useState(true);
  const [toggleTools, setToggleTools] = useState(true);
  const [toggleDimensions, setToggleDimensions] = useState(true);
  const [toggleHiddenSpars, setToggleHiddenSpars] = useState(true);
  const [toggleCenterlines, setToggleCenterlines] = useState(true);
  const [toggleCadBlueprint, setToggleCadBlueprint] = useState(true);

  const sheet =
    DRAWINGS_REGISTER.find((s) => s.sheetNo === sheetNo) ?? DRAWINGS_REGISTER[0];
  const detail =
    DRAWING_ROOM_DETAILS[sheet.sheetNo] ?? DRAWING_ROOM_DETAILS['SHT-01'];
  const pbrMapping = SHEET_TO_PBR_MODEL[sheet.sheetNo] ?? SHEET_TO_PBR_MODEL['SHT-01'];

  const totalBreakdownMass = DRAWING_ROOM_MATERIALS_BREAKDOWN.reduce((s, r) => s + r.massLbs, 0);
  const cgStationIn = Number(((solidSpecs?.widthIn ?? 19.685) * 0.485 + 12.4).toFixed(2));

  const isoBlueprintSvg = useMemo(
    () =>
      generateDrawingRoomBlueprintSvg({
        title: `${sheet.sheetNo} · ${sheet.title} (${effectiveEngine.name})`,
        standard: isoStandard,
        projection: isoProjection,
        scale: isoScale,
        sheetSize: 'A2',
        showDimensions: toggleDimensions,
        showHiddenSpars: toggleHiddenSpars,
        showCenterlines: toggleCenterlines,
        cadBlueprintStyle: toggleCadBlueprint,
        massLbs: Number(totalBreakdownMass.toFixed(1)),
        safetyFactor: 2.34,
        cgStationIn,
        deckApexIn: derivedEngine.deckApexIn ?? MANIFOLD_FIT_DATA.derivedDeckApexIn,
        engineLabel: `${effectiveEngine.name} · ${effectiveEngine.boreIn.toFixed(3)}"×${effectiveEngine.strokeIn.toFixed(3)}" · ${effectiveEngine.layout}-${effectiveEngine.cylinders}`,
      }),
    [
      sheet.sheetNo,
      sheet.title,
      effectiveEngine,
      derivedEngine.deckApexIn,
      isoStandard,
      isoProjection,
      isoScale,
      toggleDimensions,
      toggleHiddenSpars,
      toggleCenterlines,
      toggleCadBlueprint,
      totalBreakdownMass,
      cgStationIn,
    ],
  );

  const handleExportBlueprintSvg = () => {
    const filename = `${sheet.sheetNo}_${isoStandard.replace(/\s+/g, '_')}.svg`;
    triggerTextFileDownload(filename, isoBlueprintSvg, 'image/svg+xml');
    setExportNote(`Exported ISO/ASME Blueprint SVG: ${filename}`);
  };

  const handleExportBlueprintPng = () => {
    const filename = `${sheet.sheetNo}_${isoStandard.replace(/\s+/g, '_')}.png`;
    exportSvgStringAsPng(isoBlueprintSvg, filename);
    setExportNote(`Rendered PNG raster (${filename}, 1200×720) to downloads.`);
  };

  const handleExportSheetJson = () => {
    const payload = JSON.stringify(
      {
        studio: 'QUANTUM STUDIO — SBC 350 REV B PROTOTYPE',
        module: 'drawingRoom',
        sheet,
        detail,
        notToScale: true,
        exportedAt: new Date().toISOString(),
      },
      null,
      2,
    );
    const filename = `${sheet.sheetNo}_${sheet.partNumber}_drawing_packet.json`;
    triggerTextFileDownload(filename, payload, 'application/json');
    setExportNote(`Exported ${filename} (${payload.length} bytes)`);
  };

  const handleExportSheetSpecTxt = () => {
    const content = [
      `QUANTUM STUDIO — SBC 350 REV B PROTOTYPE`,
      `DRAWING ROOM SHEET: ${sheet.sheetNo} — ${sheet.title}`,
      `PART NUMBER: ${sheet.partNumber} | REV: ${sheet.rev} | DATE: ${sheet.date} | SCALE: ${sheet.scale} (NOT TO SCALE)`,
      `STATUS: ${sheet.status}`,
      ``,
      `SUMMARY: ${detail.summary}`,
      `DIMENSIONS: ${detail.primaryDims}`,
      `TOLERANCES: ${detail.tolerances}`,
      `MEASURE READOUT: ${detail.measureReadout}`,
      ``,
      `ENGINEERING NOTES:`,
      ...detail.notes.map((n, idx) => `  ${idx + 1}. ${n}`),
    ].join('\n');
    const filename = `${sheet.sheetNo}_${sheet.partNumber}_spec.txt`;
    triggerTextFileDownload(filename, content, 'text/plain');
    setExportNote(`Exported ${filename} (${content.length} bytes)`);
  };

  const renderPartSchematic = () => {
    switch (sheet.sheetNo) {
      case 'SHT-01':
        return (
          <g>
            <rect x="90" y="95" width="460" height="190" rx="14" fill="rgba(56,189,248,0.06)" stroke="#38bdf8" strokeWidth="2.2" />
            {[160, 265, 370, 475].map((cx, i) => (
              <g key={cx}>
                <circle cx={cx} cy="190" r="36" fill="#090d12" stroke="#38bdf8" strokeWidth="1.8" />
                <text x={cx} y="194" fill="#94a3b8" fontSize="10" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
                  CYL {i + 1}
                </text>
              </g>
            ))}
            {[140, 320, 500].map((hx) => (
              <circle key={hx} cx={hx} cy="122" r="9" fill="#090d12" stroke="#cbd5e1" strokeWidth="1.5" />
            ))}
            <text x="320" y="76" fill="#e2e8f0" fontSize="11" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
              24.00&quot; × 10.00&quot; × 0.25&quot; · 3-HOLE Ø0.75&quot;
            </text>
            <text x="320" y="312" fill="#f59e0b" fontSize="11" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
              TDC HEIGHT UNMEASURED · uncalibrated — do not quote tolerances
            </text>
          </g>
        );
      case 'SHT-02':
        return (
          <g>
            <rect x="85" y="120" width="470" height="140" rx="8" fill="rgba(245,158,11,0.06)" stroke="#f59e0b" strokeWidth="2.2" />
            {[145, 225, 415, 495].map((px) => (
              <rect key={px} x={px - 22} y="152" width="44" height="76" rx="4" fill="#090d12" stroke="#f59e0b" strokeWidth="1.8" />
            ))}
            <rect x="295" y="160" width="50" height="60" rx="4" fill="none" stroke="#94a3b8" strokeDasharray="4 3" strokeWidth="1.3" />
            <text x="320" y="96" fill="#fbbf24" fontSize="11" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
              PROVISIONAL: 1.28&quot; × 2.09&quot; RECTANGULAR PORT — Verify fitment before quoting
            </text>
            <text x="320" y="295" fill="#fb7185" fontSize="11" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
              Manifold Height — MEASUREMENT NEEDED
            </text>
          </g>
        );
      case 'SHT-03':
        return (
          <g>
            <circle cx="240" cy="190" r="88" fill="rgba(244,63,94,0.06)" stroke="#fb7185" strokeWidth="2.2" />
            <circle cx="240" cy="190" r="72" fill="#090d12" stroke="#94a3b8" strokeDasharray="5 4" strokeWidth="1.5" />
            <line x1="152" y1="190" x2="328" y2="190" stroke="#fbbf24" strokeWidth="1.4" />
            <line x1="240" y1="102" x2="240" y2="278" stroke="#64748b" strokeDasharray="4 3" strokeWidth="1.1" />
            <rect x="370" y="120" width="180" height="140" fill="#0c131d" stroke="#263549" />
            <text x="460" y="155" fill="#fb7185" fontSize="11" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
              Bore Diameter:
            </text>
            <text x="460" y="175" fill="#fb7185" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
              MEASUREMENT NEEDED
            </text>
            <text x="460" y="210" fill="#fbbf24" fontSize="10" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
              TDC HEIGHT UNMEASURED
            </text>
            <text x="460" y="230" fill="#fbbf24" fontSize="10" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
              Head Diameter: UNMEASURED
            </text>
          </g>
        );
      case 'SHT-05':
        return (
          <g>
            <rect x="100" y="135" width="440" height="110" rx="10" fill="rgba(56,189,248,0.06)" stroke="#38bdf8" strokeWidth="2.2" />
            {[160, 265, 375, 480].map((cx) => (
              <g key={cx}>
                <rect x={cx - 24} y="166" width="48" height="48" rx="10" fill="#090d12" stroke="#38bdf8" strokeWidth="1.8" />
                <circle cx={cx - 34} cy="190" r="6" fill="#090d12" stroke="#cbd5e1" strokeWidth="1.3" />
                <circle cx={cx + 34} cy="190" r="6" fill="#090d12" stroke="#cbd5e1" strokeWidth="1.3" />
              </g>
            ))}
            <text x="320" y="108" fill="#34d399" fontSize="11" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
              CALIBRATED FLANGE WIDTH 2.50&quot; · 0.375&quot; THICK 304SS
            </text>
          </g>
        );
      default:
        return (
          <g>
            <rect x="120" y="110" width="400" height="160" rx="12" fill="rgba(56,189,248,0.06)" stroke="#38bdf8" strokeWidth="2" />
            <circle cx="220" cy="190" r="44" fill="#090d12" stroke="#38bdf8" strokeWidth="1.8" />
            <circle cx="420" cy="190" r="44" fill="#090d12" stroke="#38bdf8" strokeWidth="1.8" />
            <line x1="220" y1="190" x2="420" y2="190" stroke="#64748b" strokeDasharray="5 4" strokeWidth="1.3" />
            <text x="320" y="92" fill="#e2e8f0" fontSize="11" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
              {detail.primaryDims}
            </text>
          </g>
        );
    }
  };

  return (
    <div className="space-y-4">
      <div className="border border-[#243244] bg-[#0e151f] rounded-md overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#243244] bg-[#101721]">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onBackToRegister}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-xs bg-[#0b1017] border border-[#2a3a4f] text-slate-200 hover:border-sky-400 rounded-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Drawings
            </button>
            <div>
              <h2 className="font-mono text-xs font-semibold tracking-wider text-sky-300">
                DRAWING ROOM — {sheet.sheetNo}: {sheet.title}
              </h2>
              <p className="font-mono text-[11px] text-slate-400">
                Module: drawingRoom · {sheet.partNumber}
                {sheet.partNumber.startsWith('QF-') ? ' (placeholder)' : ''} · {sheet.rev} · Scale {sheet.scale}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {onJumpToBenchPart && (
              <button
                type="button"
                onClick={() => onJumpToBenchPart(pbrMapping.benchPartId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-xs border border-sky-500/50 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 rounded-sm cursor-pointer"
              >
                <Box className="w-3.5 h-3.5" />
                Inspect in 3D Bench
              </button>
            )}
            <label htmlFor="drawing-room-sheet-select" className="font-mono text-[11px] text-slate-400">
              SHEET
            </label>
            <select
              id="drawing-room-sheet-select"
              value={sheet.sheetNo}
              onChange={(e) => onSelectSheet(e.target.value)}
              className="px-2.5 py-1.5 font-mono text-xs bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm focus:outline-none focus:border-sky-400"
            >
              {DRAWINGS_REGISTER.map((item) => (
                <option key={item.sheetNo} value={item.sheetNo}>
                  {item.sheetNo} — {item.title}
                </option>
              ))}
            </select>
            <span
              className={`font-mono text-xs font-semibold whitespace-nowrap ${
                sheet.status === 'VERIFIED'
                  ? 'text-emerald-400'
                  : sheet.status === 'PROVISIONAL'
                    ? 'text-amber-400'
                    : 'text-rose-400'
              }`}
            >
              {sheet.status}
            </span>
          </div>
        </div>

        {/* Always-Visible Plain-Verb Room Tabs */}
        <div
          role="tablist"
          aria-label="Drawing Room Tools"
          className="flex flex-wrap items-center gap-1.5 px-4 py-2 bg-[#0b1017] border-b border-[#1b2736]"
        >
          {ROOM_TABS.map(({ id, icon: Icon }) => {
            const active = roomTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRoomTab(id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 font-mono text-xs rounded-sm border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                    : 'bg-[#101721] border-[#243244] text-slate-300 hover:border-slate-500'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {id}
              </button>
            );
          })}
        </div>
      </div>

      {roomTab === 'View' && (
        <section className="grid grid-cols-1 xl:grid-cols-[1fr_300px] gap-4">
          <div className="border border-[#2a3b50] bg-[#0b1017] rounded-md p-4">
            <div className="border-2 border-[#364b63] bg-[#080d14] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-3 border-b border-[#243244] font-mono text-xs">
                <span className="text-sky-300 font-semibold">
                  {sheet.sheetNo} · {sheet.title} ({sheet.partNumber})
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowDatums((v) => !v)}
                    className="px-2 py-0.5 border border-[#2b3c50] text-[11px] text-slate-300 hover:border-sky-400 rounded-sm cursor-pointer"
                  >
                    {showDatums ? 'Hide Datums' : 'Show Datums'}
                  </button>
                  <span className="border border-amber-500/60 bg-amber-950/30 text-amber-300 px-2 py-0.5 text-[11px] font-semibold">
                    NOT TO SCALE
                  </span>
                </div>
              </div>

              <svg viewBox="0 0 850 390" className="w-full h-auto cad-grid-bg border border-[#1f2c3c]">
                {showDatums && (
                  <g opacity="0.75">
                    <line x1="30" y1="190" x2="585" y2="190" stroke="#334155" strokeDasharray="6 4" strokeWidth="1" />
                    <line x1="310" y1="35" x2="310" y2="345" stroke="#334155" strokeDasharray="6 4" strokeWidth="1" />
                    <rect x="44" y="178" width="24" height="24" fill="#0d1520" stroke="#38bdf8" strokeWidth="1.2" />
                    <text x="56" y="194" fill="#38bdf8" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
                      A
                    </text>
                  </g>
                )}

                {renderPartSchematic()}

                <g transform="translate(595, 222)">
                  <rect x="0" y="0" width="240" height="150" fill="#0d1520" stroke="#364b63" strokeWidth="1.5" />
                  <line x1="0" y1="34" x2="240" y2="34" stroke="#2b3c50" />
                  <line x1="0" y1="68" x2="240" y2="68" stroke="#2b3c50" />
                  <line x1="0" y1="106" x2="240" y2="106" stroke="#2b3c50" />
                  <text x="10" y="15" fill="#94a3b8" fontSize="9" fontFamily="IBM Plex Mono, monospace">
                    QUANTUM STUDIO — SBC 350 REV B
                  </text>
                  <text x="10" y="28" fill="#f1f5f9" fontSize="10" fontWeight="bold" fontFamily="IBM Plex Mono, monospace">
                    {sheet.title}
                  </text>
                  <text x="10" y="48" fill="#94a3b8" fontSize="9" fontFamily="IBM Plex Mono, monospace">
                    PART NO: {sheet.partNumber}
                  </text>
                  <text x="10" y="61" fill="#38bdf8" fontSize="9" fontFamily="IBM Plex Mono, monospace">
                    SHEET {sheet.sheetNo} · {sheet.rev} · {sheet.date}
                  </text>
                  <text x="10" y="84" fill="#cbd5e1" fontSize="9" fontFamily="IBM Plex Mono, monospace">
                    SCALE: {sheet.scale} (NOT TO SCALE)
                  </text>
                  <text x="10" y="99" fill="#fbbf24" fontSize="9" fontFamily="IBM Plex Mono, monospace">
                    STATUS: {sheet.status}
                  </text>
                  <text x="10" y="122" fill="#94a3b8" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">
                    TOL: {detail.tolerances.length > 34 ? `${detail.tolerances.slice(0, 34)}…` : detail.tolerances}
                  </text>
                  <text x="10" y="138" fill="#64748b" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">
                    ALL DIMS IN INCHES · THIRD ANGLE
                  </text>
                </g>
              </svg>

              <p className="font-mono text-xs text-slate-300 mt-3">{detail.summary}</p>
            </div>
          </div>

          <div className="border border-[#243244] bg-[#0e151f] rounded-md p-3 flex flex-col gap-3 font-mono text-xs">
            <div className="text-sky-300 font-semibold">
              {loadedAutoPart ? `3D LOADED PART: ${loadedAutoPart.partNumber}` : '3D STUDIO PBR MODEL'}
            </div>
            <RealisticPartViewport
              model={pbrMapping.model}
              autoPart={loadedAutoPart}
              heightClass="h-[220px]"
            />
            <div className="text-[11px] text-slate-400">
              Engine: <span className="text-slate-200">{effectiveEngine.name}</span> · Bidirectionally linked to{' '}
              <span className="text-slate-200">{loadedAutoPart?.assemblyPartIdMatch ?? pbrMapping.benchPartId}</span>.
            </div>
            {activeUploadedRef && (
              <div className="border border-[#243244] bg-[#090e15] p-2 rounded-sm space-y-1">
                <div className="text-[10px] text-amber-300 font-semibold">
                  DESIGN DRAWER PHOTO REF: {activeUploadedRef.name}
                </div>
                <img src={activeUploadedRef.dataUrl} alt={activeUploadedRef.name} className="w-full h-24 object-cover rounded-xs" />
              </div>
            )}
          </div>
        </section>
      )}

      {roomTab === 'Measure' && (
        <section className="border border-[#243244] bg-[#0b1017] rounded-md p-4 font-mono text-xs space-y-4">
          <h3 className="text-sky-300 font-semibold">
            DRAWING ROOM — DIMENSIONAL &amp; TOLERANCE READOUT ({sheet.sheetNo})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="border border-[#243244] bg-[#0e151f] p-3.5 rounded-sm">
              <div className="text-[10px] text-slate-400">PRIMARY GEOMETRY</div>
              <div className="text-slate-100 font-semibold mt-1">{detail.primaryDims}</div>
            </div>
            <div className="border border-[#243244] bg-[#0e151f] p-3.5 rounded-sm">
              <div className="text-[10px] text-slate-400">TOLERANCE CALLOUTS</div>
              <div className="text-sky-300 font-semibold mt-1">{detail.tolerances}</div>
            </div>
            <div className="border border-amber-500/40 bg-amber-950/15 p-3.5 rounded-sm">
              <div className="text-[10px] text-amber-300">CALIBRATION &amp; PROBE STATUS</div>
              <div className="text-amber-200 font-semibold mt-1">{detail.measureReadout}</div>
            </div>
          </div>
        </section>
      )}

      {roomTab === 'Notes' && (
        <section className="border border-[#243244] bg-[#0b1017] rounded-md p-4 font-mono text-xs space-y-3">
          <h3 className="text-sky-300 font-semibold">
            ENGINEERING &amp; SHOP NOTES ({sheet.sheetNo} — {sheet.title})
          </h3>
          <ul className="space-y-2">
            {detail.notes.map((note, idx) => (
              <li
                key={idx}
                className="border border-[#243244] bg-[#0e151f] px-3.5 py-2.5 rounded-sm text-slate-200"
              >
                <span className="text-sky-400 mr-2">{idx + 1}.</span>
                {note}
              </li>
            ))}
          </ul>
        </section>
      )}

      {roomTab === 'Export' && (
        <section className="border border-[#243244] bg-[#0b1017] rounded-md p-4 font-mono text-xs space-y-4">
          <div>
            <h3 className="text-sky-300 font-semibold">
              EXPORT DRAWING ROOM PACKAGE ({sheet.sheetNo})
            </h3>
            <p className="text-slate-400 mt-1">
              Download technical sheet metadata or shop specification sheet for {sheet.partNumber}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExportSheetJson}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-sky-500/15 border border-sky-500/60 text-sky-300 hover:bg-sky-500/25 rounded-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Sheet MBD JSON
            </button>
            <button
              type="button"
              onClick={handleExportSheetSpecTxt}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#101721] border border-[#2a3b50] text-slate-200 hover:border-sky-400 rounded-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Sheet Spec (.txt)
            </button>
          </div>

          {exportNote && (
            <div className="border border-emerald-500/40 bg-emerald-950/20 px-3 py-2 rounded-sm text-emerald-300">
              {exportNote}
            </div>
          )}
        </section>
      )}

      {roomTab === 'ISO 128 Blueprint' && (
        <section
          data-testid="drawing-room-iso-blueprint"
          className="space-y-4 font-mono text-xs"
        >
          {/* Top Standard / Scale / Projection / Export Bar */}
          <div className="border border-[#243244] bg-[#0e151f] rounded-md p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300">
                STANDARD
                <select
                  aria-label="Blueprint Drawing Standard"
                  data-testid="iso-standard-select"
                  value={isoStandard}
                  onChange={(e) => setIsoStandard(e.target.value as 'ASME Y14.5-2018' | 'ISO 128-20')}
                  className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-sky-300 rounded-sm"
                >
                  <option value="ASME Y14.5-2018">ASME Y14.5-2018</option>
                  <option value="ISO 128-20">ISO 128-20</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300">
                SCALE
                <select
                  aria-label="Blueprint Scale"
                  data-testid="iso-scale-select"
                  value={isoScale}
                  onChange={(e) => setIsoScale(e.target.value)}
                  className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                >
                  {ISO_SCALES.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </label>

              <select
                aria-label="Blueprint Projection Method"
                data-testid="iso-projection-select"
                value={isoProjection}
                onChange={(e) => setIsoProjection(e.target.value as ProjectionAngle)}
                className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-amber-300 rounded-sm"
              >
                <option value="Third-Angle">Third-Angle</option>
                <option value="First-Angle">First-Angle</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="iso-export-svg"
                onClick={handleExportBlueprintSvg}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-sky-500 text-slate-950 font-bold rounded-sm hover:bg-sky-400 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export SVG
              </button>
              <button
                type="button"
                data-testid="iso-export-png"
                onClick={handleExportBlueprintPng}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-sky-500/50 bg-[#0b1017] text-sky-300 hover:bg-sky-500/15 rounded-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export PNG
              </button>
            </div>
          </div>

          {/* 9 Interactive Visibility & Layer Toggles */}
          <div className="border border-[#243244] bg-[#0b1017] rounded-md px-3 py-2 flex flex-wrap items-center gap-2">
            <span className="text-[10px] text-slate-400 mr-1">DRAWING LAYERS &amp; PANELS:</span>
            {[
              { label: 'Sheet', active: toggleSheet, toggle: () => setToggleSheet((v) => !v) },
              { label: 'Reference', active: toggleReference, toggle: () => setToggleReference((v) => !v) },
              { label: 'Showroom', active: toggleShowroom, toggle: () => setToggleShowroom((v) => !v) },
              { label: 'CAD Modules', active: toggleCadModules, toggle: () => setToggleCadModules((v) => !v) },
              { label: 'Tools', active: toggleTools, toggle: () => setToggleTools((v) => !v) },
              { label: 'Dimensions', active: toggleDimensions, toggle: () => setToggleDimensions((v) => !v) },
              { label: 'Hidden Spars', active: toggleHiddenSpars, toggle: () => setToggleHiddenSpars((v) => !v) },
              { label: 'Centerlines', active: toggleCenterlines, toggle: () => setToggleCenterlines((v) => !v) },
              { label: 'CAD Blueprint', active: toggleCadBlueprint, toggle: () => setToggleCadBlueprint((v) => !v) },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                data-testid={`iso-toggle-${item.label.toLowerCase().replace(/\s+/g, '-')}`}
                aria-pressed={item.active}
                onClick={item.toggle}
                className={`px-2 py-1 text-[11px] border rounded-sm cursor-pointer transition-colors ${
                  item.active
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                    : 'bg-[#101721] border-[#243244] text-slate-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {exportNote && (
            <div className="border border-emerald-500/40 bg-emerald-950/20 px-3 py-2 rounded-sm text-emerald-300">
              {exportNote}
            </div>
          )}

          {/* Optional Tools Inspection Strip */}
          {toggleTools && (
            <div
              data-testid="drawing-room-shop-gate"
              className={`border rounded-md px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                engineAudit.canReleaseForShop && (partAudit ? partAudit.canReleaseForShop : true)
                  ? 'border-emerald-500/40 bg-emerald-950/15'
                  : 'border-rose-500/50 bg-rose-950/25'
              }`}
            >
              <span className={engineAudit.canReleaseForShop ? 'text-amber-200' : 'text-rose-200 font-semibold'}>
                SHOP GATE &amp; INSPECTION TOOLS:{' '}
                {!engineAudit.canReleaseForShop
                  ? `LOCKED — Engine ${effectiveEngine.name} has ${engineAudit.unmappedFields.length} UNMAPPED dimension(s): ${engineAudit.unmappedFields.map((u) => u.label).join(', ')}`
                  : partAudit && !partAudit.canReleaseForShop
                    ? `LOCKED — Part ${loadedAutoPart?.name} has ${partAudit.unmappedSpecs.length} UNMAPPED spec(s).`
                    : 'Engine dimensions verified; check sheet-specific physical caliper signoff before NC Release-for-Shop.'}
              </span>
              {onJumpToBenchPart && (
                <button
                  type="button"
                  onClick={() => onJumpToBenchPart(pbrMapping.benchPartId)}
                  className="px-2.5 py-1 bg-amber-400 text-slate-950 font-bold rounded-sm hover:bg-amber-300 cursor-pointer"
                >
                  Open 3D Measurement Bench
                </button>
              )}
            </div>
          )}

          {/* Orthographic Sheet + Side Reference / Showroom / CAD Modules Panels */}
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-4">
            {toggleSheet ? (
              <div className="min-w-0 border border-[#243244] bg-[#061224] rounded-md p-2.5">
                <div className="flex flex-wrap items-center justify-between text-[10px] text-slate-300 mb-2">
                  <span className="text-sky-300 font-semibold">
                    3-VIEW ORTHOGRAPHIC PROJECTION · {isoStandard} · {isoProjection} · SCALE {isoScale}
                  </span>
                  <span className="text-emerald-300">
                    DERIVED APEX: {MANIFOLD_FIT_DATA.derivedDeckApexIn}&quot; · CG STA {cgStationIn}&quot;
                  </span>
                </div>
                <div
                  data-testid="iso-blueprint-svg-container"
                  className="w-full overflow-hidden border border-[#1f3450] rounded-xs"
                  dangerouslySetInnerHTML={{ __html: isoBlueprintSvg }}
                />
              </div>
            ) : (
              <div className="min-w-0 border border-dashed border-[#243244] bg-[#0b1017] rounded-md p-6 text-center text-slate-400">
                Sheet layer toggled off — enable &quot;Sheet&quot; above to view the 3-view orthographic blueprint.
              </div>
            )}

            <div className="min-w-0 space-y-3">
              {toggleReference && (
                <div className="border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-1.5">
                  <div className="text-sky-300 font-semibold">
                    LOADED ENGINE SPEC: {effectiveEngine.name.toUpperCase()}
                  </div>
                  <div className="text-[11px] text-slate-300 tabular-nums space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Bore × Stroke</span>
                      <span>{effectiveEngine.boreIn.toFixed(3)}&quot; × {effectiveEngine.strokeIn.toFixed(3)}&quot;</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Deck / Quench</span>
                      <span>
                        {effectiveEngine.deckHeightIn != null ? `${effectiveEngine.deckHeightIn.toFixed(3)}"` : 'UNMAPPED'} /{' '}
                        {derivedEngine.quenchIn != null ? `${derivedEngine.quenchIn.toFixed(3)}"` : 'UNMAPPED'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Derived Displacement</span>
                      <span className="text-emerald-300">{derivedEngine.displacementCid} CI ({derivedEngine.displacementLiters}L)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Peak Power / Torque</span>
                      <span className="text-amber-300">{effectiveEngine.peakHp} HP / {effectiveEngine.peakTqLbFt} TQ</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Derived Deck Apex</span>
                      <span className="text-sky-300">
                        {derivedEngine.deckApexIn != null ? `${derivedEngine.deckApexIn}"` : 'UNMAPPED'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {toggleCadModules && (
                <div className="border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-1.5">
                  <div className="text-amber-300 font-semibold">CAD MODULES &amp; KINEMATIC LOCKS</div>
                  <div className="text-[11px] text-slate-300 space-y-1">
                    <div>Cam Rule: <strong className="text-emerald-300">cam = crank × 0.5</strong> (Locked)</div>
                    <div>Firing Order: <strong className="text-slate-100">{effectiveEngine.firingOrder}</strong></div>
                    <div>Fastener Std: <strong className="text-amber-300">{effectiveEngine.fastenerStandard}</strong></div>
                    <div>GD&amp;T Datum Std: <strong className="text-slate-100">{effectiveEngine.gdtDatumStandard}</strong></div>
                  </div>
                </div>
              )}

              {toggleShowroom && (
                <div className="border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-2">
                  <div className="text-sky-300 font-semibold">3D SHOWROOM PBR VIEW</div>
                  <RealisticEngineViewport engineId={effectiveEngine} heightClass="h-[175px]" />
                  <RealisticPartViewport model={pbrMapping.model} autoPart={loadedAutoPart} heightClass="h-[130px]" />
                </div>
              )}
            </div>
          </div>

          {/* Materials Breakdown Table */}
          <div className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#243244] bg-[#101721] flex flex-wrap justify-between">
              <span className="text-sky-300 font-semibold">MATERIALS BREAKDOWN ({selectedEngineId})</span>
              <span className="text-slate-300 tabular-nums">SUBASSEMBLY MASS: {totalBreakdownMass.toFixed(1)} lbs</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#243244] bg-[#111925] text-[10px] text-slate-400">
                    <th className="py-2 px-3">SUBSYSTEM</th>
                    <th className="py-2 px-3">ALLOY / SPEC</th>
                    <th className="py-2 px-3 text-right">MASS (LBS)</th>
                    <th className="py-2 px-3 text-right">SHARE</th>
                    <th className="py-2 px-3 text-right">YIELD (KSI)</th>
                    <th className="py-2 px-3 text-right">MAX TEMP</th>
                    <th className="py-2 px-3">PROVENANCE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b2736] text-[11px] tabular-nums">
                  {DRAWING_ROOM_MATERIALS_BREAKDOWN.map((row) => (
                    <tr key={row.subsystem} className="hover:bg-[#101823]">
                      <td className="py-2 px-3 text-slate-100 font-semibold">{row.subsystem}</td>
                      <td className="py-2 px-3 text-sky-300">{row.alloy}</td>
                      <td className="py-2 px-3 text-right text-slate-200">{row.massLbs.toFixed(1)}</td>
                      <td className="py-2 px-3 text-right text-slate-400">{row.pctMass.toFixed(1)}%</td>
                      <td className="py-2 px-3 text-right text-slate-200">{row.yieldKsi}</td>
                      <td className="py-2 px-3 text-right text-amber-300">{row.maxTempF}°F</td>
                      <td className="py-2 px-3 text-emerald-300">{row.provenance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Critical-Feature Dimensions & Bilateral Tolerances Table */}
          <div className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#243244] bg-[#101721] flex flex-wrap justify-between">
              <span className="text-amber-300 font-semibold">
                CRITICAL-FEATURE DIMENSIONS &amp; GD&amp;T TOLERANCE TABLE
              </span>
              <span className="text-rose-300">NEEDING RAY&apos;S MEASUREMENT FLAGS ACTIVE</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#243244] bg-[#111925] text-[10px] text-slate-400">
                    <th className="py-2 px-3">FEATURE</th>
                    <th className="py-2 px-3">DATUM</th>
                    <th className="py-2 px-3">NOMINAL</th>
                    <th className="py-2 px-3">BILATERAL LIMITS</th>
                    <th className="py-2 px-3">GD&amp;T CALLOUT</th>
                    <th className="py-2 px-3">FINISH</th>
                    <th className="py-2 px-3">INSPECTION METHOD</th>
                    <th className="py-2 px-3">PROVENANCE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b2736] text-[11px] tabular-nums">
                  {DRAWING_ROOM_CRITICAL_FEATURES.map((row) => (
                    <tr key={row.id} className="hover:bg-[#101823]">
                      <td className="py-2 px-3 text-slate-100 font-semibold">{row.feature}</td>
                      <td className="py-2 px-3 text-slate-400">{row.datumRef}</td>
                      <td className="py-2 px-3 text-sky-300">{row.nominal}</td>
                      <td className="py-2 px-3 text-amber-300">{row.bilateralLimits}</td>
                      <td className="py-2 px-3 text-slate-200">{row.gdtSymbol}</td>
                      <td className="py-2 px-3 text-slate-300">{row.surfaceFinish}</td>
                      <td className="py-2 px-3 font-sans text-slate-300">{row.inspectionStd}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-block px-1.5 py-0.5 text-[10px] border rounded-xs whitespace-nowrap ${
                            row.provenance === "NEEDING RAY'S MEASUREMENT"
                              ? 'border-rose-500/50 bg-rose-950/30 text-rose-300 font-semibold'
                              : row.provenance === 'DERIVED'
                                ? 'border-sky-500/40 bg-sky-950/20 text-sky-300'
                                : 'border-emerald-500/40 bg-emerald-950/20 text-emerald-300'
                          }`}
                        >
                          {row.provenance}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {roomTab === 'Future Draw' && (
        <FutureDrawWorkspace
          selectedEngineId={selectedEngineId}
          loadedEngineSpec={effectiveEngine}
          loadedAutoPart={loadedAutoPart}
          studioState={studioState}
          solidSpecs={solidSpecs}
        />
      )}
    </div>
  );
}
