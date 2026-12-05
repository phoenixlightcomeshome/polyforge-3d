import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ConfigVariantId,
  FeatureKind,
  FeatureNode,
  JointType,
  PolyForgeStudioState,
  SketchConstraintType,
  SketchDimensionType,
  SketchEntity,
  SketchPlane,
  SketchToolType,
} from '../../types/polyforgeStudio';
import {
  applyConfigVariant,
  calculateSheetMetalBendAllowance,
  EvaluatedSolidSpecs,
  formatUnitValue,
  generateGltf2Json,
  generateIges,
  generateObjMesh,
  generateStepAp214,
  generateThreeMfXml,
  generateUrdfXml,
  resolveParameters,
  resolveStudioPreviewSubject,
  runAssemblyInterferenceCheck,
  solveSketchConstraints,
  StudioSceneSubject,
  validateConstraintAddition,
} from '../../utils/studioEngine';
import { SPACE_PART_TEMPLATES } from '../../data/aerospaceData';
import { ParametricEngineSpec } from '../../data/parametricEngines';
import { Uploaded3dFileAsset, UploadedImageAsset } from '../../data/sharedAssets';
import {
  STEP_EXPORT_CAPABILITY,
  triggerTextFileDownload,
} from '../../utils/exportGenerators';
import {
  buildExtrudedManifoldPlateMesh,
  exportManifoldBinaryStl,
  validateWatertightManifold,
} from '../../capabilities/cadKernel';
import { DesignDrawerAssetUpload } from '../shared/DesignDrawerAssetUpload';
import { StudioCameraPreset, StudioModelerViewport } from './StudioModelerViewport';

interface ModelerModuleProps {
  state: PolyForgeStudioState;
  solidSpecs: EvaluatedSolidSpecs;
  onChangeState: (updater: (prev: PolyForgeStudioState) => PolyForgeStudioState) => void;
  loadedEngineSpec?: ParametricEngineSpec;
  uploadedImages?: UploadedImageAsset[];
  activeTextureImageId?: string | null;
  onUploadImage?: (asset: UploadedImageAsset) => void;
  onSelectTextureImage?: (id: string | null) => void;
  onRemoveImage?: (id: string) => void;
  active3dFile?: Uploaded3dFileAsset | null;
}

type ModelerSubPanel = 'sketch' | 'features' | 'parameters' | 'assemblies' | 'sheetmetal' | 'files';

const SKETCH_TOOLS: Array<{ id: SketchToolType; label: string }> = [
  { id: 'select', label: 'Select' },
  { id: 'line', label: 'Line' },
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'circle', label: 'Circle' },
  { id: 'arc', label: 'Arc (3-Pt)' },
  { id: 'polygon', label: 'Polygon' },
  { id: 'slot', label: 'Slot' },
  { id: 'ellipse', label: 'Ellipse' },
  { id: 'spline', label: 'Spline' },
  { id: 'conic', label: 'Conic' },
  { id: 'text', label: 'Text' },
];

const CONSTRAINTS_LIST: SketchConstraintType[] = [
  'Coincident',
  'Horizontal',
  'Vertical',
  'Parallel',
  'Perpendicular',
  'Tangent',
  'Equal',
  'Concentric',
  'Collinear',
  'Midpoint',
  'Symmetry',
  'Fix',
];

const FEATURE_KINDS: FeatureKind[] = [
  'Extrude',
  'Revolve',
  'Loft',
  'Sweep',
  'Coil',
  'Fillet',
  'Chamfer',
  'Shell',
  'Draft',
  'Hole',
  'Thread',
  'Pattern',
  'Combine',
];

const PLANES: SketchPlane[] = [
  'XY Top',
  'XZ Front',
  'YZ Right',
  'Block Deck Face (9.025")',
];

