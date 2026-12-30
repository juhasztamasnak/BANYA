-- Disposable CI database only.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Owner"}}',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000009','Trip','',null,null,'coast');
select set_config('banya.test.code',public.banya_list_trips()->0->>'inviteCode',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
 if jsonb_array_length(public.banya_home_v14())<>0 then raise exception 'Outsider read'; end if;
 begin
 perform public.banya_expense_action('10000000-0000-0000-0000-000000000009','add','{}');
 raise exception 'Outsider access';
 exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
 end;
end $$;
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Member"}}',true);
select public.banya_join_trip(current_setting('banya.test.code'));
select public.banya_expense_action('10000000-0000-0000-0000-000000000009','add','{"name":"Lunch","currency":"EUR","category":"food","amount":101,"payer":"00000000-0000-0000-0000-000000000001","shares":{"00000000-0000-0000-0000-000000000001":51,"00000000-0000-0000-0000-000000000002":50}}');
do $$ declare j jsonb:=public.banya_home_v14()->0; begin
 if j->'home'->>'me' is distinct from 'Member' or j ?| array['photos','expenses','inviteCode'] then raise exception 'Home scope'; end if;
 if j->'home'->'balances'->1->>'amount' is distinct from '-50' then raise exception 'Home debt'; end if;
 if has_function_privilege('anon','public.banya_home_v14()','EXECUTE') then raise exception 'Anonymous read'; end if;
end $$;
rollback;
