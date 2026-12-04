import type { QuestionType } from './study-exam-model';
import type { GrowthItem } from './growth-modules';
import { serializeAssessment, type AssessmentDraft, type AssessmentKind } from './study-workspace-model';
import { supabase } from './supabase';
import { requestWalletRefresh } from './wallet-refresh-signal';

export const studyWorkspaceEnabled = process.env.EXPO_PUBLIC_BLOOM_STUDY_WORKSPACE === 'true';

export const studyDetailFields = [
  ['category', 'Category', 120],
  ['academic_level', 'Academic level', 120],
  ['course_info', 'Course information', 1000],
  ['semester_start', 'Semester start (YYYY-MM-DD)', 10],
  ['semester_end', 'Semester end (YYYY-MM-DD)', 10],
  ['textbook_title', 'Textbook title', 240],
  ['textbook_author', 'Textbook author', 160],
  ['textbook_edition', 'Textbook edition', 80],
  ['textbook_isbn', 'Textbook ISBN', 32],
] as const;

export type StudyDetails = Partial<Record<typeof studyDetailFields[number][0], string | null>>;
export type StudyTopic = { id: string; title: string; description: string; revision: number; source_reference?: string | null; structure_origin?: string | null };
export type StudyAssessment = Omit<ReturnType<typeof serializeAssessment>, 'kind'> & {
  id: string; subject_id: string; kind: AssessmentKind;
};
type StudyWorkspace = { details: StudyDetails; topics: StudyTopic[]; assessments: StudyAssessment[] };

function client() {
  if (!supabase) throw new Error('Bloom is not configured.');
  return supabase;
}

export function studyError(cause: unknown, fallback: string) {
  if (cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string') {
    return cause.message;
  }
  return fallback;
}

export async function loadStudyWorkspace(profileId: string, subjectId: string): Promise<StudyWorkspace> {
  const db = client();
  const [details, topics, assessments] = await Promise.all([
    db.from('bloom_study_subject_details').select(studyDetailFields.map(([key]) => key).join(','))
      .eq('profile_id', profileId).eq('subject_id', subjectId).maybeSingle(),
    db.from('bloom_study_topics').select('id,title,description,revision,source_reference,structure_origin')
      .eq('profile_id', profileId).eq('subject_id', subjectId).order('title'),
    db.from('bloom_study_assessments').select('id,subject_id,title,kind,date_precision,date_start,date_end,date_label,weight,reminder')
      .eq('profile_id', profileId).eq('subject_id', subjectId).order('date_start', { nullsFirst: false }).order('created_at'),
  ]);
  const error = details.error ?? topics.error ?? assessments.error;
  if (error) throw error;
  return { details: (details.data ?? {}) as StudyDetails, topics: (topics.data ?? []) as StudyTopic[],
    assessments: (assessments.data ?? []) as StudyAssessment[] };
}

export async function loadStudyReminders(profileId: string, from: string, through: string) {
  const { data, error } = await client().from('bloom_study_assessments')
    .select('id,subject_id,title,kind,date_precision,date_start,date_end,date_label,weight,reminder,bloom_growth_items!inner(state)')
    .eq('profile_id', profileId).eq('reminder', true).eq('bloom_growth_items.state', 'active')
    .gte('date_start', from).lte('date_start', through).order('date_start').limit(20);
  if (error) throw error;
  return (data ?? []) as StudyAssessment[];
}

export async function saveStudySubject(input: { item?: GrowthItem; title: string; description: string; target: number | null;
  details: StudyDetails; assessments: AssessmentDraft[]; operationId: string }) {
  const { data, error } = await client().rpc('bloom_save_study_subject', {
    p_subject: input.item?.id ?? null, p_revision: input.item?.revision ?? null,
    p_title: input.title.trim(), p_description: input.description.trim(), p_target: input.target,
    p_details: input.details, p_assessments: input.assessments.map(serializeAssessment), p_operation: input.operationId,
  });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('Bloom could not save this subject.');
  return data;
}

export async function addStudyAssessments(subjectId: string, assessments: AssessmentDraft[], operationId: string) {
  const { error } = await client().rpc('bloom_add_study_assessments', {
    p_subject: subjectId, p_entries: assessments.map(serializeAssessment), p_operation: operationId,
  });
  if (error) throw error;
}

export async function saveStudyTopic(subjectId: string, topic: StudyTopic) {
  const { error } = await client().rpc('bloom_save_study_topic', {
    p_subject: subjectId, p_id: topic.id, p_revision: topic.revision, p_title: topic.title, p_description: topic.description,
  });
  if (error) throw error;
}

