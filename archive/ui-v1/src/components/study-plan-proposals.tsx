import { randomUUID } from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Body, Button, ErrorText, Field, Heading, Label, Panel, sharedStyles } from './bloom-ui';
import { UsageButton } from './usage-action';
import { useUsageRequest } from '../lib/usage-request';
import { requestStudyTutor } from '../lib/growth-ai';
import type { GrowthItem } from '../lib/growth-modules';
import { formatDateOnly } from '../lib/date-utils';
import { listStudyPlanProposals, reviewStudyPlanProposal, saveStudyConversation, saveStudyPlanProposal,
  studyError, type StudyPlanEntry, type StudyPlanProposal } from '../lib/study-workspace';

function dateOffset(date: string, days: number) {
  const value = new Date(date + 'T12:00:00Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function decodePlan(answer: string, subjects: GrowthItem[], today: string, kind: StudyPlanProposal['kind']) {
  const parsed = JSON.parse(answer) as { blocks?: { day: number; subject: string; title: string; minutes: number; reason: string }[] };
  if (!Array.isArray(parsed.blocks) || parsed.blocks.length < 1 || parsed.blocks.length > 14) throw new Error('The AI reply did not contain a usable schedule.');
  return parsed.blocks.map((block) => {
    if (!Number.isInteger(block.day) || block.day < 0 || block.day > (kind === 'daily' ? 0 : 6)
      || !Number.isInteger(block.minutes) || block.minutes < 1 || block.minutes > 240 || !block.title.trim()) {
      throw new Error('One of the suggested blocks falls outside the selected schedule.');
    }
    const subject = subjects.find((entry) => entry.title === block.subject);
    if (!subject && block.subject) throw new Error('The draft named a subject outside this workspace. Ask it to use the available subjects.');
    return { subject_id: subject?.id ?? null, date: dateOffset(today, block.day),
      title: block.title, reason: block.reason, minutes: block.minutes };
  });
}

export function StudyPlanProposals({ profileId, subjects, today, existingBlocks, readOnly }: {
  profileId: string; subjects: GrowthItem[]; today: string; readOnly: boolean;
  existingBlocks: (date: string) => { title: string; minutes: number }[];
}) {
  const [proposals, setProposals] = useState<StudyPlanProposal[]>([]);
  const [editor, setEditor] = useState<StudyPlanProposal | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [instruction, setInstruction] = useState('');
  const [conversation, setConversation] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { run, retrying } = useUsageRequest();

  const refresh = useCallback(async () => {
    try { const entries = await listStudyPlanProposals(profileId); setProposals(entries); }
    catch (cause) { setError(studyError(cause, 'Could not load study proposals.')); }
  }, [profileId]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const selected = proposals.find((entry) => entry.id === selectedId);
  const disabled = busy || readOnly;
  async function action(operation: () => Promise<void>) {
    setBusy(true); setError('');
    try { await operation(); }
    catch (cause) { setError(studyError(cause, 'Could not update this proposal.')); }
    finally { setBusy(false); }
  }

  function change(index: number, patch: Partial<StudyPlanEntry>) {
    if (editor) setEditor({ ...editor, entries: editor.entries.map((entry, n) => n === index ? { ...entry, ...patch } : entry) });
  }

  function start(kind: StudyPlanProposal['kind']) {
    setEditor({ id: randomUUID(), kind, status: 'draft', revision: 0, entries: [] }); setInstruction(''); setConversation(null);
  }

  return <Panel>
    <Heading>Study proposals</Heading>
    {error ? <ErrorText>{error}</ErrorText> : null}
    <View style={styles.actions}>
      <Button label="Draft today’s plan" variant="secondary" disabled={disabled} onPress={() => start('daily')} />
      <Button label="Draft a week" variant="secondary" disabled={disabled} onPress={() => start('weekly')} />
    </View>
    {proposals.length > 0 && <View style={styles.actions}>
      {proposals.map((proposal) => <Button key={proposal.id}
        label={(proposal.kind === 'daily' ? 'Daily' : 'Weekly') + ' · ' + proposal.status + ' · v' + proposal.revision}
        variant={proposal.id === selectedId ? 'secondary' : 'tertiary'} disabled={busy}
        onPress={() => { setSelectedId(proposal.id); setEditor(null); setError(''); }} />)}
    </View>}
    {editor && <View style={sharedStyles.column}>
      <Label>{editor.kind === 'daily' ? 'Daily draft' : 'Weekly draft'}</Label>
      <Field label="Tell Bloom what to plan or change" value={instruction} onChangeText={setInstruction} multiline maxLength={650}
        placeholder="I have 30 minutes today. Add time for my biology quiz." editable={!disabled} />
      <UsageButton feature="study_tutor" replay={retrying} label="Suggest blocks with AI" busy={busy} disabled={disabled || !instruction.trim()}
        onPress={() => action(async () => {
          let conversationId = conversation;
          if (!conversationId) {
            conversationId = randomUUID();
            await saveStudyConversation({ id: conversationId, revision: 0, item_id: null, assessment_id: null,
              document_id: null, topic: '', title: 'Study planning' });
            setConversation(conversationId);
          }
          const context = JSON.stringify({
            duration: editor.kind, available_subjects: subjects.map((subject) => subject.title).join(', ').slice(0, 650),
            current_blocks: editor.entries.slice(0, 6).map((entry) => ({
              day: Math.round((Date.parse(entry.date) - Date.parse(today)) / 86400000), minutes: entry.minutes,
              title: entry.title.slice(0, 50), subject: subjects.find((subject) => subject.id === entry.subject_id)?.title ?? '',
            })),
            request: instruction.trim(),
          });
          if (context.length > 2000) throw new Error('Shorten the request before sending it to the planner.');
          const response = await run([conversationId, 'plan', context], (id) => requestStudyTutor(id, conversationId, context, 'plan'));
          if (response.status !== 'answered') throw new Error('The planning conversation was cleared.');
          setEditor({ ...editor, entries: decodePlan(response.answer, subjects, today, editor.kind) }); setInstruction('');
        })} />
      <Body>AI suggestions use your Study tutor permission. The draft stays separate from your schedule until you approve a saved revision.</Body>
      {editor.entries.map((entry, index) => <View key={index} style={sharedStyles.column}>
        <Field label="Activity" value={entry.title} onChangeText={(title) => change(index, { title })} maxLength={120} editable={!disabled} />
        <Field label="Date (YYYY-MM-DD)" value={entry.date} onChangeText={(date) => change(index, { date })} maxLength={10} editable={!disabled} />
        <Field label="Minutes" value={entry.minutes ? String(entry.minutes) : ''} keyboardType="number-pad"
          onChangeText={(value) => { if (/^\d{0,3}$/.test(value)) change(index, { minutes: Number(value) }); }} editable={!disabled} />
        <View style={styles.actions}>
          <Button label={entry.subject_id ? 'General study' : '✓ General study'} variant="tertiary" disabled={disabled}
            onPress={() => change(index, { subject_id: null })} />
          {subjects.map((subject) => <Button key={subject.id} label={(subject.id === entry.subject_id ? '✓ ' : '') + subject.title}
            variant="tertiary" disabled={disabled} onPress={() => change(index, { subject_id: subject.id })} />)}
        </View>
        {entry.reason ? <Body>{entry.reason}</Body> : null}
        <Button label="Remove block" variant="tertiary" disabled={disabled} onPress={() =>
          setEditor({ ...editor, entries: editor.entries.filter((_, n) => n !== index) })} />
      </View>)}
      <View style={styles.actions}>
        <Button label="Add a study block" variant="secondary" disabled={disabled || editor.entries.length >= 14} onPress={() =>
          setEditor({ ...editor, entries: [...editor.entries, { subject_id: null, title: '', minutes: 20, date: today, reason: '' }] })} />
        <Button label="Save revision for review" disabled={disabled || !editor.entries.length} onPress={() => void action(async () => {
          await saveStudyPlanProposal(editor); setSelectedId(editor.id); setEditor(null); await refresh();
        })} />
        <Button label="Close draft editor" variant="tertiary" disabled={busy} onPress={() => setEditor(null)} />
      </View>
    </View>}
    {!editor && selected && <View style={sharedStyles.column}>
      <Label>{selected.kind === 'daily' ? 'Daily plan' : 'Weekly plan'} · Revision {selected.revision}</Label>
      {selected.entries.map((entry, index) => <View key={index}>
        <Label>{entry.title} · {entry.minutes} min</Label>
        <Body>{formatDateOnly(entry.date)}{entry.reason ? ' · ' + entry.reason : ''}</Body>
      </View>)}
      {selected.status === 'draft' && <>
        <Body>Approval adds these blocks alongside your current schedule.</Body>
        {[...new Set(selected.entries.map((entry) => entry.date))].map((date) => {
          const blocks = existingBlocks(date).concat(proposals.filter((proposal) => proposal.status === 'approved')
            .flatMap((proposal) => proposal.entries.filter((entry) => entry.date === date)));
          return blocks.length ? <Body key={date}>{formatDateOnly(date)} already has {blocks.map((block) => block.title + ' (' + block.minutes + ' min)').join(', ')}.</Body> : null;
        })}
        <View style={styles.actions}>
          <Button label={'Approve revision ' + selected.revision} disabled={disabled} busy={busy} onPress={() =>
            void action(async () => { await reviewStudyPlanProposal(selected, true); await refresh(); })} />
          <Button label="Edit or reschedule" variant="secondary" disabled={disabled} onPress={() => setEditor(selected)} />
          <Button label="Reject proposal" variant="tertiary" disabled={disabled} onPress={() =>
            void action(async () => { await reviewStudyPlanProposal(selected, false); await refresh(); })} />
        </View>
      </>}
    </View>}
  </Panel>;
}

const styles = StyleSheet.create({ actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
