import { useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Plus,
  Unlock,
  Upload,
} from 'lucide-react';
import { CAMLESS_HEAD_CALLOUTS } from '../../data/sbc350Data';
import { SPACE_PART_TEMPLATES } from '../../data/aerospaceData';
import {
  DraftEntity,
  DraftLayer,
  DraftToolType,
  PolyForgeStudioState,
  ProjectionAngle,
  SheetSize,
  TitleBlockData,
} from '../../types/polyforgeStudio';
import {
  EvaluatedSolidSpecs,
  generateDraftDxf,
  parseDraftDxf,
} from '../../utils/studioEngine';
import { triggerTextFileDownload } from '../../utils/exportGenerators';

interface DraftModuleProps {
  studioState: PolyForgeStudioState;
  solidSpecs: EvaluatedSolidSpecs;
}

const DRAFT_TOOLS: DraftToolType[] = [
  'Select',
  'Line',
  'Polyline',
  'Arc',
  'Circle',
  'Ellipse',
  'Spline',
  'Rectangle',
  'Polygon',
  'Point',
  'Hatch',
  'Text',
  'Dim-Linear',
  'Dim-Aligned',
  'Dim-Radial',
  'Dim-Diameter',
  'Dim-Angular',
  'Dim-Ordinate',
  'Leader',
  'Symbol',
];

const SHEET_DIMS: Record<SheetSize, { w: number; h: number; label: string }> = {
  A4: { w: 297, h: 210, label: 'A4 (297 × 210 mm)' },
  A3: { w: 420, h: 297, label: 'A3 (420 × 297 mm)' },
  A2: { w: 594, h: 420, label: 'A2 (594 × 420 mm)' },
  A1: { w: 841, h: 594, label: 'A1 (841 × 594 mm)' },
  A0: { w: 1189, h: 841, label: 'A0 (1189 × 841 mm)' },
};

