-- Disposable CI database only.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Owner"}}',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000004','Trip','',null,null,'coast');
select set_config('banya.test.code',public.banya_list_trips()->0->>'inviteCode',true);
select public.banya_schedule_action('10000000-0000-0000-0000-000000000004','propose','{"startDate":"2027-06-01","endDate":"2027-06-05"}');
select set_config('banya.test.proposal',public.banya_list_trips_v4()->0->'schedule'->'proposals'->0->>'id',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
  if jsonb_array_length(public.banya_list_trips_v4())<>0 then raise exception 'Outsider read'; end if;
  begin
    perform public.banya_schedule_action('10000000-0000-0000-0000-000000000004','duration','{"days":5}');
    raise exception 'Outsider wrote';
  exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
  end;
end $$;
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Member"}}',true);
select public.banya_join_trip(current_setting('banya.test.code'));
select public.banya_schedule_action('10000000-0000-0000-0000-000000000004','vote',jsonb_build_object('proposalId',current_setting('banya.test.proposal'),'vote','maybe'));
select public.banya_schedule_action('10000000-0000-0000-0000-000000000004','vote',jsonb_build_object('proposalId',current_setting('banya.test.proposal'),'vote','yes'));
select public.banya_schedule_action('10000000-0000-0000-0000-000000000004','duration','{"days":5}');
select public.banya_schedule_action('10000000-0000-0000-0000-000000000004','finalize',jsonb_build_object('proposalId',current_setting('banya.test.proposal')));
select set_config('banya.test.token',public.banya_list_trips_v4()->0->'schedule'->'final'->>'token',true);
select public.banya_schedule_action('10000000-0000-0000-0000-000000000004','attendance',jsonb_build_object('token',current_setting('banya.test.token'),'answer','yes'));
do $$ declare j jsonb:=public.banya_list_trips_v4()->0; begin
  if j->>'startDate' is distinct from '2027-06-01' or j->>'endDate' is distinct from '2027-06-05' then raise exception 'Member finalization failed'; end if;
  if not exists(select 1 from jsonb_array_elements(j->'schedule'->'attendance') a where a->>'self'='true' and a->>'answer'='yes') then raise exception 'Missing confirmation'; end if;
  if not exists(select 1 from jsonb_array_elements(j->'schedule'->'proposals'->0->'votes') a where a->>'self'='true' and a->>'vote'='yes') then raise exception 'Vote update failed'; end if;
  if not exists(select 1 from jsonb_array_elements(j->'schedule'->'durations') a where a->>'self'='true' and a->>'days'='5') then raise exception 'Duration missing'; end if;
  begin
    perform public.banya_schedule_action('10000000-0000-0000-0000-000000000004','duration','{"days":6}');
    raise exception 'Closed vote accepted';
  exception when raise_exception then if sqlerrm<>'VOTING_CLOSED' then raise; end if;
  end;
  begin
    perform public.banya_schedule_action('10000000-0000-0000-0000-000000000004','reopen',jsonb_build_object('token',current_setting('banya.test.token')));
    raise exception 'Member reopened';
  exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
  end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select public.banya_schedule_action('10000000-0000-0000-0000-000000000004','reopen',jsonb_build_object('token',current_setting('banya.test.token')));
do $$ declare j jsonb:=public.banya_list_trips_v4()->0; begin
  if j->>'startDate' is not null or j->'schedule'->'final'<>'null'::jsonb then raise exception 'Reopen failed'; end if;
  if jsonb_array_length(j->'schedule'->'proposals')<>1 then raise exception 'Proposals lost'; end if;
  if exists(select 1 from jsonb_array_elements(j->'schedule'->'attendance') a where a->>'answer' is not null) then raise exception 'Stale attendance'; end if;
end $$;
select public.banya_schedule_action('10000000-0000-0000-0000-000000000004','finalize',jsonb_build_object('proposalId',current_setting('banya.test.proposal')));
select public.banya_edit_trip('10000000-0000-0000-0000-000000000004','Trip','','2027-07-01','2027-07-05','coast');
do $$ begin
  if public.banya_list_trips_v4()->0->'schedule'->'final'<>'null'::jsonb then raise exception 'Manual date edit did not invalidate decision'; end if;
  if has_function_privilege('anon','public.banya_schedule_action(uuid,text,jsonb)','EXECUTE') then raise exception 'Anonymous write permitted'; end if;
end $$;
rollback;
