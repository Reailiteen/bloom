import type { ModuleKey } from '../theme';
import { runDocumentDelete, type DocumentLifecycleStatus } from './document-lifecycle';
import { supabase } from './supabase';
import { requestWalletRefresh } from './wallet-refresh-signal';

export type GrowthModuleId = Extract<ModuleKey, 'study' | 'read' | 'tasks'>;
export type GrowthItemType = 'subject' | 'course' | 'lesson' | 'assignment' | 'reading' | 'project' | 'milestone' | 'task' | 'checklist';
export type GrowthItemState = 'active' | 'completed' | 'archived';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type ReadingStatus = 'want_to_read' | 'currently_reading' | 'finished';
export type ReadingKind = 'book' | 'article';

export type GrowthItem = {
  id: string;
  parent_id: string | null;
  module_id: GrowthModuleId;
  item_type: GrowthItemType;
  title: string;
  notes: string;
  state: GrowthItemState;
  completed_at: string | null;
  due_date: string | null;
  target_minutes: number | null;
  study_deleted_at?: string | null;
  progress_percent: number;
  revision: number;
  priority: TaskPriority;
  postponed_until: string | null;
  reading_status: ReadingStatus | null;
  reading_kind: ReadingKind | null;
  author: string;
  genre: string;
  page_count: number | null;
  current_page: number | null;
  artwork_id: string | null;
  created_at: string;
  updated_at: string;
};

export function isGrowthRevisionConflict(cause: unknown) {
  const message = cause instanceof Error ? cause.message
    : typeof cause === 'object' && cause !== null && 'message' in cause
      ? String((cause as { message?: unknown }).message ?? '') : '';
  return /changed on another device/i.test(message);
}

export function getReadingStatus(item: Pick<GrowthItem, 'reading_status' | 'state' | 'progress_percent'>): ReadingStatus {
  if (item.reading_status) return item.reading_status;
  if (item.state === 'completed') return 'finished';
  return item.progress_percent > 0 ? 'currently_reading' : 'want_to_read';
}

export type GrowthSession = {
  id: string;
  module_id: 'study' | 'read';
  item_id: string | null;
  study_activity_kind?: 'independent' | 'practice' | 'exam' | 'tutor' | null;
  source_device_id: string;
  source_device_name: string;
  request_id: string;
  status: 'in_progress' | 'completed' | 'cancelled';
  started_at: string;
  completed_at: string | null;
  duration_seconds: number | null;
};

export type GrowthRecordKind = 'verification' | 'task_breakdown_draft' | 'reading_note' | 'reading_annotation' | 'vocabulary'
  | 'practice_question' | 'practice_answer' | 'review_prompt' | 'review_answer' | 'exam' | 'exam_attempt' | 'reflection' | 'achievement'
  | 'reader_position' | 'reader_bookmark';
export type GrowthRecord = {
  id: string; module_id: GrowthModuleId; item_id: string | null; kind: GrowthRecordKind; title: string; body: string;
  metadata: Record<string, unknown>; scheduled_at: string | null; score: number | null; created_at: string; updated_at: string;
};
export type GrowthDocument = {
  id: string; profile_id: string; module_id: 'study' | 'read'; item_id: string; title: string;
  file_name: string; format: 'pdf' | 'docx' | 'pptx' | 'epub'; mime_type: string; byte_size: number;
  storage_path: string; status?: DocumentLifecycleStatus; created_at: string;
  study_processing_status?: 'uploaded' | 'processing' | 'ready' | 'partial' | 'failed' | null;
  study_processing_issue?: 'no_text' | 'some_pages' | 'unreadable' | null;
};
export type GrowthRecordAttachment = { record_id: string; document_id: string };
export type StudyPlanSlot = { id: string; item_id: string; day_of_week: number; target_minutes: number };
export type StudyPlanChange = { item_id: string; original_date: string; action: 'skip' | 'move'; moved_to_date: string | null };
export type TaskFocusSession = { id: string; task_id: string; request_id: string; status: 'in_progress' | 'completed' | 'cancelled'; started_at: string; completed_at: string | null; duration_seconds: number | null };
export type GrowthRewardRule = {
  profile_id: string; module_id: GrowthModuleId; enabled: boolean; reward_minutes: number;
  daily_cap_minutes: number; weekly_cap_minutes: number; minimum_session_minutes: number;
  require_parent_approval: boolean; updated_at: string | null;
};
export type GrowthRewardEvent = {
  id: string; profile_id: string; module_id: GrowthModuleId; source_type: 'session' | 'task'; source_id: string;
  requested_minutes: number; status: 'pending' | 'awarded' | 'capped' | 'rejected'; awarded_minutes: number;
  offer_eligible: boolean; offer_bonus_minutes: number;
  created_at: string;
};

