-- Disposable CI database only.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Owner"}}',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000008','Trip','',null,null,'coast');
select set_config('banya.test.code',public.banya_list_trips()->0->>'inviteCode',true);
select public.banya_stay_action_v53('10000000-0000-0000-0000-000000000008','propose','{"name":"Delete","currency":"HUF","imageUrl":"https://example.com/a.jpg","extraImageUrls":["https://example.com/b.jpg"]}');
select public.banya_stay_action_v53('10000000-0000-0000-0000-000000000008','propose','{"name":"Keep","currency":"HUF"}');
select set_config('banya.test.delete',(select p->>'id' from jsonb_array_elements(public.banya_list_trips_v5()->0->'stays'->'proposals') p where p->>'name'='Delete'),true);
select set_config('banya.test.keep',(select p->>'id' from jsonb_array_elements(public.banya_list_trips_v5()->0->'stays'->'proposals') p where p->>'name'='Keep'),true);
select public.banya_stay_action('10000000-0000-0000-0000-000000000008','vote',jsonb_build_object('proposalId',current_setting('banya.test.delete'),'vote','yes'));
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
  begin
    perform public.banya_delete_stay('10000000-0000-0000-0000-000000000008',current_setting('banya.test.delete')::uuid);
    raise exception 'Outsider delete accepted';
  exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
  end;
end $$;
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Member"}}',true);
select public.banya_join_trip(current_setting('banya.test.code'));
do $$ begin
  begin
    perform public.banya_delete_stay('10000000-0000-0000-0000-000000000008',current_setting('banya.test.delete')::uuid);
    raise exception 'Member delete accepted';
  exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
  end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select public.banya_delete_stay('10000000-0000-0000-0000-000000000008',current_setting('banya.test.delete')::uuid);
do $$ declare j jsonb:=public.banya_list_trips_v5()->0->'stays'->'proposals'; begin
  if jsonb_array_length(j)<>1 or j->0->>'name' is distinct from 'Keep' then raise exception 'Incorrect deletion'; end if;
  if has_function_privilege('anon','public.banya_delete_stay(uuid,uuid)','EXECUTE') then raise exception 'Anonymous delete permitted'; end if;
end $$;
select public.banya_stay_action('10000000-0000-0000-0000-000000000008','finalize',jsonb_build_object('proposalId',current_setting('banya.test.keep')));
do $$ begin
  begin
    perform public.banya_delete_stay('10000000-0000-0000-0000-000000000008',current_setting('banya.test.keep')::uuid);
    raise exception 'Finalized delete accepted';
  exception when raise_exception then if sqlerrm<>'STAY_VOTING_CLOSED' then raise; end if;
  end;
end $$;
reset role;
do $$ begin
 if exists(select 1 from banya_private.stay_votes where proposal_id=current_setting('banya.test.delete')::uuid) then raise exception 'Orphan votes'; end if;
end $$;
rollback;
