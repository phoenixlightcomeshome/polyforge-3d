import { useState } from 'react';
import { CALIBRATION_TARGETS } from '../../data/sbc350Data';
import { ParametricEngineSpec } from '../../data/parametricEngines';
import { UploadedImageAsset } from '../../data/sharedAssets';
import { DesignDrawerAssetUpload } from '../shared/DesignDrawerAssetUpload';

interface CalibrateTabProps {
  loadedEngineSpec?: ParametricEngineSpec;
  uploadedImages?: UploadedImageAsset[];
  activeReferenceImageId?: string | null;
  onUploadImage?: (asset: UploadedImageAsset) => void;
  onSelectReferenceImage?: (id: string | null) => void;
  onRemoveImage?: (id: string) => void;
}

export function CalibrateTab({
  loadedEngineSpec,
  uploadedImages = [],
  activeReferenceImageId = null,
  onUploadImage,
  onSelectReferenceImage,
  onRemoveImage,
}: CalibrateTabProps = {}) {
  const [selectedId, setSelectedId] = useState<string>('block-length');
  const [scaleInPerPx] = useState<number>(0.1);
  const [probePixels, setProbePixels] = useState<number>(125);
  const [refOpacity, setRefOpacity] = useState<number>(0.42);
  const activeRefImage = uploadedImages.find((im) => im.id === activeReferenceImageId) ?? null;

  const selectedTarget =
    CALIBRATION_TARGETS.find((t) => t.id === selectedId) ?? CALIBRATION_TARGETS[0];

  const probeResultIn = (Number.isFinite(probePixels) ? Math.max(0, probePixels) : 0) * scaleInPerPx;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_390px] gap-4">
      {/* Left: Photo-Scale Calibration Blueprint (imageSketchCalibrator) */}
      <section className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#243244] bg-[#101721]">
          <div>
            <h2 className="font-mono text-xs font-semibold tracking-wider text-slate-100">
              PHOTO-SCALE CALIBRATION BENCH — {loadedEngineSpec?.name.toUpperCase() ?? 'SBC 350'} ORTHOGRAPHIC REFERENCE
            </h2>
            <p className="font-mono text-[11px] text-slate-400 mt-0.5">
              Module: imageSketchCalibrator · {activeRefImage ? `Overlaying ${activeRefImage.name}` : '3 calibrated targets locked'} · Unverified datums flagged NEEDING RAY&apos;S MEASUREMENT
            </p>
          </div>
          <div className="flex items-center gap-2">
            {activeRefImage && (
              <label className="flex items-center gap-1.5 font-mono text-[10px] text-slate-300">
                <span>Photo Opacity</span>
                <input
                  type="range"
                  min={0.1}
                  max={0.95}
                  step={0.05}
                  value={refOpacity}
                  onChange={(e) => setRefOpacity(Number(e.target.value))}
                  className="w-16 accent-sky-400"
                />
              </label>
            )}
            <div className="font-mono text-xs px-3 py-1.5 border border-sky-500/40 bg-sky-500/10 text-sky-300 tabular-nums">
              Scale {scaleInPerPx.toFixed(2)}&quot;/px
            </div>
          </div>
        </div>

        {/* Orthographic Photo-Scale Canvas SVG */}
        <div className="flex-1 p-4 cad-grid-bg flex items-center justify-center min-h-[440px]">
          <svg
            viewBox="0 0 760 400"
            className="w-full max-w-[780px] h-auto border border-[#243244] bg-[#090e14]/90"
            role="img"
            aria-label="Engine side-profile photo calibration diagram"
          >
            {activeRefImage && (
              <image
                href={activeRefImage.dataUrl}
                x="60"
                y="45"
                width="640"
                height="320"
                preserveAspectRatio="xMidYMid meet"
                opacity={refOpacity}
              />
            )}
            <g stroke="#334155" strokeWidth="1">
              <line x1="60" y1="36" x2="700" y2="36" />
              {[0, 100, 200, 300, 400, 500, 600].map((px) => (
                <g key={px}>
                  <line x1={60 + px} y1="30" x2={60 + px} y2="42" />
                  <text
                    x={60 + px}
                    y="24"
                    fill="#64748b"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                    textAnchor="middle"
                  >
                    {px}px
                  </text>
                </g>
              ))}
            </g>

            {/* Stylized Orthographic SBC 350 Camless + Blower Silhouette */}
            <g stroke="#64748b" strokeWidth="1.5" fill="#131c28">
              <path d="M 170 250 L 590 250 L 570 292 L 320 292 L 290 268 L 170 268 Z" />
              <rect x="140" y="155" width="480" height="95" rx="2" stroke="#ea580c" strokeOpacity="0.6" />
              <rect x="210" y="118" width="200" height="37" fill="#1b2736" />
              {/* Vertical Solenoids Silhouette */}
              {[230, 260, 290, 320, 350, 380].map((sx) => (
                <rect key={sx} x={sx} y="92" width="10" height="24" fill="#1d4ed8" fillOpacity="0.45" />
              ))}
              {/* Blower + Horn */}
              <rect x="255" y="88" width="130" height="28" fill="#1e2d3f" />
              <ellipse cx="320" cy="80" rx="44" ry="8" fill="#15202e" />
              <rect x="570" y="165" width="50" height="75" fill="#182230" />
              <circle cx="600" cy="212" r="24" fill="#0f1723" stroke="#94a3b8" />
              <rect x="122" y="148" width="18" height="106" fill="#16202c" />
            </g>

            {CALIBRATION_TARGETS.map((target) => {
              const isSelected = target.id === selectedId;
              const isFlagged = target.flag !== 'CALIBRATED';
              const strokeColor = isSelected
                ? '#38bdf8'
                : isFlagged
                  ? '#f59e0b'
                  : '#10b981';

              const labelText = `${target.label}: ${target.displayValue}`;
              const boxW = Math.max(156, labelText.length * 6.4 + 18);
              const midX = Math.min(745 - boxW / 2, Math.max(15 + boxW / 2, (target.coord.x1 + target.coord.x2) / 2));
              const midY = (target.coord.y1 + target.coord.y2) / 2;

              return (
                <g
                  key={target.id}
                  onClick={() => setSelectedId(target.id)}
                  className="cursor-pointer"
                >
                  <line
                    x1={target.coord.x1}
                    y1={target.coord.y1}
                    x2={target.coord.x2}
                    y2={target.coord.y2}
                    stroke={strokeColor}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                    strokeDasharray={isFlagged ? '5 4' : undefined}
                  />
                  <circle cx={target.coord.x1} cy={target.coord.y1} r="4" fill={strokeColor} />
                  <circle cx={target.coord.x2} cy={target.coord.y2} r="4" fill={strokeColor} />
                  <rect
                    x={midX - boxW / 2}
                    y={midY - 22}
                    width={boxW}
                    height="18"
                    rx="2"
                    fill="#090d12"
                    stroke={strokeColor}
                    strokeWidth="1"
                  />
                  <text
                    x={midX}
                    y={midY - 9}
                    fill={isFlagged ? '#fcd34d' : '#e2e8f0'}
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                    textAnchor="middle"
                  >
                    {labelText}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Right: Reference Targets, Unverified Flags & Live Probe */}
      <div className="flex flex-col gap-4">
        <section className="border border-[#243244] bg-[#0e151f] rounded-md p-4">
          <div className="flex items-center justify-between border-b border-[#243244] pb-2.5 mb-3">
            <h3 className="font-mono text-xs font-semibold text-sky-300">
              CALIBRATION REFERENCE TARGETS
            </h3>
            <span className="font-mono text-xs text-slate-300 tabular-nums">0.10&quot;/px</span>
          </div>

          <div className="space-y-2">
            {CALIBRATION_TARGETS.filter((t) => t.flag === 'CALIBRATED').map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                className={`w-full text-left px-3 py-2.5 border rounded-sm transition-colors cursor-pointer ${
                  selectedId === t.id
                    ? 'border-sky-400 bg-sky-500/15'
                    : 'border-[#223042] bg-[#0b1017] hover:border-slate-500'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-slate-100 font-medium">{t.label}</span>
                  <span className="text-emerald-400 font-semibold tabular-nums">
                    {t.displayValue}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
                  <span>{t.pixelSpan} px span</span>
                  <span className="text-emerald-300">
                    Measured / Sourced · {(t.pixelSpan! * scaleInPerPx).toFixed(2)}&quot; verified
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="border border-[#243244] bg-[#0e151f] rounded-md p-4">
          <div className="flex items-center justify-between border-b border-[#243244] pb-2.5 mb-3">
            <h3 className="font-mono text-xs font-semibold text-amber-300">
              PHOTO-ESTIMATED / PENDING DATUMS
            </h3>
            <span className="font-mono text-[10px] text-rose-300">NEEDING RAY&apos;S MEASUREMENT</span>
          </div>

          <div
            data-testid="calibrate-distortion-warning"
            className="mb-3 p-2 border border-amber-500/40 bg-amber-950/25 rounded-sm font-mono text-[10px] text-amber-200"
          >
            PERSPECTIVE &amp; PARALLAX WARNING: Photo-scaled probes are subject to lens distortion and off-plane angle error — verify every flange/bolt span with physical calipers before machining.
          </div>

          <div className="space-y-2.5">
            {CALIBRATION_TARGETS.filter((t) => t.flag !== 'CALIBRATED').map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                className={`w-full text-left px-3 py-2.5 border rounded-sm transition-colors cursor-pointer ${
                  selectedId === t.id
                    ? 'border-amber-400 bg-amber-500/15'
                    : 'border-[#33291a] bg-[#14110b] hover:border-amber-500/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-xs">
                  <span className="text-slate-100 font-medium">{t.label}</span>
                  <span
                    className={`font-semibold ${
                      t.flag === 'UNMEASURED' ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  >
                    {t.displayValue}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1 font-mono text-[10px] text-slate-400">
                  <span>{t.flag === 'UNMEASURED' ? 'UNMEASURED' : 'PHOTO-ESTIMATED'}</span>
                  <span className="text-rose-300">{t.flag}</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* imageSketchCalibrator Pixel Probe Calculator */}
        <section className="border border-[#243244] bg-[#0b1017] rounded-md p-4 font-mono text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-sky-300 font-semibold">
              IMAGE SKETCH CALIBRATOR PROBE
            </span>
            <span className="text-[10px] text-slate-400">DERIVED @ 0.10&quot;/px</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="calib-probe-px" className="text-slate-300 text-[11px]">
              Sample Pixel Span:
            </label>
            <input
              id="calib-probe-px"
              type="number"
              min={0}
              max={2000}
              step={1}
              value={probePixels}
              onChange={(e) => setProbePixels(Number(e.target.value))}
              className="w-24 px-2 py-1 text-right bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums"
            />
          </div>
          <div className="flex justify-between text-[11px] pt-1 border-t border-[#1e2a3a] tabular-nums">
            <span className="text-slate-400">Converted Span (DERIVED):</span>
            <span className="text-sky-300 font-semibold">{probeResultIn.toFixed(2)}&quot;</span>
          </div>
          <div className="pt-1 border-t border-[#1e2a3a] text-[11px] text-slate-400">
            Selected: <span className="text-slate-100">{selectedTarget.label}</span> ({selectedTarget.displayValue})
          </div>
        </section>

        {onUploadImage && (
          <DesignDrawerAssetUpload
            title="CALIBRATION PHOTO OVERLAYS"
            uploadedImages={uploadedImages}
            activeImageId={activeReferenceImageId}
            defaultCategory="reference"
            uploadedFrom="design-drawer"
            onUploadImage={onUploadImage}
            onSelectImage={onSelectReferenceImage}
            onRemoveImage={onRemoveImage}
            compact
          />
        )}
      </div>
    </div>
  );
}
