import test from 'node:test';
import assert from 'node:assert/strict';
import { competitionResultPresentation } from '../src/lib/competition-results.ts';

test('competition result states the rank, unit, outcome, and plain-language summary', () => {
  const result = competitionResultPresentation({ display_name: 'Mina', score: 12, placement: 1, is_self: true, winner: true }, 'minutes', true, 'en-US');
  assert.deepEqual(result, {
    rank: '1st place', outcome: 'Winner', score: '12 active minutes',
    summary: 'Mina (you) finished in 1st place with 12 active minutes.',
  });
});

test('live workout standings are labeled as current, with explicit workout units', () => {
  const result = competitionResultPresentation({ display_name: 'Sam', score: 3, placement: 2, is_self: false, winner: false }, 'workouts', false, 'en-US');
  assert.equal(result.rank, '2nd place');
  assert.equal(result.outcome, 'Current standing');
  assert.equal(result.score, '3 completed workouts');
  assert.equal(result.summary, 'Sam is currently in 2nd place with 3 completed workouts.');
});
