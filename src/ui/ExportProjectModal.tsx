import React, { useRef, useState } from 'react';
import {
  Download,
  Film,
  FolderOpen,
  Save,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatMimeLabel } from '../export/VideoRecorder';
import type {
  ExportSnapshot,
  ProjectListItem,
  QualityPresetId,
} from '../types/studio';
import { formatBytes, formatDurationShort, formatTimecode } from '../utils/format';

interface ExportProjectModalProps {
  open: boolean;
  exportState: ExportSnapshot;
  savedProjects: ProjectListItem[];
  qualityPreset: QualityPresetId;
  scriptDurationSec: number;
  onClose: () => void;
  onStartRecording: (opts: {
    fps: number;
    bitrateMbps: number;
    recordScript: boolean;
    filenameBase?: string;
  }) => void;
  onStopRecording: () => void;
  onSaveProject: (name: string) => void;
  onLoadProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onExportProjectJson: (name: string) => void;
  onImportProjectFile: (file: File) => void;
  onSetQualityPreset: (preset: QualityPresetId) => void;
}

const QUALITY_OPTIONS: Array<{ id: QualityPresetId; label: string; note: string }> = [
  { id: 'auto', label: 'Auto', note: 'Tuned for device GPU & screen' },
  { id: 'performance', label: 'Perf', note: '1× DPR, shadows off (mobile)' },
  { id: 'balanced', label: 'Balanced', note: 'Up to 1.5× DPR, shadows on' },
  { id: 'high', label: 'High', note: 'Up to 2× DPR, full shadows' },
];

