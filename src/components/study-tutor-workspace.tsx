import { randomUUID } from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Body, Button, ErrorText, Field, Heading, Label, Panel, sharedStyles } from './bloom-ui';
import { sectionHref } from './study-workflow-config';
import { UsageButton } from './usage-action';
import { useUsageRequest } from '../lib/usage-request';
import { getCurrentDeviceIdentity } from '../lib/devices';
import { useAuth } from '../lib/auth';
import { useBloom } from '../lib/bloom-context';
import { growthRewardOutcome, type GrowthDocument, type GrowthItem } from '../lib/growth-modules';
import { loadGrowthAiPreferences, loadStudyTutorMessages, requestStudyTutor, saveGrowthAiPreferences,
  type GrowthAiPreferences, type StudyTutorMessage } from '../lib/growth-ai';
import { deleteStudyConversation, finishStudyTutoring, getStudyTutoring, listStudyConversations, loadStudyWorkspace, saveStudyConversation, startStudyTutoring, studyError,
  type StudyAssessment, type StudyConversation, type StudyTutoring } from '../lib/study-workspace';

export function StudyTutorWorkspace({ profileId, subjects, documents, initialItemId, readOnly }: {
  profileId: string; subjects: GrowthItem[]; documents: GrowthDocument[]; initialItemId?: string; readOnly: boolean;
}) {
  const { childProfile } = useAuth();
  const { creditsEnabled } = useBloom();
  const [conversations, setConversations] = useState<StudyConversation[]>([]);
  const [preferences, setPreferences] = useState<GrowthAiPreferences | null>(null);
  const [selected, setSelected] = useState('');
  const [messages, setMessages] = useState<StudyTutorMessage[]>([]);
  const [assessmentOptions, setAssessmentOptions] = useState<StudyAssessment[]>([]);
  const [editor, setEditor] = useState<StudyConversation | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [activity, setActivity] = useState<StudyTutoring | null>(null);
  const [activityNotice, setActivityNotice] = useState('');
  const pendingStart = useRef<{ conversation: string; operation: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  const { run, retrying } = useUsageRequest();
  const current = conversations.find((entry) => entry.id === selected);
  const consent = Boolean(preferences?.sharing_consent && (childProfile
    ? preferences.parent_enabled && preferences.parent_sharing_consent && preferences.minor_eligible_attested
    : preferences.adult_attested));

  const refresh = useCallback(async () => {
    const sequence = ++request.current;
    try {
      const [entries, settings, currentActivity] = await Promise.all([listStudyConversations(profileId), loadGrowthAiPreferences(profileId, 'study'), getStudyTutoring()]);
      if (request.current !== sequence) return;
      setConversations(entries); setPreferences(settings); setActivity(currentActivity);
    } catch (cause) {
      if (request.current === sequence) setError(studyError(cause, 'Could not load private tutor conversations.'));
    }
  }, [profileId]);
  useFocusEffect(useCallback(() => { void refresh(); return () => { request.current++; }; }, [refresh]));

  useFocusEffect(useCallback(() => {
    if (!selected) return;
    let active = true;
    void loadStudyTutorMessages(profileId, selected).then((next) => { if (active) setMessages(next); })
      .catch(() => { if (active) setError('Could not load this conversation.'); });
    return () => { active = false; };
  }, [profileId, selected]));

  const editorItem = editor?.item_id;
  useEffect(() => {
    if (!editorItem) return;
    let active = true;
    void loadStudyWorkspace(profileId, editorItem).then((workspace) => {
      if (active) setAssessmentOptions(workspace.assessments);
    }).catch(() => {});
    return () => { active = false; };
  }, [editorItem, profileId]);

  function select(id: string) {
    setSelected(id); setMessages([]); setPrompt(''); setEditor(null); setConfirmDelete(false);
  }

  async function act(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); }
    catch (cause) { setError(studyError(cause, 'Could not update this conversation.')); }
    finally { setBusy(false); }
  }

  const disabled = busy || readOnly;
  return <Panel>
    <Heading>AI Study Tutor</Heading>
    {error ? <ErrorText>{error}</ErrorText> : null}
    <View style={sharedStyles.row}>
      <View style={sharedStyles.grow}>
        <Label>{childProfile ? 'Allow Study tutor requests' : 'I am an adult and allow Study tutor requests'}</Label>
        <Body>Bloom sends your question and recent conversation context to its approved AI provider.</Body>
      </View>
      <Switch accessibilityLabel="Study tutor consent" value={Boolean(preferences?.sharing_consent)} disabled={disabled}
        onValueChange={(enabled) => void act(async () => { await saveGrowthAiPreferences('study', enabled, !childProfile && enabled); await refresh(); })} />
    </View>
    {childProfile && !consent && <Body>A parent must enable tutoring and confirm eligibility for this profile.</Body>}
    {activityNotice ? <Body>{activityNotice}</Body> : null}
    {activity && <View style={sharedStyles.column}>
      <Label>Tutoring in progress</Label>
      <Body>{activity.exchanges} completed {activity.exchanges === 1 ? 'exchange' : 'exchanges'}
        {activity.providerWaiting ? ' · Waiting for a response' : ''}</Body>
      <View style={styles.actions}>
        {activity.conversationId && activity.conversationId !== selected && <Button label="Resume conversation" variant="secondary"
          disabled={busy} onPress={() => select(activity.conversationId!)} />}
        <Button label="Finish tutoring" disabled={disabled || activity.exchanges < 1} onPress={() => void act(async () => {
          const finished = await finishStudyTutoring(activity, false);
          const rewardStatus = finished.reward?.status ?? (creditsEnabled ? 'not_eligible' : 'credits_disabled');
          setActivityNotice(`Tutoring saved. ${growthRewardOutcome(rewardStatus, finished.reward?.minutes ?? 0)}`);
          await refresh();
        })} />
        <Button label="Cancel tutoring" variant="tertiary" disabled={disabled} onPress={() => void act(async () => {
          await finishStudyTutoring(activity, true); await refresh();
        })} />
      </View>
    </View>}
    <View style={styles.actions}>
      <Button label="New conversation" variant="secondary" disabled={disabled} onPress={() => {
        setAssessmentOptions([]); setEditor({ id: randomUUID(), item_id: initialItemId ?? null, assessment_id: null,
          document_id: null, title: initialItemId ? (subjects.find((entry) => entry.id === initialItemId)?.title ?? 'Study') + ' tutoring' : 'General study',
          topic: '', revision: 0 });
      }} />
      <Button label="Ask about a document" variant="tertiary" onPress={() => router.push(sectionHref('study', 'document-help'))} />
    </View>
    {conversations.length > 0 && <View style={styles.actions}>
      {conversations.map((entry) => <Button key={entry.id} label={(selected === entry.id ? '✓ ' : '') + entry.title}
        variant="tertiary" disabled={busy} onPress={() => { if (selected !== entry.id) select(entry.id); }} />)}
    </View>}
    {editor && <View style={sharedStyles.column}>
      <Field label="Conversation name" value={editor.title} maxLength={120} editable={!disabled}
        onChangeText={(value) => setEditor({ ...editor, title: value })} />
      <Label>Subject (optional)</Label>
      <View style={styles.actions}>
        <Button label={editor.item_id ? 'General study' : '✓ General study'} variant="tertiary" disabled={disabled}
          onPress={() => { setEditor({ ...editor, item_id: null, assessment_id: null }); setAssessmentOptions([]); }} />
        {subjects.map((subject) => <Button key={subject.id} label={(editor.item_id === subject.id ? '✓ ' : '') + subject.title}
          variant="tertiary" disabled={disabled} onPress={() => {
            if (editor.item_id !== subject.id) { setEditor({ ...editor, item_id: subject.id, assessment_id: null }); setAssessmentOptions([]); }
          }} />)}
      </View>
      <Field label="Topic (optional)" value={editor.topic} maxLength={120} editable={!disabled}
        onChangeText={(value) => setEditor({ ...editor, topic: value })} />
      {assessmentOptions.length > 0 && <>
        <Label>Assessment (optional)</Label>
        <View style={styles.actions}>
          {assessmentOptions.map((assessment) => <Button key={assessment.id}
            label={(editor.assessment_id === assessment.id ? '✓ ' : '') + assessment.title} variant="tertiary" disabled={disabled}
            onPress={() => setEditor({ ...editor, assessment_id: editor.assessment_id === assessment.id ? null : assessment.id })} />)}
        </View>
      </>}
      {documents.length > 0 && <>
        <Label>Linked material (optional)</Label>
        <View style={styles.actions}>
          {documents.map((document) => <Button key={document.id}
            label={(editor.document_id === document.id ? '✓ ' : '') + document.title} variant="tertiary" disabled={disabled}
            onPress={() => setEditor({ ...editor, document_id: editor.document_id === document.id ? null : document.id })} />)}
        </View>
      </>}
      <View style={styles.actions}>
        <Button label="Save conversation" disabled={disabled || !editor.title.trim()} busy={busy} onPress={() =>
          void act(async () => {
            await saveStudyConversation(editor);
            if (selected !== editor.id) select(editor.id); else setEditor(null);
            await refresh();
          })} />
        <Button label="Close" variant="tertiary" disabled={busy} onPress={() => setEditor(null)} />
      </View>
    </View>}
    {current && !editor && <>
      <Label>{current.title}</Label>
      {!activity && <Button label="Start a timed tutoring session" variant="secondary" disabled={disabled || !consent} onPress={() => void act(async () => {
        if (pendingStart.current?.conversation !== current.id) pendingStart.current = { conversation: current.id, operation: randomUUID() };
        await startStudyTutoring(current.id, await getCurrentDeviceIdentity(profileId), pendingStart.current.operation);
        pendingStart.current = null; setActivityNotice(''); await refresh();
      })} />}
      <View style={styles.actions}>
        <Button label="Rename or change context" variant="tertiary" disabled={disabled} onPress={() => {
          setAssessmentOptions([]); setEditor(current);
        }} />
        {current.document_id && <Button label="Ask with linked source" variant="secondary" onPress={() =>
          router.push(sectionHref('study', 'document-help', { documentId: current.document_id! }))} />}
        <Button label="Practice" variant="tertiary" onPress={() => router.push(sectionHref('study', 'practice', { itemId: current.item_id ?? undefined }))} />
        <Button label="Plan study" variant="tertiary" onPress={() => router.push(sectionHref('study', 'plan'))} />
        <Button label="Mock exams" variant="tertiary" onPress={() => router.push(sectionHref('study', 'exams', { itemId: current.item_id ?? undefined }))} />
      </View>
      {messages.map((message) => <View key={message.id} style={sharedStyles.column}>
        <Label>{message.role === 'assistant' ? 'Bloom tutor · General AI knowledge' : 'You'}</Label>
        <Body>{message.content}</Body>
        {message.uncertainty ? <Body>{message.uncertainty}</Body> : null}
      </View>)}
      <Field label="Ask a question" value={prompt} maxLength={2000} multiline editable={!disabled && consent} onChangeText={setPrompt}
        placeholder="Ask for an explanation, hint, or example" />
      <UsageButton feature="study_tutor" replay={retrying} label="Send question" busy={busy}
        disabled={disabled || !consent || !prompt.trim()} onPress={() => act(async () => {
          const response = await run([current.id, prompt.trim()], (id) => requestStudyTutor(id, current.id, prompt.trim()));
          setPrompt(''); setMessages(await loadStudyTutorMessages(profileId, current.id)); await refresh();
          if (response.status === 'cleared') setError('This conversation was removed before the answer finished.');
        })} />
      {confirmDelete ? <View style={sharedStyles.column}>
        <Body>Delete this conversation and its questions and answers?</Body>
        <Button label="Confirm delete" variant="destructive" disabled={disabled} onPress={() =>
          void act(async () => { await deleteStudyConversation(current); select(''); await refresh(); })} />
        <Button label="Keep conversation" variant="tertiary" onPress={() => setConfirmDelete(false)} disabled={busy} />
      </View> : <Button label="Delete conversation" variant="tertiary" disabled={disabled} onPress={() => setConfirmDelete(true)} />}
    </>}
  </Panel>;
}

const styles = StyleSheet.create({ actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 } });
