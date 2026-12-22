import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type {
  CameraDirectorConfig,
  CameraPresetId,
  CameraSnapshot,
  CameraTrackingMode,
  CameraTransitionMode,
  Vector3Tuple,
} from '../types/studio';
import {
  CAMERA_PRESETS,
  computeOrbitCameraPose,
  computePresetCameraPose,
  computeTrackingCameraPose,
  focalLengthMmToFov,
  fovToFocalLengthMm,
} from './CameraPresets';
import {
  createIdleTransition,
  startCameraTransition,
  stepCameraTransition,
  type CameraTransitionState,
} from './CameraTransitions';

const _goalPos = new THREE.Vector3();
const _goalTarget = new THREE.Vector3();
const _center = new THREE.Vector3();

export const DEFAULT_CAMERA_DIRECTOR_CONFIG: CameraDirectorConfig = {
  transitionMode: 'smooth',
  transitionDuration: 0.75,
  trackingMode: 'none',
  lookAtCharacter: true,
  followDistance: 3.8,
  cameraHeight: 1.9,
  lookAtOffsetY: 0.15,
  orbitSpeedDeg: 26,
};

export class CameraDirector {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly controls: OrbitControls;
  private isSoftwareGl: boolean;
  private activePreset: CameraPresetId | null = 'establishing';
  private transition: CameraTransitionState = createIdleTransition();
  private config: CameraDirectorConfig = { ...DEFAULT_CAMERA_DIRECTOR_CONFIG };
  private followOffset: Vector3Tuple = { x: 2.2, y: 1.8, z: 3.4 };
  private orbitAngleDeg = 25;

  private onUserInteractCb: (() => void) | null = null;
  private onManualOverrideCb: (() => void) | null = null;
  private isInternalUpdate = false;

  constructor(domElement: HTMLElement, aspect: number, isSoftwareGl: boolean) {
    this.isSoftwareGl = isSoftwareGl;
    this.camera = new THREE.PerspectiveCamera(38, aspect, 0.05, 250);
    this.camera.position.set(2.8, 1.9, 4.4);

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = !isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.35;
    this.controls.maxDistance = 60;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.target.set(0, 0.92, 0);
    this.controls.update();

    this.controls.addEventListener('start', this.handleControlStart);
    this.controls.addEventListener('change', this.handleControlChange);
  }

  public setCallbacks(opts: {
    onChange?: () => void;
    onManualOverride?: () => void;
  }): void {
    this.onUserInteractCb = opts.onChange ?? null;
    this.onManualOverrideCb = opts.onManualOverride ?? null;
  }

  private handleControlStart = (): void => {
    let changed = false;
    if (this.transition.active) {
      this.transition.active = false;
      changed = true;
    }
    if (this.activePreset !== null) {
      this.activePreset = null;
      changed = true;
    }
    if (this.config.trackingMode !== 'none') {
      this.config.trackingMode = 'none';
      changed = true;
    }
    if (changed) {
      this.onManualOverrideCb?.();
    }
  };

  private handleControlChange = (): void => {
    if (this.isInternalUpdate) return;
    this.onUserInteractCb?.();
  };

  public setAspect(width: number, height: number): void {
    this.camera.aspect = Math.max(0.1, width / Math.max(1, height));
    this.camera.updateProjectionMatrix();
  }

  public setFov(fov: number): void {
    const clamped = THREE.MathUtils.clamp(fov, 18, 90);
    this.camera.fov = clamped;
    this.camera.updateProjectionMatrix();
    this.onUserInteractCb?.();
  }

  public setFocalLengthMm(mm: number): void {
    this.setFov(focalLengthMmToFov(mm));
  }

  public getFov(): number {
    return this.camera.fov;
  }

  public getActivePreset(): CameraPresetId | null {
    return this.activePreset;
  }

  public getConfig(): CameraDirectorConfig {
    return { ...this.config };
  }

  public isTransitioning(): boolean {
    return this.transition.active;
  }

  public isTrackingActive(): boolean {
    return this.config.trackingMode !== 'none';
  }

  public isOrbiting(): boolean {
    return this.config.trackingMode === 'orbit';
  }

  public updateConfig(partial: Partial<CameraDirectorConfig>, worldBounds?: THREE.Box3): void {
    const prevTracking = this.config.trackingMode;
    this.config = { ...this.config, ...partial };

    if (partial.trackingMode && partial.trackingMode !== prevTracking && worldBounds) {
      worldBounds.getCenter(_center);
      this.followOffset = {
        x: this.camera.position.x - _center.x,
        y: this.camera.position.y - _center.y,
        z: this.camera.position.z - _center.z,
      };
      if (partial.trackingMode === 'orbit') {
        const dx = this.camera.position.x - _center.x;
        const dz = this.camera.position.z - _center.z;
        this.orbitAngleDeg = (Math.atan2(dx, dz) * 180) / Math.PI;
      }
      this.transition.active = false;
    }

    this.onUserInteractCb?.();
  }

