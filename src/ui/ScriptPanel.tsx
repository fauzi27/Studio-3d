import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Play,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AudioCategory,
  AudioSnapshot,
  AudioTrackRecord,
  PlaybackMode,
  ScriptSnapshot,
} from '../types/studio';
import { formatDurationShort } from '../utils/format';

interface ScriptPanelProps {
  script: ScriptSnapshot;
  audio: AudioSnapshot;
  playbackMode: PlaybackMode;
  onSetPlaybackMode: (mode: PlaybackMode) => void;
  onPlayScript: () => void;
  onApplyScriptJson: (json: string) => { ok: boolean };
  onResetScript: () => void;
  onJumpToScene: (sceneIndex: number) => void;
  onAddAudioFile: (file: File, category: AudioCategory) => void;
  onRemoveAudioTrack: (id: string) => void;
  onUpdateAudioTrack: (
    id: string,
    partial: Partial<Pick<AudioTrackRecord, 'volume' | 'muted' | 'startTime' | 'loop' | 'category'>>
  ) => void;
  onSetAudioMasterVolume: (volume: number) => void;
  onToggleAudioMute: () => void;
}

export const ScriptPanel: React.FC<ScriptPanelProps> = ({
  script,
  audio,
  playbackMode,
  onSetPlaybackMode,
  onPlayScript,
  onApplyScriptJson,
  onResetScript,
  onJumpToScene,
  onAddAudioFile,
  onRemoveAudioTrack,
  onUpdateAudioTrack,
  onSetAudioMasterVolume,
  onToggleAudioMute,
}) => {
  const [draftJson, setDraftJson] = useState(script.rawJson);
  const [audioCategory, setAudioCategory] = useState<AudioCategory>('bgm');
  const [justApplied, setJustApplied] = useState(false);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraftJson(script.rawJson);
  }, [script.appliedAt, script.rawJson]);

  const handleApply = () => {
    const res = onApplyScriptJson(draftJson);
    if (res.ok) {
      setJustApplied(true);
      window.setTimeout(() => setJustApplied(false), 1400);
    }
  };

  const handleFormat = () => {
    try {
      setDraftJson(JSON.stringify(JSON.parse(draftJson), null, 2));
    } catch {
      // Leave invalid text untouched so user sees syntax error on Apply
    }
  };

  const handleAudioFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onAddAudioFile(file, audioCategory);
    e.target.value = '';
  };

  const errorCount = script.diagnostics.filter((d) => d.level === 'error').length;

  return (
    <section aria-label="Scene script and audio director" className="space-y-4">
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*"
        onChange={handleAudioFileChange}
        className="sr-only"
        aria-label="Import audio track"
      />

      {/* Primary Play Script & Mode Switch */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-zinc-200 tracking-wide">Scene Director</h2>
          <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
            {formatDurationShort(script.totalDuration)} · {script.scenes.length} scenes
          </span>
        </div>

        <div className="grid grid-cols-[1fr_auto] gap-1.5">
          <button
            type="button"
            onClick={onPlayScript}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#e5a00d] px-3 text-xs font-semibold text-[#0c0e12] transition-colors hover:bg-[#f5b324] whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            Run Script
          </button>
          <button
            type="button"
            onClick={() => onSetPlaybackMode(playbackMode === 'script' ? 'clip' : 'script')}
            className={`h-9 rounded-md border px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
              playbackMode === 'script'
                ? 'border-[#e5a00d]/70 bg-[#232018] text-[#f5b324]'
                : 'border-white/[0.08] bg-[#161920] text-zinc-300 hover:bg-[#1a1e26]'
            }`}
          >
            {playbackMode === 'script' ? 'Script On' : 'Clip Mode'}
          </button>
        </div>

        {playbackMode === 'script' && script.activeEventLabel && (
          <p className="font-mono text-[10px] text-amber-300/90 truncate tabular-nums">
            {script.activeEventLabel}
          </p>
        )}
      </div>

      <div className="h-px bg-white/[0.06]" />

      {/* Multi-Scene Sequence List */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-zinc-200 tracking-wide">Scenes</h3>
        <ul className="space-y-1.5">
          {script.scenes.map((scene, idx) => {
            const active = playbackMode === 'script' && script.activeSceneIndex === idx;
            return (
              <li key={`${idx}-${scene.name}`}>
                <button
                  type="button"
                  onClick={() => onJumpToScene(idx)}
                  className={`flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left transition-colors ${
                    active
                      ? 'border-[#e5a00d]/70 bg-[#1f222a]'
                      : 'border-white/[0.06] bg-[#161920] hover:border-white/15 hover:bg-[#1a1e26]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-zinc-100">{scene.name}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-zinc-400 tabular-nums">
                      {formatDurationShort(scene.duration)} · {scene.events.length} events
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[10px] tabular-nums ${
                      active ? 'text-[#e5a00d]' : 'text-zinc-500'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="h-px bg-white/[0.06]" />

      {/* JSON Scene Script Editor */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-zinc-200 tracking-wide">JSON Script</h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleFormat}
              className="rounded px-2 py-0.5 text-[11px] text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100"
            >
              Format
            </button>
            <button
              type="button"
              onClick={onResetScript}
              title="Reset to demo script"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>

        <textarea
          value={draftJson}
          onChange={(e) => setDraftJson(e.target.value)}
          spellCheck={false}
          wrap="off"
          aria-label="Scene script JSON editor"
          rows={9}
          className="w-full resize-y overflow-x-auto whitespace-pre rounded-md border border-white/10 bg-[#0c0e12] p-2.5 font-mono text-[11px] leading-relaxed text-zinc-200 focus:border-[#e5a00d] focus:outline-none studio-scroll"
        />

        <button
          type="button"
          onClick={handleApply}
          className={`flex w-full items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
            justApplied
              ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300'
              : 'border-white/15 bg-[#181c23] text-zinc-100 hover:border-[#e5a00d]/60 hover:text-white'
          }`}
        >
          {justApplied ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Script Applied
            </>
          ) : (
            'Validate & Apply Script'
          )}
        </button>

        {script.diagnostics.length > 0 && (
          <div
            role="status"
            className={`space-y-1 rounded-md border p-2.5 text-[11px] leading-snug ${
              errorCount > 0
                ? 'border-rose-500/35 bg-rose-950/30 text-rose-200'
                : 'border-amber-500/35 bg-amber-950/25 text-amber-200'
            }`}
          >
            {script.diagnostics.slice(0, 5).map((d, i) => (
              <div key={i} className="flex items-start gap-1.5">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{d.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="h-px bg-white/[0.06]" />

      {/* Audio Tracks Manager */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-zinc-200 tracking-wide">Audio Tracks</h3>
          <button
            type="button"
            onClick={onToggleAudioMute}
            aria-label={audio.muted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100"
          >
            {audio.muted ? (
              <VolumeX className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="font-mono tabular-nums">{Math.round(audio.masterVolume * 100)}%</span>
          </button>
        </div>

        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={audio.masterVolume}
          onChange={(e) => onSetAudioMasterVolume(Number(e.target.value))}
          aria-label="Master audio volume"
          className="studio-range"
        />

        <div className="grid grid-cols-[auto_1fr] gap-1.5">
          <select
            value={audioCategory}
            onChange={(e) => setAudioCategory(e.target.value as AudioCategory)}
            aria-label="Audio track category"
            className="rounded-md border border-white/10 bg-[#0c0e12] px-2 py-1.5 text-[11px] text-zinc-200 focus:border-[#e5a00d] focus:outline-none"
          >
            <option value="bgm">BGM</option>
            <option value="sfx">SFX</option>
            <option value="dialogue">Dialogue</option>
          </select>
          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#161920] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-[#e5a00d]/50 hover:text-white whitespace-nowrap"
          >
            <Upload className="h-3 w-3" aria-hidden="true" />
            Import Audio
          </button>
        </div>

        {audio.tracks.length === 0 ? (
          <p className="text-[11px] leading-relaxed text-zinc-500">
            No audio loaded. Import MP3/WAV/OGG tracks to sync BGM, SFX, or dialogue to the master clock.
          </p>
        ) : (
          <ul className="space-y-2">
            {audio.tracks.map((track) => (
              <li
                key={track.id}
                className="space-y-1.5 rounded-md border border-white/[0.06] bg-[#161920] p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-zinc-100">{track.name}</div>
                    <div className="font-mono text-[10px] text-zinc-400 uppercase">
                      {track.category}
                      {track.duration > 0 ? ` · ${formatDurationShort(track.duration)}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveAudioTrack(track.id)}
                    aria-label={`Remove ${track.name}`}
                    className="rounded p-1 text-zinc-500 transition-colors hover:bg-white/10 hover:text-zinc-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="grid grid-cols-[1fr_auto] items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={track.volume}
                    onChange={(e) => onUpdateAudioTrack(track.id, { volume: Number(e.target.value) })}
                    aria-label={`${track.name} volume`}
                    className="studio-range"
                  />
                  <label className="flex items-center gap-1 rounded border border-white/10 bg-[#0c0e12] px-1.5 py-0.5 text-[10px] text-zinc-400">
                    @
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={track.startTime}
                      onChange={(e) =>
                        onUpdateAudioTrack(track.id, {
                          startTime: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      aria-label={`${track.name} start time seconds`}
                      className="w-9 bg-transparent font-mono text-zinc-100 focus:outline-none tabular-nums"
                    />
                    s
                  </label>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
