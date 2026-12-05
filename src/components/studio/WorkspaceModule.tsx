import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Flame,
  FolderTree,
  Layers,
  Play,
  ShieldAlert,
  ShieldCheck,
  Square,
  Wrench,
} from 'lucide-react';
import {
  AERO_MATERIALS,
  ENGINEERING_STANDARDS_REF,
  RAYS_VERIFIED_BASELINE,
} from '../../data/sbc350Data';
import {
  HardwareCheckResult,
  PolyForgeStudioState,
} from '../../types/polyforgeStudio';
import {
  EvaluatedSolidSpecs,
  FeaSimulationOutput,
  formatUnitValue,
  generateCamToolpath,
  resolveStudioPreviewSubject,
  runWorkspaceSimulation,
  StudioSceneSubject,
} from '../../utils/studioEngine';
import {
  simulateAirflowAndFuel,
  simulateBearingThermalAndOil,
  simulateCoolantCircuit,
} from '../../utils/engineThermalFlow';
import { triggerTextFileDownload } from '../../utils/exportGenerators';
import { StudioModelerViewport } from './StudioModelerViewport';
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
  calculateFeedsAndSpeeds,
  CAM_STOCK_MATERIALS,
  compileToolingGatedRs274Program,
  CutterGeometrySpec,
  evaluateCamToolingGate,
  generateCamShopCutPacket,
} from '../../capabilities/camPostProcessor';

interface WorkspaceModuleProps {
  state: PolyForgeStudioState;
  solidSpecs: EvaluatedSolidSpecs;
  hardwareCheck: HardwareCheckResult;
  onChangeState: (updater: (prev: PolyForgeStudioState) => PolyForgeStudioState) => void;
  onJumpToBenchFea?: () => void;
  loadedEngineSpec?: ParametricEngineSpec;
  loadedAutoPart?: AutoPartKnowledgeItem | null;
}

type WorkspacePanel = 'simulation' | 'cam' | 'quality';
type SimMode = 'Static Stress' | 'Modal' | 'Thermal';
type CamStrategy = '2D Adaptive' | 'Pocket' | 'Contour' | 'Drilling' | 'Facing';

interface CamToolDef extends CutterGeometrySpec {
  type: 'End Mill' | 'Drill';
  material: string;
}

const INITIAL_CAM_TOOLS: CamToolDef[] = [
  { id: 't1', name: 'T1 · 1/2" 3-Flute Carbide End Mill', type: 'End Mill', diameterIn: 0.5, flutes: 3, fluteLengthIn: 1.0, stickoutIn: 1.5, substrate: 'Carbide', material: 'TiAlN Carbide' },
  { id: 't2', name: 'T2 · 1/4" 4-Flute Flat End Mill', type: 'End Mill', diameterIn: 0.25, flutes: 4, fluteLengthIn: 0.75, stickoutIn: 1.125, substrate: 'Carbide', material: 'Uncoated Carbide' },
  { id: 't3', name: 'T3 · 3/8" Parabolic Twist Drill', type: 'Drill', diameterIn: 0.375, flutes: 2, fluteLengthIn: 1.5, stickoutIn: 2.0, substrate: 'HSS', material: 'Cobalt HSS' },
  { id: 't4', name: 'T4 · 2.00" 5-Insert Face Mill', type: 'End Mill', diameterIn: 2.0, flutes: 5, fluteLengthIn: 0.4, stickoutIn: 1.25, substrate: 'Carbide', material: 'Indexable Carbide' },
];

