import { randomUUID } from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Body, Button, ErrorText, Field, Heading, Label, Panel, sharedStyles } from './bloom-ui';
import { UsageButton } from './usage-action';
import { requestStudyTutor } from '../lib/growth-ai';
import { questionTypeLabel, studyQuestionTypes, validateAuthoredQuestion, type ExamQuestion } from '../lib/study-exam-model';
import {
  confirmStudyExamSpecification, listStudyExamSpecifications, saveStudyConversation, saveStudyExamSpecification,
  studyError, type StudyExamSpecification,
} from '../lib/study-workspace';

const initial = (): StudyExamSpecification => ({
  title: '', scope: '', level: '', difficulty: 'steady', minutes: 45, count: 5, marks: 10,
  format: 'mixed', structure: '', source_notes: '', instructions: '',
});

export function StudyAiExamBuilder({ profileId, itemId, readOnly, onDraft }: {
  profileId: string; itemId: string; readOnly: boolean; onDraft: (spec: StudyExamSpecification, questions: ExamQuestion[]) => void;
}) {
  const [spec, setSpec] = useState(initial);
  const [saved, setSaved] = useState<{ id: string; revision: number; spec: StudyExamSpecification } | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof listStudyExamSpecifications>>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setHistory(await listStudyExamSpecifications(profileId)); }
    catch (cause) { setError(studyError(cause, 'Could not load your saved specifications.')); }
  }, [profileId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const disabled = busy || readOnly;
  function patch(changes: Partial<StudyExamSpecification>) {
    setSpec({ ...spec, ...changes }); setReady(false);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); }
    catch (cause) { setError(studyError(cause, 'Could not complete this exam draft.')); }
    finally { setBusy(false); }
  }

  return <Panel>
    <Heading>Create with AI</Heading>
    {error ? <ErrorText>{error}</ErrorText> : null}
    {history.length > 0 && <View style={styles.actions}>
      {history.map((entry) => <Button key={entry.conversation_id} label={'Resume ' + entry.specification.title}
        variant="tertiary" disabled={disabled} onPress={() => {
          setSpec(entry.specification); setSaved({ id: entry.conversation_id, revision: entry.revision, spec: entry.specification });
          setConversationId(entry.conversation_id); setReady(true);
        }} />)}
    </View>}
    {!ready && <>
      <Field label="Exam title" value={spec.title} onChangeText={(title) => patch({ title })} maxLength={120} editable={!disabled} />
      <Field label="Topics and scope" value={spec.scope} onChangeText={(scope) => patch({ scope })} maxLength={400} multiline editable={!disabled} />
      <Field label="Academic level" value={spec.level} onChangeText={(level) => patch({ level })} maxLength={100} editable={!disabled} />
      <Label>Difficulty</Label>
      <View style={styles.actions}>
        {(['gentle','steady','challenge'] as const).map((difficulty) => <Button key={difficulty}
          label={(spec.difficulty === difficulty ? '✓ ' : '') + difficulty} variant="tertiary" disabled={disabled}
          onPress={() => patch({ difficulty })} />)}
      </View>
      <Label>Question format</Label>
      <View style={styles.actions}>
        {(['mixed', ...studyQuestionTypes] as const).map((format) => <Button key={format}
          label={(spec.format === format ? '✓ ' : '') + (format === 'mixed' ? 'Mixed' : questionTypeLabel[format])}
          variant="tertiary" disabled={disabled} onPress={() => patch({ format })} />)}
      </View>
      {([['minutes', 'Duration in minutes'], ['count', 'Number of questions'], ['marks', 'Total marks']] as const).map(([key, label]) =>
        <Field key={key} label={label} value={spec[key] ? String(spec[key]) : ''} keyboardType="number-pad"
          maxLength={3} editable={!disabled} onChangeText={(value) => { if (/^\d{0,3}$/.test(value)) patch({ [key]: Number(value) }); }} />)}
      <Field label="Sections and structure (optional)" value={spec.structure} onChangeText={(structure) => patch({ structure })} maxLength={180} editable={!disabled} />
      <Field label="Sources for your review (optional)" value={spec.source_notes} onChangeText={(source_notes) => patch({ source_notes })} maxLength={160} editable={!disabled} />
      <Field label="Instructions (optional)" value={spec.instructions} onChangeText={(instructions) => patch({ instructions })} maxLength={180} editable={!disabled} />
      <Button label="Save specification for review" disabled={disabled || !itemId} busy={busy} onPress={() => void run(async () => {
        if (!spec.title.trim() || !spec.scope.trim() || !spec.level.trim()) throw new Error('Enter a title, topic scope, and academic level.');
        if (spec.minutes < 30 || spec.minutes > 240 || spec.count < 1 || spec.count > 12 || spec.marks < spec.count || spec.marks > spec.count * 100) {
          throw new Error('Use 30–240 minutes, 1–12 questions, and a valid total mark count.');
        }
        let id = conversationId;
        if (!id) {
          id = randomUUID();
          await saveStudyConversation({ id, item_id: itemId, assessment_id: null, document_id: null, title: 'Exam planning', topic: '', revision: 0 });
          setConversationId(id);
        }
        const revision = await saveStudyExamSpecification(id, saved?.revision ?? 0, spec);
        setSaved({ id, revision, spec }); setReady(true);
      })} />
      {!itemId && <Body>Choose a subject in the exam editor to save a draft.</Body>}
    </>}
    {ready && saved && <View style={sharedStyles.column}>
      <Label>{saved.spec.title} · Revision {saved.revision}</Label>
      <Body>{saved.spec.level} · {saved.spec.difficulty} · {saved.spec.minutes} min · {saved.spec.count} questions · {saved.spec.marks} marks</Body>
      <Body>{saved.spec.scope}</Body>
      <Body>{saved.spec.format === 'mixed' ? 'Mixed formats' : questionTypeLabel[saved.spec.format]}{saved.spec.structure ? ' · ' + saved.spec.structure : ''}</Body>
      {saved.spec.source_notes ? <Body>Sources for your review · {saved.spec.source_notes}</Body> : null}
      {saved.spec.instructions ? <Body>{saved.spec.instructions}</Body> : null}
      <Body>Generated questions use general AI knowledge. Review the questions and keys in the editor before saving the exam.</Body>
      <UsageButton label={'Confirm revision ' + saved.revision + ' and generate'} feature="study_tutor" busy={busy} disabled={disabled}
        onPress={() => run(async () => {
          const requestId = await confirmStudyExamSpecification(saved.id, saved.revision);
          const response = await requestStudyTutor(requestId, saved.id, 'Generate the confirmed specification.', 'exam');
          if (response.status !== 'answered') throw new Error('The planning conversation was cleared.');
          const result = JSON.parse(response.answer) as { questions?: Omit<ExamQuestion, 'id'>[] };
          if (!Array.isArray(result.questions) || result.questions.length !== saved.spec.count) throw new Error('The generated draft is incomplete.');
          const questions = result.questions.map((question) => ({ ...question, id: randomUUID() }));
          if (questions.some(validateAuthoredQuestion)) throw new Error('Review incomplete generated questions before saving.');
          onDraft(saved.spec, questions); await load();
        })} />
      <Button label="Edit specification" variant="secondary" disabled={disabled} onPress={() => setReady(false)} />
    </View>}
  </Panel>;
}

const styles = StyleSheet.create({ actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
