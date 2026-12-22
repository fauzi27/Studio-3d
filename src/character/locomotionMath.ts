import type { ClipRoleMapping, LocomotionConfig, LocomotionState, Vector3Tuple } from '../types/studio';

export const DEFAULT_LOCOMOTION_CONFIG: LocomotionConfig = {
  walkSpeed: 1.5,
  runSpeed: 3.6,
  blendDuration: 0.28,
  turnSpeedDeg: 420,
  autoRotate: true,
};

/**
 * Dynamically guesses which clip names correspond to Idle, Walk, and Run
 * without ever hardcoding exact names. Returns null for unmatched roles.
 */
export function autoMapAnimationRoles(clipNames: string[]): ClipRoleMapping {
  const findFirst = (patterns: RegExp[], exclude = new Set<string>()): string | null => {
    for (const pat of patterns) {
      const match = clipNames.find((name) => !exclude.has(name) && pat.test(name));
      if (match) return match;
    }
    return null;
  };

  const used = new Set<string>();
  const idle = findFirst([/\bidle\b/i, /idle/i, /stand/i, /breath/i, /rest/i], used);
  if (idle) used.add(idle);

  const run = findFirst([/\brun\b/i, /sprint/i, /jog/i, /run/i, /dash/i], used);
  if (run) used.add(run);

  const walk = findFirst([/\bwalk\b/i, /stride/i, /walk/i, /march/i, /move/i], used);
  if (walk) used.add(walk);

  return { idle, walk, run };
}

/**
 * Computes shortest signed angular delta in radians within [-PI, PI].
 */
export function shortestAngleDeltaRad(currentRad: number, targetRad: number): number {
  let delta = (targetRad - currentRad) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

export interface LocomotionStepInput {
  position: Vector3Tuple;
  rotationYDeg: number;
  target: Vector3Tuple | null;
  mode: LocomotionState;
  currentSpeed: number;
  config: LocomotionConfig;
}

export interface LocomotionStepResult {
  position: Vector3Tuple;
  rotationYDeg: number;
  currentSpeed: number;
  remainingDistance: number;
  isMoving: boolean;
  arrived: boolean;
  effectiveState: LocomotionState;
}

/**
 * Deterministic time-based character movement step synchronized with speed.
 * Smoothly accelerates/decelerates and rotates toward movement direction along
 * the shortest angular path without overshooting the target.
 */
export function stepLocomotion(input: LocomotionStepInput, dtSeconds: number): LocomotionStepResult {
  const dt = Math.max(0, Math.min(0.2, Number.isFinite(dtSeconds) ? dtSeconds : 0));
  const { position, rotationYDeg, target, config } = input;

  if (!target) {
    // No waypoint target: smoothly damp linear speed to zero while respecting explicit mode
    const dampedSpeed = input.currentSpeed * Math.exp(-10 * dt);
    return {
      position: { ...position },
      rotationYDeg,
      currentSpeed: dampedSpeed < 0.02 ? 0 : dampedSpeed,
      remainingDistance: 0,
      isMoving: false,
      arrived: false,
      effectiveState: input.mode,
    };
  }

  const dx = target.x - position.x;
  const dz = target.z - position.z;
  const distance = Math.hypot(dx, dz);
  const arrivalRadius = 0.04;

  if (distance <= arrivalRadius) {
    return {
      position: { x: target.x, y: position.y, z: target.z },
      rotationYDeg,
      currentSpeed: 0,
      remainingDistance: 0,
      isMoving: false,
      arrived: true,
      effectiveState: 'idle',
    };
  }

  const desiredMode: LocomotionState = input.mode === 'run' ? 'run' : 'walk';
  const maxSpeed = desiredMode === 'run' ? Math.max(0.5, config.runSpeed) : Math.max(0.2, config.walkSpeed);

  // Gentle slow-down within final 0.45m so stopping feels weighted and natural
  const slowDownFactor = distance < 0.45 ? Math.max(0.25, distance / 0.45) : 1;
  const desiredSpeed = maxSpeed * slowDownFactor;
  const nextSpeed = input.currentSpeed + (desiredSpeed - input.currentSpeed) * (1 - Math.exp(-10 * dt));

  const stepDist = Math.min(distance, nextSpeed * dt);
  const dirX = dx / distance;
  const dirZ = dz / distance;

  const nextPosition: Vector3Tuple = {
    x: position.x + dirX * stepDist,
    y: position.y,
    z: position.z + dirZ * stepDist,
  };

  let nextRotationDeg = rotationYDeg;
  if (config.autoRotate) {
    const currentRad = (rotationYDeg * Math.PI) / 180;
    const targetRad = Math.atan2(dirX, dirZ);
    const deltaRad = shortestAngleDeltaRad(currentRad, targetRad);
    const maxTurnRad = ((Math.max(30, config.turnSpeedDeg) * Math.PI) / 180) * dt;
    const appliedRad = Math.abs(deltaRad) <= maxTurnRad ? deltaRad : Math.sign(deltaRad) * maxTurnRad;
    nextRotationDeg = (((currentRad + appliedRad) * 180) / Math.PI + 540) % 360 - 180;
  }

  const remaining = Math.max(0, distance - stepDist);
  const arrived = remaining <= arrivalRadius;

  return {
    position: arrived ? { x: target.x, y: position.y, z: target.z } : nextPosition,
    rotationYDeg: nextRotationDeg,
    currentSpeed: arrived ? 0 : nextSpeed,
    remainingDistance: arrived ? 0 : remaining,
    isMoving: !arrived,
    arrived,
    effectiveState: arrived ? 'idle' : desiredMode,
  };
}

/**
 * Normalizes a set of blend weights so they sum to 1 (or all 0 if none positive).
 */
export function normalizeWeights(weights: Record<string, number>): Record<string, number> {
  let sum = 0;
  for (const val of Object.values(weights)) {
    if (val > 0 && Number.isFinite(val)) sum += val;
  }
  const out: Record<string, number> = {};
  if (sum <= 1e-6) {
    for (const k of Object.keys(weights)) out[k] = 0;
    return out;
  }
  for (const [k, v] of Object.entries(weights)) {
    out[k] = v > 0 && Number.isFinite(v) ? v / sum : 0;
  }
  return out;
}