export function WorkspaceModule({
  state,
  solidSpecs,
  hardwareCheck,
  onChangeState,
  onJumpToBenchFea,
  loadedEngineSpec,
  loadedAutoPart = null,
}: WorkspaceModuleProps) {
  const effectiveEngine = loadedEngineSpec ?? resolveParametricEngine('SBC 350');
  const derivedEngine = useMemo(() => computeEngineDerivedSpecs(effectiveEngine), [effectiveEngine]);
  const engineAudit = useMemo(() => auditEngineVerification(effectiveEngine), [effectiveEngine]);
  const partAudit = useMemo(
    () => (loadedAutoPart ? auditPartKnowledgeVerification(loadedAutoPart) : null),
    [loadedAutoPart],
  );
  const [activePanel, setActivePanel] = useState<WorkspacePanel>('simulation');
  const [sceneSubjectOverride, setSceneSubjectOverride] = useState<'auto' | StudioSceneSubject>('auto');
  const effectiveSceneSubject = resolveStudioPreviewSubject({
    moduleKind: 'workspace',
    selectedPartId: state.selectedPartId,
    activeSpacePartId: state.activeSpacePartId,
    override: sceneSubjectOverride,
  });

  // Browser Tree state (Bodies, Components, Sketches, Joints, Construction Geometry)
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    bodies: true,
    components: true,
    sketches: true,
    joints: true,
    construction: true,
  });
  const [selectedTreeId, setSelectedTreeId] = useState<string>('custom-part');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [customBodyName, setCustomBodyName] = useState('Custom Parametric Solid Body');
  const [sketchNames, setSketchNames] = useState<Record<string, string>>({});

  // Simulation state
  const [simMode, setSimMode] = useState<SimMode>('Static Stress');
  const [fixtureName, setFixtureName] = useState<'Engine Mounts' | 'Block Main Caps' | 'Head Bolt Bosses' | 'Custom Part Base'>('Engine Mounts');
  const [forceLbf, setForceLbf] = useState<number>(2800);
  const [forceDir, setForceDir] = useState<'X+' | 'X-' | 'Y+' | 'Y-' | 'Z+' | 'Z-'>('Y-');
  const [meshDensity, setMeshDensity] = useState<'Coarse' | 'Medium' | 'Fine'>('Medium');
  const [simResult, setSimResult] = useState<FeaSimulationOutput>(() =>
    runWorkspaceSimulation(2800, 'Medium', 40, 2.4),
  );
  const [simHasRun, setSimHasRun] = useState(true);
  const [simRpm, setSimRpm] = useState<number>(2400);
  const [simLoadPct, setSimLoadPct] = useState<number>(70);
  const [simAirFuelEnabled, setSimAirFuelEnabled] = useState<boolean>(true);

  const thermalCoolantSim = useMemo(
    () =>
      simulateCoolantCircuit({
        rpm: simRpm,
        loadPct: simLoadPct,
        baseEctF: 192,
        baseCoolantF: 190,
        displacementCid: derivedEngine.displacementCid,
        cylinders: effectiveEngine.cylinders,
        boostPsi: effectiveEngine.boostPsi,
        redlineRpm: effectiveEngine.redlineRpm,
        blockMaterial: effectiveEngine.blockMaterial,
      }),
    [simRpm, simLoadPct, derivedEngine.displacementCid, effectiveEngine],
  );
  const thermalBearingSim = useMemo(
    () =>
      simulateBearingThermalAndOil({
        rpm: simRpm,
        loadPct: simLoadPct,
        baseOilTempF: 200,
        baseOilPressurePsi: 45,
        displacementCid: derivedEngine.displacementCid,
        boostPsi: effectiveEngine.boostPsi,
        redlineRpm: effectiveEngine.redlineRpm,
        compressionRatio: effectiveEngine.compressionRatio,
      }),
    [simRpm, simLoadPct, derivedEngine.displacementCid, effectiveEngine],
  );
  const thermalAirFuelSim = useMemo(
    () =>
      simulateAirflowAndFuel({
        rpm: simRpm,
        crankAngleDeg: 0,
        displacementCid: derivedEngine.displacementCid,
        boostPsi: effectiveEngine.boostPsi,
        cylinders: effectiveEngine.cylinders,
        firingOrder: effectiveEngine.firingOrder,
        redlineRpm: effectiveEngine.redlineRpm,
        vePct: 100,
        afr: 12.0,
        fuelPressurePsi: 45,
        fuelPumpOn: true,
      }),
    [simRpm, derivedEngine.displacementCid, effectiveEngine],
  );

  // CAM state
  const [stockX, setStockX] = useState<number>(() => Number((solidSpecs.widthIn + 0.5).toFixed(2)));
  const [stockY, setStockY] = useState<number>(() => Number((solidSpecs.heightIn + 0.5).toFixed(2)));
  const [stockZ, setStockZ] = useState<number>(() => Number((solidSpecs.depthIn + 0.25).toFixed(2)));
  const [originCorner, setOriginCorner] = useState<'Top-Left Stock' | 'Center Top' | 'Lower-Left Fixture'>('Lower-Left Fixture');
  const [wcs, setWcs] = useState<'G54' | 'G55' | 'G56'>('G54');
  const [camStrategy, setCamStrategy] = useState<CamStrategy>('2D Adaptive');
  const [camTools, setCamTools] = useState<CamToolDef[]>(INITIAL_CAM_TOOLS);
  const [selectedToolId, setSelectedToolId] = useState<string>('t1');
  const [selectedStockId, setSelectedStockId] = useState<string>(CAM_STOCK_MATERIALS[0].id);
  const [customFluteLenIn, setCustomFluteLenIn] = useState<number>(1.0);
  const [customStickoutIn, setCustomStickoutIn] = useState<number>(1.5);
  const [stockMaterialConfirmed, setStockMaterialConfirmed] = useState<boolean>(false);
  const [cutterGeometryConfirmed, setCutterGeometryConfirmed] = useState<boolean>(false);
  const [spindleRpm, setSpindleRpm] = useState<number>(6500);
  const [feedRateIpm, setFeedRateIpm] = useState<number>(48);
  const [cutDepthIn, setCutDepthIn] = useState<number>(0.25);
  const [camSimPlaying, setCamSimPlaying] = useState<boolean>(false);
  const [camSimProgress, setCamSimProgress] = useState<number>(1);
  const [camDimsVerified, setCamDimsVerified] = useState<boolean>(false);
  const [gcodeStatus, setGcodeStatus] = useState<string>('');
  const camCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const selectedToolBase = camTools.find((t) => t.id === selectedToolId) ?? camTools[0];
  const selectedTool: CamToolDef = useMemo(
    () => ({
      ...selectedToolBase,
      fluteLengthIn: customFluteLenIn,
      stickoutIn: customStickoutIn,
    }),
    [selectedToolBase, customFluteLenIn, customStickoutIn],
  );
  const selectedStock = useMemo(
    () => CAM_STOCK_MATERIALS.find((m) => m.id === selectedStockId) ?? CAM_STOCK_MATERIALS[0],
    [selectedStockId],
  );
  const camGateResult = useMemo(
    () =>
      evaluateCamToolingGate({
        stockMaterialConfirmed,
        cutterGeometryConfirmed,
        calipersVerified: camDimsVerified,
        engineCanRunCam: engineAudit.canRunCam,
        partCanReleaseForShop: partAudit ? partAudit.canReleaseForShop : true,
        cutter: selectedTool,
        cutDepthIn,
      }),
    [
      stockMaterialConfirmed,
      cutterGeometryConfirmed,
      camDimsVerified,
      engineAudit.canRunCam,
      partAudit,
      selectedTool,
      cutDepthIn,
    ],
  );
  const camAllowed = camGateResult.allowed;

  const camSegments = useMemo(
    () => generateCamToolpath(camStrategy, stockX, stockY, selectedTool.diameterIn, cutDepthIn),
    [camStrategy, stockX, stockY, selectedTool.diameterIn, cutDepthIn],
  );
  const gcodeText = useMemo(
    () =>
      compileToolingGatedRs274Program({
        wcs,
        strategy: camStrategy,
        stock: selectedStock,
        stockDimsIn: [stockX, stockY, stockZ],
        cutter: selectedTool,
        spindleRpm,
        feedRateIpm,
        cutDepthIn,
        segments: camSegments,
        gate: camGateResult,
      }),
    [wcs, camStrategy, selectedStock, stockX, stockY, stockZ, selectedTool, spindleRpm, feedRateIpm, cutDepthIn, camSegments, camGateResult],
  );

  // Sync CAM stock dims when custom modeled solid updates
  useEffect(() => {
    setStockX(Number((solidSpecs.widthIn + 0.5).toFixed(2)));
    setStockY(Number((solidSpecs.heightIn + 0.5).toFixed(2)));
    setStockZ(Number((solidSpecs.depthIn + 0.25).toFixed(2)));
  }, [solidSpecs.widthIn, solidSpecs.heightIn, solidSpecs.depthIn]);

  // Animate CAM toolpath playback
  useEffect(() => {
    if (!camSimPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      setCamSimProgress((prev) => {
        const next = prev + dt * 0.28;
        if (next >= 1) {
          setCamSimPlaying(false);
          return 1;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [camSimPlaying]);

  // Draw CAM Stock & Animated Material Removal Canvas
  useEffect(() => {
    const canvas = camCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#090d12';
    ctx.fillRect(0, 0, w, h);

    const pad = 28;
    const scaleX = (w - pad * 2) / Math.max(1, stockX);
    const scaleY = (h - pad * 2) / Math.max(1, stockY);
    const sc = Math.min(scaleX, scaleY);
    const ox = (w - stockX * sc) / 2;
    const oy = (h - stockY * sc) / 2;
    const toPx = (x: number, y: number) => ({
      px: ox + x * sc,
      py: oy + (stockY - y) * sc,
    });

    // Unmachined billet stock background
    ctx.fillStyle = '#1d2836';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.fillRect(ox, oy, stockX * sc, stockY * sc);
    ctx.strokeRect(ox, oy, stockX * sc, stockY * sc);

    // Draw WCS origin crosshair
    const originPt =
      originCorner === 'Center Top'
        ? toPx(stockX / 2, stockY / 2)
        : originCorner === 'Top-Left Stock'
          ? toPx(0, stockY)
          : toPx(0, 0);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(originPt.px, originPt.py, 6, 0, Math.PI * 2);
    ctx.stroke();

    // Draw planned path faint
    if (camSegments.length > 1) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const first = toPx(camSegments[0].x, camSegments[0].y);
      ctx.moveTo(first.px, first.py);
      for (let i = 1; i < camSegments.length; i++) {
        const pt = toPx(camSegments[i].x, camSegments[i].y);
        ctx.lineTo(pt.px, pt.py);
      }
      ctx.stroke();
    }

    // Draw machined swath up to camSimProgress
    const activeIdx = Math.max(
      1,
      Math.min(camSegments.length - 1, Math.floor(camSimProgress * (camSegments.length - 1))),
    );
    const toolPxRadius = Math.max(4, (selectedTool.diameterIn * 0.5) * sc);

    for (let i = 1; i <= activeIdx; i++) {
      const a = camSegments[i - 1];
      const b = camSegments[i];
      const pA = toPx(a.x, a.y);
      const pB = toPx(b.x, b.y);
      if (!b.rapid) {
        // Removed material pocket swath
        ctx.strokeStyle = '#0c131d';
        ctx.lineWidth = toolPxRadius * 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pA.px, pA.py);
        ctx.lineTo(pB.px, pB.py);
        ctx.stroke();

        // Active green feed path centerline
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pA.px, pA.py);
        ctx.lineTo(pB.px, pB.py);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pA.px, pA.py);
        ctx.lineTo(pB.px, pB.py);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Current tool spindle position marker
    const curSeg = camSegments[activeIdx];
    if (curSeg) {
      const cp = toPx(curSeg.x, curSeg.y);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cp.px, cp.py, toolPxRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, [activePanel, camSegments, camSimProgress, stockX, stockY, originCorner, selectedTool.diameterIn]);

  const handleRunSimulation = () => {
    const area = Math.max(0.5, solidSpecs.widthIn * solidSpecs.depthIn);
    const out = runWorkspaceSimulation(forceLbf, meshDensity, 40, area);
    setSimResult(out);
    setSimHasRun(true);
  };

  const commitRename = (group: 'custom' | 'part' | 'joint' | 'sketch', id: string) => {
    const next = renameDraft.trim();
    if (!next) {
      setRenamingId(null);
      return;
    }
    if (group === 'custom') {
      setCustomBodyName(next);
    } else if (group === 'part') {
      onChangeState((prev) => ({
        ...prev,
        parts: prev.parts.map((p) => (p.id === id ? { ...p, name: next } : p)),
      }));
    } else if (group === 'joint') {
      onChangeState((prev) => ({
        ...prev,
        joints: prev.joints.map((j) => (j.id === id ? { ...j, name: next } : j)),
      }));
    } else if (group === 'sketch') {
      setSketchNames((prev) => ({ ...prev, [id]: next }));
    }
    setRenamingId(null);
  };

  const viewportMode =
    activePanel === 'simulation'
      ? simMode === 'Thermal'
        ? 'THERMAL'
        : simHasRun
          ? 'FEA STRESS'
          : 'PBR'
      : 'PBR';

  const missingCertMats = AERO_MATERIALS.filter((m) => m.certStatus === 'MISSING CERT');

  return (
    <div className="space-y-3">
      {/* Workspace Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border border-[#243244] bg-[#101721] rounded-md">
        <div>
          <h2 className="font-mono text-sm font-bold text-slate-100">
            POLYFORGE WORKSPACE — FUSION-STYLE SIMULATION, CAM & QUALITY
          </h2>
          <p className="font-mono text-[11px] text-slate-400">
            Live cross-module assembly & parametric solid ({formatUnitValue(solidSpecs.widthIn, state.units)} ×{' '}
            {formatUnitValue(solidSpecs.heightIn, state.units)} × {formatUnitValue(solidSpecs.depthIn, state.units)})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'simulation', label: 'Simulation (FEA / Modal / Thermal)' },
              { id: 'cam', label: 'CAM Manufacturing & G-Code' },
              { id: 'quality', label: 'Aerospace Quality & Tolerance' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setActivePanel(p.id)}
              className={`px-3 py-1.5 font-mono text-xs rounded-sm border cursor-pointer ${
                activePanel === p.id
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                  : 'bg-[#0b1017] border-[#263549] text-slate-400 hover:text-slate-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 3-Column Fusion Layout: Browser Tree | Center Canvas/Viewport | Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-[260px_1fr_360px] gap-3">
        {/* LEFT: Expandable, Selectable, Renameable Browser Tree */}
        <aside className="border border-[#243244] bg-[#0b1017] rounded-md flex flex-col max-h-[620px] overflow-hidden">
          <div className="px-3 py-2 border-b border-[#243244] bg-[#101721] flex items-center justify-between">
            <span className="font-mono text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <FolderTree className="w-3.5 h-3.5 text-sky-400" />
              BROWSER TREE
            </span>
            <span className="font-mono text-[10px] text-slate-400">Double-click rename</span>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5 font-mono text-[11px]">
            {/* Bodies */}
            <div>
              <button
                type="button"
                onClick={() => setExpandedGroups((g) => ({ ...g, bodies: !g.bodies }))}
                className="w-full flex items-center gap-1 text-left px-1.5 py-1 text-slate-300 hover:bg-[#141e2b] rounded-sm cursor-pointer"
              >
                {expandedGroups.bodies ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <span className="font-semibold">Bodies (1)</span>
              </button>
              {expandedGroups.bodies && (
                <div className="pl-4 space-y-0.5 mt-0.5">
                  <div
                    onClick={() => {
                      setSelectedTreeId('custom-part');
                      onChangeState((prev) => ({ ...prev, selectedPartId: 'custom-part' }));
                    }}
                    onDoubleClick={() => {
                      setRenamingId('custom-part');
                      setRenameDraft(customBodyName);
                    }}
                    className={`flex items-center justify-between gap-1 px-2 py-1 rounded-sm cursor-pointer ${
                      selectedTreeId === 'custom-part' ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40' : 'text-slate-300 hover:bg-[#101721]'
                    }`}
                  >
                    {renamingId === 'custom-part' ? (
                      <input
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => commitRename('custom', 'custom-part')}
                        onKeyDown={(e) => e.key === 'Enter' && commitRename('custom', 'custom-part')}
                        className="w-full bg-[#090d12] border border-sky-400 px-1 text-[11px] text-slate-100"
                      />
                    ) : (
                      <span className="truncate">{customBodyName}</span>
                    )}
                    <button
                      type="button"
                      title="Rename Body"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenamingId('custom-part');
                        setRenameDraft(customBodyName);
                      }}
                      className="text-slate-500 hover:text-sky-300"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Components */}
            <div>
              <button
                type="button"
                onClick={() => setExpandedGroups((g) => ({ ...g, components: !g.components }))}
                className="w-full flex items-center gap-1 text-left px-1.5 py-1 text-slate-300 hover:bg-[#141e2b] rounded-sm cursor-pointer"
              >
                {expandedGroups.components ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <span className="font-semibold">Components ({state.parts.length})</span>
              </button>
              {expandedGroups.components && (
                <div className="pl-4 space-y-0.5 mt-0.5">
                  {state.parts.map((part) => (
                    <div
                      key={part.id}
                      onClick={() => {
                        setSelectedTreeId(part.id);
                        onChangeState((prev) => ({ ...prev, selectedPartId: part.id }));
                      }}
                      onDoubleClick={() => {
                        setRenamingId(`part-${part.id}`);
                        setRenameDraft(part.name);
                      }}
                      className={`flex items-center justify-between gap-1 px-2 py-1 rounded-sm cursor-pointer ${
                        selectedTreeId === part.id ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40' : 'text-slate-400 hover:bg-[#101721]'
                      }`}
                    >
                      {renamingId === `part-${part.id}` ? (
                        <input
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => commitRename('part', part.id)}
                          onKeyDown={(e) => e.key === 'Enter' && commitRename('part', part.id)}
                          className="w-full bg-[#090d12] border border-sky-400 px-1 text-[11px] text-slate-100"
                        />
                      ) : (
                        <span className="truncate">{part.name}</span>
                      )}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          title="Rename"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRenamingId(`part-${part.id}`);
                            setRenameDraft(part.name);
                          }}
                          className="text-slate-500 hover:text-sky-300"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title={part.visible ? 'Hide' : 'Show'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onChangeState((prev) => ({
                              ...prev,
                              parts: prev.parts.map((p) => (p.id === part.id ? { ...p, visible: !p.visible } : p)),
                            }));
                          }}
                          className="text-slate-400 hover:text-slate-200"
                        >
                          {part.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-slate-600" />}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sketches */}
            <div>
              <button
                type="button"
                onClick={() => setExpandedGroups((g) => ({ ...g, sketches: !g.sketches }))}
                className="w-full flex items-center gap-1 text-left px-1.5 py-1 text-slate-300 hover:bg-[#141e2b] rounded-sm cursor-pointer"
              >
                {expandedGroups.sketches ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <span className="font-semibold">
                  Sketches ({state.sketchEntities.filter((e) => !e.construction).length})
                </span>
              </button>
              {expandedGroups.sketches && (
                <div className="pl-4 space-y-0.5 mt-0.5">
                  {state.sketchEntities
                    .filter((e) => !e.construction)
                    .map((sk) => {
                      const label = sketchNames[sk.id] ?? sk.label ?? `${sk.kind} (${sk.id})`;
                      return (
                        <div
                          key={sk.id}
                          onClick={() => setSelectedTreeId(sk.id)}
                          onDoubleClick={() => {
                            setRenamingId(`sk-${sk.id}`);
                            setRenameDraft(label);
                          }}
                          className={`flex items-center justify-between gap-1 px-2 py-1 rounded-sm cursor-pointer ${
                            selectedTreeId === sk.id ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:bg-[#101721]'
                          }`}
                        >
                          {renamingId === `sk-${sk.id}` ? (
                            <input
                              autoFocus
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onBlur={() => commitRename('sketch', sk.id)}
                              onKeyDown={(e) => e.key === 'Enter' && commitRename('sketch', sk.id)}
                              className="w-full bg-[#090d12] border border-sky-400 px-1 text-[11px] text-slate-100"
                            />
                          ) : (
                            <span className="truncate">{label}</span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRenamingId(`sk-${sk.id}`);
                              setRenameDraft(label);
                            }}
                            className="text-slate-500 hover:text-sky-300"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Joints */}
            <div>
              <button
                type="button"
                onClick={() => setExpandedGroups((g) => ({ ...g, joints: !g.joints }))}
                className="w-full flex items-center gap-1 text-left px-1.5 py-1 text-slate-300 hover:bg-[#141e2b] rounded-sm cursor-pointer"
              >
                {expandedGroups.joints ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <span className="font-semibold">Joints ({state.joints.length})</span>
              </button>
              {expandedGroups.joints && (
                <div className="pl-4 space-y-0.5 mt-0.5">
                  {state.joints.map((j) => (
                    <div
                      key={j.id}
                      onClick={() => setSelectedTreeId(j.id)}
                      onDoubleClick={() => {
                        setRenamingId(`jnt-${j.id}`);
                        setRenameDraft(j.name);
                      }}
                      className={`flex items-center justify-between gap-1 px-2 py-1 rounded-sm cursor-pointer ${
                        selectedTreeId === j.id ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:bg-[#101721]'
                      }`}
                    >
                      {renamingId === `jnt-${j.id}` ? (
                        <input
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => commitRename('joint', j.id)}
                          onKeyDown={(e) => e.key === 'Enter' && commitRename('joint', j.id)}
                          className="w-full bg-[#090d12] border border-sky-400 px-1 text-[11px] text-slate-100"
                        />
                      ) : (
                        <span className="truncate">
                          {j.name} [{j.type}]
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Construction Geometry */}
            <div>
              <button
                type="button"
                onClick={() => setExpandedGroups((g) => ({ ...g, construction: !g.construction }))}
                className="w-full flex items-center gap-1 text-left px-1.5 py-1 text-slate-300 hover:bg-[#141e2b] rounded-sm cursor-pointer"
              >
                {expandedGroups.construction ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <span className="font-semibold">Construction Geometry</span>
              </button>
              {expandedGroups.construction && (
                <div className="pl-4 space-y-0.5 mt-0.5 text-slate-400">
                  <div className="px-2 py-0.5">Plane · XY Top</div>
                  <div className="px-2 py-0.5">Plane · Block Deck 9.025" (SOURCED)</div>
                  <div className="px-2 py-0.5">Axis · 90° V8 Deck Apex 12.763277" (DERIVED)</div>
                  {state.sketchEntities
                    .filter((e) => e.construction)
                    .map((ce) => (
                      <div key={ce.id} className="px-2 py-0.5 text-amber-300/80">
                        Const · {ce.label ?? ce.kind}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* CENTER: Live 3D Simulation / CAM Material Removal / Quality View */}
        <div className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden flex flex-col">
          {activePanel === 'cam' ? (
            <div className="p-3 flex flex-col flex-1 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1c2838] pb-2">
                <div className="font-mono text-xs text-slate-200">
                  CAM TOOLPATH SIMULATION — {camStrategy.toUpperCase()} ({wcs} · {originCorner})
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!camSimPlaying && camSimProgress >= 0.99) setCamSimProgress(0);
                      setCamSimPlaying((p) => !p);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500 text-slate-950 font-mono text-xs font-semibold rounded-sm cursor-pointer"
                  >
                    {camSimPlaying ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    {camSimPlaying ? 'Stop Sim' : 'Simulate Toolpath'}
                  </button>
                </div>
              </div>

              <div className="relative bg-[#090d12] border border-[#1f2c3d] rounded-sm p-2 flex items-center justify-center">
                <canvas
                  ref={camCanvasRef}
                  data-testid="cam-simulation-canvas"
                  width={680}
                  height={380}
                  className="w-full max-w-[680px] h-auto rounded-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                <div className="p-2 bg-[#101721] border border-[#243244] rounded-sm">
                  <div className="text-slate-400 text-[10px]">STOCK ENVELOPE</div>
                  <div className="text-slate-100 font-semibold">
                    {stockX.toFixed(2)}" × {stockY.toFixed(2)}" × {stockZ.toFixed(2)}"
                  </div>
                </div>
                <div className="p-2 bg-[#101721] border border-[#243244] rounded-sm">
                  <div className="text-slate-400 text-[10px]">ACTIVE TOOL</div>
                  <div className="text-sky-300 font-semibold truncate">{selectedTool.name}</div>
                </div>
                <div className="p-2 bg-[#101721] border border-[#243244] rounded-sm">
                  <div className="text-slate-400 text-[10px]">REMOVAL PROGRESS</div>
                  <div className="text-emerald-300 font-semibold">{Math.round(camSimProgress * 100)}% ({camSegments.length} moves)</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative flex-1 flex flex-col">
              <div className="px-3 py-2 border-b border-[#243244] bg-[#101721] flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs text-slate-200">
                  {activePanel === 'simulation'
                    ? `SIMULATION VIEW — ${simMode.toUpperCase()} (${meshDensity} MESH)`
                    : 'AEROSPACE QUALITY INSPECTION VIEW'}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="workspace-isolation-toggle"
                    onClick={() =>
                      setSceneSubjectOverride((prev) => {
                        if (prev === 'auto') {
                          return effectiveSceneSubject === 'space-part-only' ? 'full-studio' : 'space-part-only';
                        }
                        return 'auto';
                      })
                    }
                    className={`px-2 py-1 border font-mono text-[11px] rounded-sm cursor-pointer ${
                      effectiveSceneSubject === 'space-part-only'
                        ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                        : 'border-sky-400/70 bg-sky-500/15 text-sky-200'
                    }`}
                  >
                    {effectiveSceneSubject === 'space-part-only' ? 'Solo Space Part' : 'Full SBC 350 Studio'}
                  </button>
                  {onJumpToBenchFea && (
                    <button
                      type="button"
                      onClick={onJumpToBenchFea}
                      className="px-2.5 py-1 bg-amber-500/15 border border-amber-400/70 text-amber-200 font-mono text-[11px] rounded-sm hover:bg-amber-500/25 cursor-pointer"
                    >
                      Tie to 3D Bench FEA STRESS View
                    </button>
                  )}
                </div>
              </div>

              <StudioModelerViewport
                studioState={state}
                solidSpecs={solidSpecs}
                activeEngineSpec={effectiveEngine}
                sceneSubject={effectiveSceneSubject}
                viewMode={viewportMode}
                showThermalFlow={activePanel === 'simulation' && simMode === 'Thermal'}
                showAirFuelFlow={activePanel === 'simulation' && simMode === 'Thermal' && simAirFuelEnabled}
                simRpm={simRpm}
                simLoadPct={simLoadPct}
                heightClass="h-[460px]"
                onSelectPart={(id) => id && onChangeState((prev) => ({ ...prev, selectedPartId: id }))}
              />

              {/* Simulation Legend Strip */}
              {activePanel === 'simulation' && (
                <div className="px-3 py-2 border-t border-[#243244] bg-[#0d131c] flex flex-wrap items-center justify-between gap-3 font-mono text-[11px]">
                  {simMode === 'Static Stress' && (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400">VON MISES:</span>
                        <span className="text-sky-300">Min {simResult.minStressKsi} ksi</span>
                        <div className="w-28 h-2.5 rounded-sm bg-gradient-to-r from-blue-600 via-emerald-400 via-amber-400 to-red-500" />
                        <span className="text-rose-400">Max {simResult.maxStressKsi} ksi</span>
                      </div>
                      <div className="text-emerald-300 font-semibold">
                        Factor of Safety: {simResult.factorOfSafety}× · {simResult.nodeCount.toLocaleString()} nodes
                      </div>
                    </>
                  )}
                  {simMode === 'Modal' && (
                    <div className="flex flex-wrap items-center gap-4 text-slate-200">
                      <span>Mode 1: {simResult.modalFrequenciesHz[0]} Hz</span>
                      <span>Mode 2: {simResult.modalFrequenciesHz[1]} Hz</span>
                      <span>Mode 3: {simResult.modalFrequenciesHz[2]} Hz</span>
                    </div>
                  )}
                  {simMode === 'Thermal' && (
                    <div className="flex flex-wrap items-center justify-between w-full gap-3 text-slate-200">
                      <div className="flex items-center gap-2.5">
                        <span className="text-sky-300">Coolant In: {thermalCoolantSim.radiatorOutletF}°F</span>
                        <div className="w-24 h-2.5 rounded-sm bg-gradient-to-r from-sky-500 via-amber-400 to-red-600" />
                        <span className="text-rose-400">Exh Port: {thermalCoolantSim.exhaustPortTempF}°F</span>
                      </div>
                      <span className="text-amber-300 tabular-nums">
                        Flow {thermalCoolantSim.flowGpm} GPM · Rod Brg {thermalBearingSim.rodBearingTempF}°F ·{' '}
                        {thermalAirFuelSim.airflowCfm} CFM
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT: Simulation / CAM / Quality Controls */}
        <aside className="border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-2.5 overflow-y-auto max-h-[760px]">
          {activePanel === 'simulation' && (
            <>
              <div className="font-mono text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                <Activity className="w-4 h-4" />
                FINITE ELEMENT & MODAL SOLVER
              </div>

              {/* Study Type */}
              <div className="grid grid-cols-3 gap-1">
                {(['Static Stress', 'Modal', 'Thermal'] as SimMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSimMode(m)}
                    className={`py-1.5 font-mono text-[11px] rounded-sm border cursor-pointer ${
                      simMode === m
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                        : 'bg-[#101721] border-[#263549] text-slate-400'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {/* Fixtures */}
              <div className="space-y-1">
                <label className="block font-mono text-[10px] text-slate-400">FIXED CONSTRAINT / FIXTURE</label>
                <select
                  value={fixtureName}
                  onChange={(e) => setFixtureName(e.target.value as typeof fixtureName)}
                  className="w-full bg-[#101721] border border-[#263549] rounded-sm px-2.5 py-1.5 font-mono text-xs text-slate-100"
                >
                  <option value="Engine Mounts">Engine Mounts (Side Pads)</option>
                  <option value="Block Main Caps">Block Main Bearing Caps</option>
                  <option value="Head Bolt Bosses">Performer 60909 Head Bolt Bosses</option>
                  <option value="Custom Part Base">Custom Flange Base Face</option>
                </select>
              </div>

              {/* Applied Force + Direction Arrows */}
              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] text-slate-400">APPLIED LOAD (LBF) & DIRECTION VECTOR</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={100}
                    max={25000}
                    step={100}
                    value={forceLbf}
                    onChange={(e) => setForceLbf(Number(e.target.value) || 0)}
                    className="w-28 bg-[#101721] border border-[#263549] rounded-sm px-2 py-1 font-mono text-xs text-slate-100"
                  />
                  <span className="font-mono text-xs text-slate-400">lbf ({forceDir})</span>
                </div>
                <div className="grid grid-cols-6 gap-1 font-mono text-[11px]">
                  {(
                    [
                      { dir: 'X-', icon: ArrowLeft, lbl: '-X' },
                      { dir: 'X+', icon: ArrowRight, lbl: '+X' },
                      { dir: 'Y+', icon: ArrowUp, lbl: '+Y' },
                      { dir: 'Y-', icon: ArrowDown, lbl: '-Y' },
                      { dir: 'Z+', icon: ArrowUp, lbl: '+Z' },
                      { dir: 'Z-', icon: ArrowDown, lbl: '-Z' },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.dir}
                        type="button"
                        onClick={() => setForceDir(item.dir)}
                        className={`flex items-center justify-center gap-0.5 py-1 rounded-sm border cursor-pointer ${
                          forceDir === item.dir
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-[#101721] border-[#263549] text-slate-400'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        {item.lbl}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mesh Density */}
              <div className="space-y-1">
                <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
                  <span>MESH DENSITY</span>
                  <span className="text-sky-300">{meshDensity}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={1}
                  value={meshDensity === 'Coarse' ? 0 : meshDensity === 'Medium' ? 1 : 2}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    setMeshDensity(idx === 0 ? 'Coarse' : idx === 1 ? 'Medium' : 'Fine');
                  }}
                  className="w-full accent-sky-400"
                />
                {meshDensity === 'Fine' && hardwareCheck.detectedTier === 'Minimum' && (
                  <p className="font-mono text-[10px] text-amber-300">
                    Fine mesh recommends 8K Studio tier; running down-sampled preview on current hardware.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={handleRunSimulation}
                className="w-full py-2 bg-sky-500 hover:bg-sky-400 text-slate-950 font-mono text-xs font-bold rounded-sm cursor-pointer"
              >
                Run {simMode} Simulation
              </button>

              {/* Thermal Fluid, Bearing Heat & Airflow Telemetry Panel */}
              {simMode === 'Thermal' && (
                <div
                  data-testid="workspace-thermal-panel"
                  className="p-2.5 bg-[#0f1722] border border-sky-500/40 rounded-sm space-y-2.5 font-mono text-[11px]"
                >
                  <div className="flex items-center justify-between text-sky-300 font-semibold">
                    <span>3D COOLANT, BEARING &amp; AIRFLOW SOLVER</span>
                    <button
                      type="button"
                      data-testid="workspace-airfuel-toggle"
                      onClick={() => setSimAirFuelEnabled((v) => !v)}
                      className={`px-2 py-0.5 text-[10px] rounded-sm border cursor-pointer ${
                        simAirFuelEnabled
                          ? 'bg-cyan-400 text-slate-950 border-cyan-300 font-bold'
                          : 'bg-[#101721] border-[#263549] text-slate-300'
                      }`}
                    >
                      {simAirFuelEnabled ? 'AIRFLOW & FUEL ON' : 'AIRFLOW & FUEL OFF'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-400">
                        <label htmlFor="ws-sim-rpm">ENGINE RPM</label>
                        <span className="text-slate-100 tabular-nums">{simRpm.toLocaleString()}</span>
                      </div>
                      <input
                        id="ws-sim-rpm"
                        type="range"
                        min={650}
                        max={6200}
                        step={50}
                        value={simRpm}
                        onChange={(e) => setSimRpm(Number(e.target.value))}
                        className="w-full accent-sky-400"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-400">
                        <label htmlFor="ws-sim-load">LOAD (%)</label>
                        <span className="text-amber-300 tabular-nums">{simLoadPct}%</span>
                      </div>
                      <input
                        id="ws-sim-load"
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        value={simLoadPct}
                        onChange={(e) => setSimLoadPct(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>
                  </div>

                  <div className="border-t border-[#1e2c3d] pt-1.5 space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>COOLANT CIRCUIT STAGES (192°F ECT BASE)</span>
                      <span className="text-sky-300 tabular-nums">{thermalCoolantSim.flowGpm} GPM</span>
                    </div>
                    <div className="space-y-0.5 text-[10px] tabular-nums">
                      {thermalCoolantSim.nodes.map((node) => (
                        <div key={node.id} className="flex items-center justify-between">
                          <span className="text-slate-300 truncate max-w-[175px]">{node.stage}</span>
                          <span className="flex items-center gap-1.5">
                            <span
                              className={
                                node.zone === 'hotspot'
                                  ? 'text-rose-300 font-semibold'
                                  : node.zone === 'warming'
                                    ? 'text-amber-300'
                                    : 'text-sky-300'
                              }
                            >
                              {node.tempF}°F
                            </span>
                            <span className="text-[9px] text-slate-500">{node.provenance}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-[#1e2c3d] pt-1.5 space-y-0.5 tabular-nums text-[10px]">
                    <div className="flex justify-between text-amber-300 font-semibold">
                      <span>BEARING HEAT &amp; OIL ({thermalBearingSim.thermalAlert})</span>
                      <span>{thermalBearingSim.oilFlowGpm} GPM</span>
                    </div>
                    <div className="flex justify-between text-slate-200">
                      <span>Main {thermalBearingSim.mainBearingTempF}°F</span>
                      <span>Rod {thermalBearingSim.rodBearingTempF}°F</span>
                      <span>Cam {thermalBearingSim.camBearingTempF}°F</span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Oil Pressure: {thermalBearingSim.oilPressurePsi} PSI (45 base)</span>
                      <span>Sump: {thermalBearingSim.oilTempF}°F (200°F base)</span>
                    </div>
                  </div>

                  <div className="border-t border-[#1e2c3d] pt-1.5 space-y-0.5 tabular-nums text-[10px]">
                    <div className="flex justify-between text-cyan-300 font-semibold">
                      <span>AIRFLOW &amp; SEQUENTIAL FUEL</span>
                      <span>{thermalAirFuelSim.airflowCfm} CFM</span>
                    </div>
                    <div className="flex justify-between text-slate-300">
                      <span>Throat Vel: {thermalAirFuelSim.intakeVelocityFtSec} ft/s</span>
                      <span>
                        Fuel: {thermalAirFuelSim.fuelPressurePsi} PSI · {thermalAirFuelSim.afr.toFixed(1)} AFR
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Results Card */}
              <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2 font-mono text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Fixture:</span>
                  <span className="text-slate-200">{fixtureName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Von Mises Min / Max:</span>
                  <span className="text-slate-100 font-semibold">
                    {simResult.minStressKsi} / {simResult.maxStressKsi} ksi
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Factor of Safety (FoS):</span>
                  <span className={`font-bold ${simResult.factorOfSafety >= 2 ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {simResult.factorOfSafety}×
                  </span>
                </div>
                <div className="border-t border-[#1e2c3d] pt-1.5 space-y-0.5">
                  <div className="text-[10px] text-slate-400">FIRST 3 MODAL FREQUENCIES</div>
                  <div className="flex justify-between text-sky-300">
                    <span>f1: {simResult.modalFrequenciesHz[0]} Hz</span>
                    <span>f2: {simResult.modalFrequenciesHz[1]} Hz</span>
                    <span>f3: {simResult.modalFrequenciesHz[2]} Hz</span>
                  </div>
                </div>
                <div className="border-t border-[#1e2c3d] pt-1.5 flex items-center justify-between text-amber-300">
                  <span className="flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" /> Thermal Range:
                  </span>
                  <span>
                    {simResult.thermalMinF}°F – {simResult.thermalMaxF}°F
                  </span>
                </div>
              </div>

              {/* Assumptions & Uncertainty Disclosure */}
              <div
                data-testid="workspace-assumptions-box"
                className="p-2.5 bg-[#0d141d] border border-amber-500/35 rounded-sm space-y-1 font-mono text-[10px] text-slate-300"
              >
                <div className="flex items-center justify-between text-amber-300 font-semibold">
                  <span>SIMULATION ASSUMPTIONS &amp; UNCERTAINTY</span>
                  <span className="px-1 py-0.5 bg-amber-950/50 border border-amber-500/40 text-[9px]">
                    CALCULATED / ILLUSTRATIVE
                  </span>
                </div>
                <p>
                  • Rigid constraint assumed at <strong className="text-slate-100">{fixtureName}</strong>; zero fastener preload loss or gasket compliance modeled.
                </p>
                <p>
                  • Isotropic linear-elastic alloy properties &amp; lumped coolant/oil loop (192°F ECT / 200°F sump base).
                </p>
                <p className="text-slate-400">
                  • Verify physical clearances, clamp loads &amp; thermal hot spots on test stand before release.
                </p>
              </div>
            </>
          )}

          {activePanel === 'cam' && (
            <>
              <div className="font-mono text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                <Wrench className="w-4 h-4" />
                CAM SETUP & TOOLPATH GENERATOR
              </div>

              {/* Stock Size & Origin / WCS */}
              <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-400">STOCK X (IN)</span>
                  <input
                    type="number"
                    step={0.1}
                    value={stockX}
                    onChange={(e) => setStockX(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full bg-[#101721] border border-[#263549] rounded-sm px-2 py-1 text-slate-100"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-400">STOCK Y (IN)</span>
                  <input
                    type="number"
                    step={0.1}
                    value={stockY}
                    onChange={(e) => setStockY(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full bg-[#101721] border border-[#263549] rounded-sm px-2 py-1 text-slate-100"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-400">STOCK Z (IN)</span>
                  <input
                    type="number"
                    step={0.05}
                    value={stockZ}
                    onChange={(e) => setStockZ(Math.max(0.25, Number(e.target.value) || 0.25))}
                    className="w-full bg-[#101721] border border-[#263549] rounded-sm px-2 py-1 text-slate-100"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-400">ORIGIN PICK</span>
                  <select
                    value={originCorner}
                    onChange={(e) => setOriginCorner(e.target.value as typeof originCorner)}
                    className="w-full bg-[#101721] border border-[#263549] rounded-sm px-2 py-1 text-slate-100"
                  >
                    <option>Lower-Left Fixture</option>
                    <option>Center Top</option>
                    <option>Top-Left Stock</option>
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-400">WCS OFFSET</span>
                  <select
                    value={wcs}
                    onChange={(e) => setWcs(e.target.value as typeof wcs)}
                    className="w-full bg-[#101721] border border-[#263549] rounded-sm px-2 py-1 text-slate-100"
                  >
                    <option value="G54">G54 (Vise 1)</option>
                    <option value="G55">G55 (Fixture Plate)</option>
                    <option value="G56">G56 (4th-Axis Rotary)</option>
                  </select>
                </label>
              </div>

              {/* Toolpath Strategy */}
              <div className="space-y-1">
                <div className="font-mono text-[10px] text-slate-400">TOOLPATH STRATEGY</div>
                <div className="flex flex-wrap gap-1">
                  {(['2D Adaptive', 'Pocket', 'Contour', 'Drilling', 'Facing'] as CamStrategy[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCamStrategy(st)}
                      className={`px-2 py-1 font-mono text-[10px] rounded-sm border cursor-pointer ${
                        camStrategy === st
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                          : 'bg-[#101721] border-[#263549] text-slate-400'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Stock Material Selection & Feeds/Speeds Calculator */}
              <div className="space-y-1.5 font-mono text-[11px]">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>STOCK ALLOY SPECIFICATION</span>
                  <button
                    type="button"
                    data-testid="workspace-cam-autocalc-btn"
                    onClick={() => {
                      const rec = calculateFeedsAndSpeeds(selectedStock, selectedTool);
                      setSpindleRpm(rec.recommendedRpm);
                      setFeedRateIpm(rec.recommendedFeedIpm);
                      setGcodeStatus(
                        `Calculated ${rec.recommendedRpm} RPM / ${rec.recommendedFeedIpm} IPM (${rec.sfm} SFM) for ${selectedStock.code}.`,
                      );
                    }}
                    className="text-sky-300 hover:underline cursor-pointer"
                  >
                    Auto-Calc SFM/Feed
                  </button>
                </div>
                <select
                  data-testid="workspace-cam-stock-select"
                  value={selectedStockId}
                  onChange={(e) => setSelectedStockId(e.target.value)}
                  className="w-full bg-[#101721] border border-[#263549] rounded-sm px-2 py-1.5 text-[11px] text-slate-100"
                >
                  {CAM_STOCK_MATERIALS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.name} ({m.coolantMode})
                    </option>
                  ))}
                </select>
              </div>

              {/* Tool Library + Cutter Geometry & Speeds & Feeds */}
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] text-slate-400">TOOL LIBRARY &amp; CUTTER GEOMETRY</div>
                <select
                  value={selectedToolId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedToolId(id);
                    const found = camTools.find((t) => t.id === id);
                    if (found) {
                      setCustomFluteLenIn(found.fluteLengthIn);
                      setCustomStickoutIn(found.stickoutIn);
                    }
                  }}
                  className="w-full bg-[#101721] border border-[#263549] rounded-sm px-2 py-1.5 font-mono text-[11px] text-slate-100"
                >
                  {camTools.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.flutes}F · {t.material})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">FLUTE LOC (IN)</span>
                    <input
                      type="number"
                      step={0.05}
                      min={0.1}
                      value={customFluteLenIn}
                      onChange={(e) => setCustomFluteLenIn(Math.max(0.1, Number(e.target.value) || 0.1))}
                      className="w-full bg-[#101721] border border-[#263549] rounded-sm px-2 py-1 text-slate-100"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">STICKOUT (IN)</span>
                    <input
                      type="number"
                      step={0.05}
                      min={0.25}
                      value={customStickoutIn}
                      onChange={(e) => setCustomStickoutIn(Math.max(0.25, Number(e.target.value) || 0.25))}
                      className="w-full bg-[#101721] border border-[#263549] rounded-sm px-2 py-1 text-slate-100"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">RPM</span>
                    <input
                      type="number"
                      step={250}
                      value={spindleRpm}
                      onChange={(e) => setSpindleRpm(Math.max(500, Number(e.target.value) || 500))}
                      className="w-full bg-[#101721] border border-[#263549] rounded-sm px-2 py-1 text-slate-100"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">FEED (IPM)</span>
                    <input
                      type="number"
                      step={2}
                      value={feedRateIpm}
                      onChange={(e) => setFeedRateIpm(Math.max(2, Number(e.target.value) || 2))}
                      className="w-full bg-[#101721] border border-[#263549] rounded-sm px-2 py-1 text-slate-100"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">DOC (IN)</span>
                    <input
                      type="number"
                      step={0.05}
                      value={cutDepthIn}
                      onChange={(e) => setCutDepthIn(Math.max(0.02, Number(e.target.value) || 0.02))}
                      className="w-full bg-[#101721] border border-[#263549] rounded-sm px-2 py-1 text-slate-100"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCamTools((prev) => [
                      ...prev,
                      {
                        id: `t${prev.length + 1}`,
                        name: `T${prev.length + 1} · 3/16" Chamfer Mill`,
                        type: 'End Mill',
                        diameterIn: 0.1875,
                        flutes: 4,
                        fluteLengthIn: 0.625,
                        stickoutIn: 1.0,
                        substrate: 'Carbide',
                        material: 'Carbide',
                      },
                    ])
                  }
                  className="text-[10px] font-mono text-sky-400 hover:underline cursor-pointer"
                >
                  + Add Tool to Library
                </button>
              </div>

              {/* Tooling-Gated RS-274 Export & Unverified Dimension Gate */}
              <div className="p-2.5 bg-[#101721] border border-amber-500/40 rounded-sm space-y-2">
                <div className={`font-mono text-[10px] font-semibold ${camAllowed ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {camAllowed
                    ? `Tooling, stock & caliper gate PASSED for ${effectiveEngine.name} — Verify on machine before running.`
                    : `RS-274 G-CODE LOCKED (${camGateResult.blockingReasons.length} gate requirement(s) open)`}
                </div>
                {(!engineAudit.canRunCam || (partAudit && !partAudit.canReleaseForShop) || !camAllowed) && (
                  <div
                    data-testid="workspace-cam-unmapped-blockers"
                    className="p-2 bg-rose-950/35 border border-rose-500/60 rounded-sm font-mono text-[10px] text-rose-200 space-y-1"
                  >
                    <div className="font-bold text-rose-300">
                      TOOLING &amp; UNMAPPED CAM GATE BLOCKERS
                    </div>
                    {camGateResult.blockingReasons.map((reason) => (
                      <div key={reason}>• {reason}</div>
                    ))}
                    {!engineAudit.canRunCam && (
                      <div>
                        Engine ({effectiveEngine.id}):{' '}
                        {engineAudit.unmappedFields.map((u) => `${u.label} [${u.status}]`).join(', ')}
                      </div>
                    )}
                    {partAudit && !partAudit.canReleaseForShop && loadedAutoPart && (
                      <div>
                        Part ({loadedAutoPart.partNumber}):{' '}
                        {partAudit.unmappedSpecs.map((u) => `${u.label} [UNMAPPED]`).join(', ')}
                      </div>
                    )}
                  </div>
                )}
                {camGateResult.warnings.length > 0 && (
                  <div className="p-1.5 bg-amber-950/30 border border-amber-500/40 rounded-sm font-mono text-[10px] text-amber-300">
                    {camGateResult.warnings.join(' · ')}
                  </div>
                )}

                <label className="flex items-start gap-2 font-mono text-[10px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="workspace-cam-stock-confirm"
                    checked={stockMaterialConfirmed}
                    onChange={(e) => setStockMaterialConfirmed(e.target.checked)}
                    className="mt-0.5 accent-emerald-400"
                  />
                  <span>
                    Confirm stock material ({selectedStock.code}) &amp; block envelope ({stockX.toFixed(2)}×{stockY.toFixed(2)}×{stockZ.toFixed(2)}&quot;) clamped in {wcs}.
                  </span>
                </label>

                <label className="flex items-start gap-2 font-mono text-[10px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="workspace-cam-cutter-confirm"
                    checked={cutterGeometryConfirmed}
                    onChange={(e) => setCutterGeometryConfirmed(e.target.checked)}
                    className="mt-0.5 accent-emerald-400"
                  />
                  <span>
                    Confirm cutter Ø{selectedTool.diameterIn.toFixed(4)}&quot; ({selectedTool.flutes}F, LOC {selectedTool.fluteLengthIn.toFixed(2)}&quot;, stickout {selectedTool.stickoutIn.toFixed(2)}&quot;, L/D {camGateResult.stickoutRatio}:1).
                  </span>
                </label>

                <label className="flex items-start gap-2 font-mono text-[10px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="workspace-cam-verify-check"
                    checked={camDimsVerified}
                    onChange={(e) => setCamDimsVerified(e.target.checked)}
                    className="mt-0.5 accent-emerald-400"
                  />
                  <span>
                    Confirm all stock, hole &amp; bore dimensions were verified with physical calipers (not photo/QF-* placeholders).
                  </span>
                </label>

                <pre className="max-h-28 overflow-y-auto bg-[#090d12] p-2 rounded-sm font-mono text-[10px] text-emerald-300 leading-tight">
                  {gcodeText.split('\n').slice(0, 14).join('\n')}
                </pre>

                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    disabled={!camAllowed}
                    data-testid="workspace-export-gcode-btn"
                    onClick={() => {
                      triggerTextFileDownload(
                        `polyforge_${camStrategy.toLowerCase().replace(/\s+/g, '_')}.nc`,
                        gcodeText,
                        'text/plain',
                      );
                      setGcodeStatus('Exported RS-274 .NC G-code — Verify on the machine before running.');
                    }}
                    className={`w-full inline-flex items-center justify-center gap-1.5 py-1.5 font-mono text-xs font-bold rounded-sm ${
                      camAllowed
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                        : 'bg-[#161f2b] border border-[#2a394e] text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    {camAllowed
                      ? 'Export RS-274 G-Code (.NC)'
                      : 'RS-274 Locked — Confirm Tooling, Stock & Calipers'}
                  </button>
                  <button
                    type="button"
                    disabled={!camAllowed}
                    data-testid="workspace-export-cut-packet-btn"
                    onClick={() => {
                      const pkt = generateCamShopCutPacket({
                        engineName: effectiveEngine.name,
                        revision: 'REV B',
                        wcs,
                        strategy: camStrategy,
                        stock: selectedStock,
                        stockDimsIn: [stockX, stockY, stockZ],
                        cutter: selectedTool,
                        spindleRpm,
                        feedRateIpm,
                        cutDepthIn,
                        rs274Program: gcodeText,
                        gate: camGateResult,
                      });
                      triggerTextFileDownload(
                        `${effectiveEngine.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-shop-cut-packet.json`,
                        pkt,
                        'application/json',
                      );
                      setGcodeStatus('Exported Shop Cut Build Packet (.json) with RS-274 + MFG routing.');
                    }}
                    className={`w-full inline-flex items-center justify-center gap-1.5 py-1.5 font-mono text-[11px] font-semibold rounded-sm border ${
                      camAllowed
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 hover:bg-emerald-500/30 cursor-pointer'
                        : 'bg-[#121923] border-[#243244] text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Shop Cut Build Packet (.json)
                  </button>
                </div>
                {gcodeStatus && <div className="font-mono text-[10px] text-emerald-300">{gcodeStatus}</div>}
              </div>
            </>
          )}

          {activePanel === 'quality' && (
            <>
              <div className="font-mono text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                <Layers className="w-4 h-4" />
                AEROSPACE QUALITY & TOLERANCE STACK
              </div>

              {/* Material Certs: 2 Missing Flagged */}
              <div className="p-2.5 bg-[#101721] border border-rose-500/40 rounded-sm space-y-1.5 font-mono text-[11px]">
                <div className="flex items-center justify-between text-rose-300 font-semibold">
                  <span className="flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4" />
                    MATERIAL CERTS AUDIT
                  </span>
                  <span>{missingCertMats.length} missing flagged</span>
                </div>
                {AERO_MATERIALS.map((mat) => (
                  <div key={mat.code} className="flex items-center justify-between text-[10px] border-t border-[#1e2c3d] pt-1">
                    <span className="text-slate-300 truncate pr-2">
                      {mat.code} · {mat.name}
                    </span>
                    <span className={mat.certStatus === 'MISSING CERT' ? 'text-rose-400 font-bold' : 'text-emerald-300'}>
                      {mat.certStatus}
                    </span>
                  </div>
                ))}
              </div>

              {/* Tolerance Stack: 0.054" Quench */}
              <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-1 font-mono text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-sky-300 font-semibold">QUENCH TOLERANCE STACK</span>
                  <span className="text-[10px] text-emerald-300">DERIVED</span>
                </div>
                <div className="text-slate-200">
                  Total Quench: <span className="text-amber-300 font-bold">{RAYS_VERIFIED_BASELINE.quenchIn.toFixed(3)}"</span> ={' '}
                  {RAYS_VERIFIED_BASELINE.deckClearanceIn.toFixed(3)}" piston-to-deck +{' '}
                  {RAYS_VERIFIED_BASELINE.gasketThicknessIn.toFixed(3)}" MLS gasket
                </div>
                <div className="text-[10px] text-slate-400">
                  Verified Baseline: 385 HP / 414 TQ · 5.700" rod · 9.025" deck (SOURCED) · Cam = crank × 0.5
                </div>
              </div>

              {/* Engineering Standards */}
              <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-1.5 font-mono text-[11px]">
                <div className="flex items-center gap-1.5 text-slate-200 font-semibold">
                  <ShieldCheck className="w-4 h-4 text-sky-400" />
                  STANDARDS COMPLIANCE LINKS
                </div>
                {ENGINEERING_STANDARDS_REF.map((st) => (
                  <div key={st.code} className="border-t border-[#1e2c3d] pt-1 text-[10px]">
                    <div className="text-sky-300 font-semibold">
                      {st.code} — {st.title}
                    </div>
                    <div className="text-slate-400">{st.coverage}</div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* CPU / Mesh Tier Summary Footer */}
          <div className="p-2 bg-[#0d131c] border border-[#1f2c3d] rounded-sm font-mono text-[10px] text-slate-400 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>
              Tier detected: <strong className="text-slate-200">{hardwareCheck.detectedTier}</strong>
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
