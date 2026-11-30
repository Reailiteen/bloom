// The capture browser uses an isolated in-memory Personal Mode profile.
const profile = '075f2180-4fa0-4ae1-a56d-b58248549e58';
const created = '2025-01-01T12:00:00.000Z';
const workout = {
  id: '74acc051-d794-4bf3-a077-2561e2e7f75a',
  title: 'Morning mobility', revision: 1, created_at: created, scheduled_days: [],
  bloom_plan_exercises: [{
    position: 0, sets: 2, target_reps: 12, target_seconds: null, target_weight_kg: null, target_distance_km: null,
    exercise: { id: '246fc612-a87f-4dcb-be42-17152adfd00b', name: 'Bodyweight squat', measurement_type: 'reps', description: '', instructions: '', media_link: null },
  }],
};
const settings = {
  user_id: profile, revision: 1, credits_enabled: true, credit_mode: 'easy', credit_timezone: 'UTC',
  earning_strategy: 'time', reps_per_award: 20, rep_award_minutes: 5, exercise_minutes_per_award: 5,
  time_award_minutes: 5, super_daily_cap_minutes: 40, weekly_workout_target: 3,
  weekly_credit_target_minutes: 60, weekly_earning_cap_minutes: 240,
};
const rows = [
  { module_id: 'study', item_type: 'subject', title: 'Design fundamentals' },
  { module_id: 'read', item_type: 'reading', title: 'The Creative Act', author: 'Rick Rubin',
    reading_status: 'currently_reading', reading_kind: 'book', page_count: 432, current_page: 84, progress_percent: 19 },
  { module_id: 'tasks', item_type: 'task', title: 'Plan next week', due_date: new Date().toISOString().slice(0, 10) },
].map((row, i) => ({
  id: `61a56c9a-5bf9-445d-bde1-ca16c7b8540${i}`, profile_id: profile,
  state: 'active', created_at: created, updated_at: created, target_minutes: null, notes: '', revision: 1,
  due_date: null, completed_at: null, parent_id: null, priority: 'medium', postponed_until: null,
  reading_status: null, reading_kind: null, author: '', genre: '', page_count: null, current_page: null,
  progress_percent: 0, artwork_id: null, study_deleted_at: null, ...row,
}));

const responses = {
  bloom_current_profile: { profile_id: profile, managed_child: false, child_profile: false, onboarding_completed: true },
  bloom_credit_balance: 24,
  bloom_register_device: true,
  bloom_workout_analytics: {
    week_start: new Date().toISOString().slice(0, 10), week_end: new Date().toISOString().slice(0, 10),
    weekly_workout_target: 3, weekly_credit_target_minutes: 60, workouts_completed: 0,
    active_days: 0, exercise_minutes: 0, sets_completed: 0, reps_completed: 0,
    distance_km: 0, weight_volume_kg: 0, credits_earned_minutes: 0, history: [],
  },
  bloom_weekly_plan_progress: { planned_workouts: 0, completed_planned_workouts: 0, scheduled_days: 0, rest_days: 0, missed_planned_workouts: 0 },
  bloom_study_progress_summary: {},
  bloom_get_study_plan_revision: 0,
};

export const tutorQuestion = 'What is active recall?';
export const tutorReply = 'Close your notes. Explain the idea from memory. Then check what you missed.';

export async function installFixture(context, appOrigin, { tutor = false } = {}) {
  let tutorMessages = [];
  await context.addInitScript(({ profile }) => {
    const expires_at = Math.floor(Date.now() / 1000) + 3600;
    localStorage.setItem('sb-127-auth-token', JSON.stringify({
      access_token: 'local-capture-session', refresh_token: 'local-capture-session',
      token_type: 'bearer', expires_in: 3600, expires_at,
      user: { id: profile, aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {} },
    }));
  }, { profile });

  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === appOrigin) return route.continue();
    if (url.origin !== 'http://127.0.0.1:19649') return route.abort();
    const endpoint = url.pathname.split('/').at(-1);
    const isRpc = url.pathname.includes('/rpc/');
    const object = request.headers()['accept']?.includes('vnd.pgrst.object');
    const selected = rows.filter(row => [...url.searchParams].every(([key, value]) =>
      !value.startsWith('eq.') || !(key in row) || String(row[key]) === value.slice(3)));
    let payload;
    if (tutor && endpoint === 'bloom-study-tutor' && request.method() === 'POST') {
      const { request_id, item_id, prompt } = request.postDataJSON();
      const message = { profile_id: profile, item_id, request_id, uncertainty: null, created_at: created };
      tutorMessages = [
        { ...message, id: 'tutor-demo-answer', role: 'assistant', content: tutorReply, answer_scope: 'general' },
        { ...message, id: 'tutor-demo-question', role: 'user', content: prompt, answer_scope: null },
      ];
      payload = { status: 'answered', answer: tutorReply, answer_scope: 'general', uncertainty: '' };
    } else if (tutor && endpoint === 'bloom_billing_summary') {
      payload = { can_access: true, metered: false, remaining: 0, feature_costs: {} };
    } else if (tutor && endpoint === 'bloom_study_tutor_messages') payload = tutorMessages;
    else if (tutor && endpoint === 'bloom_growth_ai_settings') {
      const row = { sharing_consent: true, adult_attested: true };
      payload = object ? row : [row];
    } else if (isRpc) payload = responses[endpoint] ?? [];
    else if (endpoint === 'bloom_settings') payload = object ? settings : [settings];
    else if (endpoint === 'bloom_workout_plans') payload = [workout];
    else if (endpoint === 'bloom_growth_items') payload = selected;
    else payload = object ? null : [];
    return route.fulfill({
      status: 200, contentType: 'application/json',
      headers: { 'access-control-allow-origin': appOrigin, 'access-control-expose-headers': 'content-range', 'content-range': '0-0/0' },
      body: request.method() === 'HEAD' ? '' : JSON.stringify(payload),
    });
  });
}