export type StudyActivityAction = 'pause' | 'resume' | 'finish' | 'cancel';
export type IndependentStudy = {
  id: string;
  subjectId: string | null;
  topic: string | null;
  state: 'running' | 'paused' | 'check_in' | 'time_limit' | 'completed' | 'cancelled';
  revision: number;
  sourceDeviceId: string;
  sourceDeviceName: string;
  elapsedSeconds: number;
  eligibleSeconds: number | null;
  limitMinutes: number | null;
  serverTime: string;
  activeUntil: string | null;
  reward: { status: string; minutes: number } | null;
};

export async function getIndependentStudy(id?: string) {
  const { data, error } = await client().rpc('bloom_get_independent_study', { p_session: id ?? null });
  if (error) throw error;
  return data as IndependentStudy | null;
}

export async function startIndependentStudy(input: { subjectId: string | null; topic: string; minutes: number | null;
  device: { deviceId: string; displayName: string }; operation: string }) {
  const { data, error } = await client().rpc('bloom_start_independent_study', {
    p_subject: input.subjectId, p_topic: input.topic, p_limit: input.minutes, p_device: input.device.deviceId,
    p_device_name: input.device.displayName, p_operation: input.operation,
  });
  if (error) throw error;
  return data as IndependentStudy;
}

export async function transitionIndependentStudy(id: string, revision: number, action: StudyActivityAction, operation: string) {
  const { data, error } = await client().rpc('bloom_transition_independent_study', {
    p_session: id, p_revision: revision, p_action: action, p_operation: operation,
  });
  if (error) throw error;
  if (action === 'finish') await requestWalletRefresh();
  return data as IndependentStudy;
}

export async function retryStudyMaterial(documentId: string) {
  const { error } = await client().rpc('bloom_retry_study_material', { p_document: documentId });
  if (error) throw error;
}

export type StudyPracticeSet = {
  activity: IndependentStudy;
  questions: { id: string; prompt: string }[];
  responses: Record<string, { answer: string; correct: boolean; expected: string; explanation: string }>;
  mastery: number | null;
};

async function practiceRpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await client().rpc(name, args);
  if (error) throw error;
  return data as StudyPracticeSet | null;
}

export function getStudyPractice() { return practiceRpc('bloom_get_study_practice', { p_session: null }); }

export function startStudyPractice(input: { subjectId: string | null; topic: string; difficulty: string | null; minutes: number;
  device: { deviceId: string; displayName: string }; operation: string }) {
  return practiceRpc('bloom_start_study_practice', {
    p_subject: input.subjectId, p_topic: input.topic, p_difficulty: input.difficulty, p_minutes: input.minutes,
    p_device: input.device.deviceId, p_device_name: input.device.displayName, p_operation: input.operation,
  });
}

export function answerStudyPractice(set: StudyPracticeSet, questionId: string, answer: string, operation: string) {
  return practiceRpc('bloom_answer_study_practice', { p_session: set.activity.id, p_revision: set.activity.revision,
    p_question: questionId, p_answer: answer, p_operation: operation });
}

export function finishStudyPractice(set: StudyPracticeSet, cancel = false) {
  return practiceRpc('bloom_finish_study_practice', { p_session: set.activity.id, p_revision: set.activity.revision, p_cancel: cancel });
}

export type StudyExamAttempt = {
  activity: IndependentStudy;
  examId: string;
  title: string;
  deadline: string;
  answers: Record<string, string>;
  reviewFlags: Record<string, boolean>;
  questions: { id: string; type: QuestionType; prompt: string; options: string[]; marks: number; topic: string | null }[];
  results: { question_id: string; answer: string; correct: boolean | null; expected_answer: string; explanation: string; pending: boolean; marks: number; awarded_marks: number | null; topic: string | null }[] | null;
  score: number | null;
  pendingReview: boolean;
  recoveredAnswers?: Record<string, string> | null;
  recoveredAt?: string | null;
};

type ExamSummary = Pick<StudyExamAttempt, 'title' | 'score' | 'pendingReview'> & { id: string; completedAt: string };

export async function listStudyExamResults() {
  const { data, error } = await client().rpc('bloom_list_study_exam_results');
  if (error) throw error;
  return (data ?? []) as ExamSummary[];
}

async function examRpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await client().rpc(name, args);
  if (error) throw error;
  return data as StudyExamAttempt | null;
}

