import { randomUUID } from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Body, Button, ErrorText, Field, Heading, Label, Panel, sharedStyles } from './bloom-ui';
import { UsageButton } from './usage-action';
import { useUsageRequest } from '../lib/usage-request';
import { requestStudyTutor } from '../lib/growth-ai';
import { sectionHref } from './study-workflow-config';
import { getCurrentDeviceIdentity } from '../lib/devices';
import { trackEvent } from '../lib/analytics';
import type { GrowthItem } from '../lib/growth-modules';
import { answerStudyPractice, finishStudyPractice, getStudyPractice, importGeneratedStudyPractice, saveStudyConversation, startStudyPractice, studyError, type StudyPracticeSet } from '../lib/study-workspace';

export function StudyGradedPractice({ subjectId, profileId, subjects, readOnly, onSaved }: {
  subjectId?: string; profileId: string; subjects: GrowthItem[]; readOnly: boolean; onSaved: () => void;
}) {
  const [selected, setSelected] = useState(subjectId ?? '');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<string | null>(null);
  const [minutes, setMinutes] = useState('5');
  const [options, setOptions] = useState(false);
  const [set, setSet] = useState<StudyPracticeSet | null>(null);
  const [summary, setSummary] = useState<StudyPracticeSet | null>(null);
  const [feedbackId, setFeedbackId] = useState('');
  const [answer, setAnswer] = useState('');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const { run, retrying } = useUsageRequest();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [prompt, setPrompt] = useState(false);
  const request = useRef(0);
  const inFlight = useRef(false);
  const retry = useRef<{ signature: string; id: string } | null>(null);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    const sequence = ++request.current;
    try {
      const data = await getStudyPractice();
      if (request.current === sequence) setSet(data);
    } catch (cause) {
      if (request.current === sequence) setError(studyError(cause, 'Could not load your open practice set.'));
    }
  }, []);
  useFocusEffect(useCallback(() => { void refresh(); return () => { request.current++; }; }, [refresh]));

  async function execute(signature: string, action: (id: string) => Promise<StudyPracticeSet | null>, success: (next: StudyPracticeSet | null) => void) {
    if (inFlight.current || readOnly) return;
    inFlight.current = true; request.current++; setBusy(true); setError('');
    if (retry.current?.signature !== signature) retry.current = { signature, id: randomUUID() };
    let conflict = false;
    try {
      const next = await action(retry.current.id);
      retry.current = null;
      success(next);
    } catch (cause) {
      const message = studyError(cause, 'Could not save this practice activity.');
      conflict = /changed on another device|active Study activity/i.test(message);
      setError(message);
    } finally {
      inFlight.current = false; setBusy(false);
      if (conflict) void refresh();
    }
  }

  function start() {
    const parsed = Number(minutes);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 30) { setError('Enter 1 to 30 minutes.'); return; }
    void execute(JSON.stringify(['start', selected, topic, difficulty, parsed]), async (operation) =>
      startStudyPractice({ subjectId: selected || null, topic, difficulty, minutes: parsed,
        device: await getCurrentDeviceIdentity(profileId), operation }), (next) => {
      if (!next) { setPrompt(true); return; }
      void trackEvent('activity_started', { pillar: 'study' });
      setPrompt(false); setSummary(null); setSet(next); setFeedbackId(''); setAnswer('');
    });
  }

  const nextQuestion = set?.questions.find((question) => !set.responses[question.id]);
  const feedback = feedbackId ? set?.responses[feedbackId] : null;
  const totalAnswered = set ? Object.keys(set.responses).length : 0;
  const blocked = busy || readOnly;
  return <Panel>
    <Heading>Practice & Review</Heading>
    {error ? <ErrorText>{error}</ErrorText> : null}
    {!set && <>
      {summary && <View style={sharedStyles.column}>
        <Label>Practice complete</Label>
        <Body>{Object.values(summary.responses).filter((entry) => entry.correct).length} of {summary.questions.length} matched the saved answers.</Body>
        <Body>{summary.mastery === null ? 'Mastery is still unknown. Complete more distinct graded questions.'
          : 'Current mastery estimate · ' + summary.mastery + '%'}</Body>
        <Body>{summary.activity.reward?.status === 'awarded' ? summary.activity.reward.minutes + ' minutes of screen time earned.'
          : summary.activity.reward?.status === 'pending' ? 'Screen-time reward is pending approval.' : 'This set earned no screen-time credit.'}</Body>
        <Button label="Review mistakes with tutor" variant="secondary" onPress={() => router.push(sectionHref('study', 'tutor',
          { itemId: summary.activity.subjectId ?? undefined }))} />
      </View>}
      <Body>{minutes} minutes · up to five questions from your saved practice and reviews</Body>
      {(options || prompt) && <View style={sharedStyles.column}>
        <Field label="Topic (optional)" value={topic} onChangeText={setTopic} maxLength={120} editable={!blocked} />
        <View style={styles.actions}>
          <Button label={selected ? 'All subjects' : '✓ All subjects'} variant="tertiary" disabled={blocked} onPress={() => setSelected('')} />
          {subjects.map((subject) => <Button key={subject.id} label={(selected === subject.id ? '✓ ' : '') + subject.title}
            variant="tertiary" disabled={blocked} onPress={() => setSelected(subject.id)} />)}
        </View>
        <View style={styles.actions}>
          {[null, 'gentle', 'steady', 'challenge'].map((level) => <Button key={level ?? 'any'}
            label={(level === difficulty ? '✓ ' : '') + (level ?? 'Any difficulty')} variant="tertiary" disabled={blocked} onPress={() => setDifficulty(level)} />)}
        </View>
        <Field label="Minutes" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" editable={!blocked} />
      </View>}
      {prompt && <View style={sharedStyles.column}>
        <Body>No saved questions match. Enter a topic for five questions using general AI knowledge, or author a question below.</Body>
        <UsageButton feature="study_tutor" replay={retrying} label="Generate and start practice" busy={busy} disabled={blocked || !topic.trim()}
          onPress={() => execute(JSON.stringify(['generate', selected, topic, difficulty]), async (operation) => {
            let id = conversationId;
            if (!id) {
              id = randomUUID();
              await saveStudyConversation({ id, item_id: selected || null, assessment_id: null, document_id: null,
                title: 'Practice questions', topic: topic.trim(), revision: 0 });
              setConversationId(id);
            }
            const questionSpec = JSON.stringify({ purpose: 'practice', topic: topic.trim(), count: 5, format: 'short_answer',
              difficulty: difficulty ?? 'steady', subject: subjects.find((entry) => entry.id === selected)?.title ?? '' });
            await run([id, questionSpec], async (requestId) => {
              const response = await requestStudyTutor(requestId, id, questionSpec, 'practice');
              if (response.status !== 'answered') throw new Error('Practice generation was cleared.');
              await importGeneratedStudyPractice(requestId, selected || null, topic.trim());
            });
            return startStudyPractice({ subjectId: selected || null, topic, difficulty, minutes: Number(minutes),
              device: await getCurrentDeviceIdentity(profileId), operation });
          }, (next) => {
            if (!next) { setError('No usable practice questions were saved.'); return; }
            void trackEvent('activity_started', { pillar: 'study' });
            setSet(next); setPrompt(false); setSummary(null); setFeedbackId(''); setAnswer('');
          })} />
      </View>}
      <View style={styles.actions}>
        <Button label="Start Practice" disabled={blocked} busy={busy} onPress={start} />
        {!prompt && <Button label={options ? 'Hide options' : 'Practice options'} variant="secondary" onPress={() => setOptions(!options)} />}
      </View>
    </>}
    {set && <>
      <Body>{totalAnswered} of {set.questions.length} answered</Body>
      {feedback ? <>
        <Label>{feedback.correct ? 'Answer matched' : 'Compare with the saved answer'}</Label>
        <Body>{feedback.expected}</Body>
        {feedback.explanation ? <Body>{feedback.explanation}</Body> : null}
        {nextQuestion && <Button label="Next question" onPress={() => setFeedbackId('')} />}
      </> : nextQuestion ? <>
        <Label>{nextQuestion.prompt}</Label>
        <Field label="Your answer" value={answer} onChangeText={setAnswer} multiline maxLength={3000} editable={!blocked} />
        <Button label="Check answer" disabled={blocked || !answer.trim()} busy={busy} onPress={() =>
          void execute(JSON.stringify([set.activity.id, nextQuestion.id, answer]),
            (id) => answerStudyPractice(set, nextQuestion.id, answer, id),
            (next) => { setSet(next); setFeedbackId(nextQuestion.id); setAnswer(''); })} />
      </> : null}
      {!nextQuestion && <Button label="Finish practice" disabled={blocked} busy={busy} onPress={() =>
        void execute('finish', () => finishStudyPractice(set), (next) => {
          if (next) void trackEvent('activity_completed', { pillar: 'study' });
          setSummary(next); setSet(null); onSaved();
        })} />}
      <Button label="Cancel practice" variant="tertiary" disabled={blocked} onPress={() =>
        void execute('cancel', () => finishStudyPractice(set, true), () => { setSet(null); setAnswer(''); setFeedbackId(''); onSaved(); })} />
    </>}
  </Panel>;
}

const styles = StyleSheet.create({ actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
