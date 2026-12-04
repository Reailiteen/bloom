import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, BackHandler, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Body, Button, ErrorText, Eyebrow, Heading, Label, LocalizedText as Text, LocalizedTextInput as TextInput, Panel, Screen, sharedStyles, useIsDesktopColumns, useIsDesktopLayout, useReduceMotionPreference } from '../../components/bloom-ui';
import { ExerciseArtwork } from '../../components/exercise-artwork';
import { createPlan, createPlanForUser, loadCatalog, loadWorkoutPlan, SCHEDULE_DAYS, updatePlan, updatePlanForUser, type Exercise } from '../../lib/bloom';
import { useBloom } from '../../lib/bloom-context';
import { useBloomTheme } from '../../lib/theme-context';
import { returnToPrevious } from '../../lib/app-navigation';
import { translateText, useLocale } from '../../lib/locale-context';
import { useAuth } from '../../lib/auth';
import { hasValidScheduledDays } from '../../lib/workout-plan-validation';

type Selection = { exercise: Exercise; sets: string; target: string; extra: string };
type Step = 1 | 2;
type ExerciseTypeFilter = 'all' | 'reps' | 'timed';
type ExerciseSort = 'name' | 'muscle';
type WorkoutPlanDraft = {
  version: 1;
  title: string;
  scheduledDays: number[];
  selected: { exerciseId: string; sets: string; target: string; extra: string }[];
  baseRevision?: number | null;
  createSignature?: string;
  createRequestId?: string;
};

function parseWorkoutPlanDraft(value: string | null): WorkoutPlanDraft | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || !('version' in parsed) || parsed.version !== 1
      || !('title' in parsed) || typeof parsed.title !== 'string'
      || !('scheduledDays' in parsed) || !Array.isArray(parsed.scheduledDays)
      || !('selected' in parsed) || !Array.isArray(parsed.selected)) return null;
    const scheduledDays = parsed.scheduledDays.filter((day): day is number => Number.isInteger(day) && day >= 1 && day <= 7);
    const selected = parsed.selected.flatMap((item) => {
      if (!item || typeof item !== 'object' || !('exerciseId' in item) || typeof item.exerciseId !== 'string'
        || !('sets' in item) || typeof item.sets !== 'string'
        || !('target' in item) || typeof item.target !== 'string'
        || !('extra' in item) || typeof item.extra !== 'string') return [];
      return [{ exerciseId: item.exerciseId, sets: item.sets, target: item.target, extra: item.extra }];
    });
    const baseRevision = 'baseRevision' in parsed && (typeof parsed.baseRevision === 'number' || parsed.baseRevision === null)
      ? parsed.baseRevision : undefined;
    const createSignature = 'createSignature' in parsed && typeof parsed.createSignature === 'string' ? parsed.createSignature : undefined;
    const createRequestId = 'createRequestId' in parsed && typeof parsed.createRequestId === 'string' ? parsed.createRequestId : undefined;
    return { version: 1, title: parsed.title.slice(0, 100), scheduledDays, selected, baseRevision, createSignature, createRequestId };
  } catch {
    return null;
  }
}

function isTimed(exercise: Exercise) {
  return exercise.measurement_type === 'time_only' || exercise.measurement_type === 'time_distance';
}

function initialSelection(exercise: Exercise): Selection {
  const timed = isTimed(exercise);
  return { exercise, sets: timed ? '1' : '3', target: timed ? '60' : '10', extra: '' };
}

