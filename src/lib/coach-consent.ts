export type CoachConsentSettings = {
  sharing_consent: boolean;
  adult_attested: boolean;
  parent_enabled: boolean;
  parent_sharing_consent: boolean;
  minor_eligible_attested: boolean;
};

export type MissingCoachConsent = 'sharing_consent' | 'adult_attested' | 'parent_enabled' | 'parent_sharing_consent' | 'minor_eligible_attested';

export function coachConsentStatus(settings: CoachConsentSettings | null, childProfile: boolean) {
  const missing: MissingCoachConsent[] = [];
  if (!settings?.sharing_consent) missing.push('sharing_consent');
  if (childProfile) {
    if (!settings?.parent_enabled) missing.push('parent_enabled');
    if (!settings?.parent_sharing_consent) missing.push('parent_sharing_consent');
    if (!settings?.minor_eligible_attested) missing.push('minor_eligible_attested');
  } else if (!settings?.adult_attested) missing.push('adult_attested');
  return { ready: missing.length === 0, missing };
}

export function coachConsentErrorMessage(code: string | undefined, childProfile: boolean) {
  if (code === 'consent_required') {
    return childProfile
      ? 'Coaching needs your sharing consent and your parent’s approval. Review your preferences below, then ask your parent to complete AI coaching setup in Family.'
      : 'Coaching needs your sharing consent and adult eligibility confirmation. Review and save your preferences below.';
  }
  if (code === 'request_limit') return 'You have reached the coaching request limit. Try again later.';
  if (code === 'request_in_progress') return 'A coaching request is already running. Wait for it to finish, then retry.';
  if (code === 'child_unavailable') return 'AI coaching is not available for child accounts yet.';
  if (code === 'service_unavailable') return 'AI coaching is not available yet. Please try again later.';
  return 'The coaching service could not complete this request. Please retry the same request later.';
}
