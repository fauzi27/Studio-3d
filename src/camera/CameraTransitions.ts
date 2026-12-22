import type { CameraTransitionMode, Vector3Tuple } from '../types/studio';

export interface CameraTransitionState {
  active: boolean;
  mode: CameraTransitionMode;
  elapsed: number;
  duration: number;
  startPos: Vector3Tuple;
  endPos: Vector3Tuple;
  startTarget: Vector3Tuple;
  endTarget: Vector3Tuple;
  startFov: number;
  endFov: number;
}

export function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function createIdleTransition(): CameraTransitionState {
  return {
    active: false,
    mode: 'smooth',
    elapsed: 0,
    duration: 0.7,
    startPos: { x: 0, y: 0, z: 0 },
    endPos: { x: 0, y: 0, z: 0 },
    startTarget: { x: 0, y: 0, z: 0 },
    endTarget: { x: 0, y: 0, z: 0 },
    startFov: 38,
    endFov: 38,
  };
}

export function startCameraTransition(params: {
  mode: CameraTransitionMode;
  duration: number;
  startPos: Vector3Tuple;
  endPos: Vector3Tuple;
  startTarget: Vector3Tuple;
  endTarget: Vector3Tuple;
  startFov: number;
  endFov: number;
}): CameraTransitionState {
  const safeDuration = Math.max(0.05, Math.min(5, Number.isFinite(params.duration) ? params.duration : 0.7));
  return {
    active: params.mode === 'smooth',
    mode: params.mode,
    elapsed: 0,
    duration: params.mode === 'cut' ? 0 : safeDuration,
    startPos: { ...params.startPos },
    endPos: { ...params.endPos },
    startTarget: { ...params.startTarget },
    endTarget: { ...params.endTarget },
    startFov: params.startFov,
    endFov: params.endFov,
  };
}

export interface TransitionSample {
  position: Vector3Tuple;
  target: Vector3Tuple;
  fov: number;
  done: boolean;
}

export function stepCameraTransition(
  state: CameraTransitionState,
  deltaSeconds: number
): TransitionSample {
  if (!state.active || state.mode === 'cut' || state.duration <= 0) {
    state.active = false;
    return {
      position: { ...state.endPos },
      target: { ...state.endTarget },
      fov: state.endFov,
      done: true,
    };
  }

  state.elapsed = Math.min(state.duration, state.elapsed + Math.max(0, Math.min(0.2, deltaSeconds)));
  const alpha = easeInOutCubic(state.elapsed / state.duration);
  const done = state.elapsed >= state.duration;
  if (done) state.active = false;

  const lerp = (a: number, b: number) => a + (b - a) * alpha;
  return {
    position: {
      x: lerp(state.startPos.x, state.endPos.x),
      y: lerp(state.startPos.y, state.endPos.y),
      z: lerp(state.startPos.z, state.endPos.z),
    },
    target: {
      x: lerp(state.startTarget.x, state.endTarget.x),
      y: lerp(state.startTarget.y, state.endTarget.y),
      z: lerp(state.startTarget.z, state.endTarget.z),
    },
    fov: lerp(state.startFov, state.endFov),
    done,
  };
}