export function growthRewardOutcome(status: string, minutes = 0) {
  if (status === 'awarded') return `${minutes} minutes of screen time earned.`;
  if (status === 'pending') return 'The screen-time reward is pending guardian approval.';
  if (status === 'capped') return 'No screen time was added because an earning cap was reached.';
  if (status === 'credits_disabled') return 'No reward was added because shared screen-time credits are off.';
  if (status === 'rewards_disabled') return 'No reward was added because this pillar’s reward rule is turned off.';
  if (status === 'not_eligible') return 'No reward was recorded because this completion did not meet an active reward rule or verified-time minimum.';
  if (status === 'rejected') return 'This completion was not eligible for a screen-time reward.';
  return 'The screen-time reward status could not be confirmed.';
}
export type StudyProgressSummary = {
  today_key: string;
  week_start_key: string;
  time_zone: string;
  today_seconds: number;
  today_sessions: number;
  today_subject_count: number;
  today_activities: StudyProgressActivity[];
  week_seconds: number;
  week_sessions: number;
  week_subject_count: number;
  week_rewarded_minutes: number;
  week_pending_rewards: number;
  all_time_sessions: number;
};
export type StudyProgressActivity = {
  id: string;
  item_id: string | null;
  duration_seconds: number;
  completed_at: string;
};
export type GrowthRewardCursor = { created_at: string; id: string };
function parseStudyProgressSummary(value: unknown): StudyProgressSummary | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const summary = value as Record<string, unknown>;
  const numberFields = ['today_seconds', 'today_sessions', 'today_subject_count', 'week_seconds', 'week_sessions',
    'week_subject_count', 'week_rewarded_minutes', 'week_pending_rewards', 'all_time_sessions'] as const;
  if (typeof summary.today_key !== 'string' || typeof summary.week_start_key !== 'string' || typeof summary.time_zone !== 'string') return null;
  const parsed = Object.fromEntries(numberFields.map((field) => [field, Number(summary[field])])) as Pick<StudyProgressSummary, typeof numberFields[number]>;
  if (numberFields.some((field) => !Number.isFinite(parsed[field]) || parsed[field] < 0)) return null;
  if (!Array.isArray(summary.today_activities)) return null;
  const todayActivities: StudyProgressActivity[] = [];
  for (const value of summary.today_activities) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const activity = value as Record<string, unknown>;
    const durationSeconds = Number(activity.duration_seconds);
    if (typeof activity.id !== 'string' || (activity.item_id !== null && typeof activity.item_id !== 'string')
      || !Number.isFinite(durationSeconds) || durationSeconds < 0 || typeof activity.completed_at !== 'string') return null;
    todayActivities.push({ id: activity.id, item_id: activity.item_id as string | null,
      duration_seconds: durationSeconds, completed_at: activity.completed_at });
  }
  return {
    today_key: summary.today_key,
    week_start_key: summary.week_start_key,
    time_zone: summary.time_zone,
    ...parsed,
    today_activities: todayActivities,
  };
}
export type WeeklyPillarGoal = { profile_id: string; module_id: ModuleKey; target_count: number; unit: 'workouts' | 'minutes' | 'sessions' | 'tasks'; active_days: number[]; updated_at: string };
export type WeeklyPillarActual = { module_id: ModuleKey; actual_value: number };
export function formatGoalDays(activeDays: number[]) {
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return [...activeDays].sort((left, right) => left - right).map((day) => labels[day]).join(', ');
}
export type GrowthModuleData = { items: GrowthItem[]; sessions: GrowthSession[]; records: GrowthRecord[];
  studyPlan: StudyPlanSlot[]; studyPlanChanges: StudyPlanChange[]; studyPlanRevision: number | null; taskFocusSessions: TaskFocusSession[];
  recordAttachments: GrowthRecordAttachment[]; studyProgressSummary: StudyProgressSummary | null };
export type GrowthOverview = {
  module_id: GrowthModuleId;
  active_items: number;
  completed_items: number;
  sessions_this_week: number;
  minutes_this_week: number;
  average_read_progress: number | null;
  due_today: number;
};
export type GrowthActivityEvent = {
  id: string;
  moduleId: GrowthModuleId;
  label: string;
  detail: string;
  occurredAt: string;
};

function client() {
  if (!supabase) throw new Error('Bloom is not configured.');
  return supabase;
}

export class GrowthDataQueryError extends Error {
  constructor(readonly resource: string, readonly code: string | null = null) {
    super(`Growth data query failed for ${resource}`);
    this.name = 'GrowthDataQueryError';
  }
}

function growthQuery<T extends { error: { code?: string } | null }>(resource: string, query: PromiseLike<T>): Promise<T> {
  return Promise.resolve(query).then((result) => {
    if (result.error) throw new GrowthDataQueryError(resource, result.error.code ?? null);
    return result;
  }, () => { throw new GrowthDataQueryError(resource); });
}

type GrowthPageResult<T> = { data: T[] | null; error: { code?: string } | null };
async function loadGrowthPages<T>(
  resource: string,
  request: (from: number, to: number) => PromiseLike<GrowthPageResult<T>>,
  pageSize = 100,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; offset < 10_000; offset += pageSize) {
    const { data } = await growthQuery(resource, request(offset, offset + pageSize - 1));
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
  throw new GrowthDataQueryError(`${resource} pagination`, 'PAGE_LIMIT');
}

// Reading and Tasks must keep working while the Study workspace schema rolls out.
const growthItemFields = `id,parent_id,module_id,item_type,title,notes,state,due_date,target_minutes,progress_percent,revision,priority,postponed_until,reading_status,reading_kind,author,genre,page_count,current_page,artwork_id,completed_at,created_at,updated_at` as const;
const studyItemFields = `${growthItemFields},study_deleted_at` as const;
const growthSessionFields = `id,module_id,item_id,source_device_id,source_device_name,request_id,status,started_at,completed_at,duration_seconds` as const;
const studySessionFields = `${growthSessionFields},study_activity_kind` as const;
const growthDocumentFields = `id,profile_id,module_id,item_id,title,file_name,format,mime_type,byte_size,storage_path,status,created_at` as const;
const studyDocumentFields = `${growthDocumentFields},study_processing_status,study_processing_issue` as const;

function selectGrowthItems(moduleId: GrowthModuleId) {
  const query = client().from('bloom_growth_items');
  return moduleId === 'study' ? query.select(studyItemFields) : query.select(growthItemFields);
}

function selectGrowthDocuments(moduleId: 'study' | 'read') {
  const query = client().from('bloom_growth_documents');
  return moduleId === 'study' ? query.select(studyDocumentFields) : query.select(growthDocumentFields);
}

async function loadRecentStudySessions(profileId: string, limit = 100): Promise<GrowthSession[]> {
  const [recent, active] = await Promise.all([
    growthQuery('recent Study sessions', client().from('bloom_growth_sessions').select(studySessionFields)
      .eq('profile_id', profileId).eq('module_id', 'study').order('started_at', { ascending: false }).limit(limit)),
    growthQuery('active Study sessions', client().from('bloom_growth_sessions').select(studySessionFields)
      .eq('profile_id', profileId).eq('module_id', 'study').eq('status', 'in_progress')),
  ]);
  const sessions = new Map<string, GrowthSession>();
  for (const session of [...(recent.data ?? []), ...(active.data ?? [])]) sessions.set(session.id, session as GrowthSession);
  return [...sessions.values()].sort((left, right) => Date.parse(right.started_at) - Date.parse(left.started_at));
}

