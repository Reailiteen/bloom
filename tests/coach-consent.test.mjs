import test from 'node:test';
import assert from 'node:assert/strict';
import { coachConsentStatus, coachConsentErrorMessage } from '../src/lib/coach-consent.ts';

const adultConsent = { sharing_consent: true, adult_attested: true, parent_enabled: false, parent_sharing_consent: false, minor_eligible_attested: false };
const childConsent = { sharing_consent: true, adult_attested: false, parent_enabled: true, parent_sharing_consent: true, minor_eligible_attested: true };

test('fully consented adult and child accounts are recognized', () => {
  assert.deepEqual(coachConsentStatus(adultConsent, false), { ready: true, missing: [] });
  assert.deepEqual(coachConsentStatus(childConsent, true), { ready: true, missing: [] });
});

test('missing consent and revoked adult or parent consent block coaching', () => {
  assert.deepEqual(coachConsentStatus(null, false), { ready: false, missing: ['sharing_consent', 'adult_attested'] });
  assert.deepEqual(coachConsentStatus({ ...adultConsent, sharing_consent: false }, false), { ready: false, missing: ['sharing_consent'] });
  assert.deepEqual(coachConsentStatus({ ...childConsent, parent_sharing_consent: false }, true), { ready: false, missing: ['parent_sharing_consent'] });
  assert.match(coachConsentErrorMessage('consent_required', true), /ask your parent/i);
  assert.match(coachConsentErrorMessage('consent_required', false), /save your preferences/i);
  assert.match(coachConsentErrorMessage('request_limit', false), /request limit/i);
  assert.match(coachConsentErrorMessage('request_in_progress', false), /already running/i);
  assert.match(coachConsentErrorMessage('service_unavailable', false), /not available yet/i);
});
