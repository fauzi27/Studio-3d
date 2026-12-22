import type { SceneEvent, SceneScript, ScriptDiagnostic, ScriptSnapshot } from '../types/studio';
import {
  DEFAULT_SCENE_SCRIPTS,
  formatScenesJson,
  getSceneStartTime,
  parseAndValidateScript,
  resolveSceneAtTime,
} from './ScriptParser';

export interface ScriptExecutionCallbacks {
  onExecuteEvent: (event: SceneEvent, sceneIndex: number, isSeekCatchup: boolean) => void;
  onSceneChange?: (sceneIndex: number, scene: SceneScript) => void;
}

/**
 * Deterministic timeline-driven scene script executor.
 * Never maintains its own timer — strictly consumes MasterTimeline globalTime.
 */
export class ScriptPlayer {
  private scenes: SceneScript[] = DEFAULT_SCENE_SCRIPTS.map((s) => ({
    ...s,
    events: s.events.map((e) => ({ ...e })),
  }));
  private rawJson = formatScenesJson(this.scenes);
  private diagnostics: ScriptDiagnostic[] = [];
  private appliedAt = Date.now();

  private activeSceneIndex = 0;
  private sceneLocalTime = 0;
  private fadeAlpha = 0;
  private activeEventLabel: string | null = null;
  private lastGlobalTime = -1;
  private firedKeys = new Set<string>();

  public getScenes(): SceneScript[] {
    return this.scenes;
  }

  public getTotalDuration(): number {
    return this.scenes.reduce((sum, s) => sum + s.duration, 0);
  }

  public getSceneStart(sceneIndex: number): number {
    return getSceneStartTime(this.scenes, sceneIndex);
  }

  public applyJson(jsonText: string): { ok: boolean; diagnostics: ScriptDiagnostic[] } {
    this.rawJson = jsonText;
    const result = parseAndValidateScript(jsonText);
    this.diagnostics = result.diagnostics;
    if (result.ok) {
      this.scenes = result.scenes;
      this.appliedAt = Date.now();
      this.resetCursor();
    }
    return { ok: result.ok, diagnostics: result.diagnostics };
  }

  public resetToDefault(): void {
    this.scenes = DEFAULT_SCENE_SCRIPTS.map((s) => ({
      ...s,
      events: s.events.map((e) => ({ ...e })),
    }));
    this.rawJson = formatScenesJson(this.scenes);
    this.diagnostics = [];
    this.appliedAt = Date.now();
    this.resetCursor();
  }

  public setScenes(scenes: SceneScript[]): void {
    if (scenes.length === 0) return;
    this.scenes = scenes;
    this.rawJson = formatScenesJson(scenes);
    this.diagnostics = [];
    this.appliedAt = Date.now();
    this.resetCursor();
  }

  public resetCursor(): void {
    this.lastGlobalTime = -1;
    this.firedKeys.clear();
    this.activeSceneIndex = 0;
    this.sceneLocalTime = 0;
    this.fadeAlpha = 0;
    this.activeEventLabel = null;
  }

  private describeEvent(event: SceneEvent): string {
    if (event.type === 'camera') return `Camera · ${event.action}`;
    if (event.type === 'character') {
      return event.animation ? `Character · ${event.animation}` : `Character · ${event.action}`;
    }
    if (event.type === 'lighting') return `Lighting · ${event.action}`;
    return `Audio · ${event.action} (${event.trackId})`;
  }

  /**
   * Synchronizes script state to MasterTimeline globalTime.
   * When seeking or looping backwards, resets fired markers and catches up cleanly
   * to the latest camera/lighting/character state for the active scene.
   */
  public syncToTime(
    globalTime: number,
    callbacks: ScriptExecutionCallbacks,
    isSeek = false
  ): void {
    const res = resolveSceneAtTime(this.scenes, globalTime);
    if (!res) return;

    const jumpedBackward = this.lastGlobalTime >= 0 && globalTime < this.lastGlobalTime - 0.05;
    const switchedScene = res.sceneIndex !== this.activeSceneIndex || this.lastGlobalTime < 0;

    if (isSeek || jumpedBackward) {
      this.firedKeys.clear();
    }

    this.activeSceneIndex = res.sceneIndex;
    this.sceneLocalTime = res.localTime;
    this.fadeAlpha = res.fadeAlpha;
    this.lastGlobalTime = globalTime;

    if (switchedScene) {
      // Clear previous scene fired flags so revisiting replays cleanly
      callbacks.onSceneChange?.(res.sceneIndex, res.scene);
    }

    if (isSeek || jumpedBackward) {
      // Execute the most recent state events per type up to localTime
      const latestByType = new Map<string, { event: SceneEvent; index: number }>();
      res.scene.events.forEach((event, idx) => {
        if (event.time <= res.localTime && event.time <= res.scene.duration) {
          this.firedKeys.add(`${res.sceneIndex}:${idx}`);
          latestByType.set(event.type, { event, index: idx });
        }
      });
      for (const entry of latestByType.values()) {
        this.activeEventLabel = this.describeEvent(entry.event);
        callbacks.onExecuteEvent(entry.event, res.sceneIndex, true);
      }
      return;
    }

    // Normal forward playback: trigger each newly crossed event exactly once
    res.scene.events.forEach((event, idx) => {
      if (event.time > res.scene.duration) return;
      const key = `${res.sceneIndex}:${idx}`;
      if (!this.firedKeys.has(key) && res.localTime >= event.time) {
        this.firedKeys.add(key);
        this.activeEventLabel = this.describeEvent(event);
        callbacks.onExecuteEvent(event, res.sceneIndex, false);
      }
    });
  }

  public getSnapshot(enabled: boolean): ScriptSnapshot {
    const activeScene = this.scenes[this.activeSceneIndex] ?? this.scenes[0];
    return {
      enabled,
      scenes: this.scenes,
      totalDuration: this.getTotalDuration(),
      activeSceneIndex: this.activeSceneIndex,
      activeSceneName: activeScene?.name ?? 'Untitled Scene',
      sceneLocalTime: this.sceneLocalTime,
      activeEventLabel: this.activeEventLabel,
      fadeAlpha: this.fadeAlpha,
      diagnostics: this.diagnostics,
      rawJson: this.rawJson,
      appliedAt: this.appliedAt,
    };
  }
}
