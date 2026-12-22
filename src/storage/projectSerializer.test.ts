import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SCENE_SCRIPTS, formatScenesJson } from '../script/ScriptParser';
import {
  computeQualitySettings,
  parseProjectJson,
  serializeProject,
  slugifyProjectFilename,
} from './projectSerializer';
import type { StudioProjectData } from '../types/studio';

const SAMPLE_PROJECT: StudioProjectData = {
  version: 1,
  id: 'proj-test-1',
  name: 'Stage Demo Cut',
  savedAt: 1700000000000,
  lighting: {
    presetId: 'studio-warm',
    keyIntensity: 2.75,
    fillIntensity: 0.9,
    exposure: 1.08,
    shadowsEnabled: true,
    showStage: true,
    showGrid: true,
  },
  cameraConfig: {
    transitionMode: 'smooth',
    transitionDuration: 0.75,
    trackingMode: 'none',
    lookAtCharacter: true,
    followDistance: 3.8,
    cameraHeight: 1.9,
    lookAtOffsetY: 0.15,
    orbitSpeedDeg: 26,
  },
  cameraFov: 38,
  activeCameraPreset: 'establishing',
  transform: { position: { x: 0, y: 0, z: 0 }, rotationYDeg: 0, scale: 1 },
  locomotionConfig: {
    walkSpeed: 1.5,
    runSpeed: 3.6,
    blendDuration: 0.28,
    turnSpeedDeg: 320,
    autoRotate: true,
  },
  roleMap: { idle: 'Idle', walk: 'Walk', run: 'Run' },
  scriptRawJson: formatScenesJson(DEFAULT_SCENE_SCRIPTS),
  playbackSpeed: 1,
  loop: true,
  qualityPreset: 'auto',
};

test('project serializer round-trips valid project JSON cleanly', () => {
  const json = serializeProject(SAMPLE_PROJECT);
  const parsed = parseProjectJson(json);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.project?.name, 'Stage Demo Cut');
  assert.equal(parsed.project?.cameraFov, 38);
  assert.equal(parsed.project?.qualityPreset, 'auto');
});

test('parseProjectJson rejects invalid JSON, missing name, or corrupt script', () => {
  assert.equal(parseProjectJson('{broken').ok, false);
  assert.equal(parseProjectJson(JSON.stringify({ scriptRawJson: '{}' })).ok, false);
  assert.equal(
    parseProjectJson(JSON.stringify({ name: 'Bad Script', scriptRawJson: '{invalid' })).ok,
    false
  );
});

test('computeQualitySettings tunes DPR and shadows for software WebGL, mobile, and desktop', () => {
  assert.deepEqual(
    computeQualitySettings('high', { isSoftwareGl: true, isCoarsePointer: false, devicePixelRatio: 2 }),
    { pixelRatioCap: 1, shadowsAllowed: false }
  );
  assert.deepEqual(
    computeQualitySettings('performance', { isSoftwareGl: false, isCoarsePointer: false, devicePixelRatio: 2 }),
    { pixelRatioCap: 1, shadowsAllowed: false }
  );
  assert.deepEqual(
    computeQualitySettings('balanced', { isSoftwareGl: false, isCoarsePointer: false, devicePixelRatio: 2 }),
    { pixelRatioCap: 1.5, shadowsAllowed: true }
  );
  assert.deepEqual(
    computeQualitySettings('auto', { isSoftwareGl: false, isCoarsePointer: true, devicePixelRatio: 3 }),
    { pixelRatioCap: 1.35, shadowsAllowed: true }
  );
  assert.deepEqual(
    computeQualitySettings('auto', { isSoftwareGl: false, isCoarsePointer: false, devicePixelRatio: 2 }),
    { pixelRatioCap: 2, shadowsAllowed: true }
  );
});

test('slugifyProjectFilename produces clean .cinematic.json names', () => {
  assert.equal(slugifyProjectFilename('My Film Scene 01!'), 'my-film-scene-01.cinematic.json');
  assert.equal(slugifyProjectFilename('   '), 'cinematic-project.cinematic.json');
});
