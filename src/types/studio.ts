export type AppMode = 'studio' | 'cinema';

export type AssetRole = 'character' | 'environment';

export type AssetSource = 'builtin' | 'file' | 'url';

export type LightingPresetId = 'studio-warm' | 'cool-noir' | 'high-key' | 'sunset-rim';

export type CameraPresetId =
  | 'establishing'
  | 'wide'
  | 'medium'
  | 'closeup'
  | 'extreme-closeup'
  | 'front'
  | 'side'
  | 'back-tracking'
  | 'front-tracking'
  | 'orbit'
  | 'low'
  | 'high';

export type CameraTransitionMode = 'smooth' | 'cut';

export type CameraTrackingMode = 'none' | 'follow' | 'back-tracking' | 'front-tracking' | 'orbit';

export interface CameraDirectorConfig {
  transitionMode: CameraTransitionMode;
  transitionDuration: number;
  trackingMode: CameraTrackingMode;
  lookAtCharacter: boolean;
  followDistance: number;
  cameraHeight: number;
  lookAtOffsetY: number;
  orbitSpeedDeg: number;
}

export interface CameraSnapshot {
  activePreset: CameraPresetId | null;
  fov: number;
  focalLengthMm: number;
  isTransitioning: boolean;
  position: Vector3Tuple;
  target: Vector3Tuple;
  config: CameraDirectorConfig;
}

export type MobileSheetTab = 'none' | 'assets' | 'inspector';

export type InspectorSection = 'animation' | 'transform' | 'camera' | 'script' | 'lighting';

export type PlaybackMode = 'clip' | 'script';

export type ScriptEventType = 'camera' | 'character' | 'lighting' | 'audio';

export interface SceneCameraEvent {
  time: number;
  type: 'camera';
  action: string;
  duration?: number;
  transition?: CameraTransitionMode;
  target?: 'character' | [number, number, number];
  position?: [number, number, number];
  fov?: number;
}

export interface SceneCharacterEvent {
  time: number;
  type: 'character';
  action: string;
  duration?: number;
  target?: [number, number, number];
  animation?: string;
  rotationY?: number;
}

export interface SceneLightingEvent {
  time: number;
  type: 'lighting';
  action: LightingPresetId;
  duration?: number;
  exposure?: number;
  keyIntensity?: number;
}

export interface SceneAudioEvent {
  time: number;
  type: 'audio';
  action: 'play' | 'stop';
  trackId: string;
  duration?: number;
  volume?: number;
  offset?: number;
}

export type SceneEvent =
  | SceneCameraEvent
  | SceneCharacterEvent
  | SceneLightingEvent
  | SceneAudioEvent;

export interface SceneScript {
  name: string;
  duration: number;
  transitionDuration?: number;
  events: SceneEvent[];
}

export interface ScriptDiagnostic {
  level: 'error' | 'warning';
  sceneIndex?: number;
  eventIndex?: number;
  message: string;
}

export interface ScriptSnapshot {
  enabled: boolean;
  scenes: SceneScript[];
  totalDuration: number;
  activeSceneIndex: number;
  activeSceneName: string;
  sceneLocalTime: number;
  activeEventLabel: string | null;
  fadeAlpha: number;
  diagnostics: ScriptDiagnostic[];
  rawJson: string;
  appliedAt: number;
}

export type AudioCategory = 'bgm' | 'sfx' | 'dialogue';

export interface AudioTrackRecord {
  id: string;
  name: string;
  category: AudioCategory;
  source: 'file' | 'url';
  duration: number;
  startTime: number;
  volume: number;
  muted: boolean;
  loop: boolean;
}

export interface AudioSnapshot {
  tracks: AudioTrackRecord[];
  masterVolume: number;
  muted: boolean;
}

export type QualityPresetId = 'auto' | 'performance' | 'balanced' | 'high';

