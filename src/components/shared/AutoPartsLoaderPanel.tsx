import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Crosshair,
  Search,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  AUTO_PARTS_KNOWLEDGE,
  AUTO_SYSTEM_DOMAINS,
  AutoPartKnowledgeItem,
  AutoSystemDomain,
  auditPartKnowledgeVerification,
} from '../../data/autoPartsKnowledge';
import { RealisticPartViewport } from '../three/RealisticPartViewport';

interface AutoPartsLoaderPanelProps {
  selectedAutoPartId: string | null;
  onSelectAutoPart: (part: AutoPartKnowledgeItem | null) => void;
  onLocateOnEngine?: (assemblyPartId: string) => void;
  compact?: boolean;
}

export function AutoPartsLoaderPanel({
  selectedAutoPartId,
  onSelectAutoPart,
  onLocateOnEngine,
  compact = false,
}: AutoPartsLoaderPanelProps) {
  const [activeDomain, setActiveDomain] = useState<AutoSystemDomain | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredParts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return AUTO_PARTS_KNOWLEDGE.filter((part) => {
      if (activeDomain !== 'All' && part.system !== activeDomain) return false;
      if (!q) return true;
      return (
        part.name.toLowerCase().includes(q) ||
        part.partNumber.toLowerCase().includes(q) ||
        part.system.toLowerCase().includes(q) ||
        part.subsystemLocation.toLowerCase().includes(q) ||
        part.materialSpec.toLowerCase().includes(q)
      );
    });
  }, [activeDomain, searchQuery]);

  const activePart = useMemo(
    () =>
      AUTO_PARTS_KNOWLEDGE.find((p) => p.id === selectedAutoPartId) ??
      filteredParts[0] ??
      AUTO_PARTS_KNOWLEDGE[0],
    [selectedAutoPartId, filteredParts],
  );

  const activeAudit = useMemo(
    () => auditPartKnowledgeVerification(activePart),
    [activePart],
  );

  return (
    <div
      data-testid="auto-parts-knowledge-panel"
      className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden font-mono text-[11px]"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-[#243244] bg-[#101721] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-sky-400" />
          <div>
            <div className="text-xs font-bold text-slate-100">
              AUTOMOBILE PARTS KNOWLEDGE BASE (ALL 10 VEHICLE SYSTEMS · {AUTO_PARTS_KNOWLEDGE.length} PARTS)
            </div>
            <div className="text-[10px] text-slate-400">
              SOURCED / DERIVED / UNMAPPED provenance enforced — missing values flagged UNMAPPED, never guessed.
            </div>
          </div>
        </div>

        <div className="relative min-w-[210px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search part #, alloy, system..."
            data-testid="auto-parts-search-input"
            className="w-full pl-7 pr-2.5 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm text-[11px] focus:outline-none focus:border-sky-400"
          />
        </div>
      </div>

      {/* 10 Vehicle Domain Filter Tabs */}
      <div className="px-3 py-2 border-b border-[#1d2838] bg-[#0c131d] flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setActiveDomain('All')}
          className={`px-2 py-1 text-[10px] rounded-sm border cursor-pointer ${
            activeDomain === 'All'
              ? 'bg-sky-500 text-slate-950 border-sky-400 font-bold'
              : 'bg-[#090d12] border-[#253346] text-slate-300 hover:border-slate-500'
          }`}
        >
          All ({AUTO_PARTS_KNOWLEDGE.length})
        </button>
        {AUTO_SYSTEM_DOMAINS.map((domain) => {
          const count = AUTO_PARTS_KNOWLEDGE.filter((p) => p.system === domain).length;
          const active = activeDomain === domain;
          return (
            <button
              key={domain}
              type="button"
              data-testid={`auto-domain-tab-${domain.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
              onClick={() => setActiveDomain(domain)}
              className={`px-2 py-1 text-[10px] rounded-sm border cursor-pointer ${
                active
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                  : 'bg-[#090d12] border-[#253346] text-slate-300 hover:border-slate-500'
              }`}
            >
              {domain} ({count})
            </button>
          );
        })}
      </div>

      {/* Split List + 3D & Provenance Detail */}
      <div className={`grid grid-cols-1 ${compact ? 'lg:grid-cols-[290px_1fr]' : 'lg:grid-cols-[340px_1fr]'}`}>
        {/* Part List */}
        <div className="border-b lg:border-b-0 lg:border-r border-[#1f2c3d] max-h-[430px] overflow-y-auto divide-y divide-[#182332]">
          {filteredParts.map((part) => {
            const audit = auditPartKnowledgeVerification(part);
            const selected = activePart.id === part.id;
            const loaded = selectedAutoPartId === part.id;
            return (
              <button
                key={part.id}
                type="button"
                data-testid={`auto-part-row-${part.id}`}
                onClick={() => onSelectAutoPart(part)}
                className={`w-full text-left px-3 py-2 transition-colors cursor-pointer ${
                  selected ? 'bg-sky-500/15' : 'hover:bg-[#101824]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[10px] text-amber-300 font-semibold">{part.system}</span>
                  <div className="flex items-center gap-1">
                    {loaded && (
                      <span className="px-1 py-0.5 text-[9px] bg-sky-500 text-slate-950 font-bold rounded-xs">
                        LOADED
                      </span>
                    )}
                    <span
                      className={`px-1 py-0.5 text-[9px] rounded-xs border ${
                        audit.canReleaseForShop
                          ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                          : 'border-rose-500/40 bg-rose-950/30 text-rose-300'
                      }`}
                    >
                      {audit.canReleaseForShop
                        ? 'SOURCED'
                        : `${audit.unmappedSpecs.length} UNMAPPED`}
                    </span>
                  </div>
                </div>
                <div className="text-slate-100 font-semibold truncate mt-0.5">{part.name}</div>
                <div className="text-[10px] text-slate-400 flex justify-between mt-0.5 tabular-nums">
                  <span>{part.partNumber}</span>
                  <span>
                    {part.dimensionsIn.lengthIn}&quot;×{part.dimensionsIn.widthIn}&quot;×{part.dimensionsIn.heightIn}&quot;
                  </span>
                </div>
              </button>
            );
          })}
          {filteredParts.length === 0 && (
            <div className="p-4 text-slate-400 text-[11px]">No matching automobile parts found.</div>
          )}
        </div>

        {/* Active Part 3D Model + Verified Specs + Functionality */}
        <div className="p-3 space-y-3 bg-[#090e15]">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#1d293a] pb-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.5 bg-sky-500/15 border border-sky-500/40 text-sky-300 text-[10px] rounded-xs">
                  {activePart.system.toUpperCase()}
                </span>
                <span className="text-slate-400 text-[10px]">{activePart.partNumber}</span>
              </div>
              <h4 className="text-sm font-bold text-slate-100 mt-1">{activePart.name}</h4>
              <div className="text-[10px] text-amber-300">
                Location: {activePart.subsystemLocation}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="load-auto-part-3d-btn"
                onClick={() => onSelectAutoPart(activePart)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-[10px] rounded-sm cursor-pointer"
              >
                <Box className="w-3 h-3" />
                {selectedAutoPartId === activePart.id ? 'Loaded in 3D Model' : 'Load into 3D Model'}
              </button>
              {onLocateOnEngine && (
                <button
                  type="button"
                  onClick={() => onLocateOnEngine(activePart.assemblyPartIdMatch)}
                  className="inline-flex items-center gap-1 px-2 py-1 border border-amber-500/50 bg-amber-950/20 text-amber-300 hover:border-amber-400 text-[10px] rounded-sm cursor-pointer"
                >
                  <Crosshair className="w-3 h-3" /> Locate on Bench
                </button>
              )}
              {selectedAutoPartId === activePart.id && (
                <button
                  type="button"
                  onClick={() => onSelectAutoPart(null)}
                  className="px-2 py-1 border border-[#2a3b50] text-slate-300 hover:text-rose-300 text-[10px] rounded-sm cursor-pointer"
                >
                  Unload Part
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-[260px_1fr] gap-3">
            {/* Scaled 3D Viewport */}
            <div className="space-y-1.5">
              <RealisticPartViewport autoPart={activePart} heightClass="h-[210px]" />
              <div className="px-2 py-1 border border-[#1f2d3f] bg-[#0d141e] rounded-sm text-[10px] text-slate-300 tabular-nums">
                Envelope: {activePart.dimensionsIn.lengthIn}&quot; L × {activePart.dimensionsIn.widthIn}&quot; W ×{' '}
                {activePart.dimensionsIn.heightIn}&quot; H · Dia {activePart.dimensionsIn.boreOrDiaIn}&quot;
              </div>
            </div>

            {/* Right Spec Cards */}
            <div className="space-y-2">
              {/* Verification Gate Status */}
              <div
                data-testid="auto-part-verification-banner"
                className={`px-2.5 py-1.5 rounded-sm border flex items-center justify-between gap-2 text-[10px] ${
                  activeAudit.canReleaseForShop
                    ? 'border-emerald-500/50 bg-emerald-950/25 text-emerald-200'
                    : 'border-rose-500/60 bg-rose-950/35 text-rose-200'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  {activeAudit.canReleaseForShop ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  )}
                  <span>
                    {activeAudit.canReleaseForShop
                      ? `VERIFIED FOR SHOP (${activeAudit.sourcedCount} SOURCED · ${activeAudit.derivedCount} DERIVED)`
                      : `CAM / SHOP RELEASE BLOCKED — ${activeAudit.unmappedSpecs.length} UNMAPPED SPEC(S): ${activeAudit.unmappedSpecs.map((u) => u.label).join(', ')}`}
                  </span>
                </div>
              </div>

              {/* How It Works In Vehicle */}
              <div className="p-2 border border-[#1d2b3c] bg-[#0d141e] rounded-sm space-y-1">
                <div className="text-[10px] text-sky-300 font-semibold">HOW THIS PART WORKS IN THE VEHICLE</div>
                <div className="text-slate-200 leading-relaxed text-[10px]">
                  {activePart.howItWorksInVehicle}
                </div>
              </div>

              {/* Manufacturing Standards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[10px]">
                <div className="p-2 border border-[#1d2b3c] bg-[#0c121b] rounded-sm">
                  <div className="text-slate-400 text-[9px]">MATERIAL SPEC</div>
                  <div className="text-slate-100 mt-0.5">{activePart.materialSpec}</div>
                </div>
                <div className="p-2 border border-[#1d2b3c] bg-[#0c121b] rounded-sm">
                  <div className="text-slate-400 text-[9px]">FIT &amp; TOLERANCE</div>
                  <div className="text-emerald-300 mt-0.5">{activePart.fitToleranceSpec}</div>
                </div>
                <div className="p-2 border border-[#1d2b3c] bg-[#0c121b] rounded-sm">
                  <div className="text-slate-400 text-[9px]">FASTENER SPEC</div>
                  <div className="text-amber-300 mt-0.5">{activePart.fastenerSpec}</div>
                </div>
              </div>

              {/* Sourced / Derived / Unmapped Dimension Table */}
              <div className="border border-[#1d2b3c] bg-[#0c121b] rounded-sm divide-y divide-[#172230]">
                {activePart.specs.map((sp) => (
                  <div key={sp.label} className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px]">
                    <div>
                      <span className="text-slate-200">{sp.label}</span>
                      {sp.standard && <span className="text-slate-500 ml-1.5">({sp.standard})</span>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className={sp.status === 'UNMAPPED' || sp.value === null ? 'text-rose-300 font-bold' : 'text-sky-200 font-semibold'}>
                        {sp.value === null ? 'UNMAPPED — NEEDS MEASUREMENT' : `${sp.value}${sp.unit ? ` ${sp.unit}` : ''}`}
                      </span>
                      <span
                        className={`px-1 py-0.5 text-[9px] rounded-xs border ${
                          sp.status === 'SOURCED'
                            ? 'border-emerald-500/40 text-emerald-300'
                            : sp.status === 'DERIVED'
                              ? 'border-sky-500/40 text-sky-300'
                              : 'border-rose-500/50 text-rose-300 font-bold'
                        }`}
                      >
                        {sp.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
