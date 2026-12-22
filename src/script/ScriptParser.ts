import type {
  CameraPresetId,
  CameraTransitionMode,
  LightingPresetId,
  SceneAudioEvent,
  SceneCameraEvent,
  SceneCharacterEvent,
  SceneEvent,
  SceneLightingEvent,
  SceneScript,
  ScriptDiagnostic,
} from '../types/studio';

const VALID_CAMERA_PRESETS = new Set<CameraPresetId>([
  'establishing',
  'wide',
  'medium',
  'closeup',
  'extreme-closeup',
  'front',
  'side',
  'back-tracking',
  'front-tracking',
  'orbit',
  'low',
  'high',
]);

const CAMERA_ALIASES: Record<string, CameraPresetId> = {
  est: 'establishing',
  'wide-shot': 'wide',
  'medium-shot': 'medium',
  med: 'medium',
  'close-up': 'closeup',
  cu: 'closeup',
  'extreme-close-up': 'extreme-closeup',
  ecu: 'extreme-closeup',
  'front-shot': 'front',
  'side-shot': 'side',
  tracking: 'back-tracking',
  'back-track': 'back-tracking',
  backtrack: 'back-tracking',
  'front-track': 'front-tracking',
  fronttrack: 'front-tracking',
  'orbit-shot': 'orbit',
  'low-angle': 'low',
  'high-angle': 'high',
};

const VALID_LIGHTING_PRESETS = new Set<LightingPresetId>([
  'studio-warm',
  'cool-noir',
  'high-key',
  'sunset-rim',
]);

const VALID_CHARACTER_ACTIONS = new Set([
  'moveto',
  'idle',
  'walk',
  'run',
  'stop',
  'play',
  'rotate',
  'reset',
]);

export const DEFAULT_SCENE_SCRIPTS: SceneScript[] = [
  {
    name: 'Scene 01 — Soundstage Arrival',
    duration: 8,
    transitionDuration: 0.45,
    events: [
      { time: 0, type: 'lighting', action: 'studio-warm' },
      { time: 0, type: 'camera', action: 'establishing', transition: 'cut' },
      { time: 0.4, type: 'character', action: 'moveTo', target: [0, 0, 2.2], animation: 'Walk', duration: 3.2 },
      { time: 1.6, type: 'camera', action: 'back-tracking', transition: 'smooth', duration: 0.8 },
      { time: 4.0, type: 'character', action: 'idle' },
      { time: 4.3, type: 'camera', action: 'front', transition: 'smooth', duration: 0.7 },
      { time: 5.0, type: 'character', action: 'play', animation: 'Wave', duration: 2.2 },
    ],
  },
  {
    name: 'Scene 02 — Close Inspection',
    duration: 6,
    transitionDuration: 0.45,
    events: [
      { time: 0, type: 'lighting', action: 'sunset-rim' },
      { time: 0, type: 'camera', action: 'closeup', transition: 'cut' },
      { time: 1.8, type: 'camera', action: 'orbit', transition: 'smooth', duration: 0.9 },
      { time: 2.0, type: 'character', action: 'moveTo', target: [-1.8, 0, 0.2], animation: 'Walk', duration: 2.8 },
      { time: 4.8, type: 'character', action: 'idle' },
      { time: 4.9, type: 'camera', action: 'low', transition: 'smooth', duration: 0.6 },
    ],
  },
];

export function formatScenesJson(scenes: SceneScript[]): string {
  return JSON.stringify({ scenes }, null, 2);
}

export function normalizeCameraAction(raw: string): CameraPresetId | 'moveTo' | null {
  const key = raw.trim().toLowerCase().replace(/\s+/g, '-');
  if (key === 'moveto' || key === 'move-to') return 'moveTo';
  if (VALID_CAMERA_PRESETS.has(key as CameraPresetId)) return key as CameraPresetId;
  return CAMERA_ALIASES[key] ?? null;
}