export interface ExportSnapshot {
  isRecording: boolean;
  elapsedSec: number;
  fps: number;
  bitrateMbps: number;
  supportedMimeType: string | null;
  isSupported: boolean;
  lastExportSizeBytes: number | null;
  lastExportName: string | null;
  recordScriptMode: boolean;
  error: string | null;
}

export interface StudioProjectData {
  version: 1;
  id: string;
  name: string;
  savedAt: number;
  lighting: LightingConfig;
  cameraConfig: CameraDirectorConfig;
  cameraFov: number;
  activeCameraPreset: CameraPresetId | null;
  transform: CharacterTransform;
  locomotionConfig: LocomotionConfig;
  roleMap: ClipRoleMapping;
  scriptRawJson: string;
  playbackSpeed: number;
  loop: boolean;
  qualityPreset: QualityPresetId;
}

export interface ProjectListItem {
  id: string;
  name: string;
  savedAt: number;
  sceneCount: number;
  durationSec: number;
}

export interface Vector3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface ClipMetadata {
  name: string;
  duration: number;
  trackCount: number;
  index: number;
}

export interface ModelMetadata {
  meshCount: number;
  skinnedMeshCount: number;
  boneCount: number;
  triangleCount: number;
  materialCount: number;
  textureCount: number;
  hasSkeleton: boolean;
  hasMorphTargets: boolean;
  dimensions: Vector3Tuple;
  animations: ClipMetadata[];
  generator?: string;
}

export interface LoadedAssetRecord {
  id: string;
  name: string;
  role: AssetRole;
  source: AssetSource;
  sourceUrl?: string;
  fileSizeBytes?: number;
  loadedAt: number;
  isActive: boolean;
  metadata: ModelMetadata;
}

export interface CharacterTransform {
  position: Vector3Tuple;
  rotationYDeg: number;
  scale: number;
}

export interface LightingConfig {
  presetId: LightingPresetId;
  keyIntensity: number;
  fillIntensity: number;
  exposure: number;
  shadowsEnabled: boolean;
  showStage: boolean;
  showGrid: boolean;
}

export interface PlaybackState {
  mode: PlaybackMode;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  speed: number;
  loop: boolean;
  activeClipName: string | null;
}

export interface PerformanceStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  isSoftwareGl: boolean;
  rendererLabel: string;
}

export interface StudioError {
  message: string;
  detail?: string;
  timestamp: number;
}

export type LocomotionState = 'idle' | 'walk' | 'run';

export interface ClipRoleMapping {
  idle: string | null;
  walk: string | null;
  run: string | null;
}

export interface BlendWeightEntry {
  name: string;
  weight: number;
}

export interface LocomotionConfig {
  walkSpeed: number;
  runSpeed: number;
  blendDuration: number;
  turnSpeedDeg: number;
  autoRotate: boolean;
}

export interface LocomotionSnapshot {
  state: LocomotionState;
  isMoving: boolean;
  currentSpeed: number;
  targetPosition: Vector3Tuple | null;
  remainingDistance: number;
  clickToMoveEnabled: boolean;
  roleMap: ClipRoleMapping;
  config: LocomotionConfig;
  blendWeights: BlendWeightEntry[];
}

export interface StudioSnapshot {
  initialized: boolean;
  contextLost: boolean;
  loading: boolean;
  loadingMessage: string;
  loadingProgress: number | null;
  error: StudioError | null;
  assets: LoadedAssetRecord[];
  activeCharacterId: string | null;
  activeEnvironmentId: string | null;
  transform: CharacterTransform;
  locomotion: LocomotionSnapshot;
  playback: PlaybackState;
  lighting: LightingConfig;
  camera: CameraSnapshot;
  script: ScriptSnapshot;
  audio: AudioSnapshot;
  qualityPreset: QualityPresetId;
  exportState: ExportSnapshot;
  savedProjects: ProjectListItem[];
  activeCameraPreset: CameraPresetId | null;
  cameraFov: number;
  showSkeleton: boolean;
  stats: PerformanceStats;
}
