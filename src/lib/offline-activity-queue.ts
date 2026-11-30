export type QueueStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem?: (key: string) => Promise<void>;
};

export type OfflineScope = {
  profileId: string;
  deviceId: string;
};

export type OfflineWorkoutResult = {
  exercise_id: string;
  sets_completed: number;
  reps_completed?: number;
  duration_seconds?: number;
  weight_kg?: number;
  distance_km?: number;
};

export type OfflineActivityPayload =
  | {
      kind: 'exercise_session';
      planId: string | null;
      title: string;
      startedAt: string;
      completedAt: string;
      durationSeconds: number;
      results: OfflineWorkoutResult[];
    }
  | {
      kind: 'study_session' | 'read_session';
      moduleId: 'study' | 'read';
      itemId: string;
      itemTitle: string;
      sourceDeviceId: string;
      sourceDeviceName: string;
      startedAt: string;
      completedAt: string;
      durationSeconds: number;
    }
  | {
      kind: 'study_independent_history';
      subjectId: string | null;
      startedAt: string;
      completedAt: string;
      durationSeconds: number;
    }
  | {
      kind: 'task_completion';
      itemId: string;
      itemTitle: string;
      completedAt: string;
      expectedRevision: number;
    };

export type QueuedOfflineActivity = {
  activityId: string;
  profileId: string;
  deviceId: string;
  status: 'pending' | 'conflict';
  createdAt: string;
  attempts: number;
  lastError: string | null;
  payload: OfflineActivityPayload;
};

export class OfflineActivityConflict extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OfflineActivityConflict';
  }
}

export function isTransientNetworkError(cause: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (!cause || typeof cause !== 'object') return false;
  const value = cause as { name?: unknown; code?: unknown; message?: unknown; status?: unknown };
  if (typeof value.status === 'number' && value.status >= 500) return true;
  if (typeof value.code === 'string' && /^(ECONN|ETIMEDOUT|EAI_AGAIN|FETCH_ERROR|NETWORK_ERROR)/.test(value.code)) return true;
  const message = typeof value.message === 'string' ? value.message : '';
  return value.name === 'TypeError' || value.name === 'AbortError'
    || /failed to fetch|fetch failed|network request|network error|load failed|timed? out|connection (?:lost|reset|refused)|offline/i.test(message);
}

export type OfflineSyncOutcome = 'accepted' | 'archived' | { status: 'conflict'; message: string };
export type OfflineSyncExecutor = (entry: QueuedOfflineActivity) => Promise<OfflineSyncOutcome>;

const queueLocks = new Map<string, Promise<void>>();
const syncLocks = new Map<string, Promise<void>>();

export function offlineQueueStorageKey(scope: OfflineScope): string {
  return `bloom.offline-activity-queue.v1:${scope.profileId}:${scope.deviceId}`;
}

export function offlineCatalogCacheKey(profileId: string, namespace: string): string {
  return `bloom.offline-catalog-cache.v1:${profileId}:${namespace}`;
}

export async function loadOfflineQueue(storage: QueueStorage, scope: OfflineScope): Promise<QueuedOfflineActivity[]> {
  const raw = await storage.getItem(offlineQueueStorageKey(scope));
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is QueuedOfflineActivity => Boolean(
      entry
      && typeof entry === 'object'
      && typeof (entry as QueuedOfflineActivity).activityId === 'string'
      && (entry as QueuedOfflineActivity).profileId === scope.profileId
      && (entry as QueuedOfflineActivity).deviceId === scope.deviceId
      && ['pending', 'conflict'].includes((entry as QueuedOfflineActivity).status),
    ));
  } catch {
    return [];
  }
}

async function saveOfflineQueue(storage: QueueStorage, scope: OfflineScope, entries: QueuedOfflineActivity[]) {
  await storage.setItem(offlineQueueStorageKey(scope), JSON.stringify(entries));
}

async function withLock<T>(locks: Map<string, Promise<void>>, scope: OfflineScope, operation: () => Promise<T>): Promise<T> {
  const key = offlineQueueStorageKey(scope);
  const previous = locks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => { release = resolve; });
  locks.set(key, current);
  await previous;
  try {
    return await operation();
  } finally {
    if (locks.get(key) === current) locks.delete(key);
    release();
  }
}

function withQueueLock<T>(scope: OfflineScope, operation: () => Promise<T>): Promise<T> {
  return withLock(queueLocks, scope, operation);
}