export default function NewPlanScreen() {
  const { childId, exerciseId, planId } = useLocalSearchParams<{ childId?: string; exerciseId?: string; planId?: string }>();
  const { profileId } = useAuth();
  const { refresh } = useBloom();
  const { theme } = useBloomTheme();
  const { language, isRTL } = useLocale();
  const desktop = useIsDesktopLayout();
  const desktopColumns = useIsDesktopColumns();
  const reduceMotion = useReduceMotionPreference();
  const draftOwner = childId ?? profileId;
  const draftKey = draftOwner ? `bloom.workout-plan-draft.v1:${draftOwner}:${planId ? `plan-${planId}` : `new-${exerciseId ?? 'empty'}`}` : null;
  const exerciseColors = theme.modules.exercise;
  const [step, setStep] = useState<Step>(1);
  const [title, setTitle] = useState('');
  const [query, setQuery] = useState('');
  const [catalog, setCatalog] = useState<Exercise[]>([]);
  const [selected, setSelected] = useState<Selection[]>([]);
  const [scheduledDays, setScheduledDays] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dayError, setDayError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<ExerciseTypeFilter>('all');
  const [muscleFilter, setMuscleFilter] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<ExerciseSort>('name');
  const [infoExercise, setInfoExercise] = useState<Exercise | null>(null);
  const [loadedDraftKey, setLoadedDraftKey] = useState<string | null>(null);
  const [planRevision, setPlanRevision] = useState<number | null>(null);
  const pendingCreate = useRef<{ signature: string; requestId: string } | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([
      loadCatalog(childId),
      planId ? loadWorkoutPlan(planId) : Promise.resolve(null),
      draftKey ? AsyncStorage.getItem(draftKey).catch(() => null) : Promise.resolve(null),
    ]).then(([items, plan, rawDraft]) => {
      if (!active) return;
      setCatalog(items);
      const draft = parseWorkoutPlanDraft(rawDraft);
      if (plan) setPlanRevision(plan.revision);
      if (draft?.createSignature && draft.createRequestId) pendingCreate.current = { signature: draft.createSignature, requestId: draft.createRequestId };
      const draftMatchesPlan = !planId || (plan !== null && draft?.baseRevision === plan.revision);
      if (draft && draftMatchesPlan) {
        setTitle(draft.title);
        setScheduledDays(draft.scheduledDays);
        setSelected(draft.selected.flatMap((item) => {
          const exercise = items.find((candidate) => candidate.id === item.exerciseId);
          return exercise ? [{ exercise, sets: item.sets, target: item.target, extra: item.extra }] : [];
        }));
      } else if (plan) {
        if (draft) setError('This workout plan changed on another device. The latest plan is loaded; review it before saving again.');
        setTitle(plan.title);
        setScheduledDays(plan.scheduled_days ?? []);
        setSelected([...plan.bloom_plan_exercises].sort((a, b) => a.position - b.position).flatMap((item) => {
          const exercise = items.find((candidate) => candidate.id === item.exercise?.id);
          if (!exercise) return [];
          return [{ exercise, sets: String(item.sets), target: String(item.target_reps ?? item.target_seconds ?? 1), extra: String(item.target_weight_kg ?? item.target_distance_km ?? '') }];
        }));
      } else if (exerciseId) {
        const exercise = items.find((item) => item.id === exerciseId);
        if (exercise) setSelected([initialSelection(exercise)]);
      }
      setLoadedDraftKey(draftKey);
    })
      .catch(() => { if (active) setError('Could not load the exercise library. Check your connection and try again.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [childId, draftKey, exerciseId, planId]);

  useEffect(() => {
    if (!draftKey || loadedDraftKey !== draftKey || loading) return;
    const draft: WorkoutPlanDraft = {
      version: 1,
      title,
      scheduledDays,
      selected: selected.map(({ exercise, sets, target, extra }) => ({ exerciseId: exercise.id, sets, target, extra })),
      baseRevision: planId ? planRevision : null,
      createSignature: pendingCreate.current?.signature,
      createRequestId: pendingCreate.current?.requestId,
    };
    void AsyncStorage.setItem(draftKey, JSON.stringify(draft)).catch(() => undefined);
  }, [draftKey, loadedDraftKey, loading, planId, planRevision, scheduledDays, selected, title]);

  const muscleGroups = useMemo(() => [...new Set(catalog.map((exercise) => exercise.muscle_group?.trim()).filter((group): group is string => Boolean(group)))].sort((a, b) => a.localeCompare(b)), [catalog]);
  const matching = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return catalog.filter((exercise) => {
      if (typeFilter === 'timed' && !isTimed(exercise)) return false;
      if (typeFilter === 'reps' && isTimed(exercise)) return false;
      if (muscleFilter && exercise.muscle_group?.trim() !== muscleFilter) return false;
      return !term || [exercise.name, exercise.description ?? '', exercise.muscle_group ?? '']
        .some((value) => value.toLocaleLowerCase().includes(term));
    }).sort((a, b) => sortBy === 'muscle'
      ? (a.muscle_group ?? '').localeCompare(b.muscle_group ?? '') || a.name.localeCompare(b.name)
      : a.name.localeCompare(b.name));
  }, [catalog, muscleFilter, query, sortBy, typeFilter]);

  const activeFilterCount = Number(typeFilter !== 'all') + Number(muscleFilter !== null);

  function toggle(exercise: Exercise) {
    const alreadySelected = selected.some((item) => item.exercise.id === exercise.id);
    if (!alreadySelected && selected.length >= 50) {
      setError('A plan can contain up to 50 exercises.');
      return;
    }
    setError(null);
    setSelected((current) => {
      if (current.some((item) => item.exercise.id === exercise.id)) {
        return current.filter((item) => item.exercise.id !== exercise.id);
      }
      return [...current, initialSelection(exercise)];
    });
  }

  function update(id: string, field: 'sets' | 'target' | 'extra', value: string) {
    setSelected((current) => current.map((item) => item.exercise.id === id ? { ...item, [field]: value } : item));
  }

  function toggleDay(day: number) {
    setScheduledDays((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day]);
    setDayError(null);
  }

  function continueToExercises() {
    if (!title.trim() || title.trim().length > 100) { setError('Enter a plan name of up to 100 characters.'); return; }
    if (!hasValidScheduledDays(scheduledDays)) { setDayError('Choose at least one training day before continuing.'); return; }
    setError(null);
    setDayError(null);
    setStep(2);
  }

  const previousStep = useCallback(() => {
    setError(null);
    setStep(1);
  }, []);

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android' || (step !== 2 && !saving)) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!saving) previousStep();
      return true;
    });
    return () => subscription.remove();
  }, [previousStep, saving, step]));

  function goBack() {
    if (step === 2) previousStep();
    else returnToPrevious(childId ? '/family' : '/workouts');
  }

  async function save() {
    if (!title.trim() || title.trim().length > 100) { setError('Enter a plan name of up to 100 characters.'); setStep(1); return; }
    if (!hasValidScheduledDays(scheduledDays)) { setDayError('Choose at least one training day before saving.'); setStep(1); return; }
    if (selected.length === 0) { setError('Choose at least one exercise.'); return; }
    const entries = selected.map((item) => ({ exercise_id: item.exercise.id, sets: Number(item.sets), target: Number(item.target), timed: isTimed(item.exercise), measurement: item.exercise.measurement_type, extra: item.extra.trim() === '' ? undefined : Number(item.extra) }));
    if (entries.some((item) => !Number.isSafeInteger(item.sets) || item.sets < 1 || item.sets > 20 || !Number.isSafeInteger(item.target) || item.target < 1 || item.target > (item.timed ? 86400 : 1000) || (item.extra !== undefined && (!Number.isFinite(item.extra) || item.extra > 1000 || item.extra < 0 || (item.measurement === 'time_distance' && item.extra === 0))))) {
      setError('Use 1–20 sets and a positive target for each exercise.'); return;
    }
    setSaving(true); setError(null);
    try {
      const exercises = entries.map(({ exercise_id, sets, target, measurement, extra }) => ({ exercise_id, sets, target, ...(measurement === 'reps_weight' && extra !== undefined ? { weight_kg: extra } : {}), ...(measurement === 'time_distance' && extra !== undefined ? { distance_km: extra } : {}) }));
      if (planId) {
        if (planRevision === null) throw new Error('Could not confirm the current plan version. Reopen it and try again.');
        if (childId) await updatePlanForUser(childId, planId, planRevision, title, exercises, scheduledDays);
        else await updatePlan(planId, planRevision, title, exercises, scheduledDays);
        if (draftKey) await AsyncStorage.removeItem(draftKey).catch(() => undefined);
        if (childId) returnToPrevious('/family');
        else { await refresh(); router.replace('/workouts'); }
      } else if (childId) {
        const signature = JSON.stringify({ target: childId, title: title.trim(), exercises, scheduledDays });
        if (pendingCreate.current?.signature !== signature) pendingCreate.current = { signature, requestId: randomUUID() };
        const requestId = pendingCreate.current.requestId;
        if (draftKey) await AsyncStorage.setItem(draftKey, JSON.stringify({ version: 1, title, scheduledDays,
          selected: selected.map(({ exercise, sets, target, extra }) => ({ exerciseId: exercise.id, sets, target, extra })),
          baseRevision: null, createSignature: signature, createRequestId: requestId } satisfies WorkoutPlanDraft));
        await createPlanForUser(childId, title, exercises, scheduledDays, requestId);
        pendingCreate.current = null;
        if (draftKey) await AsyncStorage.removeItem(draftKey).catch(() => undefined);
        returnToPrevious('/family');
      } else {
        const signature = JSON.stringify({ target: profileId, title: title.trim(), exercises, scheduledDays });
        if (pendingCreate.current?.signature !== signature) pendingCreate.current = { signature, requestId: randomUUID() };
        const requestId = pendingCreate.current.requestId;
        if (draftKey) await AsyncStorage.setItem(draftKey, JSON.stringify({ version: 1, title, scheduledDays,
          selected: selected.map(({ exercise, sets, target, extra }) => ({ exerciseId: exercise.id, sets, target, extra })),
          baseRevision: null, createSignature: signature, createRequestId: requestId } satisfies WorkoutPlanDraft));
        await createPlan(title, exercises, scheduledDays, requestId);
        pendingCreate.current = null;
        if (draftKey) await AsyncStorage.removeItem(draftKey).catch(() => undefined);
        await refresh();
        router.replace('/workouts');
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : typeof cause === 'object' && cause !== null && 'message' in cause
        ? String((cause as { message?: unknown }).message ?? '') : '';
      setError(/changed on another device/i.test(message)
        ? 'This plan changed on another device. Your current edits are saved locally; reopen the plan to load the latest version before applying them again.'
        : message || 'Could not save your plan. Check your connection and try again.');
    }
    finally { setSaving(false); }
  }

  function clearFilters() {
    setTypeFilter('all');
    setMuscleFilter(null);
    setSortBy('name');
  }

  function renderSelectedPlan() {
    return <View style={styles.selectedList}>
      <View style={sharedStyles.row}>
        <View style={sharedStyles.grow}><Eyebrow>Your workout</Eyebrow><Label>{selected.length} {selected.length === 1 ? 'exercise' : 'exercises'}</Label></View>
      </View>
      {selected.length > 0 ? selected.map(({ exercise, sets, target, extra }, index) => <View key={exercise.id} style={[styles.exerciseConfig, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
        <View style={styles.exerciseHeading}>
          <ExerciseArtwork exercise={exercise} size="small" />
          <View style={sharedStyles.grow}>
            <Eyebrow>Exercise {index + 1}</Eyebrow>
            <Label>{exercise.name}</Label>
            <Body>{exercise.muscle_group || (isTimed(exercise) ? 'Timed exercise' : 'Repetition exercise')}</Body>
          </View>
          <View style={styles.iconActions}>
            <Pressable accessibilityRole="button" accessibilityLabel={`More information about ${exercise.name}`} accessibilityHint="Opens the exercise image and instructions."
              onPress={() => setInfoExercise(exercise)} style={({ pressed }) => [styles.infoButton, { backgroundColor: exerciseColors.surface }, pressed && styles.pressed]}>
              <MaterialIcons name="help-outline" size={21} color={exerciseColors.deep} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${exercise.name}`} onPress={() => toggle(exercise)}
              style={({ pressed }) => [styles.removeButton, { backgroundColor: theme.colors.surfaceSoft }, pressed && styles.pressed]}>
              <MaterialIcons name="close" size={20} color={theme.colors.inkMuted} />
            </Pressable>
          </View>
        </View>

        <View style={[styles.prescription, { backgroundColor: exerciseColors.surface }]}>
          <View style={styles.prescriptionHeading}>
            <Text style={[styles.prescriptionTitle, { color: exerciseColors.deep }]}>Set your target</Text>
            <Text style={[styles.prescriptionHint, { color: theme.colors.inkMuted }]}>Adjust each movement to your routine</Text>
          </View>
          <View style={styles.stepperRow}>
            <NumberStepper label="Sets" value={sets} onChange={(value) => update(exercise.id, 'sets', value)} unit="sets" min={1} max={20} step={1} decimals={0} />
            <NumberStepper label={isTimed(exercise) ? 'Duration' : 'Repetitions'} value={target} onChange={(value) => update(exercise.id, 'target', value)}
              unit={isTimed(exercise) ? 'sec' : 'reps'} min={1} max={isTimed(exercise) ? 86400 : 1000} step={isTimed(exercise) ? 5 : 1} decimals={0} />
          </View>
          {(exercise.measurement_type === 'reps_weight' || exercise.measurement_type === 'time_distance') && <NumberStepper
            label={exercise.measurement_type === 'reps_weight' ? 'Weight' : 'Distance'} value={extra} onChange={(value) => update(exercise.id, 'extra', value)}
            unit={exercise.measurement_type === 'reps_weight' ? 'kg' : 'km'} min={exercise.measurement_type === 'reps_weight' ? 0 : 0.1} max={1000} step={exercise.measurement_type === 'reps_weight' ? 2.5 : 0.1} decimals={1} optional />}
        </View>
      </View>) : <Panel><Label>No exercises in this plan yet</Label><Body>Choose a movement from the library to start shaping the workout.</Body></Panel>}
    </View>;
  }

  function renderCatalog() {
    return <Panel>
      <View style={sharedStyles.column}>
        <View><Eyebrow>Exercise library</Eyebrow><Label>Choose movements</Label></View>
        <TextInput accessibilityLabel="Search exercises" value={query} onChangeText={setQuery} placeholder="Search by name or muscle group"
          placeholderTextColor={theme.colors.inkMuted} autoCapitalize="none" style={[styles.searchInput, { borderColor: theme.colors.borderStrong, color: theme.colors.ink, backgroundColor: theme.colors.surface }]} />
        {loading && <ActivityIndicator color={exerciseColors.deep} />}
        {!loading && matching.length === 0 && <Body>No exercises match these filters. Adjust the search or filter options.</Body>}
        {matching.slice(0, 40).map((exercise) => {
          const added = selected.some((item) => item.exercise.id === exercise.id);
          return <Pressable key={exercise.id} accessibilityRole="checkbox" accessibilityLabel={`${added ? 'Remove' : 'Add'} ${exercise.name} ${added ? 'from' : 'to'} the workout`} accessibilityState={{ checked: added }} onPress={() => toggle(exercise)}
            style={[styles.catalogRow, { borderBottomColor: theme.colors.border, backgroundColor: added ? exerciseColors.surface : theme.colors.surface }]}>
            <ExerciseArtwork exercise={exercise} size="small" />
            <View style={sharedStyles.grow}>
              <Label>{exercise.name}</Label>
              <Body>{exercise.muscle_group || (isTimed(exercise) ? 'Timed exercise' : 'Repetition exercise')}</Body>
            </View>
            <View style={[styles.addMarker, { borderColor: added ? exerciseColors.deep : theme.colors.border, backgroundColor: added ? exerciseColors.deep : theme.colors.surface }]}>
              <MaterialIcons name={added ? 'check' : 'add'} size={19} color={added ? '#FFFFFF' : exerciseColors.deep} />
            </View>
          </Pressable>;
        })}
        {matching.length > 40 && <Body>Showing the first 40 results. Search or filter to narrow the list.</Body>}
      </View>
    </Panel>;
  }

  return <Screen safeAreaTop={false} header={<View style={styles.headerRow}>
    <Pressable accessibilityRole="button" accessibilityLabel={translateText(step === 2 ? 'Back to basic setup' : 'Back', language)}
      disabled={saving} hitSlop={6} onPress={goBack} style={({ pressed }) => [styles.backButton, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }, pressed && styles.pressed]}>
      <MaterialIcons name={isRTL ? 'arrow-forward' : 'arrow-back'} size={22} color={exerciseColors.deep} />
    </Pressable>
    <View style={sharedStyles.grow}>
      <Eyebrow>Workout builder</Eyebrow>
      <Heading>{planId ? 'Edit a plan' : 'Create a plan'}</Heading>
    </View>
    {step === 2 && <Button label="Save" onPress={() => void save()} busy={saving}
      disabled={loading || saving || selected.length === 0 || !hasValidScheduledDays(scheduledDays)} />}
  </View>}>
    <Stack.Screen options={{ gestureEnabled: step === 1 && !saving }} />
    <View accessibilityRole="tablist" accessibilityLabel="Plan setup steps" style={styles.steps}>
      {([
        { id: 1 as const, label: 'Basic setup' },
        { id: 2 as const, label: 'Exercises' },
      ]).map(({ id, label }) => {
        const active = step === id;
        const canOpen = id === 1 || Boolean(title.trim());
        return <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: active, disabled: !canOpen }} disabled={!canOpen}
          accessibilityLabel={`Step ${id}: ${label}${active ? ', current step' : ''}`}
          onPress={() => id === 1 ? setStep(1) : continueToExercises()}
          style={[styles.stepItem, { borderColor: active ? exerciseColors.deep : theme.colors.border, backgroundColor: active ? exerciseColors.surface : theme.colors.surface }]}>
          <View style={[styles.stepNumber, { backgroundColor: active ? exerciseColors.deep : theme.colors.surfaceSoft }]}>
            <Text style={[styles.stepNumberText, { color: active ? '#FFFFFF' : theme.colors.inkMuted }]}>{id}</Text>
          </View>
          <Text style={[styles.stepLabel, { color: active ? exerciseColors.deep : theme.colors.inkMuted }]}>{label}</Text>
        </Pressable>;
      })}
    </View>

    {step === 1 ? <>
      <Panel>
        <View style={styles.nameField}>
          <TextInput accessibilityLabel="Plan name" value={title} onChangeText={setTitle} placeholder="Give your plan a name"
            placeholderTextColor={theme.colors.inkMuted} maxLength={100} returnKeyType="done"
            style={[styles.planNameInput, { color: theme.colors.ink, borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surface }]} />
        </View>
        <View style={[styles.sectionDivider, { borderColor: theme.colors.border }]} />
        <View style={sharedStyles.column}>
          <Label>Weekly schedule</Label>
          <Body>Choose the days you plan to do this workout. Other days stay flexible for rest or recovery.</Body>
          <View style={styles.days} accessibilityRole="group" accessibilityLabel="Workout days">
            {SCHEDULE_DAYS.map(({ label, iso }) => {
              const selectedDay = scheduledDays.includes(iso);
              return <Pressable key={iso} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: selectedDay }} onPress={() => toggleDay(iso)}
                style={[styles.dayChoice, { borderColor: selectedDay ? exerciseColors.deep : theme.colors.border, backgroundColor: selectedDay ? exerciseColors.deep : theme.colors.surface }]}>
                <Text style={[styles.dayLabel, { color: selectedDay ? '#FFFFFF' : theme.colors.ink }]}>{label}</Text>
              </Pressable>;
            })}
          </View>
          {dayError && <ErrorText>{dayError}</ErrorText>}
        </View>
      </Panel>
      {error && <ErrorText>{error}</ErrorText>}
      <Button label="Choose exercises" onPress={continueToExercises} disabled={loading} />
      {loading && <ActivityIndicator color={exerciseColors.deep} />}
    </> : <>
      <View style={styles.sectionHeading}>
        <View style={sharedStyles.grow}>
          <Eyebrow>{selected.length} selected</Eyebrow>
          <Heading>Build your workout</Heading>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Filter and sort exercises${activeFilterCount ? `, ${activeFilterCount} filters active` : ''}`}
          accessibilityHint="Opens exercise type, muscle group, and sorting options." onPress={() => setFiltersOpen(true)}
          style={({ pressed }) => [styles.filterButton, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }, pressed && styles.pressed]}>
          <MaterialIcons name="tune" size={19} color={exerciseColors.deep} />
          <Text style={[styles.filterButtonText, { color: exerciseColors.deep }]}>Filter & sort{activeFilterCount ? ` · ${activeFilterCount}` : ''}</Text>
        </Pressable>
      </View>

      {desktopColumns && <View style={styles.desktopBuilderWorkspace}>
        <View style={styles.desktopCatalogColumn}>{renderCatalog()}</View>
        <View style={styles.desktopPlanColumn}>{renderSelectedPlan()}</View>
      </View>}

      {!desktopColumns && selected.length > 0 && <View style={styles.selectedList}>
        {selected.map(({ exercise, sets, target, extra }, index) => <View key={exercise.id} style={[styles.exerciseConfig, { borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
          <View style={styles.exerciseHeading}>
            <ExerciseArtwork exercise={exercise} size="small" />
            <View style={sharedStyles.grow}>
              <Eyebrow>Exercise {index + 1}</Eyebrow>
              <Label>{exercise.name}</Label>
              <Body>{exercise.muscle_group || (isTimed(exercise) ? 'Timed exercise' : 'Repetition exercise')}</Body>
            </View>
            <View style={styles.iconActions}>
              <Pressable accessibilityRole="button" accessibilityLabel={`More information about ${exercise.name}`} accessibilityHint="Opens the exercise image and instructions."
                onPress={() => setInfoExercise(exercise)} style={({ pressed }) => [styles.infoButton, { backgroundColor: exerciseColors.surface }, pressed && styles.pressed]}>
                <MaterialIcons name="help-outline" size={21} color={exerciseColors.deep} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${exercise.name}`} onPress={() => toggle(exercise)}
                style={({ pressed }) => [styles.removeButton, { backgroundColor: theme.colors.surfaceSoft }, pressed && styles.pressed]}>
                <MaterialIcons name="close" size={20} color={theme.colors.inkMuted} />
              </Pressable>
            </View>
          </View>

          <View style={[styles.prescription, { backgroundColor: exerciseColors.surface }]}>
            <View style={styles.prescriptionHeading}>
              <Text style={[styles.prescriptionTitle, { color: exerciseColors.deep }]}>Set your target</Text>
              <Text style={[styles.prescriptionHint, { color: theme.colors.inkMuted }]}>Adjust each movement to your routine</Text>
            </View>
            <View style={styles.stepperRow}>
              <NumberStepper label="Sets" value={sets} onChange={(value) => update(exercise.id, 'sets', value)} unit="sets" min={1} max={20} step={1} decimals={0} />
              <NumberStepper label={isTimed(exercise) ? 'Duration' : 'Repetitions'} value={target} onChange={(value) => update(exercise.id, 'target', value)}
                unit={isTimed(exercise) ? 'sec' : 'reps'} min={1} max={isTimed(exercise) ? 86400 : 1000} step={isTimed(exercise) ? 5 : 1} decimals={0} />
            </View>
            {(exercise.measurement_type === 'reps_weight' || exercise.measurement_type === 'time_distance') && <NumberStepper
              label={exercise.measurement_type === 'reps_weight' ? 'Weight' : 'Distance'} value={extra} onChange={(value) => update(exercise.id, 'extra', value)}
              unit={exercise.measurement_type === 'reps_weight' ? 'kg' : 'km'} min={exercise.measurement_type === 'reps_weight' ? 0 : 0.1} max={1000} step={exercise.measurement_type === 'reps_weight' ? 2.5 : 0.1} decimals={1} optional />}
          </View>
        </View>)}
      </View>}

      {!desktopColumns && <Panel>
        <View style={sharedStyles.column}>
          <View><Eyebrow>Exercise library</Eyebrow><Label>Choose movements</Label></View>
          <TextInput accessibilityLabel="Search exercises" value={query} onChangeText={setQuery} placeholder="Search by name or muscle group"
            placeholderTextColor={theme.colors.inkMuted} autoCapitalize="none" style={[styles.searchInput, { borderColor: theme.colors.borderStrong, color: theme.colors.ink, backgroundColor: theme.colors.surface }]} />
          {loading && <ActivityIndicator color={exerciseColors.deep} />}
          {!loading && matching.length === 0 && <Body>No exercises match these filters. Adjust the search or filter options.</Body>}
          {matching.slice(0, 40).map((exercise) => {
            const added = selected.some((item) => item.exercise.id === exercise.id);
            return <Pressable key={exercise.id} accessibilityRole="checkbox" accessibilityState={{ checked: added }} onPress={() => toggle(exercise)}
              style={[styles.catalogRow, { borderBottomColor: theme.colors.border, backgroundColor: added ? exerciseColors.surface : theme.colors.surface }]}>
              <ExerciseArtwork exercise={exercise} size="small" />
              <View style={sharedStyles.grow}>
                <Label>{exercise.name}</Label>
                <Body>{exercise.muscle_group || (isTimed(exercise) ? 'Timed exercise' : 'Repetition exercise')}</Body>
              </View>
              <View style={[styles.addMarker, { borderColor: added ? exerciseColors.deep : theme.colors.border, backgroundColor: added ? exerciseColors.deep : theme.colors.surface }]}>
                <MaterialIcons name={added ? 'check' : 'add'} size={19} color={added ? '#FFFFFF' : exerciseColors.deep} />
              </View>
            </Pressable>;
          })}
          {matching.length > 40 && <Body>Showing the first 40 results. Search or filter to narrow the list.</Body>}
        </View>
      </Panel>}
      {error && <ErrorText>{error}</ErrorText>}
      {selected.length === 0 && <ErrorText>Choose at least one exercise before saving this plan.</ErrorText>}
    </>}

    <Modal visible={filtersOpen} transparent animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={() => setFiltersOpen(false)} statusBarTranslucent>
      <View style={[styles.modalFrame, desktop && styles.desktopModalFrame, { backgroundColor: theme.colors.overlay }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close exercise filters" style={StyleSheet.absoluteFill} onPress={() => setFiltersOpen(false)} />
        <View style={[styles.filterSheet, desktop && styles.filterDialog, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.sheetHeader}>
            <View style={sharedStyles.grow}><Eyebrow>Exercise library</Eyebrow><Heading>Filter & sort</Heading></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setFiltersOpen(false)} style={[styles.closeButton, { backgroundColor: theme.colors.surfaceSoft }]}>
              <MaterialIcons name="close" size={21} color={theme.colors.inkMuted} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.sheetContent}>
            <View style={styles.filterGroup}>
              <Label>Exercise type</Label>
              <View style={styles.filterChips} accessibilityRole="radiogroup" accessibilityLabel="Filter by exercise type">
                {([{ id: 'all', label: 'All types' }, { id: 'reps', label: 'Repetition based' }, { id: 'timed', label: 'Timed' }] as const).map((item) => {
                  const checked = typeFilter === item.id;
                  return <FilterChip key={item.id} label={item.label} selected={checked} onPress={() => setTypeFilter(item.id)} />;
                })}
              </View>
            </View>
            {muscleGroups.length > 0 && <View style={styles.filterGroup}>
              <Label>Muscle group</Label>
              <View style={styles.filterChips} accessibilityRole="radiogroup" accessibilityLabel="Filter by catalog muscle group">
                <FilterChip label="All groups" selected={muscleFilter === null} onPress={() => setMuscleFilter(null)} />
                {muscleGroups.map((group) => <FilterChip key={group} label={group} selected={muscleFilter === group} onPress={() => setMuscleFilter(group)} />)}
              </View>
            </View>}
            <View style={styles.filterGroup}>
              <Label>Sort by</Label>
              <View style={styles.filterChips} accessibilityRole="radiogroup" accessibilityLabel="Sort exercises">
                <FilterChip label="Name A to Z" selected={sortBy === 'name'} onPress={() => setSortBy('name')} />
                <FilterChip label="Muscle group" selected={sortBy === 'muscle'} onPress={() => setSortBy('muscle')} />
              </View>
            </View>
          </ScrollView>
          <View style={[styles.sheetFooter, desktop && styles.sheetFooterDesktop]}>
            <Button label="Clear filters" variant="secondary" onPress={clearFilters} />
            <Button label={`Show ${matching.length} exercises`} onPress={() => setFiltersOpen(false)} />
          </View>
        </View>
      </View>
    </Modal>

    <Modal visible={infoExercise !== null} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={() => setInfoExercise(null)}>
      <View style={[styles.infoModalFrame, { backgroundColor: theme.colors.overlay }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close exercise information" style={StyleSheet.absoluteFill} onPress={() => setInfoExercise(null)} />
        <View style={[styles.infoDialog, desktop && styles.infoDialogDesktop, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <ScrollView contentContainerStyle={styles.infoContent}>
            {infoExercise && <>
              <ExerciseArtwork exercise={infoExercise} size="large" />
              <View style={sharedStyles.column}>
                <Eyebrow>{infoExercise.muscle_group || (isTimed(infoExercise) ? 'Timed exercise' : 'Repetition exercise')}</Eyebrow>
                <Heading>{infoExercise.name}</Heading>
                {infoExercise.description && <Body>{infoExercise.description}</Body>}
              </View>
              <View style={sharedStyles.column}>
                <Label>How to do it</Label>
                {infoExercise.instructions?.length ? infoExercise.instructions.map((instruction, index) => <View key={`${infoExercise.id}-step-${index}`} style={styles.instructionRow}>
                  <View style={[styles.instructionNumber, { backgroundColor: exerciseColors.surface }]}><Text style={[styles.instructionNumberText, { color: exerciseColors.deep }]}>{index + 1}</Text></View>
                  <View style={sharedStyles.grow}><Body>{instruction}</Body></View>
                </View>) : <Body>Step-by-step instructions are not available for this exercise yet.</Body>}
              </View>
              <View style={[styles.exerciseInfo, { backgroundColor: exerciseColors.surface }]}>
                <MaterialIcons name="info-outline" size={18} color={exerciseColors.deep} />
                <Body>{infoExercise.measurement_type === 'reps_weight' ? 'Configure repetitions and optional weight for each set.'
                  : infoExercise.measurement_type === 'reps_only' ? 'Configure repetitions for each set.'
                    : infoExercise.measurement_type === 'time_distance' ? 'Configure duration and optional distance for each set.'
                      : 'Configure the duration for each set.'}</Body>
              </View>
            </>}
          </ScrollView>
          <Button label="Done" variant="secondary" onPress={() => setInfoExercise(null)} />
        </View>
      </View>
    </Modal>
  </Screen>;
}

function NumberStepper({ label, value, onChange, unit, min, max, step, decimals, optional = false }: {
  label: string; value: string; onChange: (value: string) => void; unit: string;
  min: number; max: number; step: number; decimals: number; optional?: boolean;
}) {
  const { theme } = useBloomTheme();
  const accent = theme.modules.exercise;
  function adjust(direction: -1 | 1) {
    if (optional && !value.trim() && direction < 0) return;
    const current = Number(value);
    const base = Number.isFinite(current) && value.trim() ? current : min - (optional ? step : 0);
    const next = Math.max(min, Math.min(max, base + step * direction));
    onChange(String(Number(next.toFixed(decimals))));
  }
  return <View style={styles.stepper}>
    <View style={styles.stepperLabelRow}>
      <Text style={[styles.stepperLabel, { color: theme.colors.ink }]}>{label}</Text>
      {optional && <Text style={[styles.optional, { color: theme.colors.inkMuted }]}>Optional</Text>}
    </View>
    <View style={[styles.stepperControl, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${label.toLowerCase()}`} onPress={() => adjust(-1)}
        style={({ pressed }) => [styles.stepperButton, { backgroundColor: theme.colors.surfaceSoft }, pressed && styles.pressed]}>
        <MaterialIcons name="remove" size={19} color={accent.deep} />
      </Pressable>
      <TextInput accessibilityLabel={optional ? `${label}, optional` : label} value={value} onChangeText={onChange}
        keyboardType={decimals ? 'decimal-pad' : 'number-pad'} selectTextOnFocus
        placeholder={optional ? '—' : String(min)} placeholderTextColor={theme.colors.inkMuted}
        style={[styles.stepperInput, { color: theme.colors.ink }]} />
      <Text style={[styles.stepperUnit, { color: theme.colors.inkMuted }]}>{unit}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${label.toLowerCase()}`} onPress={() => adjust(1)}
        style={({ pressed }) => [styles.stepperButton, { backgroundColor: accent.surface }, pressed && styles.pressed]}>
        <MaterialIcons name="add" size={19} color={accent.deep} />
      </Pressable>
    </View>
  </View>;
}

function FilterChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { theme } = useBloomTheme();
  const accent = theme.modules.exercise;
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress}
    style={[styles.filterChip, { borderColor: selected ? accent.deep : theme.colors.border, backgroundColor: selected ? accent.surface : theme.colors.surface }]}>
    <Text style={[styles.filterChipText, { color: selected ? accent.deep : theme.colors.ink }]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 15 },
  steps: { flexDirection: 'row', gap: 10 },
  stepItem: { flex: 1, minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12 },
  stepNumber: { width: 27, height: 27, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  stepNumberText: { fontSize: 13, fontWeight: '800' },
  stepLabel: { flexShrink: 1, fontSize: 13, fontWeight: '700' },
  nameField: { minHeight: 52, justifyContent: 'center' },
  planNameInput: { minHeight: 52, borderWidth: 1, borderRadius: 14, paddingHorizontal: 15, fontSize: 16, fontWeight: '600' },
  sectionDivider: { borderTopWidth: StyleSheet.hairlineWidth, marginVertical: 2 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dayChoice: { minWidth: 48, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 13, paddingHorizontal: 10 },
  dayLabel: { fontSize: 13, fontWeight: '700' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  filterButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12 },
  filterButtonText: { fontSize: 12, fontWeight: '800' },
  desktopBuilderWorkspace: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  desktopCatalogColumn: { flex: 1.1, minWidth: 320 },
  desktopPlanColumn: { flex: 1, minWidth: 320 },
  selectedList: { gap: 12 },
  exerciseConfig: { gap: 13, borderWidth: 1, borderRadius: 22, padding: 13 },
  exerciseHeading: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  iconActions: { gap: 6 },
  infoButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  removeButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  prescription: { gap: 11, borderRadius: 17, padding: 12 },
  prescriptionHeading: { gap: 2 },
  prescriptionTitle: { fontSize: 14, lineHeight: 19, fontWeight: '800' },
  prescriptionHint: { fontSize: 11, lineHeight: 16 },
  stepperRow: { flexDirection: 'row', gap: 8 },
  stepper: { flex: 1, minWidth: 0, gap: 6 },
  stepperLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  stepperLabel: { fontSize: 12, lineHeight: 16, fontWeight: '700' },
  optional: { fontSize: 10, lineHeight: 14, fontWeight: '600' },
  stepperControl: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 3, borderWidth: 1, borderRadius: 14, padding: 3 },
  stepperButton: { width: 38, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  stepperInput: { flex: 1, minWidth: 24, height: 40, paddingHorizontal: 0, textAlign: 'center', fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  stepperUnit: { fontSize: 10, fontWeight: '700' },
  catalogRow: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 7 },
  addMarker: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 13 },
  searchInput: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontSize: 16 },
  footerActions: { gap: 8 },
  modalFrame: { flex: 1, justifyContent: 'flex-end' },
  desktopModalFrame: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  filterSheet: { maxHeight: '88%', borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 26, gap: 18 },
  filterDialog: { width: '100%', maxWidth: 560, maxHeight: '86%', borderRadius: 26 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  closeButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  sheetContent: { gap: 20, paddingBottom: 4 },
  filterGroup: { gap: 10 },
  filterChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterChip: { minHeight: 42, justifyContent: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: 13 },
  filterChipText: { fontSize: 13, fontWeight: '700' },
  sheetFooter: { gap: 8, paddingTop: 10 },
  sheetFooterDesktop: { flexDirection: 'row', justifyContent: 'flex-end' },
  infoModalFrame: { flex: 1, justifyContent: 'center', padding: 18 },
  infoDialog: { maxHeight: '90%', borderWidth: 1, borderRadius: 26, padding: 16, gap: 14 },
  infoDialogDesktop: { width: '100%', maxWidth: 620, alignSelf: 'center' },
  infoContent: { gap: 16, paddingBottom: 8 },
  instructionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  instructionNumber: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  instructionNumberText: { fontSize: 12, fontWeight: '800' },
  exerciseInfo: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, borderRadius: 14, padding: 12 },
  pressed: { opacity: 0.8 },
});
