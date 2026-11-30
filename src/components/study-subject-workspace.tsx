import { randomUUID } from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Body, Button, ErrorText, Field, Heading, Label, Panel, sharedStyles } from './bloom-ui';
import { GrowthDocumentLibraryPanel } from './growth-document-panels';
import {
  deleteGrowthDocument, formatElapsed, updateGrowthItem, type GrowthDocument, type GrowthItem, type GrowthRecord, type GrowthSession,
} from '../lib/growth-modules';
import { docxMime, pptxMime, growthDocumentFormat, uploadPickedGrowthDocument } from '../lib/growth-document-upload';
import {
  addStudyAssessments, deleteStudySubject, listStudyFilesForDeletion, loadStudyWorkspace, saveStudySubject, saveStudyTopic, studyDetailFields, studyError,
  type StudyAssessment, type StudyDetails, type StudyTopic,
} from '../lib/study-workspace';
import {
  assessmentKinds, isStudyDate, previewAssessmentBatch, serializeAssessment, suggestStudyCategory,
  type AssessmentDate, type AssessmentDraft, type AssessmentKind,
} from '../lib/study-workspace-model';
import { dateKeyInTimeZone, formatDateOnly } from '../lib/date-utils';
import { sectionHref } from './study-workflow-config';

const styles = StyleSheet.create({ actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });

const dates = ['unknown', 'exact', 'range', 'approximate'] as const;
const dateLabels = { unknown: 'Unknown', exact: 'Exact', range: 'Date range', approximate: 'Approximate label' };
type FileUpload = { id: string; asset: DocumentPicker.DocumentPickerAsset; error?: string };

export function formatAssessmentDate(date: Pick<StudyAssessment, 'date_start' | 'date_end' | 'date_label'>) {
  if (date.date_start && date.date_end) {
    const range = formatDateOnly(date.date_start) + ' to ' + formatDateOnly(date.date_end);
    return 'Date range · ' + range + (date.date_label ? ' · ' + date.date_label : '');
  }
  if (date.date_start) return formatDateOnly(date.date_start);
  if (date.date_label) return 'Approximate · ' + date.date_label;
  return 'Date unknown';
}

