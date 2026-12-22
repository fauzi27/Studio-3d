import * as THREE from 'three';
import { AudioManager } from '../audio/AudioManager';
import { AssetManager } from '../assets/AssetManager';
import { extractModelMetadata, StudioGLBLoader } from '../assets/GLBLoader';
import { CameraDirector } from '../camera/CameraDirector';
import { CharacterController } from '../character/CharacterController';
import { buildStudioStandInCharacter } from '../character/CharacterLoader';
import { VideoRecorder } from '../export/VideoRecorder';
import { ScriptPlayer } from '../script/ScriptPlayer';
import { IndexedDBManager } from '../storage/IndexedDBManager';
import {
  parseProjectJson,
  serializeProject,
  slugifyProjectFilename,
} from '../storage/projectSerializer';
import type {
  AssetRole,
  AudioCategory,
  AudioTrackRecord,
  CameraDirectorConfig,
  CameraPresetId,
  CameraTrackingMode,
  CameraTransitionMode,
  CharacterTransform,
  ClipRoleMapping,
  LightingConfig,
  LightingPresetId,
  LocomotionConfig,
  LocomotionState,
  PlaybackMode,
  ProjectListItem,
  QualityPresetId,
  SceneEvent,
  StudioError,
  StudioProjectData,
  StudioSnapshot,
  Vector3Tuple,
} from '../types/studio';
import { stripFileExtension } from '../utils/format';
import { LIGHTING_PRESETS, SceneManager } from './SceneManager';
import { StudioRenderer } from './Renderer';
import { MasterTimeline } from './Timeline';

type SnapshotListener = (snapshot: StudioSnapshot) => void;

const _boundsBox = new THREE.Box3();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();

export class StudioEngine {
  private readonly studioRenderer: StudioRenderer;
  private readonly sceneManager: SceneManager;
  private readonly cameraDirector: CameraDirector;
  private readonly character: CharacterController;
  private readonly assetManager: AssetManager;
  private readonly glbLoader: StudioGLBLoader;
  private readonly timeline: MasterTimeline;
  private readonly scriptPlayer: ScriptPlayer;
  private readonly audioManager: AudioManager;
  private readonly recorder: VideoRecorder;
  private readonly db: IndexedDBManager;

  private readonly listeners = new Set<SnapshotListener>();
  private playbackMode: PlaybackMode = 'clip';
  private savedProjects: ProjectListItem[] = [];
  private restoreLoopAfterRecord: boolean | null = null;

  private frameId = 0;
  private disposed = false;
  private renderBusy = false;
  private renderDirty = false;
  private lastTickTime = 0;
  private lastUiEmitTime = 0;
  private fpsSamples = 0;
  private fpsAccumMs = 0;
  private measuredFps = 0;

  private activeCharacterId: string | null = null;
  private activeEnvironmentId: string | null = null;
  private contextLost = false;
  private loading = false;
  private loadingMessage = '';
  private loadingProgress: number | null = null;
  private error: StudioError | null = null;

  private lighting: LightingConfig = {
    presetId: 'studio-warm',
    keyIntensity: LIGHTING_PRESETS['studio-warm'].keyIntensity,
    fillIntensity: LIGHTING_PRESETS['studio-warm'].hemiIntensity,
    exposure: LIGHTING_PRESETS['studio-warm'].exposure,
    shadowsEnabled: true,
    showStage: true,
    showGrid: true,
  };

