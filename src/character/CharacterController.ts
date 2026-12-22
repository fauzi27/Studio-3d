import * as THREE from 'three';
import { computeGroundOffsetY, computeNormalizationScale } from '../assets/assetUtils';
import type {
  CharacterTransform,
  ClipRoleMapping,
  LocomotionConfig,
  LocomotionSnapshot,
  LocomotionState,
  Vector3Tuple,
} from '../types/studio';
import { AnimationController } from './AnimationController';
import {
  autoMapAnimationRoles,
  DEFAULT_LOCOMOTION_CONFIG,
  stepLocomotion,
} from './locomotionMath';

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class CharacterController {
  public readonly root: THREE.Group;
  public readonly modelContainer: THREE.Group;
  public readonly animations: AnimationController;
  private contactShadow: THREE.Mesh;
  private targetMarker: THREE.Group;
  private skeletonHelper: THREE.SkeletonHelper | null = null;
  private sceneRef: THREE.Scene;
  private currentModel: THREE.Object3D | null = null;
  private baseScale = 1;

  private transformState: CharacterTransform = {
    position: { x: 0, y: 0, z: 0 },
    rotationYDeg: 0,
    scale: 1,
  };

  // Phase 2 locomotion state
  private locomotionMode: LocomotionState = 'idle';
  private moveTarget: Vector3Tuple | null = null;
  private currentSpeed = 0;
  private remainingDistance = 0;
  private isMovingFlag = false;
  private clickToMoveEnabled = false;
  private locomotionConfig: LocomotionConfig = { ...DEFAULT_LOCOMOTION_CONFIG };
  private roleMap: ClipRoleMapping = { idle: null, walk: null, run: null };

  constructor(scene: THREE.Scene) {
    this.sceneRef = scene;
    this.root = new THREE.Group();
    this.root.name = 'ActiveCharacterRoot';
    this.modelContainer = new THREE.Group();
    this.modelContainer.name = 'CharacterModelContainer';
    this.root.add(this.modelContainer);

    const shadowGeo = new THREE.CircleGeometry(0.75, 48);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.012;
    this.contactShadow.name = 'CharacterContactShadow';
    this.root.add(this.contactShadow);

    // Subtle ground target ring shown only when moving to a waypoint
    this.targetMarker = new THREE.Group();
    this.targetMarker.name = 'MoveTargetMarker';
    this.targetMarker.visible = false;
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.33, 40),
      new THREE.MeshBasicMaterial({
        color: 0xe5a00d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.016;
    const innerDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.06, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf5b324,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    innerDot.rotation.x = -Math.PI / 2;
    innerDot.position.y = 0.017;
    this.targetMarker.add(outerRing, innerDot);
    this.sceneRef.add(this.targetMarker);

    this.sceneRef.add(this.root);
    this.animations = new AnimationController();
  }

  public setCharacter(
    model: THREE.Group,
    clips: THREE.AnimationClip[],
    opts?: { resetTransform?: boolean }
  ): string | null {
    this.clearCurrentReference();

    this.currentModel = model;
    model.position.set(0, 0, 0);
    model.rotation.set(0, 0, 0);
    model.scale.set(1, 1, 1);
    model.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    if (!box.isEmpty()) {
      box.getSize(size);
    }

    this.baseScale = computeNormalizationScale(size, 1.8);
    model.scale.setScalar(this.baseScale);
    model.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(model);
    const scaledCenter = new THREE.Vector3();
    const scaledSize = new THREE.Vector3();
    if (!scaledBox.isEmpty()) {
      scaledBox.getCenter(scaledCenter);
      scaledBox.getSize(scaledSize);
      model.position.x -= scaledCenter.x;
      model.position.z -= scaledCenter.z;
      model.position.y += computeGroundOffsetY(scaledBox.min.y, 0);
    }

    const radius = Math.max(0.45, Math.min(2.5, Math.max(scaledSize.x, scaledSize.z) * 0.7));
    this.contactShadow.scale.setScalar(radius / 0.75);

    this.modelContainer.add(model);

    this.moveTarget = null;
    this.isMovingFlag = false;
    this.currentSpeed = 0;
    this.remainingDistance = 0;
    this.locomotionMode = 'idle';
    this.targetMarker.visible = false;

    if (opts?.resetTransform) {
      this.transformState = {
        position: { x: 0, y: 0, z: 0 },
        rotationYDeg: 0,
        scale: 1,
      };
    }
    this.applyTransform();

    const firstClip = this.animations.bind(model, clips);
    const clipNames = this.animations.getClipNames();
    this.roleMap = autoMapAnimationRoles(clipNames);
    this.animations.setBlendDuration(this.locomotionConfig.blendDuration);

    // If an idle clip was detected, prefer it as initial resting state
    const initialClip = this.roleMap.idle ?? firstClip;
    if (initialClip && initialClip !== firstClip) {
      this.animations.selectClip(initialClip, { crossFade: false });
    }

    this.rebuildSkeletonHelper(this.skeletonHelper !== null);
    return initialClip;
  }

  public clearCurrentReference(): void {
    this.animations.dispose();
    this.moveTarget = null;
    this.isMovingFlag = false;
    this.currentSpeed = 0;
    this.remainingDistance = 0;
    this.targetMarker.visible = false;
    if (this.skeletonHelper) {
      this.sceneRef.remove(this.skeletonHelper);
      this.skeletonHelper.geometry.dispose();
      (this.skeletonHelper.material as THREE.Material).dispose();
      this.skeletonHelper = null;
    }
    if (this.currentModel) {
      this.modelContainer.remove(this.currentModel);
      this.currentModel = null;
    }
  }

  // ---- Transform API ----

  public setTransform(next: Partial<CharacterTransform>): CharacterTransform {
    this.transformState = {
      position: next.position ? { ...next.position } : { ...this.transformState.position },
      rotationYDeg:
        next.rotationYDeg !== undefined ? next.rotationYDeg : this.transformState.rotationYDeg,
      scale: next.scale !== undefined ? Math.max(0.1, Math.min(5, next.scale)) : this.transformState.scale,
    };
    // Manual X/Z drag cancels active waypoint travel cleanly
    if (next.position && this.moveTarget) {
      this.stopMovement(false);
    }
    this.applyTransform();
    return this.getTransform();
  }

  public resetTransform(): CharacterTransform {
    this.stopMovement(false);
    this.transformState = {
      position: { x: 0, y: 0, z: 0 },
      rotationYDeg: 0,
      scale: 1,
    };
    this.applyTransform();
    this.setLocomotionMode('idle');
    return this.getTransform();
  }

  private applyTransform(): void {
    this.root.position.set(
      this.transformState.position.x,
      this.transformState.position.y,
      this.transformState.position.z
    );
    this.root.rotation.y = THREE.MathUtils.degToRad(this.transformState.rotationYDeg);
    this.modelContainer.scale.setScalar(this.transformState.scale);
    this.root.updateMatrixWorld(true);
  }

  public getTransform(): CharacterTransform {
    return {
      position: { ...this.transformState.position },
      rotationYDeg: this.transformState.rotationYDeg,
      scale: this.transformState.scale,
    };
  }

  // ---- Phase 2 Locomotion & Blending API ----

  public setClipRoleMapping(partial: Partial<ClipRoleMapping>): void {
    this.roleMap = { ...this.roleMap, ...partial };
  }

  public updateLocomotionConfig(partial: Partial<LocomotionConfig>): void {
    this.locomotionConfig = {
      ...this.locomotionConfig,
      ...partial,
    };
    if (partial.blendDuration !== undefined) {
      this.animations.setBlendDuration(partial.blendDuration);
    }
  }

  public setClickToMoveEnabled(enabled: boolean): void {
    this.clickToMoveEnabled = enabled;
  }

  public isClickToMoveEnabled(): boolean {
    return this.clickToMoveEnabled;
  }

  public isMoving(): boolean {
    return this.isMovingFlag;
  }

  /**
   * Moves character deterministically to world (x, z) coordinates using Walk or Run.
   */
  public moveTo(x: number, z: number, mode: 'walk' | 'run' = 'walk'): void {
    const clampedX = THREE.MathUtils.clamp(x, -9, 9);
    const clampedZ = THREE.MathUtils.clamp(z, -9, 9);
    this.moveTarget = { x: clampedX, y: this.transformState.position.y, z: clampedZ };
    this.locomotionMode = mode;
    this.isMovingFlag = true;
    this.remainingDistance = Math.hypot(
      clampedX - this.transformState.position.x,
      clampedZ - this.transformState.position.z
    );

    this.targetMarker.position.set(clampedX, 0, clampedZ);
    this.targetMarker.visible = true;

    this.applyLocomotionAnimationBlend(mode, this.currentSpeed);
  }

  public setLocomotionMode(mode: LocomotionState): void {
    this.locomotionMode = mode;
    if (mode === 'idle') {
      this.stopMovement(true);
      return;
    }
    // If no target is set, play the Walk/Run clip in place with smooth blend
    this.applyLocomotionAnimationBlend(mode, mode === 'run' ? this.locomotionConfig.runSpeed : this.locomotionConfig.walkSpeed);
  }

  public stopMovement(blendToIdle = true): void {
    this.moveTarget = null;
    this.isMovingFlag = false;
    this.remainingDistance = 0;
    this.currentSpeed = 0;
    this.targetMarker.visible = false;
    this.locomotionMode = 'idle';
    if (blendToIdle) {
      this.applyLocomotionAnimationBlend('idle', 0);
    }
  }

  private applyLocomotionAnimationBlend(mode: LocomotionState, speed: number): void {
    const weights: Record<string, number> = {};
    let primary: string | null = null;

    if (mode === 'idle') {
      if (this.roleMap.idle) {
        weights[this.roleMap.idle] = 1;
        primary = this.roleMap.idle;
      }
    } else if (mode === 'walk') {
      const targetClip = this.roleMap.walk ?? this.roleMap.run ?? this.roleMap.idle;
      if (targetClip) {
        const ratio = Math.min(1, Math.max(0.25, speed / Math.max(0.2, this.locomotionConfig.walkSpeed)));
        weights[targetClip] = ratio;
        if (this.roleMap.idle && this.roleMap.idle !== targetClip && ratio < 0.92) {
          weights[this.roleMap.idle] = 1 - ratio;
        }
        primary = targetClip;
        this.animations.setClipTimeScale(targetClip, Math.max(0.5, Math.min(1.6, ratio)));
      }
    } else if (mode === 'run') {
      const targetClip = this.roleMap.run ?? this.roleMap.walk ?? this.roleMap.idle;
      if (targetClip) {
        const ratio = Math.min(1, Math.max(0.35, speed / Math.max(0.4, this.locomotionConfig.runSpeed)));
        weights[targetClip] = ratio;
        if (this.roleMap.walk && this.roleMap.walk !== targetClip && ratio < 0.9) {
          weights[this.roleMap.walk] = 1 - ratio;
        }
        primary = targetClip;
        this.animations.setClipTimeScale(targetClip, Math.max(0.65, Math.min(1.8, ratio)));
      }
    }

    if (Object.keys(weights).length > 0) {
      this.animations.setTargetBlendWeights(weights, primary);
    }
  }

  /**
   * Advances character movement + synchronized animation blending by dtSeconds.
   * Returns true if character moved, turned, or arrived during this step.
   */
  public updateLocomotion(dtSeconds: number): boolean {
    if (!this.moveTarget && this.currentSpeed <= 0) {
      return false;
    }

    const result = stepLocomotion(
      {
        position: this.transformState.position,
        rotationYDeg: this.transformState.rotationYDeg,
        target: this.moveTarget,
        mode: this.locomotionMode,
        currentSpeed: this.currentSpeed,
        config: this.locomotionConfig,
      },
      dtSeconds
    );

    this.transformState.position = result.position;
    this.transformState.rotationYDeg = result.rotationYDeg;
    this.currentSpeed = result.currentSpeed;
    this.remainingDistance = result.remainingDistance;
    this.isMovingFlag = result.isMoving;
    this.applyTransform();

    if (result.arrived) {
      this.moveTarget = null;
      this.targetMarker.visible = false;
      this.locomotionMode = 'idle';
      this.applyLocomotionAnimationBlend('idle', 0);
    } else if (result.isMoving) {
      this.applyLocomotionAnimationBlend(result.effectiveState, result.currentSpeed);
    }

    return true;
  }

  public getLocomotionSnapshot(): LocomotionSnapshot {
    return {
      state: this.locomotionMode,
      isMoving: this.isMovingFlag,
      currentSpeed: this.currentSpeed,
      targetPosition: this.moveTarget ? { ...this.moveTarget } : null,
      remainingDistance: this.remainingDistance,
      clickToMoveEnabled: this.clickToMoveEnabled,
      roleMap: { ...this.roleMap },
      config: { ...this.locomotionConfig },
      blendWeights: this.animations.getBlendWeights(),
    };
  }

  public setShowSkeleton(visible: boolean): void {
    this.rebuildSkeletonHelper(visible);
  }

  public isSkeletonVisible(): boolean {
    return this.skeletonHelper !== null;
  }

  private rebuildSkeletonHelper(visible: boolean): void {
    if (this.skeletonHelper) {
      this.sceneRef.remove(this.skeletonHelper);
      this.skeletonHelper.geometry.dispose();
      (this.skeletonHelper.material as THREE.Material).dispose();
      this.skeletonHelper = null;
    }
    if (visible && this.currentModel) {
      const helper = new THREE.SkeletonHelper(this.currentModel);
      helper.name = 'CharacterSkeletonHelper';
      this.sceneRef.add(helper);
      this.skeletonHelper = helper;
    }
  }

  public getWorldBoundingBox(target = new THREE.Box3()): THREE.Box3 {
    if (!this.currentModel) {
      return target.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1.8, 0.5));
    }
    this.root.updateMatrixWorld(true);
    return target.setFromObject(this.modelContainer);
  }

  public dispose(): void {
    this.clearCurrentReference();
    this.contactShadow.geometry.dispose();
    const mat = this.contactShadow.material as THREE.MeshBasicMaterial;
    mat.map?.dispose();
    mat.dispose();
    this.targetMarker.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) (m.material as THREE.Material).dispose();
    });
    this.sceneRef.remove(this.targetMarker);
    this.sceneRef.remove(this.root);
  }
}
