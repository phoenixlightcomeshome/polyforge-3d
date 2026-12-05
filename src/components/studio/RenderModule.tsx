import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Download,
  FileBox,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Palette,
  Plus,
  RotateCw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ParametricEngineSpec,
  parseCustomEngineJson,
} from '../../data/parametricEngines';
import {
  detect3dFileFormat,
  measureImageDimensions,
  readFileAsDataUrl,
  readFileAsText,
  Uploaded3dFileAsset,
  UploadedImageAsset,
  UploadedImageCategory,
} from '../../data/sharedAssets';
import {
  HardwareCheckResult,
  PolyForgeStudioState,
  RenderQueueItem,
} from '../../types/polyforgeStudio';
import {
  COLOR_SWATCHES,
  EvaluatedSolidSpecs,
  resolveStudioPreviewSubject,
  STUDIO_MATERIALS,
  StudioSceneSubject,
} from '../../utils/studioEngine';
import {
  CustomMaterialOverride,
  StudioCameraPreset,
  StudioModelerViewport,
} from './StudioModelerViewport';

interface RenderModuleProps {
  state: PolyForgeStudioState;
  solidSpecs: EvaluatedSolidSpecs;
  hardwareCheck: HardwareCheckResult;
  onChangeState: (updater: (prev: PolyForgeStudioState) => PolyForgeStudioState) => void;
  loadedEngineSpec?: ParametricEngineSpec;
  onLoadCustomEngineSpec?: (spec: ParametricEngineSpec) => void;
  uploadedImages?: UploadedImageAsset[];
  onUploadImage?: (asset: UploadedImageAsset) => void;
  onRemoveImage?: (id: string) => void;
  activeTextureImageId?: string | null;
  onSelectTextureImage?: (id: string | null) => void;
  activeBackdropImageId?: string | null;
  onSelectBackdropImage?: (id: string | null) => void;
  uploaded3dFiles?: Uploaded3dFileAsset[];
  active3dFileId?: string | null;
  onUpload3dFile?: (file: Uploaded3dFileAsset) => void;
  onSelect3dFile?: (id: string | null) => void;
  onRemove3dFile?: (id: string) => void;
}

type RenderPanelTab = 'materials' | 'lighting' | 'camera' | 'uploads' | 'output';

