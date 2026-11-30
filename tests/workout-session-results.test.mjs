import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorkoutResults, hasWorkoutProgress } from '../src/lib/workout-session-results.ts';

const weightExercise = {
  exercise_id: 'weight', name: 'Press', measurement_type: 'reps_weight', sets: 3,
  target_reps: 8, target_seconds: null, target_weight_kg: 20, target_distance_km: null,
};
const timedExercise = {
  exercise_id: 'distance', name: 'Run', measurement_type: 'time_distance', sets: 1,
  target_reps: null, target_seconds: 60, target_weight_kg: null, target_distance_km: 1,
};

test('workout completion records planned weight and never reads a workout weight entry', () => {
  const draft = { weight: { sets: '3', value: '8', extra: '99', timerStartedAt: null, timerElapsed: 0 } };
  const result = buildWorkoutResults([weightExercise], draft);
  assert.equal(result.invalidExerciseId, null);
  assert.deepEqual(result.results, [{ exercise_id: 'weight', sets_completed: 3, reps_completed: 8, weight_kg: 20 }]);
});

test('workout weight remains absent when no weight was planned', () => {
  const exercise = { ...weightExercise, target_weight_kg: null };
  const result = buildWorkoutResults([exercise], { weight: { sets: '3', value: '8', extra: '', timerStartedAt: null, timerElapsed: 0 } });
  assert.equal('weight_kg' in result.results[0], false);
});

test('distance remains a workout result and old weight-only draft data is not progress', () => {
  const result = buildWorkoutResults([timedExercise], {
    distance: { sets: '1', value: '300', extra: '2.5', timerStartedAt: null, timerElapsed: 0 },
  });
  assert.deepEqual(result.results[0], { exercise_id: 'distance', sets_completed: 1, duration_seconds: 300, distance_km: 2.5 });
  assert.equal(hasWorkoutProgress([weightExercise], {
    weight: { sets: '', value: '', extra: '99', timerStartedAt: null, timerElapsed: 0 },
  }), false);
});