export async function enqueueOfflineActivity(
  storage: QueueStorage,
  scope: OfflineScope,
  activityId: string,
  payload: OfflineActivityPayload,
  nowIso = new Date().toISOString(),
): Promise<QueuedOfflineActivity> {
  return withQueueLock(scope, async () => {
    const current = await loadOfflineQueue(storage, scope);
    const existing = current.find((entry) => entry.activityId === activityId);
    if (existing) return existing;

    const next: QueuedOfflineActivity = {
      activityId,
      profileId: scope.profileId,
      deviceId: scope.deviceId,
      status: 'pending',
      createdAt: nowIso,
      attempts: 0,
      lastError: null,
      payload,
    };
    await saveOfflineQueue(storage, scope, [...current, next]);
    return next;
  });
}

export async function syncOfflineQueue(
  storage: QueueStorage,
  scope: OfflineScope,
  executor: OfflineSyncExecutor,
): Promise<{ accepted: number; archived: number; conflicts: number; remaining: QueuedOfflineActivity[] }> {
  return withLock(syncLocks, scope, async () => {
    const queue = await withQueueLock(scope, () => loadOfflineQueue(storage, scope));
    if (queue.length === 0) {
      return { accepted: 0, archived: 0, conflicts: 0, remaining: [] };
    }
    let accepted = 0;
    let archived = 0;
    let conflicts = 0;
    const completedIds = new Set<string>();
    const failedEntries = new Map<string, QueuedOfflineActivity>();

    for (let i = 0; i < queue.length; i += 1) {
      const entry = queue[i];
      if (entry.status === 'conflict') { conflicts += 1; continue; }
      try {
        const outcome = await executor(entry);
        if (outcome === 'archived') archived += 1;
        else if (typeof outcome === 'object' && outcome.status === 'conflict') {
          failedEntries.set(entry.activityId, { ...entry, status: 'conflict', lastError: outcome.message });
          conflicts += 1;
          continue;
        } else accepted += 1;
        completedIds.add(entry.activityId);
      } catch (cause) {
        if (cause instanceof OfflineActivityConflict) {
          failedEntries.set(entry.activityId, { ...entry, status: 'conflict', lastError: cause.message });
          conflicts += 1;
          continue;
        }
        const failed: QueuedOfflineActivity = {
          ...entry,
          attempts: entry.attempts + 1,
          lastError: cause instanceof Error ? cause.message : 'Sync interrupted',
        };
        failedEntries.set(entry.activityId, failed);
        if (failed.attempts < 3) break;
      }
    }

    const remaining = await withQueueLock(scope, async () => {
      const current = await loadOfflineQueue(storage, scope);
      const next = current.flatMap((entry) => {
        if (completedIds.has(entry.activityId)) return [];
        const failed = failedEntries.get(entry.activityId);
        if (failed) return [failed];
        return [entry];
      });
      await saveOfflineQueue(storage, scope, next);
      return next;
    });
    return { accepted, archived, conflicts, remaining };
  });
}

export async function removeOfflineConflicts(storage: QueueStorage, scope: OfflineScope): Promise<void> {
  await withQueueLock(scope, async () => {
    const queue = await loadOfflineQueue(storage, scope);
    await saveOfflineQueue(storage, scope, queue.filter((entry) => entry.status !== 'conflict'));
  });
}

/** Preserve pending operations when a user rotates this installation's registry ID. */
export async function copyOfflineQueueToDevice(storage: QueueStorage, profileId: string, fromDeviceId: string, toDeviceId: string) {
  if (fromDeviceId === toDeviceId) return;
  const fromScope = { profileId, deviceId: fromDeviceId };
  const toScope = { profileId, deviceId: toDeviceId };
  await withQueueLock(fromScope, async () => {
    const [oldEntries, newEntries] = await Promise.all([
      loadOfflineQueue(storage, fromScope),
      loadOfflineQueue(storage, toScope),
    ]);
    if (oldEntries.length === 0) return;
    const byId = new Map(newEntries.map((entry) => [entry.activityId, entry]));
    for (const entry of oldEntries) byId.set(entry.activityId, { ...entry, deviceId: toDeviceId });
    await saveOfflineQueue(storage, toScope, [...byId.values()]);
  });
}

export async function removeOfflineQueue(storage: QueueStorage, scope: OfflineScope) {
  if (!storage.removeItem) return;
  await withQueueLock(scope, () => storage.removeItem!(offlineQueueStorageKey(scope)));
}

export async function cacheOfflineSnapshot<T>(
  storage: QueueStorage,
  profileId: string,
  namespace: string,
  snapshot: T,
): Promise<void> {
  await storage.setItem(offlineCatalogCacheKey(profileId, namespace), JSON.stringify(snapshot));
}

export async function loadOfflineSnapshot<T>(
  storage: QueueStorage,
  profileId: string,
  namespace: string,
): Promise<T | null> {
  const raw = await storage.getItem(offlineCatalogCacheKey(profileId, namespace));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function canSpendScreenTimeFromPendingQueue(_pendingCount: number): false {
  // Pending offline activities never grant or unlock Screen Time; a server grant is required.
  return false;
}
