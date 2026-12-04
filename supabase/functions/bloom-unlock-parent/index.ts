import { captureEdgeErrors } from '../_shared/sentry.ts';
import { unlockHandler } from '../_shared/parent-pin.ts';

Deno.serve(captureEdgeErrors('bloom-unlock-parent', unlockHandler()));
