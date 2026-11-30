begin;

create table public.bloom_study_conversations (
  id uuid primary key,
  profile_id uuid not null references public.bloom_profiles(id) on delete cascade,
  item_id uuid references public.bloom_growth_items(id) on delete set null,
  assessment_id uuid references public.bloom_study_assessments(id) on delete set null,
  document_id uuid references public.bloom_growth_documents(id) on delete set null,
  topic text not null default '' check (length(topic) <= 120),
  title text not null check (length(trim(title)) between 1 and 120),
  legacy_item_id uuid,
  revision bigint not null default 1,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique(profile_id, legacy_item_id)
);
alter table public.bloom_study_conversations enable row level security;
revoke all on public.bloom_study_conversations from public, anon, authenticated;
grant select on public.bloom_study_conversations to authenticated;
create policy study_conversations_owner on public.bloom_study_conversations for select to authenticated using (
  profile_id = (select bloom_private.current_profile_id()) and bloom_private.has_module_access(profile_id, 'study'));

alter table public.bloom_study_tutor_messages
  alter column item_id drop not null,
  add column conversation_id uuid references public.bloom_study_conversations(id) on delete cascade;
alter table bloom_private.growth_ai_requests
  alter column item_id drop not null,
  add column conversation_id uuid references public.bloom_study_conversations(id) on delete cascade,
  add constraint growth_ai_request_context check (item_id is not null or (request_kind = 'study_tutor' and conversation_id is not null));
create index study_tutor_conversation_messages_idx on public.bloom_study_tutor_messages(profile_id, conversation_id, created_at desc);

create function bloom_private.backfill_study_conversations()
returns void language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  insert into public.bloom_study_conversations(id,profile_id,item_id,title,legacy_item_id,created_at,updated_at)
  select md5(m.profile_id::text || ':' || m.item_id::text || ':study-conversation')::uuid,
    m.profile_id,m.item_id,i.title,m.item_id,min(m.created_at),max(m.created_at)
  from public.bloom_study_tutor_messages m join public.bloom_growth_items i on m.item_id = i.id
  where m.conversation_id is null
  group by m.profile_id, m.item_id, i.title on conflict (profile_id,legacy_item_id) do nothing;

  update public.bloom_study_tutor_messages m set conversation_id = c.id
    from public.bloom_study_conversations c
    where m.conversation_id is null and c.profile_id = m.profile_id and c.legacy_item_id = m.item_id;
end;
$$;
revoke all on function bloom_private.backfill_study_conversations() from public, anon, authenticated;
select bloom_private.backfill_study_conversations();

create function public.bloom_save_study_conversation(
  p_id uuid, p_revision bigint, p_title text, p_item uuid, p_topic text, p_assessment uuid, p_document uuid
) returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_profile uuid := bloom_private.study_workspace_profile(); v_id uuid;
begin
  if p_id is null or p_revision is null or length(trim(coalesce(p_title,''))) not between 1 and 120
    or length(coalesce(p_topic,'')) > 120 then raise exception 'Check the conversation details'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bloom-growth-ai:' || v_profile, 0));
  if p_item is not null and not exists (select 1 from public.bloom_growth_items i
    where i.id = p_item and i.profile_id = v_profile and i.module_id = 'study' and i.state <> 'archived') then
    raise exception 'Choose an active Study item' using errcode = '42501';
  end if;
  if p_assessment is not null and not exists (select 1 from public.bloom_study_assessments a where a.id = p_assessment
    and a.profile_id = v_profile and a.subject_id = p_item) then raise exception 'Assessment unavailable' using errcode = '42501'; end if;
  if p_document is not null and not exists (select 1 from public.bloom_growth_documents d where d.id = p_document
    and d.profile_id = v_profile and d.module_id = 'study' and d.status = 'ready') then
    raise exception 'Document unavailable' using errcode = '42501'; end if;
  if p_revision = 0 then
    insert into public.bloom_study_conversations(id,profile_id,item_id,assessment_id,document_id,topic,title)
    values (p_id,v_profile,p_item,p_assessment,p_document,trim(coalesce(p_topic,'')),trim(p_title))
    on conflict (id) do nothing returning id into v_id;
    if v_id is null then
      select c.id into v_id from public.bloom_study_conversations c where c.id = p_id and c.profile_id = v_profile and
        (c.item_id,c.assessment_id,c.document_id,c.topic,c.title)
        is not distinct from (p_item,p_assessment,p_document,trim(coalesce(p_topic,'')),trim(p_title));
    end if;
  else
    update public.bloom_study_conversations set title = trim(p_title), item_id = p_item, topic = trim(coalesce(p_topic,'')),
      document_id = p_document, assessment_id = p_assessment, updated_at = clock_timestamp(), revision = revision + 1
      where id = p_id and profile_id = v_profile and revision = p_revision returning id into v_id;
  end if;
  if v_id is null then raise exception 'This conversation changed on another device. Refresh and try again.' using errcode = '40001'; end if;
  return v_id;
end;
$$;

create function public.bloom_delete_study_conversation(p_id uuid,p_revision bigint)
returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_profile uuid := bloom_private.study_workspace_profile();
begin
  perform pg_advisory_xact_lock(hashtextextended('bloom-growth-ai:' || v_profile, 0));
  if not exists (select 1 from public.bloom_study_conversations where id = p_id and profile_id = v_profile and revision = p_revision) then
    raise exception 'This conversation changed on another device. Refresh and try again.' using errcode = '40001';
  end if;
  update bloom_private.growth_ai_quota_events q set status = 'cleared', finished_at = clock_timestamp()
    from bloom_private.growth_ai_requests r where r.id = q.request_id and r.profile_id = v_profile
      and r.conversation_id = p_id and q.status = 'pending';
  delete from public.bloom_study_conversations where id = p_id and profile_id = v_profile;
