import * as THREE from 'three';
import type { BlendWeightEntry } from '../types/studio';
import { normalizeWeights } from './locomotionMath';

/**
 * Dynamic AnimationController backed by THREE.AnimationMixer.
 * Supports both single-clip scrubbing preview and real weighted multi-clip
 * crossfade blending synchronized with character locomotion speed.
 * Never hardcodes animation clip names and handles static models gracefully.
 */
export class AnimationController {
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentWeights = new Map<string, number>();
  private targetWeights = new Map<string, number>();
  private activeAction: THREE.AnimationAction | null = null;
  private activeClipName: string | null = null;
  private loop = true;
  private speed = 1;
  private blendDuration = 0.28;
  private blendingActive = false;

  public bind(root: THREE.Object3D, clips: THREE.AnimationClip[]): string | null {
    this.dispose();

    if (clips.length === 0) {
      return null;
    }

    this.mixer = new THREE.AnimationMixer(root);

    clips.forEach((clip, idx) => {
      const displayName = clip.name?.trim() || `Clip ${idx + 1}`;
      const uniqueName = this.actions.has(displayName) ? `${displayName} (${idx + 1})` : displayName;
      const action = this.mixer!.clipAction(clip);
      action.setLoop(this.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      action.clampWhenFinished = !this.loop;
      action.enabled = true;
      action.setEffectiveWeight(0);
      action.play();
      this.actions.set(uniqueName, action);
      this.currentWeights.set(uniqueName, 0);
      this.targetWeights.set(uniqueName, 0);
    });

    const firstName = this.actions.keys().next().value ?? null;
    if (firstName) {
      this.selectClip(firstName, { crossFade: false });
    }
    return firstName;
  }

  public getClipNames(): string[] {
    return Array.from(this.actions.keys());
  }

  public getActiveClipName(): string | null {
    return this.activeClipName;
  }

  public getActiveDuration(): number {
    if (!this.activeAction) return 0;
    return this.activeAction.getClip().duration || 0;
  }

  public setBlendDuration(seconds: number): void {
    this.blendDuration = Math.max(0.05, Math.min(1.5, Number.isFinite(seconds) ? seconds : 0.28));
  }

  public getBlendDuration(): number {
    return this.blendDuration;
  }

  public isBlending(): boolean {
    return this.blendingActive;
  }

  public getBlendWeights(): BlendWeightEntry[] {
    const out: BlendWeightEntry[] = [];
    for (const [name, weight] of this.currentWeights.entries()) {
      if (weight > 0.005 || name === this.activeClipName) {
        out.push({ name, weight: Math.round(weight * 1000) / 1000 });
      }
    }
    out.sort((a, b) => b.weight - a.weight);
    return out;
  }

  /**
   * Selects a primary clip and optionally crossfades from currently weighted clips.
   */
  public selectClip(
    name: string,
    opts?: { crossFade?: boolean; fadeDuration?: number; timeScale?: number }
  ): boolean {
    const nextAction = this.actions.get(name);
    if (!nextAction || !this.mixer) return false;

    const fade = opts?.crossFade ?? true;
    if (opts?.fadeDuration !== undefined) {
      this.setBlendDuration(opts.fadeDuration);
    }

    nextAction.enabled = true;
    nextAction.setLoop(this.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    nextAction.clampWhenFinished = !this.loop;
    nextAction.setEffectiveTimeScale(opts?.timeScale ?? 1);

    for (const [clipName] of this.actions.entries()) {
      this.targetWeights.set(clipName, clipName === name ? 1 : 0);
    }

    if (!fade) {
      for (const [clipName, action] of this.actions.entries()) {
        const w = clipName === name ? 1 : 0;
        this.currentWeights.set(clipName, w);
        action.setEffectiveWeight(w);
        if (clipName === name) {
          action.reset().play();
        }
      }
      this.blendingActive = false;
      this.activeAction = nextAction;
      this.activeClipName = name;
      this.mixer.setTime(0);
    } else {
      if (this.activeClipName !== name) {
        nextAction.paused = false;
      }
      this.activeAction = nextAction;
      this.activeClipName = name;
      this.blendingActive = true;
    }

    return true;
  }

  /**
   * Smoothly transitions toward arbitrary normalized clip blend weights.
   * Useful for Idle <-> Walk <-> Run locomotion blending.
   */
  public setTargetBlendWeights(rawWeights: Record<string, number>, primaryClipName: string | null): void {
    if (!this.mixer || this.actions.size === 0) return;

    const normalized = normalizeWeights(rawWeights);
    let anyChange = false;

    for (const [name, action] of this.actions.entries()) {
      const target = normalized[name] ?? 0;
      const prevTarget = this.targetWeights.get(name) ?? 0;
      if (Math.abs(target - prevTarget) > 0.001) {
        anyChange = true;
      }
      this.targetWeights.set(name, target);
      if (target > 0 && !action.isRunning()) {
        action.enabled = true;
        action.paused = false;
        action.play();
      }
    }

    if (primaryClipName && this.actions.has(primaryClipName)) {
      this.activeAction = this.actions.get(primaryClipName) ?? this.activeAction;
      this.activeClipName = primaryClipName;
    }

    if (anyChange) {
      this.blendingActive = true;
    }
  }

  public setClipTimeScale(name: string, timeScale: number): void {
    const action = this.actions.get(name);
    if (action) {
      action.setEffectiveTimeScale(Math.max(0.1, Math.min(3.5, timeScale)));
    }
  }

  public setLoop(loop: boolean): void {
    this.loop = loop;
    for (const action of this.actions.values()) {
      action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      action.clampWhenFinished = !loop;
    }
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  /**
   * Advances smooth blend weight interpolation by deltaSeconds.
   * Returns true while weights are still converging toward targets.
   */
  public updateBlend(deltaSeconds: number): boolean {
    if (!this.mixer || this.actions.size === 0) {
      this.blendingActive = false;
      return false;
    }

    const dt = Math.max(0, Math.min(0.2, deltaSeconds));
    const rate = dt / Math.max(0.05, this.blendDuration);
    const alpha = Math.min(1, rate * 2.2);

    let stillBlending = false;
    const rawCurrent: Record<string, number> = {};

    for (const [name] of this.actions.entries()) {
      const cur = this.currentWeights.get(name) ?? 0;
      const tgt = this.targetWeights.get(name) ?? 0;
      const next = cur + (tgt - cur) * alpha;
      if (Math.abs(tgt - next) > 0.008) {
        stillBlending = true;
        rawCurrent[name] = next;
      } else {
        rawCurrent[name] = tgt;
      }
    }

    const normalized = normalizeWeights(rawCurrent);
    for (const [name, action] of this.actions.entries()) {
      const w = normalized[name] ?? 0;
      this.currentWeights.set(name, w);
      action.setEffectiveWeight(w);
    }

    this.blendingActive = stillBlending;
    return stillBlending;
  }

  /**
   * Synchronize active clip deterministically to master timeline when scrubbing
   * (used during single-clip preview without active multi-clip blending).
   */
  public syncTime(timeSeconds: number): void {
    if (!this.mixer || !this.activeAction) return;
    const duration = this.getActiveDuration();
    if (duration <= 0) return;

    const targetTime = this.loop
      ? ((timeSeconds % duration) + duration) % duration
      : Math.max(0, Math.min(duration, timeSeconds));

    this.activeAction.time = targetTime;
    this.activeAction.paused = false;
    this.mixer.update(0);
  }

  /**
   * Advances all weighted actions smoothly in real time during playback/blending.
   */
  public advance(deltaSeconds: number): void {
    if (!this.mixer) return;
    this.updateBlend(deltaSeconds);
    this.mixer.update(deltaSeconds * this.speed);
  }

  public getActionTime(): number {
    return this.activeAction ? this.activeAction.time : 0;
  }

  public dispose(): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      const root = this.mixer.getRoot();
      this.mixer.uncacheRoot(root);
      this.mixer = null;
    }
    this.actions.clear();
    this.currentWeights.clear();
    this.targetWeights.clear();
    this.activeAction = null;
    this.activeClipName = null;
    this.blendingActive = false;
  }
}
