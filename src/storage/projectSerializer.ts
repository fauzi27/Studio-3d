import type { QualityPresetId, StudioProjectData } from '../types/studio';
import { parseAndValidateScript } from '../script/ScriptParser';

export interface QualitySettings {
  pixelRatioCap: number;
  shadowsAllowed: boolean;
}

/**
 * Pure quality profile resolver tuned for mobile GPUs and desktop workstations.
 */
export function computeQualitySettings(
  preset: QualityPresetId,
  opts: { isSoftwareGl: boolean; isCoarsePointer: boolean; devicePixelRatio: number }
): QualitySettings {
  if (opts.isSoftwareGl) {
    return { pixelRatioCap: 1, shadowsAllowed: false };
  }
  const dpr = Math.max(1, Number.isFinite(opts.devicePixelRatio) ? opts.devicePixelRatio : 1);
  if (preset === 'performance') {
    return { pixelRatioCap: 1, shadowsAllowed: false };
  }
  if (preset === 'balanced') {
    return { pixelRatioCap: Math.min(dpr, 1.5), shadowsAllowed: true };
  }
  if (preset === 'high') {
    return { pixelRatioCap: Math.min(dpr, 2), shadowsAllowed: true };
  }
  // Auto: conserve battery/memory on mobile touch devices while keeping desktop crisp
  if (opts.isCoarsePointer) {
    return { pixelRatioCap: Math.min(dpr, 1.35), shadowsAllowed: true };
  }
  return { pixelRatioCap: Math.min(dpr, 2), shadowsAllowed: true };
}

export function serializeProject(project: StudioProjectData): string {
  return JSON.stringify(project, null, 2);
}

export interface ParsedProjectResult {
  ok: boolean;
  project: StudioProjectData | null;
  error: string | null;
}

/**
 * Validates imported .cinematic.json project files defensively so corrupt files
 * never crash the engine or break studio state.
 */
export function parseProjectJson(jsonText: string): ParsedProjectResult {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      project: null,
      error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON syntax.',
    };
  }

  if (!raw || typeof raw !== 'object') {
    return { ok: false, project: null, error: 'Project file must contain a JSON object.' };
  }

  const obj = raw as Record<string, unknown>;
  if (typeof obj.name !== 'string' || !obj.name.trim()) {
    return { ok: false, project: null, error: 'Project is missing a valid name.' };
  }
  if (typeof obj.scriptRawJson !== 'string') {
    return { ok: false, project: null, error: 'Project is missing scriptRawJson.' };
  }

  const scriptCheck = parseAndValidateScript(obj.scriptRawJson);
  if (!scriptCheck.ok) {
    return {
      ok: false,
      project: null,
      error: scriptCheck.diagnostics[0]?.message ?? 'Embedded scene script is invalid.',
    };
  }

  const qualityRaw = obj.qualityPreset;
  const qualityPreset: QualityPresetId =
    qualityRaw === 'performance' ||
    qualityRaw === 'balanced' ||
    qualityRaw === 'high' ||
    qualityRaw === 'auto'
      ? qualityRaw
      : 'auto';

  const project: StudioProjectData = {
    version: 1,
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `proj-${Date.now()}`,
    name: obj.name.trim(),
    savedAt: typeof obj.savedAt === 'number' && Number.isFinite(obj.savedAt) ? obj.savedAt : Date.now(),
    lighting: obj.lighting as StudioProjectData['lighting'],
    cameraConfig: obj.cameraConfig as StudioProjectData['cameraConfig'],
    cameraFov:
      typeof obj.cameraFov === 'number' && Number.isFinite(obj.cameraFov)
        ? Math.max(18, Math.min(90, obj.cameraFov))
        : 38,
    activeCameraPreset: (obj.activeCameraPreset ?? 'establishing') as StudioProjectData['activeCameraPreset'],
    transform: obj.transform as StudioProjectData['transform'],
    locomotionConfig: obj.locomotionConfig as StudioProjectData['locomotionConfig'],
    roleMap: obj.roleMap as StudioProjectData['roleMap'],
    scriptRawJson: obj.scriptRawJson,
    playbackSpeed:
      typeof obj.playbackSpeed === 'number' && Number.isFinite(obj.playbackSpeed)
        ? Math.max(0.25, Math.min(4, obj.playbackSpeed))
        : 1,
    loop: typeof obj.loop === 'boolean' ? obj.loop : true,
    qualityPreset,
  };

  return { ok: true, project, error: null };
}

export function slugifyProjectFilename(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${cleaned || 'cinematic-project'}.cinematic.json`;
}
