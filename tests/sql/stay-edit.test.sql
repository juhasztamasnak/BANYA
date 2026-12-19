-- Disposable CI database only.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Owner"}}',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000006','Trip','',null,null,'coast');
select set_config('banya.test.code',public.banya_list_trips()->0->>'inviteCode',true);
select public.banya_stay_action('10000000-0000-0000-0000-000000000006','propose','{"name":"Villa","price":240000,"currency":"HUF","capacity":6}');
select set_config('banya.test.stay',public.banya_list_trips_v5()->0->'stays'->'proposals'->0->>'id',true);
select public.banya_stay_action('10000000-0000-0000-0000-000000000006','vote',jsonb_build_object('proposalId',current_setting('banya.test.stay'),'vote','yes'));
select set_config('banya.test.edit',jsonb_build_object('proposalId',current_setting('banya.test.stay'),'name','Villa updated','price',200000,'currency','HUF','imageUrl','https://example.com/image.jpg','capacity',5)::text,true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
  begin
    perform public.banya_edit_stay('10000000-0000-0000-0000-000000000006',current_setting('banya.test.edit')::jsonb);
    raise exception 'Outsider edit accepted';
  exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
  end;
end $$;
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Member"}}',true);
select public.banya_join_trip(current_setting('banya.test.code'));
select public.banya_edit_stay('10000000-0000-0000-0000-000000000006',current_setting('banya.test.edit')::jsonb);
do $$ declare j jsonb:=public.banya_list_trips_v5()->0->'stays'->'proposals'->0; begin
 if j->>'name' is distinct from 'Villa updated' or (j->>'price')::numeric<>200000 or j->>'imageUrl' is distinct from 'https://example.com/image.jpg' then raise exception 'Edit failed'; end if;
 if not exists(select 1 from jsonb_array_elements(j->'votes') a where a->>'vote'='yes') then raise exception 'Vote lost'; end if;
end $$;
select public.banya_stay_action('10000000-0000-0000-0000-000000000006','finalize',jsonb_build_object('proposalId',current_setting('banya.test.stay')));
do $$ begin
  begin
    perform public.banya_edit_stay('10000000-0000-0000-0000-000000000006',current_setting('banya.test.edit')::jsonb);
    raise exception 'Finalized edit accepted';
  exception when raise_exception then if sqlerrm<>'STAY_VOTING_CLOSED' then raise; end if;
  end;
  if has_function_privilege('anon','public.banya_edit_stay(uuid,jsonb)','EXECUTE') then raise exception 'Anonymous edit permitted'; end if;
end $$;
rollback;