  constructor(container: HTMLElement) {
    this.studioRenderer = new StudioRenderer(container);
    const { width, height } = this.studioRenderer.getSize();
    const isSoftwareGl = this.studioRenderer.capabilities.isSoftwareGl;

    this.sceneManager = new SceneManager(this.studioRenderer.renderer);
    this.sceneManager.applyLighting(this.lighting);
    this.studioRenderer.setExposure(this.lighting.exposure);
    this.studioRenderer.setShadowsEnabled(this.lighting.shadowsEnabled);

    this.cameraDirector = new CameraDirector(
      this.studioRenderer.renderer.domElement,
      width / Math.max(1, height),
      isSoftwareGl
    );
    this.character = new CharacterController(this.sceneManager.scene);
    this.assetManager = new AssetManager();
    this.glbLoader = new StudioGLBLoader();
    this.timeline = new MasterTimeline();
    this.scriptPlayer = new ScriptPlayer();
    this.audioManager = new AudioManager();
    this.recorder = new VideoRecorder();
    this.db = new IndexedDBManager();
    void this.refreshSavedProjects();

    this.studioRenderer.setCallbacks({
      onResize: (w, h) => {
        this.cameraDirector.setAspect(w, h);
        this.requestFrame();
      },
      onContextLost: () => {
        this.contextLost = true;
        this.timeline.pause();
        this.emitSnapshot(true);
      },
      onContextRestored: () => {
        this.contextLost = false;
        this.requestFrame();
        this.emitSnapshot(true);
      },
    });

    this.cameraDirector.setCallbacks({
      onChange: () => {
        this.requestFrame();
      },
      onManualOverride: () => {
        this.emitSnapshot(true);
      },
    });

    // Load built-in articulated Studio Stand-in with real AnimationClips
    this.loadBuiltinStandIn();

    if (!isSoftwareGl) {
      this.studioRenderer.renderer.compile(this.sceneManager.scene, this.cameraDirector.camera);
    }

    this.lastTickTime = performance.now();
    this.emitSnapshot(true);
    this.requestFrame();
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): StudioSnapshot {
    const info = this.studioRenderer.renderer.info;
    const tl = this.timeline.getSnapshot();
    return {
      initialized: true,
      contextLost: this.contextLost,
      loading: this.loading,
      loadingMessage: this.loadingMessage,
      loadingProgress: this.loadingProgress,
      error: this.error,
      assets: this.assetManager.getRecords(),
      activeCharacterId: this.activeCharacterId,
      activeEnvironmentId: this.activeEnvironmentId,
      transform: this.character.getTransform(),
      locomotion: this.character.getLocomotionSnapshot(),
      playback: {
        mode: this.playbackMode,
        isPlaying: tl.isPlaying,
        currentTime: tl.currentTime,
        duration: tl.duration,
        speed: tl.speed,
        loop: tl.loop,
        activeClipName: this.character.animations.getActiveClipName(),
      },
      lighting: { ...this.lighting },
      camera: this.cameraDirector.getSnapshot(),
      script: this.scriptPlayer.getSnapshot(this.playbackMode === 'script'),
      audio: this.audioManager.getSnapshot(),
      qualityPreset: this.studioRenderer.getQualityPreset(),
      exportState: this.recorder.getSnapshot(),
      savedProjects: this.savedProjects,
      activeCameraPreset: this.cameraDirector.getActivePreset(),
      cameraFov: Math.round(this.cameraDirector.getFov()),
      showSkeleton: this.character.isSkeletonVisible(),
      stats: {
        fps: this.measuredFps,
        drawCalls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        isSoftwareGl: this.studioRenderer.capabilities.isSoftwareGl,
        rendererLabel: this.studioRenderer.capabilities.rendererLabel,
      },
    };
  }

  private emitSnapshot(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastUiEmitTime < 100) {
      return;
    }
    this.lastUiEmitTime = now;
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private loadBuiltinStandIn(): void {
    const { group, clips } = buildStudioStandInCharacter();
    const metadata = extractModelMetadata(group, clips, 'Cinematic Studio Procedural Stand-in');
    const entry = this.assetManager.addAsset({
      id: 'builtin-standin',
      name: 'Studio Stand-in (Demo)',
      role: 'character',
      source: 'builtin',
      object: group,
      animations: clips,
      metadata,
    });
    this.activateCharacter(entry.record.id, { autoPlay: true, immediateFrame: true });
  }

  private activateCharacter(
    assetId: string,
    opts?: { autoPlay?: boolean; immediateFrame?: boolean; resetTransform?: boolean }
  ): void {
    const entry = this.assetManager.getEntry(assetId);
    if (!entry) return;

    this.activeCharacterId = assetId;
    this.assetManager.setActiveForRole('character', assetId);

    const firstClip = this.character.setCharacter(entry.object, entry.animations, {
      resetTransform: opts?.resetTransform ?? true,
    });
    const duration = this.character.animations.getActiveDuration();
    if (this.playbackMode === 'clip') {
      this.timeline.setDuration(duration);
      this.timeline.seek(0);

      if (firstClip && (opts?.autoPlay ?? true) && duration > 0) {
        this.timeline.play();
      } else {
        this.timeline.pause();
      }
    }

    const bounds = this.character.getWorldBoundingBox(_boundsBox);
    this.cameraDirector.applyPreset(
      'establishing',
      bounds,
      this.character.getTransform().rotationYDeg,
      opts?.immediateFrame ?? false
    );

    this.requestFrame();
    this.emitSnapshot(true);
  }