function AssessmentEntry({ onAdd, disabled }: { onAdd: (value: AssessmentDraft[]) => void; disabled: boolean }) {
  const [kind, setKind] = useState<AssessmentKind>('assignment');
  const [mode, setMode] = useState<typeof dates[number]>('unknown');
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [label, setLabel] = useState('');
  const [weight, setWeight] = useState('');
  const [reminder, setReminder] = useState(false);
  const [bulk, setBulk] = useState('');
  const [preview, setPreview] = useState<AssessmentDraft[]>([]);
  const [error, setError] = useState('');

  function stageEntry() {
    try {
      let date: AssessmentDate = { precision: 'unknown' };
      if (mode === 'exact') date = { precision: 'exact', date: start };
      if (mode === 'range') date = { precision: 'approximate', start, end, label };
      if (mode === 'approximate') date = { precision: 'approximate', label };
      const entry = { title, kind, date, weight: weight.trim() ? Number(weight) : undefined, reminder };
      serializeAssessment(entry);
      onAdd([entry]);
      setTitle(''); setStart(''); setEnd(''); setLabel(''); setWeight(''); setReminder(false); setError('');
    } catch (cause) { setError(studyError(cause, 'Check the assessment details.')); }
  }

  return <View style={sharedStyles.column}>
    {error ? <ErrorText>{error}</ErrorText> : null}
    <Field label="Assessment title" value={title} onChangeText={setTitle} maxLength={120} editable={!disabled} />
    <Label>Assessment type</Label>
    <View style={styles.actions}>{assessmentKinds.map((value) => <Button key={value}
      label={(value === kind ? '✓ ' : '') + value} variant="tertiary" disabled={disabled} onPress={() => setKind(value)} />)}</View>
    <Label>Date precision</Label>
    <View style={styles.actions}>{dates.map((value) => <Button key={value}
      label={(value === mode ? '✓ ' : '') + dateLabels[value]} variant="tertiary" disabled={disabled} onPress={() => setMode(value)} />)}</View>
    {(mode === 'exact' || mode === 'range') && <Field label={mode === 'range' ? 'Range start (YYYY-MM-DD)' : 'Date (YYYY-MM-DD)'}
      value={start} onChangeText={setStart} maxLength={10} editable={!disabled} />}
    {mode === 'range' && <Field label="Range end (YYYY-MM-DD)" value={end} onChangeText={setEnd} maxLength={10} editable={!disabled} />}
    {(mode === 'range' || mode === 'approximate') && <Field label="Date label" value={label} onChangeText={setLabel} maxLength={120} editable={!disabled} />}
    <Field label="Weight (%)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" editable={!disabled} />
    {(mode === 'exact' || mode === 'range') && <View style={sharedStyles.row}>
      <View style={sharedStyles.grow}><Label>{mode === 'range' ? 'Remind me near the start of the range' : 'Remind me before this date'}</Label></View>
      <Switch value={reminder} onValueChange={setReminder} disabled={disabled} accessibilityLabel="Assessment reminder" />
    </View>}
    <Button variant="secondary" label="Add to assessment list" disabled={disabled} onPress={stageEntry} />
    <Field label="Add several assessments" value={bulk} onChangeText={(value) => { setBulk(value); setPreview([]); }}
      placeholder="Three assignments, two quizzes and one final" maxLength={1000} editable={!disabled} />
    <Button variant="secondary" label="Preview assessments" disabled={disabled || !bulk.trim()} onPress={() => {
      try { setPreview(previewAssessmentBatch(bulk)); setError(''); }
      catch (cause) { setError(studyError(cause, 'Check the quantities.')); }
    }} />
    {preview.length > 0 && <View style={sharedStyles.column}>
      {preview.map((entry) => <Body key={entry.title}>{entry.title} · Date unknown</Body>)}
      <Button label={'Confirm ' + preview.length + ' assessments'} disabled={disabled} onPress={() => {
        onAdd(preview); setPreview([]); setBulk('');
      }} />
    </View>}
  </View>;
}

function AssessmentQueue({ entries, onRemove, disabled }: {
  entries: AssessmentDraft[]; onRemove: (index: number) => void; disabled: boolean;
}) {
  return entries.map((entry, index) => <View key={index} style={sharedStyles.row}>
    <View style={sharedStyles.grow}><Label>{entry.title}</Label><Body>{entry.kind}</Body></View>
    <Button label="Remove" variant="tertiary" disabled={disabled} onPress={() => onRemove(index)} />
  </View>);
}

