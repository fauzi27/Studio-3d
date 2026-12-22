import * as THREE from 'three';
import type { QualityPresetId } from '../types/studio';
import { computeQualitySettings } from '../storage/projectSerializer';

export interface RendererCapabilitiesInfo {
  isSoftwareGl: boolean;
  rendererLabel: string;
}

/**
 * Detect software WebGL (SwiftShader, llvmpipe, WARP) strictly from the GPU
 * renderer string, never the user agent. Used only for rendering cost knobs
 * (pixel ratio, antialiasing, shadows, frame pacing).
 */
export function detectSoftwareWebGL(): RendererCapabilitiesInfo {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      return { isSoftwareGl: true, rendererLabel: 'No WebGL' };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || 'WebGL');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { isSoftwareGl, rendererLabel: gpu };
  } catch {
    return { isSoftwareGl: true, rendererLabel: 'WebGL Fallback' };
  }
}

export class StudioRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly capabilities: RendererCapabilitiesInfo;
  private resizeObserver: ResizeObserver | null = null;
  private container: HTMLElement | null = null;
  private onContextLostCb: (() => void) | null = null;
  private onContextRestoredCb: (() => void) | null = null;
  private onResizeCb: ((width: number, height: number) => void) | null = null;
  private qualityPreset: QualityPresetId = 'auto';
  private shadowsRequested = true;

  constructor(container: HTMLElement) {
    this.container = container;
    this.capabilities = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.capabilities.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
      preserveDrawingBuffer: false,
    });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.capabilities.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.capabilities.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('data-testid', 'studio-webgl-canvas');
    container.appendChild(canvas);

    this.handleResize();
    this.attachEvents();
  }

  public setCallbacks(opts: {
    onResize?: (width: number, height: number) => void;
    onContextLost?: () => void;
    onContextRestored?: () => void;
  }): void {
    this.onResizeCb = opts.onResize ?? null;
    this.onContextLostCb = opts.onContextLost ?? null;
    this.onContextRestoredCb = opts.onContextRestored ?? null;
  }

  public getSize(): { width: number; height: number } {
    if (!this.container) return { width: 1, height: 1 };
    const rect = this.container.getBoundingClientRect();
    return {
      width: Math.max(1, Math.floor(rect.width)),
      height: Math.max(1, Math.floor(rect.height)),
    };
  }

  public setExposure(exposure: number): void {
    this.renderer.toneMappingExposure = THREE.MathUtils.clamp(exposure, 0.3, 2.5);
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.shadowsRequested = enabled;
    const isCoarse =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const settings = computeQualitySettings(this.qualityPreset, {
      isSoftwareGl: this.capabilities.isSoftwareGl,
      isCoarsePointer: isCoarse,
      devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    });
    const effective = enabled && settings.shadowsAllowed;
    if (this.renderer.shadowMap.enabled !== effective) {
      this.renderer.shadowMap.enabled = effective;
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public setQualityPreset(preset: QualityPresetId): void {
    this.qualityPreset = preset;
    const isCoarse =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const settings = computeQualitySettings(preset, {
      isSoftwareGl: this.capabilities.isSoftwareGl,
      isCoarsePointer: isCoarse,
      devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    });
    this.renderer.setPixelRatio(settings.pixelRatioCap);
    this.setShadowsEnabled(this.shadowsRequested);
    this.handleResize();
  }

  public getQualityPreset(): QualityPresetId {
    return this.qualityPreset;
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.render(scene, camera);
  }

  private handleResize = (): void => {
    const { width, height } = this.getSize();
    this.renderer.setSize(width, height, false);
    this.onResizeCb?.(width, height);
  };

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.onContextLostCb?.();
  };

  private handleContextRestored = (): void => {
    this.onContextRestoredCb?.();
  };

  private attachEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    if (typeof ResizeObserver !== 'undefined' && this.container) {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    } else {
      window.addEventListener('resize', this.handleResize);
    }
  }

  public dispose(): void {
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored, false);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    } else {
      window.removeEventListener('resize', this.handleResize);
    }

    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container?.removeChild(canvas);
    }
    this.container = null;
  }
}
