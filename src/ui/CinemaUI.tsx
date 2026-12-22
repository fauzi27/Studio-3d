import React from 'react';
import { Minimize2, Pause, Play, RotateCcw } from 'lucide-react';
import type { PlaybackState } from '../types/studio';
import { formatTimecode } from '../utils/format';

interface CinemaUIProps {
  playback: PlaybackState;
  activeCharacterName: string | null;
  activeSceneName: string | null;
  onExitCinema: () => void;
  onTogglePlayPause: () => void;
  onRestart: () => void;
  onSeek: (time: number) => void;
}

export const CinemaUI: React.FC<CinemaUIProps> = ({
  playback,
  activeCharacterName,
  activeSceneName,
  onExitCinema,
  onTogglePlayPause,
  onRestart,
  onSeek,
}) => {
  const isScript = playback.mode === 'script';
  const hasClip =
    playback.duration > 0 && (isScript || playback.activeClipName !== null);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Top bar — minimal title + exit */}
      <div className="flex items-center justify-between gap-4">
        <div className="pointer-events-auto rounded-md bg-[#0c0e12]/80 px-3 py-1.5 text-xs text-zinc-200">
          <span className="font-semibold text-zinc-100">
            {isScript && activeSceneName ? activeSceneName : activeCharacterName ?? 'Cinematic Studio'}
          </span>
          {!isScript && playback.activeClipName && (
            <>
              <span className="mx-2 text-zinc-500" aria-hidden="true">·</span>
              <span className="text-zinc-400">{playback.activeClipName}</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onExitCinema}
          className="pointer-events-auto inline-flex items-center gap-2 rounded-md border border-white/15 bg-[#0c0e12]/85 px-3.5 py-2 text-xs font-medium text-zinc-100 transition-colors hover:bg-[#191d25] whitespace-nowrap shrink-0"
        >
          <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
          Exit Cinema
        </button>
      </div>

      {/* Bottom centered minimal playback strip */}
      <div className="flex justify-center">
        <div className="pointer-events-auto flex w-full max-w-xl items-center gap-3 rounded-lg border border-white/10 bg-[#0c0e12]/85 px-3 py-2.5 sm:px-4">
          <button
            type="button"
            disabled={!hasClip}
            onClick={onTogglePlayPause}
            aria-label={playback.isPlaying ? 'Pause' : 'Play'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#e5a00d] text-[#0c0e12] transition-colors hover:bg-[#f5b324] disabled:opacity-40"
          >
            {playback.isPlaying ? (
              <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 fill-current translate-x-[1px]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            disabled={!hasClip}
            onClick={onRestart}
            aria-label="Restart"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-white/10 bg-[#181c23] text-zinc-200 transition-colors hover:bg-[#222732] disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>

          <span className="shrink-0 font-mono text-[11px] text-zinc-200 tabular-nums">
            {formatTimecode(playback.currentTime)}
          </span>

          <input
            type="range"
            aria-label="Cinema playback scrubber"
            min={0}
            max={hasClip ? playback.duration : 1}
            step={0.01}
            value={hasClip ? Math.min(playback.currentTime, playback.duration) : 0}
            disabled={!hasClip}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="studio-range studio-range-amber flex-1 disabled:opacity-40"
          />

          <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
            {formatTimecode(playback.duration)}
          </span>
        </div>
      </div>
    </div>
  );
};
