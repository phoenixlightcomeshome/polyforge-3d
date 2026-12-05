// src/components/LibraryMatrixPage.tsx
import React, { useMemo, useState } from 'react';
import {
  SECTION_IDS,
  SBC_350_VERIFIED_BASELINE,
  evaluateManufacturingGate,
  type SectionId,
} from '../core/invariants';
import {
  buildSectionZipCluster,
  hydrateSectionZipCluster,
  type MatrixPartNode,
} from '../clusters/zipClusterEngine';

interface LibraryMatrixPageProps {
  initialParts: MatrixPartNode[];
  onExportCam?: () => void;
  onReleaseForShop?: () => void;
}

export const LibraryMatrixPage: React.FC<LibraryMatrixPageProps> = ({
  initialParts,
  onExportCam,
  onReleaseForShop,
}) => {
  const [parts, setParts] = useState<MatrixPartNode[]>(initialParts);
  const [selectedSection, setSelectedSection] = useState<SectionId | 'ALL'>('ALL');
  const [clusterStatus, setClusterStatus] = useState<string>('Ready');

  const clusterBundle = useMemo(() => buildSectionZipCluster(parts), [parts]);

  const hydrated = useMemo(() => hydrateSectionZipCluster(clusterBundle), [clusterBundle]);

  const gate = useMemo(
    () =>
      evaluateManufacturingGate(
        hydrated.allSpecs,
        new Set(hydrated.partsBySection.keys())
      ),
    [hydrated]
  );

  const handleDownloadCluster = () => {
    const blob = new Blob([clusterBundle.slice()], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sbc350-matrix-cluster-${Date.now()}.ecluster.zip`;
    a.click();
    URL.revokeObjectURL(url);
    setClusterStatus(`Exported ${(clusterBundle.byteLength / 1024).toFixed(1)} KB zipped cluster`);
  };

  const handleImportCluster = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const next = hydrateSectionZipCluster(bytes);
    const flattened = SECTION_IDS.flatMap((id) => next.partsBySection.get(id) ?? []);
    setParts(flattened);
    setClusterStatus(`Hydrated ${next.manifest.totalParts} parts across 14 sections`);
  };

  const visibleSections =
    selectedSection === 'ALL' ? SECTION_IDS : ([selectedSection] as const);

  return (
    <section className="p-6 bg-zinc-950 text-zinc-100 rounded-xl border border-zinc-800 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            14-Section Library Matrix & Zip Cluster Engine
          </h2>
          <p className="text-xs text-zinc-400">
            Baseline Locked: SBC 350 ({SBC_350_VERIFIED_BASELINE.specs.peakHorsepower.value} hp /{' '}
            {SBC_350_VERIFIED_BASELINE.specs.peakTorque.value} lb-ft) · Bundle:{' '}
            {(clusterBundle.byteLength / 1024).toFixed(2)} KB · {clusterStatus}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDownloadCluster}
            className="px-3 py-1.5 text-xs font-medium bg-sky-600 hover:bg-sky-500 rounded-md"
          >
            Export .ecluster.zip
          </button>
          <label className="px-3 py-1.5 text-xs font-medium bg-zinc-800 hover:bg-zinc-700 rounded-md cursor-pointer">
            Import Cluster
            <input type="file" accept=".zip" className="hidden" onChange={handleImportCluster} />
          </label>
          <button
            disabled={!gate.camAllowed}
            onClick={onExportCam}
            className="px-3 py-1.5 text-xs font-medium rounded-md disabled:bg-red-950 disabled:text-red-300 disabled:border disabled:border-red-700 bg-emerald-600"
          >
            {gate.camAllowed ? 'Generate CAM' : `CAM BLOCKED (${gate.unmappedBlockers.length} UNMAPPED)`}
          </button>
          <button
            disabled={!gate.releaseForShopAllowed}
            onClick={onReleaseForShop}
            className="px-3 py-1.5 text-xs font-medium rounded-md disabled:bg-red-950 disabled:text-red-300 disabled:border disabled:border-red-700 bg-emerald-700"
          >
            {gate.releaseForShopAllowed ? 'Release for Shop' : 'RELEASE BLOCKED'}
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-1.5">
        <button
          onClick={() => setSelectedSection('ALL')}
          className={`px-2 py-1 text-[11px] rounded ${
            selectedSection === 'ALL' ? 'bg-sky-600' : 'bg-zinc-900 text-zinc-400'
          }`}
        >
          All 14 Sections
        </button>
        {SECTION_IDS.map((sec) => (
          <button
            key={sec}
            onClick={() => setSelectedSection(sec)}
            className={`px-2 py-1 text-[11px] rounded ${
              selectedSection === sec ? 'bg-sky-600' : 'bg-zinc-900 text-zinc-400'
            }`}
          >
            {sec}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {visibleSections.map((sec) => {
          const rows = hydrated.partsBySection.get(sec) ?? [];
          return (
            <div key={sec} className="p-3 bg-zinc-900/70 border border-zinc-800 rounded-lg">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-mono text-sky-400">{sec}</span>
                <span className="text-[11px] text-zinc-400">{rows.length} clustered parts</span>
              </div>
              {rows.length === 0 ? (
                <p className="text-xs text-zinc-500 italic">No active parts in this cluster slice.</p>
              ) : (
                <ul className="space-y-1.5">
                  {rows.map((p) => {
                    const hasUnmapped =
                      p.massKg.status === 'UNMAPPED' ||
                      p.primaryDim.status === 'UNMAPPED' ||
                      p.material.status === 'UNMAPPED';
                    return (
                      <li
                        key={p.partId}
                        className="text-xs p-2 rounded bg-zinc-950 border border-zinc-800 flex justify-between"
                      >
                        <div>
                          <div className="font-medium">{p.name}</div>
                          <div className="text-[11px] text-zinc-400">
                            {p.primaryDim.label}:{' '}
                            {p.primaryDim.value ?? <span className="text-red-400 font-bold">UNMAPPED</span>}{' '}
                            {p.primaryDim.unit} · Source: {p.primaryDim.source}
                          </div>
                        </div>
                        <span
                          className={`self-start px-1.5 py-0.5 text-[10px] rounded font-mono ${
                            hasUnmapped ? 'bg-red-900/60 text-red-300' : 'bg-emerald-900/50 text-emerald-300'
                          }`}
                        >
                          {hasUnmapped ? 'UNMAPPED' : 'VERIFIED'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
