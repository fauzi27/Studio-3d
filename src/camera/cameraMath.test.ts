import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_PRESETS,
  computeOrbitCameraPose,
  computePresetCameraPose,
  computeTrackingCameraPose,
  focalLengthMmToFov,
  fovToFocalLengthMm,
} from './CameraPresets';
import {
  easeInOutCubic,
  startCameraTransition,
  stepCameraTransition,
} from './CameraTransitions';

test('camera presets include all 12 cinematic framing and tracking shots', () => {
  const ids = CAMERA_PRESETS.map((p) => p.id);
  const expected = [
    'establishing',
    'wide',
    'medium',
    'closeup',
    'extreme-closeup',
    'front',
    'side',
    'back-tracking',
    'front-tracking',
    'orbit',
    'low',
    'high',
  ];
  assert.equal(CAMERA_PRESETS.length, 12);
  for (const required of expected) {
    assert.ok(ids.includes(required as (typeof ids)[number]), `Missing preset: ${required}`);
  }
});

test('closeup and extreme-closeup frame progressively closer and higher', () => {
  const bounds = {
    min: { x: -0.4, y: 0, z: -0.3 },
    max: { x: 0.4, y: 1.8, z: 0.3 },
  };
  const est = CAMERA_PRESETS.find((p) => p.id === 'establishing')!;
  const cu = CAMERA_PRESETS.find((p) => p.id === 'closeup')!;
  const ecu = CAMERA_PRESETS.find((p) => p.id === 'extreme-closeup')!;

  const estPose = computePresetCameraPose(est, bounds, 0);
  const cuPose = computePresetCameraPose(cu, bounds, 0);
  const ecuPose = computePresetCameraPose(ecu, bounds, 0);

  const dist = (p: { x: number; y: number; z: number }, t: { x: number; y: number; z: number }) =>
    Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);

  assert.ok(dist(cuPose.position, cuPose.target) < dist(estPose.position, estPose.target));
  assert.ok(dist(ecuPose.position, ecuPose.target) < dist(cuPose.position, cuPose.target));
  assert.ok(cuPose.target.y > estPose.target.y);
  assert.ok(ecuPose.target.y >= cuPose.target.y);
  assert.ok(estPose.position.y >= 0.18);
});

test('side preset places camera along +X axis relative to unrotated character', () => {
  const bounds = {
    min: { x: -0.3, y: 0, z: -0.3 },
    max: { x: 0.3, y: 1.8, z: 0.3 },
  };
  const side = CAMERA_PRESETS.find((p) => p.id === 'side')!;
  const pose = computePresetCameraPose(side, bounds, 0);
  assert.ok(pose.position.x > 1.0);
  assert.ok(Math.abs(pose.position.z) < 0.01);
});

test('35mm lens focal length and FOV round-trip accurately', () => {
  assert.equal(focalLengthMmToFov(35), 38);
  assert.ok(Math.abs(fovToFocalLengthMm(38) - 34.9) < 0.5);
  assert.ok(focalLengthMmToFov(24) > focalLengthMmToFov(50));
  assert.ok(focalLengthMmToFov(50) > focalLengthMmToFov(85));
});

test('back-tracking places camera behind heading and front-tracking ahead', () => {
  const back = computeTrackingCameraPose({
    mode: 'back-tracking',
    subjectCenter: { x: 0, y: 0.9, z: 2 },
    subjectRotationYDeg: 0,
    followDistance: 4,
    cameraHeight: 2,
    lookAtOffsetY: 0.2,
  });
  const front = computeTrackingCameraPose({
    mode: 'front-tracking',
    subjectCenter: { x: 0, y: 0.9, z: 2 },
    subjectRotationYDeg: 0,
    followDistance: 4,
    cameraHeight: 2,
    lookAtOffsetY: 0.2,
  });
  assert.equal(back.position.z, -2);
  assert.equal(front.position.z, 6);
  assert.equal(back.target.y, 1.1);
});

test('orbit camera sweep rotates cleanly around subject center', () => {
  const p0 = computeOrbitCameraPose({
    subjectCenter: { x: 1, y: 1, z: 1 },
    angleDeg: 0,
    distance: 4,
    height: 2,
    lookAtOffsetY: 0,
  });
  const p90 = computeOrbitCameraPose({
    subjectCenter: { x: 1, y: 1, z: 1 },
    angleDeg: 90,
    distance: 4,
    height: 2,
    lookAtOffsetY: 0,
  });
  assert.ok(Math.abs(p0.position.x - 1) < 0.001);
  assert.ok(Math.abs(p0.position.z - 5) < 0.001);
  assert.ok(Math.abs(p90.position.x - 5) < 0.001);
  assert.ok(Math.abs(p90.position.z - 1) < 0.001);
});

test('camera transitions handle smooth cubic interpolation and instant hard cuts', () => {
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.equal(easeInOutCubic(1), 1);

  const cutState = startCameraTransition({
    mode: 'cut',
    duration: 1.0,
    startPos: { x: 0, y: 1, z: 2 },
    endPos: { x: 5, y: 3, z: 8 },
    startTarget: { x: 0, y: 0, z: 0 },
    endTarget: { x: 1, y: 1, z: 0 },
    startFov: 35,
    endFov: 50,
  });
  assert.equal(cutState.active, false);
  const cutSample = stepCameraTransition(cutState, 0.016);
  assert.equal(cutSample.done, true);
  assert.deepEqual(cutSample.position, { x: 5, y: 3, z: 8 });
  assert.equal(cutSample.fov, 50);

  const smoothState = startCameraTransition({
    mode: 'smooth',
    duration: 0.4,
    startPos: { x: 0, y: 0, z: 0 },
    endPos: { x: 4, y: 2, z: 8 },
    startTarget: { x: 0, y: 0, z: 0 },
    endTarget: { x: 0, y: 1, z: 0 },
    startFov: 30,
    endFov: 50,
  });
  const mid = stepCameraTransition(smoothState, 0.2);
  assert.equal(mid.done, false);
  assert.ok(Math.abs(mid.position.x - 2) < 0.001);
  assert.ok(Math.abs(mid.fov - 40) < 0.001);

  const end = stepCameraTransition(smoothState, 0.2);
  assert.equal(end.done, true);
  assert.deepEqual(end.position, { x: 4, y: 2, z: 8 });
});

