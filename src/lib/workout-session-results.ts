import type { ExerciseResult, SessionExercise } from './bloom';

export type WorkoutDraftEntry = {
  sets: string;
  value: string;
  extra: string;
  timerStartedAt: number | null;
  timerElapsed: number;
};
export type WorkoutDraft = Record<string, WorkoutDraftEntry>;

const emptyEntry = (): WorkoutDraftEntry => ({ sets: '', value: '', extra: '', timerStartedAt: null, timerElapsed: 0 });
const timed = (exercise: SessionExercise) => exercise.measurement_type === 'time_only' || exercise.measurement_type === 'time_distance';

function entryHasValue(exercise: SessionExercise, entry: WorkoutDraftEntry) {
  return Boolean(entry.sets.trim() || entry.value.trim()
    || (exercise.measurement_type === 'time_distance' && entry.extra.trim())
    || entry.timerStartedAt !== null);
}

export function hasWorkoutProgress(exercises: SessionExercise[], draft: WorkoutDraft) {
  return exercises.some((exercise) => entryHasValue(exercise, draft[exercise.exercise_id] ?? emptyEntry()));
}

export function buildWorkoutResults(exercises: SessionExercise[], draft: WorkoutDraft, now = Date.now()): {
  results: ExerciseResult[];
  invalidExerciseId: string | null;
} {
  const results: ExerciseResult[] = [];
  for (const exercise of exercises) {
    const entry = draft[exercise.exercise_id] ?? emptyEntry();
    if (!entryHasValue(exercise, entry)) continue;
    const sets = Number(entry.sets);
    const value = entry.timerStartedAt !== null
      ? entry.timerElapsed + Math.max(0, Math.floor((now - entry.timerStartedAt) / 1000))
      : Number(entry.value);
    const distance = exercise.measurement_type === 'time_distance' && entry.extra.trim() !== ''
      ? Number(entry.extra) : undefined;
    if (!Number.isSafeInteger(sets) || sets < 1 || sets > 20
      || !Number.isSafeInteger(value) || value < 1 || value > (timed(exercise) ? 86400 : 1000)
      || (distance !== undefined && (!Number.isFinite(distance) || distance <= 0 || distance > 1000))) {
      return { results: [], invalidExerciseId: exercise.exercise_id };
    }
    results.push({
      exercise_id: exercise.exercise_id,
      sets_completed: sets,
      ...(timed(exercise) ? { duration_seconds: value } : { reps_completed: value }),
      ...(exercise.measurement_type === 'reps_weight' && exercise.target_weight_kg !== null
        ? { weight_kg: exercise.target_weight_kg } : {}),
      ...(distance !== undefined ? { distance_km: distance } : {}),
    });
  }
  return { results, invalidExerciseId: null };
}
