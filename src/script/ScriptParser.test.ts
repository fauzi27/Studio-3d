import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SCENE_SCRIPTS,
  formatScenesJson,
  normalizeCameraAction,
  parseAndValidateScript,
  resolveSceneAtTime,
} from './ScriptParser';

test('default multi-scene demo script parses cleanly with zero errors', () => {
  const res = parseAndValidateScript(formatScenesJson(DEFAULT_SCENE_SCRIPTS));
  assert.equal(res.ok, true);
  assert.equal(res.scenes.length, 2);
  assert.equal(res.totalDuration, 14);
  assert.equal(res.diagnostics.filter((d) => d.level === 'error').length, 0);
});

test('single scene JSON object with camera alias parses and normalizes', () => {
  const json = JSON.stringify({
    name: 'Solo Scene',
    duration: 10,
    events: [
      { time: 2, type: 'camera', action: 'tracking', duration: 3 },
      { time: 0, type: 'camera', action: 'close-up' },
      { time: 1, type: 'character', action: 'moveTo', target: [1, 0, 3], animation: 'Walk' },
    ],
  });
  const res = parseAndValidateScript(json);
  assert.equal(res.ok, true);
  assert.equal(res.scenes.length, 1);
  // Sorted chronologically
  assert.equal(res.scenes[0].events[0].time, 0);
  assert.equal(res.scenes[0].events[0].action, 'closeup');
  assert.equal(res.scenes[0].events[2].action, 'back-tracking');
});

test('parser reports clear errors for invalid JSON, unknown types, and missing moveTo coords', () => {
  const badJson = parseAndValidateScript('{not valid');
  assert.equal(badJson.ok, false);
  assert.equal(badJson.diagnostics[0].level, 'error');

  const missingTarget = parseAndValidateScript(
    JSON.stringify({
      name: 'Bad',
      duration: 5,
      events: [
        { time: 0, type: 'character', action: 'moveTo' },
        { time: 1, type: 'camera', action: 'moveTo' },
        { time: 2, type: 'unknown', action: 'noop' },
      ],
    })
  );
  assert.equal(missingTarget.ok, false);
  assert.equal(missingTarget.diagnostics.filter((d) => d.level === 'error').length, 3);
});

test('parser resolves simultaneous camera conflict with warning and warns on out-of-range events', () => {
  const res = parseAndValidateScript(
    JSON.stringify({
      name: 'Conflicts',
      duration: 5,
      events: [
        { time: 1, type: 'camera', action: 'wide' },
        { time: 1, type: 'camera', action: 'closeup' },
        { time: 7, type: 'character', action: 'idle' },
      ],
    })
  );
  assert.equal(res.ok, true);
  const warnings = res.diagnostics.filter((d) => d.level === 'warning');
  assert.ok(warnings.length >= 2);
  // Later camera event at same time wins
  assert.equal(res.scenes[0].events[0].action, 'closeup');
});

test('resolveSceneAtTime maps global playback time across scenes and computes transition fade', () => {
  const r1 = resolveSceneAtTime(DEFAULT_SCENE_SCRIPTS, 0.2)!;
  assert.equal(r1.sceneIndex, 0);
  assert.equal(r1.localTime, 0.2);
  assert.equal(r1.fadeAlpha, 0);

  const rEnd = resolveSceneAtTime(DEFAULT_SCENE_SCRIPTS, 7.9)!;
  assert.equal(rEnd.sceneIndex, 0);
  assert.ok(rEnd.fadeAlpha > 0.5);

  const r2 = resolveSceneAtTime(DEFAULT_SCENE_SCRIPTS, 8.1)!;
  assert.equal(r2.sceneIndex, 1);
  assert.ok(Math.abs(r2.localTime - 0.1) < 0.001);
  assert.ok(r2.fadeAlpha > 0.5);

  const rMid2 = resolveSceneAtTime(DEFAULT_SCENE_SCRIPTS, 11)!;
  assert.equal(rMid2.sceneIndex, 1);
  assert.equal(rMid2.localTime, 3);
  assert.equal(rMid2.fadeAlpha, 0);
});

test('normalizeCameraAction resolves common cinematic aliases', () => {
  assert.equal(normalizeCameraAction('ECU'), 'extreme-closeup');
  assert.equal(normalizeCameraAction('Low Angle'), 'low');
  assert.equal(normalizeCameraAction('tracking'), 'back-tracking');
  assert.equal(normalizeCameraAction('moveTo'), 'moveTo');
  assert.equal(normalizeCameraAction('nonexistent'), null);
});