export function StudySubjectForm({ item, initialDetails, disabled, onSaved, onClose }: {
  item?: GrowthItem; initialDetails?: StudyDetails; disabled: boolean;
  onSaved: (id: string, open: boolean) => void; onClose: () => void;
}) {
  const [title, setTitle] = useState(item?.title ?? '');
  const [description, setDescription] = useState(item?.notes ?? '');
  const [target, setTarget] = useState(item?.target_minutes?.toString() ?? '');
  const [details, setDetails] = useState<StudyDetails>(initialDetails ?? {});
  const [entries, setEntries] = useState<AssessmentDraft[]>([]);
  const [files, setFiles] = useState<FileUpload[]>([]);
  const [expanded, setExpanded] = useState(Boolean(item));
  const [assessmentsOpen, setAssessmentsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const pending = useRef<{ signature: string; id: string } | null>(null);
  const [savedSubject, setSavedSubject] = useState<{ id: string; addAnother: boolean } | null>(null);
  const busyRef = useRef(false);

  async function pickFiles() {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', docxMime, pptxMime], multiple: true, copyToCacheDirectory: true });
      if (result.canceled) return;
      const next = result.assets.map((asset) => {
        if (!growthDocumentFormat('study', asset.name)) throw new Error('Choose PDF, DOCX, or PPTX files.');
        return { id: randomUUID(), asset };
      });
      setFiles((current) => [...current, ...next]); setError('');
    } catch (cause) { setError(studyError(cause, 'Could not select files.')); }
  }

  async function persist(addAnother: boolean) {
    if (busyRef.current || disabled) return;
    busyRef.current = true; setBusy(true); setError(''); setNotice('');
    try {
      let result = savedSubject;
      if (!result) {
        if (!title.trim()) throw new Error('Enter a subject name.');
        const minutes = target.trim() ? Number(target) : null;
        if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 10080)) {
          throw new Error('Enter a weekly target from 1 to 10,080 minutes.');
        }
        if ([details.semester_start, details.semester_end].some((date) => date && !isStudyDate(date)) ||
          (details.semester_start && details.semester_end && details.semester_end < details.semester_start)) {
          throw new Error('Enter valid semester dates in order.');
        }
        const subjectDetails = { ...details, category: details.category ?? suggestStudyCategory(title) };
        const signature = JSON.stringify([item?.revision, title, description, minutes, subjectDetails, entries]);
        if (pending.current?.signature !== signature) pending.current = { signature, id: randomUUID() };
        const id = await saveStudySubject({ item, title, description, target: minutes, details: subjectDetails, assessments: entries, operationId: pending.current.id });
        result = { id, addAnother };
        setSavedSubject(result);
        onSaved(id, false);
      }
      const failed: FileUpload[] = [];
      for (const file of files) {
        try {
          await uploadPickedGrowthDocument({ itemId: result.id, moduleId: 'study', requestId: file.id,
            asset: file.asset, title: file.asset.name.replace(/\.[^.]+$/, '').slice(0, 120) || file.asset.name.slice(0, 120) });
        } catch (cause) { failed.push({ ...file, error: studyError(cause, 'Upload failed. Retry when connected.') }); }
      }
      setFiles(failed);
      if (failed.length) {
        setNotice('Subject saved. Retry the remaining files or continue to the subject.');
        return;
      }
      setSavedSubject(null); pending.current = null;
      onSaved(result.id, !result.addAnother);
      if (result.addAnother) {
        setTitle(''); setDescription(''); setDetails({}); setTarget(''); setEntries([]); setExpanded(false); setAssessmentsOpen(false);
        setNotice('Subject created. Add another when you’re ready.');
      }
    } catch (cause) { setError(studyError(cause, 'Could not save this subject.')); }
    finally { busyRef.current = false; setBusy(false); }
  }

  const locked = busy || disabled || Boolean(savedSubject);
  return <Panel>
    <Heading>{item ? 'Edit subject' : 'New subject'}</Heading>
    {error ? <ErrorText>{error}</ErrorText> : null}
    {notice ? <Body>{notice}</Body> : null}
    <Field label="Subject name" value={title} onChangeText={setTitle} maxLength={120} editable={!locked} placeholder="e.g. Biology" />
    <Button label={expanded ? 'Hide optional details' : 'Optional details'} variant="tertiary" onPress={() => setExpanded(!expanded)} />
    {expanded && <View style={sharedStyles.column}>
      <Field label="Description" value={description} onChangeText={setDescription} maxLength={2000} multiline editable={!locked} />
      {studyDetailFields.map(([key, label, limit]) => <Field key={key} label={label}
        value={details[key] ?? (key === 'category' && !item ? suggestStudyCategory(title) : '')}
        onChangeText={(value) => setDetails((current) => ({ ...current, [key]: value }))}
        maxLength={limit} editable={!locked} />)}
      <Field label="Weekly target (minutes)" value={target} onChangeText={setTarget} keyboardType="number-pad" editable={!locked} />
      <Button label="Choose materials" variant="secondary" disabled={locked} onPress={() => void pickFiles()} />
      <Button label={assessmentsOpen ? 'Hide assessment entry' : 'Add initial assessments'} variant="secondary"
        disabled={locked} onPress={() => setAssessmentsOpen(!assessmentsOpen)} />
      {assessmentsOpen && <AssessmentEntry disabled={locked} onAdd={(batch) => {
        if (entries.length + batch.length > 50) { setError('Add up to 50 assessments at a time.'); return; }
        setEntries([...entries, ...batch]); setError('');
      }} />}
      <AssessmentQueue entries={entries} disabled={locked} onRemove={(index) => setEntries(entries.filter((_, i) => i !== index))} />
    </View>}
    {files.map((file) => <View style={sharedStyles.row} key={file.id}>
      <View style={sharedStyles.grow}><Label>{file.asset.name}</Label>{file.error ? <ErrorText>{file.error}</ErrorText> : null}</View>
      <Button label="Remove" variant="tertiary" disabled={busy || disabled} onPress={() => setFiles((current) => current.filter((entry) => entry.id !== file.id))} />
    </View>)}
    {savedSubject
      ? <Button label={files.length ? 'Retry remaining files' : 'Continue to subject'} disabled={busy || disabled} busy={busy} onPress={() => void persist(false)} />
      : <View style={styles.actions}>
        <Button label={item ? 'Save subject' : 'Create subject'} disabled={locked} busy={busy} onPress={() => void persist(false)} />
        {!item && <Button label="Create and add another" variant="secondary" disabled={locked} onPress={() => void persist(true)} />}
      </View>}
    <Button label={savedSubject ? 'Open subject' : 'Close'} variant="tertiary" disabled={busy} onPress={() => {
      if (savedSubject) onSaved(savedSubject.id, true); else onClose();
    }} />
  </Panel>;
}

