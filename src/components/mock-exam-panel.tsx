import { usageRequestFailed } from '../lib/usage-request';
import { UsageButton } from './usage-action';
import { getAppLocale } from '../lib/locale-context';
import { randomUUID } from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Switch, StyleSheet, View } from 'react-native';
import { Body, Button, ErrorText, Eyebrow, Field, Label, Panel, sharedStyles } from './bloom-ui';
import { loadGrowthAiPreferences, saveGrowthAiPreferences } from '../lib/growth-ai';
import { deleteGrowthRecord, requestMockExamAssessment, saveGrowthRecord, saveMockExamAttempt, updateGrowthRecord, type GrowthDocument, type GrowthItem, type GrowthRecord } from '../lib/growth-modules';
import { StudyAiExamBuilder } from './study-ai-exam-builder';
import { StudyExamAttemptPanel } from './study-exam-attempt';
import { isChoiceQuestion, isWrittenQuestion, mergeExamAnswerKey, parseExamQuestionPaste, questionTypeLabel,
  studyQuestionTypes, validateAuthoredQuestion, type ExamQuestion, type QuestionType } from '../lib/study-exam-model';
import { createProtectedKeyValueStorage, isProtectedStorageSupported } from '../lib/protected-storage';
import { readStudyMaterial, studyWorkspaceEnabled } from '../lib/study-workspace';
import { useAuth } from '../lib/auth';
import { useBloomTheme } from '../lib/theme-context';

const builderDraftStorage = studyWorkspaceEnabled
  ? isProtectedStorageSupported() ? createProtectedKeyValueStorage() : null : AsyncStorage;

type ExamDefinition = { version: 1; time_limit_minutes: number; questions: ExamQuestion[] };
type AttemptResult = { score: number; results: { question_id: string; answer: string; correct?: boolean; score?: number;
  expected_answer?: string; explanation: string; uncertainty?: string }[]; duration_seconds: number; uncertainty?: string };

function parseExam(record: GrowthRecord): ExamDefinition | null {
  try {
    const value = JSON.parse(record.body) as Partial<ExamDefinition>;
    if (value.version !== 1 || !Array.isArray(value.questions) || value.questions.length < 1 || value.questions.length > 50) return null;
    if (value.questions.some((question) => !question || typeof question.id !== 'string' || typeof question.prompt !== 'string'
      || !studyQuestionTypes.includes(question.type))) return null;
    return { version: 1, time_limit_minutes: Number(value.time_limit_minutes) || 30, questions: value.questions as ExamQuestion[] };
  } catch { return null; }
}

function isExamQuestion(value: unknown): value is ExamQuestion {
  if (!value || typeof value !== 'object') return false;
  const question = value as Partial<ExamQuestion>;
  return typeof question.id === 'string' && question.id.length <= 128
    && Boolean(question.type && studyQuestionTypes.includes(question.type))
    && typeof question.prompt === 'string' && question.prompt.length <= 1000
    && Array.isArray(question.options) && question.options.length <= 6
    && question.options.every((option) => typeof option === 'string' && option.length <= 500)
    && typeof question.expected_answer === 'string' && question.expected_answer.length <= 1000
    && typeof question.rubric === 'string' && question.rubric.length <= 2000
    && typeof question.explanation === 'string' && question.explanation.length <= 1500;
}

