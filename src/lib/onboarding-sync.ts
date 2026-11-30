import { supabase } from './supabase';

export async function completeAccountOnboarding(profileId: string): Promise<void> {
  if (!supabase) throw new Error('Bloom is not configured.');
  const { error } = await supabase.rpc('bloom_complete_onboarding', { p_expected_profile_id: profileId });
  if (error) throw error;
}
