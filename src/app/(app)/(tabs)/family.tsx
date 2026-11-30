import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { randomUUID } from 'expo-crypto';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Body, Button, DesktopContent, ErrorText, Field, Heading, Label, LocalizedText as Text, Panel, Screen, sharedStyles } from '../../../components/bloom-ui';
import { BloomOverlay } from '../../../components/route-overlay';
import { useAuth } from '../../../lib/auth';
import {
  createChildAccountLink, createChildInvite, createFamily, createManagedChildProfile, deleteUnpairedChildProfile,
  joinFamily, leaveOrRemoveChild, loadFamilies, prepareChildPairing, type Family,
} from '../../../lib/family';
import { useLocale } from '../../../lib/locale-context';
import { useBloomTheme } from '../../../lib/theme-context';

type Child = { id: string; name: string; managed: boolean; connected: boolean };
type CodeKind = 'pair' | 'link' | 'invite';
type Action =
  | { kind: 'create-family' | 'join' }
  | { kind: 'family-options'; family: Family }
  | { kind: 'add-child'; familyId: string; requestId: string }
  | { kind: 'child'; family: Family; child: Child }
  | { kind: 'remove'; family: Family; child: Child }
  | { kind: CodeKind; id: string; name: string; code?: string };

const codeActions = {
  pair: {
    title: 'Connect a device',
    confirmation: 'Create a one-use code for your child’s device. It expires in 10 minutes.',
    instructions: 'On your child’s device, open Bloom’s sign-in screen, choose “Pair child device,” and enter this code.',
    create: prepareChildPairing,
  },
  link: {
    title: 'Set up email sign-in',
    confirmation: 'Create a one-use code your child can use to add an email sign-in. It expires in 24 hours.',
    instructions: 'On the sign-in screen, choose “Link child email account” and enter this code.',
    create: createChildAccountLink,
  },
  invite: {
    title: 'Invite a child with an account',
    confirmation: 'Create a one-use invitation for a child who already has a Bloom account. It expires in 24 hours.',
    instructions: 'Ask your child to open Family Space, choose “Enter an invite code,” and enter this code.',
    create: createChildInvite,
  },
};

