import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderOpen,
  Layers,
  Maximize2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { DEFAULT_CAMERA_DIRECTOR_CONFIG } from '../camera/CameraDirector';
import { DEFAULT_LOCOMOTION_CONFIG } from '../character/locomotionMath';
import { StudioEngine } from '../core/Engine';
import { DEFAULT_SCENE_SCRIPTS, formatScenesJson } from '../script/ScriptParser';
import type {
  AppMode,
  AssetRole,
  InspectorSection,
  MobileSheetTab,
  StudioSnapshot,
} from '../types/studio';
import { AssetPanel } from './AssetPanel';
import { CinemaUI } from './CinemaUI';
import { ExportProjectModal } from './ExportProjectModal';
import { PropertyPanel } from './PropertyPanel';
import { TimelineBar } from './TimelineBar';
import { ViewportCanvas } from './ViewportCanvas';

const INITIAL_SNAPSHOT: StudioSnapshot = {
  initialized: false,
  contextLost: false,
  loading: false,
  loadingMessage: '',
  loadingProgress: null,
  error: null,
  assets: [],
  activeCharacterId: null,
  activeEnvironmentId: null,
  transform: { position: { x: 0, y: 0, z: 0 }, rotationYDeg: 0, scale: 1 },
  locomotion: {
    state: 'idle',
    isMoving: false,
    currentSpeed: 0,
    targetPosition: null,
    remainingDistance: 0,
    clickToMoveEnabled: false,
    roleMap: { idle: null, walk: null, run: null },
    config: { ...DEFAULT_LOCOMOTION_CONFIG },
    blendWeights: [],
  },
  playback: {
    mode: 'clip',
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    speed: 1,
    loop: true,
    activeClipName: null,
  },
  lighting: {
    presetId: 'studio-warm',
    keyIntensity: 2.75,
    fillIntensity: 0.9,
    exposure: 1.08,
    shadowsEnabled: true,
    showStage: true,
    showGrid: true,
  },
  camera: {
    activePreset: 'establishing',
    fov: 38,
    focalLengthMm: 34.9,
    isTransitioning: false,
    position: { x: 2.8, y: 1.9, z: 4.4 },
    target: { x: 0, y: 0.92, z: 0 },
    config: { ...DEFAULT_CAMERA_DIRECTOR_CONFIG },
  },
  script: {
    enabled: false,
    scenes: DEFAULT_SCENE_SCRIPTS,
    totalDuration: DEFAULT_SCENE_SCRIPTS.reduce((sum, s) => sum + s.duration, 0),
    activeSceneIndex: 0,
    activeSceneName: DEFAULT_SCENE_SCRIPTS[0].name,
    sceneLocalTime: 0,
    activeEventLabel: null,
    fadeAlpha: 0,
    diagnostics: [],
    rawJson: formatScenesJson(DEFAULT_SCENE_SCRIPTS),
    appliedAt: 0,
  },
  audio: {
    tracks: [],
    masterVolume: 0.85,
    muted: false,
  },
  qualityPreset: 'auto',
  exportState: {
    isRecording: false,
    elapsedSec: 0,
    fps: 30,
    bitrateMbps: 8,
    supportedMimeType: null,
    isSupported: false,
    lastExportSizeBytes: null,
    lastExportName: null,
    recordScriptMode: false,
    error: null,
  },
  savedProjects: [],
  activeCameraPreset: 'establishing',
  cameraFov: 38,
  showSkeleton: false,
  stats: {
    fps: 0,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    isSoftwareGl: false,
    rendererLabel: 'Initializing',
  },
};

