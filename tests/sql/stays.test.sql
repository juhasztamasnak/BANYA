-- Disposable CI database only.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Owner"}}',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000005','Trip','',null,null,'coast');
select set_config('banya.test.code',public.banya_list_trips()->0->>'inviteCode',true);
select public.banya_stay_action('10000000-0000-0000-0000-000000000005','propose','{"name":"Villa","price":240000,"currency":"HUF","capacity":6}');
select set_config('banya.test.stay',public.banya_list_trips_v5()->0->'stays'->'proposals'->0->>'id',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
  if jsonb_array_length(public.banya_list_trips_v5())<>0 then raise exception 'Outsider read'; end if;
  begin
    perform public.banya_stay_action('10000000-0000-0000-0000-000000000005','propose','{"name":"Other","currency":"EUR"}');
    raise exception 'Outsider wrote';
  exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
  end;
end $$;
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Member"}}',true);
select public.banya_join_trip(current_setting('banya.test.code'));
select public.banya_stay_action('10000000-0000-0000-0000-000000000005','vote',jsonb_build_object('proposalId',current_setting('banya.test.stay'),'vote','maybe'));
select public.banya_stay_action('10000000-0000-0000-0000-000000000005','vote',jsonb_build_object('proposalId',current_setting('banya.test.stay'),'vote','yes'));
select public.banya_stay_action('10000000-0000-0000-0000-000000000005','finalize',jsonb_build_object('proposalId',current_setting('banya.test.stay')));
select set_config('banya.test.token',public.banya_list_trips_v5()->0->'stays'->'final'->>'token',true);
select public.banya_stay_action('10000000-0000-0000-0000-000000000005','booking',jsonb_build_object('token',current_setting('banya.test.token'),'status','deposit','responsible','00000000-0000-0000-0000-000000000002','deadline','2027-06-01'));
do $$ declare j jsonb:=public.banya_list_trips_v5()->0->'stays'; begin
  if j->'final'->>'status' is distinct from 'deposit' then raise exception 'Booking update failed'; end if;
  if not exists(select 1 from jsonb_array_elements(j->'proposals'->0->'votes') a where a->>'self'='true' and a->>'vote'='yes') then raise exception 'Vote update failed'; end if;
  begin
    perform public.banya_stay_action('10000000-0000-0000-0000-000000000005','vote',jsonb_build_object('proposalId',current_setting('banya.test.stay'),'vote','no'));
    raise exception 'Closed vote accepted';
  exception when raise_exception then if sqlerrm<>'STAY_VOTING_CLOSED' then raise; end if;
  end;
  begin
    perform public.banya_stay_action('10000000-0000-0000-0000-000000000005','reopen',jsonb_build_object('token',current_setting('banya.test.token')));
    raise exception 'Member reopened';
  exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
  end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select public.banya_stay_action('10000000-0000-0000-0000-000000000005','reopen',jsonb_build_object('token',current_setting('banya.test.token')));
do $$ declare j jsonb:=public.banya_list_trips_v5()->0->'stays'; begin
  if j->'final'<>'null'::jsonb or jsonb_array_length(j->'proposals')<>1 then raise exception 'Reopen failed'; end if;
  if not exists(select 1 from jsonb_array_elements(j->'proposals'->0->'votes') a where a->>'vote'='yes') then raise exception 'Votes lost'; end if;
  if has_function_privilege('anon','public.banya_stay_action(uuid,text,jsonb)','EXECUTE') then raise exception 'Anonymous write permitted'; end if;
end $$;
rollback;
