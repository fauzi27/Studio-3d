import React, { useState } from 'react';
import { RotateCcw, Bone, Play, Pause, Navigation, Square, Crosshair } from 'lucide-react';
import { CAMERA_PRESETS } from '../camera/CameraPresets';
import { LIGHTING_PRESETS } from '../core/SceneManager';
import type {
  AudioCategory,
  AudioSnapshot,
  AudioTrackRecord,
  CameraDirectorConfig,
  CameraPresetId,
  CameraSnapshot,
  CameraTrackingMode,
  CameraTransitionMode,
  CharacterTransform,
  ClipRoleMapping,
  InspectorSection,
  LightingConfig,
  LightingPresetId,
  LoadedAssetRecord,
  LocomotionConfig,
  LocomotionSnapshot,
  LocomotionState,
  PlaybackMode,
  PlaybackState,
  ScriptSnapshot,
  Vector3Tuple,
} from '../types/studio';
import { formatDurationShort } from '../utils/format';
import { ScriptPanel } from './ScriptPanel';

interface PropertyPanelProps {
  activeSection: InspectorSection;
  activeCharacter: LoadedAssetRecord | null;
  playback: PlaybackState;
  transform: CharacterTransform;
  locomotion: LocomotionSnapshot;
  moveMode: 'walk' | 'run';
  lighting: LightingConfig;
  camera: CameraSnapshot;
  script: ScriptSnapshot;
  audio: AudioSnapshot;
  activeCameraPreset: CameraPresetId | null;
  cameraFov: number;
  showSkeleton: boolean;
  onSelectSection: (section: InspectorSection) => void;
  onSelectClip: (clipName: string) => void;
  onTogglePlayPause: () => void;
  onTransformChange: (partial: Partial<CharacterTransform>) => void;
  onResetTransform: () => void;
  onChangeMoveMode: (mode: 'walk' | 'run') => void;
  onMoveTo: (x: number, z: number, mode: 'walk' | 'run') => void;
  onStopMovement: () => void;
  onSetLocomotionMode: (mode: LocomotionState) => void;
  onToggleClickToMove: () => void;
  onChangeRoleMap: (partial: Partial<ClipRoleMapping>) => void;
  onChangeLocomotionConfig: (partial: Partial<LocomotionConfig>) => void;
  onToggleSkeleton: () => void;
  onSelectCameraPreset: (presetId: CameraPresetId) => void;
  onResetCamera: () => void;
  onCameraFovChange: (fov: number) => void;
  onSetCameraFocalLength: (mm: number) => void;
  onSetCameraTransitionMode: (mode: CameraTransitionMode) => void;
  onSetCameraTrackingMode: (mode: CameraTrackingMode) => void;
  onUpdateCameraConfig: (partial: Partial<CameraDirectorConfig>) => void;
  onMoveCameraTo: (pos: Vector3Tuple) => void;
  onSetPlaybackMode: (mode: PlaybackMode) => void;
  onPlayScript: () => void;
  onApplyScriptJson: (json: string) => { ok: boolean };
  onResetScript: () => void;
  onJumpToScene: (sceneIndex: number) => void;
  onAddAudioFile: (file: File, category: AudioCategory) => void;
  onRemoveAudioTrack: (id: string) => void;
  onUpdateAudioTrack: (
    id: string,
    partial: Partial<Pick<AudioTrackRecord, 'volume' | 'muted' | 'startTime' | 'loop' | 'category'>>
  ) => void;
  onSetAudioMasterVolume: (volume: number) => void;
  onToggleAudioMute: () => void;
  onSelectLightingPreset: (presetId: LightingPresetId) => void;
  onUpdateLighting: (partial: Partial<LightingConfig>) => void;
}

const SECTIONS: Array<{ id: InspectorSection; label: string }> = [
  { id: 'animation', label: 'Clips' },
  { id: 'transform', label: 'Motion' },
  { id: 'camera', label: 'Camera' },
  { id: 'script', label: 'Script' },
  { id: 'lighting', label: 'Light' },
];

const STAGE_WAYPOINTS: Array<{ label: string; x: number; z: number; span: string }> = [
  { label: 'Center', x: 0, z: 0, span: 'col-span-2' },
  { label: 'Front', x: 0, z: 2.2, span: 'col-span-2' },
  { label: 'Back', x: 0, z: -2.2, span: 'col-span-2' },
  { label: 'Left', x: -2.4, z: 0.4, span: 'col-span-3' },
  { label: 'Right', x: 2.4, z: 0.4, span: 'col-span-3' },
];

