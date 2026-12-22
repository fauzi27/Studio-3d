import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGroundOffsetY,
  computeNormalizationScale,
  getFileExtension,
  validateModelFile,
  validateModelUrl,
} from './assetUtils';

test('getFileExtension parses lowercase extension cleanly with query params', () => {
  assert.equal(getFileExtension('Hero.GLB'), '.glb');
  assert.equal(getFileExtension('https://cdn.example.com/scene.gltf?v=2#top'), '.gltf');
  assert.equal(getFileExtension('noext'), '');
});

test('validateModelFile accepts valid GLB/GLTF and rejects invalid formats or empty files', () => {
  assert.equal(validateModelFile('character.glb', 1024).valid, true);
  assert.equal(validateModelFile('env.gltf', 512).valid, true);

  const badExt = validateModelFile('model.obj', 1024);
  assert.equal(badExt.valid, false);
  assert.match(badExt.error || '', /Unsupported format/);

  const empty = validateModelFile('character.glb', 0);
  assert.equal(empty.valid, false);

  const large = validateModelFile('huge.glb', 90 * 1024 * 1024);
  assert.equal(large.valid, true);
  assert.ok(large.warning);
});

test('validateModelUrl validates protocol and format', () => {
  assert.equal(validateModelUrl('https://example.com/actor.glb').valid, true);
  assert.equal(validateModelUrl('http://localhost:8080/scene.gltf').valid, true);
  assert.equal(validateModelUrl('').valid, false);
  assert.equal(validateModelUrl('ftp://example.com/model.glb').valid, false);
  assert.equal(validateModelUrl('not-a-url').valid, false);
});

test('computeNormalizationScale keeps normal human-scale assets intact and rescales extreme units', () => {
  assert.equal(computeNormalizationScale({ x: 0.6, y: 1.8, z: 0.5 }, 1.8), 1);
  // Centimeter export (180 units tall) scales down to 1.8m
  const cmScale = computeNormalizationScale({ x: 60, y: 180, z: 50 }, 1.8);
  assert.ok(Math.abs(cmScale - 0.01) < 1e-6);
  // Ground offset pulls negative or floating minY flush to 0
  assert.equal(computeGroundOffsetY(-0.25, 0), 0.25);
  assert.equal(computeGroundOffsetY(1.2, 0), -1.2);
});
