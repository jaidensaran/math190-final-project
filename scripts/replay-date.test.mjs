import test from 'node:test';
import assert from 'node:assert/strict';
import {isReplayDate,previousReplaySession} from '../web/replay-date.js';

test('typed replay date rejects malformed, impossible and future dates',()=>{
  assert.equal(isReplayDate('2026-02-29','2026-12-31'),false);
  assert.equal(isReplayDate('2024-02-29','2026-12-31'),true);
  assert.equal(isReplayDate('12/09/2026','2026-12-31'),false);
  assert.equal(isReplayDate('2027-01-01','2026-12-31'),false);
});

test('portfolio replay uses the last eligible trading session on or before a typed date',()=>{
  const dates=['2026-12-03','2026-12-04','2026-12-07'];
  assert.equal(previousReplaySession('2026-12-06',dates),'2026-12-04');
  assert.equal(previousReplaySession('2026-12-07',dates),'2026-12-07');
  assert.equal(previousReplaySession('2026-12-02',dates),null);
});
