import { useEffect, useState } from 'react';
import { Body, Button, Label, Panel } from './bloom-ui';
import { flushOfflineActivitiesForProfile, getOfflineActivitySummary, getPendingOfflineCount, removeOfflineActivityConflicts } from '../lib/offline-sync-service';

export function OfflinePendingBanner({
  profileId,
  pendingCount,
  onCountUpdated,
  onSynced,
}: {
  profileId: string | null;
  pendingCount: number;
  onCountUpdated: (count: number) => void;
  onSynced: () => Promise<void>;
}) {
  const [conflicts, setConflicts] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);
  useEffect(() => {
    if (!profileId) return;
    let active = true;
    void getOfflineActivitySummary(profileId).then((summary) => {
      if (active) { setConflicts(summary.conflicts); setLastError(summary.lastError); }
    }).catch(() => undefined);
    return () => { active = false; };
  }, [pendingCount, profileId]);
  if (pendingCount <= 0) return null;
  return <Panel>
    <Label>Offline activity · {pendingCount}</Label>
    <Body>{conflicts > 0
      ? `${conflicts} item${conflicts === 1 ? '' : 's'} conflict with newer changes on another device. Review the current item before removing the saved offline completion.`
      : 'Saved on this device and waiting for connection. Pending records never unlock Screen Time.'}</Body>
    {lastError && conflicts === 0 && <Body>Last sync issue: {lastError}</Body>}
    {profileId && <Button
      label="Sync pending activity"
      variant="secondary"
      onPress={() => void flushOfflineActivitiesForProfile(profileId)
        .then(async () => {
          onCountUpdated(await getPendingOfflineCount(profileId));
          const summary = await getOfflineActivitySummary(profileId);
          setConflicts(summary.conflicts);
          setLastError(summary.lastError);
          await onSynced();
        })
        .catch(() => undefined)}
    />}
    {profileId && conflicts > 0 && <Button label="Remove conflicting offline completions" secondary onPress={() => void removeOfflineActivityConflicts(profileId).then(async () => {
      onCountUpdated(await getPendingOfflineCount(profileId));
      const summary = await getOfflineActivitySummary(profileId);
      setConflicts(summary.conflicts);
      setLastError(summary.lastError);
    }).catch(() => undefined)} />}
  </Panel>;
}
