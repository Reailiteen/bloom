import { captureEdgeErrors } from '../_shared/sentry.ts';
import { pairHandler } from '../_shared/child-pairing.ts';
import { admin, findIdentity, issueSession } from '../_shared/supabase.ts';

Deno.serve(captureEdgeErrors('bloom-pair-child', pairHandler({
  async consume(hash) {
    const { data, error } = await admin.rpc('bloom_consume_child_pairing_code', { p_hash: hash });
    return error || typeof data !== 'string' ? null : data;
  },
  findIdentity,
  issueSession,
})));
