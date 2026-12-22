import test from 'node:test';
import assert from 'node:assert/strict';
import { MasterTimeline } from './Timeline';

test('MasterTimeline plays, loops, seeks, and respects playback speed', () => {
  const tl = new MasterTimeline();
  tl.setDuration(4);
  tl.setLoop(true);
  tl.setSpeed(2);

  tl.play();
  assert.equal(tl.isPlaying, true);

  tl.tick(0.25); // +0.5s at 2x speed
  assert.ok(Math.abs(tl.currentTime - 0.5) < 1e-6);

  tl.seek(3.8);
  tl.tick(0.2); // +0.4s -> wraps to 0.2s
  assert.ok(Math.abs(tl.currentTime - 0.2) < 1e-6);

  tl.stop();
  assert.equal(tl.isPlaying, false);
  assert.equal(tl.currentTime, 0);
});

test('MasterTimeline stops at end when loop is disabled', () => {
  const tl = new MasterTimeline();
  tl.setDuration(2);
  tl.setLoop(false);
  tl.play();

  tl.seek(1.9);
  tl.tick(0.2);
  assert.equal(tl.currentTime, 2);
  assert.equal(tl.isPlaying, false);
});
