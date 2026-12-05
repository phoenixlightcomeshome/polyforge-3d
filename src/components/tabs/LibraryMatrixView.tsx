import { useMemo, useState } from 'react';
import { AlertTriangle, Hammer, Layers, ShieldAlert } from 'lucide-react';
import { LibraryMatrixPage } from '../LibraryMatrixPage';
import { build14SectionMatrixNodes } from '../../clusters/sectionMatrixAdapter';
import { SECTION_IDS, type SectionId } from '../../core/invariants';
import { forgePartFromInput, type ForgeInput } from '../../forge/partForgePipeline';
import { STEP_EXPORT_CAPABILITY } from '../../utils/exportGenerators';

interface LibraryMatrixViewProps {
  onJumpToTab?: (tab: 'mfg-matrix' | 'parts-matrix' | 'living-stage') => void;
}

export function LibraryMatrixView({ onJumpToTab }: LibraryMatrixViewProps) {
  const initialParts = useMemo(() => build14SectionMatrixNodes(), []);
  const [gateActionNotice, setGateActionNotice] = useState<string | null>(null);

  // Part Forge pipeline state
  const [forgeKind, setForgeKind] = useState<ForgeInput['kind']>('measurement');
  const [partName, setPartName] = useState('Billet Throttle Spacer');
  const [forgeSection, setForgeSection] = useState<SectionId>('13_FORGE_INGESTION');
  const [outerDiaIn, setOuterDiaIn] = useState(4.25);
  const [thicknessIn, setThicknessIn] = useState(0.5);
  const [caliperSource, setCaliperSource] = useState('Mitutoyo Caliper Check #12');
  const [ideaNotes, setIdeaNotes] = useState('Rough concept flange ring awaiting CMM inspection');
  const [photoFilename, setPhotoFilename] = useState('shop-flange-photo.jpg');

  const loadedSections = useMemo(() => new Set<SectionId>(SECTION_IDS), []);

  const forgedArtifact = useMemo(() => {
    const input: ForgeInput =
      forgeKind === 'measurement'
        ? {
            kind: 'measurement',
            partName: partName.trim() || 'Custom Forged Part',
            section: forgeSection,
            outerDiaIn: Number.isFinite(outerDiaIn) && outerDiaIn > 0 ? outerDiaIn : 4.0,
            thicknessIn: Number.isFinite(thicknessIn) && thicknessIn > 0 ? thicknessIn : 0.375,
            source: caliperSource.trim() || 'Shop Caliper Measurement',
          }
        : forgeKind === 'idea'
          ? {
              kind: 'idea',
              partName: partName.trim() || 'Concept Part',
              section: forgeSection,
              notes: ideaNotes,
            }
          : {
              kind: 'photo_stub',
              partName: partName.trim() || 'Photo Stub Part',
              section: forgeSection,
              filename: photoFilename,
            };
    return forgePartFromInput(input, loadedSections);
  }, [forgeKind, partName, forgeSection, outerDiaIn, thicknessIn, caliperSource, ideaNotes, photoFilename, loadedSections]);

  const svgDataUri = useMemo(
    () => `data:image/svg+xml;utf8,${encodeURIComponent(forgedArtifact.svgBlueprint)}`,
    [forgedArtifact.svgBlueprint],
  );

  return (
    <div className="space-y-4" data-testid="library-matrix-view">
      {/* Honest Engineering Boundaries Banner */}
      <div className="border border-amber-500/40 bg-amber-950/20 rounded-md px-4 py-2.5 font-mono text-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <strong>HONEST BOUNDARIES:</strong> Part Forge has no photo-to-3D reconstruction and no full 3D STEP/IGES export ({STEP_EXPORT_CAPABILITY.nurbsStepStatus} — would need a WASM CAD kernel such as opencascade.js). Any UNMAPPED spec or missing section hard-blocks CAM &amp; Release-for-Shop.
          </span>
        </div>
        {onJumpToTab && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onJumpToTab('living-stage')}
              className="px-2.5 py-1 rounded-sm border border-sky-500/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 cursor-pointer"
            >
              Open Living Stage
            </button>
            <button
              type="button"
              onClick={() => onJumpToTab('mfg-matrix')}
              className="px-2.5 py-1 rounded-sm border border-[#2a394e] bg-[#101721] text-slate-200 hover:border-sky-400 cursor-pointer"
            >
              7) MFG Matrix
            </button>
          </div>
        )}
      </div>

      {gateActionNotice && (
        <div className="border border-sky-500/50 bg-sky-950/30 rounded-md px-4 py-2 font-mono text-xs text-sky-200">
          {gateActionNotice}
        </div>
      )}

      {/* Authoritative 14-Section LibraryMatrixPage */}
      <LibraryMatrixPage
        initialParts={initialParts}
        onExportCam={() =>
          setGateActionNotice('CAM Export permitted: all 14 sections verified with zero UNMAPPED blockers.')
        }
        onReleaseForShop={() =>
          setGateActionNotice('Release-for-Shop permitted: baseline and cluster checks passed.')
        }
      />

      {/* Part Forge Ingestion Pipeline (src/forge/partForgePipeline.ts) */}
      <section
        data-testid="part-forge-pipeline-panel"
        className="border border-[#243244] bg-[#0b1017] rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f2c3d] pb-3">
          <div className="flex items-center gap-2">
            <Hammer className="w-4 h-4 text-sky-400" />
            <div>
              <h3 className="font-mono text-sm font-bold text-slate-100">
                PART FORGE INGESTION PIPELINE (MEASUREMENT · IDEA · PHOTO STUB)
              </h3>
              <p className="font-mono text-[11px] text-slate-400">
                Verified caliper/CMM measurements generate G-code preview; Idea &amp; Photo Stub inputs flag UNMAPPED and hard-block CAM &amp; Shop Release.
              </p>
            </div>
          </div>
          <span
            data-testid="forge-gate-status"
            className={`px-2.5 py-1 font-mono text-xs font-bold rounded-sm border ${
              forgedArtifact.camAllowed
                ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-300'
                : 'border-rose-500/70 bg-rose-950/40 text-rose-300'
            }`}
          >
            {forgedArtifact.camAllowed ? 'VERIFIED — CAM & SHOP ALLOWED' : 'UNMAPPED — CAM & SHOP BLOCKED'}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 font-mono text-xs">
          {/* Controls */}
          <div className="lg:col-span-5 space-y-3 bg-[#101721] border border-[#223043] rounded-md p-3.5">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Forge Ingestion Mode">
              {(
                [
                  { id: 'measurement', label: 'Verified Measurement' },
                  { id: 'idea', label: 'Concept Idea (UNMAPPED)' },
                  { id: 'photo_stub', label: 'Photo Stub (UNMAPPED)' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setForgeKind(m.id)}
                  className={`px-2.5 py-1.5 rounded-sm border text-[11px] cursor-pointer ${
                    forgeKind === m.id
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                      : 'bg-[#0b1017] border-[#263549] text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">Part Name</span>
                <input
                  type="text"
                  aria-label="Forge Part Name"
                  value={partName}
                  onChange={(e) => setPartName(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[#0b1017] border border-[#2a394e] rounded-sm text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">Target Section (1–14)</span>
                <select
                  aria-label="Forge Target Section"
                  value={forgeSection}
                  onChange={(e) => setForgeSection(e.target.value as SectionId)}
                  className="w-full px-2 py-1.5 bg-[#0b1017] border border-[#2a394e] rounded-sm text-slate-100"
                >
                  {SECTION_IDS.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {forgeKind === 'measurement' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[10px] text-slate-400">Outer Dia (in)</span>
                    <input
                      type="number"
                      step="0.05"
                      min="0.25"
                      max="24"
                      aria-label="Forge Outer Diameter (in)"
                      value={outerDiaIn}
                      onChange={(e) => setOuterDiaIn(parseFloat(e.target.value) || 4.0)}
                      className="w-full px-2.5 py-1.5 bg-[#0b1017] border border-[#2a394e] rounded-sm text-slate-100 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-slate-400">Thickness (in)</span>
                    <input
                      type="number"
                      step="0.0625"
                      min="0.05"
                      max="6"
                      aria-label="Forge Thickness (in)"
                      value={thicknessIn}
                      onChange={(e) => setThicknessIn(parseFloat(e.target.value) || 0.375)}
                      className="w-full px-2.5 py-1.5 bg-[#0b1017] border border-[#2a394e] rounded-sm text-slate-100 tabular-nums"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-[10px] text-slate-400">Measurement Source</span>
                  <input
                    type="text"
                    aria-label="Measurement Source"
                    value={caliperSource}
                    onChange={(e) => setCaliperSource(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-[#0b1017] border border-[#2a394e] rounded-sm text-emerald-300"
                  />
                </label>
              </div>
            )}

            {forgeKind === 'idea' && (
              <label className="block space-y-1">
                <span className="text-[10px] text-slate-400">Concept Idea Notes (requires CMM before CAM)</span>
                <input
                  type="text"
                  aria-label="Concept Idea Notes"
                  value={ideaNotes}
                  onChange={(e) => setIdeaNotes(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[#0b1017] border border-[#2a394e] rounded-sm text-amber-200"
                />
              </label>
            )}

            {forgeKind === 'photo_stub' && (
              <div className="space-y-2">
                <label className="block space-y-1">
                  <span className="text-[10px] text-slate-400">Photo Reference Filename (Stub Only)</span>
                  <input
                    type="text"
                    aria-label="Photo Reference Filename"
                    value={photoFilename}
                    onChange={(e) => setPhotoFilename(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-[#0b1017] border border-[#2a394e] rounded-sm text-rose-200"
                  />
                </label>
                <div className="p-2 border border-amber-500/40 bg-amber-950/20 rounded-sm text-[11px] text-amber-200 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Photo-to-3D reconstruction is NOT YET WORKING; full 3D STEP/IGES export is NOT YET WORKING (needs a WASM CAD kernel such as opencascade.js).
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* SVG Blueprint Preview */}
          <div className="lg:col-span-3 bg-[#101721] border border-[#223043] rounded-md p-3 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1 font-semibold">
                <Layers className="w-3.5 h-3.5 text-sky-400" />
                2D SVG BLUEPRINT
              </span>
              <span className="text-slate-400">{forgedArtifact.partId}</span>
            </div>
            <img
              src={svgDataUri}
              alt={`Forged part SVG blueprint for ${partName}`}
              className="w-full h-[168px] object-contain bg-[#090c10] border border-[#223043] rounded-sm"
            />
            <div className="text-[10px] text-slate-400">
              Full 3D STEP/IGES export: NOT YET WORKING (requires WASM CAD kernel e.g. opencascade.js)
            </div>
          </div>

          {/* G-Code / Gate Output */}
          <div className="lg:col-span-4 bg-[#101721] border border-[#223043] rounded-md p-3 flex flex-col gap-2">
            <div className="text-[11px] font-semibold text-slate-300">
              CAM G-CODE GATE OUTPUT
            </div>
            <pre
              data-testid="forge-gcode-preview"
              className={`flex-1 p-2.5 rounded-sm border text-[11px] whitespace-pre-wrap overflow-auto ${
                forgedArtifact.camAllowed
                  ? 'bg-[#070b10] border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-950/20 border-rose-500/50 text-rose-200'
              }`}
            >
              {forgedArtifact.gcodePreview}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}
