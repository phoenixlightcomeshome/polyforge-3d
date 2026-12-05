import { useEffect, useRef, useState } from 'react';
import { Box, Tag, Sun, Moon } from 'lucide-react';
import {
  AEROFORGE_ENGINES_12,
  CAMLESS_HEAD_CALLOUTS,
  ENGINE_3D_PROFILES,
} from '../../data/sbc350Data';
import { PolyForgeStudioState } from '../../types/polyforgeStudio';
import { EvaluatedSolidSpecs } from '../../utils/studioEngine';
import { FutureDrawWorkspace } from '../shared/FutureDrawWorkspace';
import { ProjectedCalloutPoint } from '../three/EngineBenchViewport';
import { RealisticPartViewport } from '../three/RealisticPartViewport';
import { RealisticEngineViewport } from '../three/RealisticEngineViewport';

interface DrawingSheetTabProps {
  selectedEngineId?: string;
  onSelectEngine?: (engineId: string) => void;
  onJumpToBenchPart?: (partId: string) => void;
  studioState?: PolyForgeStudioState;
  solidSpecs?: EvaluatedSolidSpecs;
}

type DrawingSheetChoice = 'gasket' | 'camless-unit' | 'future-draw';

export function DrawingSheetTab({
  selectedEngineId = 'SBC 350',
  onSelectEngine,
  onJumpToBenchPart,
  studioState,
  solidSpecs,
}: DrawingSheetTabProps) {
  const [sheetChoice, setSheetChoice] = useState<DrawingSheetChoice>('gasket');
  const [showCallouts, setShowCallouts] = useState<boolean>(true);
  const [activeCalloutNo, setActiveCalloutNo] = useState<number | null>(null);
  const [studioBg, setStudioBg] = useState<'dark' | 'white'>('white');
  const [projectedPts, setProjectedPts] = useState<ProjectedCalloutPoint[]>([]);
  const sheetCanvasRef = useRef<HTMLDivElement | null>(null);
  const [sheetWidth, setSheetWidth] = useState(820);

  useEffect(() => {
    const el = sheetCanvasRef.current;
    if (!el) return;
    const sync = () => {
      if (el.clientWidth > 0) setSheetWidth(el.clientWidth);
    };
    sync();
    const obs = new ResizeObserver(sync);
    obs.observe(el);
    return () => obs.disconnect();
  }, [sheetChoice]);

  const activeProfile = ENGINE_3D_PROFILES[selectedEngineId] ?? ENGINE_3D_PROFILES['SBC 350'];

  return (
    <div className="border border-[#243244] bg-[#080d14] rounded-md overflow-hidden">
      {/* Top Sheet Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-[#243244] bg-[#101721]">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <button
            type="button"
            onClick={() => setSheetChoice('gasket')}
            className={`px-2.5 py-1 rounded-sm border transition-colors cursor-pointer ${
              sheetChoice === 'gasket'
                ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                : 'bg-[#0b1017] border-[#253346] text-slate-300 hover:border-slate-400'
            }`}
          >
            SHT-01 · SBC HEAD GASKET
          </button>
          <button
            type="button"
            data-testid="sheet-tab-camless-unit"
            onClick={() => setSheetChoice('camless-unit')}
            className={`px-2.5 py-1 rounded-sm border transition-colors cursor-pointer ${
              sheetChoice === 'camless-unit'
                ? 'bg-amber-400 text-slate-950 border-amber-300 font-semibold'
                : 'bg-[#0b1017] border-[#253346] text-slate-300 hover:border-amber-400/60'
            }`}
          >
            MANIFOLD AND HEAD UNIT - SBC 350 CAMLESS
          </button>
          <button
            type="button"
            data-testid="sheet-tab-future-draw"
            onClick={() => setSheetChoice('future-draw')}
            className={`px-2.5 py-1 rounded-sm border transition-colors cursor-pointer ${
              sheetChoice === 'future-draw'
                ? 'bg-emerald-400 text-slate-950 border-emerald-300 font-semibold'
                : 'bg-[#0b1017] border-[#253346] text-slate-300 hover:border-emerald-400/60'
            }`}
          >
            FUTURE DRAW (A4–A0)
          </button>

          {sheetChoice !== 'future-draw' && (
            <>
              <span className="text-slate-400 ml-1">SCALE 1:2</span>
              <span className="font-semibold text-amber-400 border border-amber-500/50 bg-amber-950/30 px-2 py-0.5">
                NOT TO SCALE
              </span>
              <span className="text-[10px] text-amber-300 border border-amber-500/40 bg-amber-950/20 px-1.5 py-0.5">
                {sheetChoice === 'gasket' ? 'CONCEPT' : 'SOURCED / DERIVED'}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sheetChoice === 'camless-unit' && (
            <>
              <button
                type="button"
                data-testid="drawing-sheet-callouts-toggle"
                onClick={() => setShowCallouts((v) => !v)}
                aria-pressed={showCallouts}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-xs rounded-sm border cursor-pointer ${
                  showCallouts
                    ? 'bg-amber-400 text-slate-950 border-amber-300 font-semibold'
                    : 'bg-[#0b1017] border-[#253346] text-slate-300'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                CALLOUTS ({CAMLESS_HEAD_CALLOUTS.length})
              </button>
              <button
                type="button"
                onClick={() => setStudioBg((b) => (b === 'white' ? 'dark' : 'white'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-xs rounded-sm border bg-[#0b1017] border-[#253346] text-slate-300 hover:border-slate-400 cursor-pointer"
              >
                {studioBg === 'white' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {studioBg === 'white' ? 'WHITE STUDIO' : 'DARK BENCH'}
              </button>
            </>
          )}
          <span className="font-mono text-[11px] text-slate-400 hidden xl:inline">
            ASME Y14.5M-2018 · THIRD ANGLE PROJECTION · REV A
          </span>
          {onJumpToBenchPart && (
            <button
              type="button"
              onClick={() => onJumpToBenchPart(sheetChoice === 'gasket' ? 'block' : 'camless-heads')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-xs border border-sky-500/50 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 rounded-sm cursor-pointer"
            >
              <Box className="w-3.5 h-3.5" />
              View in 3D Bench
            </button>
          )}
        </div>
      </div>

      {/* SHEET 1: PRESERVED SHT-01 SBC HEAD GASKET */}
      {sheetChoice === 'gasket' && (
        <div className="p-4 cad-grid-bg">
          <div className="border-2 border-[#33465e] bg-[#070b11] p-3">
            <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-4">
              {/* Orthographic Views SVG */}
              <div className="border border-[#243244] bg-[#090e15] p-2">
                <svg
                  viewBox="0 0 860 470"
                  className="w-full h-auto"
                  role="img"
                  aria-label="SBC Head Gasket Engineering Drawing Sheet"
                >
                  <text
                    x="24"
                    y="28"
                    fill="#94a3b8"
                    fontSize="11"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    VIEW A-A: PLAN PROFILE (UNFOLDED)
                  </text>
                  <text
                    x="836"
                    y="28"
                    fill="#fbbf24"
                    fontSize="12"
                    fontWeight="700"
                    fontFamily="IBM Plex Mono, monospace"
                    textAnchor="end"
                  >
                    NOT TO SCALE · SCALE 1:2
                  </text>

                  <line
                    x1="70"
                    y1="175"
                    x2="700"
                    y2="175"
                    stroke="#38bdf8"
                    strokeOpacity="0.45"
                    strokeWidth="1"
                    strokeDasharray="14 4 3 4"
                  />
                  <line
                    x1="380"
                    y1="65"
                    x2="380"
                    y2="290"
                    stroke="#38bdf8"
                    strokeOpacity="0.45"
                    strokeWidth="1"
                    strokeDasharray="14 4 3 4"
                  />

                  <rect
                    x="120"
                    y="85"
                    width="520"
                    height="180"
                    rx="14"
                    ry="14"
                    fill="rgba(56, 189, 248, 0.05)"
                    stroke="#e2e8f0"
                    strokeWidth="2.2"
                  />

                  {[200, 320, 440, 560].map((cx, i) => (
                    <g key={i}>
                      <circle
                        cx={cx}
                        cy="175"
                        r="36"
                        fill="none"
                        stroke="#64748b"
                        strokeWidth="1.2"
                        strokeDasharray="6 4"
                      />
                      <text
                        x={cx}
                        y="224"
                        fill="#94a3b8"
                        fontSize="9"
                        fontFamily="IBM Plex Mono, monospace"
                        textAnchor="middle"
                      >
                        CYL {i + 1} REF
                      </text>
                    </g>
                  ))}

                  {[260, 380, 500].map((hx, idx) => (
                    <g key={idx}>
                      <circle
                        cx={hx}
                        cy="175"
                        r="11"
                        fill="#070b11"
                        stroke="#38bdf8"
                        strokeWidth="2"
                      />
                      <line x1={hx - 16} y1="175" x2={hx + 16} y2="175" stroke="#38bdf8" strokeWidth="0.9" />
                      <line x1={hx} y1="159" x2={hx} y2="191" stroke="#38bdf8" strokeWidth="0.9" />
                    </g>
                  ))}

                  <line x1="120" y1="268" x2="120" y2="312" stroke="#64748b" strokeWidth="1" />
                  <line x1="640" y1="268" x2="640" y2="312" stroke="#64748b" strokeWidth="1" />
                  <line x1="120" y1="304" x2="640" y2="304" stroke="#94a3b8" strokeWidth="1.2" />
                  <rect x="300" y="294" width="160" height="18" fill="#090e15" />
                  <text
                    x="380"
                    y="307"
                    fill="#e2e8f0"
                    fontSize="11"
                    fontFamily="IBM Plex Mono, monospace"
                    textAnchor="middle"
                  >
                    24.00&quot; ± 0.015&quot;
                  </text>

                  <line x1="78" y1="85" x2="115" y2="85" stroke="#64748b" strokeWidth="1" />
                  <line x1="78" y1="265" x2="115" y2="265" stroke="#64748b" strokeWidth="1" />
                  <line x1="86" y1="85" x2="86" y2="265" stroke="#94a3b8" strokeWidth="1.2" />
                  <text
                    x="74"
                    y="175"
                    fill="#e2e8f0"
                    fontSize="11"
                    fontFamily="IBM Plex Mono, monospace"
                    textAnchor="middle"
                    transform="rotate(-90 74 175)"
                  >
                    10.00&quot; ± 0.015&quot;
                  </text>

                  <line x1="636" y1="89" x2="676" y2="58" stroke="#38bdf8" strokeWidth="1" />
                  <line x1="676" y1="58" x2="836" y2="58" stroke="#38bdf8" strokeWidth="1" />
                  <text x="680" y="52" fill="#7dd3fc" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                    4× R0.50&quot; ±0.010&quot;
                  </text>

                  <line x1="508" y1="168" x2="555" y2="112" stroke="#38bdf8" strokeWidth="1" />
                  <line x1="555" y1="112" x2="836" y2="112" stroke="#38bdf8" strokeWidth="1" />
                  <text x="560" y="106" fill="#7dd3fc" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                    3× Ø0.75&quot; +0.005 / -0.002 [A][B]
                  </text>

                  <text
                    x="24"
                    y="364"
                    fill="#94a3b8"
                    fontSize="11"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    SIDE SECTION B-B (THICKNESS PROFILE)
                  </text>
                  <rect
                    x="120"
                    y="386"
                    width="520"
                    height="18"
                    fill="rgba(56, 189, 248, 0.12)"
                    stroke="#e2e8f0"
                    strokeWidth="1.8"
                  />
                  {Array.from({ length: 26 }).map((_, idx) => (
                    <line
                      key={idx}
                      x1={130 + idx * 20}
                      y1="404"
                      x2={140 + idx * 20}
                      y2="386"
                      stroke="#38bdf8"
                      strokeOpacity="0.4"
                      strokeWidth="1"
                    />
                  ))}
                  <line x1="652" y1="386" x2="684" y2="386" stroke="#64748b" strokeWidth="1" />
                  <line x1="652" y1="404" x2="684" y2="404" stroke="#64748b" strokeWidth="1" />
                  <text x="692" y="399" fill="#e2e8f0" fontSize="11" fontFamily="IBM Plex Mono, monospace">
                    0.25&quot; ± 0.003&quot;
                  </text>

                  <rect x="520" y="426" width="22" height="20" fill="#090e15" stroke="#e2e8f0" strokeWidth="1.2" />
                  <text x="531" y="440" fill="#e2e8f0" fontSize="11" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
                    A
                  </text>
                  <text x="550" y="440" fill="#94a3b8" fontSize="10" fontFamily="IBM Plex Mono, monospace">
                    PRIMARY DECK DATUM (FLATNESS 0.002&quot;)
                  </text>
                </svg>
              </div>

              {/* Right Column: Notes, Tolerances, PBR Inset, Legend, Title Block */}
              <div className="flex flex-col gap-3 font-mono text-xs">
                <section className="border border-amber-500/50 bg-[#12100a] p-3">
                  <h3 className="text-[11px] font-semibold text-amber-300 border-b border-amber-500/30 pb-1.5 mb-2">
                    GENERAL DRAWING NOTES
                  </h3>
                  <ol className="list-decimal list-inside space-y-1.5 text-[11px] text-slate-200 leading-relaxed">
                    <li className="text-amber-300 font-semibold">
                      uncalibrated — do not quote tolerances
                    </li>
                    <li className="text-rose-400 font-semibold">
                      TDC HEIGHT UNMEASURED
                    </li>
                    <li>Material: 301 Full-Hard Stainless Steel MLS / Viton coat.</li>
                    <li>Remove all burrs and sharp edges R0.005 max.</li>
                    <li>Drawing marked NOT TO SCALE; use explicit callouts only.</li>
                  </ol>
                </section>

                <section className="border border-[#243244] bg-[#0b1017] p-3">
                  <h3 className="text-[11px] font-semibold text-sky-300 border-b border-[#243244] pb-1.5 mb-2">
                    UNLESS OTHERWISE SPECIFIED (INCHES)
                  </h3>
                  <div className="space-y-1 text-[11px] tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-400">.X DECIMALS</span>
                      <span className="text-slate-200">± 0.030&quot;</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">.XX DECIMALS</span>
                      <span className="text-slate-200">± 0.015&quot;</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">.XXX DECIMALS</span>
                      <span className="text-slate-200">± 0.003&quot;</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">ANGULAR</span>
                      <span className="text-slate-200">± 0.5°</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">SURFACE FINISH</span>
                      <span className="text-slate-200">32 Ra µin</span>
                    </div>
                  </div>
                </section>

                {/* 3D PBR Inset */}
                <section className="border border-[#243244] bg-[#0b1017] p-2">
                  <div className="text-[10px] text-sky-300 mb-1.5">
                    ISOMETRIC PBR REFERENCE (showroomPbrRenderer)
                  </div>
                  <RealisticPartViewport model="gasket-mls" heightClass="h-[135px]" />
                </section>

                {/* Formal CAD Title Block */}
                <section className="mt-auto border-2 border-[#33465e] bg-[#0c131c]">
                  <div className="px-3 py-1.5 border-b border-[#243244] bg-[#131d2a] font-semibold text-sky-300 text-[11px]">
                    QUANTUM STUDIO · POLYFORGE 3D
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-y divide-[#243244] text-[11px]">
                    <div className="p-2">
                      <div className="text-[9px] text-slate-400">TITLE</div>
                      <div className="text-slate-100 font-semibold">SBC HEAD GASKET</div>
                    </div>
                    <div className="p-2">
                      <div className="text-[9px] text-slate-400">DWG NO. (PLACEHOLDER)</div>
                      <div className="text-slate-100">QF-HG-350-A</div>
                    </div>
                    <div className="p-2">
                      <div className="text-[9px] text-slate-400">SCALE</div>
                      <div className="text-slate-100">1:2 (NOT TO SCALE)</div>
                    </div>
                    <div className="p-2">
                      <div className="text-[9px] text-slate-400">REV / DATE</div>
                      <div className="text-slate-100">REV A · 2026-12-03</div>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SHEET 2: LABELED REALISTIC ISOMETRIC TECHNICAL DRAWING */}
      {sheetChoice === 'camless-unit' && (
        <div className="p-4 cad-grid-bg" data-testid="camless-unit-drawing-sheet">
          <div className="border-2 border-[#33465e] bg-[#070b11] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[#243244] font-mono text-xs">
              <div>
                <h2 className="text-sm font-bold text-slate-100 tracking-wide">
                  MANIFOLD AND HEAD UNIT - SBC 350 CAMLESS
                </h2>
                <p className="text-[11px] text-slate-400">
                  Live Isometric Technical Drawing · {activeProfile.description}
                </p>
              </div>
              {onSelectEngine && (
                <div className="flex items-center gap-2">
                  <label htmlFor="sheet-engine-select" className="text-[10px] text-slate-400">
                    ENGINE TYPE:
                  </label>
                  <select
                    id="sheet-engine-select"
                    value={selectedEngineId}
                    onChange={(e) => onSelectEngine(e.target.value)}
                    className="px-2 py-1 bg-[#0b1017] border border-[#2a3b50] text-sky-300 rounded-sm text-xs"
                  >
                    {AEROFORGE_ENGINES_12.map((eng) => (
                      <option key={eng.id} value={eng.id}>
                        {eng.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4">
              {/* Live Isometric PBR Render + Synchronized Leader Callouts */}
              <div
                ref={sheetCanvasRef}
                className="relative border border-[#243244] bg-[#0b1017] rounded-sm overflow-hidden min-h-[460px]"
              >
                <RealisticEngineViewport
                  engineId={selectedEngineId}
                  studioBg={studioBg}
                  heightClass="h-[460px]"
                  cameraPosition={[4.3, 3.0, 4.4]}
                  cameraTarget={[0, 1.4, 0.25]}
                  showCallouts={showCallouts}
                  onCalloutsProjected={setProjectedPts}
                />

                {showCallouts && projectedPts.length > 0 && (() => {
                  const leftItems = new Set([1, 2, 5, 7, 12]);
                  const boxW = Math.min(242, Math.max(175, Math.floor(sheetWidth * 0.265)));
                  let leftRow = 0;
                  let rightRow = 0;
                  const layoutPts = projectedPts.map((pt) => {
                    const onLeft = leftItems.has(pt.itemNo);
                    const rowIdx = onLeft ? leftRow++ : rightRow++;
                    const topPx = onLeft ? 20 + rowIdx * 62 : 16 + rowIdx * 52;
                    const anchorX = onLeft ? 14 + boxW : Math.max(boxW + 30, sheetWidth - 14 - boxW);
                    const anchorY = topPx + 13;
                    return { pt, onLeft, topPx, anchorX, anchorY, boxW };
                  });

                  return (
                    <div
                      className="absolute inset-0 pointer-events-none overflow-hidden"
                      role="img"
                      aria-label="Manifold and Head Unit SBC 350 Camless Technical Callout Overlay"
                    >
                      <svg className="w-full h-full">
                        {layoutPts.map(({ pt, anchorX, anchorY }) => {
                          if (!pt.visible) return null;
                          const isActive = activeCalloutNo === pt.itemNo;
                          const lineColor = isActive
                            ? '#0284c7'
                            : studioBg === 'white'
                              ? '#0f172a'
                              : '#fbbf24';
                          return (
                            <g key={pt.id}>
                              <line
                                x1={pt.sx}
                                y1={pt.sy}
                                x2={anchorX}
                                y2={anchorY}
                                stroke={lineColor}
                                strokeWidth={isActive ? 2 : 1.15}
                                strokeOpacity={0.9}
                              />
                              <circle
                                cx={pt.sx}
                                cy={pt.sy}
                                r="3.8"
                                fill="#f59e0b"
                                stroke="#090d12"
                                strokeWidth="1"
                              />
                            </g>
                          );
                        })}
                      </svg>
                      {layoutPts.map(({ pt, onLeft, topPx, boxW: bw }) => {
                        if (!pt.visible) return null;
                        const isActive = activeCalloutNo === pt.itemNo;
                        return (
                          <button
                            key={pt.id}
                            type="button"
                            onClick={() =>
                              setActiveCalloutNo((n) => (n === pt.itemNo ? null : pt.itemNo))
                            }
                            style={{
                              top: `${topPx}px`,
                              left: onLeft ? '14px' : undefined,
                              right: onLeft ? undefined : '14px',
                              width: `${bw}px`,
                            }}
                            className={`absolute pointer-events-auto text-left px-2 py-1 rounded-sm border font-mono text-[10px] leading-tight transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-sky-600 text-white border-sky-400 font-semibold'
                                : studioBg === 'white'
                                  ? 'bg-white/95 text-slate-900 border-slate-700 hover:border-sky-600'
                                  : 'bg-[#090d12]/92 text-slate-100 border-amber-500/70 hover:border-sky-400'
                            }`}
                          >
                            <span className="font-bold mr-1">{pt.itemNo}.</span>
                            {pt.label}
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Right Column: 13-Callout Interactive Schedule + Title Block */}
              <div className="flex flex-col gap-3 font-mono text-xs">
                <section className="border border-[#243244] bg-[#0b1017] rounded-sm overflow-hidden flex-1 flex flex-col">
                  <div className="px-3 py-2 border-b border-[#243244] bg-[#111925] flex items-center justify-between">
                    <span className="text-sky-300 font-semibold text-[11px]">
                      UNIT CALLOUT SCHEDULE ({CAMLESS_HEAD_CALLOUTS.length})
                    </span>
                    <span className="text-[10px] text-slate-400">Click row to highlight</span>
                  </div>
                  <div className="divide-y divide-[#1b2736] overflow-y-auto max-h-[300px]">
                    {CAMLESS_HEAD_CALLOUTS.map((co) => {
                      const active = activeCalloutNo === co.itemNo;
                      return (
                        <button
                          key={co.id}
                          type="button"
                          onClick={() =>
                            setActiveCalloutNo((n) => (n === co.itemNo ? null : co.itemNo))
                          }
                          className={`w-full text-left px-3 py-2 transition-colors cursor-pointer ${
                            active ? 'bg-sky-500/15' : 'hover:bg-[#101823]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-100 font-semibold text-[11px]">
                              <span className="text-amber-300 mr-1.5">
                                #{String(co.itemNo).padStart(2, '0')}
                              </span>
                              {co.label}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{co.specNote}</div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Formal Title Block */}
                <section className="border-2 border-[#33465e] bg-[#0c131c]">
                  <div className="px-3 py-1.5 border-b border-[#243244] bg-[#131d2a] font-semibold text-sky-300 text-[11px]">
                    QUANTUM STUDIO · CAMLESS ASSEMBLY SHEET
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-y divide-[#243244] text-[11px]">
                    <div className="p-2">
                      <div className="text-[9px] text-slate-400">TITLE</div>
                      <div className="text-slate-100 font-semibold">
                        MANIFOLD AND HEAD UNIT - SBC 350 CAMLESS
                      </div>
                    </div>
                    <div className="p-2">
                      <div className="text-[9px] text-slate-400">REFERENCE</div>
                      <div className="text-slate-100">Weiand #7136 / Performer 60909</div>
                    </div>
                    <div className="p-2">
                      <div className="text-[9px] text-slate-400">APEX / BORE PITCH</div>
                      <div className="text-emerald-300">12.763277&quot; / 4.400&quot;</div>
                    </div>
                    <div className="p-2">
                      <div className="text-[9px] text-slate-400">VALVE ORDER</div>
                      <div className="text-slate-100">E-I-I-E-E-I-I-E (Vertical)</div>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SHEET 3: FUTURE DRAW STUDIO (A4-A0) */}
      {sheetChoice === 'future-draw' && (
        <div className="p-4 cad-grid-bg">
          <FutureDrawWorkspace
            selectedEngineId={selectedEngineId}
            studioState={studioState}
            solidSpecs={solidSpecs}
          />
        </div>
      )}
    </div>
  );
}
