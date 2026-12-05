import { useMemo, useState } from 'react';
import { Download, FileCode2, FileText, Layers, Ruler, ShieldAlert } from 'lucide-react';
import { PolyForgeStudioState, ProjectionAngle, SheetSize } from '../../types/polyforgeStudio';
import { EvaluatedSolidSpecs } from '../../utils/studioEngine';
import { SPACE_PART_TEMPLATES, AEROSPACE_MATRIX_ALLOYS } from '../../data/aerospaceData';
import { MANIFOLD_FIT_DATA } from '../../data/sbc350Data';
import { DRAWING_ROOM_CRITICAL_FEATURES } from '../../data/aeroforgeCatalog';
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
import {
  generateDrawingRoomBlueprintSvg,
  generateFutureDrawDxf,
} from '../../utils/engineSimulation';
import { triggerTextFileDownload } from '../../utils/exportGenerators';

interface FutureDrawWorkspaceProps {
  selectedEngineId?: string;
  loadedEngineSpec?: ParametricEngineSpec;
  loadedAutoPart?: AutoPartKnowledgeItem | null;
  studioState?: PolyForgeStudioState;
  solidSpecs?: EvaluatedSolidSpecs;
}

type FutureDrawMenu = 'File' | 'View' | 'Annotate' | 'Standard';
type FutureDrawInfoTab = 'Description' | 'Dimensions' | 'Tolerances' | 'Revisions' | 'Notes';

const SHEET_DIMS_MM: Record<SheetSize, string> = {
  A4: '210 × 297 mm',
  A3: '297 × 420 mm',
  A2: '420 × 594 mm',
  A1: '594 × 841 mm',
  A0: '841 × 1189 mm',
};

const SCALES = ['1:1', '1:2', '1:5', '1:10', '1:20', '1:50'];
const STANDARDS = ['ASME Y14.5-2018', 'ISO 128-20', 'NASA-STD-5019'];

