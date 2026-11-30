begin;

create function public.bloom_import_generated_study_practice(p_request uuid,p_subject uuid,p_topic text)
returns integer language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_profile uuid := bloom_private.study_workspace_profile();
  v_data jsonb; v_prompt jsonb; v_question jsonb; v_index integer := 0; v_id uuid;
begin
  if p_request is null or length(trim(coalesce(p_topic,''))) not between 1 and 120 then raise exception 'Enter a practice topic'; end if;
  if p_subject is not null then
    perform 1 from public.bloom_growth_items where id=p_subject and profile_id=v_profile and module_id='study'
      and item_type='subject' and state='active' for share;
    if not found then raise exception 'Choose an active subject' using errcode='42501'; end if;
  end if;
  select assistant.content::jsonb,user_message.content::jsonb into v_data,v_prompt from public.bloom_study_tutor_messages assistant
    join public.bloom_study_tutor_messages user_message on user_message.request_id=assistant.request_id and user_message.role='user'
    where assistant.request_id=p_request and assistant.role='assistant' and assistant.profile_id=v_profile
      and user_message.profile_id=v_profile;
  if not found or v_prompt->>'purpose' is distinct from 'practice' or v_prompt->>'topic' is distinct from trim(p_topic)
    or jsonb_typeof(v_data->'questions') is distinct from 'array' or jsonb_array_length(v_data->'questions') <> 5 then
    raise exception 'Completed question generation unavailable' using errcode='42501';
  end if;
  for v_question in select value from jsonb_array_elements(v_data->'questions') loop
    v_index := v_index + 1;
    if v_question->>'type' is distinct from 'short_answer' or v_question->>'source' is distinct from 'general'
      or nullif(trim(v_question->>'expected_answer'),'') is null or nullif(trim(v_question->>'explanation'),'') is null
      or nullif(trim(v_question->>'prompt'),'') is null then raise exception 'Generated questions require an answer key'; end if;
    v_id := md5(p_request::text || ':practice:' || v_index)::uuid;
    perform bloom_private.save_growth_record('study',p_subject,'practice_question',left(v_question->>'prompt',120),
      'Expected answer' || E'\n' || (v_question->>'expected_answer') || E'\n\nExplanation\n' || (v_question->>'explanation'),
      jsonb_build_object('difficulty',v_question->>'difficulty','topic',trim(p_topic),'source','general_ai',
        'full_prompt',v_question->>'prompt'),null,null,v_id);
  end loop;
  return v_index;
end;
$$;
revoke all on function public.bloom_import_generated_study_practice(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.bloom_import_generated_study_practice(uuid,uuid,text) to authenticated;

do $$
declare v_start text := pg_get_functiondef('public.bloom_start_study_practice(uuid,text,text,integer,uuid,text,uuid)'::regprocedure);
begin
  v_start := replace(v_start,'select r.id, r.title, trim', 'select r.id, coalesce(r.metadata->>''full_prompt'',r.title) as title, trim');
  v_start := replace(v_start,'r.item_id in (select id from scope)','(r.item_id in (select id from scope) or (p_subject is null and r.item_id is null))');
  execute replace(v_start,'lower(r.title || '' '' || r.body)', 'lower(r.title || '' '' || r.body || '' '' || coalesce(r.metadata->>''topic'',''''))');
end;
$$;

commit;
