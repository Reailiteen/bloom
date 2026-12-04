import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator, Switch, View } from 'react-native';
import { Body, ErrorText, Label, Panel, sharedStyles } from './bloom-ui';
import { supabase } from '../lib/supabase';
import { useBloomTheme } from '../lib/theme-context';

type OfferState = { enabled: boolean; activated_at: string | null; updated_at: string };

function parseOfferState(value: unknown): OfferState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Offer state is unavailable.');
  const state = value as Record<string, unknown>;
  if (typeof state.enabled !== 'boolean' || (state.activated_at !== null && typeof state.activated_at !== 'string')
    || typeof state.updated_at !== 'string') throw new Error('Offer state is unavailable.');
  return { enabled: state.enabled, activated_at: state.activated_at, updated_at: state.updated_at };
}

export function RewardOfferAdminControl() {
  const { theme } = useBloomTheme();
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [offer, setOffer] = useState<OfferState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!supabase) { setAuthorized(false); return; }
    setError(null);
    const admin = await supabase.rpc('bloom_is_competition_admin');
    if (admin.error) { setAuthorized(false); return; }
    if (admin.data !== true) { setAuthorized(false); setOffer(null); return; }
    setAuthorized(true);
    const result = await supabase.rpc('bloom_get_credit_reward_offer');
    if (result.error) { setError('The reward offer settings could not be loaded.'); return; }
    try { setOffer(parseOfferState(result.data)); }
    catch { setError('The reward offer settings could not be loaded.'); }
  }, []);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  async function setEnabled(enabled: boolean) {
    if (!supabase) return;
    setBusy(true); setError(null);
    try {
      const result = await supabase.rpc('bloom_set_credit_reward_offer', { p_enabled: enabled });
      if (result.error) throw result.error;
      setOffer(parseOfferState(result.data));
    } catch {
      setError('The reward offer could not be changed. Refresh and try again.');
      await refresh();
    } finally { setBusy(false); }
  }

  if (authorized !== true) return null;
  return <Panel>
    <Label>Global reward offer</Label>
    <Body>When enabled, each eligible new completion earns at least 90 minutes across Exercise, Study, Read, and Tasks. Study and Read need five verified minutes by default. Saved reward opt-outs, disabled credits, module access, and guardian review still apply. Normal caps limit the base award; the offer amount added to reach 90 does not use up those caps.</Body>
    {offer ? <View style={sharedStyles.row}>
      <View style={sharedStyles.grow}>
        <Label>{offer.enabled ? 'Offer active' : 'Offer off'}</Label>
        <Body>{offer.enabled && offer.activated_at
          ? `Active since ${new Date(offer.activated_at).toLocaleString()}. It remains active until an administrator turns it off.`
          : 'Turn it on to start a new offer period. It has no automatic end date.'}</Body>
      </View>
      <Switch accessibilityLabel="Global 90-minute reward offer" value={offer.enabled} disabled={busy}
        onValueChange={(enabled) => void setEnabled(enabled)} trackColor={{ true: theme.colors.action }} />
    </View> : <ActivityIndicator color={theme.colors.action} />}
    {error && <ErrorText>{error}</ErrorText>}
  </Panel>;
}