export function exportSvgStringAsPng(svgMarkup: string, filename: string, width = 1200, height = 720) {
  const sizedMarkup = svgMarkup.includes('width=')
    ? svgMarkup
    : svgMarkup.replace('<svg ', `<svg width="${width}" height="${height}" `);
  const blob = new Blob([sizedMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#06162b';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) {
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(pngUrl);
        }
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

export function FutureDrawWorkspace({
  selectedEngineId = 'SBC 350',
  loadedEngineSpec,
  loadedAutoPart = null,
  studioState,
  solidSpecs,
}: FutureDrawWorkspaceProps) {
  const effectiveEngine = useMemo(
    () => loadedEngineSpec ?? resolveParametricEngine(selectedEngineId),
    [loadedEngineSpec, selectedEngineId],
  );
  const derivedEngine = useMemo(
    () => computeEngineDerivedSpecs(effectiveEngine),
    [effectiveEngine],
  );
  const engineAudit = useMemo(
    () => auditEngineVerification(effectiveEngine),
    [effectiveEngine],
  );
  const partAudit = useMemo(
    () => (loadedAutoPart ? auditPartKnowledgeVerification(loadedAutoPart) : null),
    [loadedAutoPart],
  );

  const [activeMenu, setActiveMenu] = useState<FutureDrawMenu>('File');
  const [infoTab, setInfoTab] = useState<FutureDrawInfoTab>('Description');
  const [sheetSize, setSheetSize] = useState<SheetSize>('A3');
  const [scale, setScale] = useState<string>('1:2');
  const [projection, setProjection] = useState<ProjectionAngle>('Third-Angle');
  const [standard, setStandard] = useState<string>(STANDARDS[0]);
  const [showDimensions, setShowDimensions] = useState(true);
  const [showCenterlines, setShowCenterlines] = useState(true);
  const [showHiddenSpars, setShowHiddenSpars] = useState(true);
  const [cadBlueprintStyle, setCadBlueprintStyle] = useState(true);
  const [customCallout, setCustomCallout] = useState('CHECK DERIVED APEX, STANDARDS & FLANGE CLEARANCE');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const activePart = useMemo(
    () =>
      SPACE_PART_TEMPLATES.find((p) => p.id === studioState?.activeSpacePartId) ??
      SPACE_PART_TEMPLATES[0],
    [studioState?.activeSpacePartId],
  );
  const activeAlloy = useMemo(
    () =>
      AEROSPACE_MATRIX_ALLOYS.find((a) => a.id === studioState?.activeAlloyId) ??
      AEROSPACE_MATRIX_ALLOYS[0],
    [studioState?.activeAlloyId],
  );

  const widthIn = solidSpecs?.widthIn ?? (loadedAutoPart ? loadedAutoPart.dimensionsIn.lengthIn : activePart.widthIn);
  const heightIn = solidSpecs?.heightIn ?? (loadedAutoPart ? loadedAutoPart.dimensionsIn.heightIn : activePart.heightIn);
  const depthIn = solidSpecs?.depthIn ?? (loadedAutoPart ? loadedAutoPart.dimensionsIn.widthIn : activePart.depthIn);
  const volumeIn3 = solidSpecs?.volumeIn3 ?? Number((widthIn * heightIn * depthIn * 0.72).toFixed(2));
  const estMassLbs = Number((volumeIn3 * activeAlloy.densityLbIn3).toFixed(2));
  const areaSqIn = Math.max(0.25, widthIn * depthIn * 0.35);
  const stressKsi = (studioState?.spaceDesignLoadLbf ?? activePart.designLoadLbf) / 1000 / areaSqIn;
  const safetyFactor = Number(
    Math.min(18, activeAlloy.yieldKsi / Math.max(2.5, stressKsi)).toFixed(2),
  );
  const cgStationIn = Number((widthIn * 0.485 + 12.4).toFixed(2));

  const titleSubject = loadedAutoPart ? `${loadedAutoPart.partNumber} · ${loadedAutoPart.name}` : `${activePart.partNumber} · ${activePart.name}`;
  const title = `${titleSubject} (${effectiveEngine.name})`;

  const svgMarkup = useMemo(
    () =>
      generateDrawingRoomBlueprintSvg({
        title,
        standard,
        projection,
        scale,
        sheetSize,
        showDimensions,
        showHiddenSpars,
        showCenterlines,
        cadBlueprintStyle,
        massLbs: estMassLbs,
        safetyFactor,
        cgStationIn,
        deckApexIn: derivedEngine.deckApexIn ?? MANIFOLD_FIT_DATA.derivedDeckApexIn,
        engineLabel: `${effectiveEngine.name} (${derivedEngine.displacementCid} CID) + ${loadedAutoPart ? loadedAutoPart.name : activePart.name}`,
      }),
    [
      title,
      standard,
      projection,
      scale,
      sheetSize,
      showDimensions,
      showHiddenSpars,
      showCenterlines,
      cadBlueprintStyle,
      estMassLbs,
      safetyFactor,
      cgStationIn,
      derivedEngine.deckApexIn,
      derivedEngine.displacementCid,
      effectiveEngine.name,
      loadedAutoPart,
      activePart.name,
    ],
  );

  const handleExportSvg = () => {
    triggerTextFileDownload(`future-draw-${sheetSize.toLowerCase()}.svg`, svgMarkup, 'image/svg+xml');
    setExportStatus(`Exported SVG (${sheetSize}, ${scale}, ${projection}).`);
  };

  const handleExportPng = () => {
    exportSvgStringAsPng(svgMarkup, `future-draw-${sheetSize.toLowerCase()}.png`);
    setExportStatus(`Rendered PNG raster (${sheetSize}, 1200×720) to downloads.`);
  };

  const handleExportDxf = () => {
    const dxf = generateFutureDrawDxf({
      title: activePart.partNumber,
      widthIn,
      heightIn,
      depthIn,
    });
    triggerTextFileDownload(`future-draw-${sheetSize.toLowerCase()}.dxf`, dxf, 'application/dxf');
    setExportStatus(`Exported AutoCAD R12 DXF envelope (${widthIn.toFixed(3)}" × ${heightIn.toFixed(3)}").`);
  };

  return (
    <section
      data-testid="future-draw-workspace"
      className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden font-mono text-xs"
    >
      {/* Menu Header: File / View / Annotate / Standard */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#243244] bg-[#101721]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sky-300 font-bold tracking-wider">FUTURE DRAW STUDIO</span>
          <span className="text-[10px] px-1.5 py-0.5 border border-amber-500/40 bg-amber-950/25 text-amber-300 rounded-xs">
            LIVE MODEL + AEROSPACE ENVELOPE · A4–A0
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1" role="menubar" aria-label="Future Draw Menus">
          {(['File', 'View', 'Annotate', 'Standard'] as FutureDrawMenu[]).map((m) => (
            <button
              key={m}
              type="button"
              data-testid={`futuredraw-menu-${m.toLowerCase()}`}
              onClick={() => setActiveMenu(m)}
              className={`px-2.5 py-1 text-[11px] border rounded-sm cursor-pointer ${
                activeMenu === m
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-bold'
                  : 'bg-[#0b1017] border-[#243244] text-slate-200 hover:border-sky-400'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Contextual Menu Strip */}
      <div className="px-4 py-2.5 border-b border-[#1c2838] bg-[#0e151f] flex flex-wrap items-center justify-between gap-3 text-[11px]">
        {activeMenu === 'File' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="futuredraw-export-svg"
              onClick={handleExportSvg}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-sky-500 text-slate-950 font-bold rounded-sm hover:bg-sky-400 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export SVG
            </button>
            <button
              type="button"
              data-testid="futuredraw-export-png"
              onClick={handleExportPng}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#101824] border border-sky-500/50 text-sky-300 hover:bg-sky-500/15 rounded-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export PNG
            </button>
            <button
              type="button"
              data-testid="futuredraw-export-dxf"
              onClick={handleExportDxf}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#101824] border border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/15 rounded-sm cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" /> Export DXF
            </button>
            <span className="text-[10px] text-amber-300">
              No DWG export (licensed plugin); calibrated SVG/PNG/DXF active.
            </span>
          </div>
        )}

        {activeMenu === 'View' && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={showDimensions}
                onChange={(e) => setShowDimensions(e.target.checked)}
                className="accent-sky-400"
              />
              Dimensions
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={showHiddenSpars}
                onChange={(e) => setShowHiddenSpars(e.target.checked)}
                className="accent-sky-400"
              />
              Hidden Spars
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={showCenterlines}
                onChange={(e) => setShowCenterlines(e.target.checked)}
                className="accent-sky-400"
              />
              Centerlines
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={cadBlueprintStyle}
                onChange={(e) => setCadBlueprintStyle(e.target.checked)}
                className="accent-sky-400"
              />
              CAD Blueprint Style
            </label>
          </div>
        )}

        {activeMenu === 'Annotate' && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <span className="text-slate-400 text-[10px]">CALLOUT NOTE:</span>
            <input
              type="text"
              value={customCallout}
              onChange={(e) => setCustomCallout(e.target.value)}
              className="px-2.5 py-1 bg-[#090d12] border border-[#2a3b50] text-amber-200 rounded-sm w-80"
            />
          </div>
        )}

        {activeMenu === 'Standard' && (
          <div className="flex flex-wrap items-center gap-2">
            {STANDARDS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStandard(st)}
                className={`px-2 py-0.5 border rounded-sm cursor-pointer ${
                  standard === st
                    ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                    : 'bg-[#090d12] border-[#263549] text-slate-300'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        )}

        {/* Always-Visible Sheet Size (A4-A0), Scale (1:1-1:50), & Projection */}
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <label className="inline-flex items-center gap-1 text-[10px] text-slate-400">
            SHEET
            <select
              aria-label="Future Draw Sheet Size"
              data-testid="futuredraw-sheet-select"
              value={sheetSize}
              onChange={(e) => setSheetSize(e.target.value as SheetSize)}
              className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-sky-300 rounded-sm"
            >
              {(['A4', 'A3', 'A2', 'A1', 'A0'] as SheetSize[]).map((sz) => (
                <option key={sz} value={sz}>
                  {sz} ({SHEET_DIMS_MM[sz]})
                </option>
              ))}
            </select>
          </label>
          <label className="inline-flex items-center gap-1 text-[10px] text-slate-400">
            SCALE
            <select
              aria-label="Future Draw Scale"
              data-testid="futuredraw-scale-select"
              value={scale}
              onChange={(e) => setScale(e.target.value)}
              className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
            >
              {SCALES.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
          </label>
          <select
            aria-label="Future Draw Projection Angle"
            data-testid="futuredraw-projection-select"
            value={projection}
            onChange={(e) => setProjection(e.target.value as ProjectionAngle)}
            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-amber-300 rounded-sm"
          >
            <option value="Third-Angle">Third-Angle</option>
            <option value="First-Angle">First-Angle</option>
          </select>
        </div>
      </div>

      {exportStatus && (
        <div className="px-4 py-1.5 border-b border-emerald-500/30 bg-emerald-950/20 text-[11px] text-emerald-300">
          {exportStatus}
        </div>
      )}

      {/* Main Split: Blueprint Canvas + Live Inspection & Description/Dims/Tolerances/Revisions/Notes Tabs */}
      <div className="p-4 grid grid-cols-1 xl:grid-cols-[1.35fr_440px] gap-4">
        <div className="min-w-0 border border-[#243244] bg-[#061224] rounded-sm p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300">
            <span>
              {sheetSize} ({SHEET_DIMS_MM[sheetSize]}) · {scale} · {projection} · {standard}
            </span>
            <span className="text-amber-300">{customCallout}</span>
          </div>
          <div
            data-testid="futuredraw-svg-preview"
            className="w-full overflow-hidden border border-[#1f3450] rounded-xs"
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />
        </div>

        {/* Right Tabs: Description / Dimensions / Tolerances / Revisions / Notes */}
        <div className="min-w-0 border border-[#243244] bg-[#0e151f] rounded-sm flex flex-col overflow-hidden">
          <div className="flex flex-wrap border-b border-[#243244] bg-[#101721]">
            {(['Description', 'Dimensions', 'Tolerances', 'Revisions', 'Notes'] as FutureDrawInfoTab[]).map(
              (tab) => (
                <button
                  key={tab}
                  type="button"
                  data-testid={`futuredraw-tab-${tab.toLowerCase()}`}
                  onClick={() => setInfoTab(tab)}
                  className={`px-3 py-2 text-[11px] border-r border-[#1c2838] cursor-pointer ${
                    infoTab === tab
                      ? 'bg-sky-500/20 text-sky-300 font-bold'
                      : 'text-slate-300 hover:bg-[#141e2b]'
                  }`}
                >
                  {tab}
                </button>
              ),
            )}
          </div>

          <div className="p-3.5 flex-1 space-y-3 text-[11px]">
            {infoTab === 'Description' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2d3f] pb-1.5">
                  <span className="text-sky-300 font-semibold flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 shrink-0" /> LIVE MODEL + AEROSPACE ENVELOPE
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 border border-amber-500/40 text-amber-300 rounded-xs">
                    {engineAudit.canReleaseForShop && (partAudit ? partAudit.canReleaseForShop : true)
                      ? 'SOURCED / VERIFIED'
                      : 'UNVERIFIED BLOCKERS'}
                  </span>
                </div>
                <dl className="space-y-1.5 tabular-nums">
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-400">Active Engine Assembly</dt>
                    <dd className="text-slate-100 font-semibold text-right">
                      {effectiveEngine.name} ({derivedEngine.displacementCid} CID)
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-400">
                      {loadedAutoPart ? `Loaded Auto Part (${loadedAutoPart.system})` : 'Space Part Envelope'}
                    </dt>
                    <dd className="text-sky-300 font-semibold text-right">
                      {loadedAutoPart ? loadedAutoPart.name : activePart.name}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-400">Structural Alloy</dt>
                    <dd className="text-slate-200 text-right">{activeAlloy.name} ({activeAlloy.family})</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-400">Computed Volume / Mass</dt>
                    <dd className="text-emerald-300 font-semibold text-right">
                      {volumeIn3} in³ · {estMassLbs} lbs (DERIVED)
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-400">Yield Safety Factor</dt>
                    <dd className="text-emerald-300 font-semibold text-right">{safetyFactor}× (DERIVED)</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-400">CG Longitudinal Station</dt>
                    <dd className="text-amber-300 text-right">STA {cgStationIn}&quot; (DERIVED)</dd>
                  </div>
                </dl>
              </div>
            )}

            {infoTab === 'Dimensions' && (
              <div className="space-y-2 tabular-nums">
                <div className="text-sky-300 font-semibold flex items-center gap-1.5">
                  <Ruler className="w-3.5 h-3.5" /> LIVE PARAMETRIC DIMENSIONS
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 border border-[#243244] bg-[#090e15] rounded-xs">
                    <div className="text-[10px] text-slate-400">WIDTH / SPAN</div>
                    <div className="text-slate-100 font-bold">{widthIn.toFixed(3)} in</div>
                  </div>
                  <div className="p-2 border border-[#243244] bg-[#090e15] rounded-xs">
                    <div className="text-[10px] text-slate-400">HEIGHT</div>
                    <div className="text-slate-100 font-bold">{heightIn.toFixed(3)} in</div>
                  </div>
                  <div className="p-2 border border-[#243244] bg-[#090e15] rounded-xs">
                    <div className="text-[10px] text-slate-400">EXTRUDE DEPTH</div>
                    <div className="text-slate-100 font-bold">{depthIn.toFixed(3)} in</div>
                  </div>
                  <div className="p-2 border border-[#243244] bg-[#090e15] rounded-xs">
                    <div className="text-[10px] text-slate-400">DERIVED APEX ({effectiveEngine.layout}-{effectiveEngine.cylinders})</div>
                    <div className="text-emerald-300 font-bold">
                      {derivedEngine.deckApexIn != null ? `${derivedEngine.deckApexIn.toFixed(6)} in` : 'UNMAPPED'}
                    </div>
                  </div>
                </div>
                <div className="text-[10px] text-slate-400">
                  {effectiveEngine.name}: Bore {effectiveEngine.boreIn.toFixed(3)}&quot; × Stroke{' '}
                  {effectiveEngine.strokeIn.toFixed(3)}&quot; · Deck{' '}
                  {effectiveEngine.deckHeightIn != null ? `${effectiveEngine.deckHeightIn.toFixed(3)}"` : 'UNMAPPED'} · Bore Pitch{' '}
                  {effectiveEngine.boreSpacingIn != null ? `${effectiveEngine.boreSpacingIn.toFixed(3)}"` : 'UNMAPPED'}.
                </div>
              </div>
            )}

            {infoTab === 'Tolerances' && (
              <div className="space-y-1.5">
                <div className="text-amber-300 font-semibold flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" /> CRITICAL TOLERANCE &amp; GD&amp;T CHECKS
                </div>
                {DRAWING_ROOM_CRITICAL_FEATURES.map((row) => (
                  <div
                    key={row.id}
                    className="p-2 border border-[#1f2d3f] bg-[#090e15] rounded-xs flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-slate-100 font-semibold">{row.feature}</div>
                      <div className="text-[10px] text-slate-400">
                        {row.nominal} ({row.bilateralLimits}) · {row.surfaceFinish}
                      </div>
                    </div>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 border rounded-xs whitespace-nowrap ${
                        row.provenance === "NEEDING RAY'S MEASUREMENT"
                          ? 'border-rose-500/50 text-rose-300 bg-rose-950/30'
                          : 'border-emerald-500/40 text-emerald-300 bg-emerald-950/20'
                      }`}
                    >
                      {row.provenance}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {infoTab === 'Revisions' && (
              <div className="space-y-2">
                <div className="text-sky-300 font-semibold flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" /> SHEET REVISION LEDGER
                </div>
                <div className="p-2 border border-[#1f2d3f] bg-[#090e15] rounded-xs space-y-1">
                  <div className="text-emerald-300 font-semibold">
                    REV B (ACTIVE PROTOTYPE) — 2026-12-05
                  </div>
                  <div className="text-slate-300">
                    Integrated live Future Draw A4–A0 projection, cam = crank × 0.5 telemetry, and parametric deck apex calculation ({derivedEngine.deckApexIn != null ? `${derivedEngine.deckApexIn.toFixed(6)}"` : 'UNMAPPED'}).
                  </div>
                </div>
                <div className="p-2 border border-[#1f2d3f] bg-[#090e15] rounded-xs space-y-1">
                  <div className="text-slate-200 font-semibold">REV A — 2026-12-03</div>
                  <div className="text-slate-400">
                    Initial 8-sheet SBC 350 Rev B packet (pending physical caliper verification on QF-* placeholders &amp; Weiand #7136 port spacing).
                  </div>
                </div>
              </div>
            )}

            {infoTab === 'Notes' && (
              <div className="space-y-2">
                <div className="text-rose-300 font-semibold">PROVENANCE &amp; RELEASE GATE NOTES</div>
                <ul className="space-y-1.5 text-slate-300 list-disc list-inside">
                  <li>
                    <strong className={engineAudit.canReleaseForShop ? 'text-emerald-300' : 'text-rose-300'}>
                      {engineAudit.canReleaseForShop && (partAudit ? partAudit.canReleaseForShop : true)
                        ? 'ENGINE SPECS VERIFIED FOR SHOP REFERENCE:'
                        : 'NO CAM / RELEASE FOR SHOP:'}
                    </strong>{' '}
                    {engineAudit.summary}
                    {partAudit && !partAudit.canReleaseForShop
                      ? ` · Auto Part UNMAPPED: ${partAudit.unmappedSpecs.map((u) => u.label).join(', ')}`
                      : ''}
                  </li>
                  <li>Standards: {effectiveEngine.gdtDatumStandard} · {effectiveEngine.fastenerStandard}</li>
                  <li>Standard defaults: {standard} · Units: Inches · {projection}.</li>
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
