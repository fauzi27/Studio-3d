import type { AudioCategory, AudioSnapshot, AudioTrackRecord } from '../types/studio';

interface InternalTrack {
  record: AudioTrackRecord;
  element: HTMLAudioElement;
  objectUrl?: string;
}

/**
 * Browser-native audio track manager synchronized deterministically to MasterTimeline.
 * Supports background music, sound effects, and dialogue from local files or URLs.
 */
export class AudioManager {
  private readonly tracks = new Map<string, InternalTrack>();
  private masterVolume = 0.85;
  private muted = false;
  private playbackRate = 1;

  public async addTrackFromFile(file: File, category: AudioCategory): Promise<AudioTrackRecord> {
    const id = `audio-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const objectUrl = URL.createObjectURL(file);
    const el = new Audio();
    el.preload = 'metadata';
    el.src = objectUrl;

    const duration = await this.probeDuration(el);
    const name = file.name.replace(/\.[^/.]+$/, '');
    const record: AudioTrackRecord = {
      id,
      name,
      category,
      source: 'file',
      duration,
      startTime: 0,
      volume: category === 'bgm' ? 0.55 : 0.9,
      muted: false,
      loop: category === 'bgm',
    };
    el.loop = record.loop;
    el.playbackRate = this.playbackRate;
    this.tracks.set(id, { record, element: el, objectUrl });
    this.applyVolumes();
    return { ...record };
  }

  public removeTrack(id: string): void {
    const entry = this.tracks.get(id);
    if (!entry) return;
    entry.element.pause();
    entry.element.src = '';
    if (entry.objectUrl) {
      URL.revokeObjectURL(entry.objectUrl);
    }
    this.tracks.delete(id);
  }

  public updateTrack(id: string, partial: Partial<Pick<AudioTrackRecord, 'volume' | 'muted' | 'startTime' | 'loop' | 'category'>>): void {
    const entry = this.tracks.get(id);
    if (!entry) return;
    entry.record = { ...entry.record, ...partial };
    if (partial.loop !== undefined) {
      entry.element.loop = entry.record.loop;
    }
    this.applyVolumes();
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.85));
    this.applyVolumes();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.25, Math.min(4, Number.isFinite(rate) ? rate : 1));
    for (const entry of this.tracks.values()) {
      entry.element.playbackRate = this.playbackRate;
    }
  }

  public triggerCue(trackId: string, action: 'play' | 'stop', volume?: number, offset = 0): void {
    const entry = this.findTrackByIdOrName(trackId);
    if (!entry) return;
    if (action === 'stop') {
      entry.element.pause();
      return;
    }
    if (volume !== undefined) {
      entry.record.volume = Math.max(0, Math.min(1, volume));
      this.applyVolumes();
    }
    try {
      if (Number.isFinite(offset) && offset >= 0) {
        entry.element.currentTime = offset;
      }
      void entry.element.play().catch(() => {
        // Ignore browser autoplay rejection before user gesture
      });
    } catch {
      // Ignore seek errors on unready media
    }
  }

  public syncTimeline(globalTime: number, isPlaying: boolean): void {
    for (const entry of this.tracks.values()) {
      const { record, element } = entry;
      if (!isPlaying) {
        if (!element.paused) element.pause();
        continue;
      }

      const local = globalTime - record.startTime;
      const withinWindow =
        local >= 0 && (record.loop || record.duration <= 0 || local < record.duration);

      if (!withinWindow) {
        if (!element.paused) element.pause();
        continue;
      }

      const targetTime =
        record.loop && record.duration > 0 ? local % record.duration : Math.max(0, local);
      if (Math.abs(element.currentTime - targetTime) > 0.35) {
        try {
          element.currentTime = targetTime;
        } catch {
          // Ignore seek errors before metadata is loaded
        }
      }
      if (element.paused && !this.muted && !record.muted) {
        void element.play().catch(() => {
          // Ignore browser autoplay restriction until user interacts
        });
      }
    }
  }

  public pauseAll(): void {
    for (const entry of this.tracks.values()) {
      if (!entry.element.paused) {
        entry.element.pause();
      }
    }
  }

  public stopAll(): void {
    for (const entry of this.tracks.values()) {
      entry.element.pause();
      try {
        entry.element.currentTime = 0;
      } catch {
        // Ignore
      }
    }
  }

  public getSnapshot(): AudioSnapshot {
    return {
      tracks: Array.from(this.tracks.values()).map((t) => ({ ...t.record })),
      masterVolume: this.masterVolume,
      muted: this.muted,
    };
  }

  public dispose(): void {
    for (const id of Array.from(this.tracks.keys())) {
      this.removeTrack(id);
    }
  }

  private findTrackByIdOrName(query: string): InternalTrack | undefined {
    const exact = this.tracks.get(query);
    if (exact) return exact;
    const lowered = query.toLowerCase();
    for (const entry of this.tracks.values()) {
      if (entry.record.name.toLowerCase() === lowered) {
        return entry;
      }
    }
    return undefined;
  }

  private applyVolumes(): void {
    for (const entry of this.tracks.values()) {
      const effective =
        this.muted || entry.record.muted ? 0 : this.masterVolume * entry.record.volume;
      entry.element.volume = Math.max(0, Math.min(1, effective));
      entry.element.muted = this.muted || entry.record.muted;
    }
  }

  private probeDuration(el: HTMLAudioElement): Promise<number> {
    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => resolve(0), 2500);
      const finish = (val: number) => {
        window.clearTimeout(timeout);
        resolve(Number.isFinite(val) && val > 0 ? val : 0);
      };
      el.addEventListener('loadedmetadata', () => finish(el.duration), { once: true });
      el.addEventListener('error', () => finish(0), { once: true });
    });
  }
}