  public setTransitionMode(mode: CameraTransitionMode): void {
    this.config.transitionMode = mode;
    this.onUserInteractCb?.();
  }

  public setTrackingMode(mode: CameraTrackingMode, worldBounds: THREE.Box3): void {
    if (mode !== 'none') {
      this.activePreset =
        mode === 'back-tracking'
          ? 'back-tracking'
          : mode === 'front-tracking'
            ? 'front-tracking'
            : mode === 'orbit'
              ? 'orbit'
              : this.activePreset;
    }
    this.updateConfig({ trackingMode: mode }, worldBounds);
  }

  private beginPoseTransition(
    endPos: Vector3Tuple,
    endTarget: Vector3Tuple,
    endFov: number,
    overrideMode?: CameraTransitionMode
  ): void {
    const mode = overrideMode ?? this.config.transitionMode;
    if (mode === 'cut' || this.isSoftwareGl) {
      this.camera.position.set(endPos.x, endPos.y, endPos.z);
      this.controls.target.set(endTarget.x, endTarget.y, endTarget.z);
      this.camera.fov = endFov;
      this.camera.updateProjectionMatrix();
      this.isInternalUpdate = true;
      try {
        this.controls.update();
      } finally {
        this.isInternalUpdate = false;
      }
      this.transition.active = false;
    } else {
      this.transition = startCameraTransition({
        mode: 'smooth',
        duration: this.config.transitionDuration,
        startPos: { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z },
        endPos,
        startTarget: { x: this.controls.target.x, y: this.controls.target.y, z: this.controls.target.z },
        endTarget,
        startFov: this.camera.fov,
        endFov,
      });
    }
  }

  public applyPreset(
    presetId: CameraPresetId,
    worldBounds: THREE.Box3,
    subjectRotationYDeg = 0,
    immediate = false
  ): void {
    const preset = CAMERA_PRESETS.find((p) => p.id === presetId) ?? CAMERA_PRESETS[0];
    const pose = computePresetCameraPose(
      preset,
      {
        min: { x: worldBounds.min.x, y: worldBounds.min.y, z: worldBounds.min.z },
        max: { x: worldBounds.max.x, y: worldBounds.max.y, z: worldBounds.max.z },
      },
      subjectRotationYDeg
    );

    this.activePreset = preset.id;
    // Enable automatic tracking for Back Track / Front Track / Orbit shots, disable for static shots
    if (preset.autoTracking) {
      this.config.trackingMode = preset.autoTracking;
      this.orbitAngleDeg = preset.azimuthDeg + subjectRotationYDeg;
      worldBounds.getCenter(_center);
      this.config.followDistance = Math.max(
        1.2,
        Math.hypot(pose.position.x - _center.x, pose.position.z - _center.z)
      );
      this.config.cameraHeight = pose.position.y;
    } else {
      this.config.trackingMode = 'none';
    }

    this.beginPoseTransition(
      pose.position,
      pose.target,
      pose.fov,
      immediate ? 'cut' : this.config.transitionMode
    );
    this.onUserInteractCb?.();
  }

  public moveToCoordinates(
    pos: Vector3Tuple,
    target?: Vector3Tuple,
    fov?: number,
    overrideMode?: CameraTransitionMode
  ): void {
    this.activePreset = null;
    this.config.trackingMode = 'none';
    const nextTarget: Vector3Tuple = target ?? {
      x: this.controls.target.x,
      y: this.controls.target.y,
      z: this.controls.target.z,
    };
    const nextFov = fov !== undefined ? THREE.MathUtils.clamp(fov, 18, 90) : this.camera.fov;
    this.beginPoseTransition(pos, nextTarget, nextFov, overrideMode);
    this.onUserInteractCb?.();
  }

  public resetView(worldBounds: THREE.Box3, subjectRotationYDeg = 0): void {
    this.config.trackingMode = 'none';
    this.applyPreset('establishing', worldBounds, subjectRotationYDeg, false);
  }

