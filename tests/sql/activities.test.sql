-- Disposable CI database only.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Owner"}}',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000010','Trip','',null,null,'coast');
select set_config('banya.test.code',public.banya_list_trips()->0->>'inviteCode',true);
select public.banya_activity_action('10000000-0000-0000-0000-000000000010','add','{"name":"Beach","category":"beach","currency":"EUR"}');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
 if jsonb_array_length(public.banya_list_trips_v7())<>0 then raise exception 'Outsider read'; end if;
 begin
 perform public.banya_activity_action('10000000-0000-0000-0000-000000000010','add','{}');
 raise exception 'Outsider write';
 exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
 end;
end $$;
select public.banya_join_trip(current_setting('banya.test.code'));
select public.banya_activity_action('10000000-0000-0000-0000-000000000010','vote',jsonb_build_object('id',public.banya_list_trips_v7()->0->'activities'->'items'->0->>'id','vote','yes'));
do $$ declare p jsonb:=public.banya_list_trips_v7()->0->'activities'->'items'->0; begin
 perform public.banya_activity_action('10000000-0000-0000-0000-000000000010','finalize',p||'{"date":"2027-07-17","start":"09:00","end":"11:00","booking":"none","participants":["00000000-0000-0000-0000-000000000002"]}'::jsonb);
 p:=public.banya_list_trips_v7()->0->'activities'->'items'->0;
 if not (p->>'final')::boolean or jsonb_array_length(p->'participants')<>1 then raise exception 'Finalize failed'; end if;
 perform public.banya_activity_action('10000000-0000-0000-0000-000000000010','leave',p);
 if jsonb_array_length(public.banya_list_trips_v7()->0->'activities'->'items'->0->'participants')<>0 then raise exception 'Leave failed'; end if;
 if has_function_privilege('anon','public.banya_activity_action(uuid,text,jsonb)','EXECUTE') then raise exception 'Anonymous write'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select public.banya_activity_action('10000000-0000-0000-0000-000000000010','join',public.banya_list_trips_v7()->0->'activities'->'items'->0);
select public.banya_set_status('10000000-0000-0000-0000-000000000010','past');
do $$ begin
 begin
 perform public.banya_activity_action('10000000-0000-0000-0000-000000000010','add','{}');
 raise exception 'Past write accepted';
 exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
 end;
end $$;
rollback;