export default function FamilyScreen() {
  const { profileId, refreshProfile } = useAuth();
  const { theme } = useBloomTheme();
  const focused = useIsFocused();
  const { isRTL } = useLocale();
  const [snapshot, setSnapshot] = useState<{ profileId: string; families: Family[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const [input, setInput] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [nameSubmitted, setNameSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const loadRequest = useRef(0);
  const actionScope = useRef(0);
  const visibleFamilies = snapshot?.profileId === profileId ? snapshot?.families ?? [] : [];

  const load = useCallback(async () => {
    const request = ++loadRequest.current;
    if (!profileId) { setLoading(false); return; }
    setLoading(true);
    setLoadError(false);
    try {
      const families = await loadFamilies();
      if (request === loadRequest.current) setSnapshot({ profileId, families });
    } catch {
      if (request === loadRequest.current) setLoadError(true);
    } finally {
      if (request === loadRequest.current) setLoading(false);
    }
  }, [profileId]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => {
      loadRequest.current += 1;
      actionScope.current += 1;
      setAction(null);
    };
  }, [load]));

  function open(next: Action | null) {
    setAction(next);
    setInput('');
    setConfirmed(false);
    setNameSubmitted(false);
    setActionError(null);
  }

  async function submit(operation: () => Promise<void>, message: string) {
    setBusy(true);
    setActionError(null);
    try { await operation(); }
    catch { setActionError(message); }
    finally { setBusy(false); }
  }

  async function saveChild(familyId: string, requestId: string) {
    setNameSubmitted(true);
    await submit(async () => {
      const id = await createManagedChildProfile(familyId, input, requestId);
      open({ kind: 'pair', id, name: input.trim() });
      await load();
    }, 'Bloom couldn’t confirm the profile was created. Tap Retry to safely check again.');
  }

  function renderAction(current: Action) {
    switch (current.kind) {
      case 'create-family':
        return <>
          <Field label="Family name" value={input} onChangeText={setInput} maxLength={100} editable={!busy} />
          <Button label="Create family" disabled={!input.trim()} busy={busy} onPress={() => void submit(async () => {
            const familyId = await createFamily(input);
            open({ kind: 'add-child', familyId, requestId: randomUUID() });
            await load();
          }, 'Couldn’t create the family. Try again.')} />
        </>;
      case 'join':
        return confirmed ? <>
          <Body>Joining gives the parent access to manage this profile’s activity, screen time, and app limits.</Body>
          <Button label="Join as a child" busy={busy} onPress={() => void submit(async () => {
            await joinFamily(input);
            open(null);
            await refreshProfile();
          }, 'Couldn’t join. Check the code and try again.')} />
          <Button label="Edit code" variant="secondary" disabled={busy} onPress={() => { setConfirmed(false); setActionError(null); }} />
        </> : <>
          <Field label="Invitation code" value={input} onChangeText={setInput} autoCapitalize="none" autoCorrect={false} />
          <Button label="Continue" disabled={!input.trim()} onPress={() => setConfirmed(true)} />
        </>;
      case 'family-options':
        return <>
          <Label>Family members</Label>
          {current.family.members.filter((member) => member.role === 'parent').map((member) =>
            <Body key={member.user_id}>{member.display_name}{member.user_id === profileId ? ' · You' : ' · Parent'}</Body>)}
          <Button label="Invite a child with an account" variant="secondary" onPress={() =>
            open({ kind: 'invite', id: current.family.id, name: current.family.name })} />
        </>;
      case 'add-child':
        return <>
          <Field label="Child’s name" value={input} onChangeText={setInput} maxLength={100} editable={!busy && !nameSubmitted} />
          <Button label={nameSubmitted ? 'Retry' : 'Add child'} disabled={!input.trim()} busy={busy}
            onPress={() => void saveChild(current.familyId, current.requestId)} />
        </>;
      case 'child': {
        const { child, family } = current;
        const openChildSettings = () => {
          open(null);
          router.push({ pathname: '/family-child', params: { childId: child.id, name: child.name } });
        };
        return <>
          {!child.connected && <Body>Connect Bloom on your child’s device to start managing access.</Body>}
          {child.connected && <Button label="Manage access and activity" onPress={openChildSettings} />}
          {child.managed && <Button label="Connect a device" variant={child.connected ? 'secondary' : 'primary'}
            onPress={() => open({ kind: 'pair', id: child.id, name: child.name })} />}
          {child.managed && child.connected && <Button label="Set up email sign-in" variant="secondary"
            onPress={() => open({ kind: 'link', id: child.id, name: child.name })} />}
          {(!child.managed || !child.connected) && <Button label="Remove child" variant="tertiary"
            onPress={() => open({ kind: 'remove', family, child })} />}
        </>;
      }
      case 'remove':
        return <>
          <Body>Remove {current.child.name} from {current.family.name}?</Body>
          <Button label="Remove child" variant="destructive" busy={busy} onPress={() => void submit(async () => {
            if (current.child.managed) await deleteUnpairedChildProfile(current.child.id);
            else await leaveOrRemoveChild(current.family.id, current.child.id);
            open(null);
            await load();
          }, 'Couldn’t remove this child. Try again.')} />
          <Button label="Keep child" variant="secondary" disabled={busy}
            onPress={() => open({ kind: 'child', family: current.family, child: current.child })} />
        </>;
      default: {
        const config = codeActions[current.kind];
        return current.code ? <>
          <Body>{config.instructions}</Body>
          <Text selectable style={[styles.code, { color: theme.colors.ink }]}>{current.code}</Text>
          <Button label="Done" onPress={() => { open(null); void load(); }} />
        </> : <>
          <Label>{current.name}</Label>
          <Body>{config.confirmation}</Body>
          <Button label="Create code" busy={busy} onPress={() => void submit(async () => {
            const scope = actionScope.current;
            const code = await config.create(current.id);
            if (scope !== actionScope.current) return;
            setAction({ ...current, code });
            if (current.kind === 'pair') await load();
          }, 'Couldn’t create a code. Try again.')} />
        </>;
      }
    }
  }

  const title = action ? ({
    'create-family': 'Create a family', join: 'Enter an invite code', 'family-options': 'Family options',
    'add-child': 'Add a child', child: 'Child settings', remove: 'Remove child',
    pair: codeActions.pair.title, link: codeActions.link.title, invite: codeActions.invite.title,
  }[action.kind]) : '';

  return <Screen safeAreaTop={false}>
    <DesktopContent maxWidth={680}>
      <Heading>Family Space</Heading>
      {loading && <ActivityIndicator color={theme.colors.action} />}
      {loadError && <Panel><ErrorText>Couldn’t load your family.</ErrorText>
        <Button label="Retry" variant="secondary" onPress={() => void load()} /></Panel>}
      {visibleFamilies.map((family) => {
        const isParent = family.members.some((member) => member.user_id === profileId && member.role === 'parent');
        const children: Child[] = family.childProfiles.map((child) => ({
          id: child.profile_id, name: child.display_name, managed: true,
          connected: family.members.some((member) => member.user_id === child.profile_id && member.role === 'child'),
        }));
        const managedIds = new Set(children.map((child) => child.id));
        for (const member of family.members) {
          if (member.role === 'child' && !managedIds.has(member.user_id)) {
            children.push({ id: member.user_id, name: member.display_name, managed: false, connected: true });
          }
        }
        return <Panel key={family.id}>
          <Label>{family.name}</Label>
          {isParent ? <>
            {children.length === 0 && <Body>Add a child to get started.</Body>}
            {children.map((child) => <Pressable key={child.id} accessibilityRole="button"
              accessibilityLabel={child.connected ? `Manage ${child.name}` : `Connect ${child.name}’s device`}
              onPress={() => open({ kind: 'child', family, child })}
              style={({ pressed }) => [styles.childRow, { borderColor: theme.colors.border }, pressed && styles.pressed]}>
              <View style={sharedStyles.grow}><Label>{child.name}</Label><Body>{child.connected ? 'Manage access and activity' : 'Needs a device'}</Body></View>
              <MaterialIcons name={isRTL ? 'chevron-left' : 'chevron-right'} size={24} color={theme.colors.inkMuted} />
            </Pressable>)}
            <Button label="Add a child" onPress={() => open({ kind: 'add-child', familyId: family.id, requestId: randomUUID() })} />
            <Button label="Family options" variant="tertiary" onPress={() => open({ kind: 'family-options', family })} />
          </> : <Body>You’re a member of this family.</Body>}
        </Panel>;
      })}
      {!loading && !loadError && <>
        {visibleFamilies.length === 0 && <Body>Set up Bloom for a child or enter a code to join an existing family.</Body>}
        <Button label={visibleFamilies.length ? 'Create another family' : 'Create a family'}
          variant={visibleFamilies.length ? 'tertiary' : 'primary'} onPress={() => open({ kind: 'create-family' })} />
        <Button label="Enter an invite code" variant="secondary" onPress={() => open({ kind: 'join' })} />
      </>}
    </DesktopContent>
    {action && <BloomOverlay visible={focused} title={action.kind === 'child' ? action.child.name : title} busy={busy}
      onClose={() => { open(null); if (action.kind === 'add-child' && nameSubmitted) void load(); }}>
      {renderAction(action)}
      {actionError && <ErrorText>{actionError}</ErrorText>}
    </BloomOverlay>}
  </Screen>;
}

const styles = StyleSheet.create({
  childRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  pressed: { opacity: 0.7 },
  code: { fontSize: 16, fontWeight: '700' },
});