export function DraftModule({ studioState, solidSpecs }: DraftModuleProps) {
  const [activeTool, setActiveTool] = useState<DraftToolType>('Line');
  const [hatchPattern, setHatchPattern] = useState<'ANSI31' | 'ANSI32' | 'Solid'>('ANSI31');
  const [symbolName, setSymbolName] = useState<'Datum A' | 'Weld Fillet' | 'Surface 32Ra' | 'Centerline'>('Datum A');
  const [textInput, setTextInput] = useState('CHECK QUENCH 0.054"');
  const [sheetSize, setSheetSize] = useState<SheetSize>('A3');
  const [projection, setProjection] = useState<ProjectionAngle>('Third-Angle');
  const [show13Callouts, setShow13Callouts] = useState(true);
  const [sectionCutY, setSectionCutY] = useState(0.5);
  const [detailZoom, setDetailZoom] = useState(2.5);
  const [activeViewMode, setActiveViewMode] = useState<'multi' | 'section' | 'detail'>('multi');
  const [pendingPt, setPendingPt] = useState<{ x: number; y: number } | null>(null);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [dxfStatus, setDxfStatus] = useState<string | null>(null);
  const dxfInputRef = useRef<HTMLInputElement | null>(null);

  const [titleBlock, setTitleBlock] = useState<TitleBlockData>({
    title: 'SBC 350 REV B — LIVE 3D PARAMETRIC ASSEMBLY',
    drawnBy: 'Ray / PolyForge Draft',
    date: '2026-12-04',
    scale: '1:2',
    sheetNumber: 'SHT-09',
    revision: studioState.activeConfig === 'rev-b' ? 'REV B' : 'VERIFIED',
  });

  const [layers, setLayers] = useState<DraftLayer[]>([
    { id: 'lyr-obj', name: 'Object Lines', visible: true, locked: false, color: '#0f172a', lineweightMm: 0.5 },
    { id: 'lyr-dim', name: 'Dimensions', visible: true, locked: false, color: '#0369a1', lineweightMm: 0.25 },
    { id: 'lyr-cen', name: 'Centerlines', visible: true, locked: false, color: '#dc2626', lineweightMm: 0.18 },
    { id: 'lyr-hat', name: 'Section Hatch', visible: true, locked: false, color: '#475569', lineweightMm: 0.18 },
  ]);
  const [activeLayerId, setActiveLayerId] = useState('lyr-obj');

  const [entities, setEntities] = useState<DraftEntity[]>([
    { id: 'de-dim-1', layerId: 'lyr-dim', kind: 'Dim-Linear', x1: 60, y1: 112, x2: 145, y2: 112, dimValue: solidSpecs.widthIn },
    { id: 'de-hat-1', layerId: 'lyr-hat', kind: 'Hatch', x1: 315, y1: 155, x2: 365, y2: 205, hatchPattern: 'ANSI31' },
  ]);

  const activeLayer = layers.find((l) => l.id === activeLayerId) ?? layers[0];

  const handleSheetClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeTool === 'Select' || activeLayer.locked) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 420);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 297);

    if (activeTool === 'Point' || activeTool === 'Text' || activeTool === 'Symbol' || activeTool === 'Polygon') {
      const ent: DraftEntity = {
        id: `de-${Date.now()}`,
        layerId: activeLayerId,
        kind: activeTool,
        x1: x,
        y1: y,
        x2: x + 22,
        y2: y + 22,
        r: 14,
        sides: 6,
        text: textInput,
        symbolName,
      };
      setEntities((prev) => [...prev, ent]);
      setSelectedEntityId(ent.id);
      return;
    }

    if (!pendingPt) {
      setPendingPt({ x, y });
      return;
    }

    const r = Math.max(6, Math.round(Math.hypot(x - pendingPt.x, y - pendingPt.y)));
    const isDim = activeTool.startsWith('Dim-');
    const ent: DraftEntity = {
      id: `de-${Date.now()}`,
      layerId: isDim ? 'lyr-dim' : activeLayerId,
      kind: activeTool,
      x1: pendingPt.x,
      y1: pendingPt.y,
      x2: x,
      y2: y,
      r,
      hatchPattern,
      text: activeTool === 'Leader' ? textInput : undefined,
      dimValue: isDim ? Number((r * 0.05).toFixed(3)) : undefined,
      points: [pendingPt, { x: (pendingPt.x + x) / 2, y: (pendingPt.y + y) / 2 - 12 }, { x, y }],
    };
    setEntities((prev) => [...prev, ent]);
    setSelectedEntityId(ent.id);
    setPendingPt(null);
  };

  const handleImportDxf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseDraftDxf(text, activeLayerId);
      if (parsed.length > 0) {
        // Scale incoming inch coordinates cleanly onto the sheet
        const scaled = parsed.map((ent) => ({
          ...ent,
          x1: 210 + ent.x1 * 12,
          y1: 148 - ent.y1 * 12,
          x2: 210 + ent.x2 * 12,
          y2: 148 - ent.y2 * 12,
          r: ent.r ? ent.r * 12 : undefined,
        }));
        setEntities((prev) => [...prev, ...scaled]);
        setDxfStatus(`Imported ${parsed.length} DXF entities from "${file.name}".`);
      } else {
        setDxfStatus(`No LINE/CIRCLE entities found in "${file.name}".`);
      }
    } catch {
      setDxfStatus(`Could not read DXF file "${file.name}".`);
    }
    e.target.value = '';
  };

  const selectedEntity = entities.find((e) => e.id === selectedEntityId) ?? null;
  const activeSpacePart = SPACE_PART_TEMPLATES.find((t) => t.id === studioState.activeSpacePartId);

  // Live model-derived projection coordinates (automatically reacts to Modeler changes!)
  const modelWpx = Math.min(95, Math.max(24, solidSpecs.widthIn * 16));
  const modelHpx = Math.min(95, Math.max(24, solidSpecs.heightIn * 16));
  const modelDpx = Math.min(52, Math.max(10, solidSpecs.depthIn * 28));

  const frontBox =
    projection === 'Third-Angle'
      ? { x: 65, y: 125 }
      : { x: 65, y: 42 };
  const topBox =
    projection === 'Third-Angle'
      ? { x: 65, y: 42 }
      : { x: 65, y: 155 };
  const sideBox =
    projection === 'Third-Angle'
      ? { x: 185, y: 125 }
      : { x: 185, y: 42 };

  return (
    <div className="space-y-3 font-mono text-xs">
      {/* QCAD Attribution & No-DWG Plain Explanation Banner */}
      <div className="border border-[#243244] bg-[#0e151f] rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-slate-100 font-semibold">
            POLYFORGE DRAFT — 2D Drafting &amp; Live 3D-to-2D Projected Sheets (QCAD Approach)
          </div>
          <div className="text-[11px] text-slate-300">
            2D drafting modeled on QCAD, open source under GPL-3.0. ·{' '}
            <span className="text-amber-300 font-semibold">
              No DWG export — DWG is QCAD Professional&apos;s paid plugin.
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="https://www.qcad.org/en/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-500 text-slate-950 font-semibold rounded-sm hover:bg-sky-400"
          >
            Open in QCAD <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="https://github.com/qcad/qcad"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#0b1017] border border-[#263549] text-slate-200 rounded-sm hover:border-sky-400"
          >
            QCAD Repo <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Main Drafting Layout: Left Tools/Layers/Sheet Controls + Right Engineering Sheet */}
      <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-4">
        <div className="space-y-3">
          {/* 2D Drawing Tools */}
          <section className="border border-[#243244] bg-[#0e151f] rounded-md p-3 space-y-2">
            <div className="text-sky-300 font-semibold">2D TOOLS &amp; ANNOTATIONS</div>
            <div className="flex flex-wrap gap-1">
              {DRAFT_TOOLS.map((tool) => (
                <button
                  key={tool}
                  type="button"
                  onClick={() => {
                    setActiveTool(tool);
                    setPendingPt(null);
                  }}
                  className={`px-2 py-1 text-[10px] border rounded-sm cursor-pointer ${
                    activeTool === tool
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-[#0b1017] border-[#243244] text-slate-300'
                  }`}
                >
                  {tool}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px]">
              <label className="flex flex-col gap-0.5">
                <span className="text-slate-400">Hatch Pattern</span>
                <select
                  value={hatchPattern}
                  onChange={(e) => setHatchPattern(e.target.value as 'ANSI31' | 'ANSI32' | 'Solid')}
                  className="px-1.5 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-200 rounded-sm"
                >
                  <option value="ANSI31">ANSI31 (45° Iron)</option>
                  <option value="ANSI32">ANSI32 (Double Steel)</option>
                  <option value="Solid">Solid Fill</option>
                </select>
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-slate-400">Block / Symbol</span>
                <select
                  value={symbolName}
                  onChange={(e) => setSymbolName(e.target.value as DraftEntity['symbolName'] & string)}
                  className="px-1.5 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-200 rounded-sm"
                >
                  <option>Datum A</option>
                  <option>Weld Fillet</option>
                  <option>Surface 32Ra</option>
                  <option>Centerline</option>
                </select>
              </label>
              <label className="col-span-2 flex flex-col gap-0.5">
                <span className="text-slate-400">Text / Leader Callout String</span>
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                />
              </label>
            </div>
          </section>

          {/* Editable Selected Dimension */}
          {selectedEntity && selectedEntity.dimValue !== undefined && (
            <section className="border border-amber-400/60 bg-amber-950/20 rounded-md p-2.5 space-y-1.5">
              <div className="text-[10px] text-amber-300 font-semibold">
                EDIT SELECTED DIMENSION ({selectedEntity.kind})
              </div>
              <input
                type="number"
                step="0.01"
                value={selectedEntity.dimValue}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setEntities((prev) =>
                    prev.map((ent) => (ent.id === selectedEntity.id ? { ...ent, dimValue: v } : ent)),
                  );
                }}
                className="w-full px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums"
              />
            </section>
          )}

          {/* Layers Panel */}
          <section className="border border-[#243244] bg-[#0e151f] rounded-md p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sky-300 font-semibold inline-flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" /> LAYERS ({layers.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  const id = `lyr-${Date.now()}`;
                  setLayers((prev) => [
                    ...prev,
                    { id, name: `Custom ${prev.length + 1}`, visible: true, locked: false, color: '#0284c7', lineweightMm: 0.25 },
                  ]);
                  setActiveLayerId(id);
                }}
                className="inline-flex items-center gap-0.5 text-[10px] text-sky-300 cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Layer
              </button>
            </div>
            <div className="space-y-1">
              {layers.map((lyr) => (
                <div
                  key={lyr.id}
                  onClick={() => setActiveLayerId(lyr.id)}
                  className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-sm border cursor-pointer text-[11px] ${
                    lyr.id === activeLayerId
                      ? 'border-sky-400 bg-sky-500/15'
                      : 'border-[#1f2d3e] bg-[#0b1017]'
                  }`}
                >
                  <span className="truncate text-slate-200 flex-1">{lyr.name}</span>
                  <input
                    type="color"
                    aria-label={`Color for ${lyr.name}`}
                    value={lyr.color}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      setLayers((prev) =>
                        prev.map((l) => (l.id === lyr.id ? { ...l, color: e.target.value } : l)),
                      )
                    }
                    className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                  />
                  <select
                    aria-label={`Lineweight for ${lyr.name}`}
                    value={lyr.lineweightMm}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      setLayers((prev) =>
                        prev.map((l) =>
                          l.id === lyr.id ? { ...l, lineweightMm: Number(e.target.value) } : l,
                        ),
                      )
                    }
                    className="bg-[#090d12] border border-[#2a3b50] text-[10px] text-slate-300 rounded-sm px-1"
                  >
                    <option value={0.18}>0.18</option>
                    <option value={0.25}>0.25</option>
                    <option value={0.35}>0.35</option>
                    <option value={0.5}>0.50</option>
                    <option value={0.7}>0.70</option>
                  </select>
                  <button
                    type="button"
                    aria-label={`Toggle visibility ${lyr.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setLayers((prev) =>
                        prev.map((l) => (l.id === lyr.id ? { ...l, visible: !l.visible } : l)),
                      );
                    }}
                    className="p-0.5 text-slate-300 cursor-pointer"
                  >
                    {lyr.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-500" />}
                  </button>
                  <button
                    type="button"
                    aria-label={`Toggle lock ${lyr.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setLayers((prev) =>
                        prev.map((l) => (l.id === lyr.id ? { ...l, locked: !l.locked } : l)),
                      )
                    }}
                    className="p-0.5 text-slate-300 cursor-pointer"
                  >
                    {lyr.locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Sheet Setup & Title Block Editor */}
          <section className="border border-[#243244] bg-[#0e151f] rounded-md p-3 space-y-2 text-[11px]">
            <div className="text-sky-300 font-semibold">SHEET, PROJECTION &amp; TITLE BLOCK</div>
            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex flex-col gap-0.5">
                <span className="text-[10px] text-slate-400">Sheet Size</span>
                <select
                  value={sheetSize}
                  onChange={(e) => setSheetSize(e.target.value as SheetSize)}
                  className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                >
                  <option value="A4">A4 (297×210)</option>
                  <option value="A3">A3 (420×297)</option>
                  <option value="A2">A2 (594×420)</option>
                  <option value="A1">A1 (841×594)</option>
                  <option value="A0">A0 (1189×841)</option>
                </select>
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[10px] text-slate-400">Projection</span>
                <select
                  value={projection}
                  onChange={(e) => setProjection(e.target.value as ProjectionAngle)}
                  className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                >
                  <option value="Third-Angle">Third-Angle</option>
                  <option value="First-Angle">First-Angle</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['title', 'Title'],
                  ['drawnBy', 'Drawn By'],
                  ['date', 'Date'],
                  ['scale', 'Scale'],
                  ['sheetNumber', 'Sheet No'],
                  ['revision', 'Revision'],
                ] as Array<[keyof TitleBlockData, string]>
              ).map(([field, label]) => (
                <label key={field} className={`flex flex-col gap-0.5 ${field === 'title' ? 'col-span-2' : ''}`}>
                  <span className="text-[10px] text-slate-400">{label}</span>
                  <input
                    type="text"
                    value={titleBlock[field]}
                    onChange={(e) =>
                      setTitleBlock((prev) => ({ ...prev, [field]: e.target.value }))
                    }
                    className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* DXF R12 / R2000 Import & Export */}
          <section className="border border-[#243244] bg-[#0e151f] rounded-md p-3 space-y-2 text-[11px]">
            <div className="text-sky-300 font-semibold">DXF FILES (R12 / R2000 · NO DWG)</div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setDxfStatus('CONFIRM:R12')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-sky-500 text-slate-950 font-semibold rounded-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export DXF R12
              </button>
              <button
                type="button"
                onClick={() => setDxfStatus('CONFIRM:R2000')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0b1017] border border-[#2a3b50] text-slate-100 hover:border-sky-400 rounded-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export DXF R2000
              </button>
              <input
                ref={dxfInputRef}
                type="file"
                accept=".dxf"
                onChange={handleImportDxf}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => dxfInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0b1017] border border-[#2a3b50] text-slate-200 hover:border-amber-400 rounded-sm cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Import DXF
              </button>
            </div>
            {dxfStatus?.startsWith('CONFIRM:') && (
              <div
                data-testid="draft-export-warning-gate"
                className="p-2 border border-amber-500/60 bg-amber-950/35 rounded-sm space-y-1.5 text-[10px]"
              >
                <div className="text-amber-300 font-semibold">
                  PRE-EXPORT PERSPECTIVE &amp; UNMEASURED CHECK
                </div>
                <div className="text-slate-200">
                  Any sketch dimensions derived from photos or QF-* placeholders remain unverified until measured with physical calipers.
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const fmt = dxfStatus === 'CONFIRM:R2000' ? 'R2000' : 'R12';
                      triggerTextFileDownload(
                        `polyforge-draft-${fmt.toLowerCase()}.dxf`,
                        generateDraftDxf(fmt, entities, layers),
                        'application/dxf',
                      );
                      setDxfStatus(`Exported DXF ${fmt} after calibration verification notice.`);
                    }}
                    className="px-2 py-1 bg-amber-400 text-slate-950 font-bold rounded-sm cursor-pointer"
                  >
                    Acknowledge &amp; Download DXF
                  </button>
                  <button
                    type="button"
                    onClick={() => setDxfStatus(null)}
                    className="px-2 py-1 border border-[#2a3b50] text-slate-300 rounded-sm cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            {dxfStatus && !dxfStatus.startsWith('CONFIRM:') && (
              <div className="text-emerald-300 text-[10px]">{dxfStatus}</div>
            )}
          </section>
        </div>

        {/* RIGHT: Interactive Engineering Sheet Canvas */}
        <div className="border border-[#243244] bg-[#0e151f] rounded-md p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-300 font-semibold">{SHEET_DIMS[sheetSize].label}</span>
              <span className="text-slate-500">·</span>
              <span className="text-sky-300">{projection}</span>
              <button
                type="button"
                onClick={() => setShow13Callouts((v) => !v)}
                className={`px-2 py-0.5 text-[10px] border rounded-sm cursor-pointer ${
                  show13Callouts
                    ? 'bg-amber-400 text-slate-950 border-amber-300 font-semibold'
                    : 'bg-[#0b1017] border-[#243244] text-slate-300'
                }`}
              >
                13 Drawing Callouts {show13Callouts ? 'ON' : 'OFF'}
              </button>
            </div>
            <div className="flex items-center gap-2 text-[10px]">
              <button
                type="button"
                onClick={() => setActiveViewMode('multi')}
                className={`px-2 py-0.5 border rounded-sm cursor-pointer ${
                  activeViewMode === 'multi' ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold' : 'bg-[#0b1017] border-[#243244] text-slate-300'
                }`}
              >
                All Views
              </button>
              <label className="flex items-center gap-1 text-slate-300">
                <span>Section Cut</span>
                <input
                  type="range"
                  min={0.1}
                  max={0.9}
                  step={0.05}
                  value={sectionCutY}
                  onChange={(e) => setSectionCutY(Number(e.target.value))}
                  className="cad-slider w-20"
                />
              </label>
              <label className="flex items-center gap-1 text-slate-300">
                <span>Detail ×{detailZoom.toFixed(1)}</span>
                <input
                  type="range"
                  min={1.5}
                  max={4.0}
                  step={0.5}
                  value={detailZoom}
                  onChange={(e) => setDetailZoom(Number(e.target.value))}
                  className="cad-slider w-16"
                />
              </label>
            </div>
          </div>

          <div className="bg-white rounded-sm overflow-hidden border border-slate-400">
            <svg
              data-testid="draft-sheet-svg"
              viewBox="0 0 420 297"
              className="w-full h-auto cursor-crosshair select-none"
              onClick={handleSheetClick}
            >
              <defs>
                <pattern id="draft-ansi31" width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
                  <line x1="0" y1="0" x2="0" y2="6" stroke="#334155" strokeWidth="0.6" />
                </pattern>
                <pattern id="draft-ansi32" width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
                  <line x1="0" y1="0" x2="0" y2="6" stroke="#334155" strokeWidth="0.6" />
                  <line x1="2.2" y1="0" x2="2.2" y2="6" stroke="#334155" strokeWidth="0.6" />
                </pattern>
              </defs>

              {/* Outer Border + Zone Coordinates */}
              <rect x="6" y="6" width="408" height="285" fill="#ffffff" stroke="#0f172a" strokeWidth="0.8" />
              <rect x="10" y="10" width="400" height="277" fill="none" stroke="#0f172a" strokeWidth="0.4" />
              {['1', '2', '3', '4', '5', '6'].map((z, i) => (
                <text key={z} x={40 + i * 66} y="9.2" fontSize="3.2" fill="#475569">
                  {z}
                </text>
              ))}
              {['A', 'B', 'C', 'D'].map((z, i) => (
                <text key={z} x="7.2" y={48 + i * 68} fontSize="3.2" fill="#475569">
                  {z}
                </text>
              ))}

              {/* LIVE 3D-TO-2D GENERATED VIEWS (Front, Top, Side, Iso, Section, Detail) */}
              {/* 1. FRONT VIEW (updates live from solidSpecs) */}
              <g>
                <rect
                  x={frontBox.x}
                  y={frontBox.y}
                  width={modelWpx}
                  height={modelHpx}
                  rx={Math.min(10, solidSpecs.filletRIn * 14)}
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="0.9"
                />
                <circle
                  cx={frontBox.x + modelWpx / 2}
                  cy={frontBox.y + modelHpx / 2}
                  r={Math.min(modelWpx, modelHpx) * 0.24}
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="0.7"
                />
                {/* Draggable Section Cut Line A-A across Front View */}
                <line
                  x1={frontBox.x - 8}
                  y1={frontBox.y + modelHpx * sectionCutY}
                  x2={frontBox.x + modelWpx + 8}
                  y2={frontBox.y + modelHpx * sectionCutY}
                  stroke="#dc2626"
                  strokeWidth="0.7"
                  strokeDasharray="4 2 1 2"
                />
                <text x={frontBox.x - 11} y={frontBox.y + modelHpx * sectionCutY + 1.5} fontSize="4.2" fill="#dc2626" fontWeight="bold">
                  A
                </text>
                <text x={frontBox.x} y={frontBox.y + modelHpx + 6} fontSize="4" fill="#0369a1" fontWeight="bold">
                  FRONT ({solidSpecs.widthIn.toFixed(2)}&quot; × {solidSpecs.heightIn.toFixed(2)}&quot;)
                </text>
              </g>

              {/* 2. TOP VIEW */}
              <g>
                <rect
                  x={topBox.x}
                  y={topBox.y}
                  width={modelWpx}
                  height={modelDpx}
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="0.85"
                />
                <text x={topBox.x} y={topBox.y - 3} fontSize="4" fill="#0369a1" fontWeight="bold">
                  TOP (DEPTH {solidSpecs.depthIn.toFixed(3)}&quot;)
                </text>
              </g>

              {/* 3. SIDE VIEW */}
              <g>
                <rect
                  x={sideBox.x}
                  y={sideBox.y}
                  width={modelDpx}
                  height={modelHpx}
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="0.85"
                />
                <text x={sideBox.x} y={sideBox.y + modelHpx + 6} fontSize="4" fill="#0369a1" fontWeight="bold">
                  SIDE ({projection === 'Third-Angle' ? 'R.H.' : 'L.H.'})
                </text>
              </g>

              {/* 4. ISOMETRIC VIEW */}
              <g transform="translate(260, 42)">
                <polygon
                  points={`0,14 ${modelWpx * 0.45},0 ${modelWpx * 0.85},14 ${modelWpx * 0.4},28`}
                  fill="#f8fafc"
                  stroke="#0f172a"
                  strokeWidth="0.8"
                />
                <polygon
                  points={`0,14 ${modelWpx * 0.4},28 ${modelWpx * 0.4},${28 + modelDpx * 0.8} 0,${14 + modelDpx * 0.8}`}
                  fill="#e2e8f0"
                  stroke="#0f172a"
                  strokeWidth="0.8"
                />
                <polygon
                  points={`${modelWpx * 0.4},28 ${modelWpx * 0.85},14 ${modelWpx * 0.85},${14 + modelDpx * 0.8} ${modelWpx * 0.4},${28 + modelDpx * 0.8}`}
                  fill="#cbd5e1"
                  stroke="#0f172a"
                  strokeWidth="0.8"
                />
                <text x="0" y={36 + modelDpx * 0.8} fontSize="4" fill="#0369a1" fontWeight="bold">
                  ISOMETRIC (VOL {solidSpecs.volumeIn3} in³)
                </text>
              </g>

              {/* 5. SECTION A-A VIEW (ANSI31 hatched live cross-section) */}
              <g transform="translate(260, 145)">
                <rect
                  x="0"
                  y="0"
                  width={modelWpx * 0.9}
                  height={modelDpx * 0.9}
                  fill="url(#draft-ansi31)"
                  stroke="#0f172a"
                  strokeWidth="0.85"
                />
                <rect
                  x={modelWpx * 0.25}
                  y="0"
                  width={modelWpx * 0.4}
                  height={modelDpx * 0.9}
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth="0.7"
                />
                <text x="0" y={modelDpx * 0.9 + 6} fontSize="4" fill="#dc2626" fontWeight="bold">
                  SECTION A-A (CUT @ {(sectionCutY * 100).toFixed(0)}%)
                </text>
              </g>

              {/* 6. DETAIL MAGNIFIED CIRCLE */}
              <g transform="translate(362, 76)">
                <circle cx="0" cy="0" r="24" fill="#f8fafc" stroke="#0369a1" strokeWidth="0.9" />
                <clipPath id="detail-clip">
                  <circle cx="0" cy="0" r="23.5" />
                </clipPath>
                <g clipPath="url(#detail-clip)" transform={`scale(${detailZoom * 0.48})`}>
                  <rect x="-25" y="-25" width="50" height="50" rx={Math.max(2, solidSpecs.filletRIn * 24)} fill="url(#draft-ansi32)" stroke="#0f172a" strokeWidth="1.2" />
                </g>
                <text x="-22" y="30" fontSize="3.8" fill="#0369a1" fontWeight="bold">
                  DETAIL B ({detailZoom.toFixed(1)}×) · R{solidSpecs.filletRIn.toFixed(3)}&quot;
                </text>
              </g>

              {/* 13 Labeled Drawing Callouts */}
              {show13Callouts && (
                <g>
                  {CAMLESS_HEAD_CALLOUTS.map((co, i) => (
                    <g key={co.id} transform={`translate(15, ${202 + Math.floor(i / 2) * 11})`}>
                      <text x={(i % 2) * 118} y="0" fontSize="3.3" fill="#0f172a">
                        <tspan fill="#b45309" fontWeight="bold">#{co.itemNo} </tspan>
                        {co.label}
                      </text>
                    </g>
                  ))}
                </g>
              )}

              {/* User-drawn Entities */}
              {entities.map((ent) => {
                const lyr = layers.find((l) => l.id === ent.layerId);
                if (lyr && !lyr.visible) return null;
                const stroke = lyr?.color ?? '#0f172a';
                const sw = (lyr?.lineweightMm ?? 0.35) * 1.4;
                const isSel = ent.id === selectedEntityId;

                if (ent.kind === 'Circle') {
                  return (
                    <circle
                      key={ent.id}
                      cx={ent.x1}
                      cy={ent.y1}
                      r={ent.r ?? 12}
                      fill="none"
                      stroke={isSel ? '#f59e0b' : stroke}
                      strokeWidth={sw}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedEntityId(ent.id);
                      }}
                    />
                  );
                }
                if (ent.kind === 'Rectangle') {
                  return (
                    <rect
                      key={ent.id}
                      x={Math.min(ent.x1, ent.x2)}
                      y={Math.min(ent.y1, ent.y2)}
                      width={Math.abs(ent.x2 - ent.x1)}
                      height={Math.abs(ent.y2 - ent.y1)}
                      fill="none"
                      stroke={isSel ? '#f59e0b' : stroke}
                      strokeWidth={sw}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedEntityId(ent.id);
                      }}
                    />
                  );
                }
                if (ent.kind === 'Hatch') {
                  const pat =
                    ent.hatchPattern === 'Solid'
                      ? '#94a3b8'
                      : ent.hatchPattern === 'ANSI32'
                        ? 'url(#draft-ansi32)'
                        : 'url(#draft-ansi31)';
                  return (
                    <rect
                      key={ent.id}
                      x={Math.min(ent.x1, ent.x2)}
                      y={Math.min(ent.y1, ent.y2)}
                      width={Math.abs(ent.x2 - ent.x1)}
                      height={Math.abs(ent.y2 - ent.y1)}
                      fill={pat}
                      stroke={stroke}
                      strokeWidth="0.4"
                    />
                  );
                }
                if (ent.kind === 'Text' || ent.kind === 'Symbol') {
                  return (
                    <text
                      key={ent.id}
                      x={ent.x1}
                      y={ent.y1}
                      fontSize="4.2"
                      fill={stroke}
                      fontWeight="bold"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedEntityId(ent.id);
                      }}
                    >
                      {ent.kind === 'Symbol' ? `[${ent.symbolName}]` : ent.text}
                    </text>
                  );
                }
                if (ent.kind.startsWith('Dim-')) {
                  return (
                    <g
                      key={ent.id}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedEntityId(ent.id);
                      }}
                    >
                      <line x1={ent.x1} y1={ent.y1} x2={ent.x2} y2={ent.y2} stroke={isSel ? '#f59e0b' : '#0369a1'} strokeWidth="0.5" />
                      <text
                        x={(ent.x1 + ent.x2) / 2 - 5}
                        y={(ent.y1 + ent.y2) / 2 - 2}
                        fontSize="3.8"
                        fill="#0369a1"
                        fontWeight="bold"
                      >
                        {(ent.dimValue ?? 1.0).toFixed(3)}&quot;
                      </text>
                    </g>
                  );
                }
                return (
                  <line
                    key={ent.id}
                    x1={ent.x1}
                    y1={ent.y1}
                    x2={ent.x2}
                    y2={ent.y2}
                    stroke={isSel ? '#f59e0b' : stroke}
                    strokeWidth={sw}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setSelectedEntityId(ent.id);
                    }}
                  />
                );
              })}

              {/* Engineering Title Block + Projection Symbol */}
              <g transform="translate(262, 238)">
                <rect x="0" y="0" width="146" height="47" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.7" />
                <line x1="0" y1="14" x2="146" y2="14" stroke="#0f172a" strokeWidth="0.5" />
                <line x1="0" y1="28" x2="146" y2="28" stroke="#0f172a" strokeWidth="0.5" />
                <line x1="75" y1="14" x2="75" y2="47" stroke="#0f172a" strokeWidth="0.5" />
                <text x="3" y="8.5" fontSize="3.8" fill="#0f172a" fontWeight="bold">
                  {(activeSpacePart ? `${activeSpacePart.partNumber} · ${activeSpacePart.name.toUpperCase()}` : titleBlock.title).slice(0, 42)}
                </text>
                <text x="3" y="21" fontSize="3.2" fill="#334155">
                  DRAWN BY: {titleBlock.drawnBy}
                </text>
                <text x="78" y="21" fontSize="3.2" fill="#334155">
                  DATE: {titleBlock.date}
                </text>
                <text x="3" y="36" fontSize="3.2" fill="#334155">
                  SCALE: {titleBlock.scale} · {sheetSize}
                </text>
                <text x="78" y="36" fontSize="3.2" fill="#334155">
                  SHEET: {titleBlock.sheetNumber} · REV {titleBlock.revision}
                </text>
                <text x="3" y="43.5" fontSize="3.0" fill="#0369a1">
                  {projection} · Apex 12.763277&quot; (DERIVED)
                </text>
                {/* Projection cone glyph */}
                <circle cx="132" cy="39" r="3.2" fill="none" stroke="#0f172a" strokeWidth="0.45" />
                <circle cx="132" cy="39" r="1.5" fill="none" stroke="#0f172a" strokeWidth="0.45" />
                <polygon
                  points={projection === 'Third-Angle' ? '118,37 124,36 124,42 118,41' : '118,36 124,37 124,41 118,42'}
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="0.45"
                />
              </g>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
