import type { CameraPresetId, CameraTrackingMode, Vector3Tuple } from '../types/studio';

export interface CameraPresetDefinition {
  id: CameraPresetId;
  label: string;
  shortLabel: string;
  description: string;
  azimuthDeg: number;
  elevationDeg: number;
  distanceMultiplier: number;
  targetHeightRatio: number;
  fov: number;
  autoTracking?: CameraTrackingMode;
}

export const CAMERA_PRESETS: CameraPresetDefinition[] = [
  {
    id: 'establishing',
    label: 'Establishing',
    shortLabel: 'Est',
    description: 'Angled 3/4 wide view showing character and soundstage',
    azimuthDeg: 32,
    elevationDeg: 18,
    distanceMultiplier: 2.8,
    targetHeightRatio: 0.48,
    fov: 38,
  },
  {
    id: 'wide',
    label: 'Wide Shot',
    shortLabel: 'Wide',
    description: 'Full-body horizontal frame with generous headroom',
    azimuthDeg: 18,
    elevationDeg: 8,
    distanceMultiplier: 2.45,
    targetHeightRatio: 0.5,
    fov: 35,
  },
  {
    id: 'medium',
    label: 'Medium Shot',
    shortLabel: 'Med',
    description: 'Waist-up framing for dialogue and gesture reads',
    azimuthDeg: 12,
    elevationDeg: 6,
    distanceMultiplier: 1.45,
    targetHeightRatio: 0.68,
    fov: 40,
  },
  {
    id: 'closeup',
    label: 'Close-up',
    shortLabel: 'CU',
    description: 'Tight portrait framing centered on head and shoulders',
    azimuthDeg: 8,
    elevationDeg: 4,
    distanceMultiplier: 0.72,
    targetHeightRatio: 0.86,
    fov: 50,
  },
  {
    id: 'extreme-closeup',
    label: 'Extreme CU',
    shortLabel: 'ECU',
    description: 'Macro framing tight on face and visor detail',
    azimuthDeg: 4,
    elevationDeg: 2,
    distanceMultiplier: 0.4,
    targetHeightRatio: 0.9,
    fov: 55,
  },
  {
    id: 'front',
    label: 'Front Shot',
    shortLabel: 'Front',
    description: 'Straight-on reference framing',
    azimuthDeg: 0,
    elevationDeg: 4,
    distanceMultiplier: 2.2,
    targetHeightRatio: 0.52,
    fov: 35,
  },
  {
    id: 'side',
    label: 'Side Shot',
    shortLabel: 'Side',
    description: '90-degree profile angle for stride inspection',
    azimuthDeg: 90,
    elevationDeg: 5,
    distanceMultiplier: 2.2,
    targetHeightRatio: 0.52,
    fov: 35,
  },
  {
    id: 'back-tracking',
    label: 'Back Track',
    shortLabel: 'Back Trk',
    description: 'Follows behind character looking forward along their path',
    azimuthDeg: 180,
    elevationDeg: 14,
    distanceMultiplier: 2.15,
    targetHeightRatio: 0.6,
    fov: 40,
    autoTracking: 'back-tracking',
  },
  {
    id: 'front-tracking',
    label: 'Front Track',
    shortLabel: 'Front Trk',
    description: 'Leads ahead of character looking back as they advance',
    azimuthDeg: 0,
    elevationDeg: 10,
    distanceMultiplier: 1.95,
    targetHeightRatio: 0.62,
    fov: 38,
    autoTracking: 'front-tracking',
  },
  {
    id: 'orbit',
    label: 'Orbit Shot',
    shortLabel: 'Orbit',
    description: 'Continuous smooth orbital sweep around the subject',
    azimuthDeg: 25,
    elevationDeg: 14,
    distanceMultiplier: 2.35,
    targetHeightRatio: 0.52,
    fov: 38,
    autoTracking: 'orbit',
  },
  {
    id: 'low',
    label: 'Low Angle',
    shortLabel: 'Low',
    description: 'Heroic upward perspective near stage level',
    azimuthDeg: -22,
    elevationDeg: -10,
    distanceMultiplier: 1.95,
    targetHeightRatio: 0.55,
    fov: 34,
  },
  {
    id: 'high',
    label: 'High Angle',
    shortLabel: 'High',
    description: 'Elevated crane shot for blocking overview',
    azimuthDeg: -38,
    elevationDeg: 42,
    distanceMultiplier: 2.7,
    targetHeightRatio: 0.42,
    fov: 40,
  },
];

export interface CameraPose {
  position: Vector3Tuple;
  target: Vector3Tuple;
  fov: number;
}

