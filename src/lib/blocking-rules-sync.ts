import BloomBlocking from '../../modules/bloom-blocking/src/BloomBlockingModule';
import type { ChildRule } from './family';
import { loadUserBlockingRules, loadWebsiteRules } from './family';
import { canonicalWebsiteDomain } from './website-domain';
import { macosFilter } from './macos-blocking';
import { getInstallationId } from './devices';
import { createBlockingRulesCoordinator } from './blocking-rules-coordinator';

export type BlockingRulesPlatform = ChildRule['platform'];
export type BlockingRulesSyncResult = { rules: ChildRule[]; nativeStatus: string | null; confirmed: boolean };

const coordinator = createBlockingRulesCoordinator();
const scope = (userId: string, platform: BlockingRulesPlatform) => `${platform}:${userId}`;

/** Serialize native writes; never let a stale fetch replace a newer account's rules. */
export async function syncBlockingRules(userId: string, platform: BlockingRulesPlatform): Promise<BlockingRulesSyncResult | null> {
  const result = await coordinator.sync(scope(userId, platform), async () => {
    const [rules, websiteRules] = await Promise.all([
      getInstallationId(userId).then((id) => loadUserBlockingRules(userId, platform, id)),
      loadWebsiteRules(userId),
    ]);
    return { rules, websiteRules };
  }, async ({ rules, websiteRules }) => {
    const apps = rules.filter((rule) => rule.target_type === 'app').map((rule) => rule.target_identifier);
    const websiteIdentifiers = rules.filter((rule) => rule.target_type === 'website').map((rule) => rule.target_identifier);
    const sharedAlwaysWebsites = websiteRules
      .filter((rule) => rule.scope === 'always')
      .map((rule) => rule.domain);
    const websites = [...new Set([...websiteIdentifiers, ...sharedAlwaysWebsites].flatMap((value) => {
      const domain = canonicalWebsiteDomain(value);
      return domain ? [domain] : [];
    }))];
    if (platform === 'android') {
      await BloomBlocking.setFocusAccount(userId);
      await BloomBlocking.setManagedTargets(apps, websites, userId);
      const native = await BloomBlocking.getStatus();
      const websiteChecksReady = websites.length === 0 || await BloomBlocking.getWebsiteConsent();
      const status = websiteChecksReady ? native.serviceHealth ?? 'unknown' : 'website checks disabled';
      const applied = BloomBlocking.getManagedTargets();
      const targetsMatch = applied.accountId === userId && apps.every((app) => applied.apps.includes(app))
        && websites.every((domain) => applied.websites.includes(domain))
        && apps.length === applied.apps.length && websites.length === applied.websites.length;
      const hasTargets = apps.length > 0 || websites.length > 0;
      const confirmed = targetsMatch && (!hasTargets || (native.supported && native.authorized
        && native.active && native.serviceConnected === true && websiteChecksReady));
      return { status, confirmed };
    }
    if (platform === 'macos') {
      const native = await macosFilter('syncManagedRules', websites, undefined, apps, undefined, undefined, userId);
      const status = native.status ?? 'unknown';
      if (status !== 'synced' && status !== 'inactive') return { status, confirmed: false };
      if (apps.length === 0 && websites.length === 0) return { status, confirmed: true };
      const { selfCheck } = await macosFilter('selfCheck');
      const confirmed = (apps.length === 0 || Boolean(selfCheck?.monitorLive && selfCheck.accessibilityTrusted))
        && (websites.length === 0 || Boolean(selfCheck?.policyBrokerReady && selfCheck.filterProviderHealthy));
      return { status: confirmed ? status : 'protection needs attention', confirmed };
    }
    await BloomBlocking.setFocusAccount(userId);
    const always = websites;
    const focus = websiteRules.filter((rule) => rule.scope === 'focus').map((rule) => rule.domain);
    const websiteStatus = await BloomBlocking.setSafariWebsiteRules(always, focus, userId);
    const complete = !websiteStatus.authorizationRequired
      && websiteStatus.overflowCount === 0
      && (always.length === 0 || websiteStatus.alwaysApplied)
      && (focus.length === 0 || websiteStatus.focusApplied === true);
    const status = websiteStatus.authorizationRequired ? 'websiteRulesAuthorizationRequired'
      : complete ? 'websiteRulesApplied' : `websiteRulesPartial:${websiteStatus.overflowCount ?? 0}`;
    return { status, confirmed: complete };
  });
  return result ? { rules: result.rules.rules, nativeStatus: result.status.status, confirmed: result.status.confirmed } : null;
}

export function cancelBlockingRulesSync(userId: string, platform: BlockingRulesPlatform) {
  coordinator.cancel(scope(userId, platform));
}

/** Wait for an already-started native write before clearing account-local state. */
export async function finishBlockingRulesSync(userId: string, platform: BlockingRulesPlatform) {
  await coordinator.cancelAndWait(scope(userId, platform));
}
