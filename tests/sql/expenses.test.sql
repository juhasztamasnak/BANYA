-- Disposable CI database only.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Owner"}}',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000009','Trip','',null,null,'coast');
select set_config('banya.test.code',public.banya_list_trips()->0->>'inviteCode',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
 if jsonb_array_length(public.banya_list_trips_v6())<>0 then raise exception 'Outsider read'; end if;
 begin
 perform public.banya_expense_action('10000000-0000-0000-0000-000000000009','add','{}');
 raise exception 'Outsider access';
 exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
 end;
end $$;
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Member"}}',true);
select public.banya_join_trip(current_setting('banya.test.code'));
select public.banya_expense_action('10000000-0000-0000-0000-000000000009','add','{"name":"Lunch","currency":"EUR","category":"food","amount":101,"payer":"00000000-0000-0000-0000-000000000001","shares":{"00000000-0000-0000-0000-000000000001":51,"00000000-0000-0000-0000-000000000002":50}}');
do $$ declare j jsonb:=public.banya_list_trips_v6()->0->'expenses'; begin
 if jsonb_array_length(j->'items')<>1 or jsonb_array_length(j->'members')<>2 then raise exception 'Missing expenses'; end if;
 if has_function_privilege('anon','public.banya_expense_action(uuid,text,jsonb)','EXECUTE') then raise exception 'Anonymous write'; end if;
 begin
 perform public.banya_expense_action('10000000-0000-0000-0000-000000000009','add','{"name":"Bad","currency":"EUR","category":"food","amount":101,"payer":"00000000-0000-0000-0000-000000000001","shares":{"00000000-0000-0000-0000-000000000002":50}}');
 raise exception 'Bad sum accepted';
 exception when raise_exception then if sqlerrm<>'INVALID_EXPENSE' then raise; end if;
 end;
end $$;
select public.banya_expense_action('10000000-0000-0000-0000-000000000009','settle','{"currency":"EUR","amount":50,"from":"00000000-0000-0000-0000-000000000002","to":"00000000-0000-0000-0000-000000000001"}');
do $$ begin
 begin
 perform public.banya_expense_action('10000000-0000-0000-0000-000000000009','settle','{"currency":"EUR","amount":50,"from":"00000000-0000-0000-0000-000000000002","to":"00000000-0000-0000-0000-000000000001"}');
 raise exception 'Duplicate settlement accepted';
 exception when raise_exception then if sqlerrm<>'STALE_EXPENSE' then raise; end if;
 end;
end $$;
select public.banya_expense_action('10000000-0000-0000-0000-000000000009','undo',jsonb_build_object('id',public.banya_list_trips_v6()->0->'expenses'->'transfers'->0->>'id'));
select public.banya_expense_action('10000000-0000-0000-0000-000000000009','edit',jsonb_build_object('id',public.banya_list_trips_v6()->0->'expenses'->'items'->0->>'id','token',public.banya_list_trips_v6()->0->'expenses'->'items'->0->>'token','name','Updated','currency','EUR','category','food','amount',100,'payer','00000000-0000-0000-0000-000000000001','shares','{"00000000-0000-0000-0000-000000000001":50,"00000000-0000-0000-0000-000000000002":50}'::jsonb));
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select public.banya_set_status('10000000-0000-0000-0000-000000000009','past');
do $$ begin
 begin
 perform public.banya_expense_action('10000000-0000-0000-0000-000000000009','add','{}');
 raise exception 'Past write accepted';
 exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
 end;
end $$;
rollback;