export function getStudyExam(id?: string) { return examRpc('bloom_get_study_exam', { p_session: id ?? null }); }
export function startStudyExam(examId: string, device: { deviceId: string; displayName: string }, operation: string) {
  return examRpc('bloom_start_study_exam', { p_exam: examId, p_device: device.deviceId,
    p_device_name: device.displayName, p_operation: operation });
}
export function saveStudyExam(attempt: StudyExamAttempt, answers: StudyExamAttempt['answers'], flags: StudyExamAttempt['reviewFlags'],
  action: 'save' | 'submit' | 'cancel', operation: string) {
  return examRpc('bloom_save_study_exam', { p_session: attempt.activity.id, p_revision: attempt.activity.revision,
    p_answers: answers, p_flags: flags, p_action: action, p_operation: operation });
}

export type StudyConversation = {
  id: string; item_id: string | null; assessment_id: string | null; document_id: string | null;
  title: string; topic: string; revision: number;
};

export async function listStudyConversations(profileId: string) {
  const { data, error } = await client().from('bloom_study_conversations')
    .select('id,item_id,assessment_id,document_id,title,topic,revision')
    .eq('profile_id', profileId).order('updated_at', { ascending: false }).limit(100);
  if (error) throw error;
  return (data ?? []) as StudyConversation[];
}

export async function saveStudyConversation(input: StudyConversation) {
  const { error } = await client().rpc('bloom_save_study_conversation', {
    p_id: input.id, p_revision: input.revision, p_title: input.title, p_item: input.item_id, p_topic: input.topic,
    p_assessment: input.assessment_id, p_document: input.document_id,
  });
  if (error) throw error;
}

export async function deleteStudyConversation(input: StudyConversation) {
  const { error } = await client().rpc('bloom_delete_study_conversation', { p_id: input.id, p_revision: input.revision });
  if (error) throw error;
}

export async function listStudyFilesForDeletion(profileId: string, itemIds: string[]) {
  const documents: { id: string; storage_path: string }[] = [];
  for (let offset = 0; offset < itemIds.length; offset += 50) {
    const ids = itemIds.slice(offset, offset + 50);
    for (let start = 0;; start += 100) {
      const { data, error } = await client().from('bloom_growth_documents').select('id,storage_path')
        .eq('profile_id', profileId).eq('module_id', 'study').in('item_id', ids).order('id').range(start, start + 99);
      if (error) throw error;
      documents.push(...data);
      if (data.length < 100) break;
    }
  }
  return documents;
}

export async function deleteStudySubject(item: GrowthItem) {
  const { error } = await client().rpc('bloom_delete_study_subject', { p_subject: item.id, p_revision: item.revision });
  if (error) throw error;
}

export async function saveStudyReflection(session: IndependentStudy, reflection: string) {
  const { data, error } = await client().rpc('bloom_save_study_reflection', {
    p_session: session.id, p_revision: session.revision, p_reflection: reflection,
  });
  if (error) throw error;
  return Number(data);
}

export type StudyPlanEntry = { subject_id: string | null; title: string; reason: string; date: string; minutes: number };
export type StudyPlanProposal = {
  id: string; revision: number; kind: 'daily' | 'weekly'; status: 'draft' | 'approved' | 'rejected'; entries: StudyPlanEntry[];
};

export async function listStudyPlanProposals(profileId: string, status?: StudyPlanProposal['status']) {
  let query = client().from('bloom_study_plan_proposals').select('id,kind,revision,status')
    .eq('profile_id', profileId).order('updated_at', { ascending: false }).limit(30);
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) throw error;
  if (!data.length) return [];
  const { data: revisions, error: revisionError } = await client().from('bloom_study_plan_revisions').select('proposal_id,revision,entries')
    .eq('profile_id', profileId).in('proposal_id', data.map((proposal) => proposal.id))
    .order('revision', { ascending: false }).limit(500);
  if (revisionError) throw revisionError;
  return data.flatMap((proposal) => {
    const revision = revisions.find((entry) => entry.proposal_id === proposal.id && entry.revision === proposal.revision);
    return revision ? [{ ...proposal, entries: revision.entries } as StudyPlanProposal] : [];
  });
}

export async function saveStudyPlanProposal(proposal: StudyPlanProposal) {
  const { data, error } = await client().rpc('bloom_save_study_proposal', { p_id: proposal.id, p_revision: proposal.revision,
    p_kind: proposal.kind, p_entries: proposal.entries });
  if (error) throw error;
  return Number(data);
}

export async function reviewStudyPlanProposal(proposal: StudyPlanProposal, approve: boolean) {
  const { error } = await client().rpc('bloom_review_study_proposal', { p_id: proposal.id, p_revision: proposal.revision, p_approve: approve });
  if (error) throw error;
}