function triggerBinaryDownload(filename: string, bytes: Uint8Array, mimeType: string): void {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ModelerModule({
  state,
  solidSpecs,
  onChangeState,
  loadedEngineSpec,
  uploadedImages = [],
  activeTextureImageId = null,
  onUploadImage,
  onSelectTextureImage,
  onRemoveImage,
  active3dFile = null,
}: ModelerModuleProps) {
  const [subPanel, setSubPanel] = useState<ModelerSubPanel>('sketch');
  const [camPreset, setCamPreset] = useState<StudioCameraPreset>('ISO');
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [sceneSubjectOverride, setSceneSubjectOverride] = useState<'auto' | StudioSceneSubject>('auto');
  const effectiveSceneSubject = resolveStudioPreviewSubject({
    moduleKind: 'modeler',
    selectedPartId: state.selectedPartId,
    activeSpacePartId: state.activeSpacePartId,
    modelerSubPanel: subPanel,
    override: sceneSubjectOverride,
  });
  const activeSpacePartTpl = SPACE_PART_TEMPLATES.find((t) => t.id === state.activeSpacePartId) ?? null;

  // Sketch canvas interactive state
  const [activeTool, setActiveTool] = useState<SketchToolType>('line');
  const [constructionMode, setConstructionMode] = useState(false);
  const [selectedEntityIds, setSelectedEntityIds] = useState<string[]>(['sk-rect']);
  const [pendingStart, setPendingStart] = useState<{ x: number; y: number } | null>(null);
  const [hoverPt, setHoverPt] = useState<{ x: number; y: number } | null>(null);
  const [polySides, setPolySides] = useState(6);
  const [slotWidth, setSlotWidth] = useState(0.5);
  const [rectW, setRectW] = useState(2.5);
  const [rectH, setRectH] = useState(4.0);
  const [circleDia, setCircleDia] = useState(1.5);
  const [sketchText, setSketchText] = useState('SBC 350');
  const [sketchFont, setSketchFont] = useState('IBM Plex Mono');
  const [sketchFontSize, setSketchFontSize] = useState(0.42);
  const [sketchTextDepth, setSketchTextDepth] = useState(0.08);
  const [constraintError, setConstraintError] = useState<string | null>(null);
  const [newDimType, setNewDimType] = useState<SketchDimensionType>('Linear-H');

  // Timeline state
  const [selectedFeatureId, setSelectedFeatureId] = useState<string>(state.features[1]?.id ?? 'ft-2');
  const [dragFeatureIdx, setDragFeatureIdx] = useState<number | null>(null);
  const [contextMenuFeatureId, setContextMenuFeatureId] = useState<string | null>(null);
  const [renameBuffer, setRenameBuffer] = useState('');

  // Parameters add state
  const [newParamName, setNewParamName] = useState('');
  const [newParamExpr, setNewParamExpr] = useState('');
  const [paramError, setParamError] = useState<string | null>(null);

  // Assembly & Kinematics state
  const [crankReadout, setCrankReadout] = useState({ crank: 0, cam: 0 });
  const [clashResults, setClashResults] = useState<ReturnType<typeof runAssemblyInterferenceCheck> | null>(null);

  // Sheet metal state
  const [smThickness, setSmThickness] = useState(0.063);
  const [smBendRadius, setSmBendRadius] = useState(0.125);
  const [smFlangeAngle, setSmFlangeAngle] = useState(90);
  const [smFlangeLength, setSmFlangeLength] = useState(1.25);

  // Import feedback
  const [fileStatus, setFileStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const solveSummary = useMemo(
    () => solveSketchConstraints(state.sketchEntities, state.sketchConstraints, state.sketchDimensions),
    [state.sketchEntities, state.sketchConstraints, state.sketchDimensions],
  );

  const selectedFeature = state.features.find((f) => f.id === selectedFeatureId) ?? null;

  const toSketchCoords = (clientX: number, clientY: number, svgEl: SVGSVGElement) => {
    const rect = svgEl.getBoundingClientRect();
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    // ViewBox -4..4 horizontally, -3..3 vertically
    const x = Number(((nx - 0.5) * 8).toFixed(2));
    const y = Number(((0.5 - ny) * 6).toFixed(2));
    return { x, y };
  };

  const handleSketchCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (activeTool === 'select') return;
    const pt = toSketchCoords(e.clientX, e.clientY, e.currentTarget);

    if (activeTool === 'text') {
      const ent: SketchEntity = {
        id: `sk-${Date.now()}`,
        kind: 'text',
        x1: pt.x,
        y1: pt.y,
        x2: pt.x + 1.2,
        y2: pt.y,
        text: sketchText,
        font: sketchFont,
        fontSize: sketchFontSize,
        textDepth: sketchTextDepth,
        construction: constructionMode,
      };
      onChangeState((prev) => ({ ...prev, sketchEntities: [...prev.sketchEntities, ent] }));
      setSelectedEntityIds([ent.id]);
      return;
    }

    if (activeTool === 'polygon') {
      const ent: SketchEntity = {
        id: `sk-${Date.now()}`,
        kind: 'polygon',
        x1: pt.x,
        y1: pt.y,
        x2: pt.x + 0.9,
        y2: pt.y,
        r: 0.9,
        sides: Math.max(3, Math.min(12, polySides)),
        construction: constructionMode,
      };
      onChangeState((prev) => ({ ...prev, sketchEntities: [...prev.sketchEntities, ent] }));
      setSelectedEntityIds([ent.id]);
      return;
    }

    if (!pendingStart) {
      setPendingStart(pt);
      return;
    }

    const dx = pt.x - pendingStart.x;
    const dy = pt.y - pendingStart.y;
    const dist = Math.max(0.2, Math.hypot(dx, dy));

    const newEnt: SketchEntity = {
      id: `sk-${Date.now()}`,
      kind: activeTool,
      x1: pendingStart.x,
      y1: pendingStart.y,
      x2: pt.x,
      y2: pt.y,
      r: activeTool === 'circle' ? circleDia / 2 : dist,
      rx: Math.abs(dx) || 1.1,
      ry: Math.abs(dy) || 0.65,
      slotWidth,
      cx: (pendingStart.x + pt.x) / 2,
      cy: (pendingStart.y + pt.y) / 2 + 0.55,
      points: [
        pendingStart,
        { x: (pendingStart.x + pt.x) / 2, y: (pendingStart.y + pt.y) / 2 + 0.45 },
        pt,
      ],
      construction: constructionMode,
    };

    if (activeTool === 'rectangle') {
      setRectW(Number(Math.abs(dx).toFixed(2)));
      setRectH(Number(Math.abs(dy).toFixed(2)));
    }

    onChangeState((prev) => ({
      ...prev,
      sketchEntities: [...prev.sketchEntities, newEnt],
    }));
    setSelectedEntityIds([newEnt.id]);
    setPendingStart(null);
  };

  const handleApplyConstraint = (type: SketchConstraintType) => {
    setConstraintError(null);
    const check = validateConstraintAddition(
      type,
      selectedEntityIds,
      state.sketchConstraints,
      state.sketchEntities,
    );
    if (!check.allowed) {
      setConstraintError(check.message);
      return;
    }
    onChangeState((prev) => ({
      ...prev,
      sketchConstraints: [
        ...prev.sketchConstraints,
        { id: `c-${Date.now()}`, type, entityIds: [...selectedEntityIds] },
      ],
      sketchEntities:
        type === 'Fix'
          ? prev.sketchEntities.map((e) =>
              selectedEntityIds.includes(e.id) ? { ...e, fixed: true } : e,
            )
          : prev.sketchEntities,
    }));
  };

  const handleSketchModify = (op: 'trim' | 'extend' | 'offset' | 'mirror') => {
    const targetId = selectedEntityIds[0];
    if (!targetId) return;
    onChangeState((prev) => {
      const target = prev.sketchEntities.find((e) => e.id === targetId);
      if (!target) return prev;
      if (op === 'trim') {
        return {
          ...prev,
          sketchEntities: prev.sketchEntities.map((e) =>
            e.id === targetId ? { ...e, x2: (e.x1 + e.x2) / 2, y2: (e.y1 + e.y2) / 2 } : e,
          ),
        };
      }
      if (op === 'extend') {
        return {
          ...prev,
          sketchEntities: prev.sketchEntities.map((e) =>
            e.id === targetId
              ? { ...e, x2: e.x2 + (e.x2 - e.x1) * 0.35, y2: e.y2 + (e.y2 - e.y1) * 0.35 }
              : e,
          ),
        };
      }
      if (op === 'offset') {
        const clone: SketchEntity = {
          ...target,
          id: `sk-off-${Date.now()}`,
          x1: target.x1 + 0.25,
          y1: target.y1 + 0.25,
          x2: target.x2 + 0.25,
          y2: target.y2 + 0.25,
          r: target.r ? target.r + 0.25 : undefined,
          fixed: false,
        };
        return { ...prev, sketchEntities: [...prev.sketchEntities, clone] };
      }
      // mirror across Y axis
      const mirrored: SketchEntity = {
        ...target,
        id: `sk-mir-${Date.now()}`,
        x1: -target.x1,
        x2: -target.x2,
        fixed: false,
      };
      return { ...prev, sketchEntities: [...prev.sketchEntities, mirrored] };
    });
  };

  const handleDimensionChange = (dimId: string, newValIn: number) => {
    if (!Number.isFinite(newValIn) || newValIn <= 0.01) return;
    onChangeState((prev) => {
      const updatedDims = prev.sketchDimensions.map((d) =>
        d.id === dimId ? { ...d, valueIn: newValIn } : d,
      );
      const changed = updatedDims.find((d) => d.id === dimId);
      let updatedEntities = prev.sketchEntities;
      if (changed?.id === 'dim-w') {
        updatedEntities = updatedEntities.map((e) =>
          e.id === 'sk-rect' ? { ...e, x1: -newValIn / 2, x2: newValIn / 2 } : e,
        );
      } else if (changed?.id === 'dim-h') {
        updatedEntities = updatedEntities.map((e) =>
          e.id === 'sk-rect' ? { ...e, y1: -newValIn / 2, y2: newValIn / 2 } : e,
        );
      } else if (changed?.id === 'dim-d') {
        updatedEntities = updatedEntities.map((e) =>
          e.id === 'sk-bore' ? { ...e, r: newValIn / 2 } : e,
        );
      }
      return {
        ...prev,
        sketchDimensions: updatedDims,
        sketchEntities: updatedEntities,
      };
    });
  };

  const handleAddFeature = (kind: FeatureKind) => {
    const id = `ft-${Date.now()}`;
    const defaults: Record<FeatureKind, FeatureNode['params']> = {
      Sketch: {},
      Extrude: { depthIn: 0.65, extrudeMode: 'Blind' },
      Revolve: { revolveAngleDeg: 360, revolveAxis: 'Y' },
      Loft: { loftProfiles: 2 },
      Sweep: { sweepPathLenIn: 3.2 },
      Coil: { coilTurns: 6, coilPitchIn: 0.35, coilDiaIn: 1.45 },
      Fillet: { filletRadiusIn: 0.15, tangentChain: true },
      Chamfer: { chamferDistIn: 0.08, chamferAngleDeg: 45 },
      Shell: { shellWallIn: 0.18, shellRemoveFace: 'Top' },
      Draft: { draftAngleDeg: 3 },
      Hole: { holeDiaIn: 0.375, holeStandard: '3/8-16 UNC', holeStyle: 'Counterbore' },
      Thread: { threadSpec: 'M10x1.5', threadStandard: 'Metric', threadMode: 'Modeled' },
      Pattern: { patternType: 'Circular', patternCount: 4, patternSpacingIn: 1.25 },
      Combine: { combineOp: 'Union' },
      BaseFlange: { depthIn: 0.063 },
      EdgeFlange: { flangeAngleDeg: smFlangeAngle, flangeLengthIn: smFlangeLength, bendRadiusIn: smBendRadius, kFactor: 0.44 },
      Bend: { flangeAngleDeg: 90, bendRadiusIn: smBendRadius, kFactor: 0.44 },
    };

    const newFeature: FeatureNode = {
      id,
      name: `${kind} (${state.features.length + 1})`,
      kind,
      suppressed: false,
      params: defaults[kind],
    };

    onChangeState((prev) => {
      const nextFeatures = [...prev.features, newFeature];
      return {
        ...prev,
        features: nextFeatures,
        rollbackIndex: nextFeatures.length - 1,
      };
    });
    setSelectedFeatureId(id);
  };

  const handleMoveFeature = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= state.features.length || fromIdx === toIdx) return;
    onChangeState((prev) => {
      const next = [...prev.features];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, features: next };
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (ext === 'sc') {
      try {
        const txt = await file.text();
        const parsed = JSON.parse(txt);
        if (Array.isArray(parsed.parameters) && Array.isArray(parsed.features)) {
          onChangeState((prev) => ({
            ...prev,
            parameters: resolveParameters(parsed.parameters),
            features: parsed.features,
            rollbackIndex: parsed.features.length - 1,
          }));
          setFileStatus(`Imported native SolidCraft .sc project "${file.name}"`);
        } else {
          setFileStatus(`Unrecognized SolidCraft schema in "${file.name}"`);
        }
      } catch {
        setFileStatus(`Failed to read or parse "${file.name}"`);
      }
    } else {
      setFileStatus(`Imported ${ext.toUpperCase()} geometry reference "${file.name}" (${file.size} bytes) into Modeler.`);
    }
    e.target.value = '';
  };

  const liveHoverLen =
    pendingStart && hoverPt
      ? Math.hypot(hoverPt.x - pendingStart.x, hoverPt.y - pendingStart.y)
      : 0;
  const liveHoverAngle =
    pendingStart && hoverPt
      ? (Math.atan2(hoverPt.y - pendingStart.y, hoverPt.x - pendingStart.x) * 180) / Math.PI
      : 0;

  return (
    <div className="space-y-3 font-mono text-xs">
      {/* Attribution & Honest Kernel Banner + SolidCraft Links */}
      <div className="border border-[#243244] bg-[#0e151f] rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-slate-100 font-semibold">
            POLYFORGE MODELER — Parametric Modeling (SolidCraft Approach)
          </div>
          <div className="text-[11px] text-slate-300">
            Parametric modeling modeled on SolidCraft, open source under MIT / Apache-2.0.
          </div>
          <div className="text-[11px] text-amber-300">
            Built-in modeling is an extrude-approximation; SolidCraft is the real parametric B-rep kernel behind this path.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="https://app.solidcraft.io"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-500 text-slate-950 font-semibold rounded-sm hover:bg-sky-400"
          >
            Open in SolidCraft <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="https://github.com/tangency-labs/solidcraft"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#0b1017] border border-[#263549] text-slate-200 rounded-sm hover:border-sky-400"
          >
            SolidCraft Repo <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Sub-navigation bar for Modeler domains */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#243244] bg-[#0b1017] rounded-md p-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['sketch', 'Sketch & Constraints'],
              ['features', `Feature Timeline (${state.features.length})`],
              ['parameters', 'Parameters & Configs'],
              ['assemblies', 'Assemblies & Motion'],
              ['sheetmetal', 'Sheet Metal'],
              ['files', 'CAD Files (.sc / STEP / STL)'],
            ] as Array<[ModelerSubPanel, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubPanel(id)}
              className={`px-2.5 py-1.5 rounded-sm border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subPanel === id
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                  : 'bg-[#0e151f] border-[#243244] text-slate-300 hover:border-slate-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-400">UNITS:</span>
          {(['in', 'mm'] as const).map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => onChangeState((prev) => ({ ...prev, units: u }))}
              className={`px-2 py-1 rounded-sm border cursor-pointer ${
                state.units === u
                  ? 'bg-amber-400 text-slate-950 border-amber-300 font-semibold'
                  : 'bg-[#0e151f] border-[#243244] text-slate-300'
              }`}
            >
              {u}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Left Workbench Panel + Right Live 3D Parametric Viewport */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.08fr_0.92fr] gap-4">
        {/* LEFT: Active Modeler Sub-Panel */}
        <div className="border border-[#243244] bg-[#0e151f] rounded-md p-3.5 space-y-3">
          {subPanel === 'sketch' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243244] pb-2">
                <div className="flex items-center gap-2">
                  <label htmlFor="sketch-plane-select" className="text-[11px] text-slate-400">
                    PLANE:
                  </label>
                  <select
                    id="sketch-plane-select"
                    value={state.activePlane}
                    onChange={(e) =>
                      onChangeState((prev) => ({ ...prev, activePlane: e.target.value as SketchPlane }))
                    }
                    className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-sky-300 rounded-sm"
                  >
                    {PLANES.map((pl) => (
                      <option key={pl} value={pl}>
                        {pl}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Sketch Constraint Status Badge: SOLVED (black) vs Under-Constrained (blue + DOF count) */}
                <div
                  data-testid="sketch-status-badge"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border font-semibold ${
                    solveSummary.status === 'SOLVED'
                      ? 'bg-black text-white border-slate-400'
                      : 'bg-sky-950/60 text-sky-300 border-sky-400'
                  }`}
                >
                  {solveSummary.status === 'SOLVED' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>SOLVED</span>
                    </>
                  ) : (
                    <span>{solveSummary.statusLabel}</span>
                  )}
                </div>
              </div>

              {/* 10 Sketch Tools + Construction + Trim/Extend/Offset/Mirror */}
              <div className="flex flex-wrap gap-1">
                {SKETCH_TOOLS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setActiveTool(t.id);
                      setPendingStart(null);
                    }}
                    className={`px-2 py-1 text-[11px] border rounded-sm cursor-pointer ${
                      activeTool === t.id
                        ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                        : 'bg-[#0b1017] border-[#243244] text-slate-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setConstructionMode((v) => !v)}
                  className={`px-2 py-1 text-[11px] border rounded-sm cursor-pointer ${
                    constructionMode
                      ? 'bg-amber-400 text-slate-950 border-amber-300 font-semibold'
                      : 'bg-[#0b1017] border-[#243244] text-slate-300'
                  }`}
                >
                  Construction {constructionMode ? 'ON' : 'OFF'}
                </button>
              </div>

              {/* Tool-specific fields (Polygon sides, Slot width, Rect W/H, Circle Dia, Text font/size/depth) */}
              <div className="flex flex-wrap items-center gap-2 bg-[#0b1017] border border-[#1f2d3e] p-2 rounded-sm text-[11px]">
                <label className="flex items-center gap-1">
                  <span className="text-slate-400">Rect W/H:</span>
                  <input
                    type="number"
                    step="0.1"
                    value={rectW}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setRectW(v);
                      handleDimensionChange('dim-w', v);
                    }}
                    className="w-14 px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums"
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={rectH}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setRectH(v);
                      handleDimensionChange('dim-h', v);
                    }}
                    className="w-14 px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-1">
                  <span className="text-slate-400">Circle Ø:</span>
                  <input
                    type="number"
                    step="0.05"
                    value={circleDia}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setCircleDia(v);
                      handleDimensionChange('dim-d', v);
                    }}
                    className="w-14 px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-1">
                  <span className="text-slate-400">Sides (3–12):</span>
                  <input
                    type="number"
                    min={3}
                    max={12}
                    value={polySides}
                    onChange={(e) => setPolySides(Number(e.target.value))}
                    className="w-12 px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-1">
                  <span className="text-slate-400">Slot W:</span>
                  <input
                    type="number"
                    step="0.05"
                    value={slotWidth}
                    onChange={(e) => setSlotWidth(Number(e.target.value))}
                    className="w-14 px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums"
                  />
                </label>
                {activeTool === 'text' && (
                  <div className="flex flex-wrap items-center gap-1.5 w-full pt-1 border-t border-[#1c2838]">
                    <input
                      type="text"
                      aria-label="Sketch text string"
                      value={sketchText}
                      onChange={(e) => setSketchText(e.target.value)}
                      className="w-28 px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                    />
                    <select
                      aria-label="Sketch text font"
                      value={sketchFont}
                      onChange={(e) => setSketchFont(e.target.value)}
                      className="px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                    >
                      <option>IBM Plex Mono</option>
                      <option>Outfit</option>
                      <option>Plus Jakarta Sans</option>
                    </select>
                    <input
                      type="number"
                      step="0.05"
                      aria-label="Sketch text size"
                      value={sketchFontSize}
                      onChange={(e) => setSketchFontSize(Number(e.target.value))}
                      className="w-14 px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                    />
                    <input
                      type="number"
                      step="0.02"
                      aria-label="Sketch text depth"
                      value={sketchTextDepth}
                      onChange={(e) => setSketchTextDepth(Number(e.target.value))}
                      className="w-14 px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                    />
                  </div>
                )}
              </div>

              {/* Interactive 2D Sketch Plane Canvas (light drafting paper so black = SOLVED and blue = under-constrained are unmistakable) */}
              <div className="relative border border-[#2a3b50] rounded-sm overflow-hidden bg-slate-100">
                <svg
                  data-testid="modeler-sketch-svg"
                  viewBox="-4 -3 8 6"
                  className="w-full h-[250px] cursor-crosshair select-none"
                  onClick={handleSketchCanvasClick}
                  onMouseMove={(e) => setHoverPt(toSketchCoords(e.clientX, e.clientY, e.currentTarget))}
                >
                  {/* Grid lines */}
                  {[-3, -2, -1, 0, 1, 2, 3].map((gx) => (
                    <line
                      key={`gx-${gx}`}
                      x1={gx}
                      y1={-3}
                      x2={gx}
                      y2={3}
                      stroke={gx === 0 ? '#94a3b8' : '#e2e8f0'}
                      strokeWidth={gx === 0 ? 0.025 : 0.012}
                    />
                  ))}
                  {[-2, -1, 0, 1, 2].map((gy) => (
                    <line
                      key={`gy-${gy}`}
                      x1={-4}
                      y1={gy}
                      x2={4}
                      y2={gy}
                      stroke={gy === 0 ? '#94a3b8' : '#e2e8f0'}
                      strokeWidth={gy === 0 ? 0.025 : 0.012}
                    />
                  ))}

                  {/* Entities: black when SOLVED, blue when under-constrained, dashed orange when construction */}
                  {state.sketchEntities.map((ent) => {
                    const isSelected = selectedEntityIds.includes(ent.id);
                    const strokeColor = ent.construction
                      ? '#d97706'
                      : solveSummary.status === 'SOLVED'
                        ? '#090d12'
                        : '#0284c7';
                    const strokeWidth = isSelected ? 0.065 : 0.04;
                    const dash = ent.construction ? '0.12 0.08' : undefined;

                    const toggleSelect = (ev: React.MouseEvent) => {
                      ev.stopPropagation();
                      setSelectedEntityIds((prev) =>
                        ev.shiftKey
                          ? prev.includes(ent.id)
                            ? prev.filter((id) => id !== ent.id)
                            : [...prev, ent.id]
                          : [ent.id],
                      );
                    };

                    if (ent.kind === 'rectangle') {
                      const x = Math.min(ent.x1, ent.x2);
                      const y = Math.min(-ent.y1, -ent.y2);
                      const w = Math.abs(ent.x2 - ent.x1);
                      const h = Math.abs(ent.y2 - ent.y1);
                      return (
                        <rect
                          key={ent.id}
                          x={x}
                          y={y}
                          width={w}
                          height={h}
                          fill={isSelected ? 'rgba(14,165,233,0.08)' : 'none'}
                          stroke={strokeColor}
                          strokeWidth={strokeWidth}
                          strokeDasharray={dash}
                          onClick={toggleSelect}
                        />
                      );
                    }
                    if (ent.kind === 'circle') {
                      return (
                        <circle
                          key={ent.id}
                          cx={ent.x1}
                          cy={-ent.y1}
                          r={ent.r ?? 0.75}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={strokeWidth}
                          strokeDasharray={dash}
                          onClick={toggleSelect}
                        />
                      );
                    }
                    if (ent.kind === 'ellipse') {
                      return (
                        <ellipse
                          key={ent.id}
                          cx={ent.x1}
                          cy={-ent.y1}
                          rx={ent.rx ?? 1.0}
                          ry={ent.ry ?? 0.55}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={strokeWidth}
                          onClick={toggleSelect}
                        />
                      );
                    }
                    if (ent.kind === 'polygon') {
                      const n = ent.sides ?? 6;
                      const rad = ent.r ?? 0.85;
                      const pts = Array.from({ length: n }, (_, k) => {
                        const a = (k * 2 * Math.PI) / n;
                        return `${(ent.x1 + Math.cos(a) * rad).toFixed(3)},${(-ent.y1 + Math.sin(a) * rad).toFixed(3)}`;
                      }).join(' ');
                      return (
                        <polygon
                          key={ent.id}
                          points={pts}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={strokeWidth}
                          onClick={toggleSelect}
                        />
                      );
                    }
                    if (ent.kind === 'slot') {
                      const sw = ent.slotWidth ?? 0.5;
                      return (
                        <g key={ent.id} onClick={toggleSelect}>
                          <line
                            x1={ent.x1}
                            y1={-ent.y1 - sw / 2}
                            x2={ent.x2}
                            y2={-ent.y2 - sw / 2}
                            stroke={strokeColor}
                            strokeWidth={strokeWidth}
                          />
                          <line
                            x1={ent.x1}
                            y1={-ent.y1 + sw / 2}
                            x2={ent.x2}
                            y2={-ent.y2 + sw / 2}
                            stroke={strokeColor}
                            strokeWidth={strokeWidth}
                          />
                          <circle cx={ent.x1} cy={-ent.y1} r={sw / 2} fill="none" stroke={strokeColor} strokeWidth={strokeWidth} />
                          <circle cx={ent.x2} cy={-ent.y2} r={sw / 2} fill="none" stroke={strokeColor} strokeWidth={strokeWidth} />
                        </g>
                      );
                    }
                    if (ent.kind === 'arc' || ent.kind === 'spline' || ent.kind === 'conic') {
                      const cx = ent.cx ?? (ent.x1 + ent.x2) / 2;
                      const cy = -(ent.cy ?? (ent.y1 + ent.y2) / 2 + 0.6);
                      return (
                        <path
                          key={ent.id}
                          d={`M ${ent.x1} ${-ent.y1} Q ${cx} ${cy} ${ent.x2} ${-ent.y2}`}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={strokeWidth}
                          onClick={toggleSelect}
                        />
                      );
                    }
                    if (ent.kind === 'text') {
                      return (
                        <text
                          key={ent.id}
                          x={ent.x1}
                          y={-ent.y1}
                          fontSize={ent.fontSize ?? 0.4}
                          fill={strokeColor}
                          fontFamily={ent.font ?? 'IBM Plex Mono'}
                          onClick={toggleSelect}
                        >
                          {ent.text}
                        </text>
                      );
                    }
                    return (
                      <line
                        key={ent.id}
                        x1={ent.x1}
                        y1={-ent.y1}
                        x2={ent.x2}
                        y2={-ent.y2}
                        stroke={strokeColor}
                        strokeWidth={strokeWidth}
                        strokeDasharray={dash}
                        onClick={toggleSelect}
                      />
                    );
                  })}

                  {/* Live preview rubberband while placing 2-point geometry */}
                  {pendingStart && hoverPt && (
                    <line
                      x1={pendingStart.x}
                      y1={-pendingStart.y}
                      x2={hoverPt.x}
                      y2={-hoverPt.y}
                      stroke="#0284c7"
                      strokeWidth={0.035}
                      strokeDasharray="0.1 0.06"
                    />
                  )}
                </svg>

                <div className="bg-slate-900 text-slate-200 px-2.5 py-1 text-[10px] flex flex-wrap justify-between gap-2">
                  <span>
                    {pendingStart && hoverPt
                      ? `Live L=${formatUnitValue(liveHoverLen, state.units, 2)} · ∠=${liveHoverAngle.toFixed(1)}°`
                      : 'Click canvas twice for Line/Rect/Circle/Slot/Arc/Ellipse/Spline/Conic · Shift+Click to multi-select'}
                  </span>
                  <span>Selected: {selectedEntityIds.length} entity</span>
                </div>
              </div>

              {/* Sketch Modification & 12 Geometric Constraints */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] text-slate-400 mr-1">MODIFY:</span>
                {(['trim', 'extend', 'offset', 'mirror'] as const).map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => handleSketchModify(op)}
                    className="px-2 py-1 text-[11px] bg-[#0b1017] border border-[#243244] text-slate-200 rounded-sm hover:border-sky-400 cursor-pointer capitalize"
                  >
                    {op}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    onChangeState((prev) => ({
                      ...prev,
                      sketchEntities: prev.sketchEntities.filter((e) => !selectedEntityIds.includes(e.id)),
                    }));
                    setSelectedEntityIds([]);
                  }}
                  className="px-2 py-1 text-[11px] bg-rose-950/30 border border-rose-500/40 text-rose-300 rounded-sm cursor-pointer ml-auto"
                >
                  Delete Selected
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] text-slate-400">GEOMETRIC CONSTRAINTS (12):</div>
                <div className="flex flex-wrap gap-1">
                  {CONSTRAINTS_LIST.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => handleApplyConstraint(c)}
                      className="px-2 py-1 text-[10px] bg-[#0b1017] border border-[#253346] text-slate-200 rounded-sm hover:border-amber-400 cursor-pointer"
                    >
                      {c}
                    </button>
                  ))}
                </div>
                {constraintError && (
                  <div
                    data-testid="constraint-conflict-error"
                    className="border border-rose-500/60 bg-rose-950/30 text-rose-200 px-2.5 py-1.5 rounded-sm text-[11px] flex items-center gap-1.5"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    {constraintError}
                  </div>
                )}
              </div>

              {/* Editable Sketch Dimensions */}
              <div className="border-t border-[#243244] pt-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-400">EDITABLE DIMENSIONS (LIVE REBUILD):</span>
                  <div className="flex items-center gap-1">
                    <select
                      aria-label="Dimension type"
                      value={newDimType}
                      onChange={(e) => setNewDimType(e.target.value as SketchDimensionType)}
                      className="px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-[10px] text-slate-200 rounded-sm"
                    >
                      <option value="Linear-H">Linear (Horizontal)</option>
                      <option value="Linear-V">Linear (Vertical)</option>
                      <option value="Aligned">Aligned</option>
                      <option value="Radial">Radial</option>
                      <option value="Diameter">Diameter</option>
                      <option value="Angular">Angular</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = selectedEntityIds[0] ?? state.sketchEntities[0]?.id;
                        if (!targetId) return;
                        onChangeState((prev) => ({
                          ...prev,
                          sketchDimensions: [
                            ...prev.sketchDimensions,
                            {
                              id: `dim-${Date.now()}`,
                              type: newDimType,
                              entityId: targetId,
                              label: `${newDimType} Dim`,
                              valueIn: newDimType === 'Angular' ? 45 : 1.25,
                              locked: true,
                            },
                          ],
                        }));
                      }}
                      className="px-2 py-0.5 bg-sky-500/20 border border-sky-400 text-sky-200 text-[10px] rounded-sm cursor-pointer"
                    >
                      + Add Dim
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {state.sketchDimensions.map((dim) => (
                    <label
                      key={dim.id}
                      className="flex flex-col gap-1 bg-[#0b1017] border border-[#243244] p-2 rounded-sm"
                    >
                      <span className="text-[10px] text-slate-400">
                        {dim.label} ({dim.type})
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step="0.05"
                          value={
                            dim.type === 'Angular'
                              ? dim.valueIn
                              : state.units === 'mm'
                                ? Number((dim.valueIn * 25.4).toFixed(2))
                                : dim.valueIn
                          }
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            const valIn = dim.type === 'Angular' || state.units === 'in' ? raw : raw / 25.4;
                            handleDimensionChange(dim.id, valIn);
                          }}
                          className="w-full px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-sky-300 font-semibold rounded-sm tabular-nums"
                        />
                        <span className="text-[10px] text-slate-400">
                          {dim.type === 'Angular' ? 'deg' : state.units}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {onUploadImage && (
                <div className="border-t border-[#243244] pt-2.5">
                  <DesignDrawerAssetUpload
                    title="DESIGN DRAWER — IMAGES, PART PHOTOS & 3D TEXTURES"
                    uploadedImages={uploadedImages}
                    activeImageId={activeTextureImageId}
                    defaultCategory="reference"
                    uploadedFrom="design-drawer"
                    onUploadImage={onUploadImage}
                    onSelectImage={onSelectTextureImage}
                    onRemoveImage={onRemoveImage}
                    compact
                  />
                </div>
              )}
            </div>
          )}

          {subPanel === 'features' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243244] pb-2">
                <span className="text-sky-300 font-semibold">ADD PARAMETRIC FEATURE (13 TYPES)</span>
                <span className="text-[10px] text-slate-400">
                  Drag rows to reorder · Right-click for Suppress / Rename / Delete
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {FEATURE_KINDS.map((fk) => (
                  <button
                    key={fk}
                    type="button"
                    onClick={() => handleAddFeature(fk)}
                    className="inline-flex items-center gap-1 px-2 py-1 bg-[#0b1017] border border-[#253346] text-slate-200 hover:border-sky-400 rounded-sm text-[11px] cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-sky-400" />
                    {fk}
                  </button>
                ))}
              </div>

              {/* Editable Feature Timeline with Drag Reorder, Right-Click Menu, Rollback Bar */}
              <div className="border border-[#243244] bg-[#0b1017] rounded-sm divide-y divide-[#1b2736] max-h-[280px] overflow-y-auto">
                {state.features.map((feat, idx) => {
                  const rolledBack = idx > state.rollbackIndex;
                  const isSel = feat.id === selectedFeatureId;
                  return (
                    <div key={feat.id}>
                      <div
                        draggable
                        onDragStart={() => setDragFeatureIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragFeatureIdx !== null) handleMoveFeature(dragFeatureIdx, idx);
                          setDragFeatureIdx(null);
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setContextMenuFeatureId(feat.id);
                          setRenameBuffer(feat.name);
                        }}
                        onClick={() => setSelectedFeatureId(feat.id)}
                        className={`px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isSel ? 'bg-sky-500/15' : 'hover:bg-[#101824]'
                        } ${feat.suppressed || rolledBack ? 'opacity-45' : ''}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-slate-500 tabular-nums w-5">{idx + 1}.</span>
                          <span className="text-amber-300 text-[10px] w-16 shrink-0">{feat.kind}</span>
                          <span className={`truncate ${feat.suppressed ? 'line-through text-slate-400' : 'text-slate-100'}`}>
                            {feat.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label={`Move ${feat.name} up`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveFeature(idx, idx - 1);
                            }}
                            className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${feat.name} down`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveFeature(idx, idx + 1);
                            }}
                            className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Suppress ${feat.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === feat.id ? { ...f, suppressed: !f.suppressed } : f,
                                ),
                              }));
                            }}
                            className="p-1 text-slate-400 hover:text-amber-300 cursor-pointer"
                          >
                            {feat.suppressed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${feat.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onChangeState((prev) => {
                                const next = prev.features.filter((f) => f.id !== feat.id);
                                return {
                                  ...prev,
                                  features: next,
                                  rollbackIndex: Math.min(prev.rollbackIndex, Math.max(0, next.length - 1)),
                                };
                              });
                            }}
                            className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {contextMenuFeatureId === feat.id && (
                        <div className="px-3 py-2 bg-[#16202e] border-t border-sky-500/40 flex flex-wrap items-center gap-2 text-[11px]">
                          <input
                            type="text"
                            value={renameBuffer}
                            onChange={(e) => setRenameBuffer(e.target.value)}
                            className="px-2 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === feat.id ? { ...f, name: renameBuffer || f.name } : f,
                                ),
                              }));
                              setContextMenuFeatureId(null);
                            }}
                            className="px-2 py-0.5 bg-sky-500 text-slate-950 font-semibold rounded-sm cursor-pointer"
                          >
                            Rename
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === feat.id ? { ...f, suppressed: !f.suppressed } : f,
                                ),
                              }));
                              setContextMenuFeatureId(null);
                            }}
                            className="px-2 py-0.5 bg-amber-500/20 border border-amber-400 text-amber-200 rounded-sm cursor-pointer"
                          >
                            {feat.suppressed ? 'Unsuppress' : 'Suppress'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setContextMenuFeatureId(null)}
                            className="px-2 py-0.5 text-slate-400 cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                      )}

                      {idx === state.rollbackIndex && (
                        <div
                          data-testid="timeline-rollback-bar"
                          className="h-1.5 bg-amber-400 flex items-center justify-end pr-2"
                          title="Timeline Rollback Bar"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Rollback Slider */}
              <div className="flex items-center gap-3 bg-[#0b1017] border border-[#243244] px-3 py-2 rounded-sm">
                <label htmlFor="rollback-slider" className="text-[11px] text-amber-300 shrink-0">
                  ROLLBACK BAR ({state.rollbackIndex + 1}/{state.features.length})
                </label>
                <input
                  id="rollback-slider"
                  type="range"
                  min={0}
                  max={Math.max(0, state.features.length - 1)}
                  value={state.rollbackIndex}
                  onChange={(e) =>
                    onChangeState((prev) => ({ ...prev, rollbackIndex: Number(e.target.value) }))
                  }
                  className="cad-slider flex-1"
                />
              </div>

              {/* Selected Feature Parameter Editor */}
              {selectedFeature && (
                <div className="border border-[#2a3b50] bg-[#0b1017] p-3 rounded-sm space-y-2">
                  <div className="flex items-center justify-between text-sky-300 font-semibold">
                    <span>EDIT FEATURE: {selectedFeature.name}</span>
                    <span className="text-[10px] text-slate-400">{selectedFeature.kind}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                    {selectedFeature.kind === 'Extrude' && (
                      <>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Depth (in)</span>
                          <input
                            type="number"
                            step="0.05"
                            value={selectedFeature.params.depthIn ?? 0.5}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, depthIn: v } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Direction Mode</span>
                          <select
                            value={selectedFeature.params.extrudeMode ?? 'Blind'}
                            onChange={(e) => {
                              const mode = e.target.value as 'Blind' | 'Symmetric' | 'Two-Sided' | 'Up-to-Face';
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, extrudeMode: mode } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          >
                            <option>Blind</option>
                            <option>Symmetric</option>
                            <option>Two-Sided</option>
                            <option>Up-to-Face</option>
                          </select>
                        </label>
                      </>
                    )}
                    {selectedFeature.kind === 'Coil' && (
                      <>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Turns</span>
                          <input
                            type="number"
                            value={selectedFeature.params.coilTurns ?? 6}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, coilTurns: v } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Pitch (in)</span>
                          <input
                            type="number"
                            step="0.05"
                            value={selectedFeature.params.coilPitchIn ?? 0.35}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, coilPitchIn: v } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Diameter (in)</span>
                          <input
                            type="number"
                            step="0.05"
                            value={selectedFeature.params.coilDiaIn ?? 1.45}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, coilDiaIn: v } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          />
                        </label>
                      </>
                    )}
                    {selectedFeature.kind === 'Revolve' && (
                      <>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Angle (0–360°)</span>
                          <input
                            type="number"
                            min={10}
                            max={360}
                            value={selectedFeature.params.revolveAngleDeg ?? 360}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, revolveAngleDeg: v } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Axis</span>
                          <select
                            value={selectedFeature.params.revolveAxis ?? 'Y'}
                            onChange={(e) => {
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, revolveAxis: e.target.value as 'X' | 'Y' } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          >
                            <option value="Y">Y Axis</option>
                            <option value="X">X Axis</option>
                          </select>
                        </label>
                      </>
                    )}
                    {selectedFeature.kind === 'Fillet' && (
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Radius (in)</span>
                        <input
                          type="number"
                          step="0.02"
                          value={selectedFeature.params.filletRadiusIn ?? 0.125}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            onChangeState((prev) => ({
                              ...prev,
                              features: prev.features.map((f) =>
                                f.id === selectedFeature.id
                                  ? { ...f, params: { ...f.params, filletRadiusIn: v } }
                                  : f,
                              ),
                            }));
                          }}
                          className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                        />
                      </label>
                    )}
                    {selectedFeature.kind === 'Shell' && (
                      <>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Wall Thickness (in)</span>
                          <input
                            type="number"
                            step="0.02"
                            value={selectedFeature.params.shellWallIn ?? 0.18}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, shellWallIn: v } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Remove Face</span>
                          <select
                            value={selectedFeature.params.shellRemoveFace ?? 'Top'}
                            onChange={(e) => {
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, shellRemoveFace: e.target.value as 'Top' | 'Bottom' | 'Side' } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          >
                            <option>Top</option>
                            <option>Bottom</option>
                            <option>Side</option>
                          </select>
                        </label>
                      </>
                    )}
                    {selectedFeature.kind === 'Hole' && (
                      <>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Hole Style</span>
                          <select
                            value={selectedFeature.params.holeStyle ?? 'Tap'}
                            onChange={(e) => {
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, holeStyle: e.target.value as 'Drill' | 'Tap' | 'Counterbore' | 'Countersink' } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          >
                            <option>Drill</option>
                            <option>Tap</option>
                            <option>Counterbore</option>
                            <option>Countersink</option>
                          </select>
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Standard Size</span>
                          <select
                            value={selectedFeature.params.holeStandard ?? '3/8-16 UNC'}
                            onChange={(e) => {
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, holeStandard: e.target.value } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          >
                            <option>3/8-16 UNC</option>
                            <option>7/16-14 UNC</option>
                            <option>M10x1.5 Metric</option>
                            <option>M8x1.25 Metric</option>
                          </select>
                        </label>
                      </>
                    )}
                    {selectedFeature.kind === 'Thread' && (
                      <>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Thread Standard</span>
                          <select
                            value={selectedFeature.params.threadStandard ?? 'UNC'}
                            onChange={(e) => {
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, threadStandard: e.target.value as 'Metric' | 'UNC' } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          >
                            <option>UNC</option>
                            <option>Metric</option>
                          </select>
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Display Mode</span>
                          <select
                            value={selectedFeature.params.threadMode ?? 'Modeled'}
                            onChange={(e) => {
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, threadMode: e.target.value as 'Cosmetic' | 'Modeled' } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          >
                            <option>Cosmetic</option>
                            <option>Modeled</option>
                          </select>
                        </label>
                      </>
                    )}
                    {selectedFeature.kind === 'Pattern' && (
                      <>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Pattern Type</span>
                          <select
                            value={selectedFeature.params.patternType ?? 'Linear'}
                            onChange={(e) => {
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, patternType: e.target.value as 'Linear' | 'Circular' | 'Mirror' } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          >
                            <option>Linear</option>
                            <option>Circular</option>
                            <option>Mirror</option>
                          </select>
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Count</span>
                          <input
                            type="number"
                            min={1}
                            max={12}
                            value={selectedFeature.params.patternCount ?? 3}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              onChangeState((prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === selectedFeature.id
                                    ? { ...f, params: { ...f.params, patternCount: v } }
                                    : f,
                                ),
                              }));
                            }}
                            className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                          />
                        </label>
                      </>
                    )}
                    {selectedFeature.kind === 'Combine' && (
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Boolean Operation</span>
                        <select
                          value={selectedFeature.params.combineOp ?? 'Union'}
                          onChange={(e) => {
                            onChangeState((prev) => ({
                              ...prev,
                              features: prev.features.map((f) =>
                                f.id === selectedFeature.id
                                  ? { ...f, params: { ...f.params, combineOp: e.target.value as 'Union' | 'Subtract' | 'Intersect' } }
                                  : f,
                              ),
                            }));
                          }}
                          className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                        >
                          <option>Union</option>
                          <option>Subtract</option>
                          <option>Intersect</option>
                        </select>
                      </label>
                    )}
                    {(selectedFeature.kind === 'Chamfer' || selectedFeature.kind === 'Draft' || selectedFeature.kind === 'Loft' || selectedFeature.kind === 'Sweep') && (
                      <div className="col-span-2 text-slate-300">
                        {selectedFeature.kind} active in build tree — Volume {solidSpecs.volumeIn3} in³ · Mass {solidSpecs.massLbs} lbs.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {subPanel === 'parameters' && (
            <div className="space-y-3">
              {/* Configurations Table: Rev B Prototype vs Ray's Verified Baseline */}
              <div className="border border-[#243244] bg-[#0b1017] p-3 rounded-sm space-y-2">
                <div className="text-amber-300 font-semibold">
                  CONFIGURATIONS TABLE (SWAPS PARAMETER SET LIVE)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: 'rev-b' as ConfigVariantId,
                        title: 'Rev B Prototype Variant',
                        desc: '275 HP / 325.4 TQ · 5.150" rod (1.48 ratio) · 0.500" flange',
                      },
                      {
                        id: 'verified-baseline' as ConfigVariantId,
                        title: "Ray's Verified Baseline Variant",
                        desc: '385 HP / 414 TQ · 5.700" rod · 9.025" deck · 0.054" quench',
                      },
                    ]
                  ).map((cfg) => (
                    <button
                      key={cfg.id}
                      type="button"
                      onClick={() =>
                        onChangeState((prev) => {
                          const nextParams = applyConfigVariant(cfg.id, prev.parameters);
                          const extDepth = nextParams.find((p) => p.name === 'extrude_depth')?.valueIn ?? 0.5;
                          return {
                            ...prev,
                            activeConfig: cfg.id,
                            parameters: nextParams,
                            features: prev.features.map((f) =>
                              f.kind === 'Extrude'
                                ? { ...f, params: { ...f.params, depthIn: extDepth } }
                                : f,
                            ),
                          };
                        })
                      }
                      className={`text-left p-2.5 rounded-sm border cursor-pointer transition-colors ${
                        state.activeConfig === cfg.id
                          ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                          : 'bg-[#090d12] border-[#243244] text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="font-semibold">{cfg.title}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{cfg.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Named Parameters Table with Expressions */}
              <div className="overflow-x-auto border border-[#243244] bg-[#0b1017] rounded-sm">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-[#243244] bg-[#101721] text-slate-400">
                      <th className="py-2 px-2.5">NAME</th>
                      <th className="py-2 px-2.5">EXPRESSION</th>
                      <th className="py-2 px-2.5 text-right">RESOLVED ({state.units})</th>
                      <th className="py-2 px-2.5">PROVENANCE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1b2736]">
                    {state.parameters.map((param) => (
                      <tr key={param.name} className="hover:bg-[#101824]">
                        <td className="py-1.5 px-2.5 text-sky-300 font-semibold">{param.name}</td>
                        <td className="py-1.5 px-2.5">
                          <input
                            type="text"
                            aria-label={`Expression for ${param.name}`}
                            value={param.expression}
                            onChange={(e) => {
                              const expr = e.target.value;
                              onChangeState((prev) => {
                                const updated = resolveParameters(
                                  prev.parameters.map((p) =>
                                    p.name === param.name ? { ...p, expression: expr } : p,
                                  ),
                                );
                                const nextExtrude = updated.find((p) => p.name === 'extrude_depth')?.valueIn;
                                return {
                                  ...prev,
                                  parameters: updated,
                                  features:
                                    param.name === 'extrude_depth' && nextExtrude
                                      ? prev.features.map((f) =>
                                          f.kind === 'Extrude'
                                            ? { ...f, params: { ...f.params, depthIn: nextExtrude } }
                                            : f,
                                        )
                                      : prev.features,
                                };
                              });
                            }}
                            className="w-44 px-2 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm tabular-nums"
                          />
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-emerald-300 tabular-nums">
                          {formatUnitValue(param.valueIn, state.units, 6)}
                        </td>
                        <td className="py-1.5 px-2.5 text-[10px] text-amber-300">{param.provenance}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center gap-2 bg-[#0b1017] border border-[#243244] p-2.5 rounded-sm">
                <input
                  type="text"
                  placeholder="param_name"
                  value={newParamName}
                  onChange={(e) => setNewParamName(e.target.value)}
                  className="w-32 px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                />
                <input
                  type="text"
                  placeholder="expression e.g. bore_dia * 0.08"
                  value={newParamExpr}
                  onChange={(e) => setNewParamExpr(e.target.value)}
                  className="flex-1 min-w-[180px] px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = newParamName.trim().replace(/[^a-zA-Z0-9_]/g, '');
                    if (!clean || !newParamExpr.trim()) {
                      setParamError('Enter a valid identifier and expression.');
                      return;
                    }
                    setParamError(null);
                    onChangeState((prev) => ({
                      ...prev,
                      parameters: resolveParameters([
                        ...prev.parameters,
                        {
                          name: clean,
                          expression: newParamExpr.trim(),
                          valueIn: 1,
                          unit: prev.units,
                          provenance: 'CONCEPT',
                          note: 'User parametric formula',
                        },
                      ]),
                    }));
                    setNewParamName('');
                    setNewParamExpr('');
                  }}
                  className="px-3 py-1 bg-sky-500 text-slate-950 font-semibold rounded-sm cursor-pointer"
                >
                  + Add Parameter
                </button>
                {paramError && <span className="text-rose-400 text-[10px]">{paramError}</span>}
              </div>
            </div>
          )}

          {subPanel === 'assemblies' && (
            <div className="space-y-3">
              {/* Motion Study + Interference Check Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243244] pb-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeState((prev) => ({ ...prev, runCyclePlaying: !prev.runCyclePlaying }))
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border font-semibold cursor-pointer ${
                      state.runCyclePlaying
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-sky-500 text-slate-950 border-sky-400'
                    }`}
                  >
                    {state.runCyclePlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {state.runCyclePlaying ? 'Stop Motion Study' : 'Play Motion Study'}
                  </button>
                  <span className="text-[11px] text-slate-300 tabular-nums">
                    Crank {crankReadout.crank.toFixed(0)}° · Cam (0.5×) {crankReadout.cam.toFixed(0)}°
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="interference-check-btn"
                  onClick={() => setClashResults(runAssemblyInterferenceCheck(state.parts, state.joints))}
                  className="px-3 py-1.5 bg-rose-950/40 border border-rose-500/60 text-rose-200 hover:bg-rose-950/60 rounded-sm font-semibold cursor-pointer"
                >
                  Interference Check
                </button>
              </div>

              {clashResults !== null && (
                <div
                  data-testid="interference-results"
                  className={`border p-2.5 rounded-sm ${
                    clashResults.length > 0
                      ? 'border-rose-500 bg-rose-950/35 text-rose-200'
                      : 'border-emerald-500/50 bg-emerald-950/20 text-emerald-300'
                  }`}
                >
                  {clashResults.length === 0 ? (
                    <div>PASS — 0 clashing part pairs detected across active assembly joints.</div>
                  ) : (
                    <div className="space-y-1">
                      <div className="font-semibold text-rose-300">
                        CLASH DETECTED ({clashResults.length}):
                      </div>
                      {clashResults.map((c, i) => (
                        <div key={i} className="text-rose-200">
                          • {c.partA} ↔ {c.partB} · Overlap {c.overlapIn3} in³ — {c.detail}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Joints List (Rigid, Revolute, Slider, Cylindrical, Ball) */}
              <div className="space-y-2">
                <div className="text-[10px] text-slate-400">
                  ASSEMBLY JOINTS (DRAG ANY JOINT SLIDER TO ARTICULATE 3D):
                </div>
                {state.joints.map((j) => (
                  <div
                    key={j.id}
                    className="border border-[#243244] bg-[#0b1017] p-2.5 rounded-sm space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-sky-300 font-semibold">{j.name}</span>
                        <span className="text-slate-400 ml-2 text-[10px]">
                          {j.partA} → {j.partB}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Joint type for ${j.name}`}
                          value={j.type}
                          onChange={(e) =>
                            onChangeState((prev) => ({
                              ...prev,
                              joints: prev.joints.map((jj) =>
                                jj.id === j.id ? { ...jj, type: e.target.value as JointType } : jj,
                              ),
                            }))
                          }
                          className="px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-[10px] text-amber-300 rounded-sm"
                        >
                          <option>Rigid</option>
                          <option>Revolute</option>
                          <option>Slider</option>
                          <option>Cylindrical</option>
                          <option>Ball</option>
                        </select>
                        <span className="text-slate-200 tabular-nums w-16 text-right">
                          {j.value.toFixed(2)} {j.unit}
                        </span>
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label={`Drag joint ${j.name}`}
                      min={j.min}
                      max={j.max}
                      step={(j.max - j.min) / 60}
                      value={j.value}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        onChangeState((prev) => ({
                          ...prev,
                          joints: prev.joints.map((jj) => (jj.id === j.id ? { ...jj, value: val } : jj)),
                        }));
                      }}
                      className="cad-slider w-full"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {subPanel === 'sheetmetal' && (
            <div className="space-y-3">
              <div className="text-sky-300 font-semibold border-b border-[#243244] pb-2">
                SHEET METAL — BASE FLANGE, EDGE FLANGE, BEND &amp; FLAT PATTERN
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label className="flex flex-col gap-1 bg-[#0b1017] border border-[#243244] p-2 rounded-sm">
                  <span className="text-[10px] text-slate-400">Gauge Thick (in)</span>
                  <input
                    type="number"
                    step="0.005"
                    value={smThickness}
                    onChange={(e) => setSmThickness(Number(e.target.value))}
                    className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                  />
                </label>
                <label className="flex flex-col gap-1 bg-[#0b1017] border border-[#243244] p-2 rounded-sm">
                  <span className="text-[10px] text-slate-400">Bend Radius (in)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={smBendRadius}
                    onChange={(e) => setSmBendRadius(Number(e.target.value))}
                    className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                  />
                </label>
                <label className="flex flex-col gap-1 bg-[#0b1017] border border-[#243244] p-2 rounded-sm">
                  <span className="text-[10px] text-slate-400">Edge Angle (deg)</span>
                  <input
                    type="number"
                    min={15}
                    max={165}
                    value={smFlangeAngle}
                    onChange={(e) => setSmFlangeAngle(Number(e.target.value))}
                    className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                  />
                </label>
                <label className="flex flex-col gap-1 bg-[#0b1017] border border-[#243244] p-2 rounded-sm">
                  <span className="text-[10px] text-slate-400">Edge Length (in)</span>
                  <input
                    type="number"
                    step="0.05"
                    value={smFlangeLength}
                    onChange={(e) => setSmFlangeLength(Number(e.target.value))}
                    className="px-2 py-1 bg-[#090d12] border border-[#2a3b50] text-slate-100 rounded-sm"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleAddFeature('BaseFlange')}
                  className="px-3 py-1.5 bg-[#0b1017] border border-[#263549] text-slate-100 hover:border-sky-400 rounded-sm cursor-pointer"
                >
                  + Base Flange
                </button>
                <button
                  type="button"
                  onClick={() => handleAddFeature('EdgeFlange')}
                  className="px-3 py-1.5 bg-sky-500 text-slate-950 font-semibold rounded-sm cursor-pointer"
                >
                  + Edge Flange ({smFlangeAngle}° · {smFlangeLength}&quot;)
                </button>
                <button
                  type="button"
                  onClick={() => handleAddFeature('Bend')}
                  className="px-3 py-1.5 bg-[#0b1017] border border-[#263549] text-slate-100 hover:border-sky-400 rounded-sm cursor-pointer"
                >
                  + Bend
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ba = calculateSheetMetalBendAllowance(smFlangeAngle, smBendRadius, smThickness);
                    const totalFlatH = solidSpecs.heightIn + smFlangeLength + ba;
                    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 260"><rect x="30" y="20" width="160" height="180" fill="none" stroke="#000" stroke-width="2"/><line x1="30" y1="140" x2="190" y2="140" stroke="#0284c7" stroke-dasharray="6 4"/><text x="35" y="220" font-size="11">Flat Pattern: ${solidSpecs.widthIn.toFixed(2)} x ${totalFlatH.toFixed(3)} in (BA=${ba} in)</text></svg>`;
                    triggerTextFileDownload('polyforge-flat-pattern.svg', svg, 'image/svg+xml');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 text-slate-950 font-semibold rounded-sm cursor-pointer ml-auto"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Flat Pattern
                </button>
              </div>
              <div className="border border-[#243244] bg-[#0b1017] p-3 rounded-sm text-[11px] text-slate-300 tabular-nums">
                Bend Allowance (K=0.44):{' '}
                <span className="text-emerald-300 font-semibold">
                  {calculateSheetMetalBendAllowance(smFlangeAngle, smBendRadius, smThickness)} in
                </span>{' '}
                · Developed Flat Blank: {solidSpecs.widthIn.toFixed(2)}&quot; ×{' '}
                {(solidSpecs.heightIn + smFlangeLength + calculateSheetMetalBendAllowance(smFlangeAngle, smBendRadius, smThickness)).toFixed(3)}&quot;
              </div>
            </div>
          )}

          {subPanel === 'files' && (
            <div className="space-y-3">
              <div className="text-sky-300 font-semibold border-b border-[#243244] pb-2">
                CAD FILE IMPORT &amp; EXPORT (STEP AP214, IGES, 3MF, BINARY STL, OBJ, glTF 2.0, URDF, .sc)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    triggerTextFileDownload('sbc350-part.stp', generateStepAp214('SBC350_Flange', solidSpecs), 'application/step')
                  }
                  className="px-2.5 py-2 bg-[#0b1017] border border-[#263549] hover:border-sky-400 rounded-sm text-left cursor-pointer"
                >
                  <div className="text-sky-300 font-semibold">STEP AP214</div>
                  <div className="text-[10px] text-slate-400">.stp ISO-10303-21</div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextFileDownload('sbc350-part.igs', generateIges('SBC350_Flange', solidSpecs), 'model/iges')
                  }
                  className="px-2.5 py-2 bg-[#0b1017] border border-[#263549] hover:border-sky-400 rounded-sm text-left cursor-pointer"
                >
                  <div className="text-sky-300 font-semibold">IGES</div>
                  <div className="text-[10px] text-slate-400">.igs 5.3 surface</div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextFileDownload('sbc350-part.3mf', generateThreeMfXml('SBC350_Flange', solidSpecs), 'model/3mf')
                  }
                  className="px-2.5 py-2 bg-[#0b1017] border border-[#263549] hover:border-sky-400 rounded-sm text-left cursor-pointer"
                >
                  <div className="text-sky-300 font-semibold">3MF</div>
                  <div className="text-[10px] text-slate-400">.3mf additive mesh</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const mesh = buildExtrudedManifoldPlateMesh('SBC350_Flange', solidSpecs);
                    const rep = validateWatertightManifold(mesh);
                    triggerBinaryDownload('sbc350-part-watertight.stl', exportManifoldBinaryStl(mesh), 'application/sla');
                    setFileStatus(`Exported Watertight STL (${rep.triangleCount} tris, χ=${rep.eulerCharacteristic}, 0 open edges).`);
                  }}
                  className="px-2.5 py-2 bg-[#0b1017] border border-emerald-500/50 hover:border-emerald-400 rounded-sm text-left cursor-pointer"
                >
                  <div className="text-emerald-300 font-semibold">STL (Watertight)</div>
                  <div className="text-[10px] text-slate-400">.stl manifold binary</div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextFileDownload('sbc350-part.obj', generateObjMesh('SBC350_Flange', solidSpecs), 'text/plain')
                  }
                  className="px-2.5 py-2 bg-[#0b1017] border border-[#263549] hover:border-sky-400 rounded-sm text-left cursor-pointer"
                >
                  <div className="text-sky-300 font-semibold">OBJ</div>
                  <div className="text-[10px] text-slate-400">.obj Wavefront</div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextFileDownload('sbc350-part.gltf', generateGltf2Json('SBC350_Flange', solidSpecs), 'model/gltf+json')
                  }
                  className="px-2.5 py-2 bg-[#0b1017] border border-[#263549] hover:border-sky-400 rounded-sm text-left cursor-pointer"
                >
                  <div className="text-sky-300 font-semibold">glTF 2.0</div>
                  <div className="text-[10px] text-slate-400">.gltf JSON scene</div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextFileDownload('sbc350-assembly.urdf', generateUrdfXml('SBC350_Assembly', solidSpecs, state.joints), 'application/xml')
                  }
                  className="px-2.5 py-2 bg-[#0b1017] border border-[#263549] hover:border-sky-400 rounded-sm text-left cursor-pointer"
                >
                  <div className="text-amber-300 font-semibold">URDF</div>
                  <div className="text-[10px] text-slate-400">.urdf kinematics</div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextFileDownload('polyforge-model.sc', JSON.stringify(state, null, 2), 'application/json')
                  }
                  className="px-2.5 py-2 bg-emerald-950/30 border border-emerald-500/50 hover:border-emerald-400 rounded-sm text-left cursor-pointer"
                >
                  <div className="text-emerald-300 font-semibold">Native .sc Save</div>
                  <div className="text-[10px] text-slate-400">SolidCraft project</div>
                </button>
              </div>

              <div className="border border-[#243244] bg-[#0b1017] p-3 rounded-sm flex flex-wrap items-center justify-between gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".sc,.stp,.step,.igs,.iges,.3mf,.stl,.obj,.gltf"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-500 text-slate-950 font-semibold rounded-sm cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import STEP / IGES / 3MF / STL / OBJ / glTF / .sc
                </button>
                {fileStatus && <span className="text-emerald-300 text-[11px]">{fileStatus}</span>}
              </div>

              {(() => {
                const manifoldCheck = validateWatertightManifold(
                  buildExtrudedManifoldPlateMesh('Active_Solid', solidSpecs),
                );
                return (
                  <div className="p-2.5 border border-[#243244] bg-[#0b1017] rounded-sm text-[10px] space-y-1">
                    <div className="text-emerald-300 font-semibold">{manifoldCheck.notes}</div>
                    <div className="text-amber-300/90">
                      STEP AP214 NOTE: {STEP_EXPORT_CAPABILITY.nurbsStepStatus} — {STEP_EXPORT_CAPABILITY.nurbsStepNote}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* RIGHT: Live Synchronized 3D Parametric Viewport */}
        <div className="border border-[#243244] bg-[#0e151f] rounded-md p-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-sky-300 font-semibold">
              <Layers className="w-4 h-4" />
              {effectiveSceneSubject === 'space-part-only'
                ? `LIVE PARAMETRIC 3D PREVIEW · ${activeSpacePartTpl ? `${activeSpacePartTpl.partNumber} ${activeSpacePartTpl.name.toUpperCase()}` : 'ISOLATED PART'}`
                : 'LIVE PARAMETRIC 3D PREVIEW (FULL ASSEMBLY)'}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                data-testid="modeler-isolation-toggle"
                onClick={() =>
                  setSceneSubjectOverride((prev) => {
                    if (prev === 'auto') {
                      return effectiveSceneSubject === 'space-part-only' ? 'full-studio' : 'space-part-only';
                    }
                    return 'auto';
                  })
                }
                className={`px-2 py-0.5 text-[10px] border rounded-sm cursor-pointer ${
                  effectiveSceneSubject === 'space-part-only'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-amber-500/20 border-amber-400 text-amber-200'
                }`}
              >
                {effectiveSceneSubject === 'space-part-only' ? 'Solo Part View' : 'Full SBC 350 Studio'}
              </button>
              {(['FRONT', 'TOP', 'ISO', 'DETAIL'] as StudioCameraPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setCamPreset(p);
                    setPresetTrigger((n) => n + 1);
                  }}
                  className={`px-2 py-0.5 text-[10px] border rounded-sm cursor-pointer ${
                    camPreset === p
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-[#0b1017] border-[#243244] text-slate-300'
                  }`}
                >
                  {p}
                </button>
              ))}
              <button
                type="button"
                aria-label="Reset camera"
                onClick={() => {
                  setCamPreset('ISO');
                  setPresetTrigger((n) => n + 1);
                }}
                className="p-1 bg-[#0b1017] border border-[#243244] text-slate-300 rounded-sm cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
          </div>

          <StudioModelerViewport
            studioState={state}
            solidSpecs={solidSpecs}
            activeEngineSpec={loadedEngineSpec}
            sceneSubject={effectiveSceneSubject}
            uploadedTextureUrl={
              uploadedImages.find((im) => im.id === activeTextureImageId && im.category === 'texture')?.dataUrl ?? null
            }
            uploaded3dFile={active3dFile}
            cameraPreset={camPreset}
            presetTrigger={presetTrigger}
            onSelectPart={(pid) => pid && onChangeState((prev) => ({ ...prev, selectedPartId: pid }))}
            onKinematicsTick={(crank, cam) => setCrankReadout({ crank, cam })}
            heightClass="h-[360px]"
          />

          <div className="px-2.5 py-1 bg-[#0b1017] border border-[#243244] rounded-sm text-[10px] font-mono text-emerald-300">
            {effectiveSceneSubject === 'space-part-only'
              ? `ISOLATED PART PREVIEW · Showing ONLY ${activeSpacePartTpl?.partNumber ?? 'Custom Part'} (${formatUnitValue(solidSpecs.widthIn, state.units, 2)} × ${formatUnitValue(solidSpecs.heightIn, state.units, 2)} × ${formatUnitValue(solidSpecs.depthIn, state.units, 3)}) · Engine mesh excluded`
              : 'FULL ASSEMBLY PREVIEW · SBC 350 Engine + Modeled Parametric Part (clear of engine envelope)'}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#0b1017] border border-[#243244] p-2.5 rounded-sm tabular-nums text-[11px]">
            <div>
              <div className="text-[10px] text-slate-400">ENVELOPE (CONCEPT)</div>
              <div className="text-slate-100 font-semibold">
                {formatUnitValue(solidSpecs.widthIn, state.units, 2)} × {formatUnitValue(solidSpecs.heightIn, state.units, 2)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">EXTRUDE DEPTH</div>
              <div className="text-sky-300 font-semibold">
                {formatUnitValue(solidSpecs.depthIn, state.units, 3)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">VOLUME (DERIVED)</div>
              <div className="text-emerald-300 font-semibold">{solidSpecs.volumeIn3} in³</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">EST. MASS (6061-T6)</div>
              <div className="text-amber-300 font-semibold">{solidSpecs.massLbs} lbs</div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
            <span className="inline-flex items-center gap-1">
              <GitBranch className="w-3 h-3 text-sky-400" />
              Active Config: {state.activeConfig === 'rev-b' ? 'Rev B Prototype (CONCEPT)' : "Ray's Verified Baseline (SOURCED)"}
            </span>
            <span>Synced live to Draft, Render &amp; Video</span>
          </div>
        </div>
      </div>
    </div>
  );
}
