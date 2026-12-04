import { randomUUID } from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { Body, Button, ErrorText, Field, Heading, Label, Panel, sharedStyles } from './bloom-ui';
import { isTransientNetworkError } from '../lib/offline-activity-queue';
import { queueOfflineActivityForProfile } from '../lib/offline-sync-service';
import { createProtectedKeyValueStorage, isProtectedStorageSupported } from '../lib/protected-storage';
import { getCurrentDeviceIdentity, readCurrentDeviceStatus } from '../lib/devices';
import { formatElapsed, type GrowthItem } from '../lib/growth-modules';
import {
  getIndependentStudy, saveStudyReflection, startIndependentStudy, transitionIndependentStudy, studyError,
  type IndependentStudy, type StudyActivityAction,
} from '../lib/study-workspace';
import { sectionHref } from './study-workflow-config';

type OfflineStudy = { id: string; startedAt: number; activeSince: number | null; elapsed: number; limit: number; subjectId: string | null };
const protectedStorage = isProtectedStorageSupported() ? createProtectedKeyValueStorage() : null;

function offlineElapsed(session: OfflineStudy, now: number) {
  return Math.min(session.limit, session.elapsed + (session.activeSince === null ? 0 : Math.max(0, Math.min(3600, Math.floor((now - session.activeSince) / 1000)))));
}

type Recommendation = { title: string; reason: string; minutes: number; subjectId?: string; practice?: boolean };

function rewardText(reward: IndependentStudy['reward'], creditsEnabled: boolean) {
  if (reward?.status === 'awarded') return reward.minutes + ' minutes of screen time earned.';
  if (reward?.status === 'pending') return 'Screen-time reward is pending guardian approval.';
  if (reward?.status === 'capped') return 'Your screen-time earning cap was reached.';
  if (reward?.status === 'rejected') return 'This session was not eligible for a screen-time reward.';
  if (!creditsEnabled) return 'No reward was added because shared screen-time credits are off.';
  return 'No reward was recorded because the session did not meet an active reward rule or verified-time minimum.';
}

