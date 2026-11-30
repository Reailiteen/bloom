import test from 'node:test';
import assert from 'node:assert/strict';
import { hasValidScheduledDays } from '../src/lib/workout-plan-validation.ts';

test('workout plans require at least one unique weekday from Monday through Sunday', () => {
  assert.equal(hasValidScheduledDays([1]), true);
  assert.equal(hasValidScheduledDays([1, 3, 7]), true);
  assert.equal(hasValidScheduledDays([]), false);
  assert.equal(hasValidScheduledDays([1, 1]), false);
  assert.equal(hasValidScheduledDays([0]), false);
  assert.equal(hasValidScheduledDays([8]), false);
  assert.equal(hasValidScheduledDays([1, 2, 3, 4, 5, 6, 7, 1]), false);
});