function isVec3(value: unknown): value is [number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

export interface ParsedScriptResult {
  ok: boolean;
  scenes: SceneScript[];
  totalDuration: number;
  diagnostics: ScriptDiagnostic[];
}

export function parseAndValidateScript(jsonText: string): ParsedScriptResult {
  const diagnostics: ScriptDiagnostic[] = [];
  let parsed: unknown;

  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      scenes: [],
      totalDuration: 0,
      diagnostics: [
        {
          level: 'error',
          message: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON syntax.',
        },
      ],
    };
  }

  let rawScenes: unknown[];
  if (Array.isArray(parsed)) {
    rawScenes = parsed;
  } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { scenes?: unknown }).scenes)) {
    rawScenes = (parsed as { scenes: unknown[] }).scenes;
  } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { events?: unknown }).events)) {
    rawScenes = [parsed];
  } else {
    return {
      ok: false,
      scenes: [],
      totalDuration: 0,
      diagnostics: [
        {
          level: 'error',
          message: 'Root JSON must be a scene object ({ name, duration, events }), an array of scenes, or { scenes: [...] }.',
        },
      ],
    };
  }

  if (rawScenes.length === 0) {
    return {
      ok: false,
      scenes: [],
      totalDuration: 0,
      diagnostics: [{ level: 'error', message: 'At least one scene is required.' }],
    };
  }

  const scenes: SceneScript[] = [];

  rawScenes.forEach((rawScene, sceneIndex) => {
    if (!rawScene || typeof rawScene !== 'object') {
      diagnostics.push({
        level: 'error',
        sceneIndex,
        message: `Scene ${sceneIndex + 1} must be an object.`,
      });
      return;
    }

    const s = rawScene as Record<string, unknown>;
    const name =
      typeof s.name === 'string' && s.name.trim().length > 0
        ? s.name.trim()
        : `Scene ${String(sceneIndex + 1).padStart(2, '0')}`;

    const duration = typeof s.duration === 'number' && Number.isFinite(s.duration) ? s.duration : 0;
    if (duration <= 0) {
      diagnostics.push({
        level: 'error',
        sceneIndex,
        message: `${name}: duration must be a positive number (seconds).`,
      });
      return;
    }

    const transitionDuration =
      typeof s.transitionDuration === 'number' && Number.isFinite(s.transitionDuration)
        ? Math.max(0, Math.min(2, s.transitionDuration))
        : 0.4;

    if (!Array.isArray(s.events)) {
      diagnostics.push({
        level: 'error',
        sceneIndex,
        message: `${name}: events must be an array.`,
      });
      return;
    }

    const validEvents: Array<{ event: SceneEvent; order: number }> = [];

    s.events.forEach((rawEvt, eventIndex) => {
      if (!rawEvt || typeof rawEvt !== 'object') {
        diagnostics.push({
          level: 'error',
          sceneIndex,
          eventIndex,
          message: `${name} event #${eventIndex + 1}: must be an object.`,
        });
        return;
      }

      const ev = rawEvt as Record<string, unknown>;
      const time = typeof ev.time === 'number' && Number.isFinite(ev.time) ? ev.time : NaN;
      if (!Number.isFinite(time) || time < 0) {
        diagnostics.push({
          level: 'error',
          sceneIndex,
          eventIndex,
          message: `${name} event #${eventIndex + 1}: time must be a number >= 0.`,
        });
        return;
      }

      if (time > duration) {
        diagnostics.push({
          level: 'warning',
          sceneIndex,
          eventIndex,
          message: `${name} event #${eventIndex + 1}: time (${time}s) exceeds scene duration (${duration}s) and will not trigger.`,
        });
      }

      const evDuration =
        typeof ev.duration === 'number' && Number.isFinite(ev.duration) && ev.duration >= 0
          ? ev.duration
          : undefined;

      if (ev.type === 'camera') {
        const actionRaw = typeof ev.action === 'string' ? ev.action : '';
        const normalized = normalizeCameraAction(actionRaw);
        if (!normalized) {
          diagnostics.push({
            level: 'error',
            sceneIndex,
            eventIndex,
            message: `${name} event #${eventIndex + 1}: unknown camera action "${actionRaw}".`,
          });
          return;
        }
        const transition: CameraTransitionMode | undefined =
          ev.transition === 'cut' || ev.transition === 'smooth' ? ev.transition : undefined;
        const camEvent: SceneCameraEvent = {
          time,
          type: 'camera',
          action: normalized,
          duration: evDuration,
          transition,
          fov: typeof ev.fov === 'number' && Number.isFinite(ev.fov) ? Math.max(18, Math.min(90, ev.fov)) : undefined,
        };
        if (ev.target === 'character' || isVec3(ev.target)) {
          camEvent.target = ev.target;
        }
        if (isVec3(ev.position)) {
          camEvent.position = ev.position;
        } else if (normalized === 'moveTo') {
          diagnostics.push({
            level: 'error',
            sceneIndex,
            eventIndex,
            message: `${name} event #${eventIndex + 1}: camera moveTo requires position: [x, y, z].`,
          });
          return;
        }
        validEvents.push({ event: camEvent, order: eventIndex });
      } else if (ev.type === 'character') {
        const actionRaw = typeof ev.action === 'string' ? ev.action.trim() : '';
        const actionLower = actionRaw.toLowerCase();
        if (!VALID_CHARACTER_ACTIONS.has(actionLower)) {
          diagnostics.push({
            level: 'error',
            sceneIndex,
            eventIndex,
            message: `${name} event #${eventIndex + 1}: unknown character action "${actionRaw}".`,
          });
          return;
        }
        const charEvent: SceneCharacterEvent = {
          time,
          type: 'character',
          action: actionLower === 'moveto' ? 'moveTo' : actionLower,
          duration: evDuration,
          animation: typeof ev.animation === 'string' ? ev.animation.trim() : undefined,
          rotationY:
            typeof ev.rotationY === 'number' && Number.isFinite(ev.rotationY)
              ? ev.rotationY
              : undefined,
        };
        if (isVec3(ev.target)) {
          charEvent.target = ev.target;
        } else if (charEvent.action === 'moveTo') {
          diagnostics.push({
            level: 'error',
            sceneIndex,
            eventIndex,
            message: `${name} event #${eventIndex + 1}: character moveTo requires target: [x, y, z].`,
          });
          return;
        }
        validEvents.push({ event: charEvent, order: eventIndex });
      } else if (ev.type === 'lighting') {
        const preset = typeof ev.action === 'string' ? (ev.action.trim() as LightingPresetId) : null;
        if (!preset || !VALID_LIGHTING_PRESETS.has(preset)) {
          diagnostics.push({
            level: 'error',
            sceneIndex,
            eventIndex,
            message: `${name} event #${eventIndex + 1}: lighting action must be one of studio-warm, cool-noir, high-key, sunset-rim.`,
          });
          return;
        }
        const lightEvent: SceneLightingEvent = {
          time,
          type: 'lighting',
          action: preset,
          duration: evDuration,
          exposure:
            typeof ev.exposure === 'number' && Number.isFinite(ev.exposure)
              ? Math.max(0.4, Math.min(2.2, ev.exposure))
              : undefined,
          keyIntensity:
            typeof ev.keyIntensity === 'number' && Number.isFinite(ev.keyIntensity)
              ? Math.max(0, Math.min(6, ev.keyIntensity))
              : undefined,
        };
        validEvents.push({ event: lightEvent, order: eventIndex });
      } else if (ev.type === 'audio') {
        const action = ev.action === 'stop' ? 'stop' : ev.action === 'play' ? 'play' : null;
        const trackId = typeof ev.trackId === 'string' ? ev.trackId.trim() : '';
        if (!action || !trackId) {
          diagnostics.push({
            level: 'error',
            sceneIndex,
            eventIndex,
            message: `${name} event #${eventIndex + 1}: audio event requires action ("play" | "stop") and trackId.`,
          });
          return;
        }
        const audioEvent: SceneAudioEvent = {
          time,
          type: 'audio',
          action,
          trackId,
          duration: evDuration,
          volume:
            typeof ev.volume === 'number' && Number.isFinite(ev.volume)
              ? Math.max(0, Math.min(1, ev.volume))
              : undefined,
          offset:
            typeof ev.offset === 'number' && Number.isFinite(ev.offset) && ev.offset >= 0
              ? ev.offset
              : undefined,
        };
        validEvents.push({ event: audioEvent, order: eventIndex });
      } else {
        diagnostics.push({
          level: 'error',
          sceneIndex,
          eventIndex,
          message: `${name} event #${eventIndex + 1}: unsupported type "${String(ev.type)}".`,
        });
      }
    });

    // Deterministic chronological sort (stable by original order)
    validEvents.sort((a, b) => a.event.time - b.event.time || a.order - b.order);

    // Conflict detection: warn on simultaneous camera cuts or overlapping moveTo events
    let lastCameraTime: number | null = null;
    let lastMoveEnd = -1;
    const resolvedEvents: SceneEvent[] = [];

    for (const { event } of validEvents) {
      if (event.type === 'camera') {
        if (lastCameraTime !== null && Math.abs(event.time - lastCameraTime) < 0.05) {
          diagnostics.push({
            level: 'warning',
            sceneIndex,
            message: `${name}: multiple camera events at ${event.time.toFixed(1)}s — later event takes priority.`,
          });
          resolvedEvents.pop();
        }
        lastCameraTime = event.time;
      } else if (event.type === 'character' && event.action === 'moveTo') {
        if (event.time < lastMoveEnd - 0.05) {
          diagnostics.push({
            level: 'warning',
            sceneIndex,
            message: `${name}: character moveTo at ${event.time.toFixed(1)}s overrides an earlier move ending at ${lastMoveEnd.toFixed(1)}s.`,
          });
        }
        lastMoveEnd = event.time + (event.duration ?? 2.5);
      }
      resolvedEvents.push(event);
    }

    scenes.push({
      name,
      duration,
      transitionDuration,
      events: resolvedEvents,
    });
  });

  const hasErrors = diagnostics.some((d) => d.level === 'error');
  const totalDuration = scenes.reduce((sum, s) => sum + s.duration, 0);

  return {
    ok: !hasErrors && scenes.length > 0,
    scenes: hasErrors ? [] : scenes,
    totalDuration: hasErrors ? 0 : totalDuration,
    diagnostics,
  };
}

