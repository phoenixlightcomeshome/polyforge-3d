import { CheckCircle2, Cpu, HardDrive, Monitor, Network, AlertTriangle } from 'lucide-react';
import { HardwareCheckResult } from '../../types/polyforgeStudio';
import {
  evaluateMachineHardware,
  HARDWARE_TIERS,
  MODULE_HARDWARE_MAP,
} from '../../utils/studioEngine';
import {
  CapabilityDomain,
  defaultCapabilityRegistry,
} from '../../capabilities/capabilityRegistry';

export function probeBrowserHardware(): HardwareCheckResult {
  let cpuCores: number | null = null;
  let deviceMemoryGb: number | null = null;
  let gpuRenderer: string | null = null;
  let screenWidth: number | null = null;
  let screenHeight: number | null = null;
  let devicePixelRatio: number | null = null;

  if (typeof navigator !== 'undefined') {
    if (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency > 0) {
      cpuCores = navigator.hardwareConcurrency;
    }
    const navWithMem = navigator as Navigator & { deviceMemory?: number };
    if (typeof navWithMem.deviceMemory === 'number' && navWithMem.deviceMemory > 0) {
      deviceMemoryGb = navWithMem.deviceMemory;
    }
  }

  if (typeof window !== 'undefined' && window.screen) {
    if (typeof window.screen.width === 'number') screenWidth = window.screen.width;
    if (typeof window.screen.height === 'number') screenHeight = window.screen.height;
    if (typeof window.devicePixelRatio === 'number') devicePixelRatio = window.devicePixelRatio;
  }

  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          const r = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
          if (typeof r === 'string' && r.trim()) gpuRenderer = r.trim();
        } else {
          const fallback = gl.getParameter(gl.RENDERER);
          if (typeof fallback === 'string' && fallback.trim()) gpuRenderer = fallback.trim();
        }
      }
    } catch {
      gpuRenderer = null;
    }
  }

  return evaluateMachineHardware({
    cpuCores,
    deviceMemoryGb,
    gpuRenderer,
    screenWidth,
    screenHeight,
    devicePixelRatio,
  });
}

interface HardwareCapabilitiesPanelProps {
  hardwareCheck: HardwareCheckResult;
  onRefreshCheck?: () => void;
}