const TRACKING_MODES: Array<{ id: CameraTrackingMode; label: string; span: string }> = [
  { id: 'none', label: 'Free', span: 'col-span-2' },
  { id: 'follow', label: 'Follow', span: 'col-span-2' },
  { id: 'orbit', label: 'Orbit', span: 'col-span-2' },
  { id: 'back-tracking', label: 'Back Track', span: 'col-span-3' },
  { id: 'front-tracking', label: 'Front Track', span: 'col-span-3' },
];

const PRIME_LENSES_MM = [24, 35, 50, 85] as const;

export const PropertyPanel: React.FC<PropertyPanelProps> = ({
  activeSection,
  activeCharacter,
  playback,
  transform,
  locomotion,
  moveMode,
  lighting,
  camera,
  script,
  audio,
  activeCameraPreset,
  cameraFov,
  showSkeleton,
  onSelectSection,
  onSelectClip,
  onTogglePlayPause,
  onTransformChange,
  onResetTransform,
  onChangeMoveMode,
  onMoveTo,
  onStopMovement,
  onSetLocomotionMode,
  onToggleClickToMove,
  onChangeRoleMap,
  onChangeLocomotionConfig,
  onToggleSkeleton,
  onSelectCameraPreset,
  onResetCamera,
  onCameraFovChange,
  onSetCameraFocalLength,
  onSetCameraTransitionMode,
  onSetCameraTrackingMode,
  onUpdateCameraConfig,
  onMoveCameraTo,
  onSetPlaybackMode,
  onPlayScript,
  onApplyScriptJson,
  onResetScript,
  onJumpToScene,
  onAddAudioFile,
  onRemoveAudioTrack,
  onUpdateAudioTrack,
  onSetAudioMasterVolume,
  onToggleAudioMute,
  onSelectLightingPreset,
  onUpdateLighting,
}) => {
  const clips = activeCharacter?.metadata.animations ?? [];
  const [targetX, setTargetX] = useState('2.2');
  const [targetZ, setTargetZ] = useState('1.4');
  const [camX, setCamX] = useState('2.8');
  const [camY, setCamY] = useState('1.9');
  const [camZ, setCamZ] = useState('4.4');

  const handleMoveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const x = Number.parseFloat(targetX);
    const z = Number.parseFloat(targetZ);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    onMoveTo(x, z, moveMode);
  };

  const handleCameraMoveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const x = Number.parseFloat(camX);
    const y = Number.parseFloat(camY);
    const z = Number.parseFloat(camZ);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    onMoveCameraTo({ x, y: Math.max(0.2, y), z });
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Compact segmented section selector */}
      <div
        className="grid shrink-0 grid-cols-5 gap-1 border-b border-white/[0.08] bg-[#101318] p-1.5"
        role="tablist"
        aria-label="Inspector sections"
      >
        {SECTIONS.map((sec) => {
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectSection(sec.id)}
              className={`rounded px-1.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#222732] text-zinc-100'
                  : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
              }`}
            >
              {sec.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable active section content */}
      <div className="flex-1 overflow-y-auto p-4 studio-scroll space-y-5">
        {activeSection === 'animation' && (
          <section aria-label="Animation clips" className="space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-zinc-200 tracking-wide">
                  Available Clips
                </h2>
                <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {clips.length}
                </span>
              </div>

              {!activeCharacter ? (
                <p className="rounded-md border border-white/[0.06] bg-[#161920] p-3 text-xs leading-relaxed text-zinc-400">
                  No active character loaded. Import a GLB file to inspect its animation clips.
                </p>
              ) : clips.length === 0 ? (
                <div className="rounded-md border border-white/[0.06] bg-[#161920] p-3.5 space-y-1.5">
                  <p className="text-xs font-medium text-zinc-200">No embedded animations</p>
                  <p className="text-[11px] leading-relaxed text-zinc-400">
                    This GLB model is static (0 animation tracks detected). You can still move, transform, light, and frame it.
                  </p>
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {clips.map((clip) => {
                    const isActive = playback.activeClipName === clip.name;
                    return (
                      <li key={`${clip.index}-${clip.name}`}>
                        <button
                          type="button"
                          onClick={() => {
                            if (isActive) {
                              onTogglePlayPause();
                            } else {
                              onSelectClip(clip.name);
                            }
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left transition-colors min-h-[42px] ${
                            isActive
                              ? 'border-[#e5a00d]/70 bg-[#1f222a]'
                              : 'border-white/[0.06] bg-[#161920] hover:border-white/15 hover:bg-[#1a1e26]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-medium text-zinc-100">
                              {clip.name}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-zinc-400 tabular-nums">
                              <span>{formatDurationShort(clip.duration)}</span>
                              <span className="text-zinc-600" aria-hidden="true">·</span>
                              <span>{clip.trackCount} tracks</span>
                            </div>
                          </div>
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                              isActive
                                ? 'bg-[#e5a00d] text-[#0c0e12]'
                                : 'bg-white/5 text-zinc-400'
                            }`}
                            aria-hidden="true"
                          >
                            {isActive && playback.isPlaying ? (
                              <Pause className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Real-time weighted blend meters */}
            {clips.length > 0 && locomotion.blendWeights.length > 0 && (
              <>
                <div className="h-px bg-white/[0.06]" />
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-zinc-200 tracking-wide">
                    Active Blend Weights
                  </h3>
                  <div className="space-y-1.5">
                    {locomotion.blendWeights.map((entry) => (
                      <div key={entry.name} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="truncate text-zinc-300">{entry.name}</span>
                          <span className="font-mono text-zinc-400 tabular-nums">
                            {Math.round(entry.weight * 100)}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className="h-full bg-[#e5a00d] transition-[width] duration-75"
                            style={{ width: `${Math.min(100, Math.round(entry.weight * 100))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Dynamic Locomotion Role Mapping (zero hardcoded animation names) */}
            {clips.length > 0 && (
              <>
                <div className="h-px bg-white/[0.06]" />
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-zinc-200 tracking-wide">
                    State Clip Mapping
                  </h3>
                  {(
                    [
                      { key: 'idle', label: 'Idle clip' },
                      { key: 'walk', label: 'Walk clip' },
                      { key: 'run', label: 'Run clip' },
                    ] as const
                  ).map(({ key, label }) => (
                    <label key={key} className="flex items-center justify-between gap-2 text-xs">
                      <span className="shrink-0 text-zinc-400">{label}</span>
                      <select
                        value={locomotion.roleMap[key] ?? ''}
                        onChange={(e) => onChangeRoleMap({ [key]: e.target.value || null })}
                        className="min-w-0 max-w-[140px] rounded border border-white/10 bg-[#0c0e12] px-2 py-1 text-[11px] text-zinc-200 focus:border-[#e5a00d] focus:outline-none"
                      >
                        <option value="">None</option>
                        {clips.map((c) => (
                          <option key={`${key}-${c.index}-${c.name}`} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </>
            )}

            <div className="h-px bg-white/[0.06]" />

            <button
              type="button"
              onClick={onToggleSkeleton}
              disabled={!activeCharacter?.metadata.hasSkeleton}
              className={`flex w-full items-center justify-between rounded-md border px-3 py-2.5 text-xs font-medium transition-colors min-h-[42px] disabled:opacity-40 ${
                showSkeleton
                  ? 'border-[#e5a00d]/60 bg-[#1f222a] text-[#f5b324]'
                  : 'border-white/[0.08] bg-[#161920] text-zinc-300 hover:bg-[#1a1e26]'
              }`}
            >
              <span className="flex items-center gap-2">
                <Bone className="h-3.5 w-3.5" aria-hidden="true" />
                Skeleton Overlay
              </span>
              <span className="font-mono text-[10px] text-zinc-400">
                {activeCharacter?.metadata.hasSkeleton
                  ? showSkeleton
                    ? 'On'
                    : 'Off'
                  : 'None'}
              </span>
            </button>
          </section>
        )}

        {activeSection === 'transform' && (
          <section aria-label="Character motion and transform" className="space-y-4">
            {/* Locomotion state & target move controls */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-zinc-200 tracking-wide">
                  Locomotion
                </h2>
                <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                  <span className="capitalize">{locomotion.state}</span> · {locomotion.currentSpeed.toFixed(1)} m/s
                </span>
              </div>

              {/* Direct state buttons */}
              <div className="grid grid-cols-4 gap-1 rounded-md bg-[#0c0e12] p-1">
                {(['idle', 'walk', 'run'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      if (st === 'walk' || st === 'run') onChangeMoveMode(st);
                      onSetLocomotionMode(st);
                    }}
                    className={`rounded px-2 py-1.5 text-xs font-medium capitalize transition-colors ${
                      locomotion.state === st
                        ? 'bg-[#222732] text-[#f5b324]'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onStopMovement}
                  aria-label="Stop movement"
                  className="flex items-center justify-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  Stop
                </button>
              </div>

              {/* Travel pace selector + Tap-to-move toggle */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeMoveMode(moveMode === 'walk' ? 'run' : 'walk')}
                  className="flex items-center justify-between rounded-md border border-white/[0.08] bg-[#161920] px-2.5 py-2 text-xs text-zinc-200 transition-colors hover:bg-[#1a1e26]"
                >
                  <span className="text-zinc-400">Pace</span>
                  <span className="font-medium capitalize text-[#e5a00d]">{moveMode}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleClickToMove}
                  aria-pressed={locomotion.clickToMoveEnabled}
                  className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-medium transition-colors ${
                    locomotion.clickToMoveEnabled
                      ? 'border-[#e5a00d]/70 bg-[#232018] text-[#f5b324]'
                      : 'border-white/[0.08] bg-[#161920] text-zinc-300 hover:bg-[#1a1e26]'
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                  Tap Stage
                </button>
              </div>

              {/* Quick stage waypoints */}
              <div className="grid grid-cols-6 gap-1.5">
                {STAGE_WAYPOINTS.map((wp) => (
                  <button
                    key={wp.label}
                    type="button"
                    onClick={() => onMoveTo(wp.x, wp.z, moveMode)}
                    className={`${wp.span} rounded border border-white/[0.08] bg-[#161920] px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition-colors hover:border-[#e5a00d]/50 hover:text-white whitespace-nowrap`}
                  >
                    {wp.label}
                  </button>
                ))}
              </div>

              {/* Custom coordinate Move To */}
              <form onSubmit={handleMoveSubmit} className="grid grid-cols-[1fr_1fr_auto] gap-1.5">
                <label className="flex items-center gap-1 rounded border border-white/10 bg-[#0c0e12] px-2 py-1.5 text-[11px]">
                  <span className="text-zinc-500">X</span>
                  <input
                    type="number"
                    step="0.5"
                    min="-9"
                    max="9"
                    value={targetX}
                    onChange={(e) => setTargetX(e.target.value)}
                    aria-label="Target X coordinate"
                    className="w-full min-w-0 bg-transparent font-mono text-zinc-100 focus:outline-none tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-1 rounded border border-white/10 bg-[#0c0e12] px-2 py-1.5 text-[11px]">
                  <span className="text-zinc-500">Z</span>
                  <input
                    type="number"
                    step="0.5"
                    min="-9"
                    max="9"
                    value={targetZ}
                    onChange={(e) => setTargetZ(e.target.value)}
                    aria-label="Target Z coordinate"
                    className="w-full min-w-0 bg-transparent font-mono text-zinc-100 focus:outline-none tabular-nums"
                  />
                </label>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-md bg-[#e5a00d] px-2.5 py-1.5 text-xs font-semibold text-[#0c0e12] transition-colors hover:bg-[#f5b324] whitespace-nowrap"
                >
                  <Navigation className="h-3 w-3" aria-hidden="true" />
                  Move
                </button>
              </form>

              {locomotion.isMoving && locomotion.targetPosition && (
                <p className="font-mono text-[10px] text-amber-300/90 tabular-nums">
                  Moving to ({locomotion.targetPosition.x.toFixed(1)}, {locomotion.targetPosition.z.toFixed(1)}) · {locomotion.remainingDistance.toFixed(2)} m left
                </p>
              )}
            </div>

            <div className="h-px bg-white/[0.06]" />

            {/* Speed & Blend configuration */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-zinc-200 tracking-wide">
                Speed & Blending
              </h3>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="walk-speed" className="text-zinc-300">Walk Speed</label>
                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                    {locomotion.config.walkSpeed.toFixed(1)} m/s
                  </span>
                </div>
                <input
                  id="walk-speed"
                  type="range"
                  min={0.5}
                  max={3.5}
                  step={0.1}
                  value={locomotion.config.walkSpeed}
                  onChange={(e) => onChangeLocomotionConfig({ walkSpeed: Number(e.target.value) })}
                  className="studio-range"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="run-speed" className="text-zinc-300">Run Speed</label>
                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                    {locomotion.config.runSpeed.toFixed(1)} m/s
                  </span>
                </div>
                <input
                  id="run-speed"
                  type="range"
                  min={1.5}
                  max={6.5}
                  step={0.1}
                  value={locomotion.config.runSpeed}
                  onChange={(e) => onChangeLocomotionConfig({ runSpeed: Number(e.target.value) })}
                  className="studio-range"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="blend-time" className="text-zinc-300">Blend Duration</label>
                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                    {locomotion.config.blendDuration.toFixed(2)} s
                  </span>
                </div>
                <input
                  id="blend-time"
                  type="range"
                  min={0.05}
                  max={1.0}
                  step={0.05}
                  value={locomotion.config.blendDuration}
                  onChange={(e) => onChangeLocomotionConfig({ blendDuration: Number(e.target.value) })}
                  className="studio-range studio-range-amber"
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  onChangeLocomotionConfig({ autoRotate: !locomotion.config.autoRotate })
                }
                className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-xs font-medium transition-colors min-h-[38px] ${
                  locomotion.config.autoRotate
                    ? 'border-white/15 bg-[#1a1e26] text-zinc-100'
                    : 'border-white/[0.06] bg-[#14171d] text-zinc-400'
                }`}
              >
                <span>Rotate Toward Target</span>
                <span className={`font-mono text-[10px] ${locomotion.config.autoRotate ? 'text-[#e5a00d]' : 'text-zinc-500'}`}>
                  {locomotion.config.autoRotate ? 'On' : 'Off'}
                </span>
              </button>
            </div>

            <div className="h-px bg-white/[0.06]" />

            {/* Manual Transform */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200 tracking-wide">Transform</h3>
                <button
                  type="button"
                  onClick={onResetTransform}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset
                </button>
              </div>

              {(
                [
                  { axis: 'x', label: 'Position X', min: -6, max: 6, step: 0.05 },
                  { axis: 'y', label: 'Position Y', min: -2, max: 4, step: 0.05 },
                  { axis: 'z', label: 'Position Z', min: -6, max: 6, step: 0.05 },
                ] as const
              ).map(({ axis, label, min, max, step }) => (
                <div key={axis} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`pos-${axis}`} className="text-zinc-300">
                      {label}
                    </label>
                    <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                      {transform.position[axis].toFixed(2)} m
                    </span>
                  </div>
                  <input
                    id={`pos-${axis}`}
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={transform.position[axis]}
                    onChange={(e) =>
                      onTransformChange({
                        position: { ...transform.position, [axis]: Number(e.target.value) },
                      })
                    }
                    className="studio-range"
                  />
                </div>
              ))}

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="rot-y" className="text-zinc-300">
                    Rotation Y
                  </label>
                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                    {Math.round(transform.rotationYDeg)}°
                  </span>
                </div>
                <input
                  id="rot-y"
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={transform.rotationYDeg}
                  onChange={(e) => onTransformChange({ rotationYDeg: Number(e.target.value) })}
                  className="studio-range"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="char-scale" className="text-zinc-300">
                    Uniform Scale
                  </label>
                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                    {transform.scale.toFixed(2)}×
                  </span>
                </div>
                <input
                  id="char-scale"
                  type="range"
                  min={0.25}
                  max={3}
                  step={0.05}
                  value={transform.scale}
                  onChange={(e) => onTransformChange({ scale: Number(e.target.value) })}
                  className="studio-range"
                />
              </div>
            </div>
          </section>
        )}

        {activeSection === 'camera' && (
          <section aria-label="Camera director and lens" className="space-y-4">
            {/* 12 Cinematic Camera Angles */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-zinc-200 tracking-wide">Camera Angles</h2>
                <button
                  type="button"
                  onClick={onResetCamera}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {CAMERA_PRESETS.map((preset) => {
                  const active = activeCameraPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.description}
                      onClick={() => onSelectCameraPreset(preset.id)}
                      className={`truncate rounded-md border px-2.5 py-2 text-left text-xs font-medium transition-colors min-h-[38px] whitespace-nowrap ${
                        active
                          ? 'border-[#e5a00d]/70 bg-[#1f222a] text-[#f5b324]'
                          : 'border-white/[0.06] bg-[#161920] text-zinc-200 hover:border-white/15 hover:bg-[#1a1e26]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-px bg-white/[0.06]" />

            {/* Transition Mode & Duration */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-zinc-200 tracking-wide">Transition</h3>
              <div className="grid grid-cols-2 gap-1 rounded-md bg-[#0c0e12] p-1">
                {(
                  [
                    { id: 'smooth', label: 'Smooth' },
                    { id: 'cut', label: 'Hard Cut' },
                  ] as const
                ).map((item) => {
                  const active = camera.config.transitionMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onSetCameraTransitionMode(item.id)}
                      className={`rounded px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#222732] text-[#f5b324]'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {camera.config.transitionMode === 'smooth' && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="cam-transition-duration" className="text-zinc-300">
                      Transition Time
                    </label>
                    <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                      {camera.config.transitionDuration.toFixed(2)} s
                    </span>
                  </div>
                  <input
                    id="cam-transition-duration"
                    type="range"
                    min={0.2}
                    max={2.5}
                    step={0.05}
                    value={camera.config.transitionDuration}
                    onChange={(e) =>
                      onUpdateCameraConfig({ transitionDuration: Number(e.target.value) })
                    }
                    className="studio-range"
                  />
                </div>
              )}
            </div>

            <div className="h-px bg-white/[0.06]" />

            {/* Tracking & Rig Offsets */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200 tracking-wide">Tracking</h3>
                <span className="font-mono text-[11px] text-zinc-400">
                  {camera.config.trackingMode === 'none'
                    ? 'Manual'
                    : camera.config.trackingMode === 'back-tracking'
                      ? 'Back'
                      : camera.config.trackingMode === 'front-tracking'
                        ? 'Front'
                        : camera.config.trackingMode === 'orbit'
                          ? 'Orbit'
                          : 'Follow'}
                </span>
              </div>

              <div className="grid grid-cols-6 gap-1.5">
                {TRACKING_MODES.map((tm) => {
                  const active = camera.config.trackingMode === tm.id;
                  return (
                    <button
                      key={tm.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onSetCameraTrackingMode(tm.id)}
                      className={`${tm.span} rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'border-[#e5a00d]/70 bg-[#232018] text-[#f5b324]'
                          : 'border-white/[0.08] bg-[#161920] text-zinc-300 hover:border-white/15 hover:text-white'
                      }`}
                    >
                      {tm.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() =>
                  onUpdateCameraConfig({ lookAtCharacter: !camera.config.lookAtCharacter })
                }
                aria-pressed={camera.config.lookAtCharacter}
                className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-xs font-medium transition-colors min-h-[38px] ${
                  camera.config.lookAtCharacter
                    ? 'border-white/15 bg-[#1a1e26] text-zinc-100'
                    : 'border-white/[0.06] bg-[#14171d] text-zinc-400'
                }`}
              >
                <span>Look At Character</span>
                <span
                  className={`font-mono text-[10px] ${
                    camera.config.lookAtCharacter ? 'text-[#e5a00d]' : 'text-zinc-500'
                  }`}
                >
                  {camera.config.lookAtCharacter ? 'On' : 'Off'}
                </span>
              </button>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="cam-follow-dist" className="text-zinc-300">
                    Follow Distance
                  </label>
                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                    {camera.config.followDistance.toFixed(1)} m
                  </span>
                </div>
                <input
                  id="cam-follow-dist"
                  type="range"
                  min={1.0}
                  max={12.0}
                  step={0.1}
                  value={camera.config.followDistance}
                  onChange={(e) => onUpdateCameraConfig({ followDistance: Number(e.target.value) })}
                  className="studio-range"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="cam-height" className="text-zinc-300">
                    Camera Height
                  </label>
                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                    {camera.config.cameraHeight.toFixed(1)} m
                  </span>
                </div>
                <input
                  id="cam-height"
                  type="range"
                  min={0.3}
                  max={6.0}
                  step={0.1}
                  value={camera.config.cameraHeight}
                  onChange={(e) => onUpdateCameraConfig({ cameraHeight: Number(e.target.value) })}
                  className="studio-range"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="cam-lookat-y" className="text-zinc-300">
                    Look-At Offset Y
                  </label>
                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                    {camera.config.lookAtOffsetY >= 0 ? '+' : ''}
                    {camera.config.lookAtOffsetY.toFixed(2)} m
                  </span>
                </div>
                <input
                  id="cam-lookat-y"
                  type="range"
                  min={-0.5}
                  max={1.5}
                  step={0.05}
                  value={camera.config.lookAtOffsetY}
                  onChange={(e) => onUpdateCameraConfig({ lookAtOffsetY: Number(e.target.value) })}
                  className="studio-range"
                />
              </div>

              {camera.config.trackingMode === 'orbit' && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="cam-orbit-speed" className="text-zinc-300">
                      Orbit Speed
                    </label>
                    <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                      {camera.config.orbitSpeedDeg}°/s
                    </span>
                  </div>
                  <input
                    id="cam-orbit-speed"
                    type="range"
                    min={-90}
                    max={90}
                    step={2}
                    value={camera.config.orbitSpeedDeg}
                    onChange={(e) =>
                      onUpdateCameraConfig({ orbitSpeedDeg: Number(e.target.value) })
                    }
                    className="studio-range studio-range-amber"
                  />
                </div>
              )}
            </div>

            <div className="h-px bg-white/[0.06]" />

            {/* Lens: Focal Length (35mm) & FOV */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="camera-fov" className="text-zinc-200 font-semibold tracking-wide">
                  Lens
                </label>
                <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                  {camera.focalLengthMm.toFixed(0)} mm · {cameraFov}°
                </span>
              </div>
              <input
                id="camera-fov"
                type="range"
                min={20}
                max={85}
                step={1}
                value={cameraFov}
                onChange={(e) => onCameraFovChange(Number(e.target.value))}
                className="studio-range studio-range-amber"
              />
              <div className="grid grid-cols-4 gap-1.5">
                {PRIME_LENSES_MM.map((mm) => {
                  const active = Math.abs(camera.focalLengthMm - mm) <= 2.5;
                  return (
                    <button
                      key={mm}
                      type="button"
                      onClick={() => onSetCameraFocalLength(mm)}
                      className={`rounded border px-2 py-1 text-[11px] font-mono tabular-nums transition-colors ${
                        active
                          ? 'border-[#e5a00d]/70 bg-[#232018] text-[#f5b324]'
                          : 'border-white/[0.08] bg-[#161920] text-zinc-300 hover:border-white/15 hover:text-white'
                      }`}
                    >
                      {mm}mm
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-px bg-white/[0.06]" />

            {/* Move To Coordinates */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200 tracking-wide">
                  Move Camera To
                </h3>
                <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
                  {camera.position.x.toFixed(1)}, {camera.position.y.toFixed(1)},{' '}
                  {camera.position.z.toFixed(1)}
                </span>
              </div>
              <form onSubmit={handleCameraMoveSubmit} className="space-y-1.5">
                <div className="grid grid-cols-3 gap-1.5">
                  <label className="flex items-center gap-1 rounded border border-white/10 bg-[#0c0e12] px-2 py-1.5 text-[11px]">
                    <span className="text-zinc-500">X</span>
                    <input
                      type="number"
                      step="0.5"
                      value={camX}
                      onChange={(e) => setCamX(e.target.value)}
                      aria-label="Camera X coordinate"
                      className="w-full min-w-0 bg-transparent font-mono text-zinc-100 focus:outline-none tabular-nums"
                    />
                  </label>
                  <label className="flex items-center gap-1 rounded border border-white/10 bg-[#0c0e12] px-2 py-1.5 text-[11px]">
                    <span className="text-zinc-500">Y</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0.2"
                      value={camY}
                      onChange={(e) => setCamY(e.target.value)}
                      aria-label="Camera Y coordinate"
                      className="w-full min-w-0 bg-transparent font-mono text-zinc-100 focus:outline-none tabular-nums"
                    />
                  </label>
                  <label className="flex items-center gap-1 rounded border border-white/10 bg-[#0c0e12] px-2 py-1.5 text-[11px]">
                    <span className="text-zinc-500">Z</span>
                    <input
                      type="number"
                      step="0.5"
                      value={camZ}
                      onChange={(e) => setCamZ(e.target.value)}
                      aria-label="Camera Z coordinate"
                      className="w-full min-w-0 bg-transparent font-mono text-zinc-100 focus:outline-none tabular-nums"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#e5a00d] px-3 py-1.5 text-xs font-semibold text-[#0c0e12] transition-colors hover:bg-[#f5b324]"
                >
                  <Navigation className="h-3 w-3" aria-hidden="true" />
                  Go To Coordinates
                </button>
              </form>
            </div>

            <p className="text-[11px] leading-relaxed text-zinc-500">
              Dragging the viewport releases preset and tracking lock so the camera never fights touch or mouse input.
            </p>
          </section>
        )}

        {activeSection === 'script' && (
          <ScriptPanel
            script={script}
            audio={audio}
            playbackMode={playback.mode}
            onSetPlaybackMode={onSetPlaybackMode}
            onPlayScript={onPlayScript}
            onApplyScriptJson={onApplyScriptJson}
            onResetScript={onResetScript}
            onJumpToScene={onJumpToScene}
            onAddAudioFile={onAddAudioFile}
            onRemoveAudioTrack={onRemoveAudioTrack}
            onUpdateAudioTrack={onUpdateAudioTrack}
            onSetAudioMasterVolume={onSetAudioMasterVolume}
            onToggleAudioMute={onToggleAudioMute}
          />
        )}

        {activeSection === 'lighting' && (
          <section aria-label="Lighting and stage settings" className="space-y-4">
            <h2 className="text-xs font-semibold text-zinc-200 tracking-wide">Lighting Rig</h2>

            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(LIGHTING_PRESETS) as LightingPresetId[]).map((id) => {
                const def = LIGHTING_PRESETS[id];
                const active = lighting.presetId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectLightingPreset(id)}
                    className={`rounded-md border px-3 py-2 text-left text-xs font-medium transition-colors min-h-[40px] ${
                      active
                        ? 'border-[#e5a00d]/70 bg-[#1f222a] text-[#f5b324]'
                        : 'border-white/[0.06] bg-[#161920] text-zinc-200 hover:border-white/15 hover:bg-[#1a1e26]'
                    }`}
                  >
                    {def.label}
                  </button>
                );
              })}
            </div>

            <div className="h-px bg-white/[0.06]" />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="light-key" className="text-zinc-300">
                  Key Intensity
                </label>
                <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                  {lighting.keyIntensity.toFixed(2)}
                </span>
              </div>
              <input
                id="light-key"
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={lighting.keyIntensity}
                onChange={(e) => onUpdateLighting({ keyIntensity: Number(e.target.value) })}
                className="studio-range"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="light-fill" className="text-zinc-300">
                  Fill Intensity
                </label>
                <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                  {lighting.fillIntensity.toFixed(2)}
                </span>
              </div>
              <input
                id="light-fill"
                type="range"
                min={0}
                max={2.5}
                step={0.05}
                value={lighting.fillIntensity}
                onChange={(e) => onUpdateLighting({ fillIntensity: Number(e.target.value) })}
                className="studio-range"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="light-exposure" className="text-zinc-300">
                  Exposure
                </label>
                <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                  {lighting.exposure.toFixed(2)} EV
                </span>
              </div>
              <input
                id="light-exposure"
                type="range"
                min={0.5}
                max={2}
                step={0.02}
                value={lighting.exposure}
                onChange={(e) => onUpdateLighting({ exposure: Number(e.target.value) })}
                className="studio-range studio-range-amber"
              />
            </div>

            <div className="h-px bg-white/[0.06]" />

            <div className="space-y-2">
              {(
                [
                  { key: 'shadowsEnabled', label: 'Cast Shadows' },
                  { key: 'showStage', label: 'Studio Stage Deck' },
                  { key: 'showGrid', label: 'Floor Grid' },
                ] as const
              ).map(({ key, label }) => {
                const enabled = lighting[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onUpdateLighting({ [key]: !enabled })}
                    className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-xs font-medium transition-colors min-h-[40px] ${
                      enabled
                        ? 'border-white/15 bg-[#1a1e26] text-zinc-100'
                        : 'border-white/[0.06] bg-[#14171d] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span>{label}</span>
                    <span
                      className={`font-mono text-[10px] ${
                        enabled ? 'text-[#e5a00d]' : 'text-zinc-500'
                      }`}
                    >
                      {enabled ? 'On' : 'Off'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
