import type { ExportSnapshot } from '../types/studio';

const MIME_CANDIDATES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm',
];

export function detectSupportedVideoMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const mime of MIME_CANDIDATES) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export function formatMimeLabel(mime: string | null): string {
  if (mime === null) return 'Unsupported';
  if (mime.includes('vp9')) return 'WebM (VP9)';
  if (mime.includes('vp8')) return 'WebM (VP8)';
  if (mime.includes('mp4')) return 'MP4';
  return 'WebM';
}

/**
 * Browser-native canvas video recorder using HTMLCanvasElement.captureStream()
 * and MediaRecorder with automatic codec detection and download handoff.
 */
export class VideoRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: BlobPart[] = [];
  private startedAt = 0;
  private isRecording = false;
  private fps = 30;
  private bitrateMbps = 8;
  private recordScriptMode = false;
  private lastExportSizeBytes: number | null = null;
  private lastExportName: string | null = null;
  private error: string | null = null;
  private readonly supportedMimeType: string | null;
  private onCompleteCb: ((blobSize: number, filename: string) => void) | null = null;

  constructor() {
    this.supportedMimeType = detectSupportedVideoMimeType();
  }

  public isSupported(): boolean {
    if (typeof HTMLCanvasElement === 'undefined' || typeof MediaRecorder === 'undefined') {
      return false;
    }
    return (
      typeof HTMLCanvasElement.prototype.captureStream === 'function' &&
      this.supportedMimeType !== null
    );
  }

  public start(
    canvas: HTMLCanvasElement,
    opts: {
      fps: number;
      bitrateMbps: number;
      recordScriptMode?: boolean;
      filenameBase?: string;
      onComplete?: (blobSize: number, filename: string) => void;
    }
  ): boolean {
    this.error = null;
    if (this.isRecording) return false;
    if (!this.isSupported()) {
      this.error = 'Video recording is not supported in this browser.';
      return false;
    }

    this.fps = Math.max(15, Math.min(60, Math.round(opts.fps)));
    this.bitrateMbps = Math.max(1, Math.min(24, opts.bitrateMbps));
    this.recordScriptMode = Boolean(opts.recordScriptMode);
    this.onCompleteCb = opts.onComplete ?? null;
    this.chunks = [];

    try {
      this.stream = canvas.captureStream(this.fps);
      const recorderOpts: MediaRecorderOptions = {
        videoBitsPerSecond: Math.round(this.bitrateMbps * 1_000_000),
      };
      if (this.supportedMimeType) {
        recorderOpts.mimeType = this.supportedMimeType;
      }

      const recorder = new MediaRecorder(this.stream, recorderOpts);
      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          this.chunks.push(ev.data);
        }
      };

      const base = (opts.filenameBase || 'cinematic-studio')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const ext = this.supportedMimeType?.includes('mp4') ? 'mp4' : 'webm';
      const filename = `${base || 'cinematic-studio'}-${Date.now()}.${ext}`;

      recorder.onstop = () => {
        const mime = recorder.mimeType || this.supportedMimeType || 'video/webm';
        const blob = new Blob(this.chunks, { type: mime });
        this.chunks = [];
        this.isRecording = false;
        this.recordScriptMode = false;
        this.stopStreamTracks();
        this.mediaRecorder = null;

        if (blob.size > 0) {
          this.lastExportSizeBytes = blob.size;
          this.lastExportName = filename;
          this.triggerDownload(blob, filename);
          this.onCompleteCb?.(blob.size, filename);
        }
      };

      recorder.onerror = () => {
        this.error = 'Recording encountered an encoder error.';
        this.stop();
      };

      this.mediaRecorder = recorder;
      this.startedAt = performance.now();
      this.isRecording = true;
      recorder.start(250);
      return true;
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Unable to start canvas recording.';
      this.stopStreamTracks();
      this.isRecording = false;
      this.recordScriptMode = false;
      return false;
    }
  }

  public stop(): void {
    if (!this.mediaRecorder) {
      this.isRecording = false;
      this.recordScriptMode = false;
      this.stopStreamTracks();
      return;
    }
    try {
      if (this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
    } catch {
      this.isRecording = false;
      this.recordScriptMode = false;
      this.stopStreamTracks();
      this.mediaRecorder = null;
    }
  }

  public isRecordingScript(): boolean {
    return this.isRecording && this.recordScriptMode;
  }

  public getSnapshot(): ExportSnapshot {
    const elapsedSec = this.isRecording ? Math.max(0, (performance.now() - this.startedAt) / 1000) : 0;
    return {
      isRecording: this.isRecording,
      elapsedSec,
      fps: this.fps,
      bitrateMbps: this.bitrateMbps,
      supportedMimeType: this.supportedMimeType,
      isSupported: this.isSupported(),
      lastExportSizeBytes: this.lastExportSizeBytes,
      lastExportName: this.lastExportName,
      recordScriptMode: this.recordScriptMode,
      error: this.error,
    };
  }

  public dispose(): void {
    this.stop();
    this.onCompleteCb = null;
  }

  private stopStreamTracks(): void {
    if (!this.stream) return;
    for (const track of this.stream.getTracks()) {
      track.stop();
    }
    this.stream = null;
  }

  private triggerDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
