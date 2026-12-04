import { captureEdgeErrors } from '../_shared/sentry.ts';
import { admin } from '../_shared/supabase.ts';
import {
  extractDocxSections, extractPdfBatch, extractPptxBatch, type ExtractionBatch,
} from '../_shared/document-extract.ts';
import { DEFAULT_MAX_BYTES, MAX_PAGES } from '../_shared/document-extract-core.ts';

type Job = { documentId: string; lease: string; path: string; format: 'pdf' | 'docx' | 'pptx'; cursor: number };
const encoder = new TextEncoder();
const workerToken = Deno.env.get('BLOOM_STUDY_MATERIAL_WORKER_TOKEN') ?? '';

async function authorized(request: Request) {
  const input = request.headers.get('authorization') ?? '';
  if (workerToken.length < 32 || input.length > 1024) return false;
  const expected = encoder.encode('Bearer ' + workerToken);
  const secret = await crypto.subtle.importKey('raw', expected, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  const signature = await crypto.subtle.sign('HMAC', secret, expected);
  return crypto.subtle.verify('HMAC', secret, signature, encoder.encode(input));
}

async function checkpoint(job: Job, batch: ExtractionBatch | null) {
  const { error } = await admin.rpc('bloom_checkpoint_study_material', {
    p_document: job.documentId, p_lease: job.lease, p_cursor: batch?.cursor ?? null,
    p_excerpts: batch?.sections ?? [], p_gaps: batch?.gaps ?? 0, p_done: batch?.finished ?? false, p_failed: !batch,
  });
  if (error) throw error;
}

Deno.serve(captureEdgeErrors('bloom-study-material-worker', async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  if (!await authorized(request)) return new Response(null, { status: 401 });

  const finalized = await admin.rpc('bloom_finalize_expired_study_exams');
  const claimed = await admin.rpc('bloom_claim_study_material');
  if (claimed.error) return new Response(null, { status: 503 });
  const job = claimed.data as Job | null;
  if (!job) return new Response(null, { status: finalized.error ? 503 : 204 });
  try {
    const { data: file, error } = await admin.storage.from('bloom-growth-content').download(job.path);
    if (error || !file || file.size < 1 || file.size > DEFAULT_MAX_BYTES) throw new Error('Document unavailable');
    const buffer = await file.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
    const hash = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
    const cached = await admin.rpc('bloom_study_material_cache', {
      p_document: job.documentId, p_lease: job.lease, p_hash: hash,
    });
    if (cached.error) throw cached.error;
    if (cached.data === true) return new Response(null, { status: 204 });

    const bytes = new Uint8Array(buffer);
    let batch: ExtractionBatch;
    if (job.format === 'pdf') batch = await extractPdfBatch(bytes, job.cursor);
    else if (job.format === 'pptx') batch = extractPptxBatch(bytes, job.cursor);
    else {
      const sections = extractDocxSections(bytes);
      const count = Math.min(sections.length, MAX_PAGES);
      const end = Math.min(job.cursor + 8, count);
      const selected = sections.slice(job.cursor, end);
      batch = { cursor: end, finished: end === count,
        gaps: selected.filter((entry) => entry.text.length > 6000).length + Number(end === count && sections.length > count),
        sections: selected.map((entry) => ({ ...entry, text: entry.text.slice(0, 6000) })) };
    }
    await checkpoint(job, batch);
    return new Response(null, { status: 204 });
  } catch {
    try { await checkpoint(job, null); } catch { return new Response(null, { status: 503 }); }
    return new Response(null, { status: 204 });
  }
}));