export interface SceneTimeResolution {
  sceneIndex: number;
  scene: SceneScript;
  sceneStartTime: number;
  localTime: number;
  fadeAlpha: number;
}

export function resolveSceneAtTime(
  scenes: SceneScript[],
  globalTime: number
): SceneTimeResolution | null {
  if (scenes.length === 0) return null;
  const total = scenes.reduce((sum, s) => sum + s.duration, 0);
  const clamped = Math.max(0, Math.min(total, globalTime));

  let cursor = 0;
  for (let i = 0; i < scenes.length; i += 1) {
    const scene = scenes[i];
    const sceneEnd = cursor + scene.duration;
    const isLast = i === scenes.length - 1;
    if (clamped < sceneEnd || isLast) {
      const localTime = Math.max(0, Math.min(scene.duration, clamped - cursor));
      const fadeDur = Math.min(scene.duration * 0.25, scene.transitionDuration ?? 0.4);
      let fadeAlpha = 0;
      if (fadeDur > 0.05) {
        if (i > 0 && localTime < fadeDur) {
          fadeAlpha = 1 - localTime / fadeDur;
        } else if (!isLast && scene.duration - localTime < fadeDur) {
          fadeAlpha = 1 - (scene.duration - localTime) / fadeDur;
        }
      }
      return {
        sceneIndex: i,
        scene,
        sceneStartTime: cursor,
        localTime,
        fadeAlpha: Math.max(0, Math.min(1, fadeAlpha)),
      };
    }
    cursor = sceneEnd;
  }

  return null;
}

export function getSceneStartTime(scenes: SceneScript[], index: number): number {
  let cursor = 0;
  for (let i = 0; i < Math.min(index, scenes.length); i += 1) {
    cursor += scenes[i].duration;
  }
  return cursor;
}
