import { getAppLocale } from '../../lib/locale-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, StyleSheet, View } from 'react-native';
import { Body, Button, ErrorText, Heading, Label, LocalizedText as Text, LocalizedTextInput as TextInput, Panel, Screen, sharedStyles } from '../../components/bloom-ui';
import { BloomOverlay } from '../../components/route-overlay';
import { returnToPrevious } from '../../lib/app-navigation';
import { useAuth } from '../../lib/auth';
import { cancelWorkout, completeWorkout, loadWorkout, setWorkoutTimer, type SessionExercise, type WorkoutSession } from '../../lib/bloom';
import { useBloom } from '../../lib/bloom-context';
import { flushOfflineActivitiesForProfile, queueOfflineActivityForProfile } from '../../lib/offline-sync-service';
import { isTransientNetworkError } from '../../lib/offline-activity-queue';
import { useBloomTheme } from '../../lib/theme-context';
import { buildWorkoutResults, hasWorkoutProgress } from '../../lib/workout-session-results';

type Entry = { sets: string; value: string; extra: string; timerStartedAt: number | null; timerElapsed: number };
type Draft = Record<string, Entry>;
const emptyEntry = (): Entry => ({ sets: '', value: '', extra: '', timerStartedAt: null, timerElapsed: 0 });
const timed = (exercise: SessionExercise) => exercise.measurement_type === 'time_only' || exercise.measurement_type === 'time_distance';

function readDraft(raw: string | null, exercises: SessionExercise[]): Draft {
  let saved: Record<string, Partial<Entry>> = {};
  try { if (raw) saved = JSON.parse(raw) as Record<string, Partial<Entry>>; } catch { /* Ignore an unreadable local draft. */ }
  return Object.fromEntries(exercises.map((exercise) => {
    const item = saved?.[exercise.exercise_id];
    return [exercise.exercise_id, {
      sets: typeof item?.sets === 'string' ? item.sets : '',
      value: typeof item?.value === 'string' ? item.value : '',
      extra: typeof item?.extra === 'string' ? item.extra : '',
      timerStartedAt: typeof item?.timerStartedAt === 'number' && Number.isFinite(item.timerStartedAt) ? item.timerStartedAt : null,
      timerElapsed: typeof item?.timerElapsed === 'number' && Number.isFinite(item.timerElapsed) ? Math.max(0, item.timerElapsed) : 0,
    }];
  }));
}

