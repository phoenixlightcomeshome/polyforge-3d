import { useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleDot, Download, RotateCcw } from 'lucide-react';
import {
  calculateCircularFlangeBoltPattern,
  calculateGasketMetrics,
} from '../../utils/engineMath';
import {
  generateGasketAsciiStl,
  generateGasketDxf,
  generateGasketMbdJson,
  triggerTextFileDownload,
} from '../../utils/exportGenerators';
import { UploadedImageAsset } from '../../data/sharedAssets';
import { DesignDrawerAssetUpload } from '../shared/DesignDrawerAssetUpload';
import { GasketExtrudeViewport } from '../three/GasketExtrudeViewport';

interface SketchBuildTabProps {
  uploadedImages?: UploadedImageAsset[];
  activeReferenceImageId?: string | null;
  onUploadImage?: (asset: UploadedImageAsset) => void;
  onSelectReferenceImage?: (id: string | null) => void;
  onRemoveImage?: (id: string) => void;
}

export function SketchBuildTab({
  uploadedImages = [],
  activeReferenceImageId = null,
  onUploadImage,
  onSelectReferenceImage,
  onRemoveImage,
}: SketchBuildTabProps = {}) {
  const [widthIn, setWidthIn] = useState(24.0);
  const [heightIn, setHeightIn] = useState(10.0);
  const [filletIn, setFilletIn] = useState(0.5);
  const [holeDiaIn, setHoleDiaIn] = useState(0.75);
  const [thicknessIn, setThicknessIn] = useState(0.25);
  const [holeCount] = useState(3);
  const [threadedHoles, setThreadedHoles] = useState(true);
  const [threadPitchTpi, setThreadPitchTpi] = useState(16);
  const [pocketDepthIn, setPocketDepthIn] = useState(0.0);
  const [countersinkEnabled, setCountersinkEnabled] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  // Circular-Flanges-ONLY Bolt-Circle Tool (never head-bolt positions)
  const [showFlangeOverlay, setShowFlangeOverlay] = useState(false);
  const [flangeBcdIn, setFlangeBcdIn] = useState(3.25);
  const [flangeBoltCount, setFlangeBoltCount] = useState(6);

  const metrics = calculateGasketMetrics(
    widthIn,
    heightIn,
    filletIn,
    holeDiaIn,
    thicknessIn,
    holeCount,
    pocketDepthIn,
  );

  const flangePattern = calculateCircularFlangeBoltPattern(flangeBcdIn, flangeBoltCount, 0);

  const buildExportInput = () => ({
    partName: 'SBC Head Gasket',
    partNumber: 'QF-HG-350-A (placeholder)',
    widthIn,
    heightIn,
    filletIn,
    holeDiaIn,
    thicknessIn,
    holeCount,
    volumeIn3: metrics.volumeIn3,
    estWeightLbs: metrics.estWeightLbs,
  });

  const handleExport = (kind: 'mbd' | 'stl' | 'dxf') => {
    const input = buildExportInput();
    if (kind === 'mbd') {
      const json = generateGasketMbdJson(input);
      triggerTextFileDownload('SBC_Head_Gasket_MBD_packet.json', json, 'application/json');
      setExportStatus(`Exported SBC_Head_Gasket_MBD_packet.json (${json.length} bytes)`);
    } else if (kind === 'stl') {
      const stl = generateGasketAsciiStl(input);
      triggerTextFileDownload('SBC_Head_Gasket.stl', stl, 'model/stl');
      setExportStatus(`Exported SBC_Head_Gasket.stl (${stl.length} bytes)`);
    } else {
      const dxf = generateGasketDxf(input);
      triggerTextFileDownload('SBC_Head_Gasket.dxf', dxf, 'application/dxf');
      setExportStatus(`Exported SBC_Head_Gasket.dxf (${dxf.length} bytes)`);
    }
  };

  const resetDefaults = () => {
    setWidthIn(24.0);
    setHeightIn(10.0);
    setFilletIn(0.5);
    setHoleDiaIn(0.75);
    setThicknessIn(0.25);
    setThreadedHoles(true);
    setThreadPitchTpi(16);
    setPocketDepthIn(0.0);
    setCountersinkEnabled(false);
  };

  const clampNum = (val: number, min: number, max: number, fallback: number) =>
    Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : fallback;

  // SVG plan-view mapping
  const svgW = 540;
  const svgH = 260;
  const pad = 44;
  const maxDrawW = svgW - pad * 2;
  const maxDrawH = svgH - pad * 2;
  const pxScale = Math.min(maxDrawW / widthIn, maxDrawH / heightIn);
  const drawW = widthIn * pxScale;
  const drawH = heightIn * pxScale;
  const ox = (svgW - drawW) / 2;
  const oy = (svgH - drawH) / 2;
  const drawR = Math.min(filletIn * pxScale, Math.min(drawW, drawH) * 0.42);
  const holeR = Math.max(3, (holeDiaIn / 2) * pxScale);

  const holeXPositions = [
    ox + drawW * 0.2,
    ox + drawW * 0.5,
    ox + drawW * 0.8,
  ];

  return (
    <div className="space-y-4">
      {/* Top Status & Parameters Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="border border-[#243244] bg-[#0e151f] rounded-md px-3.5 py-2.5">
          <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
            <span>PART PROFILE</span>
            <span className="text-sky-300">CONCEPT</span>
          </div>
          <div className="font-mono text-xs font-semibold text-slate-100 mt-0.5">
            SBC Head Gasket
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            QF-HG-350-A (placeholder)
          </div>
        </div>
        <div className="border border-[#243244] bg-[#0e151f] rounded-md px-3.5 py-2.5">
          <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
            <span>VOLUME</span>
            <span className="text-sky-300">DERIVED</span>
          </div>
          <div className="font-mono text-sm font-semibold text-sky-300 mt-0.5 tabular-nums">
            {metrics.volumeIn3.toFixed(2)} in³
          </div>
        </div>
        <div className="border border-[#243244] bg-[#0e151f] rounded-md px-3.5 py-2.5">
          <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
            <span>EST. WEIGHT</span>
            <span className="text-sky-300">DERIVED</span>
          </div>
          <div className="font-mono text-sm font-semibold text-slate-100 mt-0.5 tabular-nums">
            {metrics.estWeightLbs.toFixed(2)} lbs
          </div>
        </div>
        <div className="border border-emerald-500/40 bg-emerald-950/20 rounded-md px-3.5 py-2.5">
          <div className="font-mono text-[10px] text-emerald-300">DFM STATUS</div>
          <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-emerald-400 mt-0.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {metrics.status}
          </div>
        </div>
        <div className="border border-amber-500/50 bg-amber-950/20 rounded-md px-3.5 py-2.5">
          <div className="font-mono text-[10px] text-amber-300">SKETCH DIAGNOSTIC</div>
          <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-amber-400 mt-0.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            {metrics.profileFlag}
          </div>
        </div>
      </div>

      {/* Main Split: Parametric Controls + Plan-View Sketch & 3D Extrude */}
      <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-4">
        {/* Parametric Controls (parametricExtrudeEngine) */}
        <section className="border border-[#243244] bg-[#0e151f] rounded-md p-4 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-[#243244] pb-2.5">
            <div>
              <h2 className="font-mono text-xs font-semibold text-sky-300">
                PARAMETRIC SKETCH DIMENSIONS
              </h2>
              <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                Module: parametricExtrudeEngine · Live PBR rebuild
              </div>
            </div>
            <button
              type="button"
              onClick={resetDefaults}
              className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-300 hover:text-sky-300 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>

          <div className="space-y-3.5 font-mono text-xs">
            {/* Width */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="gasket-width" className="text-slate-300">Width (W)</label>
                <div className="flex items-center gap-1">
                  <input
                    aria-label="Width (W) numeric input"
                    type="number"
                    min={16}
                    max={30}
                    step={0.25}
                    value={widthIn}
                    onChange={(e) => setWidthIn(clampNum(Number(e.target.value), 16, 30, 24))}
                    className="w-20 px-1.5 py-0.5 text-right bg-[#090d12] border border-[#2a3b50] text-sky-300 rounded-sm tabular-nums"
                  />
                  <span className="text-slate-400">&quot;</span>
                </div>
              </div>
              <input
                id="gasket-width"
                type="range"
                min={16}
                max={30}
                step={0.25}
                value={widthIn}
                onChange={(e) => setWidthIn(Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* Height */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="gasket-height" className="text-slate-300">Height (H)</label>
                <div className="flex items-center gap-1">
                  <input
                    aria-label="Height (H) numeric input"
                    type="number"
                    min={6}
                    max={14}
                    step={0.25}
                    value={heightIn}
                    onChange={(e) => setHeightIn(clampNum(Number(e.target.value), 6, 14, 10))}
                    className="w-20 px-1.5 py-0.5 text-right bg-[#090d12] border border-[#2a3b50] text-sky-300 rounded-sm tabular-nums"
                  />
                  <span className="text-slate-400">&quot;</span>
                </div>
              </div>
              <input
                id="gasket-height"
                type="range"
                min={6}
                max={14}
                step={0.25}
                value={heightIn}
                onChange={(e) => setHeightIn(Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* Corner Fillet */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="gasket-fillet" className="text-slate-300">Corner Fillet</label>
                <div className="flex items-center gap-1">
                  <input
                    aria-label="Corner Fillet numeric input"
                    type="number"
                    min={0.1}
                    max={1.5}
                    step={0.05}
                    value={filletIn}
                    onChange={(e) => setFilletIn(clampNum(Number(e.target.value), 0.1, 1.5, 0.5))}
                    className="w-20 px-1.5 py-0.5 text-right bg-[#090d12] border border-[#2a3b50] text-sky-300 rounded-sm tabular-nums"
                  />
                  <span className="text-slate-400">&quot;</span>
                </div>
              </div>
              <input
                id="gasket-fillet"
                type="range"
                min={0.1}
                max={1.5}
                step={0.05}
                value={filletIn}
                onChange={(e) => setFilletIn(Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* Hole Diameter */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="gasket-hole" className="text-slate-300">Hole Diameter</label>
                <div className="flex items-center gap-1">
                  <input
                    aria-label="Hole Diameter numeric input"
                    type="number"
                    min={0.35}
                    max={1.25}
                    step={0.05}
                    value={holeDiaIn}
                    onChange={(e) => setHoleDiaIn(clampNum(Number(e.target.value), 0.35, 1.25, 0.75))}
                    className="w-20 px-1.5 py-0.5 text-right bg-[#090d12] border border-[#2a3b50] text-sky-300 rounded-sm tabular-nums"
                  />
                  <span className="text-slate-400">&quot;</span>
                </div>
              </div>
              <input
                id="gasket-hole"
                type="range"
                min={0.35}
                max={1.25}
                step={0.05}
                value={holeDiaIn}
                onChange={(e) => setHoleDiaIn(Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* Plate Thickness */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="gasket-thickness" className="text-slate-300">Plate Thickness</label>
                <div className="flex items-center gap-1">
                  <input
                    aria-label="Plate Thickness numeric input"
                    type="number"
                    min={0.05}
                    max={0.75}
                    step={0.05}
                    value={thicknessIn}
                    onChange={(e) => setThicknessIn(clampNum(Number(e.target.value), 0.05, 0.75, 0.25))}
                    className="w-20 px-1.5 py-0.5 text-right bg-[#090d12] border border-[#2a3b50] text-sky-300 rounded-sm tabular-nums"
                  />
                  <span className="text-slate-400">&quot;</span>
                </div>
              </div>
              <input
                id="gasket-thickness"
                type="range"
                min={0.05}
                max={0.75}
                step={0.05}
                value={thicknessIn}
                onChange={(e) => setThicknessIn(Number(e.target.value))}
                className="cad-slider w-full"
              />
            </div>

            {/* CNC Machining: Threads, Countersinks & Milled Pockets */}
            <div className="pt-3 border-t border-[#243244] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-sky-300 tracking-wider">
                  MACHINING: THREADS &amp; POCKETS
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="sketch-threads-toggle"
                    onClick={() => setThreadedHoles((v) => !v)}
                    className={`px-2 py-0.5 text-[10px] border rounded-sm cursor-pointer ${
                      threadedHoles
                        ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                        : 'bg-[#0b1017] border-[#2a3b50] text-slate-300'
                    }`}
                  >
                    {threadedHoles ? 'Threads ON' : 'Threads OFF'}
                  </button>
                  <button
                    type="button"
                    data-testid="sketch-csk-toggle"
                    onClick={() => setCountersinkEnabled((v) => !v)}
                    className={`px-2 py-0.5 text-[10px] border rounded-sm cursor-pointer ${
                      countersinkEnabled
                        ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                        : 'bg-[#0b1017] border-[#2a3b50] text-slate-300'
                    }`}
                  >
                    {countersinkEnabled ? 'CSK 82° ON' : 'CSK 82°'}
                  </button>
                </div>
              </div>

              {threadedHoles && (
                <div className="flex items-center justify-between text-[11px]">
                  <label htmlFor="gasket-tpi" className="text-slate-400">Thread Pitch (TPI)</label>
                  <select
                    id="gasket-tpi"
                    value={threadPitchTpi}
                    onChange={(e) => setThreadPitchTpi(Number(e.target.value))}
                    className="px-2 py-0.5 bg-[#090d12] border border-[#2a3b50] text-sky-300 rounded-sm"
                  >
                    <option value={10}>3/4-10 UNC</option>
                    <option value={16}>3/4-16 UNF</option>
                    <option value={20}>3/4-20 UNEF</option>
                  </select>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="gasket-pocket-depth" className="text-slate-300">
                    Milled Pocket Depth
                  </label>
                  <span className="text-sky-300 tabular-nums">{pocketDepthIn.toFixed(2)}&quot;</span>
                </div>
                <input
                  id="gasket-pocket-depth"
                  data-testid="gasket-pocket-slider"
                  type="range"
                  min={0}
                  max={0.15}
                  step={0.01}
                  value={pocketDepthIn}
                  onChange={(e) => setPocketDepthIn(Number(e.target.value))}
                  className="cad-slider w-full"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#243244] space-y-1.5 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-400">Pattern</span>
                <span className="text-slate-200">3-hole pattern (CONCEPT)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Envelope</span>
                <span className="text-slate-200 tabular-nums">
                  W {widthIn.toFixed(2)}&quot; × H {heightIn.toFixed(2)}&quot;
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Profile Check</span>
                <span className="text-amber-400">1 unclosed profile</span>
              </div>
            </div>

            {/* Circular Flange Bolt-Circle Tool (Circular Flanges ONLY) */}
            <div className="pt-3 border-t border-[#243244] space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-300 tracking-wider">
                  <CircleDot className="w-3 h-3" />
                  CIRCULAR FLANGE BOLT-CIRCLE
                </span>
                <button
                  type="button"
                  onClick={() => setShowFlangeOverlay((v) => !v)}
                  className={`px-2 py-0.5 text-[10px] border rounded-sm cursor-pointer ${
                    showFlangeOverlay
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                      : 'bg-[#0b1017] border-[#2a3b50] text-slate-300'
                  }`}
                >
                  {showFlangeOverlay ? '3D Flange ON' : 'Preview 3D Flange'}
                </button>
              </div>
              <p className="text-[10px] text-amber-200/90 bg-amber-950/20 border border-amber-500/40 px-2 py-1 rounded-sm">
                Scope guard: For circular flanges ONLY — never use for head-bolt positions.
              </p>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <label htmlFor="flange-bcd" className="block text-[10px] text-slate-400 mb-0.5">
                    BCD (IN)
                  </label>
                  <input
                    id="flange-bcd"
                    type="number"
                    step={0.125}
                    min={1.5}
                    max={8.0}
                    value={flangeBcdIn}
                    onChange={(e) => setFlangeBcdIn(clampNum(Number(e.target.value), 1.5, 8.0, 3.25))}
                    className="w-full px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="flange-bolts" className="block text-[10px] text-slate-400 mb-0.5">
                    BOLTS (N)
                  </label>
                  <input
                    id="flange-bolts"
                    type="number"
                    min={3}
                    max={12}
                    step={1}
                    value={flangeBoltCount}
                    onChange={(e) => setFlangeBoltCount(Math.round(clampNum(Number(e.target.value), 3, 12, 6)))}
                    className="w-full px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums">
                {flangePattern.points.length} holes @ R={(flangeBcdIn / 2).toFixed(3)}&quot; ·{' '}
                {flangePattern.points[0]
                  ? `P1 (${flangePattern.points[0].xIn.toFixed(3)}", ${flangePattern.points[0].yIn.toFixed(3)}")`
                  : ''}
              </div>
            </div>

            <div className="pt-3 border-t border-[#243244] space-y-2">
              <div className="text-[10px] text-slate-400 tracking-wider">EXPORT SKETCHED PART</div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => handleExport('mbd')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-sky-500/15 border border-sky-500/50 text-sky-300 hover:bg-sky-500/25 rounded-sm cursor-pointer font-mono text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export MBD JSON packet
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleExport('stl')}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-[#0b1017] border border-[#2a3b50] text-slate-200 hover:border-sky-400 rounded-sm cursor-pointer font-mono text-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export STL
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('dxf')}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-[#0b1017] border border-[#2a3b50] text-slate-200 hover:border-sky-400 rounded-sm cursor-pointer font-mono text-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export DXF
                  </button>
                </div>
              </div>
              {exportStatus && (
                <div
                  data-testid="sketch-export-status"
                  className="border border-emerald-500/40 bg-emerald-950/20 px-2.5 py-1.5 rounded-sm text-[11px] text-emerald-300"
                >
                  {exportStatus}
                </div>
              )}
            </div>

            {onUploadImage && (
              <div className="pt-3 border-t border-[#243244]">
                <DesignDrawerAssetUpload
                  title="DESIGN DRAWER — UPLOAD IMAGES ACROSS APP"
                  uploadedImages={uploadedImages}
                  activeImageId={activeReferenceImageId}
                  defaultCategory="reference"
                  uploadedFrom="design-drawer"
                  onUploadImage={onUploadImage}
                  onSelectImage={onSelectReferenceImage}
                  onRemoveImage={onRemoveImage}
                  compact
                />
              </div>
            )}
          </div>
        </section>

        {/* Right: Plan-View Sketch + 3D PBR Extrude Area */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#243244] bg-[#101721]">
              <h3 className="font-mono text-xs font-semibold text-slate-200">
                PLAN-VIEW SKETCH (XY DATUM)
              </h3>
              <span className="font-mono text-[11px] text-amber-400">1 unclosed profile</span>
            </div>

            <div className="flex-1 p-3 cad-grid-bg flex flex-col items-center justify-center gap-2">
              {(() => {
                const refImg = uploadedImages.find((im) => im.id === activeReferenceImageId) ?? null;
                if (!refImg) return null;
                return (
                  <div className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[#0e151f] border border-sky-500/40 rounded-sm font-mono text-[10px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <img src={refImg.dataUrl} alt={refImg.name} className="w-9 h-7 object-cover rounded-xs border border-[#243244]" />
                      <span className="text-sky-300 truncate">Design Drawer Ref: {refImg.name}</span>
                    </div>
                    <span className="text-slate-400 shrink-0">{refImg.category}</span>
                  </div>
                );
              })()}
              <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto">
                <rect
                  x={ox}
                  y={oy}
                  width={drawW}
                  height={drawH}
                  rx={drawR}
                  ry={drawR}
                  fill="rgba(56, 189, 248, 0.08)"
                  stroke="#38bdf8"
                  strokeWidth="2"
                />

                <path
                  d={`M ${ox + drawW * 0.36} ${oy + drawH * 0.22} L ${ox + drawW * 0.64} ${oy + drawH * 0.22}`}
                  stroke="#f59e0b"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
                <circle cx={ox + drawW * 0.36} cy={oy + drawH * 0.22} r="3.5" fill="#f59e0b" />
                <circle cx={ox + drawW * 0.64} cy={oy + drawH * 0.22} r="3.5" fill="#f59e0b" />
                <text
                  x={ox + drawW * 0.5}
                  y={oy + drawH * 0.18}
                  fill="#fbbf24"
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                  textAnchor="middle"
                >
                  OPEN CONTOUR (1 UNCLOSED PROFILE)
                </text>

                {pocketDepthIn > 0.001 && (
                  <g>
                    {[0.24, 0.56].map((frac, pi) => (
                      <rect
                        key={pi}
                        x={ox + drawW * frac}
                        y={oy + drawH * 0.3}
                        width={drawW * 0.2}
                        height={drawH * 0.4}
                        rx="4"
                        fill="rgba(245, 158, 11, 0.14)"
                        stroke="#f59e0b"
                        strokeWidth="1.2"
                        strokeDasharray="4 3"
                      />
                    ))}
                  </g>
                )}

                {holeXPositions.map((hx, idx) => (
                  <g key={idx}>
                    <circle
                      cx={hx}
                      cy={oy + drawH / 2}
                      r={holeR}
                      fill="#090d12"
                      stroke="#38bdf8"
                      strokeWidth="1.75"
                    />
                    {threadedHoles && (
                      <circle
                        cx={hx}
                        cy={oy + drawH / 2}
                        r={holeR + 3}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="0.9"
                        strokeDasharray="3 2"
                      />
                    )}
                    <line
                      x1={hx - holeR - 4}
                      y1={oy + drawH / 2}
                      x2={hx + holeR + 4}
                      y2={oy + drawH / 2}
                      stroke="#64748b"
                      strokeWidth="1"
                    />
                    <line
                      x1={hx}
                      y1={oy + drawH / 2 - holeR - 4}
                      x2={hx}
                      y2={oy + drawH / 2 + holeR + 4}
                      stroke="#64748b"
                      strokeWidth="1"
                    />
                  </g>
                ))}

                <line x1={ox} y1={oy + drawH + 18} x2={ox + drawW} y2={oy + drawH + 18} stroke="#94a3b8" strokeWidth="1" />
                <text
                  x={ox + drawW / 2}
                  y={oy + drawH + 32}
                  fill="#cbd5e1"
                  fontSize="11"
                  fontFamily="IBM Plex Mono, monospace"
                  textAnchor="middle"
                >
                  W {widthIn.toFixed(2)}&quot; · 3-HOLE Ø {holeDiaIn.toFixed(2)}&quot; {threadedHoles ? `-${threadPitchTpi} THREAD` : ''}
                </text>

                <line x1={ox - 18} y1={oy} x2={ox - 18} y2={oy + drawH} stroke="#94a3b8" strokeWidth="1" />
                <text
                  x={ox - 24}
                  y={oy + drawH / 2}
                  fill="#cbd5e1"
                  fontSize="11"
                  fontFamily="IBM Plex Mono, monospace"
                  textAnchor="middle"
                  transform={`rotate(-90 ${ox - 24} ${oy + drawH / 2})`}
                >
                  H {heightIn.toFixed(2)}&quot;
                </text>
              </svg>
            </div>
          </section>

          <section className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#243244] bg-[#101721]">
              <h3 className="font-mono text-xs font-semibold text-slate-200">
                3D EXTRUDE PREVIEW (STUDIO PBR)
              </h3>
              <span className="font-mono text-[11px] text-sky-300 tabular-nums">
                T = {thicknessIn.toFixed(2)}&quot; · R = {filletIn.toFixed(2)}&quot;{pocketDepthIn > 0 ? ` · P = ${pocketDepthIn.toFixed(2)}"` : ''}
              </span>
            </div>
            <div className="flex-1 min-h-[260px]">
              <GasketExtrudeViewport
                widthIn={widthIn}
                heightIn={heightIn}
                filletIn={filletIn}
                holeDiaIn={holeDiaIn}
                thicknessIn={thicknessIn}
                holeCount={holeCount}
                threadedHoles={threadedHoles}
                threadPitchTpi={threadPitchTpi}
                pocketDepthIn={pocketDepthIn}
                countersinkEnabled={countersinkEnabled}
                flangePreviewEnabled={showFlangeOverlay}
                flangeBoltCircleIn={flangeBcdIn}
                flangeBoltCount={flangeBoltCount}
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