export async function loadGrowthModule(profileId: string, moduleId: GrowthModuleId): Promise<GrowthModuleData> {
  const db = client();
  const [items, sessions, records, studyPlan, studyPlanChanges, taskFocusSessions, recordAttachments, studyProgressSummary] = await Promise.all([
    loadGrowthPages('bloom_growth_items', (from, to) => selectGrowthItems(moduleId)
      .eq('profile_id', profileId).eq('module_id', moduleId).order('updated_at', { ascending: false }).range(from, to)),
    moduleId === 'tasks'
      ? Promise.resolve([])
      : moduleId === 'study' ? loadRecentStudySessions(profileId)
      : loadGrowthPages('bloom_growth_sessions', (from, to) => db.from('bloom_growth_sessions')
        .select(growthSessionFields)
        .eq('profile_id', profileId).eq('module_id', moduleId).order('started_at', { ascending: false }).range(from, to)),
    loadGrowthPages('bloom_growth_records', (from, to) => db.from('bloom_growth_records')
      .select('id,module_id,item_id,kind,title,body,metadata,scheduled_at,score,created_at,updated_at')
      .eq('profile_id', profileId).eq('module_id', moduleId).order('created_at', { ascending: false }).range(from, to)),
    moduleId === 'study'
      ? growthQuery('bloom_study_plan_slots', db.from('bloom_study_plan_slots').select('id,item_id,day_of_week,target_minutes').eq('profile_id', profileId).order('day_of_week'))
      : Promise.resolve({ data: [], error: null }),
    moduleId === 'study'
      ? growthQuery('bloom_study_plan_changes', db.from('bloom_study_plan_changes').select('item_id,original_date,action,moved_to_date').eq('profile_id', profileId).order('original_date'))
      : Promise.resolve({ data: [], error: null }),
    moduleId === 'tasks'
      ? loadGrowthPages('bloom_task_focus_sessions', (from, to) => db.from('bloom_task_focus_sessions')
        .select('id,task_id,request_id,status,started_at,completed_at,duration_seconds')
        .eq('profile_id', profileId).order('started_at', { ascending: false }).range(from, to))
      : Promise.resolve([]),
    moduleId === 'study'
      ? loadGrowthPages('bloom_growth_record_attachments', (from, to) => db.from('bloom_growth_record_attachments')
        .select('record_id,document_id').eq('profile_id', profileId).range(from, to))
      : Promise.resolve([]),
    moduleId === 'study'
      ? growthQuery('Study progress summary', db.rpc('bloom_study_progress_summary'))
        .then(({ data }) => parseStudyProgressSummary(data)).catch(() => null)
      : Promise.resolve(null),
  ]);
  return {
    items: (items as unknown[]).map((item) => ({ ...(item as object), revision: Number((item as { revision: unknown }).revision), progress_percent: Number((item as { progress_percent: unknown }).progress_percent) })) as GrowthItem[],
    sessions: sessions as GrowthSession[],
    records: records as GrowthRecord[],
    studyPlan: (studyPlan.data ?? []).map((slot) => ({ ...slot, day_of_week: Number(slot.day_of_week), target_minutes: Number(slot.target_minutes) })) as StudyPlanSlot[],
    studyPlanChanges: (studyPlanChanges.data ?? []) as StudyPlanChange[],
    studyPlanRevision: null,
    taskFocusSessions: taskFocusSessions.map((session) => ({ ...session,
      duration_seconds: session.duration_seconds == null ? null : Number(session.duration_seconds) })) as TaskFocusSession[],
    recordAttachments,
    studyProgressSummary,
  };
}

export async function loadStudyPlanModule(profileId: string): Promise<GrowthModuleData> {
  const db = client();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    // Read the revision before the slots so a concurrent change can only make a save stale.
    const revision = await growthQuery('study schedule revision', db.rpc('bloom_get_study_plan_revision').abortSignal(controller.signal))
      .then(({ data }) => {
        const value = Number(data);
        return Number.isSafeInteger(value) && value > 0 ? value : null;
      }).catch((cause: unknown) => {
        if (controller.signal.aborted) throw cause;
        return null;
      });
    const [items, studyPlan, studyPlanChanges] = await Promise.all([
      loadGrowthPages('bloom_growth_items', (from, to) => db.from('bloom_growth_items')
        .select(studyItemFields)
        .eq('profile_id', profileId).eq('module_id', 'study').order('updated_at', { ascending: false }).range(from, to).abortSignal(controller.signal)),
      growthQuery('bloom_study_plan_slots', db.from('bloom_study_plan_slots')
        .select('id,item_id,day_of_week,target_minutes').eq('profile_id', profileId).order('day_of_week').abortSignal(controller.signal)),
      growthQuery('bloom_study_plan_changes', db.from('bloom_study_plan_changes')
        .select('item_id,original_date,action,moved_to_date').eq('profile_id', profileId).order('original_date').abortSignal(controller.signal)),
    ]);
    return {
      items: (items as unknown[]).map((item) => ({ ...(item as object), revision: Number((item as { revision: unknown }).revision), progress_percent: Number((item as { progress_percent: unknown }).progress_percent) })) as GrowthItem[],
      sessions: [],
      records: [],
      studyPlan: (studyPlan.data ?? []).map((slot) => ({ ...slot, day_of_week: Number(slot.day_of_week), target_minutes: Number(slot.target_minutes) })) as StudyPlanSlot[],
      studyPlanChanges: (studyPlanChanges.data ?? []) as StudyPlanChange[],
      studyPlanRevision: revision,
      taskFocusSessions: [],
      recordAttachments: [],
      studyProgressSummary: null,
    };
  } catch (cause) {
    if (controller.signal.aborted) throw new GrowthDataQueryError('Study plan', 'TIMEOUT');
    throw cause;
  } finally {
    clearTimeout(timeout);
  }
}

export async function loadReadSessionsSince(profileId: string, startedAfter: string): Promise<GrowthSession[]> {
  const data = await loadGrowthPages('bloom_growth_sessions', (from, to) => client().from('bloom_growth_sessions')
    .select(growthSessionFields)
    .eq('profile_id', profileId).eq('module_id', 'read').gte('started_at', startedAfter)
    .order('started_at', { ascending: false }).range(from, to));
  return data.map((session) => ({ ...session,
    duration_seconds: session.duration_seconds == null ? null : Number(session.duration_seconds) })) as GrowthSession[];
}

