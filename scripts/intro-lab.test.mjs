import test from 'node:test';
import assert from 'node:assert/strict';
import {introScenario} from '../web/intro-lab.js';

test('tutorial amplifies its preview while preserving the game simulation model',()=>{
  const neutral=introScenario('earnings',50);
  const stronger=introScenario('earnings',90);
  assert.equal(neutral.current.mu,neutral.baseline.mu);
  assert.equal(neutral.current.sigma,neutral.baseline.sigma);
  assert.equal(neutral.changed.median,neutral.base.median);
  assert.ok(stronger.current.mu>neutral.current.mu);
  assert.ok(stronger.current.sigma>neutral.current.sigma);
  assert.ok(stronger.changed.median>neutral.changed.median);
  assert.equal(stronger.base.median,neutral.base.median);
  const weaker=introScenario('earnings',0),full=introScenario('earnings',100);
  assert.ok(weaker.changed.median>=101.5&&weaker.changed.median<=102.5);
  assert.ok(full.changed.median>=107.5&&full.changed.median<=108.5);
});