function SubjectTopicEditor({ topic, subjectId, onSaved, disabled }: { topic?: StudyTopic; subjectId: string; onSaved: () => void; disabled: boolean }) {
  const [draft, setDraft] = useState<StudyTopic>(() => topic ?? { id: randomUUID(), revision: 0, title: '', description: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return <View style={sharedStyles.column}>
    {error ? <ErrorText>{error}</ErrorText> : null}
    <Field label="Topic" value={draft.title} onChangeText={(title) => setDraft({ ...draft, title })} editable={!busy && !disabled} maxLength={120} />
    <Field label="Context" value={draft.description} onChangeText={(description) => setDraft({ ...draft, description })}
      multiline editable={!busy && !disabled} maxLength={2000} />
    <Button label="Save topic" disabled={!draft.title.trim() || busy || disabled} busy={busy} onPress={async () => {
      setBusy(true); setError('');
      try { await saveStudyTopic(subjectId, draft); onSaved(); }
      catch (cause) { setError(studyError(cause, 'Could not save this topic.')); }
      finally { setBusy(false); }
    }} />
  </View>;
}

export function StudySubjectWorkspace({ subject, profileId, items, documents, records, sessions, timeZone, readOnly, onRefresh }: {
  subject: GrowthItem; profileId: string; items: GrowthItem[]; documents: GrowthDocument[]; records: GrowthRecord[];
  sessions: GrowthSession[]; timeZone: string; readOnly: boolean; onRefresh: () => void;
}) {
  const [workspace, setWorkspace] = useState<Awaited<ReturnType<typeof loadStudyWorkspace>> | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [topic, setTopic] = useState<StudyTopic | 'new' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAssessments, setShowAssessments] = useState(false);
  const [pendingAssessments, setPendingAssessments] = useState<AssessmentDraft[]>([]);
  const batchRequest = useRef<{ signature: string; id: string } | null>(null);
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const sequence = ++request.current;
    try {
      const value = await loadStudyWorkspace(profileId, subject.id);
      if (request.current === sequence) setWorkspace(value);
    } catch (cause) {
      if (request.current === sequence) setError(studyError(cause, 'Could not load this subject workspace.'));
    }
  }, [profileId, subject.id]);
  useFocusEffect(useCallback(() => {
    void refresh();
    return () => { request.current++; };
  }, [refresh]));

  const archived = subject.state === 'archived';
  const disabled = busy || readOnly || archived;
  const itemIds = new Set([subject.id]);
  for (let changed = true; changed;) {
    changed = false;
    for (const item of items) {
      if (item.parent_id && itemIds.has(item.parent_id) && !itemIds.has(item.id)) {
        itemIds.add(item.id); changed = true;
      }
    }
  }
  const completed = sessions.filter((session) => session.item_id && itemIds.has(session.item_id) && session.status === 'completed');
  const time = completed.reduce((sum, session) => sum + (session.duration_seconds ?? 0), 0);

  return <>
    <Panel>
      <Heading>{subject.title}</Heading>
      {workspace?.details.category ? <Body>{workspace.details.category}</Body> : null}
      {subject.notes ? <Body>{subject.notes}</Body> : null}
      {archived && <Body>This subject is archived. Restore it to schedule new work.</Body>}
      {error ? <ErrorText>{error}</ErrorText> : null}
      {!workspace && <Button label="Refresh subject" variant="tertiary" onPress={() => void refresh()} />}
      <View style={styles.actions}>
        <Button label="All subjects" variant="tertiary" onPress={() => router.replace(sectionHref('study', 'subjects'))} />
        <Button label={archived ? 'Restore subject' : 'Archive subject'} variant="secondary" disabled={readOnly || busy} onPress={async () => {
          setBusy(true); setError('');
          try { await updateGrowthItem(subject, { state: archived ? 'active' : 'archived' }); setEditing(false); onRefresh(); }
          catch (cause) { setError(studyError(cause, 'Could not change the subject status.')); }
          finally { setBusy(false); }
        }} />
        {!archived && <Button label="Edit subject" variant="tertiary" disabled={disabled || !workspace} onPress={() => setEditing(!editing)} />}
      </View>
      <Button label="Delete subject" variant="tertiary" disabled={readOnly || busy} onPress={() => setConfirmDelete(true)} />
      {confirmDelete && <View style={sharedStyles.column}>
        <Body>This removes the subject settings, topics, assessments, schedule, and private files with their document answers.</Body>
        <Body>Completed activities, practice and exam history, tutor messages, and credit records are kept. The subject name stays in activity history.</Body>
        <View style={styles.actions}>
          <Button label="Confirm delete" variant="destructive" busy={busy} disabled={readOnly || busy} onPress={async () => {
            setBusy(true); setError('');
            try {
              if (sessions.some((session) => session.item_id && itemIds.has(session.item_id) && session.status === 'in_progress')) {
                throw new Error('Finish the active activity before deleting this subject.');
              }
              const files = await listStudyFilesForDeletion(profileId, [...itemIds]);
              for (const file of files) await deleteGrowthDocument(file);
              await deleteStudySubject(subject);
              router.replace(sectionHref('study', 'subjects')); onRefresh();
            } catch (cause) {
              setError(studyError(cause, 'Could not finish deleting the subject. Retry to remove any remaining content.'));
            } finally { setBusy(false); }
          }} />
          <Button label="Keep subject" variant="secondary" disabled={busy} onPress={() => setConfirmDelete(false)} />
        </View>
      </View>}
      {!archived && <View style={styles.actions}>
        <Button label="Start studying" onPress={() => router.push(sectionHref('study', 'today', { itemId: subject.id }))} />
        <Button label="Practice & Review" variant="secondary" onPress={() => router.push(sectionHref('study', 'practice', { itemId: subject.id }))} />
        <Button label="Mock Exams" variant="secondary" onPress={() => router.push(sectionHref('study', 'exams', { itemId: subject.id }))} />
        <Button label="AI Study Tutor" variant="secondary" onPress={() => router.push(sectionHref('study', 'tutor', { itemId: subject.id }))} />
      </View>}
    </Panel>
    {editing && workspace && <StudySubjectForm item={subject} initialDetails={workspace.details} disabled={disabled}
      onClose={() => setEditing(false)} onSaved={(_, done) => { if (done) setEditing(false); void refresh(); onRefresh(); }} />}
    <Panel>
      <Heading>Topics</Heading>
      {workspace?.topics.length === 0 && <Body>Add a topic to organize what you’re learning.</Body>}
      {workspace?.topics.map((entry) => <View key={entry.id} style={sharedStyles.row}>
        <View style={sharedStyles.grow}><Label>{entry.title}</Label>{entry.description ? <Body>{entry.description}</Body> : null}
          {entry.source_reference && <Body>{entry.structure_origin === 'inferred_structure' ? 'Inferred structure' : 'Document heading'}
            {' · ' + entry.source_reference}</Body>}</View>
        <Button label="Edit topic" variant="tertiary" disabled={disabled} onPress={() => setTopic(entry)} />
      </View>)}
      {topic && <SubjectTopicEditor key={topic === 'new' ? 'new' : topic.id} subjectId={subject.id}
        topic={topic === 'new' ? undefined : topic} disabled={disabled} onSaved={() => { setTopic(null); void refresh(); }} />}
      <Button label={topic ? 'Close topic editor' : 'Add topic'} variant="secondary" disabled={disabled}
        onPress={() => setTopic(topic ? null : 'new')} />
    </Panel>
    <Panel>
      <Heading>Assessments</Heading>
      {workspace?.assessments.length === 0 && <Body>Add upcoming assignments, quizzes, and exams.</Body>}
      {workspace?.assessments.map((entry) => <View key={entry.id}>
        <Label>{entry.title}</Label>
        <Body>{formatAssessmentDate(entry)}{entry.weight ? ' · ' + entry.weight + '% of grade' : ''}</Body>
      </View>)}
      <Button label={showAssessments ? 'Close assessment entry' : 'Add assessments'} variant="secondary" disabled={disabled} onPress={() => setShowAssessments(!showAssessments)} />
      {showAssessments && <AssessmentEntry disabled={disabled} onAdd={(batch) => {
        if (pendingAssessments.length + batch.length > 50) { setError('Add up to 50 assessments at a time.'); return; }
        setPendingAssessments([...pendingAssessments, ...batch]); setError('');
      }} />}
      <AssessmentQueue entries={pendingAssessments} disabled={disabled} onRemove={(index) => setPendingAssessments(pendingAssessments.filter((_, i) => i !== index))} />
      {pendingAssessments.length > 0 && <Button label="Save assessment list" disabled={disabled} busy={busy} onPress={async () => {
        setBusy(true); setError('');
        try {
          const signature = JSON.stringify(pendingAssessments);
          if (batchRequest.current?.signature !== signature) batchRequest.current = { signature, id: randomUUID() };
          await addStudyAssessments(subject.id, pendingAssessments, batchRequest.current.id);
          batchRequest.current = null; setPendingAssessments([]); setShowAssessments(false); await refresh();
        } catch (cause) { setError(studyError(cause, 'Could not save the assessment list.')); }
        finally { setBusy(false); }
      }} />}
    </Panel>
    <GrowthDocumentLibraryPanel moduleId="study" items={[subject]} records={records}
      documents={documents.filter((entry) => itemIds.has(entry.item_id))} initialItemId={subject.id}
      readOnly={disabled} onSaved={onRefresh} onDocumentHelp={(documentId) => router.push(sectionHref('study', 'document-help', { documentId }))} />
    <Panel>
      <Heading>Progress and activity</Heading>
      <Body>{completed.length} completed sessions · {formatElapsed(time)} studied</Body>
      {subject.target_minutes !== null && <Body>{subject.target_minutes} minutes targeted each week</Body>}
      {completed.slice(0, 10).map((session) => <Body key={session.id}>{formatDateOnly(dateKeyInTimeZone(new Date(session.completed_at!), timeZone))} · {formatElapsed(session.duration_seconds ?? 0)}</Body>)}
    </Panel>
  </>;
}