  private activateEnvironment(assetId: string | null): void {
    if (!assetId) {
      this.activeEnvironmentId = null;
      this.assetManager.setActiveForRole('environment', null);
      this.sceneManager.setEnvironmentModel(null);
      this.requestFrame();
      this.emitSnapshot(true);
      return;
    }

    const entry = this.assetManager.getEntry(assetId);
    if (!entry) return;

    this.activeEnvironmentId = assetId;
    this.assetManager.setActiveForRole('environment', assetId);
    this.sceneManager.setEnvironmentModel(entry.object);
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public async importFile(file: File, role: AssetRole): Promise<void> {
    this.error = null;
    this.loading = true;
    this.loadingMessage = `Loading ${file.name}...`;
    this.loadingProgress = null;
    this.emitSnapshot(true);

    try {
      const result = await this.glbLoader.loadFromFile(file, (progress, message) => {
        this.loadingProgress = progress;
        this.loadingMessage = message;
        this.emitSnapshot(true);
      });

      const entry = this.assetManager.addAsset({
        name: stripFileExtension(file.name),
        role,
        source: 'file',
        fileSizeBytes: file.size,
        object: result.scene,
        animations: result.animations,
        metadata: result.metadata,
      });

      if (role === 'character') {
        this.activateCharacter(entry.record.id, {
          autoPlay: result.animations.length > 0,
          immediateFrame: false,
          resetTransform: true,
        });
      } else {
        this.activateEnvironment(entry.record.id);
      }

      if (result.warning) {
        this.error = { message: result.warning, timestamp: Date.now() };
      }

      void this.db.saveAssetHistory({
        id: entry.record.id,
        name: entry.record.name,
        role,
        source: 'file',
        fileSizeBytes: file.size,
        animationCount: result.metadata.animations.length,
        triangleCount: result.metadata.triangleCount,
        savedAt: Date.now(),
      });
    } catch (err) {
      this.error = {
        message: err instanceof Error ? err.message : 'Failed to import GLB file.',
        timestamp: Date.now(),
      };
    } finally {
      this.loading = false;
      this.loadingMessage = '';
      this.loadingProgress = null;
      this.requestFrame();
      this.emitSnapshot(true);
    }
  }

  public async importFromUrl(url: string, role: AssetRole): Promise<void> {
    this.error = null;
    this.loading = true;
    this.loadingMessage = 'Fetching model URL...';
    this.loadingProgress = 0;
    this.emitSnapshot(true);

    try {
      const result = await this.glbLoader.loadFromUrl(url, (progress, message) => {
        this.loadingProgress = progress;
        this.loadingMessage = message;
        this.emitSnapshot(true);
      });

      const lastSeg = url.trim().split('?')[0].split('/').pop() || 'Remote Model';
      const entry = this.assetManager.addAsset({
        name: stripFileExtension(decodeURIComponent(lastSeg)),
        role,
        source: 'url',
        sourceUrl: url.trim(),
        object: result.scene,
        animations: result.animations,
        metadata: result.metadata,
      });

      if (role === 'character') {
        this.activateCharacter(entry.record.id, {
          autoPlay: result.animations.length > 0,
          immediateFrame: false,
          resetTransform: true,
        });
      } else {
        this.activateEnvironment(entry.record.id);
      }

      if (result.warning) {
        this.error = { message: result.warning, timestamp: Date.now() };
      }

      void this.db.saveAssetHistory({
        id: entry.record.id,
        name: entry.record.name,
        role,
        source: 'url',
        sourceUrl: url.trim(),
        animationCount: result.metadata.animations.length,
        triangleCount: result.metadata.triangleCount,
        savedAt: Date.now(),
      });
    } catch (err) {
      this.error = {
        message: err instanceof Error ? err.message : 'Failed to load model from URL.',
        detail: 'Make sure the host allows cross-origin (CORS) requests and serves valid .glb/.gltf binary data.',
        timestamp: Date.now(),
      };
    } finally {
      this.loading = false;
      this.loadingMessage = '';
      this.loadingProgress = null;
      this.requestFrame();
      this.emitSnapshot(true);
    }
  }

  public selectAsset(assetId: string): void {
    const entry = this.assetManager.getEntry(assetId);
    if (!entry) return;
    if (entry.record.role === 'character') {
      this.activateCharacter(assetId, { autoPlay: true, immediateFrame: false, resetTransform: false });
    } else {
      const next = this.activeEnvironmentId === assetId ? null : assetId;
      this.activateEnvironment(next);
    }
  }

  public removeAsset(assetId: string): void {
    const entry = this.assetManager.getEntry(assetId);
    if (!entry || entry.record.source === 'builtin') return;

    const wasRole = entry.record.role;
    const wasActive =
      (wasRole === 'character' && this.activeCharacterId === assetId) ||
      (wasRole === 'environment' && this.activeEnvironmentId === assetId);

    if (wasActive && wasRole === 'character') {
      this.character.clearCurrentReference();
      this.activeCharacterId = null;
    } else if (wasActive && wasRole === 'environment') {
      this.sceneManager.setEnvironmentModel(null);
      this.activeEnvironmentId = null;
    }

    this.assetManager.removeAsset(assetId);

    if (wasActive && wasRole === 'character') {
      const fallback = this.assetManager.getRecords().find((r) => r.role === 'character');
      if (fallback) {
        this.activateCharacter(fallback.id, { autoPlay: true, immediateFrame: false });
        return;
      }
      this.timeline.setDuration(0);
      this.timeline.stop();
    }

    this.requestFrame();
    this.emitSnapshot(true);
  }

  public clearError(): void {
    this.error = null;
    this.emitSnapshot(true);
  }

  public selectClip(clipName: string): void {
    // Direct clip preview cancels active waypoint travel cleanly
    if (this.character.isMoving()) {
      this.character.stopMovement(false);
    }
    const ok = this.character.animations.selectClip(clipName, {
      crossFade: true,
      fadeDuration: this.character.getLocomotionSnapshot().config.blendDuration,
    });
    if (!ok) return;
    const duration = this.character.animations.getActiveDuration();
    this.timeline.setDuration(duration);
    this.timeline.seek(0);
    if (duration > 0) {
      this.timeline.play();
    }
    this.lastTickTime = performance.now();
    this.requestFrame();
    this.emitSnapshot(true);
  }

  // ---- Phase 2 Character Locomotion & Blending API ----

  public moveCharacterTo(x: number, z: number, mode: 'walk' | 'run' = 'walk'): void {
    this.character.moveTo(x, z, mode);
    const dur = this.character.animations.getActiveDuration();
    if (dur > 0) {
      this.timeline.setDuration(dur);
      this.timeline.play();
    }
    this.lastTickTime = performance.now();
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public stopCharacter(): void {
    this.character.stopMovement(true);
    const dur = this.character.animations.getActiveDuration();
    if (dur > 0) {
      this.timeline.setDuration(dur);
    }
    this.lastTickTime = performance.now();
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public setCharacterLocomotionMode(mode: LocomotionState): void {
    this.character.setLocomotionMode(mode);
    const dur = this.character.animations.getActiveDuration();
    if (dur > 0) {
      this.timeline.setDuration(dur);
      this.timeline.play();
    }
    this.lastTickTime = performance.now();
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public setClipRoleMapping(partial: Partial<ClipRoleMapping>): void {
    this.character.setClipRoleMapping(partial);
    this.emitSnapshot(true);
  }

  public updateLocomotionConfig(partial: Partial<LocomotionConfig>): void {
    this.character.updateLocomotionConfig(partial);
    this.emitSnapshot(true);
  }

  public setClickToMoveEnabled(enabled: boolean): void {
    this.character.setClickToMoveEnabled(enabled);
    this.emitSnapshot(true);
  }

  public handleStagePointerTap(clientX: number, clientY: number, mode: 'walk' | 'run' = 'walk'): boolean {
    if (!this.character.isClickToMoveEnabled()) return false;
    const canvas = this.studioRenderer.renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointerNdc, this.cameraDirector.camera);

    const hits = _raycaster.intersectObject(this.sceneManager.floorMesh, false);
    if (hits.length === 0) return false;

    const pt = hits[0].point;
    this.moveCharacterTo(pt.x, pt.z, mode);
    return true;
  }

  public togglePlayPause(): void {
    if (this.timeline.isPlaying) {
      this.timeline.pause();
      this.audioManager.pauseAll();
    } else {
      if (this.playbackMode === 'script') {
        this.timeline.setDuration(this.scriptPlayer.getTotalDuration());
        if (this.timeline.currentTime === 0) {
          this.scriptPlayer.resetCursor();
          this.executeScriptSync(0, true);
        }
      }
      this.timeline.play();
      this.audioManager.syncTimeline(this.timeline.currentTime, true);
    }
    this.lastTickTime = performance.now();
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public stop(): void {
    this.character.stopMovement(false);
    this.timeline.stop();
    this.audioManager.stopAll();
    if (this.playbackMode === 'script') {
      this.scriptPlayer.resetCursor();
      this.executeScriptSync(0, true);
    } else {
      this.character.animations.syncTime(0);
    }
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public restart(): void {
    if (this.playbackMode === 'script') {
      this.timeline.setDuration(this.scriptPlayer.getTotalDuration());
      this.scriptPlayer.resetCursor();
      this.character.resetTransform();
      this.timeline.restart();
      this.executeScriptSync(0, true);
    } else {
      this.timeline.restart();
      this.character.animations.syncTime(0);
    }
    this.audioManager.stopAll();
    this.audioManager.syncTimeline(0, true);
    this.lastTickTime = performance.now();
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public seek(timeSeconds: number): void {
    this.timeline.seek(timeSeconds);
    if (this.playbackMode === 'script') {
      this.executeScriptSync(this.timeline.currentTime, true);
      this.audioManager.syncTimeline(this.timeline.currentTime, this.timeline.isPlaying);
    } else {
      this.character.animations.syncTime(this.timeline.currentTime);
    }
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public setPlaybackSpeed(speed: number): void {
    this.timeline.setSpeed(speed);
    this.character.animations.setSpeed(speed);
    this.audioManager.setPlaybackRate(speed);
    this.emitSnapshot(true);
  }

  public setLoop(loop: boolean): void {
    this.timeline.setLoop(loop);
    this.character.animations.setLoop(loop);
    this.emitSnapshot(true);
  }

  // ---- Phase 4 Script Engine & Audio Synchronization API ----

  public setPlaybackMode(mode: PlaybackMode): void {
    if (this.playbackMode === mode) return;
    this.playbackMode = mode;
    this.audioManager.stopAll();
    if (mode === 'script') {
      this.timeline.pause();
      this.timeline.setDuration(this.scriptPlayer.getTotalDuration());
      this.timeline.seek(0);
      this.scriptPlayer.resetCursor();
      this.executeScriptSync(0, true);
    } else {
      this.timeline.pause();
      const dur = this.character.animations.getActiveDuration();
      this.timeline.setDuration(dur);
      this.timeline.seek(0);
      this.character.animations.syncTime(0);
    }
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public playScriptFromStart(): void {
    this.playbackMode = 'script';
    this.character.resetTransform();
    this.timeline.setDuration(this.scriptPlayer.getTotalDuration());
    this.scriptPlayer.resetCursor();
    this.timeline.restart();
    this.executeScriptSync(0, true);
    this.audioManager.stopAll();
    this.audioManager.syncTimeline(0, true);
    this.lastTickTime = performance.now();
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public applyScriptJson(jsonText: string): { ok: boolean } {
    const result = this.scriptPlayer.applyJson(jsonText);
    if (result.ok && this.playbackMode === 'script') {
      this.timeline.setDuration(this.scriptPlayer.getTotalDuration());
      this.timeline.seek(0);
      this.executeScriptSync(0, true);
    }
    this.requestFrame();
    this.emitSnapshot(true);
    return { ok: result.ok };
  }

  public resetScriptToDefault(): void {
    this.scriptPlayer.resetToDefault();
    if (this.playbackMode === 'script') {
      this.timeline.setDuration(this.scriptPlayer.getTotalDuration());
      this.timeline.seek(0);
      this.executeScriptSync(0, true);
    }
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public jumpToScene(sceneIndex: number): void {
    const start = this.scriptPlayer.getSceneStart(sceneIndex);
    this.playbackMode = 'script';
    this.timeline.setDuration(this.scriptPlayer.getTotalDuration());
    this.timeline.seek(start);
    this.executeScriptSync(start, true);
    this.audioManager.syncTimeline(start, this.timeline.isPlaying);
    this.lastTickTime = performance.now();
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public async addAudioFile(file: File, category: AudioCategory): Promise<void> {
    this.error = null;
    try {
      await this.audioManager.addTrackFromFile(file, category);
      this.emitSnapshot(true);
    } catch (err) {
      this.error = {
        message: err instanceof Error ? err.message : 'Failed to load audio file.',
        timestamp: Date.now(),
      };
      this.emitSnapshot(true);
    }
  }

  public removeAudioTrack(id: string): void {
    this.audioManager.removeTrack(id);
    this.emitSnapshot(true);
  }

  public updateAudioTrack(
    id: string,
    partial: Partial<Pick<AudioTrackRecord, 'volume' | 'muted' | 'startTime' | 'loop' | 'category'>>
  ): void {
    this.audioManager.updateTrack(id, partial);
    this.emitSnapshot(true);
  }

  public setAudioMasterVolume(volume: number): void {
    this.audioManager.setMasterVolume(volume);
    this.emitSnapshot(true);
  }

  public setAudioMuted(muted: boolean): void {
    this.audioManager.setMuted(muted);
    this.emitSnapshot(true);
  }

  // ---- Phase 5 Video Recording, Project Save/Load & Adaptive Quality API ----

  public setQualityPreset(preset: QualityPresetId): void {
    this.studioRenderer.setQualityPreset(preset);
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public startRecording(opts: {
    fps: number;
    bitrateMbps: number;
    recordScript: boolean;
    filenameBase?: string;
  }): boolean {
    const canvas = this.studioRenderer.renderer.domElement;
    if (opts.recordScript) {
      this.restoreLoopAfterRecord = this.timeline.loop;
      this.timeline.setLoop(false);
      this.playScriptFromStart();
    }
    const ok = this.recorder.start(canvas, {
      fps: opts.fps,
      bitrateMbps: opts.bitrateMbps,
      recordScriptMode: opts.recordScript,
      filenameBase: opts.filenameBase,
      onComplete: () => {
        if (this.restoreLoopAfterRecord !== null) {
          this.timeline.setLoop(this.restoreLoopAfterRecord);
          this.restoreLoopAfterRecord = null;
        }
        this.emitSnapshot(true);
      },
    });
    if (!ok && this.restoreLoopAfterRecord !== null) {
      this.timeline.setLoop(this.restoreLoopAfterRecord);
      this.restoreLoopAfterRecord = null;
    }
    this.lastTickTime = performance.now();
    this.requestFrame();
    this.emitSnapshot(true);
    return ok;
  }

  public stopRecording(): void {
    this.recorder.stop();
    if (this.restoreLoopAfterRecord !== null) {
      this.timeline.setLoop(this.restoreLoopAfterRecord);
      this.restoreLoopAfterRecord = null;
    }
    this.emitSnapshot(true);
  }

  public buildProjectData(name: string, id?: string): StudioProjectData {
    const loc = this.character.getLocomotionSnapshot();
    return {
      version: 1,
      id: id || `proj-${Date.now()}`,
      name: name.trim() || 'Untitled Project',
      savedAt: Date.now(),
      lighting: { ...this.lighting },
      cameraConfig: this.cameraDirector.getConfig(),
      cameraFov: Math.round(this.cameraDirector.getFov()),
      activeCameraPreset: this.cameraDirector.getActivePreset(),
      transform: this.character.getTransform(),
      locomotionConfig: { ...loc.config },
      roleMap: { ...loc.roleMap },
      scriptRawJson: this.scriptPlayer.getSnapshot(true).rawJson,
      playbackSpeed: this.timeline.speed,
      loop: this.timeline.loop,
      qualityPreset: this.studioRenderer.getQualityPreset(),
    };
  }

  public async saveProjectLocal(name: string): Promise<void> {
    const project = this.buildProjectData(name);
    await this.db.saveProject(project);
    await this.refreshSavedProjects();
    this.emitSnapshot(true);
  }

  public async loadProjectLocal(id: string): Promise<boolean> {
    const project = await this.db.loadProject(id);
    if (!project) return false;
    this.applyProjectData(project);
    return true;
  }

  public async deleteProjectLocal(id: string): Promise<void> {
    await this.db.deleteProject(id);
    await this.refreshSavedProjects();
    this.emitSnapshot(true);
  }

  public exportProjectJson(name: string): void {
    const project = this.buildProjectData(name);
    const json = serializeProject(project);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = slugifyProjectFilename(project.name);
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  public async importProjectFile(file: File): Promise<{ ok: boolean; error: string | null }> {
    try {
      const text = await file.text();
      const parsed = parseProjectJson(text);
      if (!parsed.ok || !parsed.project) {
        this.error = { message: parsed.error ?? 'Invalid project file.', timestamp: Date.now() };
        this.emitSnapshot(true);
        return { ok: false, error: parsed.error };
      }
      this.applyProjectData(parsed.project);
      await this.db.saveProject(parsed.project);
      await this.refreshSavedProjects();
      this.emitSnapshot(true);
      return { ok: true, error: null };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to read project file.';
      this.error = { message: msg, timestamp: Date.now() };
      this.emitSnapshot(true);
      return { ok: false, error: msg };
    }
  }

  private async refreshSavedProjects(): Promise<void> {
    this.savedProjects = await this.db.listProjects();
    this.emitSnapshot(true);
  }

  private applyProjectData(project: StudioProjectData): void {
    if (project.lighting) {
      this.lighting = { ...this.lighting, ...project.lighting };
      this.sceneManager.applyLighting(this.lighting);
      this.studioRenderer.setExposure(this.lighting.exposure);
      this.studioRenderer.setShadowsEnabled(this.lighting.shadowsEnabled);
    }
    if (project.qualityPreset) {
      this.studioRenderer.setQualityPreset(project.qualityPreset);
    }
    if (project.transform) {
      this.character.setTransform(project.transform);
    }
    if (project.locomotionConfig) {
      this.character.updateLocomotionConfig(project.locomotionConfig);
    }
    if (project.roleMap) {
      this.character.setClipRoleMapping(project.roleMap);
    }
    if (project.scriptRawJson) {
      this.scriptPlayer.applyJson(project.scriptRawJson);
    }
    if (project.cameraConfig) {
      const bounds = this.character.getWorldBoundingBox(_boundsBox);
      this.cameraDirector.updateConfig(project.cameraConfig, bounds);
    }
    if (project.activeCameraPreset) {
      const bounds = this.character.getWorldBoundingBox(_boundsBox);
      this.cameraDirector.applyPreset(
        project.activeCameraPreset,
        bounds,
        this.character.getTransform().rotationYDeg,
        true
      );
    }
    if (Number.isFinite(project.cameraFov)) {
      this.cameraDirector.setFov(project.cameraFov);
    }
    this.timeline.setSpeed(project.playbackSpeed || 1);
    this.character.animations.setSpeed(project.playbackSpeed || 1);
    this.audioManager.setPlaybackRate(project.playbackSpeed || 1);
    this.timeline.setLoop(Boolean(project.loop));
    this.character.animations.setLoop(Boolean(project.loop));
    this.playbackMode = 'script';
    this.timeline.setDuration(this.scriptPlayer.getTotalDuration());
    this.timeline.seek(0);
    this.executeScriptSync(0, true);
    this.requestFrame();
    this.emitSnapshot(true);
  }

  private executeScriptSync(globalTime: number, isSeek: boolean): void {
    this.scriptPlayer.syncToTime(
      globalTime,
      {
        onExecuteEvent: (event) => {
          this.handleScriptEvent(event);
        },
      },
      isSeek
    );
  }

  private handleScriptEvent(event: SceneEvent): void {
    if (event.type === 'camera') {
      const bounds = this.character.getWorldBoundingBox(_boundsBox);
      if (event.duration !== undefined && event.duration > 0) {
        this.cameraDirector.updateConfig({ transitionDuration: event.duration }, bounds);
      }
      if (event.action === 'moveTo' && event.position) {
        const tgt =
          event.target && Array.isArray(event.target)
            ? { x: event.target[0], y: event.target[1], z: event.target[2] }
            : undefined;
        this.cameraDirector.moveToCoordinates(
          { x: event.position[0], y: event.position[1], z: event.position[2] },
          tgt,
          event.fov,
          event.transition
        );
      } else {
        this.cameraDirector.applyPreset(
          event.action as CameraPresetId,
          bounds,
          this.character.getTransform().rotationYDeg,
          event.transition === 'cut'
        );
        if (event.fov !== undefined) {
          this.cameraDirector.setFov(event.fov);
        }
      }
      return;
    }

    if (event.type === 'character') {
      if (event.action === 'moveTo' && event.target) {
        const modeHint = event.animation?.toLowerCase().includes('run') ? 'run' : 'walk';
        this.character.moveTo(event.target[0], event.target[2], modeHint);
      } else if (event.action === 'play' && event.animation) {
        const lower = event.animation.toLowerCase();
        const activeAsset = this.activeCharacterId
          ? this.assetManager.getEntry(this.activeCharacterId)
          : null;
        const matched = activeAsset?.animations.find((c) => c.name.toLowerCase() === lower);
        if (matched) {
          this.character.stopMovement(false);
          this.character.animations.selectClip(matched.name, { crossFade: true, fadeDuration: 0.25 });
        }
      } else if (event.action === 'idle' || event.action === 'walk' || event.action === 'run') {
        this.character.setLocomotionMode(event.action);
      } else if (event.action === 'stop') {
        this.character.stopMovement(true);
      } else if (event.action === 'rotate' && event.rotationY !== undefined) {
        this.character.setTransform({ rotationYDeg: event.rotationY });
      } else if (event.action === 'reset') {
        this.character.resetTransform();
      }
      return;
    }

    if (event.type === 'lighting') {
      const def = LIGHTING_PRESETS[event.action];
      if (!def) return;
      this.lighting = {
        ...this.lighting,
        presetId: event.action,
        keyIntensity: event.keyIntensity ?? def.keyIntensity,
        fillIntensity: def.hemiIntensity,
        exposure: event.exposure ?? def.exposure,
      };
      this.sceneManager.applyLighting(this.lighting);
      this.studioRenderer.setExposure(this.lighting.exposure);
      return;
    }

    if (event.type === 'audio') {
      this.audioManager.triggerCue(event.trackId, event.action, event.volume, event.offset ?? 0);
    }
  }

  public setTransform(next: Partial<CharacterTransform>): void {
    this.character.setTransform(next);
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public resetTransform(): void {
    this.character.resetTransform();
    const bounds = this.character.getWorldBoundingBox(_boundsBox);
    this.cameraDirector.applyPreset('establishing', bounds, 0, false);
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public setShowSkeleton(visible: boolean): void {
    this.character.setShowSkeleton(visible);
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public setCameraPreset(presetId: CameraPresetId): void {
    const bounds = this.character.getWorldBoundingBox(_boundsBox);
    this.cameraDirector.applyPreset(presetId, bounds, this.character.getTransform().rotationYDeg, false);
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public resetCamera(): void {
    const bounds = this.character.getWorldBoundingBox(_boundsBox);
    this.cameraDirector.resetView(bounds, this.character.getTransform().rotationYDeg);
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public setCameraFov(fov: number): void {
    this.cameraDirector.setFov(fov);
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public setCameraFocalLength(mm: number): void {
    this.cameraDirector.setFocalLengthMm(mm);
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public setCameraTransitionMode(mode: CameraTransitionMode): void {
    this.cameraDirector.setTransitionMode(mode);
    this.emitSnapshot(true);
  }

  public setCameraTrackingMode(mode: CameraTrackingMode): void {
    const bounds = this.character.getWorldBoundingBox(_boundsBox);
    this.cameraDirector.setTrackingMode(mode, bounds);
    this.lastTickTime = performance.now();
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public updateCameraConfig(partial: Partial<CameraDirectorConfig>): void {
    const bounds = this.character.getWorldBoundingBox(_boundsBox);
    this.cameraDirector.updateConfig(partial, bounds);
    this.lastTickTime = performance.now();
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public moveCameraTo(
    pos: Vector3Tuple,
    target?: Vector3Tuple,
    fov?: number,
    overrideMode?: CameraTransitionMode
  ): void {
    this.cameraDirector.moveToCoordinates(pos, target, fov, overrideMode);
    this.lastTickTime = performance.now();
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public applyLightingPreset(presetId: LightingPresetId): void {
    const def = LIGHTING_PRESETS[presetId];
    this.lighting = {
      ...this.lighting,
      presetId,
      keyIntensity: def.keyIntensity,
      fillIntensity: def.hemiIntensity,
      exposure: def.exposure,
    };
    this.sceneManager.applyLighting(this.lighting);
    this.studioRenderer.setExposure(this.lighting.exposure);
    this.requestFrame();
    this.emitSnapshot(true);
  }

  public updateLighting(partial: Partial<LightingConfig>): void {
    this.lighting = { ...this.lighting, ...partial };
    this.sceneManager.applyLighting(this.lighting);
    if (partial.exposure !== undefined) {
      this.studioRenderer.setExposure(this.lighting.exposure);
    }
    if (partial.shadowsEnabled !== undefined) {
      this.studioRenderer.setShadowsEnabled(this.lighting.shadowsEnabled);
    }
    this.requestFrame();
    this.emitSnapshot(true);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.studioRenderer.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  /**
   * Coalesced on-demand + active-animation frame scheduler.
   * Safe for software WebGL (SwiftShader) without stalling the browser UI.
   */
  public requestFrame(): void {
    if (this.disposed || this.contextLost) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }

    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) {
        this.renderBusy = false;
        return;
      }

      this.renderDirty = false;
      const now = performance.now();
      const deltaSec = Math.min(0.1, Math.max(0, (now - this.lastTickTime) / 1000));
      this.lastTickTime = now;

      let keepRunning = false;

      // Advance deterministic Phase 2 character locomotion synchronized to master clock
      const moved = this.character.updateLocomotion(deltaSec * this.timeline.speed);
      if (moved) {
        keepRunning = true;
        if (this.playbackMode === 'clip') {
          const activeDur = this.character.animations.getActiveDuration();
          if (activeDur > 0 && Math.abs(this.timeline.duration - activeDur) > 0.01) {
            this.timeline.setDuration(activeDur);
          }
        }
      }

      if (this.timeline.isPlaying) {
        const progressed = this.timeline.tick(deltaSec);
        if (progressed) {
          if (this.playbackMode === 'script') {
            this.executeScriptSync(this.timeline.currentTime, false);
            this.character.animations.advance(deltaSec);
            this.audioManager.syncTimeline(this.timeline.currentTime, true);
          } else if (this.character.animations.isBlending() || this.character.isMoving()) {
            this.character.animations.advance(deltaSec);
            const dur = this.character.animations.getActiveDuration();
            if (dur > 0) {
              this.timeline.setDuration(dur);
              this.timeline.seek(this.character.animations.getActionTime() % dur);
            }
          } else {
            this.character.animations.syncTime(this.timeline.currentTime);
          }
          keepRunning = this.timeline.isPlaying;
        }
        if (!this.timeline.isPlaying) {
          this.audioManager.pauseAll();
          if (this.recorder.isRecordingScript()) {
            this.stopRecording();
          }
        }
      } else if (this.character.animations.isBlending()) {
        if (this.character.animations.updateBlend(deltaSec)) {
          keepRunning = true;
        }
      }

      if (this.character.isMoving() || this.character.animations.isBlending() || this.recorder.getSnapshot().isRecording) {
        keepRunning = true;
      }

      const subjectBounds = this.character.getWorldBoundingBox(_boundsBox);
      const camActive = this.cameraDirector.update(
        deltaSec,
        subjectBounds,
        this.character.getTransform().rotationYDeg,
        this.character.isMoving()
      );
      if (camActive || this.cameraDirector.isOrbiting()) {
        keepRunning = true;
      }

      this.studioRenderer.render(this.sceneManager.scene, this.cameraDirector.camera);

      // Update real measured FPS
      this.fpsSamples += 1;
      this.fpsAccumMs += deltaSec * 1000;
      let fpsUpdated = false;
      if (this.fpsAccumMs >= 500) {
        this.measuredFps = Math.round((this.fpsSamples * 1000) / this.fpsAccumMs);
        this.fpsSamples = 0;
        this.fpsAccumMs = 0;
        fpsUpdated = true;
      }

      if (keepRunning || fpsUpdated) {
        this.emitSnapshot(false);
      }

      const finish = () => {
        this.renderBusy = false;
        if (this.disposed) return;
        if (this.renderDirty || keepRunning) {
          this.requestFrame();
        }
      };

      if (this.studioRenderer.capabilities.isSoftwareGl) {
        this.afterDraw(finish);
      } else {
        finish();
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.listeners.clear();
    this.recorder.dispose();
    this.audioManager.dispose();
    this.character.dispose();
    this.assetManager.disposeAll();
    this.cameraDirector.dispose();
    this.sceneManager.dispose();
    this.studioRenderer.dispose();
  }
}