export async function loadGrowthDocuments(moduleId: 'study' | 'read'): Promise<GrowthDocument[]> {
  const data = await loadGrowthPages('bloom_growth_documents', (from, to) => selectGrowthDocuments(moduleId)
    .eq('module_id', moduleId).eq('status', 'ready').order('created_at', { ascending: false }).range(from, to));
  return data.map((document) => ({ ...document, byte_size: Number(document.byte_size) })) as GrowthDocument[];
}

export async function loadIncompleteGrowthDocuments(moduleId: 'study' | 'read'): Promise<{ id: string; storagePath: string; status: 'pending' | 'deleting'; createdAt: string }[]> {
  const rows: { id: string; storage_path: string; status: string; created_at: string }[] = [];
  const pageSize = 100;
  for (let offset = 0; offset < 10_000; offset += pageSize) {
    const { data } = await growthQuery('bloom_growth_documents', client().from('bloom_growth_documents')
      .select('id,storage_path,status,created_at')
      .eq('module_id', moduleId).in('status', ['pending', 'deleting'])
      .order('created_at', { ascending: true }).range(offset, offset + pageSize - 1));
    const page = (data ?? []) as typeof rows;
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows.map((row) => ({
    id: String(row.id), storagePath: String(row.storage_path),
    status: row.status === 'deleting' ? 'deleting' : 'pending', createdAt: String(row.created_at),
  }));
}

export async function loadGrowthDocumentsPage(
  moduleId: 'study' | 'read',
  options: { limit?: number; offset?: number } = {},
): Promise<{ documents: GrowthDocument[]; hasMore: boolean }> {
  const limit = Math.max(1, Math.min(100, options.limit ?? 25));
  const offset = Math.max(0, options.offset ?? 0);
  const { data } = await growthQuery('bloom_growth_documents', selectGrowthDocuments(moduleId)
    .eq('module_id', moduleId)
    .eq('status', 'ready')
    .order('created_at', { ascending: false })
    .range(offset, offset + limit));
  const rows = ((data ?? []).map((document) => ({ ...document, byte_size: Number(document.byte_size) })) as GrowthDocument[]);
  return {
    documents: rows.slice(0, limit),
    hasMore: rows.length > limit,
  };
}

export async function loadGrowthDocumentById(
  profileId: string,
  moduleId: 'study' | 'read',
  documentId: string,
): Promise<GrowthDocument | null> {
  const { data } = await growthQuery('bloom_growth_documents', selectGrowthDocuments(moduleId)
    .eq('profile_id', profileId)
    .eq('module_id', moduleId)
    .eq('status', 'ready')
    .eq('id', documentId)
    .maybeSingle());
  return data ? ({ ...data, byte_size: Number(data.byte_size) } as GrowthDocument) : null;
}

export async function loadGrowthItemById(
  profileId: string,
  moduleId: GrowthModuleId,
  itemId: string,
): Promise<GrowthItem | null> {
  const { data } = await growthQuery('bloom_growth_items', selectGrowthItems(moduleId)
    .eq('profile_id', profileId)
    .eq('module_id', moduleId)
    .eq('id', itemId)
    .maybeSingle());
  return data ? ({ ...data, revision: Number(data.revision), progress_percent: Number(data.progress_percent) } as GrowthItem) : null;
}

export async function loadDocumentReaderRecords(profileId: string, documentId: string): Promise<GrowthRecord[]> {
  const data = await loadGrowthPages('bloom_growth_records', (from, to) => client().from('bloom_growth_records')
    .select('id,module_id,item_id,kind,title,body,metadata,scheduled_at,score,created_at,updated_at')
    .eq('profile_id', profileId)
    .eq('module_id', 'read')
    .in('kind', ['reader_position', 'reader_bookmark'])
    .contains('metadata', { document_id: documentId })
    .order('created_at', { ascending: false }).range(from, to));
  return data as GrowthRecord[];
}

export async function loadReaderPosition(profileId: string, documentId: string): Promise<GrowthRecord | null> {
  const { data, error } = await growthQuery('reader position', client().from('bloom_growth_records')
    .select('id,module_id,item_id,kind,title,body,metadata,scheduled_at,score,created_at,updated_at')
    .eq('profile_id', profileId).eq('module_id', 'read').eq('kind', 'reader_position')
    .contains('metadata', { document_id: documentId }).maybeSingle());
  if (error) throw error;
  return data as GrowthRecord | null;
}

export async function upsertReaderPosition(documentId: string, title: string, body: string, positionAt: string): Promise<string> {
  const { data, error } = await client().rpc('bloom_upsert_reader_position_v2', {
    p_document_id: documentId,
    p_title: title,
    p_body: body,
    p_position_at: positionAt,
  });
  if (error || typeof data !== 'string') throw error ?? new Error('Could not save reading position.');
  return data;
}

export async function createGrowthDocument(args: {
  moduleId: 'study' | 'read'; itemId: string; title: string; fileName: string; format: 'pdf' | 'docx' | 'pptx' | 'epub';
  mimeType: string; byteSize: number; requestId: string;
}) {
  const { data, error } = await client().rpc('bloom_create_growth_document', {
    p_module_id: args.moduleId, p_item_id: args.itemId, p_title: args.title, p_file_name: args.fileName,
    p_format: args.format, p_mime_type: args.mimeType, p_byte_size: args.byteSize, p_request_id: args.requestId,
  });
  if (error) throw error;
  if (!data || typeof data.id !== 'string' || typeof data.storage_path !== 'string') throw new Error('Could not prepare the private upload.');
  const status: DocumentLifecycleStatus = data.status === 'ready' || data.status === 'deleting' ? data.status : 'pending';
  return { id: data.id as string, storagePath: data.storage_path as string, status };
}

export async function confirmGrowthDocument(documentId: string) {
  const { error } = await client().rpc('bloom_confirm_growth_document', { p_document_id: documentId });
  if (error) throw error;
}

export async function beginDeleteGrowthDocument(documentId: string) {
  const { error } = await client().rpc('bloom_begin_delete_growth_document', { p_document_id: documentId });
  if (error) throw error;
}

export async function finalizeDeleteGrowthDocument(documentId: string) {
  const { error } = await client().rpc('bloom_delete_growth_document', { p_document_id: documentId });
  if (error) throw error;
}

export async function removeGrowthDocumentObject(storagePath: string) {
  const { error } = await client().storage.from('bloom-growth-content').remove([storagePath]);
  if (error) throw error;
}

export async function storageObjectExists(storagePath: string): Promise<boolean> {
  const parts = storagePath.split('/');
  const fileName = parts.pop();
  const folder = parts.join('/');
  if (!fileName) return false;
  const { data, error } = await client().storage.from('bloom-growth-content').list(folder, { search: fileName, limit: 10 });
  if (error) throw error;
  return (data ?? []).some((entry) => entry.name === fileName);
}

export async function deleteGrowthDocument(document: Pick<GrowthDocument, 'id' | 'storage_path'>) {
  await runDocumentDelete({
    documentId: document.id,
    storagePath: document.storage_path,
    beginDelete: beginDeleteGrowthDocument,
    removeObject: removeGrowthDocumentObject,
    finalizeDelete: finalizeDeleteGrowthDocument,
  });
}

export async function uploadGrowthDocumentContent(storagePath: string, content: ArrayBuffer, mimeType: string) {
  const { error } = await client().storage.from('bloom-growth-content').upload(storagePath, content, {
    contentType: mimeType,
    upsert: false,
  });
  if (error) throw error;
}

export async function createGrowthDocumentUrl(storagePath: string) {
  const { data, error } = await client().storage.from('bloom-growth-content').createSignedUrl(storagePath, 3600);
  if (error || !data?.signedUrl) throw error ?? new Error('Could not open this private file.');
  return data.signedUrl;
}

export async function saveMockExamAttempt(examId: string, answers: Record<string, string>, durationSeconds: number, requestId: string) {
  const { data, error } = await client().rpc('bloom_submit_mock_exam_objective', {
    p_exam_id: examId, p_answers: answers, p_duration_seconds: durationSeconds, p_request_id: requestId,
  });
  if (error) throw error;
  return data as { record_id: string; score: number; results: unknown[]; duration_seconds: number; assessment_scope: 'objective' };
}

export async function requestMockExamAssessment(requestId: string, examId: string, answers: Record<string, string>, durationSeconds: number) {
  const { data, error } = await client().functions.invoke('bloom-mock-exam-assess', {
    body: { request_id: requestId, exam_id: examId, answers, duration_seconds: durationSeconds },
  });
  if (error || !data || data.status !== 'assessed' || typeof data.score !== 'number' || !Array.isArray(data.results)) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'AI assessment is unavailable or Study consent is incomplete.');
  }
  return data as { status: 'assessed'; record_id: string; score: number; results: unknown[]; duration_seconds: number; assessment_scope: 'mixed'; uncertainty: string };
}

