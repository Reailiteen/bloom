import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { BloomWordmark, Body, Button, DesktopContent, ErrorText, Heading, Panel, Screen, sharedStyles } from '../../components/bloom-ui';
import { trackEvent } from '../../lib/analytics';
import { posthog } from '../../config/posthog';
import { useAuth } from '../../lib/auth';
import { isMacDesktop } from '../../lib/macos-blocking';
import { ONBOARDING_GOAL_OPTIONS, loadOnboardingState, recommendedFirstAction, saveOnboardingState, type OnboardingState } from '../../lib/onboarding';
import { completeAccountOnboarding } from '../../lib/onboarding-sync';

export default function OnboardingScreen() {
  const { profileId, childProfile, refreshProfile } = useAuth();
  const [draft, setDraft] = useState<{ profileId: string; state: OnboardingState } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profileId || childProfile) return;
    let active = true;
    void loadOnboardingState(profileId).then((state) => {
      if (!active) return;
      setDraft({ profileId, state });
      void trackEvent('onboarding_started', { onboarding_step: 'goals' }, { onceKey: `onboarding:${profileId}` });
    });
    return () => { active = false; };
  }, [childProfile, profileId]);

  const activeDraft = draft && draft.profileId === profileId ? draft : null;
  const state = activeDraft?.state;
  const goal = state?.goals[0];
  const action = goal ? recommendedFirstAction([goal]) : null;
  const canSetUpBlocking = Platform.OS === 'ios' || Platform.OS === 'android' || isMacDesktop();

  async function finish(target: Href) {
    if (!state || !profileId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await completeAccountOnboarding(profileId);
      await saveOnboardingState(profileId, { ...state, completed: true, completedAt: new Date().toISOString() });
      await refreshProfile();
      void trackEvent('onboarding_completed', { source: goal ?? 'home' });
      posthog?.capture('onboarding_completed', { source: goal ?? 'home' });
      router.replace(target);
    } catch {
      setError('Could not save your setup. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return <Screen>
    <DesktopContent maxWidth={600}>
      <BloomWordmark size={34} />
      <Heading>What would you like to make time for?</Heading>
      {childProfile ? <Button label="Go to Home" onPress={() => router.replace('/')} />
        : !activeDraft ? <Body>Loading your setup…</Body>
          : <>
            <Panel>
              <Body>Pick a goal to get a first step.</Body>
              <View style={sharedStyles.column}>
                {ONBOARDING_GOAL_OPTIONS.map((option) => <Button key={option.id}
                  label={`${goal === option.id ? '✓ ' : ''}${option.label}`}
                  variant={goal === option.id ? 'primary' : 'secondary'}
                  disabled={busy}
                  onPress={() => {
                    const next = { ...activeDraft.state, goals: [option.id] };
                    setDraft({ profileId: activeDraft.profileId, state: next });
                    void saveOnboardingState(activeDraft.profileId, next);
                    posthog?.capture('onboarding_step_completed', { onboarding_step: 'goals', source: option.id });
                  }} />)}
              </View>
            </Panel>
            {action && <Panel>
              <Body>{goal === 'screen_time'
                ? canSetUpBlocking
                  ? 'Choose distractions to block on this device. Earn screen-time minutes through Exercise, Study, Reading, or Tasks and spend them from your shared balance.'
                  : 'Earn screen-time minutes here. Open Bloom on iPhone, iPad, Android, or Mac to set up blocking and spend them.'
                : action.description}</Body>
              <Button label={goal === 'screen_time' && !canSetUpBlocking ? 'Open Tasks to earn minutes' : action.label}
                busy={busy} onPress={() => void finish(goal === 'screen_time' && !canSetUpBlocking ? '/tasks' : action.route)} />
            </Panel>}
            {error && <ErrorText>{error}</ErrorText>}
            <Button label={action ? 'Go to Home' : 'Explore on my own'} variant={action ? 'tertiary' : 'primary'} disabled={busy} onPress={() => void finish('/')} />
          </>}
    </DesktopContent>
  </Screen>;
}