export default function WorkoutSessionScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { profileId } = useAuth();
  const { refresh } = useBloom();
  const { theme } = useBloomTheme();
  const focused = useIsFocused();
  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [draftReady, setDraftReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [persistenceFailed, setPersistenceFailed] = useState(false);
  const [queuedOffline, setQueuedOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [instructions, setInstructions] = useState<SessionExercise | null>(null);
  const [now, setNow] = useState(0);
  const writes = useRef<Promise<void>>(Promise.resolve());
  const clearing = useRef(false);
  const draftKey = id ? `bloom-workout-draft:${id}` : '';

  const load = useCallback(async () => {
    if (!id) { setError('Workout session not found.'); setLoading(false); return; }
    clearing.current = false;
    setLoading(true); setError(null); setDraftReady(false);
    setPersistenceFailed(false);
    try {
      const data = await loadWorkout(id);
      setSession(data); setNow(Date.now());
      if (data.status === 'in_progress') {
        let raw: string | null = null;
        try { raw = await AsyncStorage.getItem(`bloom-workout-draft:${id}`); }
        catch { setDraftError('Progress could not be restored on this device.'); }
        setDraft(readDraft(raw, data.plan_snapshot));
        setDraftReady(true);
      }
    } catch { setError('Could not load this workout. Check your connection and try again.'); }
    finally { setLoading(false); }
  }, [id]);

  useEffect(() => {
    if (profileId) void flushOfflineActivitiesForProfile(profileId).catch(() => undefined);
  }, [profileId]);
  // Loading a session synchronizes the screen with the server and local draft.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!draftReady || !draftKey || clearing.current || session?.status !== 'in_progress') return;
    const serialized = JSON.stringify(draft);
    writes.current = writes.current.catch(() => {}).then(() => AsyncStorage.setItem(draftKey, serialized)).then(() => {
      setPersistenceFailed(false);
      setDraftError((current) => current === 'Progress could not be saved on this device.' ? null : current);
    }).catch(() => {
      setPersistenceFailed(true);
      setDraftError('Progress could not be saved on this device.');
    });
  }, [draft, draftKey, draftReady, session?.status]);

  const timerRunning = Boolean(session?.timer_started_at) || Object.values(draft).some((entry) => entry.timerStartedAt !== null);
  useEffect(() => {
    if (!timerRunning) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [timerRunning]);

  function update(exerciseId: string, field: 'sets' | 'value' | 'extra', value: string) {
    setDraft((current) => ({ ...current, [exerciseId]: { ...(current[exerciseId] ?? emptyEntry()), [field]: value } }));
  }

  const handleBack = useCallback(async () => {
    if (saving) return;
    await writes.current.catch(() => undefined);
    if (session?.status === 'in_progress' && hasWorkoutProgress(session.plan_snapshot, draft) && persistenceFailed) {
      setConfirmLeave(true);
      return;
    }
    setConfirmLeave(false);
    returnToPrevious('/workouts');
  }, [draft, persistenceFailed, saving, session]);

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      void handleBack();
      return true;
    });
    return () => subscription.remove();
  }, [handleBack]));

  function toggleTimer(exerciseId: string) {
    const timestamp = Date.now();
    setNow(timestamp);
    setDraft((current) => {
      const entry = current[exerciseId] ?? emptyEntry();
      if (entry.timerStartedAt !== null) {
        const seconds = entry.timerElapsed + Math.max(0, Math.floor((timestamp - entry.timerStartedAt) / 1000));
        return { ...current, [exerciseId]: { ...entry, value: String(seconds), timerElapsed: seconds, timerStartedAt: null } };
      }
      const initial = Number(entry.value);
      return { ...current, [exerciseId]: { ...entry, timerElapsed: Number.isFinite(initial) && initial > 0 ? Math.floor(initial) : 0, timerStartedAt: timestamp } };
    });
  }
  async function clearDraft() {
    clearing.current = true;
    await writes.current.catch(() => {});
    try { await AsyncStorage.removeItem(draftKey); } catch { /* The server result is already saved. */ }
  }

  async function toggleWorkoutTimer() {
    if (!id || !session) return;
    setSaving(true); setError(null);
    try {
      await setWorkoutTimer(id, !session.timer_started_at);
      setSession(await loadWorkout(id));
      setNow(Date.now());
    } catch {
      // The request may have succeeded even if its response was lost.
      try { setSession(await loadWorkout(id)); setNow(Date.now()); } catch { /* Preserve the displayed state until retry. */ }
      setError('Could not update the workout timer. Check your connection and try again.');
    } finally { setSaving(false); }
  }

  async function finish() {
    if (!session || !id) return;
    const { results, invalidExerciseId } = buildWorkoutResults(session.plan_snapshot, draft, Date.now());
    if (invalidExerciseId) {
      const invalidExercise = session.plan_snapshot.find((exercise) => exercise.exercise_id === invalidExerciseId);
      setError(`Check the completed values for ${invalidExercise?.name ?? 'this exercise'}.`);
      return;
    }
    if (results.length === 0) { setError('Log at least one exercise before finishing.'); return; }
    setSaving(true); setError(null);
    try {
      await completeWorkout(id, results);
      const completed = await loadWorkout(id);
      setDraftReady(false);
      await clearDraft();
      setSession(completed);
      await refresh();
    } catch (cause) {
      if (profileId && isTransientNetworkError(cause)) {
        try {
          const activeSeconds = Number(session.active_duration_seconds ?? 0)
            + (session.timer_started_at ? Math.max(0, Math.floor((Date.now() - Date.parse(session.timer_started_at)) / 1000)) : 0);
          const fallbackDuration = Math.max(1, activeSeconds || Math.floor((Date.now() - Date.parse(session.started_at)) / 1000));
          await queueOfflineActivityForProfile(profileId, {
            kind: 'exercise_session',
            planId: session.plan_id,
            title: 'Workout session',
            startedAt: session.started_at,
            completedAt: new Date().toISOString(),
            durationSeconds: Math.min(43200, fallbackDuration),
            results,
          }, session.id);
          setDraftReady(false);
          await clearDraft();
          setQueuedOffline(true);
          return;
        } catch { /* Fall through to retry message if local persistence failed. */ }
      }
      setError('Could not save the workout. Your entries are still on this screen; try again.');
    }
    finally { setSaving(false); }
  }

  async function cancel() {
    if (!id) return;
    setSaving(true); setError(null);
    try { await cancelWorkout(id); setDraftReady(false); await clearDraft(); setConfirmCancel(false); await refresh(); router.replace('/workouts'); }
    catch { setError('Could not cancel the workout. Please try again.'); }
    finally { setSaving(false); }
  }

  const active = !queuedOffline && session?.status === 'in_progress';
  const title = queuedOffline ? 'Workout saved on this device' : session?.status === 'completed' ? 'Workout saved' : 'Your workout';

  return <Screen safeAreaBottom header={<View style={styles.header}>
    <Button label="Back" variant="tertiary" disabled={saving || Boolean(active && loading)} onPress={() => { void handleBack(); }} />
    <View style={sharedStyles.grow}><Heading>{title}</Heading></View>
  </View>}>
    <Stack.Screen options={{ gestureEnabled: !saving && !(session?.status === 'in_progress' && persistenceFailed) }} />
    {loading && <ActivityIndicator color={theme.colors.action} />}
    {!loading && !session && <Panel><ErrorText>{error ?? 'Workout session not found.'}</ErrorText>
      <Button label="Try again" onPress={() => void load()} /></Panel>}
    {queuedOffline && <Panel><Label>Waiting to sync</Label>
      <Body>Your workout will sync as self-reported activity when you reconnect. It won’t unlock screen time while it’s pending.</Body></Panel>}
    {!queuedOffline && session?.status === 'completed' && <Panel><Body>{!session.credits_enabled_at_completion
      ? 'Screen-time credits were turned off for this workout.'
      : Number(session.credits_earned_minutes) > 0
        ? `You earned ${Number(session.credits_earned_minutes).toLocaleString(getAppLocale(), { maximumFractionDigits: 4 })} minutes of screen time.`
        : 'No screen-time credits were earned.'}</Body></Panel>}
    {session?.status === 'cancelled' && <Panel><Label>Workout cancelled</Label></Panel>}
    {active && <>
      <Panel>
        <View style={sharedStyles.row}>
          <View style={sharedStyles.grow}>
            <Label>Workout timer</Label>
            <Body>{session.active_duration_seconds === null ? 'Ready to start'
              : formatWorkoutTimer(Number(session.active_duration_seconds) + (session.timer_started_at
                ? Math.max(0, Math.floor((now - Date.parse(session.timer_started_at)) / 1000)) : 0))}</Body>
          </View>
          <Button label={session.timer_started_at ? 'Pause' : session.active_duration_seconds === null ? 'Start' : 'Resume'}
            accessibilityLabel={session.timer_started_at ? 'Pause workout timer' : session.active_duration_seconds === null ? 'Start workout timer' : 'Resume workout timer'}
            variant="secondary" onPress={() => void toggleWorkoutTimer()} disabled={saving} />
        </View>
      </Panel>
      {session.plan_snapshot.map((exercise) => {
        const entry = draft[exercise.exercise_id] ?? emptyEntry();
        const timedExercise = timed(exercise);
        const seconds = entry.timerElapsed + (entry.timerStartedAt === null ? 0 : Math.max(0, Math.floor((now - entry.timerStartedAt) / 1000)));
        const target = timedExercise ? exercise.target_seconds : exercise.target_reps;
        const inputsDisabled = saving || !draftReady;
        return <Panel key={exercise.exercise_id}>
          <View style={sharedStyles.row}>
            <View style={sharedStyles.grow}><Label>{exercise.name}</Label>
              <Body>Planned: {exercise.sets} × {timedExercise ? `${target} sec` : `${target} reps`}
                {exercise.target_weight_kg !== null ? ` · ${exercise.target_weight_kg} kg` : ''}
                {exercise.target_distance_km !== null ? ` · ${exercise.target_distance_km} km` : ''}</Body>
            </View>
            {(exercise.description || exercise.instructions?.length) ? <Button label="How to"
              accessibilityLabel={`How to do ${exercise.name}`} variant="tertiary" onPress={() => setInstructions(exercise)} /> : null}
          </View>
          <View style={styles.inputs}>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.colors.inkMuted }]}>Sets completed</Text>
              <TextInput accessibilityLabel={`${exercise.name} sets completed`} value={entry.sets}
                onChangeText={(value) => update(exercise.exercise_id, 'sets', value)} keyboardType="number-pad"
                editable={!inputsDisabled} style={[styles.input, { color: theme.colors.ink, backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} />
            </View>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.colors.inkMuted }]}>{timedExercise ? 'Seconds per set' : 'Reps per set'}</Text>
              <TextInput accessibilityLabel={`${exercise.name} ${timedExercise ? 'seconds' : 'repetitions'} completed`}
                value={entry.timerStartedAt !== null ? String(seconds) : entry.value}
                onChangeText={(value) => update(exercise.exercise_id, 'value', value)} keyboardType="number-pad"
                editable={!inputsDisabled && entry.timerStartedAt === null}
                style={[styles.input, { color: theme.colors.ink, backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} />
            </View>
          </View>
          {timedExercise && <Button label={entry.timerStartedAt === null ? 'Start exercise timer' : 'Pause exercise timer'}
            variant="secondary" onPress={() => toggleTimer(exercise.exercise_id)} disabled={inputsDisabled} />}
          {exercise.measurement_type === 'time_distance' &&
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.colors.inkMuted }]}>Distance in km (optional)</Text>
              <TextInput accessibilityLabel={`${exercise.name} distance`}
                value={entry.extra} onChangeText={(value) => update(exercise.exercise_id, 'extra', value)} keyboardType="decimal-pad"
                editable={!inputsDisabled} style={[styles.input, { color: theme.colors.ink, backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]} />
            </View>}
        </Panel>;
      })}
      {draftError && <ErrorText>{draftError}</ErrorText>}
      {error && !confirmCancel && <ErrorText>{error}</ErrorText>}
      <Button label="Finish workout" onPress={() => void finish()} busy={saving} disabled={!draftReady} />
      <Button label="Cancel workout" variant="tertiary" onPress={() => { setError(null); setConfirmCancel(true); }} disabled={saving} />
    </>}
    {instructions && <BloomOverlay visible={focused} title={instructions.name} onClose={() => setInstructions(null)}>
      {instructions.description && <Body>{instructions.description}</Body>}
      {instructions.instructions?.map((instruction, index) => <Body key={index}>{index + 1}. {instruction}</Body>)}
    </BloomOverlay>}
    {confirmCancel && <BloomOverlay visible={focused} title="Cancel this workout?" busy={saving} onClose={() => setConfirmCancel(false)}>
      <Body>Your workout entries will be discarded.</Body>
      {error && <ErrorText>{error}</ErrorText>}
      <Button label="Cancel workout" variant="destructive" onPress={() => void cancel()} busy={saving} />
      <Button label="Keep workout" variant="secondary" onPress={() => setConfirmCancel(false)} disabled={saving} />
    </BloomOverlay>}
    {confirmLeave && <BloomOverlay visible={focused} title="Leave without saving progress?" onClose={() => setConfirmLeave(false)}>
      <Body>Progress could not be saved on this device. Leaving now will discard the entries shown in this workout.</Body>
      <Button label="Leave and discard progress" variant="destructive" onPress={() => { setConfirmLeave(false); returnToPrevious('/workouts'); }} />
      <Button label="Keep workout" variant="secondary" onPress={() => setConfirmLeave(false)} />
    </BloomOverlay>}
  </Screen>;
}

function formatWorkoutTimer(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inputs: { flexDirection: 'row', gap: 12 },
  inputGroup: { flex: 1, gap: 6 },
  inputLabel: { fontSize: 12 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 16 },
});