export async function setStudyDocumentAiConsent(consent: boolean, adultAttested: boolean) {
  const { error } = await client().rpc('bloom_set_document_ai_consent', { p_consent: consent, p_adult_attested: adultAttested });
  if (error) throw error;
}

export async function requestStudyDocumentHelp(requestId: string, documentId: string, prompt: string) {
  const { data, error } = await client().functions.invoke('bloom-study-document-help', {
    body: { request_id: requestId, document_id: documentId, prompt },
  });
  if (error || !data || data.status !== 'answered' || typeof data.answer !== 'string' || !Array.isArray(data.citations)) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Source-aware help is unavailable or consent is incomplete.');
  }
  return data as { id: string; answer: string; uncertainty: string; citations: { reference: string; quote: string }[] };
}

export async function loadStudyDocumentAnswers(documentId: string) {
  const { data, error } = await client().from('bloom_document_help_answers')
    .select('id,question,answer,uncertainty,citations,created_at').eq('document_id', documentId)
    .order('created_at', { ascending: false }).limit(20);
  if (error) throw error;
  return (data ?? []) as { id: string; question: string; answer: string; uncertainty: string;
    citations: { reference: string; quote: string }[]; created_at: string }[];
}

export async function loadGrowthActivity(profileId: string): Promise<GrowthActivityEvent[]> {
  const db = client();
  const [items, sessions] = await Promise.all([
    db.from('bloom_growth_items')
      .select('id,module_id,item_type,title,state,completed_at')
      .eq('profile_id', profileId).order('updated_at', { ascending: false }).limit(100),
    db.from('bloom_growth_sessions')
      .select('id,module_id,item_id,started_at,completed_at,duration_seconds')
      .eq('profile_id', profileId).eq('status', 'completed').order('completed_at', { ascending: false }).limit(50),
  ]);
  if (items.error) throw items.error;
  if (sessions.error) throw sessions.error;
  const itemTitles = new Map((items.data ?? []).map((item) => [item.id, item.title]));
  const itemEvents = (items.data ?? []).filter((item) => item.state === 'completed' && item.completed_at).map((item) => ({
    id: `item:${item.id}`,
    moduleId: item.module_id as GrowthModuleId,
    label: item.item_type === 'task' ? 'Task completed' : 'Reading item finished',
    detail: item.title,
    occurredAt: String(item.completed_at),
  }));
  const sessionEvents = (sessions.data ?? []).map((session) => ({
    id: `session:${session.id}`,
    moduleId: session.module_id as GrowthModuleId,
    label: session.module_id === 'study' ? 'Study session' : 'Reading session',
    detail: `${itemTitles.get(session.item_id) ?? 'Activity'} · ${Math.floor(Number(session.duration_seconds ?? 0) / 60)} min`,
    occurredAt: String(session.completed_at ?? session.started_at),
  }));
  return [...itemEvents, ...sessionEvents].sort((left, right) => Date.parse(right.occurredAt) - Date.parse(left.occurredAt));
}

