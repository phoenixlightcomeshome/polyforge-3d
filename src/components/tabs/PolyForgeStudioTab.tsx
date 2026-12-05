import { Box, Compass, Cpu, Film, Layers, Sparkles } from 'lucide-react';
import { SPACE_PART_TEMPLATES } from '../../data/aerospaceData';
import {
  HardwareCheckResult,
  PolyForgeStudioState,
  StudioModuleId,
} from '../../types/polyforgeStudio';
import {
  EvaluatedSolidSpecs,
  formatUnitValue,
} from '../../utils/studioEngine';
import { ParametricEngineSpec } from '../../data/parametricEngines';
import { AutoPartKnowledgeItem } from '../../data/autoPartsKnowledge';
import { Uploaded3dFileAsset, UploadedImageAsset } from '../../data/sharedAssets';
import { ModelerModule } from '../studio/ModelerModule';
import { DraftModule } from '../studio/DraftModule';
import { WorkspaceModule } from '../studio/WorkspaceModule';
import { RenderModule } from '../studio/RenderModule';
import { VideoModule } from '../studio/VideoModule';
import { HardwareCapabilitiesPanel } from '../studio/HardwareCapabilitiesPanel';

interface PolyForgeStudioTabProps {
  studioState: PolyForgeStudioState;
  solidSpecs: EvaluatedSolidSpecs;
  hardwareCheck: HardwareCheckResult;
  activeModule: StudioModuleId;
  onChangeModule: (mod: StudioModuleId) => void;
  onChangeStudioState: (updater: (prev: PolyForgeStudioState) => PolyForgeStudioState) => void;
  onRefreshHardware: () => void;
  onJumpToBenchFea?: () => void;
  loadedEngineSpec?: ParametricEngineSpec;
  onLoadCustomEngineSpec?: (spec: ParametricEngineSpec) => void;
  loadedAutoPart?: AutoPartKnowledgeItem | null;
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

const STUDIO_MODULES: Array<{
  id: StudioModuleId;
  num: string;
  label: string;
  subtitle: string;
  icon: typeof Box;
}> = [
  { id: 'modeler', num: '1', label: 'PolyForge Modeler', subtitle: 'Parametric CAD (SolidCraft)', icon: Box },
  { id: 'draft', num: '2', label: 'PolyForge Draft', subtitle: '2D Drafting (QCAD)', icon: Compass },
  { id: 'workspace', num: '3', label: 'PolyForge Workspace', subtitle: 'FEA · CAM · Quality', icon: Layers },
  { id: 'render', num: '4', label: 'PolyForge Render', subtitle: 'PBR · HDRI · 4K/8K', icon: Sparkles },
  { id: 'video', num: '5', label: 'PolyForge Video', subtitle: 'Timeline · Shots · Export', icon: Film },
  { id: 'hardware', num: '6', label: 'Hardware Capabilities', subtitle: 'Live Check & Tiers', icon: Cpu },
];

export function PolyForgeStudioTab({
  studioState,
  solidSpecs,
  hardwareCheck,
  activeModule,
  onChangeModule,
  onChangeStudioState,
  onRefreshHardware,
  onJumpToBenchFea,
  loadedEngineSpec,
  onLoadCustomEngineSpec,
  loadedAutoPart = null,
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
}: PolyForgeStudioTabProps) {
  const activeSpacePart = SPACE_PART_TEMPLATES.find((t) => t.id === studioState.activeSpacePartId);
  const active3dFile = uploaded3dFiles.find((f) => f.id === active3dFileId) ?? null;

  return (
    <div className="space-y-3">
      {/* Unified Studio Header & Live Cross-Module Sync Strip */}
      <div className="border border-[#243244] bg-[#0b1017] rounded-md overflow-hidden">
        <div className="px-4 py-2.5 bg-[#101721] border-b border-[#243244] flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-sm font-bold text-slate-100">
              POLYFORGE STUDIO — UNIFIED CAD · DRAFT · FEA/CAM · RENDER · VIDEO SUITE
            </div>
            <div className="font-mono text-[11px] text-slate-400">
              Single shared model state across PolyForge Studio &amp; Aerospace Studio: edits rebuild Modeler, Draft, Workspace, Render &amp; Video live.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
            {activeSpacePart && (
              <span className="text-amber-300 font-semibold">
                Space Part: {activeSpacePart.name} ({activeSpacePart.partNumber})
              </span>
            )}
            <span className="text-sky-300">
              Solid: {formatUnitValue(solidSpecs.widthIn, studioState.units)} ×{' '}
              {formatUnitValue(solidSpecs.heightIn, studioState.units)} ×{' '}
              {formatUnitValue(solidSpecs.depthIn, studioState.units)}
            </span>
            <span className="text-slate-400">Vol: {solidSpecs.volumeIn3} in³</span>
            <span className="text-amber-300">
              Config: {studioState.activeConfig === 'verified-baseline' ? "Ray's Verified Baseline (SOURCED)" : 'Rev B Prototype (CONCEPT)'}
            </span>
            <span className="text-emerald-300">
              Tier: {hardwareCheck.detectedTier}
            </span>
          </div>
        </div>

        {/* 6-Module Navigation Strip */}
        <div
          role="tablist"
          aria-label="PolyForge Studio Modules"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1 p-2 bg-[#0d131c]"
        >
          {STUDIO_MODULES.map((m) => {
            const Icon = m.icon;
            const active = activeModule === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeModule(m.id)}
                className={`px-3 py-2 rounded-sm border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                    : 'bg-[#101721] border-[#223043] text-slate-400 hover:text-slate-100 hover:border-slate-500'
                }`}
              >
                <div className="flex items-center gap-1.5 font-mono text-xs font-semibold">
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-sky-300' : 'text-slate-500'}`} />
                  <span>
                    {m.num}) {m.label}
                  </span>
                </div>
                <div className="font-mono text-[10px] text-slate-400 truncate mt-0.5">{m.subtitle}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Studio Module */}
      {activeModule === 'modeler' && (
        <ModelerModule
          state={studioState}
          solidSpecs={solidSpecs}
          onChangeState={onChangeStudioState}
          loadedEngineSpec={loadedEngineSpec}
          uploadedImages={uploadedImages}
          activeTextureImageId={activeTextureImageId}
          onUploadImage={onUploadImage}
          onSelectTextureImage={onSelectTextureImage}
          onRemoveImage={onRemoveImage}
          active3dFile={active3dFile}
        />
      )}
      {activeModule === 'draft' && (
        <DraftModule
          studioState={studioState}
          solidSpecs={solidSpecs}
        />
      )}
      {activeModule === 'workspace' && (
        <WorkspaceModule
          state={studioState}
          solidSpecs={solidSpecs}
          hardwareCheck={hardwareCheck}
          onChangeState={onChangeStudioState}
          onJumpToBenchFea={onJumpToBenchFea}
          loadedEngineSpec={loadedEngineSpec}
          loadedAutoPart={loadedAutoPart}
        />
      )}
      {activeModule === 'render' && (
        <RenderModule
          state={studioState}
          solidSpecs={solidSpecs}
          hardwareCheck={hardwareCheck}
          onChangeState={onChangeStudioState}
          loadedEngineSpec={loadedEngineSpec}
          onLoadCustomEngineSpec={onLoadCustomEngineSpec}
          uploadedImages={uploadedImages}
          onUploadImage={onUploadImage}
          onRemoveImage={onRemoveImage}
          activeTextureImageId={activeTextureImageId}
          onSelectTextureImage={onSelectTextureImage}
          activeBackdropImageId={activeBackdropImageId}
          onSelectBackdropImage={onSelectBackdropImage}
          uploaded3dFiles={uploaded3dFiles}
          active3dFileId={active3dFileId}
          onUpload3dFile={onUpload3dFile}
          onSelect3dFile={onSelect3dFile}
          onRemove3dFile={onRemove3dFile}
        />
      )}
      {activeModule === 'video' && (
        <VideoModule
          state={studioState}
          solidSpecs={solidSpecs}
          hardwareCheck={hardwareCheck}
          onChangeState={onChangeStudioState}
          loadedEngineSpec={loadedEngineSpec}
        />
      )}
      {activeModule === 'hardware' && (
        <HardwareCapabilitiesPanel
          hardwareCheck={hardwareCheck}
          onRefreshCheck={onRefreshHardware}
        />
      )}
    </div>
  );
}