export const ExportProjectModal: React.FC<ExportProjectModalProps> = ({
  open,
  exportState,
  savedProjects,
  qualityPreset,
  scriptDurationSec,
  onClose,
  onStartRecording,
  onStopRecording,
  onSaveProject,
  onLoadProject,
  onDeleteProject,
  onExportProjectJson,
  onImportProjectFile,
  onSetQualityPreset,
}) => {
  const [fps, setFps] = useState(30);
  const [bitrateMbps, setBitrateMbps] = useState(8);
  const [projectName, setProjectName] = useState('Studio Production');
  const [justSaved, setJustSaved] = useState(false);
  const projectFileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleSave = () => {
    const clean = projectName.trim() || 'Studio Production';
    onSaveProject(clean);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1400);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onImportProjectFile(file);
    e.target.value = '';
  };

  const activeQualityNote =
    QUALITY_OPTIONS.find((q) => q.id === qualityPreset)?.note ?? '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Export video and manage projects"
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-white/15 bg-[#13161c] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#101318] px-4 py-3">
          <h2 className="text-sm font-semibold text-zinc-100">Export &amp; Projects</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto p-4 studio-scroll space-y-5">
          <input
            ref={projectFileRef}
            type="file"
            accept=".json,.cinematic.json,application/json"
            onChange={handleImportFile}
            className="sr-only"
            aria-label="Import project JSON file"
          />

          {/* Video Export Section */}
          <section aria-label="Record video" className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-200 tracking-wide">
                Video Recording
              </h3>
              <span className="font-mono text-[11px] text-zinc-400">
                {formatMimeLabel(exportState.supportedMimeType)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1 text-xs">
                <span className="text-zinc-400">Frame Rate</span>
                <select
                  value={fps}
                  disabled={exportState.isRecording}
                  onChange={(e) => setFps(Number(e.target.value))}
                  className="w-full rounded-md border border-white/10 bg-[#0c0e12] px-2.5 py-2 font-mono text-xs text-zinc-100 focus:border-[#e5a00d] focus:outline-none disabled:opacity-40"
                >
                  <option value={24}>24 fps</option>
                  <option value={30}>30 fps</option>
                  <option value={60}>60 fps</option>
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="text-zinc-400">Bitrate</span>
                <select
                  value={bitrateMbps}
                  disabled={exportState.isRecording}
                  onChange={(e) => setBitrateMbps(Number(e.target.value))}
                  className="w-full rounded-md border border-white/10 bg-[#0c0e12] px-2.5 py-2 font-mono text-xs text-zinc-100 focus:border-[#e5a00d] focus:outline-none disabled:opacity-40"
                >
                  <option value={4}>4 Mbps</option>
                  <option value={8}>8 Mbps</option>
                  <option value={12}>12 Mbps</option>
                </select>
              </label>
            </div>

            {exportState.isRecording ? (
              <div className="flex items-center justify-between gap-3 rounded-md border border-rose-500/40 bg-rose-950/30 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-rose-200">
                    {exportState.recordScriptMode ? 'Recording Full Script' : 'Recording Viewport'}
                  </div>
                  <div className="font-mono text-[11px] text-rose-300/90 tabular-nums">
                    {formatTimecode(exportState.elapsedSec)}
                    {exportState.recordScriptMode ? ` / ${formatTimecode(scriptDurationSec)}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onStopRecording}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-rose-500 px-3 text-xs font-semibold text-white transition-colors hover:bg-rose-400 whitespace-nowrap"
                >
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  Stop &amp; Save
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={!exportState.isSupported}
                  onClick={() =>
                    onStartRecording({
                      fps,
                      bitrateMbps,
                      recordScript: true,
                      filenameBase: projectName,
                    })
                  }
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#e5a00d] px-3 text-xs font-semibold text-[#0c0e12] transition-colors hover:bg-[#f5b324] disabled:opacity-40 whitespace-nowrap"
                >
                  <Film className="h-3.5 w-3.5" aria-hidden="true" />
                  Record Full Script ({formatDurationShort(scriptDurationSec)})
                </button>
                <button
                  type="button"
                  disabled={!exportState.isSupported}
                  onClick={() =>
                    onStartRecording({
                      fps,
                      bitrateMbps,
                      recordScript: false,
                      filenameBase: projectName,
                    })
                  }
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#181c23] px-3 text-xs font-medium text-zinc-100 transition-colors hover:border-[#e5a00d]/60 hover:text-white disabled:opacity-40 whitespace-nowrap"
                >
                  Record Live Viewport
                </button>
              </div>
            )}

            {exportState.error && (
              <p className="text-[11px] text-rose-300">{exportState.error}</p>
            )}
            {exportState.lastExportName && exportState.lastExportSizeBytes !== null && (
              <p className="font-mono text-[10px] text-emerald-300/90 tabular-nums">
                Saved {exportState.lastExportName} ({formatBytes(exportState.lastExportSizeBytes)})
              </p>
            )}
          </section>

          <div className="h-px bg-white/[0.06]" />

          {/* Mobile Adaptive Display Quality */}
          <section aria-label="Display quality" className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-200 tracking-wide">
                Display Quality
              </h3>
              <span className="text-[11px] text-zinc-500">{activeQualityNote}</span>
            </div>
            <div className="grid grid-cols-4 gap-1 rounded-md bg-[#0c0e12] p-1">
              {QUALITY_OPTIONS.map((opt) => {
                const active = qualityPreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSetQualityPreset(opt.id)}
                    className={`rounded px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#222732] text-[#f5b324]'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          <div className="h-px bg-white/[0.06]" />

          {/* Full Project Persistence (IndexedDB + JSON Export/Import) */}
          <section aria-label="Saved projects" className="space-y-3">
            <h3 className="text-xs font-semibold text-zinc-200 tracking-wide">
              Projects &amp; Local Saves
            </h3>

            <div className="grid grid-cols-[1fr_auto] gap-1.5">
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                aria-label="Project name"
                placeholder="Project name"
                className="min-w-0 rounded-md border border-white/10 bg-[#0c0e12] px-2.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-[#e5a00d] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#e5a00d] px-3 text-xs font-semibold text-[#0c0e12] transition-colors hover:bg-[#f5b324] whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {justSaved ? 'Saved' : 'Save'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onExportProjectJson(projectName)}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-white/10 bg-[#161920] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => projectFileRef.current?.click()}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-white/10 bg-[#161920] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Import JSON
              </button>
            </div>

            <a
              href="/cinematic-studio.zip"
              download="cinematic-studio.zip"
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-[#e5a00d]/40 bg-[#232018] px-3 text-xs font-medium text-[#f5b324] transition-colors hover:border-[#e5a00d] hover:bg-[#2a251a] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download Source Code (.zip)
            </a>

            {savedProjects.length === 0 ? (
              <p className="text-[11px] leading-relaxed text-zinc-500">
                No local saves yet. Save captures your scene script, camera rig, lighting, locomotion mapping, and quality setting in IndexedDB.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {savedProjects.map((proj) => (
                  <li
                    key={proj.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-[#161920] px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-zinc-100">{proj.name}</div>
                      <div className="font-mono text-[10px] text-zinc-400 tabular-nums">
                        {proj.sceneCount} scenes · {formatDurationShort(proj.durationSec)}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadProject(proj.id);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#1d212b] px-2 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:border-[#e5a00d]/60 hover:text-white"
                      >
                        <FolderOpen className="h-3 w-3" aria-hidden="true" />
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(proj.id)}
                        aria-label={`Delete ${proj.name}`}
                        className="rounded p-1.5 text-zinc-500 transition-colors hover:bg-white/10 hover:text-zinc-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
