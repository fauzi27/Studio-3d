import React from 'react';
import { Pause, Play, Repeat, RotateCcw, Square } from 'lucide-react';
import type { PlaybackMode, PlaybackState, ScriptSnapshot } from '../types/studio';
import { formatTimecode } from '../utils/format';

interface TimelineBarProps {
  playback: PlaybackState;
  script: ScriptSnapshot;
  onTogglePlayPause: () => void;
  onStop: () => void;
  onRestart: () => void;
  onSeek: (time: number) => void;
  onSpeedChange: (speed: number) => void;
  onToggleLoop: () => void;
  onSetPlaybackMode: (mode: PlaybackMode) => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2];

export const TimelineBar: React.FC<TimelineBarProps> = ({
  playback,
  script,
  onTogglePlayPause,
  onStop,
  onRestart,
  onSeek,
  onSpeedChange,
  onToggleLoop,
  onSetPlaybackMode,
}) => {
  const isScript = playback.mode === 'script';
  const hasMedia =
    playback.duration > 0 && (isScript || playback.activeClipName !== null);

  // Compute scene boundary percentages for script mode scrubber ticks
  const sceneMarkers: Array<{ leftPct: number; name: string }> = [];
  if (isScript && script.totalDuration > 0 && script.scenes.length > 1) {
    let cursor = 0;
    for (let i = 0; i < script.scenes.length - 1; i += 1) {
      cursor += script.scenes[i].duration;
      sceneMarkers.push({
        leftPct: (cursor / script.totalDuration) * 100,
        name: script.scenes[i + 1].name,
      });
    }
  }

  return (
    <div
      className="flex shrink-0 flex-col gap-1.5 border-t border-white/[0.08] bg-[#101318] px-3 py-1.5 sm:flex-row sm:items-center sm:gap-4 sm:px-4 sm:py-2.5"
      aria-label="Clip playback transport"
    >
      {/* Transport buttons */}
      <div className="flex items-center justify-between gap-2 sm:justify-start">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!hasMedia}
            onClick={onRestart}
            aria-label="Restart playback"
            className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-md border border-white/[0.08] bg-[#181c23] text-zinc-300 transition-colors hover:bg-[#222732] hover:text-white disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={!hasMedia}
            onClick={onTogglePlayPause}
            aria-label={playback.isPlaying ? 'Pause' : 'Play'}
            className="flex h-10 w-12 sm:h-9 sm:w-11 items-center justify-center rounded-md bg-[#e5a00d] text-[#0c0e12] transition-colors hover:bg-[#f5b324] disabled:opacity-40"
          >
            {playback.isPlaying ? (
              <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 fill-current translate-x-[1px]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            disabled={!hasMedia}
            onClick={onStop}
            aria-label="Stop"
            className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-md border border-white/[0.08] bg-[#181c23] text-zinc-300 transition-colors hover:bg-[#222732] hover:text-white disabled:opacity-40"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={!hasMedia}
            onClick={onToggleLoop}
            aria-label={playback.loop ? 'Disable loop' : 'Enable loop'}
            aria-pressed={playback.loop}
            className={`flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-md border transition-colors disabled:opacity-40 ${
              playback.loop
                ? 'border-[#e5a00d]/60 bg-[#232018] text-[#e5a00d]'
                : 'border-white/[0.08] bg-[#181c23] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Speed selector (compact right side on mobile) */}
        <div className="flex items-center gap-1.5 sm:hidden">
          <button
            type="button"
            onClick={() => onSetPlaybackMode(isScript ? 'clip' : 'script')}
            className={`rounded-md border px-2 py-2 text-[11px] font-medium whitespace-nowrap ${
              isScript
                ? 'border-[#e5a00d]/60 bg-[#232018] text-[#f5b324]'
                : 'border-white/10 bg-[#181c23] text-zinc-300'
            }`}
          >
            {isScript ? 'Script' : 'Clip'}
          </button>
          <label className="flex items-center gap-1.5">
            <span className="sr-only">Playback speed</span>
            <select
              value={playback.speed}
              onChange={(e) => onSpeedChange(Number(e.target.value))}
              disabled={!hasMedia}
              className="rounded-md border border-white/10 bg-[#181c23] px-2 py-2 font-mono text-xs text-zinc-200 focus:border-[#e5a00d] focus:outline-none disabled:opacity-40"
            >
              {SPEED_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Scrubber & Timecode with scene boundary ticks */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="shrink-0 font-mono text-[11px] text-zinc-200 tabular-nums">
          {formatTimecode(playback.currentTime)}
        </span>

        <div className="relative flex min-w-0 flex-1 items-center">
          {sceneMarkers.map((m, i) => (
            <span
              key={i}
              title={`Scene cut: ${m.name}`}
              style={{ left: `${m.leftPct}%` }}
              className="pointer-events-none absolute top-1/2 z-10 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-white/40"
              aria-hidden="true"
            />
          ))}
          <input
            type="range"
            aria-label={isScript ? 'Seek scene script timeline' : 'Seek animation timeline'}
            min={0}
            max={hasMedia ? playback.duration : 1}
            step={0.01}
            value={hasMedia ? Math.min(playback.currentTime, playback.duration) : 0}
            disabled={!hasMedia}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="studio-range studio-range-amber relative z-0 disabled:opacity-40"
          />
        </div>

        <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
          {formatTimecode(playback.duration)}
        </span>
      </div>

      {/* Active clip/scene name, mode toggle & desktop speed selector */}
      <div className="hidden items-center gap-2.5 sm:flex">
        <span className="max-w-[160px] truncate text-xs text-zinc-400">
          {isScript ? script.activeSceneName : playback.activeClipName ?? 'No clip'}
        </span>

        <button
          type="button"
          onClick={() => onSetPlaybackMode(isScript ? 'clip' : 'script')}
          className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
            isScript
              ? 'border-[#e5a00d]/60 bg-[#232018] text-[#f5b324]'
              : 'border-white/10 bg-[#181c23] text-zinc-300 hover:text-white'
          }`}
        >
          {isScript ? 'Script' : 'Clip'}
        </button>

        <label className="flex items-center gap-1.5">
          <span className="sr-only">Playback speed</span>
          <select
            value={playback.speed}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
            disabled={!hasMedia}
            className="rounded-md border border-white/10 bg-[#181c23] px-2 py-1.5 font-mono text-xs text-zinc-200 focus:border-[#e5a00d] focus:outline-none disabled:opacity-40"
          >
            {SPEED_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
};