export async function loadGrowthOverview(): Promise<GrowthOverview[]> {
  const { data, error } = await client().rpc('bloom_growth_overview');
  if (error) throw error;
  return (data ?? []).map((row: Record<string, unknown>) => ({
    module_id: row.module_id as GrowthModuleId,
    active_items: Number(row.active_items ?? 0),
    completed_items: Number(row.completed_items ?? 0),
    sessions_this_week: Number(row.sessions_this_week ?? 0),
    minutes_this_week: Number(row.minutes_this_week ?? 0),
    average_read_progress: row.average_read_progress == null ? null : Number(row.average_read_progress),
    due_today: Number(row.due_today ?? 0),
  }));
}

export async function loadWeeklyPillarGoals(): Promise<WeeklyPillarGoal[]> {
  const { data } = await growthQuery('bloom_weekly_pillar_goals', client().from('bloom_weekly_pillar_goals')
    .select('profile_id,module_id,target_count,unit,active_days,updated_at').order('module_id'));
  return (data ?? []).map((goal) => ({ ...goal, target_count: Number(goal.target_count),
    active_days: (goal.active_days as number[]).map(Number) })) as WeeklyPillarGoal[];
}

export async function loadWeeklyPillarActuals(): Promise<WeeklyPillarActual[]> {
  const { data, error } = await client().rpc('bloom_weekly_pillar_actuals');
  if (error) throw error;
  return (data ?? []).map((row: Record<string, unknown>) => ({
    module_id: row.module_id as ModuleKey,
    actual_value: Number(row.actual_value ?? 0),
  }));
}

export async function saveWeeklyPillarGoals(goals: Pick<WeeklyPillarGoal, 'module_id' | 'target_count' | 'active_days'>[]) {
  const { error } = await client().rpc('bloom_save_weekly_pillar_goals', { p_goals: goals.map((goal) => ({
    module_id: goal.module_id, target_count: goal.target_count, active_days: goal.active_days,
  })) });
  if (error) throw error;
}

export async function loadGrowthRewards(profileId: string) {
  const db = client();
  const [rules, events] = await Promise.all([
    growthQuery('bloom_growth_reward_rules', db.from('bloom_growth_reward_rules')
      .select('profile_id,module_id,enabled,reward_minutes,daily_cap_minutes,weekly_cap_minutes,minimum_session_minutes,require_parent_approval,updated_at')
      .eq('profile_id', profileId)),
    growthQuery('bloom_growth_reward_events', db.from('bloom_growth_reward_events')
      .select('id,profile_id,module_id,source_type,source_id,requested_minutes,status,awarded_minutes,offer_eligible,offer_bonus_minutes,created_at')
      .eq('profile_id', profileId).order('created_at', { ascending: false }).limit(30)),
  ]);
  return {
    rules: (rules.data ?? []).map((rule) => ({ ...rule,
      reward_minutes: Number(rule.reward_minutes), daily_cap_minutes: Number(rule.daily_cap_minutes),
      weekly_cap_minutes: Number(rule.weekly_cap_minutes), minimum_session_minutes: Number(rule.minimum_session_minutes),
    })) as GrowthRewardRule[],
    events: (events.data ?? []).map((event) => ({ ...event,
      requested_minutes: Number(event.requested_minutes), awarded_minutes: Number(event.awarded_minutes),
      offer_bonus_minutes: Number(event.offer_bonus_minutes),
    })) as GrowthRewardEvent[],
  };
}

export async function loadPendingGrowthRewards(
  profileId: string,
  moduleIds: GrowthModuleId[] = ['study', 'read', 'tasks'],
  cursor: GrowthRewardCursor | null = null,
  limit = 20,
): Promise<{ events: GrowthRewardEvent[]; hasMore: boolean; nextCursor: GrowthRewardCursor | null }> {
  const pageSize = Number.isFinite(limit) ? Math.max(1, Math.min(50, Math.floor(limit))) : 20;
  const allowedModules = moduleIds.filter((moduleId) => ['study', 'read', 'tasks'].includes(moduleId));
  if (allowedModules.length === 0) return { events: [], hasMore: false, nextCursor: null };
  let query = client().from('bloom_growth_reward_events')
    .select('id,profile_id,module_id,source_type,source_id,requested_minutes,status,awarded_minutes,offer_eligible,offer_bonus_minutes,created_at')
    .eq('profile_id', profileId).eq('status', 'pending').in('module_id', allowedModules)
    .order('created_at', { ascending: true }).order('id', { ascending: true }).limit(pageSize + 1);
  if (cursor) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(cursor.created_at)
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cursor.id)) {
      throw new Error('Invalid pending reward cursor');
    }
    query = query.or(`created_at.gt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.gt.${cursor.id})`);
  }
  const { data } = await growthQuery('pending growth rewards', query);
  const rows = (data ?? []).map((event) => ({ ...event,
    requested_minutes: Number(event.requested_minutes), awarded_minutes: Number(event.awarded_minutes),
    offer_bonus_minutes: Number(event.offer_bonus_minutes),
  })) as GrowthRewardEvent[];
  const events = rows.slice(0, pageSize);
  const last = events.at(-1);
  return {
    events,
    hasMore: rows.length > pageSize,
    nextCursor: last ? { created_at: last.created_at, id: last.id } : cursor,
  };
}

export async function loadGrowthRewardEvent(
  profileId: string,
  moduleId: GrowthModuleId,
  sourceId: string,
  sourceType: GrowthRewardEvent['source_type'] = 'session',
) {
  const { data, error } = await client().from('bloom_growth_reward_events')
    .select('id,profile_id,module_id,source_type,source_id,requested_minutes,status,awarded_minutes,offer_eligible,offer_bonus_minutes,created_at')
    .eq('profile_id', profileId).eq('module_id', moduleId).eq('source_id', sourceId)
    .eq('source_type', sourceType)
    .maybeSingle();
  if (error) throw error;
  return data ? { ...data, requested_minutes: Number(data.requested_minutes), awarded_minutes: Number(data.awarded_minutes),
    offer_bonus_minutes: Number(data.offer_bonus_minutes) } as GrowthRewardEvent : null;
}

export async function loadGrowthRewardRuleEnabled(profileId: string, moduleId: GrowthModuleId) {
  const { data, error } = await client().from('bloom_growth_reward_rules')
    .select('enabled').eq('profile_id', profileId).eq('module_id', moduleId).maybeSingle();
  if (error) throw error;
  return data?.enabled ?? null;
}

