import React, { useState } from 'react';
import { AlertTriangle, RotateCcw, Upload } from 'lucide-react';
import type { PerformanceStats, StudioError } from '../types/studio';
import { formatCompactCount } from '../utils/format';

interface ViewportCanvasProps {
  mountRef: React.RefObject<HTMLDivElement | null>;
  loading: boolean;
  loadingMessage: string;
  loadingProgress: number | null;
  contextLost: boolean;
  error: StudioError | null;
  showPerf: boolean;
  stats: PerformanceStats;
  cinemaMode: boolean;
  clickToMoveEnabled: boolean;
  sceneFadeAlpha: number;
  onDismissError: () => void;
  onDropFile: (file: File) => void;
  onStageTap: (clientX: number, clientY: number) => void;
  onRetryReload: () => void;
}

export const ViewportCanvas: React.FC<ViewportCanvasProps> = ({
  mountRef,
  loading,
  loadingMessage,
  loadingProgress,
  contextLost,
  error,
  showPerf,
  stats,
  cinemaMode,
  clickToMoveEnabled,
  sceneFadeAlpha,
  onDismissError,
  onDropFile,
  onStageTap,
  onRetryReload,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const pointerDownRef = React.useRef<{ x: number; y: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!start || !clickToMoveEnabled || cinemaMode) return;
    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (dist < 6) {
      onStageTap(e.clientX, e.clientY);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget === e.target) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onDropFile(file);
    }
  };

  return (
    <div
      className="relative h-full w-full flex-1 overflow-hidden bg-[#0c0e12]"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Isolated empty mount container owned strictly by StudioRenderer */}
      <div
        ref={mountRef}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className={`h-full w-full ${clickToMoveEnabled && !cinemaMode ? 'cursor-crosshair' : ''}`}
        aria-label="3D Studio Viewport"
      />

      {/* Smooth scene transition fade overlay driven by MasterTimeline */}
      {sceneFadeAlpha > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0 z-10 bg-black"
          style={{ opacity: Math.min(1, sceneFadeAlpha) }}
          aria-hidden="true"
        />
      )}

      {/* Quiet real performance stats readout (optional toggle, no backdrop-filter) */}
      {showPerf && !cinemaMode && (
        <div
          className="pointer-events-none absolute top-3 left-3 z-10 rounded-md border border-white/10 bg-[#101318]/90 px-2.5 py-1.5 font-mono text-[11px] leading-relaxed text-zinc-300 tabular-nums"
          aria-label="Performance metrics"
        >
          <div className="flex items-center gap-2">
            <span>{stats.fps > 0 ? `${stats.fps} fps` : 'idle'}</span>
            <span className="text-zinc-600" aria-hidden="true">·</span>
            <span>{stats.drawCalls} draws</span>
            <span className="text-zinc-600" aria-hidden="true">·</span>
            <span>{formatCompactCount(stats.triangles)} tris</span>
          </div>
          <div className="text-[10px] text-zinc-500 max-w-[220px] truncate">
            {stats.isSoftwareGl ? 'Software WebGL' : stats.rendererLabel}
          </div>
        </div>
      )}

      {/* Subtle viewport navigation hint on desktop when idle */}
      {!cinemaMode && !loading && !contextLost && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden sm:flex items-center gap-2 rounded bg-[#101318]/85 px-2.5 py-1 text-[11px] text-zinc-400">
          {clickToMoveEnabled ? (
            <>
              <span className="text-[#e5a00d]">Tap stage to move</span>
              <span className="text-zinc-600" aria-hidden="true">·</span>
              <span>Drag to orbit</span>
            </>
          ) : (
            <>
              <span>Drag to orbit</span>
              <span className="text-zinc-600" aria-hidden="true">·</span>
              <span>Scroll to zoom</span>
              <span className="text-zinc-600" aria-hidden="true">·</span>
              <span>Right-drag to pan</span>
            </>
          )}
        </div>
      )}

      {/* Drag-and-drop overlay */}
      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[#0c0e12]/85 p-6">
          <div className="flex flex-col items-center gap-3 rounded-lg border-2 border-dashed border-[#e5a00d] bg-[#13161c] px-8 py-6 text-center">
            <Upload className="h-8 w-8 text-[#e5a00d]" aria-hidden="true" />
            <p className="text-sm font-medium text-zinc-100">Drop GLB or GLTF file to import</p>
            <p className="text-xs text-zinc-400">Added as active character on stage</p>
          </div>
        </div>
      )}

      {/* Loading progress overlay */}
      {loading && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-[#0c0e12]/80 p-6"
          role="status"
          aria-live="polite"
        >
          <div className="w-full max-w-xs rounded-lg border border-white/10 bg-[#13161c] p-5 text-center">
            <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              {loadingProgress !== null ? (
                <div
                  className="h-full bg-[#e5a00d] transition-all duration-150"
                  style={{ width: `${Math.max(8, loadingProgress)}%` }}
                />
              ) : (
                <div className="h-full w-1/2 animate-pulse bg-[#e5a00d]" />
              )}
            </div>
            <p className="text-sm font-medium text-zinc-100">{loadingMessage || 'Loading model...'}</p>
            {loadingProgress !== null && (
              <p className="mt-1 font-mono text-xs text-zinc-400 tabular-nums">
                {loadingProgress}%
              </p>
            )}
          </div>
        </div>
      )}

      {/* WebGL context lost recovery notice */}
      {contextLost && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#0c0e12]/95 p-6"
          role="alert"
        >
          <div className="w-full max-w-sm rounded-lg border border-white/10 bg-[#13161c] p-6 text-center">
            <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-[#e5a00d]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-zinc-100">Graphics context interrupted</h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              Your device reclaimed WebGL memory. Reload the studio to restore the 3D viewport.
            </p>
            <button
              type="button"
              onClick={onRetryReload}
              className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#e5a00d] px-4 py-2 text-xs font-semibold text-[#0c0e12] transition-colors hover:bg-[#f5b324]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reload Viewport
            </button>
          </div>
        </div>
      )}

      {/* Inline non-blocking error/warning banner */}
      {error && !cinemaMode && (
        <div
          className="absolute top-3 right-3 z-20 flex max-w-sm items-start gap-2.5 rounded-md border border-amber-500/30 bg-[#191512]/95 p-3 text-xs text-amber-100"
          role="alert"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#e5a00d]" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-medium leading-snug">{error.message}</p>
            {error.detail && (
              <p className="mt-1 text-[11px] leading-relaxed text-amber-200/80">{error.detail}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss message"
            className="shrink-0 rounded px-1.5 py-0.5 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
};