export function IndependentStudyPanel({ profileId, subjects, initialSubjectId, recommendation, disabled, creditsEnabled, onSaved }: {
  profileId: string;
  subjects: GrowthItem[];
  initialSubjectId?: string;
  recommendation: Recommendation;
  disabled: boolean;
  creditsEnabled: boolean;
  onSaved: () => void;
}) {
  const [active, setActive] = useState<IndependentStudy | null>(null);
  const [completed, setCompleted] = useState<IndependentStudy | null>(null);
  const [reflectionOpen, setReflectionOpen] = useState(false);
  const [reflection, setReflection] = useState('');
  const [reflectionSaved, setReflectionSaved] = useState(false);
  const [setup, setSetup] = useState(Boolean(initialSubjectId));
  const [subjectId, setSubjectId] = useState(initialSubjectId ?? '');
  const [topic, setTopic] = useState('');
  const [minutes, setMinutes] = useState(initialSubjectId ? String(recommendation.minutes) : '');
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState<OfflineStudy | null>(null);
  const [offlineClock, setOfflineClock] = useState(0);
  const [canStartOffline, setCanStartOffline] = useState(false);
  const [offlineNotice, setOfflineNotice] = useState('');
  const [blocking, setBlocking] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [renderTime, setRenderTime] = useState(0);
  const [clock, setClock] = useState(0);
  const request = useRef(0);
  const inFlight = useRef(false);
  const offlineKey = 'bloom.study.offline.v1.' + profileId;
  const offlineWrite = useRef(Promise.resolve());
  const retry = useRef<{ signature: string; id: string } | null>(null);

  const apply = useCallback((state: IndependentStudy | null) => {
    const now = performance.now();
    setClock(now); setRenderTime(now);
    setActive(state && state.state !== 'completed' && state.state !== 'cancelled' ? state : null);
    if (state?.state === 'completed') setCompleted(state);
    setReady(true);
  }, []);
  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    const current = ++request.current;
    try {
      const state = await getIndependentStudy();
      if (request.current === current) {
        apply(state); setError(''); setCanStartOffline(false);
      }
    } catch (cause) {
      if (request.current === current) {
        setError(studyError(cause, 'Could not check for an active Study session.'));
        setCanStartOffline(isTransientNetworkError(cause));
      }
    }
  }, [apply]);

  useFocusEffect(useCallback(() => {
    void refresh();
    let focused = true;
    const updateEnforcement = () => void readCurrentDeviceStatus().then(({ status }) => {
      if (focused) setBlocking(status.blockingState);
    }).catch(() => { if (focused) setBlocking('unknown'); });
    updateEnforcement();
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') { void refresh(); updateEnforcement(); }
    });
    const web = Platform.OS === 'web' && typeof window !== 'undefined' ? window : null;
    const reconnect = () => void refresh();
    web?.addEventListener('online', reconnect);
    return () => { focused = false; request.current++; app.remove(); web?.removeEventListener('online', reconnect); };
  }, [refresh]));
  useEffect(() => {
    if (active?.state !== 'running') return;
    const timer = setInterval(() => setRenderTime(performance.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);

  useEffect(() => {
    let active = true;
    void protectedStorage?.getItem(offlineKey).then((raw) => {
      if (!active || !raw) return;
      const parsed = JSON.parse(raw) as OfflineStudy;
      if (parsed?.id && Number.isFinite(parsed.startedAt) && Number.isInteger(parsed.elapsed) && Number.isInteger(parsed.limit)) {
        setOffline((current) => current ?? parsed); setOfflineClock(Date.now());
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [offlineKey]);
  useEffect(() => {
    if (!offline) return;
    const timer = setInterval(() => setOfflineClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [offline]);

  function saveOffline(session: OfflineStudy | null) {
    setOffline(session); setOfflineClock(Date.now());
    const storage = protectedStorage;
    if (storage) {
      offlineWrite.current = offlineWrite.current.catch(() => {}).then(() =>
        session ? storage.setItem(offlineKey, JSON.stringify(session)) : storage.removeItem(offlineKey));
      void offlineWrite.current.catch(() => {});
    }
  }

  async function finishOffline() {
    if (!offline || inFlight.current) return;
    const now = Date.now();
    const elapsed = offlineElapsed(offline, now);
    if (elapsed < 1) { setError('Study for a moment before saving this session.'); return; }
    inFlight.current = true; setBusy(true); setError('');
    try {
      await queueOfflineActivityForProfile(profileId, { kind: 'study_independent_history', subjectId: offline.subjectId,
        startedAt: new Date(offline.startedAt).toISOString(), completedAt: new Date(now).toISOString(), durationSeconds: elapsed }, offline.id);
      saveOffline(null); setOfflineNotice('Offline session queued as Study history.'); onSaved();
    } catch (cause) { setError(studyError(cause, 'Could not queue the offline session.')); }
    finally { inFlight.current = false; setBusy(false); }
  }

  async function run(signature: string, save: (operation: string) => Promise<IndependentStudy>) {
    if (inFlight.current) return;
    request.current++; inFlight.current = true;
    if (retry.current?.signature !== signature) retry.current = { signature, id: randomUUID() };
    setBusy(true); setError('');
    let conflict = false;
    try {
      const next = await save(retry.current.id);
      retry.current = null;
      apply(next);
      if (next.state === 'completed' || next.state === 'cancelled') { setSetup(false); onSaved(); }
      else { setCompleted(null); setSetup(false); setReflection(''); setReflectionOpen(false); setReflectionSaved(false); }
    } catch (cause) {
      const message = studyError(cause, 'Could not update this Study session. Try again while connected.');
      conflict = /changed on another device|active Study activity/i.test(message);
      setError(message);
      if (isTransientNetworkError(cause)) setCanStartOffline(true);
    } finally {
      inFlight.current = false; setBusy(false);
      if (conflict) void refresh();
    }
  }

  function start(id: string, learningTopic: string, limit: string) {
    const parsed = limit.trim() ? Number(limit) : null;
    if (parsed !== null && (!Number.isInteger(parsed) || parsed < 1 || parsed > 720)) {
      setError('Enter a duration from 1 to 720 minutes or leave it blank.'); return;
    }
    void run(JSON.stringify(['start', id, learningTopic, parsed]), async (operation) =>
      startIndependentStudy({ subjectId: id || null, topic: learningTopic, minutes: parsed,
        device: await getCurrentDeviceIdentity(profileId), operation }));
  }

  function transition(action: StudyActivityAction) {
    if (!active) return;
    void run(JSON.stringify([active.id, active.revision, action]),
      (operation) => transitionIndependentStudy(active.id, active.revision, action, operation));
  }

  const duration = active?.limitMinutes ? active.limitMinutes * 60 : null;
  const openSeconds = active?.state === 'running' && active.activeUntil
    ? Math.max(0, (Date.parse(active.activeUntil) - Date.parse(active.serverTime)) / 1000) : 0;
  const tickingSeconds = Math.max(0, (renderTime - clock) / 1000);
  const seconds = active ? active.elapsedSeconds + Math.floor(Math.min(openSeconds, tickingSeconds)) : 0;
  const state = active?.state === 'running' && tickingSeconds >= openSeconds
    ? duration !== null && seconds >= duration - 1 ? 'time_limit' : 'check_in' : active?.state;
  const subjectTitle = subjects.find((subject) => subject.id === active?.subjectId)?.title;
  const actionDisabled = busy || disabled || !ready;
  const localSeconds = offline ? offlineElapsed(offline, offlineClock) : 0;
  const localPaused = offline && (offline.activeSince === null || offlineClock - offline.activeSince >= 3600000);

  return <Panel>
    <Heading>{offline ? 'Offline study' : active ? subjectTitle ?? 'Independent study' : 'Start studying'}</Heading>
    {error ? <ErrorText>{error}</ErrorText> : null}
    {offlineNotice ? <Body>{offlineNotice}</Body> : null}
    {!ready && !offline && <Button label="Check for active study" variant="secondary" onPress={() => void refresh()} />}
    {offline ? <>
      <Body>{formatElapsed(localSeconds)} elapsed</Body>
      {localPaused && <Body>Offline timer paused.</Body>}
      <View style={styles.actions}>
        {localSeconds < offline.limit && <Button label={localPaused ? 'Resume' : 'Pause'} variant="secondary" disabled={busy}
          onPress={() => {
            const now = Date.now();
            saveOffline({ ...offline, elapsed: offlineElapsed(offline, now), activeSince: localPaused ? now : null });
          }} />}
        <Button label="Finish offline session" disabled={busy} busy={busy} onPress={() => void finishOffline()} />
        <Button label="Cancel session" variant="tertiary" disabled={busy} onPress={() => saveOffline(null)} />
      </View>
    </> : active ? <>
      {active.topic ? <Label>{active.topic}</Label> : null}
      <Body>{formatElapsed(seconds)} elapsed{duration !== null ? ' · ' + formatElapsed(Math.max(0, duration - seconds)) + ' remaining' : ''}</Body>
      {state === 'check_in' && <Body>Study time paused after 60 minutes. Check in to continue.</Body>}
      {state === 'paused' && <Body>Paused</Body>}
      {state === 'time_limit' && <Body>Time limit reached. Finish to save the session.</Body>}
      <View style={styles.actions}>
        {state === 'running' && <Button label="Pause" variant="secondary" disabled={actionDisabled} onPress={() => transition('pause')} />}
        {(state === 'paused' || state === 'check_in') && <Button label={state === 'check_in' ? 'Check in and resume' : 'Resume'}
          variant="secondary" disabled={actionDisabled} onPress={() => transition('resume')} />}
        <Button label="Finish" busy={busy} disabled={actionDisabled} onPress={() => transition('finish')} />
        <Button label="Cancel session" variant="tertiary" disabled={actionDisabled} onPress={() => transition('cancel')} />
      </View>
      {blocking && <Body>{blocking === 'on' ? 'Device blocking is on.' : blocking === 'off' ? 'Device blocking is off.'
        : blocking === 'unavailable' ? 'Blocking is unavailable on this device.' : 'Device blocking status is unknown.'}</Body>}
      <Button label="Open Focus controls" variant="tertiary" onPress={() => router.push('/focus')} />
    </> : <>
      {completed && <View style={sharedStyles.column}>
        <Label>Study session saved</Label>
        <Body>{formatElapsed(completed.elapsedSeconds)} studied · {rewardText(completed.reward, creditsEnabled)}</Body>
        {reflectionSaved && <Body>Reflection saved.</Body>}
        <Button label={reflectionOpen ? 'Close reflection' : 'Add an optional reflection'} variant="tertiary"
          onPress={() => setReflectionOpen(!reflectionOpen)} />
        {reflectionOpen && <View style={sharedStyles.column}>
          <Field label="What did you work on?" value={reflection} onChangeText={setReflection} maxLength={3000} multiline editable={!busy && !disabled} />
          <Button label="Save reflection" variant="secondary" disabled={busy || disabled || !reflection.trim()} onPress={async () => {
            setBusy(true); setError('');
            try {
              const revision = await saveStudyReflection(completed, reflection);
              setCompleted({ ...completed, revision }); setReflectionOpen(false); setReflectionSaved(true);
            } catch (cause) { setError(studyError(cause, 'Could not save the reflection.')); }
            finally { setBusy(false); }
          }} />
        </View>}
        {completed.subjectId && <Button label="Optional learning check" variant="secondary" onPress={() =>
          router.push(sectionHref('study', 'learning-check', { itemId: completed.subjectId! }))} />}
      </View>}
      {canStartOffline && <View style={sharedStyles.column}>
        <Body>Offline sessions sync as self-reported history and earn no credit.</Body>
        <Button label="Start offline study" variant="secondary" disabled={busy} onPress={() => {
          const now = Date.now();
          const parsed = minutes.trim() ? Number(minutes) : 720;
          if (!Number.isInteger(parsed) || parsed < 1 || parsed > 720) { setError('Enter a duration from 1 to 720 minutes.'); return; }
          saveOffline({ id: randomUUID(), startedAt: now, activeSince: now, elapsed: 0, limit: parsed * 60, subjectId: subjectId || null });
          setError(''); setOfflineNotice('');
        }} />
      </View>}
      {!setup && <>
        <Label>{recommendation.title} · {recommendation.minutes} min</Label>
        <Body>{recommendation.reason}</Body>
        <View style={styles.actions}>
          <Button label={recommendation.practice ? 'Open recommended practice' : 'Start recommended study'}
            disabled={actionDisabled} busy={busy} onPress={() => {
              if (recommendation.practice) router.push(sectionHref('study', 'practice', { itemId: recommendation.subjectId }));
              else start(recommendation.subjectId ?? '', '', String(recommendation.minutes));
            }} />
          <Button label="Choose session details" variant="secondary" onPress={() => setSetup(true)} disabled={busy} />
        </View>
      </>}
      {setup && <View style={sharedStyles.column}>
        <Label>Subject (optional)</Label>
        <View style={styles.actions}>
          <Button label={subjectId ? 'General study' : '✓ General study'} variant="tertiary" disabled={busy} onPress={() => setSubjectId('')} />
          {subjects.map((subject) => <Button key={subject.id} label={(subject.id === subjectId ? '✓ ' : '') + subject.title}
            variant="tertiary" disabled={busy} onPress={() => setSubjectId(subject.id)} />)}
        </View>
        <Field label="Topic (optional)" value={topic} onChangeText={setTopic} maxLength={120} editable={!busy} />
        <Field label="Duration in minutes (optional)" value={minutes} onChangeText={setMinutes} keyboardType="number-pad"
          helperText="Leave blank for an open-ended session." editable={!busy} />
        <View style={styles.actions}>
          <Button label="Start study" disabled={actionDisabled} busy={busy} onPress={() => start(subjectId, topic, minutes)} />
          <Button label="Back" variant="tertiary" disabled={busy} onPress={() => setSetup(false)} />
        </View>
      </View>}
    </>}
  </Panel>;
}

const styles = StyleSheet.create({ actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 } });