end;
$$;

revoke all on function public.bloom_save_study_conversation(uuid,bigint,text,uuid,text,uuid,uuid),
  public.bloom_delete_study_conversation(uuid,bigint) from public, anon, authenticated;
grant execute on function public.bloom_save_study_conversation(uuid,bigint,text,uuid,text,uuid,uuid),
  public.bloom_delete_study_conversation(uuid,bigint) to authenticated;

-- The established request argument accepts a conversation ID or a legacy item ID.
do $$
declare
  v_begin text := pg_get_functiondef('bloom_private.begin_study_tutor_request(uuid,uuid,text)'::regprocedure);
  v_finish text := pg_get_functiondef('bloom_private.finish_study_tutor_request(uuid,text,text,text)'::regprocedure);
  v_clear text := pg_get_functiondef('bloom_private.clear_study_tutor_conversation()'::regprocedure);
  v_cached text := pg_get_functiondef('bloom_private.billing_tutor_answer(uuid,uuid)'::regprocedure);
begin
  v_begin := replace(v_begin, 'v_item public.bloom_growth_items%rowtype;', 'v_item public.bloom_growth_items%rowtype;
    v_conversation public.bloom_study_conversations%rowtype; v_history jsonb := ''[]''; v_assessment text;');
  v_begin := replace(v_begin,
    'select * into v_item from public.bloom_growth_items i where i.id = p_item_id and i.profile_id = v_profile
    and i.module_id = ''study'' and i.state <> ''archived'';
  if not found then raise exception ''Choose a Study item''; end if;',
    'perform pg_advisory_xact_lock(hashtextextended(''bloom-growth-ai:'' || v_profile::text, 0));
  select * into v_conversation from public.bloom_study_conversations where id = p_item_id and profile_id = v_profile;
  select * into v_item from public.bloom_growth_items i
    where i.id = case when v_conversation.id is null then p_item_id else v_conversation.item_id end
    and i.profile_id = v_profile and i.module_id = ''study'' and i.state <> ''archived'';
  if not found and v_conversation.id is null then raise exception ''Choose a Study item''; end if;');
  v_begin := replace(v_begin,
    'insert into bloom_private.growth_ai_requests(id, profile_id, module_id, request_kind, item_id, status)
    values (p_request_id, v_profile, ''study'', ''study_tutor'', p_item_id, ''pending'');',
    'insert into bloom_private.growth_ai_requests(id, profile_id, module_id, request_kind, item_id, conversation_id, status)
    values (p_request_id, v_profile, ''study'', ''study_tutor'', v_item.id, v_conversation.id, ''pending'');
  if v_conversation.id is not null then
    select coalesce(jsonb_agg(jsonb_build_object(''role'',t.role,''content'',left(t.content,1000)) order by t.created_at),''[]''::jsonb)
      into v_history from (select role,content,created_at from public.bloom_study_tutor_messages
        where profile_id = v_profile and conversation_id = v_conversation.id order by created_at desc limit 8) t;
    select title into v_assessment from public.bloom_study_assessments where id = v_conversation.assessment_id and profile_id = v_profile;
  end if;');
  v_begin := replace(v_begin, '''item'', jsonb_build_object(''title'', left(v_item.title, 120), ''notes'', left(v_item.notes, 1000))',
    '''history'', v_history, ''item'', jsonb_build_object(''title'', left(coalesce(v_item.title, ''General study''),120),
      ''notes'', left(concat_ws(E''\n'',nullif(v_item.notes,''''),nullif(v_conversation.topic,''''),v_assessment),1000))');
  execute v_begin;

  v_finish := replace(v_finish, '  insert into public.bloom_study_tutor_messages(profile_id, item_id, request_id, role, content)',
    '  if v_request.conversation_id is null and v_request.item_id is not null then
      insert into public.bloom_study_conversations(id,profile_id,item_id,title,legacy_item_id)
      select md5(i.profile_id::text || '':'' || i.id::text || '':study-conversation'')::uuid,
        i.profile_id,i.id,i.title,i.id from public.bloom_growth_items i where i.id = v_request.item_id
      on conflict (profile_id,legacy_item_id) do nothing;
      select id into v_request.conversation_id from public.bloom_study_conversations
      where profile_id = v_request.profile_id and legacy_item_id = v_request.item_id;
    end if;
    insert into public.bloom_study_tutor_messages(profile_id, item_id, request_id, role, content)');
  v_finish := replace(v_finish, 'insert into public.bloom_study_tutor_messages(profile_id, item_id, request_id',
    'insert into public.bloom_study_tutor_messages(profile_id, item_id, conversation_id, request_id');
  v_finish := replace(v_finish, 'values (v_request.profile_id, v_request.item_id, p_request_id',
    'values (v_request.profile_id, v_request.item_id, v_request.conversation_id, p_request_id');
  execute replace(v_finish, 'return jsonb_build_object(''status'', ''answered'');',
    'update public.bloom_study_conversations set updated_at = clock_timestamp()
      where id = v_request.conversation_id and profile_id = v_request.profile_id;
    return jsonb_build_object(''status'', ''answered'');');

  execute replace(v_clear, 'delete from public.bloom_study_tutor_messages where profile_id = v_profile;',
    'delete from public.bloom_study_tutor_messages where profile_id = v_profile;
     delete from public.bloom_study_conversations where profile_id = v_profile;');
  execute replace(v_cached, 'm.item_id=p_item', '(m.conversation_id=p_item or m.item_id=p_item)');
end;
$$;

commit;
