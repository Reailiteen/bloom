import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { syncIndependentHistory } from './study-workspace';
import { syncOfflineWorkout } from './bloom';
import { getCurrentDeviceIdentity } from './devices';
import { syncOfflineGrowthSession, syncOfflineTaskCompletion } from './growth-modules';
import {
  cacheOfflineSnapshot,
  enqueueOfflineActivity,
  loadOfflineQueue,
  loadOfflineSnapshot,
  OfflineActivityConflict,
  removeOfflineConflicts,
  syncOfflineQueue,
  type OfflineActivityPayload,
  type OfflineScope,
  type QueuedOfflineActivity,
} from './offline-activity-queue';

async function resolveScope(profileId: string): Promise<OfflineScope> {
  const identity = await getCurrentDeviceIdentity(profileId);
  return { profileId, deviceId: identity.deviceId };
}

export async function queueOfflineActivityForProfile(
  profileId: string,
  payload: OfflineActivityPayload,
  activityId = randomUUID(),
): Promise<QueuedOfflineActivity> {
  const scope = await resolveScope(profileId);
  return enqueueOfflineActivity(AsyncStorage, scope, activityId, payload);
}

export async function getPendingOfflineCount(profileId: string): Promise<number> {
  const scope = await resolveScope(profileId);
  const queue = await loadOfflineQueue(AsyncStorage, scope);
  return queue.length;
}

export async function getOfflineActivitySummary(profileId: string) {
  const scope = await resolveScope(profileId);
  const queue = await loadOfflineQueue(AsyncStorage, scope);
  return {
    pending: queue.filter((entry) => entry.status === 'pending').length,
    conflicts: queue.filter((entry) => entry.status === 'conflict').length,
    lastError: [...queue].reverse().find((entry) => entry.lastError)?.lastError ?? null,
  };
}

export async function removeOfflineActivityConflicts(profileId: string) {
  await removeOfflineConflicts(AsyncStorage, await resolveScope(profileId));
}

export async function flushOfflineActivitiesForProfile(profileId: string) {
  const scope = await resolveScope(profileId);
  return syncOfflineQueue(AsyncStorage, scope, async (entry) => {
    switch (entry.payload.kind) {
      case 'exercise_session': {
        const result = await syncOfflineWorkout({
          activityId: entry.activityId,
          planId: entry.payload.planId,
          startedAt: entry.payload.startedAt,
          completedAt: entry.payload.completedAt,
          durationSeconds: entry.payload.durationSeconds,
          results: entry.payload.results,
        });
        if (result.status === 'cancelled') {
          throw new OfflineActivityConflict('The workout was cancelled on another device. Review it in Exercise before removing this pending entry.');
        }
        return 'accepted';
      }
      case 'study_session':
      case 'read_session': {
        const result = await syncOfflineGrowthSession({
          activityId: entry.activityId,
          moduleId: entry.payload.moduleId,
          itemId: entry.payload.itemId,
          sourceDeviceId: entry.payload.sourceDeviceId,
          sourceDeviceName: entry.payload.sourceDeviceName,
          startedAt: entry.payload.startedAt,
          completedAt: entry.payload.completedAt,
          durationSeconds: entry.payload.durationSeconds,
        });
        if (result.status === 'cancelled') {
          throw new OfflineActivityConflict('The session was cancelled on another device. Review it before removing this pending entry.');
        }
        return 'accepted';
      }
      case 'study_independent_history': {
        const device = await getCurrentDeviceIdentity(profileId);
        await syncIndependentHistory({ ...entry.payload, activityId: entry.activityId, device });
        return 'accepted';
      }
      case 'task_completion': {
        const res = await syncOfflineTaskCompletion(
          entry.activityId,
          entry.payload.itemId,
          entry.payload.expectedRevision ?? 0,
          entry.payload.completedAt,
        );
        if (res.status === 'conflict') {
          throw new OfflineActivityConflict('This task changed on another device before the offline completion arrived. Review the current task and mark it complete manually if needed.');
        }
        return res.status === 'archived' ? 'archived' : 'accepted';
      }
    }
  });
}

export async function saveOfflineModuleSnapshot<T>(profileId: string, namespace: string, snapshot: T) {
  await cacheOfflineSnapshot(AsyncStorage, profileId, namespace, snapshot);
}

export async function readOfflineModuleSnapshot<T>(profileId: string, namespace: string): Promise<T | null> {
  return loadOfflineSnapshot<T>(AsyncStorage, profileId, namespace);
}