export const StudioUI: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StudioEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingRoleRef = useRef<AssetRole>('character');

  const [snapshot, setSnapshot] = useState<StudioSnapshot>(INITIAL_SNAPSHOT);
  const [mode, setMode] = useState<AppMode>('studio');
  const [importRole, setImportRole] = useState<AssetRole>('character');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [inspectorSection, setInspectorSection] = useState<InspectorSection>('animation');
  const [mobileSheet, setMobileSheet] = useState<MobileSheetTab>('none');
  const [showPerf, setShowPerf] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [moveMode, setMoveMode] = useState<'walk' | 'run'>('walk');

  // Initialize Three.js StudioEngine exactly once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new StudioEngine(container);
    engineRef.current = engine;
    const unsubscribe = engine.subscribe((next) => {
      setSnapshot(next);
    });

    return () => {
      unsubscribe();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Expose live state on body for clean automated verification
  useEffect(() => {
    document.body.dataset.mode = mode;
    document.body.dataset.playing = String(snapshot.playback.isPlaying);
    document.body.dataset.clip = snapshot.playback.activeClipName ?? '';
    document.body.dataset.assets = String(snapshot.assets.length);
    document.body.dataset.locomotion = snapshot.locomotion.state;
    document.body.dataset.moving = String(snapshot.locomotion.isMoving);
    document.body.dataset.cameraPreset = snapshot.camera.activePreset ?? '';
    document.body.dataset.cameraTracking = snapshot.camera.config.trackingMode;
    document.body.dataset.playbackMode = snapshot.playback.mode;
    document.body.dataset.sceneIndex = String(snapshot.script.activeSceneIndex);
    document.body.dataset.sceneName = snapshot.script.activeSceneName;
    document.body.dataset.quality = snapshot.qualityPreset;
    document.body.dataset.recording = String(snapshot.exportState.isRecording);
  }, [
    mode,
    snapshot.playback.isPlaying,
    snapshot.playback.activeClipName,
    snapshot.playback.mode,
    snapshot.assets.length,
    snapshot.locomotion.state,
    snapshot.locomotion.isMoving,
    snapshot.camera.activePreset,
    snapshot.camera.config.trackingMode,
    snapshot.script.activeSceneIndex,
    snapshot.script.activeSceneName,
    snapshot.qualityPreset,
    snapshot.exportState.isRecording,
  ]);

  // Keyboard shortcuts (Space: Play/Pause, R: Reset View, C: Toggle Cinema)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        engineRef.current?.togglePlayPause();
      } else if (e.key === 'r' || e.key === 'R') {
        engineRef.current?.resetCamera();
      } else if (e.key === 'c' || e.key === 'C') {
        setMode((prev) => (prev === 'studio' ? 'cinema' : 'studio'));
      } else if (e.key === 'Escape') {
        setMode('studio');
        setMobileSheet('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const triggerFilePicker = (role: AssetRole) => {
    pendingRoleRef.current = role;
    setImportRole(role);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void engineRef.current?.importFile(file, pendingRoleRef.current);
  };

  const activeCharacter =
    snapshot.assets.find((a) => a.id === snapshot.activeCharacterId) ?? null;
  const isCinema = mode === 'cinema';

  const assetPanelEl = (
    <AssetPanel
      assets={snapshot.assets}
      activeCharacterId={snapshot.activeCharacterId}
      activeEnvironmentId={snapshot.activeEnvironmentId}
      importRole={importRole}
      loading={snapshot.loading}
      onChangeImportRole={setImportRole}
      onTriggerFilePicker={triggerFilePicker}
      onImportUrl={(url, role) => void engineRef.current?.importFromUrl(url, role)}
      onSelectAsset={(id) => engineRef.current?.selectAsset(id)}
      onRemoveAsset={(id) => engineRef.current?.removeAsset(id)}
    />
  );

  const propertyPanelEl = (
    <PropertyPanel
      activeSection={inspectorSection}
      activeCharacter={activeCharacter}
      playback={snapshot.playback}
      transform={snapshot.transform}
      locomotion={snapshot.locomotion}
      moveMode={moveMode}
      lighting={snapshot.lighting}
      camera={snapshot.camera}
      script={snapshot.script}
      audio={snapshot.audio}
      activeCameraPreset={snapshot.activeCameraPreset}
      cameraFov={snapshot.cameraFov}
      showSkeleton={snapshot.showSkeleton}
      onSelectSection={setInspectorSection}
      onSelectClip={(name) => engineRef.current?.selectClip(name)}
      onTogglePlayPause={() => engineRef.current?.togglePlayPause()}
      onTransformChange={(p) => engineRef.current?.setTransform(p)}
      onResetTransform={() => engineRef.current?.resetTransform()}
      onChangeMoveMode={setMoveMode}
      onMoveTo={(x, z, m) => engineRef.current?.moveCharacterTo(x, z, m)}
      onStopMovement={() => engineRef.current?.stopCharacter()}
      onSetLocomotionMode={(m) => engineRef.current?.setCharacterLocomotionMode(m)}
      onToggleClickToMove={() =>
        engineRef.current?.setClickToMoveEnabled(!snapshot.locomotion.clickToMoveEnabled)
      }
      onChangeRoleMap={(p) => engineRef.current?.setClipRoleMapping(p)}
      onChangeLocomotionConfig={(p) => engineRef.current?.updateLocomotionConfig(p)}
      onToggleSkeleton={() => engineRef.current?.setShowSkeleton(!snapshot.showSkeleton)}
      onSelectCameraPreset={(id) => engineRef.current?.setCameraPreset(id)}
      onResetCamera={() => engineRef.current?.resetCamera()}
      onCameraFovChange={(fov) => engineRef.current?.setCameraFov(fov)}
      onSetCameraFocalLength={(mm) => engineRef.current?.setCameraFocalLength(mm)}
      onSetCameraTransitionMode={(m) => engineRef.current?.setCameraTransitionMode(m)}
      onSetCameraTrackingMode={(m) => engineRef.current?.setCameraTrackingMode(m)}
      onUpdateCameraConfig={(p) => engineRef.current?.updateCameraConfig(p)}
      onMoveCameraTo={(pos) => engineRef.current?.moveCameraTo(pos)}
      onSetPlaybackMode={(m) => engineRef.current?.setPlaybackMode(m)}
      onPlayScript={() => engineRef.current?.playScriptFromStart()}
      onApplyScriptJson={(json) => engineRef.current?.applyScriptJson(json) ?? { ok: false }}
      onResetScript={() => engineRef.current?.resetScriptToDefault()}
      onJumpToScene={(idx) => engineRef.current?.jumpToScene(idx)}
      onAddAudioFile={(file, cat) => void engineRef.current?.addAudioFile(file, cat)}
      onRemoveAudioTrack={(id) => engineRef.current?.removeAudioTrack(id)}
      onUpdateAudioTrack={(id, p) => engineRef.current?.updateAudioTrack(id, p)}
      onSetAudioMasterVolume={(v) => engineRef.current?.setAudioMasterVolume(v)}
      onToggleAudioMute={() => engineRef.current?.setAudioMuted(!snapshot.audio.muted)}
      onSelectLightingPreset={(id) => engineRef.current?.applyLightingPreset(id)}
      onUpdateLighting={(p) => engineRef.current?.updateLighting(p)}
    />
  );

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0c0e12] text-[#f1f3f5]">
      {/* Hidden Android-Chrome friendly GLB/GLTF file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf,model/gltf-binary,model/gltf+json,application/octet-stream"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Import GLB or GLTF file"
        data-testid="glb-file-input"
      />

      {/* Slim 48px Studio Top Header (hidden in Cinema mode) */}
      {!isCinema && (
        <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-white/[0.08] bg-[#101318] px-3 sm:px-4">
          {/* Brand zone — single line */}
          <span className="whitespace-nowrap shrink-0 text-sm font-semibold tracking-tight text-zinc-100">
            Cinematic Studio
          </span>

          {/* Center desktop navigation / studio mode controls */}
          <nav
            className="hidden md:flex items-center gap-5 text-xs font-medium text-zinc-400"
            aria-label="Studio workspace"
          >
            <button
              type="button"
              onClick={() => setLeftOpen((o) => !o)}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-zinc-100 ${
                leftOpen ? 'text-zinc-100' : 'text-zinc-500'
              }`}
            >
              Assets
            </button>
            <button
              type="button"
              onClick={() => setRightOpen((o) => !o)}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-zinc-100 ${
                rightOpen ? 'text-zinc-100' : 'text-zinc-500'
              }`}
            >
              Inspector
            </button>
            <button
              type="button"
              onClick={() => setShowPerf((v) => !v)}
              aria-pressed={showPerf}
              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors hover:text-zinc-100 ${
                showPerf ? 'text-[#e5a00d]' : 'text-zinc-400'
              }`}
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              Stats
            </button>
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors hover:text-zinc-100 ${
                snapshot.exportState.isRecording ? 'text-rose-400' : 'text-zinc-400'
              }`}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {snapshot.exportState.isRecording ? 'Recording' : 'Export'}
            </button>
            <button
              type="button"
              onClick={() => setMode('cinema')}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 text-zinc-400 transition-colors hover:text-zinc-100"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              Cinema Mode
            </button>
          </nav>

          {/* Right zone — primary Import GLB action + mobile Export/Cinema triggers */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              aria-label="Export and projects"
              className="flex md:hidden h-9 w-9 items-center justify-center rounded-md border border-white/10 bg-[#181c23] text-zinc-300 transition-colors hover:bg-[#222732]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setMode('cinema')}
              aria-label="Enter Cinema Mode"
              className="flex md:hidden h-9 w-9 items-center justify-center rounded-md border border-white/10 bg-[#181c23] text-zinc-300 transition-colors hover:bg-[#222732]"
            >
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => triggerFilePicker('character')}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#e5a00d] px-3 sm:px-3.5 text-xs font-semibold text-[#0c0e12] transition-colors hover:bg-[#f5b324] whitespace-nowrap shrink-0"
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Import GLB</span>
            </button>
          </div>
        </header>
      )}

      {/* Main Production Workspace */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Left Assets Drawer */}
        {!isCinema && leftOpen && (
          <aside
            className="hidden lg:flex w-64 shrink-0 flex-col border-r border-white/[0.08] bg-[#13161c]"
            aria-label="Asset library"
          >
            {assetPanelEl}
          </aside>
        )}

        {/* Center Full-Bleed 3D Viewport */}
        <div className="relative flex min-w-0 flex-1">
          {/* Desktop panel edge collapse toggles */}
          {!isCinema && (
            <>
              <button
                type="button"
                onClick={() => setLeftOpen((o) => !o)}
                aria-label={leftOpen ? 'Collapse assets panel' : 'Expand assets panel'}
                className="hidden lg:flex absolute top-3 left-0 z-10 h-8 w-5 -translate-x-0 items-center justify-center rounded-r border border-l-0 border-white/10 bg-[#13161c]/90 text-zinc-400 transition-colors hover:bg-[#222732] hover:text-zinc-100"
              >
                {leftOpen ? (
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setRightOpen((o) => !o)}
                aria-label={rightOpen ? 'Collapse inspector panel' : 'Expand inspector panel'}
                className="hidden lg:flex absolute top-3 right-0 z-10 h-8 w-5 items-center justify-center rounded-l border border-r-0 border-white/10 bg-[#13161c]/90 text-zinc-400 transition-colors hover:bg-[#222732] hover:text-zinc-100"
              >
                {rightOpen ? (
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </>
          )}

          <ViewportCanvas
            mountRef={mountRef}
            loading={snapshot.loading}
            loadingMessage={snapshot.loadingMessage}
            loadingProgress={snapshot.loadingProgress}
            contextLost={snapshot.contextLost}
            error={snapshot.error}
            showPerf={showPerf}
            stats={snapshot.stats}
            cinemaMode={isCinema}
            clickToMoveEnabled={snapshot.locomotion.clickToMoveEnabled}
            sceneFadeAlpha={snapshot.playback.mode === 'script' ? snapshot.script.fadeAlpha : 0}
            onDismissError={() => engineRef.current?.clearError()}
            onDropFile={(file) => void engineRef.current?.importFile(file, 'character')}
            onStageTap={(x, y) => engineRef.current?.handleStagePointerTap(x, y, moveMode)}
            onRetryReload={() => window.location.reload()}
          />

          {/* Fullscreen Cinema Mode Overlay */}
          {isCinema && (
            <CinemaUI
              playback={snapshot.playback}
              activeCharacterName={activeCharacter?.name ?? null}
              activeSceneName={snapshot.script.activeSceneName}
              onExitCinema={() => setMode('studio')}
              onTogglePlayPause={() => engineRef.current?.togglePlayPause()}
              onRestart={() => engineRef.current?.restart()}
              onSeek={(t) => engineRef.current?.seek(t)}
            />
          )}

          {/* Mobile/Tablet Floating Drawer Trigger Chips (Bottom-Right of viewport) */}
          {!isCinema && (
            <div className="flex lg:hidden absolute bottom-3 right-3 z-10 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileSheet((prev) => (prev === 'assets' ? 'none' : 'assets'))}
                className={`inline-flex h-10 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
                  mobileSheet === 'assets'
                    ? 'border-[#e5a00d] bg-[#1f222a] text-[#f5b324]'
                    : 'border-white/15 bg-[#13161c]/95 text-zinc-100'
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                Assets
              </button>
              <button
                type="button"
                onClick={() =>
                  setMobileSheet((prev) => (prev === 'inspector' ? 'none' : 'inspector'))
                }
                className={`inline-flex h-10 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
                  mobileSheet === 'inspector'
                    ? 'border-[#e5a00d] bg-[#1f222a] text-[#f5b324]'
                    : 'border-white/15 bg-[#13161c]/95 text-zinc-100'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Inspector
              </button>
            </div>
          )}
        </div>

        {/* Desktop Right Inspector Drawer */}
        {!isCinema && rightOpen && (
          <aside
            className="hidden lg:flex w-80 shrink-0 flex-col border-l border-white/[0.08] bg-[#13161c]"
            aria-label="Scene inspector"
          >
            {propertyPanelEl}
          </aside>
        )}

        {/* Mobile/Tablet Slide-Up Bottom Sheet */}
        {!isCinema && mobileSheet !== 'none' && (
          <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 flex max-h-[62vh] flex-col rounded-t-xl border-t border-white/15 bg-[#13161c] shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
              <span className="text-xs font-semibold text-zinc-100">
                {mobileSheet === 'assets' ? 'Assets & Import' : 'Inspector'}
              </span>
              <button
                type="button"
                onClick={() => setMobileSheet('none')}
                aria-label="Close drawer"
                className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {mobileSheet === 'assets' ? assetPanelEl : propertyPanelEl}
            </div>
          </div>
        )}
      </main>

      {/* Bottom Playback Transport (hidden in Cinema mode) */}
      {!isCinema && (
        <TimelineBar
          playback={snapshot.playback}
          script={snapshot.script}
          onTogglePlayPause={() => engineRef.current?.togglePlayPause()}
          onStop={() => engineRef.current?.stop()}
          onRestart={() => engineRef.current?.restart()}
          onSeek={(t) => engineRef.current?.seek(t)}
          onSpeedChange={(s) => engineRef.current?.setPlaybackSpeed(s)}
          onToggleLoop={() => engineRef.current?.setLoop(!snapshot.playback.loop)}
          onSetPlaybackMode={(m) => engineRef.current?.setPlaybackMode(m)}
        />
      )}

      {/* Phase 5 Video Export, Saved Projects & Adaptive Quality Dialog */}
      <ExportProjectModal
        open={exportOpen}
        exportState={snapshot.exportState}
        savedProjects={snapshot.savedProjects}
        qualityPreset={snapshot.qualityPreset}
        scriptDurationSec={snapshot.script.totalDuration}
        onClose={() => setExportOpen(false)}
        onStartRecording={(opts) => {
          engineRef.current?.startRecording(opts);
        }}
        onStopRecording={() => engineRef.current?.stopRecording()}
        onSaveProject={(name) => void engineRef.current?.saveProjectLocal(name)}
        onLoadProject={(id) => void engineRef.current?.loadProjectLocal(id)}
        onDeleteProject={(id) => void engineRef.current?.deleteProjectLocal(id)}
        onExportProjectJson={(name) => engineRef.current?.exportProjectJson(name)}
        onImportProjectFile={(file) => void engineRef.current?.importProjectFile(file)}
        onSetQualityPreset={(q) => engineRef.current?.setQualityPreset(q)}
      />
    </div>
  );
};
