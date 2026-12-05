import { useMemo, useState } from 'react';
import { Box, Filter, Search } from 'lucide-react';
import { CATALOG_VEHICLES_42, CatalogVehicleEntry } from '../../data/aeroforgeCatalog';
import { ProvenanceTag } from '../../data/sbc350Data';
import { filterCatalogVehicles } from '../../utils/engineSimulation';

interface VehicleCatalogBrowserProps {
  selectedEngineId: string;
  onLoadIn3d: (engineId: string, transmissionPairing?: string, vehicleLabel?: string) => void;
  title?: string;
  compact?: boolean;
}

function ProvenancePill({ tag }: { tag: ProvenanceTag }) {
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

export function VehicleCatalogBrowser({
  selectedEngineId,
  onLoadIn3d,
  title = 'AEROFORGE VEHICLE, ENGINE & SUPPLIER CATALOG (42 VEHICLES · 1908 MODEL T TO TODAY)',
  compact = false,
}: VehicleCatalogBrowserProps) {
  const [query, setQuery] = useState('');
  const [makeFilter, setMakeFilter] = useState('ALL');
  const [catFilter, setCatFilter] = useState('ALL');
  const [only3d, setOnly3d] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<CatalogVehicleEntry>(CATALOG_VEHICLES_42[4]); // 1932 Deuce SBC 350

  const makes = useMemo(
    () => ['ALL', ...Array.from(new Set(CATALOG_VEHICLES_42.map((v) => v.make)))],
    [],
  );
  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(CATALOG_VEHICLES_42.map((v) => v.category)))],
    [],
  );

  const filtered = useMemo(
    () =>
      filterCatalogVehicles(CATALOG_VEHICLES_42, {
        query,
        make: makeFilter,
        category: catFilter,
        only3dLoadable: only3d,
      }),
    [query, makeFilter, catFilter, only3d],
  );

  return (
    <section
      data-testid="vehicle-catalog-browser"
      className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden font-mono text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#243244] bg-[#101721]">
        <div>
          <h3 className="text-xs font-semibold tracking-wider text-sky-300">{title}</h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Showing {filtered.length} of {CATALOG_VEHICLES_42.length} vehicles · Click any row for specs &amp; Load in 3D where a 3D engine profile exists
          </p>
        </div>
        <span className="text-[11px] text-amber-300 tabular-nums">
          ACTIVE 3D ENGINE: {selectedEngineId}
        </span>
      </div>

      {/* Filter Toolbar */}
      <div className="px-4 py-2.5 border-b border-[#1c2838] bg-[#0e151f] flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search 42-vehicle catalog"
            data-testid="catalog-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search year, make, Model T, SBC 350, transmission, supplier..."
            className="w-full pl-8 pr-3 py-1.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm text-xs focus:outline-none focus:border-sky-400"
          />
        </div>

        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300">
          <Filter className="w-3 h-3 text-slate-400" />
          <select
            aria-label="Filter by manufacturer"
            data-testid="catalog-make-filter"
            value={makeFilter}
            onChange={(e) => setMakeFilter(e.target.value)}
            className="px-2 py-1.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm text-xs"
          >
            {makes.map((m) => (
              <option key={m} value={m}>
                {m === 'ALL' ? 'All Makes' : m}
              </option>
            ))}
          </select>
        </label>

        <select
          aria-label="Filter by vehicle category"
          data-testid="catalog-category-filter"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-2 py-1.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm text-xs"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === 'ALL' ? 'All Eras / Classes' : c}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#243244] bg-[#0b1017] rounded-sm text-[11px] text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={only3d}
            onChange={(e) => setOnly3d(e.target.checked)}
            className="accent-sky-400"
          />
          <span>Only 3D-Ready</span>
        </label>
      </div>

      {/* Main Table + Selected Detail Card */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px]">
        <div className={`overflow-auto ${compact ? 'max-h-[300px]' : 'max-h-[410px]'}`}>
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#111925] border-b border-[#243244] text-[10px] text-slate-400">
              <tr>
                <th className="py-2 px-3">#</th>
                <th className="py-2 px-3">YEAR / VEHICLE</th>
                <th className="py-2 px-3">ENGINE</th>
                <th className="py-2 px-3 text-right">CID / HP</th>
                <th className="py-2 px-3">TRANSMISSION</th>
                <th className="py-2 px-3">SUPPLIER</th>
                <th className="py-2 px-3">PROVENANCE</th>
                <th className="py-2 px-3 text-right">3D ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b2736] text-[11px]">
              {filtered.map((v) => {
                const isSelected = selectedVehicle.id === v.id;
                return (
                  <tr
                    key={v.id}
                    onClick={() => setSelectedVehicle(v)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-sky-500/15' : 'hover:bg-[#101823]'
                    }`}
                  >
                    <td className="py-2 px-3 text-slate-500 tabular-nums">{String(v.index).padStart(2, '0')}</td>
                    <td className="py-2 px-3 text-slate-100 font-semibold whitespace-nowrap">
                      <span className="text-amber-300 mr-1.5 tabular-nums">{v.year}</span>
                      {v.make} {v.model}
                    </td>
                    <td className="py-2 px-3 text-slate-300">{v.engine}</td>
                    <td className="py-2 px-3 text-right tabular-nums whitespace-nowrap">
                      <span className="text-sky-300">{v.displacementCi} ci</span> ·{' '}
                      <span className="text-emerald-300">{v.hp} hp</span>
                    </td>
                    <td className="py-2 px-3 text-slate-300 whitespace-nowrap">{v.transmissionPairing}</td>
                    <td className="py-2 px-3 text-slate-400">{v.supplier}</td>
                    <td className="py-2 px-3">
                      <ProvenancePill tag={v.provenance} />
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      {v.load3dEngineId ? (
                        <button
                          type="button"
                          data-testid={`catalog-load-3d-${v.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedVehicle(v);
                            onLoadIn3d(v.load3dEngineId!, v.transmissionPairing, `${v.year} ${v.make} ${v.model}`);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 bg-sky-500 text-slate-950 font-bold text-[10px] rounded-sm hover:bg-sky-400 cursor-pointer"
                        >
                          <Box className="w-3 h-3" /> Load in 3D
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-500">Spec Ref Only</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Selected Vehicle Spec & Pairing Drawer */}
        <div className="border-t xl:border-t-0 xl:border-l border-[#243244] bg-[#0e151f] p-3.5 space-y-2.5 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 border-b border-[#243244] pb-2">
              <span className="text-amber-300 font-semibold">
                {selectedVehicle.year} {selectedVehicle.make}
              </span>
              <ProvenancePill tag={selectedVehicle.provenance} />
            </div>
            <div className="text-sm font-bold text-slate-100">{selectedVehicle.model}</div>
            <dl className="space-y-1 text-[11px] tabular-nums">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Engine</dt>
                <dd className="text-sky-300 text-right">{selectedVehicle.engine}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Family</dt>
                <dd className="text-slate-200 text-right">{selectedVehicle.engineFamily}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Output</dt>
                <dd className="text-emerald-300 font-semibold">
                  {selectedVehicle.hp} HP / {selectedVehicle.torqueLbFt} TQ
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Displacement</dt>
                <dd className="text-slate-100">{selectedVehicle.displacementCi} CID</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Transmission</dt>
                <dd className="text-amber-300 text-right">{selectedVehicle.transmissionPairing}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Supplier / Origin</dt>
                <dd className="text-slate-300 text-right">{selectedVehicle.supplier}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Region / Era</dt>
                <dd className="text-slate-300 text-right">
                  {selectedVehicle.region} · {selectedVehicle.category}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Library Parts Count</dt>
                <dd className="text-slate-200">{selectedVehicle.partCount} indexed parts</dd>
              </div>
            </dl>
          </div>

          <div className="pt-2 border-t border-[#1e2a3a]">
            {selectedVehicle.load3dEngineId ? (
              <button
                type="button"
                onClick={() =>
                  onLoadIn3d(
                    selectedVehicle.load3dEngineId!,
                    selectedVehicle.transmissionPairing,
                    `${selectedVehicle.year} ${selectedVehicle.make} ${selectedVehicle.model}`,
                  )
                }
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-sky-500 text-slate-950 font-bold rounded-sm hover:bg-sky-400 cursor-pointer"
              >
                <Box className="w-3.5 h-3.5" /> Load {selectedVehicle.load3dEngineId} in 3D Bench
              </button>
            ) : (
              <div className="p-2 border border-amber-500/40 bg-amber-950/20 text-[10px] text-amber-200 rounded-sm">
                3D CAD mesh for &quot;{selectedVehicle.engine}&quot; is NOT YET BUILT — specification &amp; drivetrain data reference only.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