export function MockExamPanel({ profileId, items, records, documents = [], initialItemId, recoverActive, readOnly, onSaved }: {
  profileId: string; items: GrowthItem[]; records: GrowthRecord[]; documents?: GrowthDocument[]; initialItemId?: string; recoverActive?: boolean; readOnly: boolean; onSaved: () => void;
}) {
  const { childProfile } = useAuth();
  const { theme } = useBloomTheme();
  const studyItems = useMemo(() => items.filter((item) => item.module_id === 'study' && item.state !== 'archived'
    && ['subject', 'course', 'lesson', 'assignment'].includes(item.item_type)), [items]);
  const [itemId, setItemId] = useState(initialItemId ?? studyItems[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [sourceReference, setSourceReference] = useState('');
  const [timeLimit, setTimeLimit] = useState(studyWorkspaceEnabled ? '45' : '30');
  const [aiBuilder, setAiBuilder] = useState(false);
  const [serverActive, setServerActive] = useState(false);
  const [requestedExam, setRequestedExam] = useState<{ id: string; operation: string } | null>(null);
  const [questionType, setQuestionType] = useState<QuestionType>('multiple_choice');
  const [prompt, setPrompt] = useState('');
  const [optionsText, setOptionsText] = useState('');
  const [expectedAnswer, setExpectedAnswer] = useState('');
  const [rubric, setRubric] = useState('');
  const [explanation, setExplanation] = useState('');
  const [marks, setMarks] = useState('1');
  const [questionTopic, setQuestionTopic] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [importType, setImportType] = useState<'questions' | 'answers' | null>(null);
  const [pasted, setPasted] = useState('');
  const [importPreview, setImportPreview] = useState<ExamQuestion[] | null>(null);
  const [draftQuestions, setDraftQuestions] = useState<ExamQuestion[]>([]);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [activeExamId, setActiveExamId] = useState<string | null>(null);
  const [activeQuestion, setActiveQuestion] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [startTime, setStartTime] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [aiConsent, setAiConsent] = useState(false);
  const [adultAttested, setAdultAttested] = useState(false);
  const [parentEnabled, setParentEnabled] = useState(false);
  const [parentEligible, setParentEligible] = useState(false);
  const [parentConsent, setParentConsent] = useState(false);
  const [editingExam, setEditingExam] = useState<GrowthRecord | null>(null);
  const [confirmDeleteExam, setConfirmDeleteExam] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadedDraftKey, setLoadedDraftKey] = useState<string | null>(null);
  const pendingRequest = useRef<{ signature: string; requestId: string } | null>(null);
  const pendingSave = useRef<{ signature: string; requestId: string } | null>(null);
  const draftKey = profileId && builderDraftStorage
    ? (studyWorkspaceEnabled ? 'bloom.study.exam.builder.v2.' + profileId + '.' + (initialItemId ?? 'all') : 'bloom.mock-exam-builder-draft.v1:' + profileId)
    : null;
  const finishServerAttempt = useCallback(() => { setRequestedExam(null); onSaved(); }, [onSaved]);

  const exams = useMemo(() => records.filter((record) => record.kind === 'exam' && (!initialItemId || record.item_id === initialItemId || items.some((item) => item.id === record.item_id && item.parent_id === initialItemId))).flatMap((record) => {
    const definition = parseExam(record);
    return definition ? [{ record, definition }] : [];
  }), [initialItemId, items, records]);
  const attempts = useMemo(() => records.filter((record) => record.kind === 'exam_attempt'), [records]);
  const active = studyWorkspaceEnabled ? undefined : exams.find((exam) => exam.record.id === activeExamId);
  const current = active?.definition.questions[activeQuestion];
  const hasShortAnswer = Boolean(active?.definition.questions.some((question) => question.type === 'short_answer'));
  const examsNeedAi = exams.some(({ definition }) => definition.questions.some((question) => question.type === 'short_answer'));
  const consentReady = Boolean(aiConsent && (childProfile
    ? parentEnabled && parentEligible && parentConsent
    : adultAttested));
  const elapsed = startTime === null ? 0 : Math.max(0, Math.floor((tick - startTime) / 1000));
  const timeLeft = active ? Math.max(0, active.definition.time_limit_minutes * 60 - elapsed) : 0;
  const timeExpired = Boolean(active && timeLeft === 0);
  const examAttempts = attempts.flatMap((record) => record.metadata.exam_id
    ? [{ record, examId: String(record.metadata.exam_id), parsed: parseAttempt(record) }]
    : []);

  useEffect(() => {
    let activeRequest = true;
    if (readOnly || !draftKey) return () => { activeRequest = false; };
    void builderDraftStorage!.getItem(draftKey).then((raw) => {
      if (!activeRequest) return;
      if (raw && raw.length <= 250_000) {
        try {
          const saved: unknown = JSON.parse(raw);
          if (saved && typeof saved === 'object' && 'version' in saved && saved.version === 1) {
            const value = saved as Record<string, unknown>;
            if (Array.isArray(value.draftQuestions) && value.draftQuestions.length <= 50 && value.draftQuestions.every(isExamQuestion)) {
              setDraftQuestions(value.draftQuestions);
            }
            if (!initialItemId && typeof value.itemId === 'string' && studyItems.some((item) => item.id === value.itemId)) setItemId(value.itemId);
            if (typeof value.title === 'string' && value.title.length <= 120) setTitle(value.title);
            if (typeof value.sourceReference === 'string' && value.sourceReference.length <= 300) setSourceReference(value.sourceReference);
            if (typeof value.timeLimit === 'string' && value.timeLimit.length <= 3) setTimeLimit(value.timeLimit);
            if (typeof value.questionType === 'string' && studyQuestionTypes.includes(value.questionType as QuestionType)) setQuestionType(value.questionType as QuestionType);
            if (typeof value.prompt === 'string' && value.prompt.length <= 1000) setPrompt(value.prompt);
            if (typeof value.optionsText === 'string' && value.optionsText.length <= 1000) setOptionsText(value.optionsText);
            if (typeof value.expectedAnswer === 'string' && value.expectedAnswer.length <= 1000) setExpectedAnswer(value.expectedAnswer);
            if (typeof value.rubric === 'string' && value.rubric.length <= 2000) setRubric(value.rubric);
            if (typeof value.explanation === 'string' && value.explanation.length <= 1500) setExplanation(value.explanation);
            if (typeof value.marks === 'string' && value.marks.length <= 3) setMarks(value.marks);
            if (typeof value.questionTopic === 'string' && value.questionTopic.length <= 120) setQuestionTopic(value.questionTopic);
            if (typeof value.editingQuestionId === 'string' && Array.isArray(value.draftQuestions)
              && value.draftQuestions.some((question) => isExamQuestion(question) && question.id === value.editingQuestionId)) setEditingQuestionId(value.editingQuestionId);
            if (typeof value.editingExamId === 'string') {
              const savedExam = exams.find((exam) => exam.record.id === value.editingExamId);
              if (savedExam) setEditingExam(savedExam.record);
            }
            const activeExam = !studyWorkspaceEnabled && typeof value.activeExamId === 'string' ? exams.find((exam) => exam.record.id === value.activeExamId) : null;
            if (activeExam && typeof value.startTime === 'number' && Number.isFinite(value.startTime)
              && value.startTime > 0 && value.startTime <= Date.now() + 60_000) {
              setActiveExamId(activeExam.record.id);
              if (typeof value.activeQuestion === 'number' && Number.isInteger(value.activeQuestion)
                && value.activeQuestion >= 0 && value.activeQuestion < activeExam.definition.questions.length) setActiveQuestion(value.activeQuestion);
              if (value.answers && typeof value.answers === 'object' && !Array.isArray(value.answers)) {
                const allowedQuestionIds = new Set(activeExam.definition.questions.map((question) => question.id));
                const nextAnswers: Record<string, string> = {};
                for (const [questionId, answer] of Object.entries(value.answers)) {
                  if (allowedQuestionIds.has(questionId) && typeof answer === 'string' && answer.length <= 3000) nextAnswers[questionId] = answer;
                }
                setAnswers(nextAnswers);
              }
              setStartTime(value.startTime);
            }
          }
        } catch { /* Ignore an unreadable local mock-exam draft. */ }
      }
      setLoadedDraftKey(draftKey);
    }).catch(() => { if (activeRequest) setLoadedDraftKey(draftKey); });
    return () => { activeRequest = false; };
  }, [draftKey, exams, initialItemId, readOnly, studyItems]);

  useEffect(() => {
    if (readOnly || !draftKey || loadedDraftKey !== draftKey) return;
    const hasDraft = Boolean(title || sourceReference || prompt || optionsText || expectedAnswer || rubric || explanation
      || draftQuestions.length || editingExam || activeExamId || startTime);
    if (!hasDraft) {
      void builderDraftStorage!.removeItem(draftKey).catch(() => undefined);
      return;
    }
    const serialized = JSON.stringify({ version: 1, itemId, title, sourceReference, timeLimit, questionType, prompt, optionsText,
      expectedAnswer, rubric, explanation, marks, questionTopic, draftQuestions, editingQuestionId, editingExamId: editingExam?.id ?? null,
      activeExamId, activeQuestion, answers, startTime });
    if (serialized.length <= 250_000) void builderDraftStorage!.setItem(draftKey, serialized).catch(() => undefined);
  }, [draftKey, draftQuestions, editingExam, editingQuestionId, explanation, expectedAnswer, itemId, loadedDraftKey, optionsText,
    activeExamId, activeQuestion, answers, marks, questionTopic, prompt, questionType, readOnly, rubric, sourceReference, startTime, timeLimit, title]);

  useEffect(() => {
    let currentRequest = true;
    if (!profileId) return () => { currentRequest = false; };
    void loadGrowthAiPreferences(profileId, 'study').then((preferences) => {
      if (!currentRequest) return;
      setAiConsent(preferences?.sharing_consent ?? false);
      setAdultAttested(preferences?.adult_attested ?? false);
      setParentEnabled(preferences?.parent_enabled ?? false);
      setParentEligible(preferences?.minor_eligible_attested ?? false);
      setParentConsent(preferences?.parent_sharing_consent ?? false);
    }).catch(() => { if (currentRequest) setError('Could not load Study AI consent.'); });
    return () => { currentRequest = false; };
  }, [profileId]);

  useEffect(() => {
    if (startTime === null) return;
    const immediate = setTimeout(() => setTick(Date.now()), 0);
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => { clearTimeout(immediate); clearInterval(timer); };
  }, [startTime]);

  function addQuestion() {
    const options = optionsText.split('\n').map((value) => value.trim()).filter(Boolean);
    if (!editingQuestionId && draftQuestions.length >= 50) { setError('An exam can have up to 50 questions.'); return; }
    const key = questionType === 'multiple_selection' ? expectedAnswer.split('\n').map((value) => value.trim()).filter(Boolean).join('\n')
      : questionType === 'true_false' ? expectedAnswer.trim().toLowerCase() : expectedAnswer.trim();
    const nextQuestion = {
      id: editingQuestionId ?? randomUUID(), type: questionType, prompt: prompt.trim(), options: isChoiceQuestion(questionType) ? options : [],
      expected_answer: key, rubric: rubric.trim(), explanation: explanation.trim(),
      ...(studyWorkspaceEnabled ? { marks: Number(marks), topic: questionTopic.trim() } : {}),
    };
    const problem = validateAuthoredQuestion(nextQuestion);
    if (problem) { setError(problem); return; }
    setDraftQuestions((currentQuestions) => editingQuestionId
      ? currentQuestions.map((question) => question.id === editingQuestionId ? nextQuestion : question)
      : [...currentQuestions, nextQuestion]);
    setEditingQuestionId(null); setPrompt(''); setOptionsText(''); setExpectedAnswer(''); setRubric(''); setExplanation(''); setMarks('1'); setQuestionTopic(''); setError(null);
  }

  function editQuestion(question: ExamQuestion) {
    setEditingQuestionId(question.id); setQuestionType(question.type); setPrompt(question.prompt);
    setOptionsText(question.options.join('\n')); setExpectedAnswer(question.expected_answer);
    setMarks(String(question.marks ?? 1)); setQuestionTopic(question.topic ?? '');
    setRubric(question.rubric); setExplanation(question.explanation); setError(null);
  }

  async function saveExam() {
    const minutes = Number(timeLimit);
    if (!title.trim() || !sourceReference.trim() || !itemId || draftQuestions.length === 0
      || !Number.isInteger(minutes) || minutes < (studyWorkspaceEnabled ? 30 : 1) || minutes > 240) {
      setError('Add a title, source or rubric reference, Study item, 1–50 questions, and a ' + (studyWorkspaceEnabled ? '30' : '1') + '–240 minute time limit.'); return;
    }
    if (studyWorkspaceEnabled) {
      const invalid = draftQuestions.findIndex((question) => Boolean(validateAuthoredQuestion(question)));
      if (invalid >= 0) { setError('Review question ' + (invalid + 1) + ' before saving. ' + validateAuthoredQuestion(draftQuestions[invalid])); return; }
    }
    if (JSON.stringify({ version: 1, time_limit_minutes: minutes, questions: draftQuestions }).length > 9500) {
      setError('This exam is too large to save. Shorten the question text or create a second exam.'); return;
    }
    const body = JSON.stringify({ version: 1, time_limit_minutes: minutes, questions: draftQuestions });
    const metadata = { source_reference: sourceReference.trim() };
    const signature = JSON.stringify([itemId, title.trim(), body, metadata]);
    if (!editingExam && pendingSave.current?.signature !== signature) pendingSave.current = { signature, requestId: randomUUID() };
    setBusy(true); setError(null); setNotice(null);
    try {
      if (editingExam) await updateGrowthRecord(editingExam.id, title.trim(), body, metadata);
      else await saveGrowthRecord({ moduleId: 'study', itemId, kind: 'exam', title: title.trim(), body,
        metadata, requestId: pendingSave.current!.requestId });
      if (draftKey) await builderDraftStorage!.removeItem(draftKey).catch(() => undefined);
      pendingSave.current = null; setEditingExam(null); setTitle(''); setSourceReference(''); setDraftQuestions([]);
      setNotice(editingExam ? 'Mock exam updated.' : 'Mock exam saved. Its source or rubric reference stays with the review history.'); onSaved();
    } catch { setError('Could not save the mock exam. Your draft remains available to retry.'); }
    finally { setBusy(false); }
  }

  function moveQuestion(position: number, movement: number) {
    setDraftQuestions((questions) => {
      const next = [...questions];
      [next[position], next[position + movement]] = [next[position + movement], next[position]];
      return next;
    });
  }

  function editExam(record: GrowthRecord, definition: ExamDefinition) {
    setEditingExam(record); setItemId(record.item_id ?? ''); setTitle(record.title);
    setSourceReference(String(record.metadata.source_reference ?? '')); setTimeLimit(String(definition.time_limit_minutes));
    setDraftQuestions(definition.questions); setError(null); setNotice(null);
  }

  async function removeExam(record: GrowthRecord) {
    setBusy(true); setError(null); setNotice(null);
    try {
      await deleteGrowthRecord(record.id);
      setConfirmDeleteExam(null);
      if (editingExam?.id === record.id) { setEditingExam(null); setTitle(''); setSourceReference(''); setDraftQuestions([]); }
      setNotice('Mock exam deleted. Completed attempts remain in your Study history.'); onSaved();
    } catch { setError('Could not delete this mock exam.'); }
    finally { setBusy(false); }
  }

  async function saveAiConsent(enabled: boolean) {
    setBusy(true); setError(null); setNotice(null);
    try {
      await saveGrowthAiPreferences('study', enabled, childProfile ? false : enabled);
      setAiConsent(enabled); setAdultAttested(childProfile ? false : enabled);
      setNotice(enabled ? 'Study AI consent saved.' : 'Study AI consent turned off.');
    } catch { setError('Study AI consent could not be saved. Check parent settings and eligibility.'); }
    finally { setBusy(false); }
  }

  function start(examId: string) {
    if (studyWorkspaceEnabled) {
      setRequestedExam((current) => current?.id === examId ? { ...current } : { id: examId, operation: randomUUID() });
      return;
    }
    const startedAt = clockNow();
    setActiveExamId(examId); setActiveQuestion(0); setAnswers({}); setStartTime(startedAt); setTick(startedAt); pendingRequest.current = null;
    setError(null); setNotice(null);
  }

  async function submit() {
    if (!active || !startTime) return;
    if (hasShortAnswer && !consentReady) { setError('Short-answer assessment needs Study AI consent. Turn it on below first.'); return; }
    setBusy(true); setError(null); setNotice(null);
    const signature = JSON.stringify([active.record.id, answers]);
    if (pendingRequest.current?.signature !== signature) pendingRequest.current = { signature, requestId: randomUUID() };
    try {
      const result = hasShortAnswer
        ? await requestMockExamAssessment(pendingRequest.current.requestId, active.record.id, answers, elapsed)
        : await saveMockExamAttempt(active.record.id, answers, elapsed, pendingRequest.current.requestId);
      setActiveExamId(null); setStartTime(null); setAnswers({}); setActiveQuestion(0);
      setNotice(`Attempt saved · ${result.score}% suggested result. ${hasShortAnswer ? 'Short-answer results are AI suggestions; review the explanations and uncertainty.' : 'Objective answers were checked against this exam’s saved key.'}`);
      pendingRequest.current = null; onSaved();
    } catch (cause) {
      if (hasShortAnswer && pendingRequest.current && await usageRequestFailed(pendingRequest.current.requestId)) pendingRequest.current = null;
      setError(cause instanceof Error ? cause.message : 'Could not submit this exam. Your answers remain available to retry.');
    } finally { setBusy(false); }
  }

  return <>
    {(studyWorkspaceEnabled || recoverActive) && <StudyExamAttemptPanel profileId={profileId} requestedExam={requestedExam}
      readOnly={readOnly} onActive={setServerActive} onSaved={finishServerAttempt} />}
    {studyWorkspaceEnabled && !serverActive && <Panel>
      <View style={styles.choiceRow}>
        <Button label="Manual editor" variant={!aiBuilder ? 'primary' : 'secondary'} onPress={() => setAiBuilder(false)} />
        <Button label="Create with AI" variant={aiBuilder ? 'primary' : 'secondary'} onPress={() => setAiBuilder(true)} />
      </View>
    </Panel>}
    {studyWorkspaceEnabled && !serverActive && aiBuilder && <StudyAiExamBuilder profileId={profileId} itemId={itemId}
      readOnly={readOnly} onDraft={(spec, questions) => {
        setTitle(spec.title); setTimeLimit(String(spec.minutes)); setSourceReference('General AI knowledge · review before use');
        setDraftQuestions(questions); setEditingExam(null); setAiBuilder(false); setNotice('AI draft loaded for review.');
      }} />}
    {!serverActive && !aiBuilder && <Panel>
    <Eyebrow>{studyWorkspaceEnabled ? 'Create a manual mock exam' : 'Mock exams and review'}</Eyebrow>
    <Body>Create a focused, timed practice attempt using your own source-linked answer key or rubric. Objective questions are checked against your key. {studyWorkspaceEnabled ? 'Written responses are saved for manual review.' : 'Short-answer scores are AI suggestions and may be uncertain.'}</Body>
    {studyItems.length > 0 && <View style={styles.choiceRow}>{studyItems.map((item) => <Button key={item.id}
      label={`${itemId === item.id ? '✓ ' : ''}${item.title}`} variant="tertiary" disabled={busy || readOnly}
      onPress={() => setItemId(item.id)} />)}</View>}
    {!active && <View style={sharedStyles.column}>
      <Field label="Exam title" value={readOnly ? '' : title} onChangeText={setTitle} maxLength={120} editable={!busy && !readOnly} />
      <Field label="Source or rubric reference" value={readOnly ? '' : sourceReference} onChangeText={setSourceReference} maxLength={300} editable={!busy && !readOnly}
        placeholder="Chapter 4 notes · page 18" helperText="Link the questions to a source you can revisit." />
      <Field label="Time limit in minutes" value={readOnly ? '' : timeLimit} onChangeText={setTimeLimit} keyboardType="number-pad" editable={!busy && !readOnly} />
      <View style={styles.choiceRow}>{(studyWorkspaceEnabled ? studyQuestionTypes : (['multiple_choice', 'true_false', 'short_answer'] as const)).map((type) => <Button key={type}
        label={`${questionType === type ? '✓ ' : ''}${questionTypeLabel[type]}`}
        variant="tertiary" disabled={busy || readOnly} onPress={() => { setQuestionType(type); setError(null); }} />)}</View>
      <Field label="Question" value={readOnly ? '' : prompt} onChangeText={setPrompt} maxLength={1000} multiline editable={!busy && !readOnly} />
      {isChoiceQuestion(questionType) && <Field label="Answer choices (one per line)" value={readOnly ? '' : optionsText} onChangeText={setOptionsText} maxLength={1000} multiline editable={!busy && !readOnly} />}
      <Field label={isWrittenQuestion(questionType) ? 'Expected answer (optional)' : questionType === 'multiple_selection'
        ? 'Correct options (one per line)' : 'Correct answer'} value={readOnly ? '' : expectedAnswer} onChangeText={setExpectedAnswer}
        multiline={questionType === 'multiple_selection' || isWrittenQuestion(questionType)} maxLength={1000} editable={!busy && !readOnly} />
      {isWrittenQuestion(questionType) && <Field label="Marking rubric" value={readOnly ? '' : rubric} onChangeText={setRubric} maxLength={2000} multiline editable={!busy && !readOnly} />}
      <Field label="Explanation shown in review" value={readOnly ? '' : explanation} onChangeText={setExplanation} maxLength={1500} multiline editable={!busy && !readOnly} />
      {studyWorkspaceEnabled && <>
        <Field label="Marks" value={marks} onChangeText={setMarks} keyboardType="number-pad" maxLength={3} editable={!busy && !readOnly} />
        <Field label="Topic (optional)" value={questionTopic} onChangeText={setQuestionTopic} maxLength={120} editable={!busy && !readOnly} />
      </>}
      <Button label={editingQuestionId ? 'Save question changes' : 'Add question to draft'} variant="secondary" disabled={busy || readOnly} onPress={addQuestion} />
      {!readOnly && draftQuestions.length > 0 && <View style={sharedStyles.column}>
        <Label>Draft questions · {draftQuestions.length}{studyWorkspaceEnabled ? ' · ' + draftQuestions.reduce((sum, question) => sum + (question.marks ?? 1), 0) + ' marks' : ''}</Label>
        {draftQuestions.map((question, index) => <View key={question.id} style={[styles.record, { borderTopColor: theme.colors.border }]}>
          <View style={sharedStyles.grow}><Label>{index + 1}. {question.prompt}</Label><Body>{questionTypeLabel[question.type]}{studyWorkspaceEnabled ? ' · ' + (question.marks ?? 1) + ' marks' : ''}</Body></View>
          {studyWorkspaceEnabled && <View style={styles.choiceRow}>
            <Button label="Duplicate" variant="tertiary" disabled={busy || readOnly || draftQuestions.length >= 50} onPress={() =>
              setDraftQuestions((questions) => [...questions.slice(0, index + 1), { ...question, id: randomUUID() }, ...questions.slice(index + 1)])} />
            <Button label="Move up" variant="tertiary" disabled={busy || readOnly || index === 0} onPress={() => moveQuestion(index, -1)} />
            <Button label="Move down" variant="tertiary" disabled={busy || readOnly || index === draftQuestions.length - 1} onPress={() => moveQuestion(index, 1)} />
          </View>}
          <Button label="Edit" variant="tertiary" disabled={busy || readOnly} onPress={() => editQuestion(question)} />
          <Button label="Remove" variant="tertiary" disabled={busy || readOnly} onPress={() => {
            setDraftQuestions((currentQuestions) => currentQuestions.filter((entry) => entry.id !== question.id));
            if (editingQuestionId === question.id) setEditingQuestionId(null);
          }} />
        </View>)}
      </View>}
      {studyWorkspaceEnabled && <View style={sharedStyles.column}>
        <View style={styles.choiceRow}>
          <Button label="Paste questions" variant="tertiary" disabled={busy || readOnly} onPress={() => { setImportType('questions'); setPasted(''); setImportPreview(null); }} />
          <Button label="Paste answer key" variant="tertiary" disabled={busy || readOnly || !draftQuestions.length} onPress={() => {
            setImportType('answers'); setPasted(''); setImportPreview(null);
          }} />
          <Button label={showPreview ? 'Close preview' : 'Preview exam'} variant="tertiary" disabled={!draftQuestions.length}
            onPress={() => setShowPreview(!showPreview)} />
        </View>
        {showPreview && draftQuestions.map((question, index) => <View key={question.id} style={[styles.record, { borderTopColor: theme.colors.border }]}>
          <Label>{index + 1}. {question.prompt}</Label>
          {question.options.map((choice) => <Body key={choice}>{choice}</Body>)}
        </View>)}
        {importType && <View style={sharedStyles.column}>
          <View style={styles.choiceRow}>
            {documents.filter((document) => document.format === 'pdf' && ['ready','partial'].includes(document.study_processing_status ?? '')).map((document) =>
              <Button key={document.id} label={'Load text from ' + document.title} variant="tertiary" disabled={busy || readOnly} onPress={async () => {
                setBusy(true); setError(null);
                try {
                  const excerpts = await readStudyMaterial(document.id);
                  if (!excerpts.length) throw new Error('No readable text is available.');
                  const text = excerpts.map((entry) => entry.text).join('\n\n');
                  setPasted(text.slice(0, 10000)); setImportPreview(null);
                  setNotice('Review the extracted text. Separate questions with blank lines or put one key entry on each line.');
                } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not open the processed PDF.'); }
                finally { setBusy(false); }
              }} />)}
          </View>
          <Field label={importType === 'questions' ? 'Questions separated by blank lines' : 'One answer per question, in order'}
            value={pasted} onChangeText={(value) => { setPasted(value); setImportPreview(null); }} multiline maxLength={10000} editable={!busy && !readOnly} />
          <Button label="Preview import" variant="secondary" disabled={busy || readOnly || !pasted.trim()} onPress={() => {
            try {
              const next = importType === 'questions' ? parseExamQuestionPaste(pasted, randomUUID) : mergeExamAnswerKey(draftQuestions, pasted);
              if (importType === 'questions' && draftQuestions.length + next.length > 50) throw new Error('An exam can have up to 50 questions.');
              setImportPreview(next); setError(null);
            } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not read the pasted content.'); }
          }} />
          {importPreview && <>
            <Body>Review the imported wording, answers, and explanations before saving the exam.</Body>
            {importPreview.map((entry) => <View key={entry.id}><Label>{entry.prompt}</Label><Body>{entry.expected_answer || 'Answer needs review'}</Body></View>)}
            <Button label="Apply import" disabled={busy || readOnly} onPress={() => {
              setDraftQuestions(importType === 'questions' ? [...draftQuestions, ...importPreview] : importPreview);
              setImportType(null); setImportPreview(null); setPasted('');
            }} />
          </>}
          <Button label="Close import" variant="tertiary" onPress={() => setImportType(null)} />
        </View>}
      </View>}
      <View style={styles.row}>
        <Button label={editingExam ? 'Save exam changes' : 'Save mock exam'} onPress={() => void saveExam()} busy={busy} disabled={busy || readOnly} />
        {editingExam && <Button label="Cancel editing" variant="secondary" disabled={busy} onPress={() => {
          setEditingExam(null); setTitle(''); setSourceReference(''); setDraftQuestions([]); setError(null);
        }} />}
      </View>
    </View>}

    {active && current && <View style={sharedStyles.column}>
      <Label>{active.record.title} · Question {activeQuestion + 1} of {active.definition.questions.length}</Label>
      <Body>Practice timer · {formatClock(timeLeft)} remaining{timeExpired ? ' · time is up; submit to save this attempt' : ''}</Body>
      <Label>{current.prompt}</Label>
      {current.type === 'multiple_choice' && current.options.map((option) => <Button key={option}
        label={`${!readOnly && answers[current.id] === option ? '✓ ' : ''}${option}`} variant={!readOnly && answers[current.id] === option ? 'secondary' : 'tertiary'}
        disabled={busy || readOnly || timeExpired} onPress={() => setAnswers((currentAnswers) => ({ ...currentAnswers, [current.id]: option }))} />)}
      {current.type === 'true_false' && ['true', 'false'].map((option) => <Button key={option}
        label={`${!readOnly && answers[current.id] === option ? '✓ ' : ''}${option === 'true' ? 'True' : 'False'}`} variant="tertiary"
        disabled={busy || readOnly || timeExpired} onPress={() => setAnswers((currentAnswers) => ({ ...currentAnswers, [current.id]: option }))} />)}
      {current.type === 'short_answer' && <Field label="Your answer" value={readOnly ? '' : answers[current.id] ?? ''} onChangeText={(value) => setAnswers((currentAnswers) => ({ ...currentAnswers, [current.id]: value }))}
        multiline maxLength={3000} editable={!busy && !readOnly && !timeExpired} />}
      {!timeExpired && activeQuestion < active.definition.questions.length - 1 ? <View style={styles.row}>
        <Button label="Previous" variant="secondary" disabled={busy || readOnly || activeQuestion === 0} onPress={() => setActiveQuestion((index) => Math.max(0, index - 1))} />
        <Button label="Next question" onPress={() => setActiveQuestion((index) => index + 1)} disabled={busy || readOnly} />
      </View> : <View style={sharedStyles.column}>
        <Button label="Previous" variant="secondary" disabled={busy || readOnly || activeQuestion === 0} onPress={() => setActiveQuestion((index) => Math.max(0, index - 1))} />
        {hasShortAnswer
          ? <UsageButton feature="mock_exam_assess" replay={Boolean(error)} label="Submit attempt" onPress={submit} busy={busy} disabled={busy || readOnly} />
          : <Button label="Submit attempt" onPress={() => void submit()} busy={busy} disabled={busy || readOnly} />}
      </View>}
      <Button label="Leave this attempt" variant="tertiary" disabled={busy} onPress={() => {
        setActiveExamId(null); setStartTime(null); setActiveQuestion(0); setAnswers({}); pendingRequest.current = null;
        if (draftKey && !title && !sourceReference && draftQuestions.length === 0) void builderDraftStorage!.removeItem(draftKey).catch(() => undefined);
      }} />
    </View>}

    {!studyWorkspaceEnabled && examsNeedAi && <View style={sharedStyles.row}>
      <View style={sharedStyles.grow}><Label>{childProfile ? 'Consent to AI assessment of short answers' : 'I am an adult and consent to AI assessment of short answers'}</Label>
        <Body>The exam title, source reference, marking rubric, and short answers go to Bloom’s approved AI provider. Answers stay in your private Study history.</Body></View>
      <Switch accessibilityLabel="Consent to AI mock exam assessment" value={aiConsent} disabled={busy || readOnly}
        onValueChange={(enabled) => void saveAiConsent(enabled)} />
    </View>}
    {!studyWorkspaceEnabled && childProfile && examsNeedAi && !consentReady && <Body>Short-answer assessment also needs parent eligibility and consent in Family Space. Objective questions remain available.</Body>}
    {error && <ErrorText>{error}</ErrorText>}{notice && <Body>{notice}</Body>}
    <Label>Saved exams</Label>
    {exams.length === 0 ? <Body>Add questions and save a mock exam to begin.</Body> : exams.map(({ record, definition }) => <View key={record.id} style={[styles.record, { borderTopColor: theme.colors.border }]}>
      <Label>{record.title} · {definition.questions.length} questions · {definition.time_limit_minutes} min</Label>
      <Body>Source / rubric: {String(record.metadata.source_reference ?? 'Not set')}</Body>
      {examAttempts.filter((attempt) => attempt.examId === record.id).slice(0, 3).map(({ record: attemptRecord, parsed }) => <View key={attemptRecord.id} style={[styles.record, { borderTopColor: theme.colors.border }]}>
        <Label>{parsed ? `${parsed.score}% · ${new Date(attemptRecord.created_at).toLocaleString(getAppLocale())}` : 'Attempt saved'}</Label>
        {parsed?.uncertainty && <Body>{parsed.uncertainty}</Body>}
        {parsed?.results.map((result) => <View key={result.question_id}>
          <Body>Your answer: {result.answer || 'Skipped'}</Body>
          <Body>{result.explanation}{result.uncertainty ? ` · Uncertainty: ${result.uncertainty}` : ''}</Body>
        </View>)}
      </View>)}
      <View style={styles.row}>
        <Button label="Start timed attempt" variant="secondary" disabled={busy || readOnly || Boolean(active) || Boolean(editingExam)} onPress={() => start(record.id)} />
        <Button label="Edit" variant="tertiary" disabled={busy || readOnly || Boolean(active)} onPress={() => editExam(record, definition)} />
        <Button label="Delete" variant="tertiary" disabled={busy || readOnly || Boolean(active)} onPress={() => setConfirmDeleteExam(record.id)} />
      </View>
      {confirmDeleteExam === record.id && <View style={sharedStyles.column}>
        <Body>Delete {record.title}? Completed attempts remain in your Study history.</Body>
        <Button label="Confirm delete" variant="destructive" busy={busy} onPress={() => void removeExam(record)} />
        <Button label="Keep exam" variant="secondary" disabled={busy} onPress={() => setConfirmDeleteExam(null)} />
      </View>}
    </View>)}
  </Panel>}
  </>;
}

function parseAttempt(record: GrowthRecord): AttemptResult | null {
  try {
    const result = JSON.parse(record.body) as Partial<AttemptResult>;
    const score = typeof result.score === 'number' ? result.score : record.score;
    if (typeof score !== 'number' || !Array.isArray(result.results)) return null;
    return { ...result, score, results: result.results } as AttemptResult;
  } catch { return null; }
}

function formatClock(seconds: number) {
  return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}

function clockNow() {
  return Date.now();
}

const styles = StyleSheet.create({
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row: { ...sharedStyles.row, alignItems: 'center' },
  record: { gap: 8, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
});