// 35mm full-frame vertical sensor height (24mm) for authentic lens focal length math
const SENSOR_HEIGHT_MM = 24;

export function fovToFocalLengthMm(verticalFovDeg: number): number {
  const clamped = Math.max(10, Math.min(120, verticalFovDeg));
  const halfRad = (clamped * Math.PI) / 360;
  return Math.round((SENSOR_HEIGHT_MM / (2 * Math.tan(halfRad))) * 10) / 10;
}

export function focalLengthMmToFov(focalLengthMm: number): number {
  const clamped = Math.max(12, Math.min(200, focalLengthMm));
  const fovRad = 2 * Math.atan(SENSOR_HEIGHT_MM / (2 * clamped));
  return Math.max(18, Math.min(90, Math.round((fovRad * 180) / Math.PI)));
}

/**
 * Pure bounding-box framing math so any character scale or height frames predictably.
 */
export function computePresetCameraPose(
  preset: CameraPresetDefinition,
  bounds: { min: Vector3Tuple; max: Vector3Tuple },
  subjectRotationYDeg = 0
): CameraPose {
  const height = Math.max(0.4, bounds.max.y - bounds.min.y);
  const width = Math.max(0.3, bounds.max.x - bounds.min.x);
  const depth = Math.max(0.3, bounds.max.z - bounds.min.z);
  const span = Math.max(height, Math.min(width, depth) * 1.2);

  const centerX = (bounds.min.x + bounds.max.x) * 0.5;
  const centerZ = (bounds.min.z + bounds.max.z) * 0.5;
  const targetY = bounds.min.y + height * preset.targetHeightRatio;

  const distance = span * preset.distanceMultiplier;
  const azRad = ((preset.azimuthDeg + subjectRotationYDeg) * Math.PI) / 180;
  const elRad = (preset.elevationDeg * Math.PI) / 180;

  const horiz = Math.cos(elRad) * distance;
  const posX = centerX + Math.sin(azRad) * horiz;
  const posZ = centerZ + Math.cos(azRad) * horiz;
  const posY = Math.max(0.18, targetY + Math.sin(elRad) * distance);

  return {
    position: { x: posX, y: posY, z: posZ },
    target: { x: centerX, y: targetY, z: centerZ },
    fov: preset.fov,
  };
}

/**
 * Computes camera position/look-at for back-tracking or front-tracking follow shots
 * anchored relative to the moving subject's position and heading yaw.
 */
export function computeTrackingCameraPose(params: {
  mode: 'back-tracking' | 'front-tracking' | 'follow';
  subjectCenter: Vector3Tuple;
  subjectRotationYDeg: number;
  followDistance: number;
  cameraHeight: number;
  lookAtOffsetY: number;
  currentOffset?: Vector3Tuple;
}): { position: Vector3Tuple; target: Vector3Tuple } {
  const dist = Math.max(0.8, Math.min(18, params.followDistance));
  const yawRad = (params.subjectRotationYDeg * Math.PI) / 180;
  const target: Vector3Tuple = {
    x: params.subjectCenter.x,
    y: params.subjectCenter.y + params.lookAtOffsetY,
    z: params.subjectCenter.z,
  };

  if (params.mode === 'follow' && params.currentOffset) {
    return {
      position: {
        x: params.subjectCenter.x + params.currentOffset.x,
        y: Math.max(0.25, params.cameraHeight),
        z: params.subjectCenter.z + params.currentOffset.z,
      },
      target,
    };
  }

  // Character forward vector in Three.js Y-up with rotationY=0 facing +Z
  const sign = params.mode === 'back-tracking' ? -1 : 1;
  return {
    position: {
      x: params.subjectCenter.x + Math.sin(yawRad) * dist * sign,
      y: Math.max(0.25, params.cameraHeight),
      z: params.subjectCenter.z + Math.cos(yawRad) * dist * sign,
    },
    target,
  };
}

/**
 * Computes orbital sweep camera position around subject center at a given azimuth.
 */
export function computeOrbitCameraPose(params: {
  subjectCenter: Vector3Tuple;
  angleDeg: number;
  distance: number;
  height: number;
  lookAtOffsetY: number;
}): { position: Vector3Tuple; target: Vector3Tuple } {
  const rad = (params.angleDeg * Math.PI) / 180;
  const dist = Math.max(1, Math.min(18, params.distance));
  return {
    position: {
      x: params.subjectCenter.x + Math.sin(rad) * dist,
      y: Math.max(0.25, params.height),
      z: params.subjectCenter.z + Math.cos(rad) * dist,
    },
    target: {
      x: params.subjectCenter.x,
      y: params.subjectCenter.y + params.lookAtOffsetY,
      z: params.subjectCenter.z,
    },
  };
}
