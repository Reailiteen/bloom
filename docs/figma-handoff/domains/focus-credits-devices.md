# Focus, credits, devices and synchronization

## Focus and blocking

Focus is a shared service that can be started as Manual Focus, attached to an activity, or configured as a routine. Focus UI includes target selection, duration, permission/help paths, real status, interruption/recovery, and spending/unlock states. Exact platform differences are in `09-platform-differences.md` and `src/lib/device-support-matrix.ts`.

Model the lifecycle as:

`target selected → OS permission authorized → native service connected → session/reservation accepted → enforcement active → settled/stopped`

Each transition can fail or be unsupported. Figma permission actions only alter mock variables. Selected app/site/category lists are device-local where required. Web/Windows blocking stays unsupported.

## Shared credit ledger

- The application balance is server-authoritative and shared across pillars/devices; family member balances remain separate.
- Reward source events need stable idempotency keys. Repeating a completion/retry must not duplicate the award.
- Activity rules can be disabled, not eligible, minimum-duration restricted, capped, require guardian approval, pending sync, or fail.
- Spend path must check confirmed balance, reserve before allowing access, and represent settlement/refund/recovery separately.
- Cached balance cannot authorize offline spend. Offline activities remain pending until the server accepts.
- Focus cannot reward separately from its source activity.

The current `src/lib/bloom.ts`, `growth-modules.ts`, `offline-sync-service.ts`, shared reward migrations/RPCs and screen-level status fields are the evidence. No production wallet values or activity data are included.

## Devices and synchronization

`DEVICE-INVENTORY` and `DEVICE-DETAIL` represent account-level device registry/status and revoke/recovery paths. Permissions and chosen targets are per device. Sync has current/loading/offline/pending/retry/conflict/failure variants; activity data may reconcile while permissions remain local. The queue is profile/device scoped in current source, but every server acceptance/conflict outcome needs a simulated branch.

## Prototype frames

Use `FLOW-CREDIT-SPEND`, `FLOW-FOCUS-SETUP`, `FLOW-FOCUS-ROUTINE`, and `FLOW-OFFLINE-SYNC`. Add debug-visible variables for `walletStatus`, `availableMinutes`, `reservedMinutes`, `permissionStatus`, `blockingStatus`, `selectedTargets`, `focusStatus`, `online`, `syncState`, and `pendingActivityIds`. Reset each device’s settings independently.
