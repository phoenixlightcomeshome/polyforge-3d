import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Film,
  Layers,
  Pause,
  Play,
  Plus,
  RotateCw,
  Scissors,
  Sliders,
  Trash2,
} from 'lucide-react';
import { ParametricEngineSpec } from '../../data/parametricEngines';
import {
  HardwareCheckResult,
  PolyForgeStudioState,
  VideoKeyframe,
  VideoQueueItem,
  VideoTrackId,
} from '../../types/polyforgeStudio';
import {
  EvaluatedSolidSpecs,
  resolveStudioPreviewSubject,
  StudioSceneSubject,
} from '../../utils/studioEngine';
import { StudioCameraPreset, StudioModelerViewport } from './StudioModelerViewport';

interface VideoModuleProps {
  state: PolyForgeStudioState;
  solidSpecs: EvaluatedSolidSpecs;
  hardwareCheck: HardwareCheckResult;
  onChangeState: (updater: (prev: PolyForgeStudioState) => PolyForgeStudioState) => void;
  loadedEngineSpec?: ParametricEngineSpec;
}

const INITIAL_KEYFRAMES: VideoKeyframe[] = [
  { id: 'kf-1', track: 'Camera', timeSec: 0.5, label: 'Hero Iso Intro' },
  { id: 'kf-2', track: 'Camera', timeSec: 4.5, label: 'Orbit Reveal' },
  { id: 'kf-3', track: 'Parts', timeSec: 2.0, label: 'Explode 0%' },
  { id: 'kf-4', track: 'Parts', timeSec: 6.5, label: 'Explode 75%' },
  { id: 'kf-5', track: 'Effects', timeSec: 1.0, label: 'Title Card In' },
  { id: 'kf-6', track: 'Effects', timeSec: 8.5, label: 'Fade Out' },
];

