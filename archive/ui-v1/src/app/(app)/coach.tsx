import { UsageButton } from '../../components/usage-action';
import { randomUUID } from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { Body, Button, DesktopContent, ErrorText, Eyebrow, Field, Heading, Label, Panel, Screen, sharedStyles, useIsDesktopLayout } from '../../components/bloom-ui';
import { CoachProposalCard } from '../../components/coach-proposal';
import { useAuth } from '../../lib/auth';
import { loadCatalog, type Exercise } from '../../lib/bloom';
import { useBloom } from '../../lib/bloom-context';
import { clearCoachConversation, CoachRequestError, decideCoachProposal, loadCoach, saveCoachPreferences, sendCoachRequest, type CoachMessage, type CoachProposal, type CoachSettings } from '../../lib/coach';
import { coachConsentErrorMessage, coachConsentStatus } from '../../lib/coach-consent';
import { useBloomTheme } from '../../lib/theme-context';

type Pending = { id: string; kind: 'chat' | 'weekly'; prompt: string };
export default function CoachScreen() {
  const { theme } = useBloomTheme();
  const { profileId, childProfile } = useAuth();
  const { refresh } = useBloom();
  const { width } = useWindowDimensions();
  const desktopColumns = useIsDesktopLayout() && width >= 1100;
  const [settings, setSettings] = useState<CoachSettings | null>(null);
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [proposals, setProposals] = useState<CoachProposal[]>([]);
  const [catalog, setCatalog] = useState<Exercise[]>([]);
  const [consent, setConsent] = useState(false);
  const [adult, setAdult] = useState(false);
  const [goals, setGoals] = useState('');
  const [equipment, setEquipment] = useState('');
  const [experience, setExperience] = useState<CoachSettings['experience']>('beginner');
  const [prompt, setPrompt] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [loadedProfileId, setLoadedProfileId] = useState<string | null>(null);
  const latestProfileId = useRef(profileId);
  const dataProfileId = useRef<string | null>(null);
  useLayoutEffect(() => { latestProfileId.current = profileId; }, [profileId]);
  const profileIsLoaded = loadedProfileId === profileId;
  const visibleSettings = profileIsLoaded ? settings : null;
  const visibleMessages = profileIsLoaded ? messages : [];
  const visibleProposals = profileIsLoaded ? proposals : [];
  const consentStatus = coachConsentStatus(visibleSettings, childProfile);

  const load = useCallback(async () => {
    if (!profileId) return;
    const requestedProfileId = profileId;
    setLoading(true);
    try {
      const [data, items] = await Promise.all([loadCoach(requestedProfileId), loadCatalog()]);
      if (latestProfileId.current !== requestedProfileId) return;
      if (dataProfileId.current !== requestedProfileId) {
        setPending(null); setPrompt(''); setConfirmClear(false); setNotice(null); setBusy(false);
      }
      dataProfileId.current = requestedProfileId;
      setSettings(data.settings); setMessages(data.messages); setProposals(data.proposals); setCatalog(items);
      setLoadedProfileId(requestedProfileId);
      setConsent(data.settings?.sharing_consent ?? false); setAdult(data.settings?.adult_attested ?? false);
      setGoals(data.settings?.goals ?? ''); setExperience(data.settings?.experience ?? 'beginner'); setEquipment((data.settings?.equipment ?? []).join(', '));
      setError(null);
    } catch { if (latestProfileId.current === requestedProfileId) setError('Could not load coaching. Check your connection and try again.'); }
    finally { if (latestProfileId.current === requestedProfileId) setLoading(false); }
  }, [profileId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function save() {
    const operationProfileId = profileId;
    if (!operationProfileId) return;
    const items = equipment.split(',').map((item) => item.trim()).filter(Boolean);
    if (items.length > 20 || items.some((item) => item.length > 60)) { setError('Use up to 20 equipment items of 60 characters each.'); return; }
    setBusy(true); setError(null); setNotice(null);
    try {
      await saveCoachPreferences(consent, childProfile ? false : adult, goals, experience, items);
      await load();
      if (latestProfileId.current === operationProfileId) setNotice('Coaching preferences saved.');
    } catch {
      if (latestProfileId.current === operationProfileId) setError('Could not save coaching preferences. Please try again.');
    } finally { if (latestProfileId.current === operationProfileId) setBusy(false); }
  }
  async function send(kind: Pending['kind'], text: string) {
    const operationProfileId = profileId;
    if (!operationProfileId) return;
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > 2000) { setError('Enter a message of up to 2,000 characters.'); return; }
    const request = pending ?? { id: randomUUID(), kind, prompt: trimmed };
    if (request.kind !== kind || request.prompt !== trimmed) { setError('Retry or clear your previous request first.'); return; }
    setPending(request); setBusy(true); setError(null); setNotice(null);
    try {
      await sendCoachRequest(request.id, request.kind, request.prompt);
      if (latestProfileId.current !== operationProfileId) return;
      setPending(null); setPrompt(''); await load();
    }
    catch (error) {
      if (latestProfileId.current !== operationProfileId) return;
      await load();
      if (latestProfileId.current === operationProfileId) setError(coachConsentErrorMessage(error instanceof CoachRequestError ? error.code : undefined, childProfile));
    }
    finally { if (latestProfileId.current === operationProfileId) setBusy(false); }
  }
  async function decide(id: string, approve: boolean) {
    const operationProfileId = profileId;
    if (!operationProfileId) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await decideCoachProposal(id, approve); await load();
      if (latestProfileId.current === operationProfileId) {
        if (approve) await refresh();
        setNotice(approve ? 'Workout plan saved.' : 'Proposal rejected.');
      }
    } catch { if (latestProfileId.current === operationProfileId) setError('Could not review this proposal. The plan may have changed or consent may have been withdrawn.'); }
    finally { if (latestProfileId.current === operationProfileId) setBusy(false); }
  }
  async function clearConversation() {
    const operationProfileId = profileId;
    if (!operationProfileId) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await clearCoachConversation();
      if (latestProfileId.current !== operationProfileId) return;
      setPending(null); setPrompt(''); setConfirmClear(false); await load();
      if (latestProfileId.current === operationProfileId) setNotice('Conversation cleared. Your workout proposals are still available.');
    } catch { if (latestProfileId.current === operationProfileId) setError('Could not clear the conversation. Wait for any request to finish and try again.'); }
    finally { if (latestProfileId.current === operationProfileId) setBusy(false); }
  }

  return <Screen safeAreaTop={false}>
    <DesktopContent maxWidth={1160}>
    <View style={sharedStyles.column}><Eyebrow>AI coach</Eyebrow><Heading>Movement advice</Heading><Body>Ask for supportive ideas or review your recent workouts. Suggestions require approval before they change a plan.</Body></View>
    {loading && <ActivityIndicator color={theme.colors.action} />}{error && <ErrorText>{error}</ErrorText>}{notice && <Body>{notice}</Body>}
    {!loading && profileIsLoaded && <>
      <View style={[sharedStyles.column, desktopColumns && styles.desktopColumns]}>
      <View style={desktopColumns && styles.desktopColumn}><Panel>
        <Label>Privacy and preferences</Label>
        <Body>If you consent, your message, goals (including current ability and schedule), experience, equipment, plans, recent workouts, and recent chat are sent to Fireworks AI for coaching. Do not include names, contact details, medical records, or other identifying information.</Body>
        <View style={sharedStyles.row}><Body>I agree to this data sharing</Body><Switch accessibilityLabel="Consent to coaching data sharing" value={consent} onValueChange={setConsent} disabled={busy} /></View>
        {!childProfile && <View style={sharedStyles.row}><Body>I am an adult under my local law</Body><Switch accessibilityLabel="Confirm adult eligibility" value={adult} onValueChange={setAdult} disabled={busy} /></View>}
        {childProfile && <Body>Your guardian must enable coaching, consent to data sharing, and confirm eligibility from their Family → AI coaching settings.</Body>}
        {!consentStatus.ready && !childProfile && <Body>Save your sharing consent and adult eligibility confirmation here before sending a coaching request.</Body>}
        {!consentStatus.ready && childProfile && <Body>Review your own sharing consent here. Parent approval and eligibility are managed from the Family area.</Body>}
        <Field label="Goals" value={goals} onChangeText={setGoals} maxLength={1000} multiline />
        <Body>You can include your current comfortable activity and the days you have available. Bloom uses recent completed workouts too; do not exercise through pain.</Body>
        <Field label="Equipment (comma separated)" value={equipment} onChangeText={setEquipment} maxLength={1000} />
        <Label>Experience</Label>
        {(['beginner', 'intermediate', 'experienced'] as const).map((choice) => <Button key={choice} label={`${experience === choice ? '✓ ' : ''}${choice}`} secondary onPress={() => setExperience(choice)} disabled={busy} />)}
        <Button label="Save preferences" onPress={() => void save()} busy={busy} />
      </Panel></View>
      {(consentStatus.ready || visibleMessages.length > 0) && <View style={desktopColumns && styles.desktopColumn}><Panel>
        <Label>Conversation</Label>
        {visibleMessages.length === 0 && <Body>No messages yet.</Body>}
        {visibleMessages.map((message) => <View key={message.id} style={sharedStyles.column}><Label>{message.role === 'user' ? 'You' : 'Coach'}</Label><Body>{message.content}</Body></View>)}
        {visibleMessages.length > 0 && (confirmClear ? <>
          <Body>Clear your conversation? Workout proposals and plans will remain.</Body>
          <Button label="Confirm clear conversation" secondary onPress={() => void clearConversation()} busy={busy} />
          <Button label="Keep conversation" secondary onPress={() => setConfirmClear(false)} disabled={busy} />
        </> : <Button label="Clear conversation" secondary onPress={() => setConfirmClear(true)} disabled={busy} />)}
        {consentStatus.ready && <><Field label="Message the coach" value={prompt} onChangeText={setPrompt} maxLength={2000} multiline editable={!busy && (!pending || pending.kind === 'chat')} />
        <UsageButton feature="coach_chat" replay={pending?.kind === 'chat'} label={pending?.kind === 'chat' ? 'Retry message' : 'Send message'} onPress={() => send('chat', prompt)} busy={busy} disabled={!prompt.trim() || Boolean(pending && pending.kind !== 'chat')} />
        <UsageButton feature="coach_weekly" replay={pending?.kind === 'weekly'} label={pending?.kind === 'weekly' ? 'Retry weekly review' : 'Review my recent workouts'} secondary onPress={() => send('weekly', 'Please review my recent workouts and suggest a balanced next step.')} disabled={busy || Boolean(pending && pending.kind !== 'weekly')} />
        <UsageButton feature="coach_chat" label="Rearrange a missed session" secondary onPress={() => send('chat', 'I missed a planned session. Help me consider a smaller or rearranged next step. Ask about obstacles without blame, include room for recovery, and prioritize comfortable, safe movement.')} disabled={busy || Boolean(pending)} />
        <UsageButton feature="coach_chat" label="Plan a smaller week with recovery" secondary onPress={() => send('chat', 'Suggest a flexible, smaller workout week from my current plans and recent completed sessions. Explain the changes and leave planned recovery days. Do not change any plan unless I approve a proposal.')} disabled={busy || Boolean(pending)} />
        {pending && <Button label="Start a new request" secondary onPress={() => setPending(null)} disabled={busy} />}</>}
      </Panel></View>}
      </View>
      {visibleProposals.length > 0 && <><Label>Workout proposals</Label>{visibleProposals.map((proposal) => <CoachProposalCard key={proposal.id} proposal={proposal} catalog={catalog} canApprove={!childProfile} busy={busy} onDecision={(approve) => void decide(proposal.id, approve)} />)}</>}
    </>}
    </DesktopContent>
  </Screen>;
}

const styles = StyleSheet.create({
  desktopColumns: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap' },
  desktopColumn: { flex: 1, minWidth: 420 },
});