export async function saveGrowthRewardRule(rule: Omit<GrowthRewardRule, 'profile_id' | 'updated_at'> & { profile_id: string }) {
  const { error } = await client().rpc('bloom_save_growth_reward_rules', {
    p_profile_id: rule.profile_id, p_module_id: rule.module_id, p_enabled: rule.enabled,
    p_reward_minutes: rule.reward_minutes, p_daily_cap_minutes: rule.daily_cap_minutes,
    p_weekly_cap_minutes: rule.weekly_cap_minutes, p_minimum_session_minutes: rule.minimum_session_minutes,
    p_require_parent_approval: rule.require_parent_approval,
  });
  if (error) throw error;
}

export async function reviewGrowthReward(eventId: string, approve: boolean) {
  const { data, error } = await client().rpc('bloom_review_growth_reward', { p_event_id: eventId, p_approve: approve });
  if (error) throw error;
  await requestWalletRefresh();
  return Number(data ?? 0);
}

export async function createGrowthItem(args: {
  moduleId: GrowthModuleId;
  title: string;
  notes: string;
  dueDate?: string | null;
  targetMinutes?: number | null;
  requestId: string;
}) {
  const itemType: GrowthItemType = args.moduleId === 'study' ? 'subject' : args.moduleId === 'read' ? 'reading' : 'task';
  const { data, error } = await client().rpc('bloom_create_growth_item', {
    p_module_id: args.moduleId,
    p_item_type: itemType,
    p_title: args.title,
    p_notes: args.notes,
    p_due_date: args.dueDate ?? null,
    p_target_minutes: args.targetMinutes ?? null,
    p_request_id: args.requestId,
  });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('Bloom could not save this item.');
  return data;
}

export async function createGrowthTask(args: {
  title: string; notes: string; dueDate?: string | null; priority: TaskPriority; requestId: string;
}) {
  const { data, error } = await client().rpc('bloom_create_growth_task_v2', {
    p_title: args.title, p_notes: args.notes, p_due_date: args.dueDate ?? null,
    p_priority: args.priority, p_request_id: args.requestId,
  });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('Bloom could not save this task.');
  return data;
}

export async function createReadingItem(args: {
  title: string; notes: string; author: string; genre: string; pageCount: number | null;
  currentPage: number | null; status: ReadingStatus; readingKind: ReadingKind; requestId: string;
}) {
  const { data, error } = await client().rpc('bloom_create_reading_item_v2', {
    p_title: args.title, p_notes: args.notes, p_author: args.author, p_genre: args.genre,
    p_page_count: args.pageCount, p_current_page: args.currentPage,
    p_reading_status: args.status, p_reading_kind: args.readingKind, p_request_id: args.requestId,
  });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('Bloom could not save this reading item.');
  return data;
}

export async function createGrowthChild(args: {
  parentId: string; itemType: Exclude<GrowthItemType, 'subject' | 'reading' | 'project' | 'task'> | 'project' | 'task';
  title: string; notes: string; dueDate?: string | null; requestId: string;
}) {
  const { data, error } = await client().rpc('bloom_create_growth_child', {
    p_parent_id: args.parentId, p_item_type: args.itemType, p_title: args.title, p_notes: args.notes,
    p_due_date: args.dueDate ?? null, p_request_id: args.requestId,
  });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('Bloom could not save this item.');
  return data;
}

export async function createGrowthProject(args: { title: string; notes: string; dueDate?: string | null; requestId: string }) {
  const { data, error } = await client().rpc('bloom_create_growth_project', {
    p_title: args.title, p_notes: args.notes, p_due_date: args.dueDate ?? null, p_request_id: args.requestId,
  });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('Bloom could not save this project.');
  return data;
}

export async function saveStudyPlan(entries: { itemId: string; dayOfWeek: number; targetMinutes: number }[], expectedRevision: number) {
  const { data, error } = await client().rpc('bloom_save_study_plan_v2', {
    p_expected_revision: expectedRevision,
    p_entries: entries.map((entry) => ({
    item_id: entry.itemId, day_of_week: entry.dayOfWeek, target_minutes: entry.targetMinutes,
  })) });
  if (error) throw error;
  return Number(data ?? expectedRevision + 1);
}

export async function changeStudyOccurrence(itemId: string, originalDate: string, action: 'skip' | 'move', movedToDate?: string) {
  const { error } = await client().rpc('bloom_change_study_occurrence', {
    p_item_id: itemId, p_original_date: originalDate, p_action: action, p_moved_to_date: movedToDate ?? null,
  });
  if (error) throw error;
}

export async function startTaskFocus(taskId: string, requestId: string) {
  const { data, error } = await client().rpc('bloom_start_task_focus', { p_task_id: taskId, p_request_id: requestId });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('Bloom could not start Focus.');
  return data;
}

export async function finishTaskFocus(sessionId: string, cancel = false) {
  const { data, error } = await client().rpc('bloom_finish_task_focus', { p_session_id: sessionId, p_cancel: cancel });
  if (error) throw error;
  if (cancel) return { durationSeconds: null, completedAt: null };
  const result = data?.[0];
  if (!result || typeof result.duration_seconds !== 'number') throw new Error('Bloom could not finish Focus.');
  return { durationSeconds: result.duration_seconds, completedAt: String(result.completed_at) };
}

export async function saveGrowthRecord(args: {
  moduleId: GrowthModuleId; itemId?: string | null; kind: GrowthRecordKind; title: string; body: string;
  metadata?: Record<string, unknown>; scheduledAt?: string | null; score?: number | null; requestId: string;
}) {
  const { data, error } = await client().rpc('bloom_save_growth_record', {
    p_module_id: args.moduleId, p_item_id: args.itemId ?? null, p_kind: args.kind, p_title: args.title,
    p_body: args.body, p_metadata: args.metadata ?? {}, p_scheduled_at: args.scheduledAt ?? null,
    p_score: args.score ?? null, p_request_id: args.requestId,
  });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('Bloom could not save this entry.');
  return data;
}