export function VideoModule({
  state,
  solidSpecs,
  hardwareCheck,
  onChangeState,
  loadedEngineSpec,
}: VideoModuleProps) {
  const durationSec = 10;
  const [timelinePlaying, setTimelinePlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [keyframes, setKeyframes] = useState<VideoKeyframe[]>(INITIAL_KEYFRAMES);
  const [draggingKfId, setDraggingKfId] = useState<string | null>(null);

  // Shots state
  const [turntableSpeed, setTurntableSpeed] = useState<number>(1.0);
  const [turntableDir, setTurntableDir] = useState<'CW' | 'CCW'>('CW');
  const [sectionSweepPlaying, setSectionSweepPlaying] = useState(false);
  const [lightingAnimPlaying, setLightingAnimPlaying] = useState(false);
  const [cameraMovePreset, setCameraMovePreset] = useState<'None' | 'Dolly' | 'Orbit' | 'Crane'>('Orbit');
  const [cameraPreset, setCameraPreset] = useState<StudioCameraPreset>('ISO');
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [sceneSubjectOverride, setSceneSubjectOverride] = useState<'auto' | StudioSceneSubject>('auto');
  const effectiveSceneSubject = resolveStudioPreviewSubject({
    moduleKind: 'video',
    selectedPartId: state.selectedPartId,
    activeSpacePartId: state.activeSpacePartId,
    override: sceneSubjectOverride,
  });

  // Fly-through waypoints
  const [waypoints, setWaypoints] = useState<Array<{ pos: [number, number, number]; target: [number, number, number] }>>([
    { pos: [4.8, 3.2, 4.9], target: [0, 1.35, 0.35] },
    { pos: [0.0, 2.2, 6.0], target: [0, 1.35, 0.35] },
    { pos: [-4.4, 3.4, 4.1], target: [0, 1.35, 0.35] },
  ]);
  const [flyPlaying, setFlyPlaying] = useState(false);

  // Export settings & Render Queue
  const [exportFormat, setExportFormat] = useState<'MP4' | 'WebM'>('WebM');
  const [exportRes, setExportRes] = useState<'1080p' | '4K' | '8K'>('1080p');
  const [exportFps, setExportFps] = useState<24 | 30 | 60>(30);
  const [videoQueue, setVideoQueue] = useState<VideoQueueItem[]>([]);
  const [videoNotice, setVideoNotice] = useState('');
  const [recordingWebm, setRecordingWebm] = useState(false);
  const captureFnRef = useRef<((w: number, h: number) => string | null) | null>(null);
  const canvasElemRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const canDo4k = hardwareCheck.detectedTier === 'Recommended' || hardwareCheck.detectedTier === '8K Studio';
  const canDo8k = hardwareCheck.detectedTier === '8K Studio';
  const supportsMediaRecorder =
    typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined';

  const trackRows: VideoTrackId[] = useMemo(() => ['Camera', 'Parts', 'Effects'], []);

  // Timeline playback loop
  useEffect(() => {
    if (!timelinePlaying && !sectionSweepPlaying && !lightingAnimPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (timelinePlaying) {
        setPlayheadSec((prev) => {
          const next = (prev + dt * turntableSpeed * state.slowMoFactor) % durationSec;
          return Number(next.toFixed(2));
        });
      }

      if (sectionSweepPlaying || lightingAnimPlaying) {
        onChangeState((prev) => ({
          ...prev,
          sectionCutPos: sectionSweepPlaying
            ? Number((((prev.sectionCutPos + dt * 0.45 + 1) % 2) - 1).toFixed(2))
            : prev.sectionCutPos,
          hdriRotationDeg: lightingAnimPlaying
            ? Math.round((prev.hdriRotationDeg + dt * 28) % 360)
            : prev.hdriRotationDeg,
        }));
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [timelinePlaying, sectionSweepPlaying, lightingAnimPlaying, turntableSpeed, state.slowMoFactor, onChangeState]);

  const handleTrackPointerDown = (track: VideoTrackId, e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingKfId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const timeSec = Number((frac * durationSec).toFixed(2));
    setPlayheadSec(timeSec);
    // Add keyframe on double click or shift-click; regular click scrubs playhead
    if (e.detail >= 2 || e.shiftKey) {
      setKeyframes((prev) => [
        ...prev,
        { id: `kf-${Date.now()}`, track, timeSec, label: `${track} @ ${timeSec.toFixed(1)}s` },
      ]);
    }
  };

  const handleAddKeyframeAtPlayhead = (track: VideoTrackId) => {
    setKeyframes((prev) => [
      ...prev,
      {
        id: `kf-${Date.now()}`,
        track,
        timeSec: Number(playheadSec.toFixed(2)),
        label: `${track} Key (${playheadSec.toFixed(1)}s)`,
      },
    ]);
  };

  const handleToggleWebmRecord = () => {
    if (recordingWebm && recorderRef.current) {
      recorderRef.current.stop();
      setRecordingWebm(false);
      return;
    }
    const canvas = canvasElemRef.current;
    if (!canvas || !supportsMediaRecorder || typeof canvas.captureStream !== 'function') {
      setVideoNotice('Browser canvas MediaRecorder is unavailable here — use Keyframe Preview PNG below.');
      return;
    }
    try {
      const stream = canvas.captureStream(exportFps);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const chunks: BlobPart[] = [];
      const rec = new MediaRecorder(stream, { mimeType });
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const itemId = `vid-${Date.now()}`;
        setVideoQueue((prev) => [
          {
            id: itemId,
            label: `Live WebM Clip @ ${exportFps}fps`,
            resolution: '1080p',
            fps: exportFps,
            status: 'Completed',
            progress: 100,
            estTimeSec: 0,
            downloadUrl: url,
          },
          ...prev,
        ]);
        setVideoNotice('Recorded live WebM video clip ready for download.');
      };
      recorderRef.current = rec;
      rec.start();
      setRecordingWebm(true);
      setVideoNotice(`Recording live WebM stream at ${exportFps}fps... click Stop Recording when done.`);
    } catch {
      setVideoNotice('Unable to start MediaRecorder in this browser environment.');
    }
  };

  const handleQueueVideoExport = () => {
    if (exportFormat === 'MP4') {
      setVideoNotice('MP4 (H.264/HEVC) encoding is NOT YET WORKING in browser-only mode. Use "Record Live WebM" or export Keyframe PNG preview.');
      return;
    }
    if (exportRes === '4K' && !canDo4k) {
      setVideoNotice('4K video export needs Recommended tier or better.');
      return;
    }
    if (exportRes === '8K' && !canDo8k) {
      setVideoNotice('8K video export needs 8K Studio tier. 8K is heavy and slow and needs a capable machine.');
      return;
    }

    const estTimeSec =
      exportRes === '8K' ? 240 : exportRes === '4K' ? 45 : Math.round(10 * (exportFps / 30));
    const jobId = `vid-${Date.now()}`;
    const shotData = captureFnRef.current?.(1280, 720) ?? undefined;
    const newJob: VideoQueueItem = {
      id: jobId,
      label: `Keyframe Snapshot · ${exportRes} @ ${exportFps}fps (${cameraMovePreset})`,
      resolution: exportRes,
      fps: exportFps,
      status: 'Completed',
      progress: 100,
      estTimeSec,
      downloadUrl: shotData,
    };
    setVideoQueue((prev) => [newJob, ...prev]);
    setVideoNotice(`Captured Keyframe Snapshot PNG (${exportRes}). For multi-frame video, use Record Live WebM.`);
  };

  const selectedPart = state.parts.find((p) => p.id === state.selectedPartId) ?? state.parts[0];
  const fadeOpacity =
    timelinePlaying && state.fadeInOut && playheadSec < 1
      ? 1 - playheadSec
      : timelinePlaying && state.fadeInOut && playheadSec > durationSec - 1
        ? playheadSec - (durationSec - 1)
        : 0;

  return (
    <div className="space-y-3">
      {/* Top Transport & Honest 8K Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border border-[#243244] bg-[#101721] rounded-md">
        <div className="flex items-center gap-2">
          <Film className="w-4 h-4 text-sky-400" />
          <div>
            <h2 className="font-mono text-sm font-bold text-slate-100">
              POLYFORGE VIDEO — MOTION TIMELINE & CINEMATIC SHOTS
            </h2>
            <p className="font-mono text-[11px] text-amber-300">
              8K is heavy and slow and needs a capable machine.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <button
            type="button"
            data-testid="video-isolation-toggle"
            onClick={() =>
              setSceneSubjectOverride((prev) => {
                if (prev === 'auto') {
                  return effectiveSceneSubject === 'space-part-only' ? 'full-studio' : 'space-part-only';
                }
                return 'auto';
              })
            }
            className={`px-2.5 py-1.5 rounded-sm border cursor-pointer ${
              effectiveSceneSubject === 'space-part-only'
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-sky-500/15 border-sky-400 text-sky-200'
            }`}
          >
            {effectiveSceneSubject === 'space-part-only' ? 'Solo Space Part' : 'Full SBC 350 Studio'}
          </button>
          <button
            type="button"
            onClick={() => {
              const nextPlay = !timelinePlaying;
              setTimelinePlaying(nextPlay);
              onChangeState((prev) => ({
                ...prev,
                runCyclePlaying: nextPlay ? prev.runCyclePlaying : false,
              }));
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold rounded-sm cursor-pointer"
          >
            {timelinePlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {timelinePlaying ? 'Pause Timeline' : 'Play Sequence'}
          </button>
          <span className="px-2.5 py-1.5 bg-[#0b1017] border border-[#263549] rounded-sm text-sky-300 tabular-nums">
            {playheadSec.toFixed(2)}s / {durationSec.toFixed(1)}s
          </span>
        </div>
      </div>

      {/* Main Split: 3D Video Viewport | Shots, Effects & Export Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_410px] gap-3">
        <div className="space-y-2">
          <div className="relative">
            <StudioModelerViewport
              studioState={state}
              solidSpecs={solidSpecs}
              activeEngineSpec={loadedEngineSpec}
              sceneSubject={effectiveSceneSubject}
              viewMode="PBR"
              cameraPreset={cameraPreset}
              presetTrigger={presetTrigger}
              flythroughWaypoints={waypoints}
              flythroughPlaying={flyPlaying}
              onSelectPart={(id) => id && onChangeState((prev) => ({ ...prev, selectedPartId: id }))}
              onRegisterCapture={(fn) => {
                captureFnRef.current = fn;
              }}
              onRegisterCanvas={(el) => {
                canvasElemRef.current = el;
              }}
              heightClass="h-[420px]"
            />
            {fadeOpacity > 0.02 && (
              <div
                className="pointer-events-none absolute inset-0 bg-black rounded-sm"
                style={{ opacity: Math.min(0.9, fadeOpacity) }}
              />
            )}
          </div>
        </div>

        {/* Right: Shots + Effects + Export */}
        <aside className="border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-3 overflow-y-auto max-h-[430px] font-mono text-[11px]">
          {/* Shots */}
          <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2">
            <div className="text-sky-300 font-semibold flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5" /> SHOTS (TURNTABLE / EXPLODED / FLY / SECTION / RUN CYCLE)
            </div>

            {/* Turntable 360° */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1d2a3b] pt-2">
              <button
                type="button"
                onClick={() => onChangeState((prev) => ({ ...prev, turntableAuto: !prev.turntableAuto }))}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm border cursor-pointer ${
                  state.turntableAuto
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-[#090d12] border-[#263549] text-slate-300'
                }`}
              >
                <RotateCw className="w-3 h-3" /> Turntable 360°
              </button>
              <button
                type="button"
                onClick={() => setTurntableDir((d) => (d === 'CW' ? 'CCW' : 'CW'))}
                className="px-2 py-1 bg-[#090d12] border border-[#263549] rounded-sm text-slate-300 cursor-pointer"
              >
                Dir: {turntableDir}
              </button>
              <div className="flex items-center gap-1.5 flex-1">
                <span className="text-[10px] text-slate-400">Speed</span>
                <input
                  type="range"
                  min={0.25}
                  max={3}
                  step={0.25}
                  value={turntableSpeed}
                  onChange={(e) => setTurntableSpeed(Number(e.target.value))}
                  className="w-full accent-sky-400"
                />
              </div>
            </div>

            {/* Exploded View 0-100% */}
            <label className="block space-y-0.5 border-t border-[#1d2a3b] pt-2">
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>Exploded View (Staggered Parts)</span>
                <span className="text-amber-300 font-bold">{state.explodeFactor}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={state.explodeFactor}
                onChange={(e) =>
                  onChangeState((prev) => ({ ...prev, explodeFactor: Number(e.target.value) }))
                }
                className="w-full accent-amber-400"
              />
            </label>

            {/* Fly-through Waypoints */}
            <div className="space-y-1 border-t border-[#1d2a3b] pt-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-400">Fly-Through Waypoints ({waypoints.length})</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setWaypoints((prev) => [
                        ...prev,
                        { pos: [2.8, 4.1, -3.8], target: [0, 1.35, 0.35] },
                      ])
                    }
                    className="px-1.5 py-0.5 bg-[#090d12] border border-[#263549] text-sky-300 rounded-sm cursor-pointer"
                  >
                    + Waypoint
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlyPlaying((f) => !f)}
                    className={`px-2 py-0.5 rounded-sm border cursor-pointer ${
                      flyPlaying
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-[#090d12] border-[#263549] text-slate-300'
                    }`}
                  >
                    {flyPlaying ? 'Stop Fly' : 'Play Fly'}
                  </button>
                </div>
              </div>
            </div>

            {/* Section Cut Sweep */}
            <div className="space-y-1 border-t border-[#1d2a3b] pt-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    onChangeState((prev) => ({ ...prev, sectionCutEnabled: !prev.sectionCutEnabled }))
                  }
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm border cursor-pointer ${
                    state.sectionCutEnabled
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#090d12] border-[#263549] text-slate-300'
                  }`}
                >
                  <Scissors className="w-3 h-3" /> Section Cut
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeState((prev) => ({ ...prev, sectionCutEnabled: true }));
                    setSectionSweepPlaying((s) => !s);
                  }}
                  className={`px-2 py-1 rounded-sm border cursor-pointer ${
                    sectionSweepPlaying
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#090d12] border-[#263549] text-slate-300'
                  }`}
                >
                  {sectionSweepPlaying ? 'Stop Sweep' : 'Animate Sweep'}
                </button>
              </div>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={state.sectionCutPos}
                onChange={(e) =>
                  onChangeState((prev) => ({ ...prev, sectionCutPos: Number(e.target.value), sectionCutEnabled: true }))
                }
                className="w-full accent-sky-400"
              />
            </div>

            {/* Run Cycle + Slow Motion */}
            <div className="space-y-1.5 border-t border-[#1d2a3b] pt-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    onChangeState((prev) => ({ ...prev, runCyclePlaying: !prev.runCyclePlaying }))
                  }
                  className={`px-2.5 py-1 rounded-sm border font-semibold cursor-pointer ${
                    state.runCyclePlaying
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-[#090d12] border-[#263549] text-slate-200'
                  }`}
                >
                  {state.runCyclePlaying ? 'Stop Run Cycle' : 'Play Run Cycle'}
                </button>
                <div className="flex items-center gap-1">
                  {([0.25, 0.5, 1] as const).map((sm) => (
                    <button
                      key={sm}
                      type="button"
                      onClick={() => onChangeState((prev) => ({ ...prev, slowMoFactor: sm }))}
                      className={`px-1.5 py-0.5 rounded-sm border cursor-pointer ${
                        state.slowMoFactor === sm
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-[#090d12] border-[#263549] text-slate-400'
                      }`}
                    >
                      {sm === 1 ? '1×' : `${sm}× Slow-Mo`}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2 text-[10px] text-slate-400">
                <span>RPM: {state.runCycleRpm}</span>
                <input
                  type="range"
                  min={600}
                  max={6200}
                  step={100}
                  value={state.runCycleRpm}
                  onChange={(e) =>
                    onChangeState((prev) => ({ ...prev, runCycleRpm: Number(e.target.value) }))
                  }
                  className="flex-1 accent-emerald-400"
                />
              </div>
            </div>
          </div>

          {/* Effects */}
          <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2">
            <div className="text-amber-300 font-semibold flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" /> VISUAL EFFECTS & TITLE CARDS
            </div>

            {/* Ghosted / X-Ray per-part opacity */}
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>Ghosted / X-Ray Opacity ({selectedPart?.name})</span>
                <span className="text-sky-300">{Math.round((selectedPart?.opacity ?? 1) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={selectedPart?.opacity ?? 1}
                onChange={(e) => {
                  const op = Number(e.target.value);
                  onChangeState((prev) => ({
                    ...prev,
                    parts: prev.parts.map((p) =>
                      p.id === prev.selectedPartId ? { ...p, opacity: op } : p,
                    ),
                  }));
                }}
                className="w-full accent-sky-400"
              />
            </label>

            {/* Camera Move Presets */}
            <div className="flex items-center gap-1 text-[10px]">
              <span className="text-slate-400 mr-1">Move:</span>
              {(['Dolly', 'Orbit', 'Crane'] as const).map((mv) => (
                <button
                  key={mv}
                  type="button"
                  onClick={() => {
                    setCameraMovePreset(mv);
                    setCameraPreset(mv === 'Dolly' ? 'FRONT' : mv === 'Crane' ? 'TOP' : 'ISO');
                    setPresetTrigger((n) => n + 1);
                  }}
                  className={`px-2 py-0.5 rounded-sm border cursor-pointer ${
                    cameraMovePreset === mv
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#090d12] border-[#263549] text-slate-400'
                  }`}
                >
                  {mv}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <button
                type="button"
                onClick={() => onChangeState((prev) => ({ ...prev, dofEnabled: !prev.dofEnabled }))}
                className={`py-1 rounded-sm border cursor-pointer ${
                  state.dofEnabled
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-[#090d12] border-[#263549] text-slate-400'
                }`}
              >
                DOF Blur: {state.dofEnabled ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => setLightingAnimPlaying((l) => !l)}
                className={`py-1 rounded-sm border cursor-pointer ${
                  lightingAnimPlaying
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-[#090d12] border-[#263549] text-slate-400'
                }`}
              >
                Animate Lighting
              </button>
              <button
                type="button"
                onClick={() => onChangeState((prev) => ({ ...prev, fadeInOut: !prev.fadeInOut }))}
                className={`py-1 rounded-sm border cursor-pointer ${
                  state.fadeInOut
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-[#090d12] border-[#263549] text-slate-400'
                }`}
              >
                Fade In / Fade Out
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeState((prev) => ({ ...prev, titleCardEnabled: !prev.titleCardEnabled }))
                }
                className={`py-1 rounded-sm border cursor-pointer ${
                  state.titleCardEnabled
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-[#090d12] border-[#263549] text-slate-400'
                }`}
              >
                Title Card: {state.titleCardEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <label className="block space-y-0.5">
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>Motion Blur Shutter</span>
                <span>{Math.round(state.motionBlurShutter * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={state.motionBlurShutter}
                onChange={(e) =>
                  onChangeState((prev) => ({ ...prev, motionBlurShutter: Number(e.target.value) }))
                }
                className="w-full accent-sky-400"
              />
            </label>

            <input
              type="text"
              value={state.titleCardText}
              onChange={(e) =>
                onChangeState((prev) => ({ ...prev, titleCardText: e.target.value }))
              }
              placeholder="Editable Title Card Text..."
              className="w-full bg-[#090d12] border border-[#263549] rounded-sm px-2 py-1 text-slate-100"
            />
          </div>

          {/* Video Export & Render Queue */}
          <div className="p-2.5 bg-[#101721] border border-[#243244] rounded-sm space-y-2">
            <div className="text-emerald-300 font-semibold flex items-center justify-between">
              <span>EXPORT ({exportFormat} @ {exportRes} · {exportFps}fps)</span>
            </div>

            <div className="flex items-center gap-1 text-[10px]">
              {(['WebM', 'MP4'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setExportFormat(fmt)}
                  className={`px-2 py-1 rounded-sm border cursor-pointer ${
                    exportFormat === fmt
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#090d12] border-[#263549] text-slate-400'
                  }`}
                >
                  {fmt}
                </button>
              ))}
              {(['1080p', '4K', '8K'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setExportRes(r)}
                  className={`px-2 py-1 rounded-sm border cursor-pointer ${
                    exportRes === r
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#090d12] border-[#263549] text-slate-400'
                  }`}
                >
                  {r}
                </button>
              ))}
              {([24, 30, 60] as const).map((fps) => (
                <button
                  key={fps}
                  type="button"
                  onClick={() => setExportFps(fps)}
                  className={`px-1.5 py-1 rounded-sm border cursor-pointer ${
                    exportFps === fps
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#090d12] border-[#263549] text-slate-400'
                  }`}
                >
                  {fps}fps
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="video-record-webm-btn"
                onClick={handleToggleWebmRecord}
                className={`py-1.5 font-bold rounded-sm cursor-pointer ${
                  recordingWebm
                    ? 'bg-rose-500 text-slate-950'
                    : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                }`}
              >
                {recordingWebm ? 'Stop WebM Rec' : 'Record Live WebM'}
              </button>
              <button
                type="button"
                onClick={handleQueueVideoExport}
                className={`py-1.5 font-bold rounded-sm cursor-pointer ${
                  exportFormat === 'MP4'
                    ? 'bg-[#161f2b] border border-amber-500/40 text-amber-300'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                }`}
              >
                {exportFormat === 'MP4'
                  ? 'MP4 (Not Built Yet)'
                  : exportRes === '4K' && !canDo4k
                    ? '4K — needs Rec. tier'
                    : exportRes === '8K' && !canDo8k
                      ? '8K — needs 8K tier'
                      : `Capture Keyframe (${exportRes})`}
              </button>
            </div>
            <div className="text-[9px] text-amber-300/90">
              Live WebM records viewport stream natively; MP4 (H.264/HEVC) muxing is NOT YET WORKING in browser-only build.
            </div>

            {videoNotice && <div className="text-[10px] text-amber-200">{videoNotice}</div>}

            {videoQueue.map((vq) => {
              const isWebm = vq.label.startsWith('Live WebM');
              return (
                <div key={vq.id} className="p-2 bg-[#090d12] border border-[#1d2a3b] rounded-sm space-y-1 text-[10px]">
                  <div className="flex justify-between">
                    <span className="text-slate-200">{vq.label}</span>
                    <span className="text-emerald-300">
                      {vq.status}{vq.estTimeSec > 0 ? ` · est ${vq.estTimeSec}s` : ''}
                    </span>
                  </div>
                  <div className="h-1 bg-[#1b2736] rounded-xs overflow-hidden">
                    <div className="h-full bg-emerald-400" style={{ width: `${vq.progress}%` }} />
                  </div>
                  {vq.status === 'Completed' && vq.downloadUrl && (
                    <a
                      href={vq.downloadUrl}
                      download={isWebm ? `polyforge_video_${vq.fps}fps.webm` : `polyforge_video_frame_${vq.resolution}.png`}
                      className="inline-flex items-center gap-1 text-sky-300 hover:underline"
                    >
                      <Download className="w-3 h-3" /> {isWebm ? 'Download WebM Video' : 'Save Keyframe Capture (PNG)'}
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      </div>

      {/* Bottom Interactive Multi-Track Keyframe Timeline */}
      <section className="border border-[#243244] bg-[#0b1017] rounded-md p-3 space-y-2 font-mono text-[11px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-slate-200 font-semibold flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-sky-400" />
            KEYFRAME TIMELINE (Drag diamonds horizontally · Double-click track to add keyframe)
          </span>
          <div className="flex items-center gap-1.5">
            {trackRows.map((tr) => (
              <button
                key={tr}
                type="button"
                onClick={() => handleAddKeyframeAtPlayhead(tr)}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#101721] border border-[#263549] hover:border-sky-400 text-slate-300 text-[10px] rounded-sm cursor-pointer"
              >
                <Plus className="w-3 h-3" /> {tr} Key
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          {trackRows.map((track) => {
            const trackKeys = keyframes.filter((k) => k.track === track);
            return (
              <div key={track} className="grid grid-cols-[90px_1fr] items-center gap-2">
                <div className="text-slate-300 font-semibold">{track}</div>
                <div
                  className="relative h-8 bg-[#101721] border border-[#243244] rounded-sm cursor-pointer select-none"
                  onPointerDown={(e) => handleTrackPointerDown(track, e)}
                  onPointerMove={(e) => {
                    if (!draggingKfId) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                    const nextSec = Number((frac * durationSec).toFixed(2));
                    setKeyframes((prev) =>
                      prev.map((k) => (k.id === draggingKfId ? { ...k, timeSec: nextSec } : k)),
                    );
                  }}
                  onPointerUp={() => setDraggingKfId(null)}
                >
                  {/* Playhead vertical line */}
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-amber-400"
                    style={{ left: `${(playheadSec / durationSec) * 100}%` }}
                  />
                  {/* Keyframe diamonds */}
                  {trackKeys.map((kf) => (
                    <button
                      key={kf.id}
                      type="button"
                      title={`${kf.label} (${kf.timeSec.toFixed(1)}s) — Right-click delete`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setDraggingKfId(kf.id);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setKeyframes((prev) => prev.filter((x) => x.id !== kf.id));
                      }}
                      style={{ left: `${(kf.timeSec / durationSec) * 100}%` }}
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rotate-45 bg-sky-400 border border-slate-950 hover:bg-amber-300 cursor-ew-resize"
                    />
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