  /**
   * Advances active camera transitions, orbit sweeps, and independent target tracking.
   * Returns true while camera motion is active so the engine keeps scheduling frames.
   */
  public update(
    deltaSeconds: number,
    subjectBounds?: THREE.Box3,
    subjectRotationYDeg = 0,
    subjectMoving = false
  ): boolean {
    const dt = Math.max(0, Math.min(0.1, deltaSeconds));
    let activeMotion = false;

    if (this.transition.active) {
      const sample = stepCameraTransition(this.transition, dt);
      this.camera.position.set(sample.position.x, sample.position.y, sample.position.z);
      this.controls.target.set(sample.target.x, sample.target.y, sample.target.z);
      if (Math.abs(sample.fov - this.camera.fov) > 0.01) {
        this.camera.fov = sample.fov;
        this.camera.updateProjectionMatrix();
      }
      this.isInternalUpdate = true;
      try {
        this.controls.update();
      } finally {
        this.isInternalUpdate = false;
      }
      return !sample.done;
    }

    if (this.config.trackingMode !== 'none' && subjectBounds) {
      subjectBounds.getCenter(_center);
      const subjectCenter: Vector3Tuple = { x: _center.x, y: _center.y, z: _center.z };

      let goal: { position: Vector3Tuple; target: Vector3Tuple };
      if (this.config.trackingMode === 'orbit') {
        this.orbitAngleDeg = (this.orbitAngleDeg + this.config.orbitSpeedDeg * dt) % 360;
        goal = computeOrbitCameraPose({
          subjectCenter,
          angleDeg: this.orbitAngleDeg,
          distance: this.config.followDistance,
          height: this.config.cameraHeight,
          lookAtOffsetY: this.config.lookAtOffsetY,
        });
        activeMotion = true;
      } else {
        goal = computeTrackingCameraPose({
          mode: this.config.trackingMode,
          subjectCenter,
          subjectRotationYDeg,
          followDistance: this.config.followDistance,
          cameraHeight: this.config.cameraHeight,
          lookAtOffsetY: this.config.lookAtOffsetY,
          currentOffset: this.followOffset,
        });
        if (subjectMoving) activeMotion = true;
      }

      _goalPos.set(goal.position.x, goal.position.y, goal.position.z);
      _goalTarget.set(goal.target.x, goal.target.y, goal.target.z);

      const lambda = this.config.trackingMode === 'orbit' ? 10 : 5.5;
      const damp = (cur: number, tgt: number) =>
        this.isSoftwareGl ? cur + (tgt - cur) * Math.min(1, dt * 6) : THREE.MathUtils.damp(cur, tgt, lambda, dt);

      this.camera.position.set(
        damp(this.camera.position.x, _goalPos.x),
        damp(this.camera.position.y, _goalPos.y),
        damp(this.camera.position.z, _goalPos.z)
      );

      if (this.config.lookAtCharacter) {
        this.controls.target.set(
          damp(this.controls.target.x, _goalTarget.x),
          damp(this.controls.target.y, _goalTarget.y),
          damp(this.controls.target.z, _goalTarget.z)
        );
      }

      this.isInternalUpdate = true;
      try {
        this.controls.update();
      } finally {
        this.isInternalUpdate = false;
      }

      const posRemaining = this.camera.position.distanceTo(_goalPos);
      const tgtRemaining = this.config.lookAtCharacter ? this.controls.target.distanceTo(_goalTarget) : 0;
      if (posRemaining > 0.02 || tgtRemaining > 0.02) {
        activeMotion = true;
      } else if (this.config.trackingMode !== 'orbit' && !subjectMoving) {
        this.camera.position.copy(_goalPos);
        if (this.config.lookAtCharacter) {
          this.controls.target.copy(_goalTarget);
        }
        this.isInternalUpdate = true;
        try {
          this.controls.update();
        } finally {
          this.isInternalUpdate = false;
        }
      }
      return activeMotion;
    }

    if (this.controls.enableDamping) {
      this.isInternalUpdate = true;
      try {
        this.controls.update();
      } finally {
        this.isInternalUpdate = false;
      }
    }
    return false;
  }

  public getSnapshot(): CameraSnapshot {
    return {
      activePreset: this.activePreset,
      fov: Math.round(this.camera.fov),
      focalLengthMm: fovToFocalLengthMm(this.camera.fov),
      isTransitioning: this.transition.active,
      position: {
        x: Math.round(this.camera.position.x * 100) / 100,
        y: Math.round(this.camera.position.y * 100) / 100,
        z: Math.round(this.camera.position.z * 100) / 100,
      },
      target: {
        x: Math.round(this.controls.target.x * 100) / 100,
        y: Math.round(this.controls.target.y * 100) / 100,
        z: Math.round(this.controls.target.z * 100) / 100,
      },
      config: { ...this.config },
    };
  }

  public dispose(): void {
    this.controls.removeEventListener('start', this.handleControlStart);
    this.controls.removeEventListener('change', this.handleControlChange);
    this.controls.dispose();
  }
}
