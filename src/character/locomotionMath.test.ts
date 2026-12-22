import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoMapAnimationRoles,
  DEFAULT_LOCOMOTION_CONFIG,
  normalizeWeights,
  shortestAngleDeltaRad,
  stepLocomotion,
} from './locomotionMath';

test('autoMapAnimationRoles maps varied GLB clip naming conventions without hardcoding exact strings', () => {
  const mapped1 = autoMapAnimationRoles(['Standing_Breath', 'Hero_WalkCycle', 'FastSprint', 'Wave']);
  assert.equal(mapped1.idle, 'Standing_Breath');
  assert.equal(mapped1.walk, 'Hero_WalkCycle');
  assert.equal(mapped1.run, 'FastSprint');

  const mapped2 = autoMapAnimationRoles(['Dance', 'Pose']);
  assert.equal(mapped2.idle, null);
  assert.equal(mapped2.walk, null);
  assert.equal(mapped2.run, null);
});

test('shortestAngleDeltaRad wraps cleanly across the PI boundary', () => {
  const d1 = shortestAngleDeltaRad((170 * Math.PI) / 180, (-170 * Math.PI) / 180);
  assert.ok(Math.abs(d1 - (20 * Math.PI) / 180) < 1e-6);

  const d2 = shortestAngleDeltaRad((-170 * Math.PI) / 180, (170 * Math.PI) / 180);
  assert.ok(Math.abs(d2 + (20 * Math.PI) / 180) < 1e-6);
});

test('stepLocomotion moves deterministically toward target, turns, and arrives cleanly', () => {
  let state = {
    position: { x: 0, y: 0, z: 0 },
    rotationYDeg: 0,
    target: { x: 2, y: 0, z: 0 },
    mode: 'walk' as const,
    currentSpeed: 0,
    config: DEFAULT_LOCOMOTION_CONFIG,
  };

  let arrived = false;
  for (let i = 0; i < 80; i++) {
    const res = stepLocomotion(state, 0.05);
    state = {
      ...state,
      position: res.position,
      rotationYDeg: res.rotationYDeg,
      currentSpeed: res.currentSpeed,
    };
    if (res.arrived) {
      arrived = true;
      assert.equal(res.isMoving, false);
      assert.equal(res.effectiveState, 'idle');
      assert.equal(res.currentSpeed, 0);
      assert.ok(Math.abs(res.position.x - 2) < 1e-6);
      break;
    }
    // Moving toward +X turns character toward ~90 degrees yaw
    assert.ok(res.rotationYDeg > 0);
  }
  assert.equal(arrived, true, 'Character should arrive within deterministic step window');
});

test('normalizeWeights sums positive weights to 1 and handles all-zero safely', () => {
  const norm = normalizeWeights({ Idle: 0.25, Walk: 0.75, Run: 0 });
  assert.ok(Math.abs(norm.Idle + norm.Walk + norm.Run - 1) < 1e-6);
  assert.equal(norm.Run, 0);

  const zero = normalizeWeights({ Idle: 0, Walk: 0 });
  assert.equal(zero.Idle, 0);
  assert.equal(zero.Walk, 0);
});
