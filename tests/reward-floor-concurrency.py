import os
import subprocess
import sys
import threading
from decimal import Decimal

container = sys.argv[1] if len(sys.argv) > 1 else None
pg_host = os.environ.get("BLOOM_TEST_PG_HOST")
pg_port = os.environ.get("BLOOM_TEST_PG_PORT")
pg_user = os.environ.get("BLOOM_TEST_PG_USER")
pg_db = os.environ.get("BLOOM_TEST_PG_DATABASE", "postgres")


def run_psql(sql: str):
    if container:
        cmd = ["docker", "exec", "-i", container, "psql", "-X", "-At", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"]
    else:
        cmd = ["psql", "-X", "-At", "-v", "ON_ERROR_STOP=1", "-h", pg_host, "-p", pg_port, "-U", pg_user, "-d", pg_db]
    result = subprocess.run(cmd, input=sql, text=True, capture_output=True)
    return result.returncode, result.stdout.strip(), result.stderr.strip()


admin = "00000000-0000-0000-0000-000000000590"
profile = "00000000-0000-0000-0000-000000000591"
setup = f"""
begin;
insert into auth.users(id) values ('{admin}'), ('{profile}') on conflict (id) do nothing;
insert into bloom_private.competition_admins(user_id) values ('{admin}') on conflict (user_id) do nothing;
insert into public.bloom_settings(user_id, credits_enabled) values ('{profile}', true) on conflict (user_id) do nothing;
set local role authenticated;
select set_config('request.jwt.claim.sub', '{admin}', true);
select public.bloom_set_credit_reward_offer(true);
select set_config('request.jwt.claim.sub', '{profile}', true);
select public.bloom_create_growth_item('tasks', 'task', 'Concurrent offer task one', '', null, null, '90000000-0000-0000-0000-000000000591');
select public.bloom_create_growth_item('tasks', 'task', 'Concurrent offer task two', '', null, null, '90000000-0000-0000-0000-000000000592');
commit;
"""
code, _, error = run_psql(setup)
assert code == 0, f"Reward offer concurrency setup failed: {error}"

barrier = threading.Barrier(2)
results = []


def completion(request_id: str):
    sql = f"""
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '{profile}', true);
select public.bloom_patch_growth_item(
  (select id from public.bloom_growth_items where profile_id = '{profile}' and title = '{request_id}'),
  (select revision from public.bloom_growth_items where profile_id = '{profile}' and title = '{request_id}'),
  '{{"state":"completed","progress_percent":100}}'::jsonb
);
commit;
"""
    barrier.wait()
    results.append(run_psql(sql))


threads = [
    threading.Thread(target=completion, args=("Concurrent offer task one",)),
    threading.Thread(target=completion, args=("Concurrent offer task two",)),
]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()

for code, _, error in results:
    assert code == 0, f"Concurrent reward completion failed: {error}"

code, result, error = run_psql(f"""
select count(*) || ':' || coalesce(sum(amount_minutes), 0) || ':' || coalesce(sum(offer_bonus_minutes), 0)
from public.bloom_credit_ledger
where user_id = '{profile}' and growth_module_id = 'tasks' and entry_type = 'earned';
""")
assert code == 0, f"Reward offer result check failed: {error}"
try:
    totals = tuple(Decimal(value) for value in result.split(":"))
except (ArithmeticError, ValueError) as error:
    raise AssertionError(f"Could not parse concurrent reward totals {result!r}: {error}") from error
assert totals == (Decimal(2), Decimal(180), Decimal(170)), f"Expected two distinct 90-minute concurrent rewards, got {result}"
print("Two simultaneous accepted task completions received separate 90-minute rewards.")