export function HardwareCapabilitiesPanel({
  hardwareCheck,
  onRefreshCheck,
}: HardwareCapabilitiesPanelProps) {
  const NOT_REPORTED = 'not reported by this browser';

  return (
    <div className="space-y-4">
      {/* Live Browser Hardware Check */}
      <section className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-[#243244] bg-[#101721] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-mono text-sm font-bold text-slate-100">
              LIVE HARDWARE CHECK — CURRENT BROWSER & GPU CAPABILITIES
            </h2>
            <p className="font-mono text-[11px] text-slate-400">
              Reads actual reported browser & WebGL2 device telemetry; missing API metrics are labeled transparently.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              data-testid="detected-hardware-tier"
              className={`px-3 py-1 font-mono text-xs font-bold rounded-sm border ${
                hardwareCheck.detectedTier === '8K Studio'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : hardwareCheck.detectedTier === 'Recommended'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-amber-500/20 border-amber-400 text-amber-200'
              }`}
            >
              DETECTED TIER: {hardwareCheck.detectedTier.toUpperCase()}
            </span>
            {onRefreshCheck && (
              <button
                type="button"
                onClick={onRefreshCheck}
                className="px-2.5 py-1 bg-[#141e2b] border border-[#2c3d52] text-slate-200 font-mono text-xs rounded-sm hover:border-sky-400 cursor-pointer"
              >
                Re-Check Machine
              </button>
            )}
          </div>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
          <div className="p-3 bg-[#101721] border border-[#243244] rounded-sm space-y-1">
            <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-sky-400" /> CPU LOGICAL CORES
            </div>
            <div className="text-slate-100 font-semibold">
              {hardwareCheck.cpuCores !== null ? `${hardwareCheck.cpuCores} cores` : NOT_REPORTED}
            </div>
          </div>

          <div className="p-3 bg-[#101721] border border-[#243244] rounded-sm space-y-1">
            <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-sky-400" /> DEVICE MEMORY (RAM)
            </div>
            <div className="text-slate-100 font-semibold">
              {hardwareCheck.deviceMemoryGb !== null
                ? `${hardwareCheck.deviceMemoryGb} GB (browser cap)`
                : NOT_REPORTED}
            </div>
          </div>

          <div className="p-3 bg-[#101721] border border-[#243244] rounded-sm space-y-1">
            <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-sky-400" /> WEBGL2 GPU RENDERER
            </div>
            <div className="text-slate-100 font-semibold break-words">
              {hardwareCheck.gpuRenderer ?? NOT_REPORTED}
            </div>
          </div>

          <div className="p-3 bg-[#101721] border border-[#243244] rounded-sm space-y-1">
            <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
              <Network className="w-3.5 h-3.5 text-sky-400" /> SCREEN RESOLUTION
            </div>
            <div className="text-slate-100 font-semibold">
              {hardwareCheck.screenWidth !== null && hardwareCheck.screenHeight !== null
                ? `${hardwareCheck.screenWidth}×${hardwareCheck.screenHeight} @ ${hardwareCheck.devicePixelRatio ?? 1}x DPR`
                : NOT_REPORTED}
            </div>
          </div>
        </div>

        {/* Available vs Degraded Features */}
        <div className="px-4 pb-4 grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
          <div className="p-3 bg-[#0d131c] border border-emerald-500/30 rounded-sm space-y-1.5">
            <div className="text-emerald-300 font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> AVAILABLE ON THIS MACHINE
            </div>
            <ul className="space-y-1 text-[11px] text-slate-300">
              {hardwareCheck.availableFeatures.map((f) => (
                <li key={f}>· {f}</li>
              ))}
            </ul>
          </div>

          <div className="p-3 bg-[#0d131c] border border-amber-500/30 rounded-sm space-y-1.5">
            <div className="text-amber-300 font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" /> DISABLED OR GRADED DOWN ON THIS MACHINE
            </div>
            {hardwareCheck.degradedFeatures.length === 0 ? (
              <p className="text-[11px] text-emerald-300">All 8K Studio capabilities unlocked.</p>
            ) : (
              <ul className="space-y-1 text-[11px] text-slate-300">
                {hardwareCheck.degradedFeatures.map((d) => (
                  <li key={d.feature}>
                    <strong className="text-amber-200">{d.feature}:</strong> {d.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* 3 Explicit Recommended Hardware Tiers */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {HARDWARE_TIERS.map((tier) => {
          const isCurrent = hardwareCheck.detectedTier === tier.id;
          return (
            <div
              key={tier.id}
              className={`border rounded-md p-4 bg-[#0b1017] flex flex-col justify-between space-y-3 ${
                isCurrent ? 'border-sky-400' : 'border-[#243244]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-[#1d2a3b] pb-2">
                  <div>
                    <div className="font-mono text-sm font-bold text-slate-100">{tier.title}</div>
                    <div className="font-mono text-[11px] text-sky-300">{tier.subtitle}</div>
                  </div>
                  {isCurrent && (
                    <span className="px-2 py-0.5 bg-sky-500/20 border border-sky-400 text-sky-200 font-mono text-[10px] font-semibold rounded-sm">
                      ACTIVE TIER
                    </span>
                  )}
                </div>

                <dl className="space-y-1 font-mono text-[11px]">
                  <div>
                    <dt className="text-slate-400 inline">CPU: </dt>
                    <dd className="text-slate-200 inline">{tier.cpu}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 inline">RAM: </dt>
                    <dd className="text-slate-200 inline">{tier.ram}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 inline">GPU: </dt>
                    <dd className="text-slate-200 inline">{tier.gpu}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 inline">Storage: </dt>
                    <dd className="text-slate-200 inline">{tier.storage}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 inline">Display: </dt>
                    <dd className="text-slate-200 inline">{tier.display}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 inline">Network: </dt>
                    <dd className="text-slate-200 inline">{tier.network}</dd>
                  </div>
                </dl>
              </div>

              <div className="border-t border-[#1d2a3b] pt-2.5 space-y-1.5 font-mono text-[11px]">
                <div className="text-emerald-300 font-semibold text-[10px]">CAN DO:</div>
                <ul className="space-y-0.5 text-slate-300">
                  {tier.canDo.map((c) => (
                    <li key={c}>· {c}</li>
                  ))}
                </ul>
                {tier.cannotDo.length > 0 && (
                  <>
                    <div className="text-amber-300 font-semibold text-[10px] pt-1">CANNOT DO:</div>
                    <ul className="space-y-0.5 text-slate-400">
                      {tier.cannotDo.map((nc) => (
                        <li key={nc}>· {nc}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Per-Module Hardware Map */}
      <section className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#243244] bg-[#101721] font-mono text-xs font-bold text-slate-100">
          PER-MODULE HARDWARE MAP
        </div>
        <div className="divide-y divide-[#1a2535] font-mono text-xs">
          {MODULE_HARDWARE_MAP.map((row) => (
            <div key={row.module} className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[240px_1fr] gap-2">
              <div className="text-sky-300 font-semibold">{row.module}</div>
              <div className="text-slate-300">{row.requirement}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Modular Future-Tech Capability Architecture Matrix */}
      <section
        data-testid="capability-architecture-matrix"
        className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-[#243244] bg-[#101721] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-mono text-xs font-bold text-sky-300">
              EXTENSIBLE FUTURE-TECH ARCHITECTURE (DRAFTING · CAD · CAM · 3D RENDERING)
            </h2>
            <p className="font-mono text-[10px] text-slate-400">
              Pluggable provider registry (`CapabilityRegistry`) — new kernels/renderers attach via `registerDraftingBackend()`, `registerCadKernel()`, `registerCamPostProcessor()`, `registerRenderBackend()`.
            </p>
          </div>
          <span className="font-mono text-[10px] text-emerald-300 border border-emerald-500/40 bg-emerald-950/30 px-2 py-0.5">
            {defaultCapabilityRegistry.listCapabilities().filter((c) => c.status === 'ACTIVE').length} ACTIVE ·{' '}
            {defaultCapabilityRegistry.listCapabilities().filter((c) => c.status === 'NOT_YET_BUILT').length} PLUG-IN SLOTS
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 font-mono text-xs">
          {(['drafting', 'cad', 'cam', 'rendering'] as CapabilityDomain[]).map((domain) => {
            const caps = defaultCapabilityRegistry.listCapabilities(domain);
            return (
              <div key={domain} className="border border-[#243244] bg-[#0e151f] rounded-sm p-3 space-y-2">
                <div className="text-[11px] font-bold text-slate-100 uppercase border-b border-[#1d2a3b] pb-1">
                  {domain} Providers ({caps.length})
                </div>
                <div className="space-y-1.5 text-[10px]">
                  {caps.map((cap) => (
                    <div key={cap.id} className="p-1.5 bg-[#090d12] border border-[#1a2535] rounded-xs space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-100 font-semibold">{cap.name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-xs border text-[9px] font-bold whitespace-nowrap ${
                            cap.status === 'ACTIVE'
                              ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300'
                              : cap.status === 'APPROXIMATE'
                                ? 'border-sky-500/50 bg-sky-950/40 text-sky-300'
                                : 'border-amber-500/50 bg-amber-950/40 text-amber-300'
                          }`}
                        >
                          {cap.status}
                        </span>
                      </div>
                      <div className="text-slate-400">{cap.honestSummary}</div>
                      {cap.extensionPoint && (
                        <div className="text-cyan-300/80">Hook: {cap.extensionPoint}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
