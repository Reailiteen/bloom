import { randomUUID } from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { Body, Button, ErrorText, Field, Heading, Label, Panel, sharedStyles } from './bloom-ui';
import { getCurrentDeviceIdentity } from '../lib/devices';
import { trackEvent } from '../lib/analytics';
import { formatElapsed } from '../lib/growth-modules';
import { createProtectedKeyValueStorage, isProtectedStorageSupported } from '../lib/protected-storage';
import { getStudyExam, listStudyExamResults, markStudyExam, recoverStudyExamAnswers, saveStudyExam, startStudyExam, studyError, type StudyExamAttempt } from '../lib/study-workspace';

import { isChoiceQuestion } from '../lib/study-exam-model';
import { sectionHref } from './study-workflow-config';

type ExamDraft = { answers: StudyExamAttempt['answers']; flags: StudyExamAttempt['reviewFlags']; revision: number };
const protectedStorage = isProtectedStorageSupported() ? createProtectedKeyValueStorage() : null;
const draftKey = (profileId: string, activityId: string) => 'bloom.study.exam.v1.' + profileId + '.' + activityId;

export function StudyExamAttemptPanel({ profileId, requestedExam, readOnly, onActive, onSaved }: {
  profileId: string; requestedExam: { id: string; operation: string } | null; readOnly: boolean;
  onActive: (active: boolean) => void; onSaved: () => void;
}) {
  const [attempt, setAttempt] = useState<StudyExamAttempt | null>(null);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof listStudyExamResults>>>([]);
  const [result, setResult] = useState<StudyExamAttempt | null>(null);
  const [draft, setDraft] = useState<ExamDraft | null>(null);
  const [recovered, setRecovered] = useState<ExamDraft | null>(null);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [blockedSave, setBlockedSave] = useState(false);
  const [loadAttemptId, setLoadAttemptId] = useState<string | null>(null);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [remaining, setRemaining] = useState(0);
  const saving = useRef(false);
  const request = useRef(0);
  const storageWrite = useRef(Promise.resolve());
  const resumeId = useRef<string | null>(null);
  const dirty = useRef(false);
  const retry = useRef<{ signature: string; id: string } | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const apply = useCallback((data: StudyExamAttempt | null) => {
    const active = data?.activity.state !== 'completed' && data?.activity.state !== 'cancelled' ? data : null;
    setAttempt(active); onActive(Boolean(active));
    if (active) {
      const resetQuestion = resumeId.current !== active.activity.id;
      resumeId.current = active.activity.id;
      if (resetQuestion) setIndex(0);
      setRemaining(Math.max(0, Math.ceil((Date.parse(active.deadline) - Date.parse(active.activity.serverTime)) / 1000)));
      setLoadAttemptId(active.activity.id);
    }
  }, [onActive]);

  const refresh = useCallback(async () => {
    if (saving.current) return;
    const seq = ++request.current;
    try {
      const [active, results] = await Promise.all([getStudyExam(), listStudyExamResults()]);
      if (request.current !== seq) return;
      setHistory(results);
      if (dirty.current) {
        if (active && active.activity.id === resumeId.current) {
          setAttempt(active);
          if (!blockedSave) setRemaining(Math.max(0, Math.ceil((Date.parse(active.deadline) - Date.parse(active.activity.serverTime)) / 1000)));
        }
        return;
      }
      apply(active);
    } catch (cause) {
      if (request.current === seq) setError(studyError(cause, 'Could not load your exams.'));
    }
  }, [apply, blockedSave]);

  useFocusEffect(useCallback(() => {
    void refresh();
    const activation = AppState.addEventListener('change', (state) => { if (state === 'active') void refresh(); });
    const web = Platform.OS === 'web' && typeof window !== 'undefined' ? window : null;
    const online = () => { setBlockedSave(false); void refresh(); };
    web?.addEventListener('online', online);
    return () => { request.current++; activation.remove(); web?.removeEventListener('online', online); };
  }, [refresh]));

  useEffect(() => {
    if (!loadAttemptId || !protectedStorage) return;
    let current = true;
    void protectedStorage.getItem(draftKey(profileId, loadAttemptId)).then((raw) => {
      if (!raw || !current || dirty.current) return;
      const value = JSON.parse(raw) as ExamDraft;
      if (value && value.answers && value.flags && typeof value.revision === 'number') setRecovered(value);
    }).catch(() => {});
    return () => { current = false; };
  }, [loadAttemptId, profileId]);

  useEffect(() => {
    if (!attempt) return;
    const maxTime = Math.max(0, Date.parse(attempt.deadline) - Date.parse(attempt.activity.serverTime));
    const expires = performance.now() + maxTime;
    const timer = setInterval(() => setRemaining(Math.max(0, Math.ceil((expires - performance.now()) / 1000))), 500);
    return () => clearInterval(timer);
  }, [attempt]);

  useEffect(() => {
    if (!requestedExam || readOnly || saving.current) return;
    let active = true;
    request.current++; saving.current = true;
    const run = async () => {
      setBusy(true); setError('');
      try {
        const data = await startStudyExam(requestedExam.id, await getCurrentDeviceIdentity(profileId), requestedExam.operation);
        if (data) void trackEvent('activity_started', { pillar: 'study' });
        if (active) { setResult(null); setRecovered(null); apply(data); }
      } catch (cause) { if (active) setError(studyError(cause, 'Could not start this exam.')); }
      finally { saving.current = false; if (active) setBusy(false); }
    };
    void run();
    return () => { active = false; };
  }, [apply, profileId, readOnly, requestedExam]);

  const persistDraft = useCallback((id: string, value: ExamDraft | null) => {
    if (!protectedStorage) return;
    const storage = protectedStorage;
    const key = draftKey(profileId, id);
    storageWrite.current = storageWrite.current.catch(() => {}).then(() =>
      value ? storage.setItem(key, JSON.stringify(value)) : storage.removeItem(key));
    void storageWrite.current.catch(() => {});
  }, [profileId]);

  const hasTime = remaining > 0;
  const write = useCallback(async (action: 'save' | 'submit' | 'cancel') => {
    if (!attempt || readOnly || saving.current) return;
    const values = draft ?? { answers: attempt.answers, flags: attempt.reviewFlags, revision: attempt.activity.revision };
    if (action === 'save' && (!hasTime || !draft)) return;
    saving.current = true; request.current++;
    if (action !== 'save') setBusy(true);
    setError('');
    const signature = JSON.stringify([attempt.activity.id, values, action]);
    if (retry.current?.signature !== signature) retry.current = { signature, id: randomUUID() };
    try {
      const data = await saveStudyExam({ ...attempt, activity: { ...attempt.activity, revision: values.revision } },
        values.answers, values.flags, action, retry.current.id);
      if (!mounted.current || !data) return;
      retry.current = null;
      setBlockedSave(false);
      if (action === 'save') {
        setAttempt(data);
        setDraft((latest) => {
          if (latest === draft) return null;
          return latest?.revision === values.revision ? { ...latest, revision: data.activity.revision } : latest;
        });
        if (data.answers && dirty.current) {
          // Leave the protected copy pending until current rendered answers agree with the server.
          setRecovered(null);
        }
      } else {
        if (action === 'submit') {
          setResult(data);
          void trackEvent('activity_completed', { pillar: 'study' });
        }
        const allSaved = JSON.stringify(data.answers) === JSON.stringify(values.answers);
        if (allSaved || action === 'cancel') persistDraft(data.activity.id, null);
        else setRecovered(values);
        dirty.current = false; setDraft(null); apply(null); onSaved();
      }
    } catch (cause) {
      if (!mounted.current) return;
      setError(studyError(cause, 'Could not save your exam answers. They are still in this view.'));
      setBlockedSave(true);
    } finally { saving.current = false; if (mounted.current) setBusy(false); }
  }, [apply, attempt, draft, hasTime, onSaved, persistDraft, readOnly]);

  useEffect(() => {
    dirty.current = Boolean(draft);
    if (!attempt || !draft || blockedSave || readOnly || !hasTime) return;
    const timer = setTimeout(() => void write('save'), 450);
    return () => clearTimeout(timer);
  }, [attempt, blockedSave, draft, hasTime, readOnly, write]);

  const question = attempt?.questions[index];
  const answers = draft?.answers ?? attempt?.answers ?? {};
  const flags = draft?.flags ?? attempt?.reviewFlags ?? {};
  const locked = readOnly || busy || remaining <= 0;

  function edit(nextAnswers: ExamDraft['answers'], nextFlags: ExamDraft['flags']) {
    if (!attempt || locked) return;
    const next = { answers: nextAnswers, flags: nextFlags, revision: draft?.revision ?? attempt.activity.revision };
    dirty.current = true; setDraft(next); persistDraft(attempt.activity.id, next);
  }

  async function recoverLateAnswers() {
    const target = attempt ?? result;
    const local = draft ?? recovered;
    if (!target || !local || readOnly || (attempt && remaining > 0)) return;
    setBusy(true); setError('');
    try {
      const device = await getCurrentDeviceIdentity(profileId);
      await recoverStudyExamAnswers(target, device.deviceId, local.answers);
      const confirmed = await getStudyExam(target.activity.id);
      if (target.activity.state === 'completed') setResult(confirmed);
      else if (confirmed) setAttempt(confirmed);
      setRecovered(null);
    } catch (cause) { setError(studyError(cause, 'Could not save recovered answers.')); }
    finally { setBusy(false); }
  }

  return <Panel>
    {error ? <ErrorText>{error}</ErrorText> : null}
    {attempt && question ? <>
      <Heading>{attempt.title}</Heading>
      <Body>{formatElapsed(remaining)} remaining · Question {index + 1} of {attempt.questions.length}</Body>
      {remaining === 0 && <Body>The deadline passed. You can submit the answers Bloom already received. Recovered local answers are kept separately for review.</Body>}
      {remaining === 0 && (draft || recovered) && <Button label="Save recovered answers for review"
        variant="secondary" disabled={busy || readOnly} onPress={() => void recoverLateAnswers()} />}
      {recovered && <View style={sharedStyles.column}>
        <Body>A draft from this device is available.</Body>
        <Button label="Use this draft" variant="secondary" disabled={locked} onPress={() => {
          setRecovered(null); setBlockedSave(false); edit(recovered.answers, recovered.flags);
        }} />
      </View>}
      <Label>{question.prompt}</Label>
      <Body>{question.marks} marks{question.topic ? ' · ' + question.topic : ''}</Body>
      {question.type === 'true_false' || isChoiceQuestion(question.type)
        ? (question.type === 'true_false' ? ['true', 'false'] : question.options).map((value) => {
          const values = (answers[question.id] ?? '').split('\n').filter(Boolean);
          const chosen = values.includes(value);
          return <Button key={value} label={(chosen ? '✓ ' : '') + value} disabled={locked} variant="secondary"
            onPress={() => edit({ ...answers, [question.id]: question.type === 'multiple_selection'
              ? (chosen ? values.filter((entry) => entry !== value) : [...values, value]).join('\n') : value }, flags)} />;
        })
        : <Field label={question.type === 'matching' ? 'Matching pairs (one per line)' : 'Your answer'} value={answers[question.id] ?? ''}
          multiline={question.type !== 'numeric'} maxLength={3000} editable={!locked}
          onChangeText={(value) => edit({ ...answers, [question.id]: value }, flags)} />}
      <View style={styles.actions}>
        <Button label={flags[question.id] ? 'Clear review flag' : 'Flag for review'} variant="tertiary" disabled={locked}
          onPress={() => edit(answers, { ...flags, [question.id]: !flags[question.id] })} />
        <Button label="Previous" variant="tertiary" disabled={index === 0} onPress={() => setIndex(index - 1)} />
        <Button label="Next" variant="secondary" disabled={index === attempt.questions.length - 1} onPress={() => setIndex(index + 1)} />
      </View>
      <Body>{draft ? 'Answers waiting to sync' : 'Answers up to date'}</Body>
      {blockedSave && remaining > 0 && <Button label="Retry saving local answers" variant="secondary" disabled={readOnly}
        onPress={async () => {
          try {
            const current = await getStudyExam(attempt.activity.id);
            if (current?.activity.state === 'completed') { setResult(current); apply(null); return; }
            if (!current) return;
            setAttempt(current);
            if (draft && draft.revision !== current.activity.revision) {
              setRecovered(draft); setDraft(null); setError('A newer server copy is available. Review the answer before using your local draft.');
            } else setBlockedSave(false);
          } catch (cause) { setError(studyError(cause, 'Could not check the server copy.')); }
        }} />}
      <View style={styles.actions}>
        <Button label="Submit exam" disabled={busy || readOnly} busy={busy} onPress={() => void write('submit')} />
        <Button label="Cancel attempt" variant="tertiary" disabled={busy || readOnly} onPress={() => void write('cancel')} />
      </View>
    </> : <>
      <Heading>Exam results</Heading>
      {result && <View style={sharedStyles.column}>
        <Label>{result.title}</Label>
        <Body>{result.pendingReview ? 'Written answers are pending review.' : result.score + '% correct'}
          {' · ' + formatElapsed(result.activity.elapsedSeconds) + ' active time'}</Body>
        {result.results?.map((row) => <View key={row.question_id} style={sharedStyles.column}>
          <Label>{result.questions.find((entry) => entry.id === row.question_id)?.prompt}</Label>
          <Body>{row.pending ? 'Pending review' : (row.awarded_marks ?? 0) + ' of ' + row.marks + ' marks'}{row.topic ? ' · ' + row.topic : ''}</Body>
          <Body>Your answer · {row.answer || 'Skipped'}</Body>
          {row.correct === null && <View style={styles.actions}>
            <Field label={'Marks out of ' + row.marks} value={marks[row.question_id] ?? String(row.awarded_marks ?? '')}
              keyboardType="number-pad" maxLength={3} editable={!busy && !readOnly}
              onChangeText={(value) => setMarks({ ...marks, [row.question_id]: value })} />
            <Button label="Save mark" variant="secondary" disabled={busy || readOnly || !marks[row.question_id]?.trim()}
              onPress={async () => {
                setBusy(true); setError('');
                try {
                  const evaluated = await markStudyExam(result, row.question_id, Number(marks[row.question_id]));
                  if (evaluated) setResult(evaluated);
                  setHistory(await listStudyExamResults());
                } catch (cause) { setError(studyError(cause, 'Could not save the mark.')); }
                finally { setBusy(false); }
              }} />
          </View>}
          {row.expected_answer ? <Body>{row.expected_answer}</Body> : null}
          {row.explanation ? <Body>{row.explanation}</Body> : null}
        </View>)}
        <View style={styles.actions}>
          <Button label="Follow-up practice" variant="secondary" onPress={() => router.push(sectionHref('study', 'practice',
            { itemId: result.activity.subjectId ?? undefined }))} />
          <Button label="Review with tutor" variant="tertiary" onPress={() => router.push(sectionHref('study', 'tutor',
            { itemId: result.activity.subjectId ?? undefined }))} />
        </View>
        {result.recoveredAnswers && <View style={sharedStyles.column}>
          <Label>Recovered answers for review</Label>
          {Object.entries(result.recoveredAnswers).map(([id, answer]) => <Body key={id}>
            {result.questions.find((entry) => entry.id === id)?.prompt ?? 'Answer'} · {answer}
          </Body>)}
        </View>}
        <Button label="Close result" variant="tertiary" onPress={() => setResult(null)} />
      </View>}
      {recovered && <View style={sharedStyles.column}>
        <Label>Local answers for review</Label>
        {result && <Button label="Save recovered answers" variant="secondary" disabled={busy || readOnly} onPress={() => void recoverLateAnswers()} />}
        {Object.entries(recovered.answers).map(([id, answer]) => <Body key={id}>
          {result?.questions.find((entry) => entry.id === id)?.prompt ?? 'Answer'} · {answer}
        </Body>)}
      </View>}
      {history.length === 0 && !result && <Body>Completed attempts will appear here.</Body>}
      {history.map((entry) => <Button key={entry.id} label={entry.title + ' · ' + (entry.pendingReview ? 'Pending review' : entry.score + '%')}
        variant="secondary" onPress={async () => {
          try { setRecovered(null); setLoadAttemptId(entry.id); setResult(await getStudyExam(entry.id)); setError(''); }
          catch (cause) { setError(studyError(cause, 'Could not open this result.')); }
        }} />)}
    </>}
  </Panel>;
}

const styles = StyleSheet.create({ actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
