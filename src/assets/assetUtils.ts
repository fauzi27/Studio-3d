/**
 * Pure validation, normalization, and inspection helpers for GLB/GLTF assets.
 * Decoupled from DOM/Three.js renderer so logic is directly unit-testable.
 */

export const SUPPORTED_MODEL_EXTENSIONS = ['.glb', '.gltf'] as const;
export const MAX_RECOMMENDED_FILE_BYTES = 80 * 1024 * 1024; // 80 MB mobile guidance threshold

export interface ValidationResult {
  valid: boolean;
  error?: string;
  warning?: string;
  extension?: string;
}

export function getFileExtension(name: string): string {
  const clean = name.split('?')[0].split('#')[0].trim().toLowerCase();
  const lastDot = clean.lastIndexOf('.');
  if (lastDot < 0) return '';
  return clean.slice(lastDot);
}

export function validateModelFile(name: string, sizeBytes: number): ValidationResult {
  if (!name || name.trim().length === 0) {
    return { valid: false, error: 'Selected file has no name.' };
  }

  const ext = getFileExtension(name);
  if (!SUPPORTED_MODEL_EXTENSIONS.includes(ext as (typeof SUPPORTED_MODEL_EXTENSIONS)[number])) {
    return {
      valid: false,
      error: `Unsupported format "${ext || 'unknown'}". Please select a .glb or .gltf file.`,
    };
  }

  if (sizeBytes <= 0) {
    return { valid: false, error: 'Selected file is empty (0 bytes).' };
  }

  const warning =
    sizeBytes > MAX_RECOMMENDED_FILE_BYTES
      ? 'Large model (> 80 MB) may load slowly on mobile browsers.'
      : undefined;

  return { valid: true, warning, extension: ext };
}

export function validateModelUrl(rawUrl: string): ValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Enter a direct URL to a .glb or .gltf file.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format. Include https:// at the beginning.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only HTTP and HTTPS model URLs are supported.' };
  }

  const ext = getFileExtension(parsed.pathname);
  const warning =
    ext && ext !== '.glb' && ext !== '.gltf'
      ? 'URL does not end in .glb or .gltf; loading will proceed if the server returns glTF data.'
      : undefined;

  return { valid: true, warning, extension: ext || undefined };
}

/**
 * Computes a uniform normalization scale so imported models fit predictably
 * on the studio stage regardless of whether they were exported in cm, mm, or m.
 */
export function computeNormalizationScale(
  size: { x: number; y: number; z: number },
  targetHeight = 1.8,
  maxFootprint = 18
): number {
  const height = Math.max(0, size.y);
  const footprint = Math.max(0, size.x, size.z);
  if (height < 1e-4 && footprint < 1e-4) {
    return 1;
  }

  if (targetHeight > 0) {
    // Character normalization: match comfortable studio standing height when far out of range
    if (height >= 0.4 && height <= 3.5) {
      return 1;
    }
    const ref = height > 1e-4 ? height : footprint;
    return targetHeight / ref;
  }

  // Environment normalization: only shrink extreme huge/tiny scales
  if (footprint > maxFootprint * 3) {
    return (maxFootprint * 2) / footprint;
  }
  if (footprint < 1 && footprint > 1e-4) {
    return maxFootprint / footprint;
  }
  return 1;
}

/**
 * Compute Y offset so a bounding box rests flush on ground plane y = groundY.
 */
export function computeGroundOffsetY(minY: number, groundY = 0): number {
  if (!Number.isFinite(minY)) return 0;
  return groundY - minY;
}