export function RenderModule({
  state,
  solidSpecs,
  hardwareCheck,
  onChangeState,
  loadedEngineSpec,
  onLoadCustomEngineSpec,
  uploadedImages = [],
  onUploadImage,
  onRemoveImage,
  activeTextureImageId = null,
  onSelectTextureImage,
  activeBackdropImageId = null,
  onSelectBackdropImage,
  uploaded3dFiles = [],
  active3dFileId = null,
  onUpload3dFile,
  onSelect3dFile,
  onRemove3dFile,
}: RenderModuleProps) {
  const [panelTab, setPanelTab] = useState<RenderPanelTab>('materials');
  const [uploadImgCategory, setUploadImgCategory] = useState<UploadedImageCategory>('texture');
  const portalImageInputRef = useRef<HTMLInputElement | null>(null);
  const portalFileInputRef = useRef<HTMLInputElement | null>(null);
  const [matCategory, setMatCategory] = useState<'ALL' | 'Metals' | 'Paints' | 'Plastics' | 'Rubber' | 'Glass'>('ALL');
  const [cameraPreset, setCameraPreset] = useState<StudioCameraPreset>('ISO');
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [clickToFocus, setClickToFocus] = useState(false);
  const [sceneSubjectOverride, setSceneSubjectOverride] = useState<'auto' | StudioSceneSubject>('auto');
  const effectiveSceneSubject = resolveStudioPreviewSubject({
    moduleKind: 'render',
    selectedPartId: state.selectedPartId,
    activeSpacePartId: state.activeSpacePartId,
    override: sceneSubjectOverride,
  });

  // Custom Material Editor state applied to currently selected part (Substance-style physical PBR)
  const [customMat, setCustomMat] = useState<CustomMaterialOverride>({
    partId: state.selectedPartId,
    color: '#e34a10',
    metalness: 0.25,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
    ior: 1.5,
    transmission: 0,
    anisotropy: 0.45,
    surfaceGrain: 'machined-swirl',
    bump: true,
  });
  const [customMatEnabled, setCustomMatEnabled] = useState(false);

  // HDR Pin Editor state
  const hdrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [draggingPinId, setDraggingPinId] = useState<string | null>(null);
  const [selectedPinId, setSelectedPinId] = useState<string>(state.hdrPins[0]?.id ?? 'pin-1');

  // Render Queue, Progressive Accumulation & HDR / AR Export state
  const captureFnRef = useRef<((w: number, h: number) => string | null) | null>(null);
  const hdrExportFnRef = useRef<(() => Uint8Array | null) | null>(null);
  const glbExportFnRef = useRef<(() => Promise<Blob | null>) | null>(null);
  const [progressiveAccumEnabled, setProgressiveAccumEnabled] = useState(true);
  const [accumStatus, setAccumStatus] = useState({ samples: 1, maxSamples: 16 });
  const [renderQueue, setRenderQueue] = useState<RenderQueueItem[]>([]);
  const [renderNotice, setRenderNotice] = useState<string>('');

  const selectedPart = state.parts.find((p) => p.id === state.selectedPartId) ?? state.parts[0];
  const canDo4k = hardwareCheck.detectedTier === 'Recommended' || hardwareCheck.detectedTier === '8K Studio';
  const canDo8k = hardwareCheck.detectedTier === '8K Studio';

  // Draw 2D HDR Equirectangular Environment Pin Canvas
  useEffect(() => {
    const canvas = hdrCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (state.hdriEnv === 'Studio') {
      grad.addColorStop(0, '#1e293b');
      grad.addColorStop(0.55, '#0f172a');
      grad.addColorStop(1, '#05080d');
    } else if (state.hdriEnv === 'Workshop') {
      grad.addColorStop(0, '#312b22');
      grad.addColorStop(0.55, '#191d24');
      grad.addColorStop(1, '#090b0f');
    } else {
      grad.addColorStop(0, '#1d4ed8');
      grad.addColorStop(0.5, '#93c5fd');
      grad.addColorStop(0.55, '#334155');
      grad.addColorStop(1, '#0f172a');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle equirectangular grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 1;
    for (let gx = 1; gx < 6; gx++) {
      ctx.beginPath();
      ctx.moveTo((w / 6) * gx, 0);
      ctx.lineTo((w / 6) * gx, h);
      ctx.stroke();
    }
    for (let gy = 1; gy < 4; gy++) {
      ctx.beginPath();
      ctx.moveTo(0, (h / 4) * gy);
      ctx.lineTo(w, (h / 4) * gy);
      ctx.stroke();
    }

    // Draw HDR pins with radial glow
    state.hdrPins.forEach((pin) => {
      const px = pin.u * w;
      const py = pin.v * h;
      const rad = 14 + pin.brightness * 6;
      const rg = ctx.createRadialGradient(px, py, 2, px, py, rad);
      rg.addColorStop(0, pin.color);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = pin.id === selectedPinId ? '#38bdf8' : '#f8fafc';
      ctx.lineWidth = pin.id === selectedPinId ? 2 : 1;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.stroke();
    });
  }, [panelTab, state.hdriEnv, state.hdrPins, selectedPinId]);

  const applyMaterialToPart = (partId: string, materialId: string) => {
    setCustomMatEnabled(false);
    onChangeState((prev) => ({
      ...prev,
      selectedPartId: partId,
      parts: prev.parts.map((p) => (p.id === partId ? { ...p, materialId } : p)),
    }));
    const mat = STUDIO_MATERIALS.find((m) => m.id === materialId);
    if (mat) {
      setCustomMat({
        partId,
        color: mat.color,
        metalness: mat.metalness,
        roughness: mat.roughness,
        clearcoat: mat.clearcoat,
        clearcoatRoughness: 0.1,
        ior: mat.ior,
        transmission: mat.category === 'Glass' ? 0.86 : 0,
        anisotropy: mat.category === 'Metals' ? 0.45 : 0,
        surfaceGrain: mat.category === 'Metals' ? 'brushed' : mat.bump ? 'cast-sand' : 'none',
        bump: mat.bump,
      });
    }
  };

  const applySwatchToSelected = (hex: string, label: string) => {
    const nextOverride: CustomMaterialOverride = {
      ...customMat,
      partId: state.selectedPartId,
      color: hex,
    };
    setCustomMat(nextOverride);
    setCustomMatEnabled(true);
    setRenderNotice(`Applied ${label} (${hex}) to ${selectedPart?.name ?? state.selectedPartId}.`);
  };

  const handleQueueStill = (resolution: '1080p' | '4K' | '8K') => {
    if (resolution === '4K' && !canDo4k) {
      setRenderNotice('4K still export needs Recommended tier or better.');
      return;
    }
    if (resolution === '8K' && !canDo8k) {
      setRenderNotice('8K still export needs 8K Studio tier.');
      return;
    }

    const dims = resolution === '8K' ? [7680, 4320] : resolution === '4K' ? [3840, 2160] : [1920, 1080];
    const dataUrl = captureFnRef.current?.(dims[0], dims[1]) ?? undefined;
    const itemId = `rnd-${Date.now()}`;
    const newItem: RenderQueueItem = {
      id: itemId,
      label: `${state.studioPreset} · ${cameraPreset} (${resolution})`,
      resolution,
      status: 'Rendering',
      progress: 45,
      dataUrl,
      createdAt: new Date().toLocaleTimeString(),
    };
    setRenderQueue((prev) => [newItem, ...prev]);
    setRenderNotice(`Queued ${resolution} render job (${dims[0]}×${dims[1]}).`);

    window.setTimeout(() => {
      setRenderQueue((prev) =>
        prev.map((q) => (q.id === itemId ? { ...q, status: 'Completed', progress: 100 } : q)),
      );
    }, 350);
  };

  const handleHdrPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingPinId || !hdrCanvasRef.current) return;
    const rect = hdrCanvasRef.current.getBoundingClientRect();
    const u = Math.min(0.98, Math.max(0.02, (e.clientX - rect.left) / rect.width));
    const v = Math.min(0.95, Math.max(0.05, (e.clientY - rect.top) / rect.height));
    onChangeState((prev) => ({
      ...prev,
      hdrPins: prev.hdrPins.map((p) => (p.id === draggingPinId ? { ...p, u, v } : p)),
      hdriRotationDeg: Math.round(u * 360),
    }));
  };

  const filteredMats =
    matCategory === 'ALL'
      ? STUDIO_MATERIALS
      : STUDIO_MATERIALS.filter((m) => m.category === matCategory);

  const activeTextureAsset = uploadedImages.find((im) => im.id === activeTextureImageId) ?? null;
  const activeBackdropAsset = uploadedImages.find((im) => im.id === activeBackdropImageId) ?? null;
  const active3dAsset = uploaded3dFiles.find((f) => f.id === active3dFileId) ?? null;

  const handlePortalImageUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !onUploadImage) return;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const dims = await measureImageDimensions(dataUrl);
        const id = `rnd-img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        onUploadImage({
          id,
          name: file.name,
          category: uploadImgCategory,
          mimeType: file.type || 'image/png',
          sizeBytes: file.size,
          dataUrl,
          width: dims?.width,
          height: dims?.height,
          uploadedFrom: 'render-portal',
          uploadedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        });
        if (uploadImgCategory === 'backdrop') {
          onSelectBackdropImage?.(id);
        } else {
          onSelectTextureImage?.(id);
        }
        setRenderNotice(`Uploaded ${file.name} (${uploadImgCategory}) into 3D Render Portal.`);
      } catch {
        setRenderNotice(`Could not read image "${file.name}". Please verify the file and try again.`);
      }
    }
  };

  const handlePortal3dFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      const fmt = detect3dFileFormat(file.name);
      if (!fmt) {
        setRenderNotice(`Unsupported 3D/engine file "${file.name}". Use .stl, .obj, .gltf, .glb, .json, or .sc`);
        continue;
      }
      try {
        const isBinary = fmt === 'stl' || fmt === 'glb';
        const dataUrlOrText =
          fmt === 'glb'
            ? await readFileAsDataUrl(file)
            : fmt === 'stl'
              ? await readFileAsDataUrl(file)
              : await readFileAsText(file);

        if (fmt === 'json') {
          const parsed = parseCustomEngineJson(dataUrlOrText);
          if (parsed.ok && onLoadCustomEngineSpec) {
            onLoadCustomEngineSpec(parsed.spec);
            setRenderNotice(`Loaded parametric engine JSON "${parsed.spec.name}" into 3D Render Portal.`);
          } else if (!parsed.ok) {
            setRenderNotice(`Invalid engine JSON "${file.name}": ${parsed.error}`);
            continue;
          }
        }

        if (fmt === 'sc') {
          try {
            const parsedSc = JSON.parse(dataUrlOrText) as Partial<PolyForgeStudioState>;
            if (parsedSc && Array.isArray(parsedSc.parts)) {
              onChangeState((prev) => ({ ...prev, ...parsedSc }));
              setRenderNotice(`Loaded SolidCraft project "${file.name}" into 3D Studio.`);
            }
          } catch {
            setRenderNotice(`Invalid SolidCraft file "${file.name}" — stored as raw reference.`);
          }
        }

        const id = `rnd-file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        onUpload3dFile?.({
          id,
          name: file.name,
          format: fmt,
          sizeBytes: file.size,
          dataUrlOrText,
          isBinary,
          uploadedFrom: 'render-portal',
          uploadedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        });
        if (fmt !== 'json' && fmt !== 'sc') {
          onSelect3dFile?.(id);
          setRenderNotice(`Loaded 3D mesh "${file.name}" (.${fmt.toUpperCase()}) into 3D Render Viewport.`);
        }
      } catch {
        setRenderNotice(`Could not read 3D/engine file "${file.name}".`);
      }
    }
  };

  return (
    <div className="space-y-3">
      {/* Top Studio Bar: 1-Click Presets + Ray-Trace / GI / AO / Denoise Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border border-[#243244] bg-[#101721] rounded-md">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] font-bold text-amber-300 mr-1">1-CLICK STUDIO:</span>
          {(['Dark Studio', 'White Studio', 'Workshop Bench'] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChangeState((prev) => ({ ...prev, studioPreset: preset }))}
              className={`px-2.5 py-1 font-mono text-xs rounded-sm border cursor-pointer ${
                state.studioPreset === preset
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-bold'
                  : 'bg-[#0b1017] border-[#263549] text-slate-300 hover:border-sky-400/60'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          {(
            [
              { key: 'rayTraceReflections', label: 'PMREM Env Reflections', built: true },
              { key: 'globalIllumination', label: 'IBL Ambient Fill', built: true },
              { key: 'softShadows', label: 'Soft Shadows', built: true },
              { key: 'ambientOcclusion', label: 'AO (SSAO)', built: true },
              { key: 'causticsEnabled', label: 'Specular Caustics Spot (Approx)', built: true },
            ] as const
          ).map((t) => {
            const active = state[t.key];
            return (
              <button
                key={t.key}
                type="button"
                onClick={() =>
                  onChangeState((prev) => ({ ...prev, [t.key]: !prev[t.key] }))
                }
                className={`px-2 py-1 rounded-sm border cursor-pointer ${
                  active
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-[#0b1017] border-[#263549] text-slate-400'
                }`}
              >
                {t.label}
              </button>
            );
          })}
          <button
            type="button"
            disabled
            title="Requires dedicated compute OpenImageDenoise pass — not active in browser raster mode"
            className="px-2 py-1 rounded-sm border bg-[#0b1017] border-amber-500/35 text-amber-300/70 cursor-not-allowed"
          >
            AI Denoise (Not Built)
          </button>
        </div>
      </div>

      <div
        data-testid="render-capability-notice"
        className="px-3.5 py-2 bg-[#0d1520] border border-amber-500/40 rounded-sm font-mono text-[11px] space-y-1.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-slate-200">
            {hardwareCheck.detectedTier === 'Minimum' ? (
              <>
                Active raster passes: <strong className="text-emerald-300">Dynamic PMREM HDRI · Progressive Still Accumulation · Radiance .HDR Export · Substance Surface Grain · Physical PBR</strong>
                <span className="text-slate-400"> (16-bit HalfFloat HDR framebuffer, SSAO, Bloom &amp; Bokeh auto-enabled on hardware GPU; software GL uses 4-sample still refine)</span>
              </>
            ) : (
              <>
                GPU WebGL2 passes active: <strong className="text-emerald-300">16-bit HalfFloat HDR Pipeline · 16-Sample Still Accumulation · Radiance .HDR Export · Dynamic PMREM HDRI · SSAO · Bloom · Bokeh DoF · RectAreaLight · Physical PBR</strong>
              </>
            )}
            <span className="text-slate-400"> ({hardwareCheck.gpuRenderer ?? 'WebGL2'} · {hardwareCheck.detectedTier})</span>
          </span>
          <span className="px-2 py-0.5 bg-amber-950/60 border border-amber-500/50 text-amber-300 text-[10px] font-semibold">
            NOT YET WORKING (BROWSER): BVH Path-Tracing · Multi-Bounce GI · Refractive Caustics · OpenEXR .EXR Binary Codec · OpenImageDenoise · Live Headset WebXR
          </span>
        </div>
        <div
          data-testid="render-unified-benchmark"
          className="text-[10px] text-sky-200/90 border-t border-[#1e2c3e] pt-1 flex flex-wrap justify-between gap-2"
        >
          <span>
            UNIFIED STUDIO ADVANTAGE: Live parametric edits across Modeler + Draft + Workspace + Render + Video + Space Parts with zero export lag, no separate purchase, and no subscription.
          </span>
          <span className="text-slate-400">Built for Ray&apos;s SBC 350 &amp; Aerospace parts</span>
        </div>
      </div>

      {/* Main Split: 3D Drop-Target Render Canvas | Controls Column */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_410px] gap-3">
        {/* Left: Photorealistic Viewport + Quick Drop Target Status */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border border-[#243244] bg-[#0e1520] rounded-sm font-mono text-[10px]">
            <div className="flex items-center gap-2 text-sky-300 font-semibold">
              <Upload className="w-3.5 h-3.5" />
              <span>3D RENDER PORTAL UPLOADS (IMAGES &amp; 3D/ENGINE FILES)</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={portalImageInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                data-testid="render-portal-image-input"
                onChange={(e) => {
                  void handlePortalImageUpload(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={portalFileInputRef}
                type="file"
                accept=".stl,.obj,.gltf,.glb,.json,.sc"
                multiple
                className="hidden"
                data-testid="render-portal-file-input"
                onChange={(e) => {
                  void handlePortal3dFileUpload(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                data-testid="render-portal-upload-image-btn"
                onClick={() => portalImageInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold rounded-sm cursor-pointer"
              >
                <ImageIcon className="w-3 h-3" />
                Upload Image
              </button>
              <button
                type="button"
                data-testid="render-portal-upload-file-btn"
                onClick={() => portalFileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-sm cursor-pointer"
              >
                <FileBox className="w-3 h-3" />
                Upload 3D / Engine File
              </button>
              <button
                type="button"
                data-testid="render-isolation-toggle"
                onClick={() =>
                  setSceneSubjectOverride((prev) => {
                    if (prev === 'auto') {
                      return effectiveSceneSubject === 'space-part-only' ? 'full-studio' : 'space-part-only';
                    }
                    return 'auto';
                  })
                }
                className={`px-2 py-1 border rounded-sm cursor-pointer ${
                  effectiveSceneSubject === 'space-part-only'
                    ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                    : 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                }`}
              >
                {effectiveSceneSubject === 'space-part-only' ? 'Solo Space Part' : 'Full SBC 350 Studio'}
              </button>
              <button
                type="button"
                onClick={() => setPanelTab('uploads')}
                className="px-2 py-1 border border-[#2a3b50] text-slate-200 hover:border-sky-400 rounded-sm cursor-pointer"
              >
                Manage Assets ({uploadedImages.length + uploaded3dFiles.length})
              </button>
            </div>
          </div>

          <StudioModelerViewport
            studioState={state}
            solidSpecs={solidSpecs}
            activeEngineSpec={loadedEngineSpec}
            sceneSubject={effectiveSceneSubject}
            uploadedTextureUrl={activeTextureAsset?.dataUrl ?? null}
            uploadedBackdropImageUrl={activeBackdropAsset?.dataUrl ?? null}
            uploaded3dFile={active3dAsset}
            viewMode="PBR"
            cameraPreset={cameraPreset}
            presetTrigger={presetTrigger}
            customMatOverride={customMatEnabled ? customMat : null}
            clickToFocusMode={clickToFocus}
            onSelectPart={(partId) => {
              if (!partId) return;
              onChangeState((prev) => ({
                ...prev,
                selectedPartId: partId,
                focusPartId: clickToFocus ? partId : prev.focusPartId,
              }));
              if (clickToFocus) {
                setClickToFocus(false);
                setRenderNotice(`Focused lens on "${partId}" at f/${state.fStop.toFixed(1)}.`);
              }
            }}
            onDropMaterialOnPart={(partId, matId) => {
              applyMaterialToPart(partId, matId);
              setRenderNotice(`Dropped material onto "${partId}".`);
            }}
            onRegisterCapture={(fn) => {
              captureFnRef.current = fn;
            }}
            onRegisterHdrExport={(fn) => {
              hdrExportFnRef.current = fn;
            }}
            onRegisterGlbExport={(fn) => {
              glbExportFnRef.current = fn;
            }}
            progressiveAccumEnabled={progressiveAccumEnabled}
            onAccumulationStatus={(samples, maxSamples) => {
              setAccumStatus((prev) =>
                prev.samples === samples && prev.maxSamples === maxSamples
                  ? prev
                  : { samples, maxSamples },
              );
            }}
            onAssetNotice={(msg) => setRenderNotice(msg)}
            heightClass="h-[510px]"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border border-[#243244] bg-[#0d131c] rounded-sm font-mono text-[11px]">
            <span className="text-slate-300">
              Selected Part: <strong className="text-sky-300">{selectedPart?.name}</strong>
              {active3dAsset ? ` · Active Mesh: ${active3dAsset.name}` : ''}
              {activeTextureAsset ? ` · Texture: ${activeTextureAsset.name}` : ''}
              {activeBackdropAsset ? ` · Backdrop: ${activeBackdropAsset.name}` : ''}
            </span>
            <div className="flex flex-wrap items-center gap-3 text-slate-400">
              <span data-testid="render-accum-status" className="text-emerald-300 tabular-nums">
                {progressiveAccumEnabled
                  ? accumStatus.samples >= accumStatus.maxSamples
                    ? `Still Accum: ${accumStatus.samples}/${accumStatus.maxSamples} (Resolved)`
                    : `Still Accum: ${accumStatus.samples}/${accumStatus.maxSamples}`
                  : 'Still Accum: OFF'}
              </span>
              <span>
                Lens {state.focalLengthMm}mm · f/{state.fStop.toFixed(1)} · {state.cameraProjection}
              </span>
            </div>
          </div>
          {renderNotice && (
            <div className="px-3 py-1.5 bg-[#101721] border border-sky-500/40 rounded-sm font-mono text-[11px] text-sky-200">
              {renderNotice}
            </div>
          )}
        </div>

        {/* Right: Materials, Lighting/HDR, Camera, Portal Uploads, Output Queue */}
        <aside className="border border-[#243244] bg-[#0b1017] rounded-md flex flex-col max-h-[630px] overflow-hidden">
          <div className="grid grid-cols-5 border-b border-[#243244] bg-[#101721] font-mono text-[10px]">
            {(
              [
                { id: 'materials', label: 'Materials', icon: Palette },
                { id: 'lighting', label: 'Lighting', icon: Sun },
                { id: 'camera', label: 'Camera', icon: Camera },
                { id: 'uploads', label: 'Uploads', icon: Upload },
                { id: 'output', label: 'Output', icon: ImageIcon },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`render-tab-${t.id}`}
                  onClick={() => setPanelTab(t.id)}
                  className={`py-2.5 flex items-center justify-center gap-1 border-b-2 cursor-pointer ${
                    panelTab === t.id
                      ? 'border-sky-400 text-sky-200 bg-[#141e2b] font-semibold'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {panelTab === 'materials' && (
              <>
                {/* Part Picker */}
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-slate-400">TARGET PART</span>
                  <select
                    value={state.selectedPartId}
                    onChange={(e) => {
                      const pid = e.target.value;
                      onChangeState((prev) => ({ ...prev, selectedPartId: pid }));
                      setCustomMat((prev) => ({ ...prev, partId: pid }));
                    }}
                    className="flex-1 bg-[#101721] border border-[#263549] rounded-sm px-2 py-1 font-mono text-xs text-slate-100"
                  >
                    {state.parts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Category Filter */}
                <div className="flex flex-wrap gap-1 font-mono text-[10px]">
                  {(['ALL', 'Metals', 'Paints', 'Plastics', 'Rubber', 'Glass'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMatCategory(cat)}
                      className={`px-2 py-0.5 rounded-sm border cursor-pointer ${
                        matCategory === cat
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-[#101721] border-[#263549] text-slate-400'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* 12 Drag-and-Drop Materials Grid */}
                <div className="grid grid-cols-2 gap-1.5">
                  {filteredMats.map((m) => {
                    const isApplied = !customMatEnabled && selectedPart?.materialId === m.id;
                    return (
                      <div
                        key={m.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/polyforge-material', m.id);
                        }}
                        onClick={() => applyMaterialToPart(state.selectedPartId, m.id)}
                        className={`p-2 rounded-sm border cursor-grab active:cursor-grabbing flex items-center gap-2 ${
                          isApplied
                            ? 'bg-sky-500/15 border-sky-400'
                            : 'bg-[#101721] border-[#263549] hover:border-slate-500'
                        }`}
                      >
                        <span
                          className="w-6 h-6 rounded-full border border-slate-500/60 shrink-0"
                          style={{
                            background: `radial-gradient(circle at 30% 30%, #ffffff88, ${m.color} 68%, #00000088)`,
                          }}
                        />
                        <div className="min-w-0 font-mono">
                          <div className="text-[11px] text-slate-100 font-semibold truncate">{m.name}</div>
                          <div className="text-[9px] text-slate-400">
                            M {m.metalness.toFixed(1)} · R {m.roughness.toFixed(2)} · IOR {m.ior.toFixed(2)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Custom Material Editor */}
                <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2 font-mono text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-sky-300 font-semibold">CUSTOM MATERIAL EDITOR</span>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomMat((prev) => ({ ...prev, partId: state.selectedPartId }));
                        setCustomMatEnabled(true);
                      }}
                      className="px-2 py-0.5 bg-sky-500 text-slate-950 font-bold text-[10px] rounded-sm cursor-pointer"
                    >
                      Apply Custom
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center justify-between gap-2">
                      <span className="text-slate-400 text-[10px]">Color</span>
                      <input
                        type="color"
                        value={customMat.color}
                        onChange={(e) => {
                          const next = { ...customMat, partId: state.selectedPartId, color: e.target.value };
                          setCustomMat(next);
                          setCustomMatEnabled(true);
                        }}
                        className="w-10 h-6 bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2">
                      <span className="text-slate-400 text-[10px]">Micro Bump</span>
                      <input
                        type="checkbox"
                        checked={customMat.bump}
                        onChange={(e) => {
                          setCustomMat((prev) => ({ ...prev, bump: e.target.checked }));
                          setCustomMatEnabled(true);
                        }}
                      />
                    </label>
                  </div>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Metalness</span>
                      <span>{customMat.metalness.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={customMat.metalness}
                      onChange={(e) => {
                        setCustomMat((prev) => ({ ...prev, partId: state.selectedPartId, metalness: Number(e.target.value) }));
                        setCustomMatEnabled(true);
                      }}
                      className="w-full accent-sky-400"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Roughness</span>
                      <span>{customMat.roughness.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.02}
                      max={1}
                      step={0.02}
                      value={customMat.roughness}
                      onChange={(e) => {
                        setCustomMat((prev) => ({ ...prev, partId: state.selectedPartId, roughness: Number(e.target.value) }));
                        setCustomMatEnabled(true);
                      }}
                      className="w-full accent-sky-400"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Clearcoat</span>
                      <span>{customMat.clearcoat.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={customMat.clearcoat}
                      onChange={(e) => {
                        setCustomMat((prev) => ({ ...prev, partId: state.selectedPartId, clearcoat: Number(e.target.value) }));
                        setCustomMatEnabled(true);
                      }}
                      className="w-full accent-sky-400"
                    />
                  </label>

                  {/* Substance-Style Surface Grain & Optical Refraction */}
                  <div className="pt-1.5 border-t border-[#1e2c3e] space-y-2">
                    <div className="text-[10px] text-amber-300 font-semibold">
                      SUBSTANCE SURFACE PAINTER &amp; OPTICS
                    </div>
                    <label className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="text-slate-400">Surface Grain</span>
                      <select
                        aria-label="Substance Surface Grain"
                        data-testid="substance-grain-select"
                        value={customMat.surfaceGrain ?? 'none'}
                        onChange={(e) => {
                          setCustomMat((prev) => ({
                            ...prev,
                            partId: state.selectedPartId,
                            surfaceGrain: e.target.value as CustomMaterialOverride['surfaceGrain'],
                            bump: e.target.value !== 'none',
                          }));
                          setCustomMatEnabled(true);
                        }}
                        className="bg-[#090d12] border border-[#263549] rounded-sm px-1.5 py-1 text-slate-100"
                      >
                        <option value="none">None (Smooth)</option>
                        <option value="brushed">Brushed Billet Metal</option>
                        <option value="machined-swirl">CNC Machined Swirl</option>
                        <option value="cast-sand">Cast Iron Sand Grain</option>
                        <option value="knurled">Diamond Knurled Grip</option>
                        <option value="carbon-weave">2×2 Carbon Weave</option>
                        <option value="ceramic-satin">Ceramic Satin Coat</option>
                      </select>
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-[10px] text-slate-400">
                          <span>IOR</span>
                          <span>{(customMat.ior ?? 1.5).toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={1.0}
                          max={2.95}
                          step={0.05}
                          value={customMat.ior ?? 1.5}
                          onChange={(e) => {
                            setCustomMat((prev) => ({ ...prev, partId: state.selectedPartId, ior: Number(e.target.value) }));
                            setCustomMatEnabled(true);
                          }}
                          className="w-full accent-amber-400"
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-[10px] text-slate-400">
                          <span>Anisotropy</span>
                          <span>{(customMat.anisotropy ?? 0).toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={customMat.anisotropy ?? 0}
                          onChange={(e) => {
                            setCustomMat((prev) => ({ ...prev, partId: state.selectedPartId, anisotropy: Number(e.target.value) }));
                            setCustomMatEnabled(true);
                          }}
                          className="w-full accent-sky-400"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-[10px] text-slate-400">
                          <span>Refraction Trans.</span>
                          <span>{(customMat.transmission ?? 0).toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={0.95}
                          step={0.05}
                          value={customMat.transmission ?? 0}
                          onChange={(e) => {
                            setCustomMat((prev) => ({ ...prev, partId: state.selectedPartId, transmission: Number(e.target.value) }));
                            setCustomMatEnabled(true);
                          }}
                          className="w-full accent-cyan-400"
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-[10px] text-slate-400">
                          <span>Coat Roughness</span>
                          <span>{(customMat.clearcoatRoughness ?? 0.1).toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0.02}
                          max={0.6}
                          step={0.02}
                          value={customMat.clearcoatRoughness ?? 0.1}
                          onChange={(e) => {
                            setCustomMat((prev) => ({ ...prev, partId: state.selectedPartId, clearcoatRoughness: Number(e.target.value) }));
                            setCustomMatEnabled(true);
                          }}
                          className="w-full accent-emerald-400"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Pantone & RAL Swatches */}
                <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2 font-mono text-[10px]">
                  <div className="text-slate-300 font-semibold">RAL & PANTONE COLOR SWATCHES</div>
                  <div className="space-y-1">
                    <div className="text-slate-400">RAL Industrial</div>
                    <div className="flex flex-wrap gap-1">
                      {COLOR_SWATCHES.RAL.map((s) => (
                        <button
                          key={s.code}
                          type="button"
                          onClick={() => applySwatchToSelected(s.hex, s.code)}
                          className="inline-flex items-center gap-1 px-1.5 py-1 bg-[#090d12] border border-[#263549] rounded-sm text-slate-200 hover:border-sky-400 cursor-pointer"
                        >
                          <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: s.hex }} />
                          {s.code}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-slate-400">Pantone Matching</div>
                    <div className="flex flex-wrap gap-1">
                      {COLOR_SWATCHES.Pantone.map((s) => (
                        <button
                          key={s.code}
                          type="button"
                          onClick={() => applySwatchToSelected(s.hex, s.code)}
                          className="inline-flex items-center gap-1 px-1.5 py-1 bg-[#090d12] border border-[#263549] rounded-sm text-slate-200 hover:border-sky-400 cursor-pointer"
                        >
                          <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: s.hex }} />
                          {s.code}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}

            {panelTab === 'lighting' && (
              <>
                {/* HDRI Environment */}
                <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2 font-mono text-[11px]">
                  <div className="text-sky-300 font-semibold">HDRI ENVIRONMENT</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['Studio', 'Workshop', 'Outdoor'] as const).map((env) => (
                      <button
                        key={env}
                        type="button"
                        onClick={() => onChangeState((prev) => ({ ...prev, hdriEnv: env }))}
                        className={`py-1 rounded-sm border cursor-pointer ${
                          state.hdriEnv === env
                            ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                            : 'bg-[#090d12] border-[#263549] text-slate-400'
                        }`}
                      >
                        {env}
                      </button>
                    ))}
                  </div>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>HDRI Rotation</span>
                      <span>{state.hdriRotationDeg}°</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      value={state.hdriRotationDeg}
                      onChange={(e) =>
                        onChangeState((prev) => ({ ...prev, hdriRotationDeg: Number(e.target.value) }))
                      }
                      className="w-full accent-sky-400"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>HDRI Intensity</span>
                      <span>{state.hdriIntensity.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={2.5}
                      step={0.05}
                      value={state.hdriIntensity}
                      onChange={(e) =>
                        onChangeState((prev) => ({ ...prev, hdriIntensity: Number(e.target.value) }))
                      }
                      className="w-full accent-sky-400"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Sun & Sky Time of Day</span>
                      <span>{state.sunTimeOfDay}:00</span>
                    </div>
                    <input
                      type="range"
                      min={6}
                      max={20}
                      step={1}
                      value={state.sunTimeOfDay}
                      onChange={(e) =>
                        onChangeState((prev) => ({ ...prev, sunTimeOfDay: Number(e.target.value) }))
                      }
                      className="w-full accent-amber-400"
                    />
                  </label>
                </div>

                {/* HDR Pin Editor */}
                <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2 font-mono text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-amber-300 font-semibold">HDR PIN EDITOR (DRAG LIGHT PINS)</span>
                    <button
                      type="button"
                      onClick={() => {
                        const newId = `pin-${Date.now()}`;
                        onChangeState((prev) => ({
                          ...prev,
                          hdrPins: [...prev.hdrPins, { id: newId, u: 0.5, v: 0.35, brightness: 1.5, color: '#ffffff' }],
                        }));
                        setSelectedPinId(newId);
                      }}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#090d12] border border-[#263549] text-sky-300 text-[10px] rounded-sm cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add Pin
                    </button>
                  </div>
                  <canvas
                    ref={hdrCanvasRef}
                    width={340}
                    height={110}
                    onPointerDown={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const u = (e.clientX - rect.left) / rect.width;
                      const v = (e.clientY - rect.top) / rect.height;
                      let closestId = state.hdrPins[0]?.id ?? '';
                      let best = 99;
                      state.hdrPins.forEach((p) => {
                        const d = Math.hypot(p.u - u, p.v - v);
                        if (d < best) {
                          best = d;
                          closestId = p.id;
                        }
                      });
                      if (closestId) {
                        setDraggingPinId(closestId);
                        setSelectedPinId(closestId);
                      }
                    }}
                    onPointerMove={handleHdrPointerMove}
                    onPointerUp={() => setDraggingPinId(null)}
                    onPointerLeave={() => setDraggingPinId(null)}
                    className="w-full rounded-sm border border-[#263549] cursor-crosshair"
                  />
                </div>

                {/* Light Manager */}
                <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2 font-mono text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-200 font-semibold flex items-center gap-1">
                      <Lightbulb className="w-3.5 h-3.5 text-amber-300" /> LIGHT MANAGER
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 text-[10px]">
                    {(['Point', 'Spot', 'Area', 'Planar'] as const).map((lt) => (
                      <button
                        key={lt}
                        type="button"
                        onClick={() =>
                          onChangeState((prev) => ({
                            ...prev,
                            lights: [
                              ...prev.lights,
                              {
                                id: `lt-${Date.now()}`,
                                name: `${lt} Light #${prev.lights.length + 1}`,
                                type: lt,
                                enabled: true,
                                intensity: 1.4,
                                color: '#f8fafc',
                                position: [2.2, 3.8, 2.2],
                              },
                            ],
                          }))
                        }
                        className="py-1 bg-[#090d12] border border-[#263549] hover:border-sky-400 text-slate-300 rounded-sm cursor-pointer"
                      >
                        + {lt}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    {state.lights.map((l) => (
                      <div key={l.id} className="p-1.5 bg-[#090d12] border border-[#1d2a3b] rounded-sm space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={l.enabled}
                              onChange={(e) =>
                                onChangeState((prev) => ({
                                  ...prev,
                                  lights: prev.lights.map((x) =>
                                    x.id === l.id ? { ...x, enabled: e.target.checked } : x,
                                  ),
                                }))
                              }
                            />
                            <span className="truncate">{l.name}</span>
                          </label>
                          <span className="text-[10px] text-sky-300">{l.intensity.toFixed(1)}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={4}
                          step={0.1}
                          value={l.intensity}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            onChangeState((prev) => ({
                              ...prev,
                              lights: prev.lights.map((x) =>
                                x.id === l.id ? { ...x, intensity: val } : x,
                              ),
                            }));
                          }}
                          className="w-full accent-amber-400"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {panelTab === 'camera' && (
              <>
                <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2.5 font-mono text-[11px]">
                  <div className="text-sky-300 font-semibold">CAMERA OPTICS & PROJECTION</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['Perspective', 'Orthographic'] as const).map((proj) => (
                      <button
                        key={proj}
                        type="button"
                        onClick={() => onChangeState((prev) => ({ ...prev, cameraProjection: proj }))}
                        className={`py-1.5 rounded-sm border cursor-pointer ${
                          state.cameraProjection === proj
                            ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                            : 'bg-[#090d12] border-[#263549] text-slate-400'
                        }`}
                      >
                        {proj}
                      </button>
                    ))}
                  </div>

                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Focal Length</span>
                      <span className="text-sky-300">{state.focalLengthMm} mm</span>
                    </div>
                    <input
                      type="range"
                      min={24}
                      max={200}
                      value={state.focalLengthMm}
                      onChange={(e) =>
                        onChangeState((prev) => ({ ...prev, focalLengthMm: Number(e.target.value) }))
                      }
                      className="w-full accent-sky-400"
                    />
                  </label>

                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Depth of Field F-Stop (GPU BokehPass)</span>
                      <span className="text-amber-300">f/{state.fStop.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={1.4}
                      max={16}
                      step={0.2}
                      value={state.fStop}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        onChangeState((prev) => ({
                          ...prev,
                          fStop: val,
                          dofEnabled: val < 12 ? true : prev.dofEnabled,
                        }));
                      }}
                      className="w-full accent-amber-400"
                    />
                  </label>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      data-testid="render-dof-toggle"
                      onClick={() =>
                        onChangeState((prev) => ({ ...prev, dofEnabled: !prev.dofEnabled }))
                      }
                      className={`py-1.5 rounded-sm border cursor-pointer text-[10px] ${
                        state.dofEnabled
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                          : 'bg-[#090d12] border-[#263549] text-slate-400'
                      }`}
                    >
                      DoF {state.dofEnabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setClickToFocus((c) => !c)}
                      className={`py-1.5 rounded-sm border cursor-pointer text-[10px] ${
                        clickToFocus
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-[#090d12] border-[#263549] text-slate-300'
                      }`}
                    >
                      {clickToFocus ? 'Click Part...' : 'Focus Pick'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeState((prev) => ({ ...prev, turntableAuto: !prev.turntableAuto }))
                      }
                      className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-sm border cursor-pointer text-[10px] ${
                        state.turntableAuto
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-[#090d12] border-[#263549] text-slate-300'
                      }`}
                    >
                      <RotateCw className="w-3 h-3" />
                      Turntable
                    </button>
                  </div>

                  <button
                    type="button"
                    data-testid="render-accum-toggle"
                    onClick={() => setProgressiveAccumEnabled((v) => !v)}
                    className={`w-full py-1.5 rounded-sm border cursor-pointer text-[10px] ${
                      progressiveAccumEnabled
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                        : 'bg-[#090d12] border-[#263549] text-slate-400'
                    }`}
                  >
                    {progressiveAccumEnabled
                      ? `Progressive Still Accumulation ON (${accumStatus.samples}/${accumStatus.maxSamples} samples)`
                      : 'Progressive Still Accumulation OFF'}
                  </button>
                </div>

                {/* Saved Camera Views */}
                <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2 font-mono text-[11px]">
                  <div className="text-slate-300 font-semibold">SAVED CAMERA VIEWS</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['ISO', 'FRONT', 'TOP', 'DETAIL'] as StudioCameraPreset[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => {
                          setCameraPreset(v);
                          setPresetTrigger((n) => n + 1);
                        }}
                        className={`py-1.5 rounded-sm border cursor-pointer ${
                          cameraPreset === v
                            ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                            : 'bg-[#090d12] border-[#263549] text-slate-300'
                        }`}
                      >
                        {v} VIEW
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {panelTab === 'uploads' && (
              <div data-testid="render-portal-uploads-panel" className="space-y-3 font-mono text-[11px]">
                {/* Upload Images for Texture / Backdrop */}
                <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sky-300 font-semibold">IMAGES (TEXTURES / BACKDROPS / REFS)</span>
                    <select
                      aria-label="Portal image target"
                      value={uploadImgCategory}
                      onChange={(e) => setUploadImgCategory(e.target.value as UploadedImageCategory)}
                      className="px-1.5 py-0.5 bg-[#090d12] border border-[#2a3b50] text-slate-200 rounded-sm text-[10px]"
                    >
                      <option value="texture">Apply as Part Texture</option>
                      <option value="backdrop">Apply as Scene Backdrop</option>
                      <option value="reference">Reference Photo</option>
                      <option value="part-photo">Part Photo</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => portalImageInputRef.current?.click()}
                    className="w-full py-1.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold rounded-sm cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload Image to 3D Portal
                  </button>

                  {uploadedImages.length === 0 ? (
                    <div className="text-[10px] text-slate-400">
                      No images uploaded yet. Images uploaded here or in any Design Drawer appear automatically.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5">
                      {uploadedImages.map((im) => {
                        const isTex = activeTextureImageId === im.id;
                        const isBg = activeBackdropImageId === im.id;
                        return (
                          <div key={im.id} className="p-1.5 bg-[#090d12] border border-[#1d2a3b] rounded-sm space-y-1">
                            <img src={im.dataUrl} alt={im.name} className="w-full h-14 object-cover rounded-xs" />
                            <div className="truncate text-[10px] text-slate-200 font-semibold">{im.name}</div>
                            <div className="flex items-center gap-1 text-[9px]">
                              <button
                                type="button"
                                onClick={() => onSelectTextureImage?.(isTex ? null : im.id)}
                                className={`flex-1 py-0.5 rounded-xs border cursor-pointer ${
                                  isTex ? 'bg-sky-500 text-slate-950 border-sky-400 font-bold' : 'border-[#263549] text-sky-300'
                                }`}
                              >
                                {isTex ? 'Tex ON' : 'Use Tex'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectBackdropImage?.(isBg ? null : im.id)}
                                className={`flex-1 py-0.5 rounded-xs border cursor-pointer ${
                                  isBg ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold' : 'border-[#263549] text-amber-300'
                                }`}
                              >
                                {isBg ? 'Bg ON' : 'Use Bg'}
                              </button>
                              {onRemoveImage && (
                                <button
                                  type="button"
                                  aria-label={`Delete ${im.name}`}
                                  onClick={() => onRemoveImage(im.id)}
                                  className="p-0.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Upload 3D Mesh / CAD / Engine JSON Files */}
                <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2">
                  <div className="text-emerald-300 font-semibold">3D MESH &amp; ENGINE FILES (.STL, .OBJ, .GLTF, .GLB, .JSON, .SC)</div>
                  <button
                    type="button"
                    onClick={() => portalFileInputRef.current?.click()}
                    className="w-full py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-sm cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <FileBox className="w-3.5 h-3.5" />
                    Upload 3D / Engine File
                  </button>

                  {uploaded3dFiles.length === 0 ? (
                    <div className="text-[10px] text-slate-400">
                      Upload .stl, .obj, .gltf, .glb meshes to inspect &amp; render inside the 3D scene, or .json parametric engine specs to reshape the assembly.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {uploaded3dFiles.map((f) => {
                        const isActive = active3dFileId === f.id;
                        return (
                          <div
                            key={f.id}
                            className={`p-2 rounded-sm border flex items-center justify-between gap-2 ${
                              isActive ? 'bg-emerald-950/30 border-emerald-400' : 'bg-[#090d12] border-[#1d2a3b]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-slate-100 font-semibold truncate">{f.name}</div>
                              <div className="text-[9px] text-slate-400">
                                .{f.format.toUpperCase()} · {(f.sizeBytes / 1024).toFixed(1)} KB
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {f.format !== 'json' && f.format !== 'sc' && (
                                <button
                                  type="button"
                                  onClick={() => onSelect3dFile?.(isActive ? null : f.id)}
                                  className={`px-2 py-0.5 text-[9px] rounded-xs border cursor-pointer ${
                                    isActive ? 'bg-emerald-400 text-slate-950 border-emerald-300 font-bold' : 'border-[#263549] text-emerald-300'
                                  }`}
                                >
                                  {isActive ? 'Loaded' : 'Render'}
                                </button>
                              )}
                              {onRemove3dFile && (
                                <button
                                  type="button"
                                  aria-label={`Remove ${f.name}`}
                                  onClick={() => onRemove3dFile(f.id)}
                                  className="p-0.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {panelTab === 'output' && (
              <>
                <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2 font-mono text-[11px]">
                  <div className="text-sky-300 font-semibold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> STILL OUTPUT & RENDER QUEUE
                  </div>

                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => handleQueueStill('1080p')}
                      className="w-full py-2 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold rounded-sm cursor-pointer"
                    >
                      Render 1080p Still (1920×1080 PNG)
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQueueStill('4K')}
                      className={`w-full py-2 rounded-sm border font-semibold cursor-pointer ${
                        canDo4k
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 hover:bg-emerald-500/30'
                          : 'bg-[#090d12] border-amber-500/40 text-amber-300'
                      }`}
                    >
                      {canDo4k
                        ? 'Render 4K Still (3840×2160 PNG)'
                        : '4K Still (3840×2160) — needs Recommended tier or better'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQueueStill('8K')}
                      className={`w-full py-2 rounded-sm border font-semibold cursor-pointer ${
                        canDo8k
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 hover:bg-emerald-500/30'
                          : 'bg-[#090d12] border-amber-500/40 text-amber-300'
                      }`}
                    >
                      {canDo8k
                        ? 'Render 8K Still (7680×4320 PNG)'
                        : '8K Still (7680×4320) — needs 8K Studio tier'}
                    </button>

                    <button
                      type="button"
                      data-testid="render-export-hdr-btn"
                      onClick={() => {
                        const hdrBytes = hdrExportFnRef.current?.();
                        if (!hdrBytes) {
                          setRenderNotice('Unable to capture Radiance .hdr buffer right now.');
                          return;
                        }
                        const blob = new Blob([new Uint8Array(hdrBytes)], { type: 'image/vnd.radiance' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `polyforge_${loadedEngineSpec?.id ?? 'sbc350'}_linear.hdr`;
                        a.click();
                        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                        setRenderNotice(
                          `Exported 32-bit Radiance .HDR (${(hdrBytes.byteLength / 1024).toFixed(1)} KB linear RGBE).`,
                        );
                      }}
                      className="w-full py-2 rounded-sm border border-amber-500/60 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-semibold cursor-pointer"
                    >
                      Export Linear 32-bit Radiance .HDR
                    </button>

                    <button
                      type="button"
                      data-testid="render-export-glb-btn"
                      onClick={async () => {
                        const blob = await glbExportFnRef.current?.();
                        if (!blob) {
                          setRenderNotice('Unable to serialize scene .glb right now.');
                          return;
                        }
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `polyforge_${loadedEngineSpec?.id ?? 'sbc350'}_ar_vr.glb`;
                        a.click();
                        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                        setRenderNotice('Exported binary glTF (.glb) for Apple AR Quick Look, Android Scene Viewer & WebXR.');
                      }}
                      className="w-full py-2 rounded-sm border border-cyan-500/60 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 font-semibold cursor-pointer"
                    >
                      Export AR/VR Ready .glb (PBR Scene)
                    </button>
                  </div>

                  <div className="p-2 bg-[#090d12] border border-[#1f2c3d] rounded-sm text-[10px] space-y-1">
                    <div className="text-emerald-300 font-semibold">
                      ACTIVE PIPELINE: 16-bit HalfFloat HDR Framebuffer + ACES Filmic · Still Accumulation · Radiance .HDR RGBE · Binary .GLB (AR/VR)
                    </div>
                    <div className="text-amber-300/90">
                      NOT YET WORKING: OpenEXR (.exr) binary encoder, BVH path-tracing, multi-bounce GI, refractive caustics, OpenImageDenoise &amp; live headset WebXR session are not yet built.
                    </div>
                  </div>
                </div>

                {/* Render Queue List */}
                <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2 font-mono text-[11px]">
                  <div className="text-slate-300 font-semibold flex items-center justify-between">
                    <span>RENDER QUEUE ({renderQueue.length})</span>
                    <Layers className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  {renderQueue.length === 0 ? (
                    <p className="text-[10px] text-slate-500">Queue empty — click a resolution above to render a still frame.</p>
                  ) : (
                    <div className="space-y-2">
                      {renderQueue.map((item) => (
                        <div key={item.id} className="p-2 bg-[#090d12] border border-[#1f2c3d] rounded-sm space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-200 truncate">{item.label}</span>
                            <span className="text-emerald-300 flex items-center gap-1 text-[10px]">
                              <Check className="w-3 h-3" /> {item.status}
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-[#182230] rounded-xs overflow-hidden">
                            <div className="h-full bg-emerald-400" style={{ width: `${item.progress}%` }} />
                          </div>
                          {item.status === 'Completed' && item.dataUrl && (
                            <a
                              href={item.dataUrl}
                              download={`polyforge_render_${item.resolution.toLowerCase()}.png`}
                              className="inline-flex items-center gap-1 text-[10px] text-sky-300 hover:underline"
                            >
                              <Download className="w-3 h-3" /> Download {item.resolution} PNG
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
