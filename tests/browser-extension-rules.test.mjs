import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applySessionPolicy, blockPagePath, buildDynamicRules, findMatchingDomain, readPolicyWithTimeout } from '../browser-extension/lib/extension-rules.mjs';

test('migrates old browser rules to the session and clears them after native policy disappears', async () => {
  let dynamic = [{ id: 99 }];
  let session = [];
  const api = {
    async getDynamicRules() { return dynamic; },
    async updateDynamicRules({ removeRuleIds }) { dynamic = dynamic.filter(({ id }) => !removeRuleIds.includes(id)); },
    async getSessionRules() { return session; },
    async updateSessionRules({ removeRuleIds, addRules }) {
      session = [...session.filter(({ id }) => !removeRuleIds.includes(id)), ...addRules];
    },
  };
  await applySessionPolicy(api, { enabled: true, blockedDomains: ['youtube.com'] });
  assert.deepEqual(dynamic, []);
  assert.equal(session.length, 1);
  const disconnected = await readPolicyWithTimeout(() => new Promise(() => {}), 1);
  assert.equal(disconnected.ok, false);
  await applySessionPolicy(api, { enabled: disconnected.ok });
  assert.deepEqual(session, []);
});

test('buildDynamicRules returns empty when disabled or screen time is active for personal domains only', () => {
  assert.deepEqual(buildDynamicRules({ enabled: false, blockedDomains: ['youtube.com'] }), []);
  assert.deepEqual(buildDynamicRules({ enabled: true, blockedDomains: ['youtube.com'], accessAllowed: true }), []);
  const managedDuringAccess = buildDynamicRules({
    enabled: true,
    blockedDomains: ['youtube.com'],
    managedDomains: ['reddit.com'],
    accessAllowed: true,
  });
  assert.deepEqual(
    managedDuringAccess.map((rule) => [rule.condition.urlFilter, rule.action.redirect.extensionPath]),
    [['||reddit.com^', blockPagePath('reddit.com', true)]],
  );
});

test('buildDynamicRules generates deduplicated MV3 redirect rules with managed flag', () => {
  const rules = buildDynamicRules({
    enabled: true,
    blockedDomains: ['youtube.com', 'm.youtube.com', 'youtube.com', 'invalid host'],
    managedDomains: ['reddit.com', 'm.youtube.com'],
    accessAllowed: false,
  });
  assert.equal(rules.length, 3);
  assert.deepEqual(
    rules.map((rule) => [rule.id, rule.condition.urlFilter, rule.action.redirect.extensionPath]),
    [
      [1, '||m.youtube.com^', blockPagePath('m.youtube.com', true)],
      [2, '||reddit.com^', blockPagePath('reddit.com', true)],
      [3, '||youtube.com^', blockPagePath('youtube.com', false)],
    ],
  );
});

test('findMatchingDomain matches domains and subdomains consistently', () => {
  assert.equal(findMatchingDomain('https://www.youtube.com/watch?v=123', ['youtube.com']), 'www.youtube.com');
  assert.equal(findMatchingDomain('https://example.org/', ['youtube.com']), null);
  assert.equal(findMatchingDomain('chrome-extension://abc/blocked.html', ['youtube.com']), null);
});