export async function loadUpcomingStudyAssessments(profileId: string, day: string, through: string) {
  const { data, error } = await client().from('bloom_study_assessments')
    .select('id,subject_id,title,kind,date_precision,date_start,date_end,date_label,weight,reminder')
    .eq('profile_id', profileId).gte('date_start', day).lte('date_start', through).order('date_start').limit(30);
  if (error) throw error;
  return (data ?? []) as StudyAssessment[];
}

export function markStudyExam(attempt: StudyExamAttempt, questionId: string, marks: number) {
  return examRpc('bloom_mark_study_exam', { p_session: attempt.activity.id, p_revision: attempt.activity.revision,
    p_question: questionId, p_marks: marks });
}

export type StudyExamSpecification = {
  title: string; scope: string; level: string; difficulty: 'gentle' | 'steady' | 'challenge';
  minutes: number; count: number; marks: number; format: QuestionType | 'mixed'; structure: string;
  source_notes: string; instructions: string;
};

export async function listStudyExamSpecifications(profileId: string) {
  const { data, error } = await client().from('bloom_study_exam_specs').select('conversation_id,revision,specification')
    .eq('profile_id', profileId).order('updated_at', { ascending: false }).limit(20);
  if (error) throw error;
  return (data ?? []) as { conversation_id: string; revision: number; specification: StudyExamSpecification }[];
}

export async function saveStudyExamSpecification(conversationId: string, revision: number, specification: StudyExamSpecification) {
  const { data, error } = await client().rpc('bloom_save_study_exam_spec', {
    p_conversation: conversationId, p_revision: revision, p_specification: specification,
  });
  if (error) throw error;
  return Number(data);
}

export async function confirmStudyExamSpecification(conversationId: string, revision: number) {
  const { data, error } = await client().rpc('bloom_confirm_study_exam_spec', { p_conversation: conversationId, p_revision: revision });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('Could not confirm this exam specification.');
  return data;
}

export async function syncIndependentHistory(input: { activityId: string; subjectId: string | null; startedAt: string;
  completedAt: string; durationSeconds: number; device: { deviceId: string; displayName: string } }) {
  const { data, error } = await client().rpc('bloom_sync_independent_study_history', {
    p_activity: input.activityId, p_subject: input.subjectId, p_device: input.device.deviceId, p_device_name: input.device.displayName,
    p_started: input.startedAt, p_completed: input.completedAt, p_duration: input.durationSeconds,
  });
  if (error) throw error;
  return data as string;
}

export async function importGeneratedStudyPractice(requestId: string, subjectId: string | null, topic: string) {
  const { error } = await client().rpc('bloom_import_generated_study_practice', {
    p_request: requestId, p_subject: subjectId, p_topic: topic,
  });
  if (error) throw error;
}

export async function readStudyMaterial(documentId: string) {
  const { data, error } = await client().rpc('bloom_read_study_material', { p_document: documentId });
  if (error) throw error;
  return (Array.isArray(data) ? data : []) as { reference: string; text: string }[];
}

export async function recoverStudyExamAnswers(attempt: StudyExamAttempt, deviceId: string, answers: Record<string, string>) {
  const { error } = await client().rpc('bloom_recover_study_exam_answers', {
    p_session: attempt.activity.id, p_device: deviceId, p_answers: answers,
  });
  if (error) throw error;
}

export async function loadStudyPracticeSuggestions(profileId: string) {
  const { data, error } = await client().from('bloom_study_practice_evidence')
    .select('subject_id,correct,next_review_at,graded_at')
    .eq('profile_id', profileId).order('graded_at', { ascending: false }).limit(50);
  if (error) throw error;
  return (data ?? []) as { subject_id: string | null; correct: boolean; next_review_at: string; graded_at: string }[];
}

export type StudyTutoring = IndependentStudy & { conversationId: string | null; exchanges: number; providerWaiting: boolean };

export async function getStudyTutoring() {
  const { data, error } = await client().rpc('bloom_get_study_tutoring');
  if (error) throw error;
  return data as StudyTutoring | null;
}

export async function startStudyTutoring(conversationId: string, device: { deviceId: string; displayName: string }, operation: string) {
  const { error } = await client().rpc('bloom_start_study_tutoring', { p_conversation: conversationId,
    p_device: device.deviceId, p_name: device.displayName, p_operation: operation });
  if (error) throw error;
}

export async function finishStudyTutoring(activity: StudyTutoring, cancel: boolean) {
  const { data, error } = await client().rpc('bloom_finish_study_tutoring', {
    p_session: activity.id, p_revision: activity.revision, p_cancel: cancel,
  });
  if (error) throw error;
  if (!cancel) await requestWalletRefresh();
  return data as IndependentStudy;
}