export async function updateGrowthRecord(recordId: string, title: string, body: string, metadata: Record<string, unknown>) {
  const { error } = await client().rpc('bloom_update_growth_record', { p_record_id: recordId, p_title: title, p_body: body, p_metadata: metadata });
  if (error) throw error;
}

export async function saveStudyVerification(itemId: string, title: string, body: string, documentId: string | null, requestId: string) {
  const { data, error } = await client().rpc('bloom_save_study_verification', {
    p_item_id: itemId,
    p_title: title,
    p_body: body,
    p_document_id: documentId,
    p_request_id: requestId,
  });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('Bloom could not save this Study verification.');
  return data;
}

export async function updateStudyVerification(recordId: string, title: string, body: string, documentId: string | null) {
  const { error } = await client().rpc('bloom_update_study_verification', {
    p_record_id: recordId,
    p_title: title,
    p_body: body,
    p_document_id: documentId,
  });
  if (error) throw error;
}

export async function deleteGrowthRecord(recordId: string) {
  const { error } = await client().rpc('bloom_delete_growth_record', { p_record_id: recordId });
  if (error) throw error;
}

export async function submitStudyReview(promptId: string, response: string, rating: 'hard' | 'remembered' | 'easy', nextDays: number, requestId: string) {
  const { data, error } = await client().rpc('bloom_submit_study_review', {
    p_prompt_id: promptId, p_response: response, p_rating: rating, p_next_days: nextDays, p_request_id: requestId,
  });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('Bloom could not schedule the next review.');
  return data;
}

export async function updateGrowthItem(item: GrowthItem, update: {
  title?: string;
  notes?: string;
  dueDate?: string | null;
  state?: GrowthItemState;
  progressPercent?: number;
}) {
  const changes: Record<string, string | number | null> = {};
  if (update.title !== undefined) changes.title = update.title;
  if (update.notes !== undefined) changes.notes = update.notes;
  if (update.dueDate !== undefined) changes.due_date = update.dueDate;
  if (update.state !== undefined) changes.state = update.state;
  if (update.progressPercent !== undefined) changes.progress_percent = update.progressPercent;
  const { error } = await client().rpc('bloom_patch_growth_item', {
    p_item_id: item.id,
    p_expected_revision: item.revision,
    p_changes: changes,
  });
  if (error) throw error;
  if (item.module_id === 'tasks' && update.state === 'completed') await requestWalletRefresh();
}

export async function updateGrowthTaskMetadata(item: GrowthItem, priority: TaskPriority, postponedUntil: string | null) {
  const { error } = await client().rpc('bloom_patch_task_metadata', {
    p_item_id: item.id,
    p_expected_revision: item.revision,
    p_priority: priority,
    p_postponed_until: postponedUntil,
  });
  if (error) throw error;
}

export async function updateGrowthReadingDetails(item: GrowthItem, details: {
  author: string; genre: string; pageCount: number | null; currentPage: number | null; status: ReadingStatus;
  readingKind?: ReadingKind; title?: string; notes?: string;
}) {
  const changes: Record<string, string | number | null> = {
    author: details.author, genre: details.genre, page_count: details.pageCount,
    current_page: details.currentPage, reading_status: details.status,
    reading_kind: details.readingKind ?? item.reading_kind ?? 'book',
  };
  if (details.title !== undefined) changes.title = details.title;
  if (details.notes !== undefined) changes.notes = details.notes;
  const { error } = await client().rpc('bloom_patch_growth_item', {
    p_item_id: item.id,
    p_expected_revision: item.revision,
    p_changes: changes,
  });
  if (error) throw error;
}

export async function startGrowthSession(moduleId: 'study' | 'read', itemId: string, sourceDevice: { deviceId: string; displayName: string }, requestId: string) {
  const { data, error } = await client().rpc('bloom_start_growth_session', {
    p_module_id: moduleId, p_item_id: itemId, p_source_device_id: sourceDevice.deviceId,
    p_source_device_name: sourceDevice.displayName, p_request_id: requestId,
  });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('Bloom could not start this session.');
  return data;
}

export async function finishGrowthSession(sessionId: string) {
  const { data, error } = await client().rpc('bloom_finish_growth_session', { p_session_id: sessionId });
  if (error) throw error;
  const result = data?.[0];
  if (!result || typeof result.duration_seconds !== 'number') throw new Error('Bloom could not finish this session.');
  await requestWalletRefresh();
  return { durationSeconds: result.duration_seconds, completedAt: String(result.completed_at) };
}

export async function cancelGrowthSession(sessionId: string) {
  const { error } = await client().rpc('bloom_cancel_growth_session', { p_session_id: sessionId });
  if (error) throw error;
}

export function formatElapsed(seconds: number) {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainder = safeSeconds % 60;
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

export async function syncOfflineGrowthSession(args: {
  activityId: string;
  moduleId: 'study' | 'read';
  itemId: string;
  sourceDeviceId: string;
  sourceDeviceName: string;
  startedAt: string;
  completedAt: string;
  durationSeconds: number;
}) {
  const { data, error } = await client().rpc('bloom_sync_offline_growth_session', {
    p_activity_id: args.activityId,
    p_module_id: args.moduleId,
    p_item_id: args.itemId,
    p_source_device_id: args.sourceDeviceId,
    p_source_device_name: args.sourceDeviceName,
    p_started_at: args.startedAt,
    p_completed_at: args.completedAt,
    p_duration_seconds: args.durationSeconds,
  });
  if (error) throw error;
  return data as { session_id: string; status: string; duplicate: boolean; credits_earned_minutes: number; duration_seconds: number };
}

export async function syncOfflineTaskCompletion(activityId: string, itemId: string, expectedRevision: number, completedAt: string) {
  const { data, error } = await client().rpc('bloom_sync_offline_task_completion_v2', {
    p_activity_id: activityId,
    p_item_id: itemId,
    p_expected_revision: expectedRevision,
    p_completed_at: completedAt,
  });
  if (error) throw error;
  if (data?.status === 'accepted') await requestWalletRefresh();
  return data as { item_id: string; status: 'accepted' | 'archived' | 'conflict'; duplicate: boolean };
}
