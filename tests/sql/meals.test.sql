-- Disposable CI database only.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Owner"}}',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000011','Meals','',null,null,'coast');
select set_config('banya.test.code',public.banya_list_trips()->0->>'inviteCode',true);
select public.banya_meal_action('10000000-0000-0000-0000-000000000011','add','{"name":"Grill","slot":"dinner","kind":"grill","currency":"HUF","ingredients":[{"name":"Bread","quantity":2,"unit":"db"}]}');
select public.banya_meal_action('10000000-0000-0000-0000-000000000011','diet','{"tags":["vegetarian"],"note":"No meat"}');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
 if jsonb_array_length(public.banya_list_trips_v8())<>0 then raise exception 'Outsider read'; end if;
 begin
   perform public.banya_meal_action('10000000-0000-0000-0000-000000000011','diet','{"tags":[],"note":""}');
   raise exception 'Outsider write';
 exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
 end;
end $$;
select public.banya_join_trip(current_setting('banya.test.code'));
do $$ declare p jsonb:=public.banya_list_trips_v8()->0->'meals'->'items'->0; begin
 if p->'ingredients'->0->>'name'<>'Bread' then raise exception 'Ingredient missing'; end if;
 perform public.banya_meal_action('10000000-0000-0000-0000-000000000011','vote',p||'{"vote":"yes"}');
 p:=public.banya_list_trips_v8()->0->'meals'->'items'->0;
 perform public.banya_meal_action('10000000-0000-0000-0000-000000000011','finalize',p||'{"date":"2027-07-17","time":"19:00","participants":["00000000-0000-0000-0000-000000000002"]}');
 p:=public.banya_list_trips_v8()->0->'meals'->'items'->0;
 if not (p->>'final')::boolean or jsonb_array_length(p->'participants')<>1 then raise exception 'Finalize failed'; end if;
 perform public.banya_meal_action('10000000-0000-0000-0000-000000000011','task',p||'{"task":"cooking"}');
 perform public.banya_meal_action('10000000-0000-0000-0000-000000000011','leave',p);
 if jsonb_array_length(public.banya_list_trips_v8()->0->'meals'->'items'->0->'participants')<>0 then raise exception 'Leave failed'; end if;
 if has_function_privilege('anon','public.banya_meal_action(uuid,text,jsonb)','EXECUTE') then raise exception 'Anonymous write'; end if;
end $$;
select public.banya_meal_action('10000000-0000-0000-0000-000000000011','diet','{"tags":["allergy"],"note":"Nuts","user":"00000000-0000-0000-0000-000000000001"}');
do $$ begin
 if jsonb_array_length(public.banya_list_trips_v8()->0->'meals'->'preferences')<>2 then raise exception 'Diet must belong to caller'; end if;
end $$;
select public.banya_meal_action('10000000-0000-0000-0000-000000000011','diet','{"tags":[],"note":""}');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
do $$ declare p jsonb:=public.banya_list_trips_v8()->0->'meals'->'items'->0; begin
 perform public.banya_meal_action('10000000-0000-0000-0000-000000000011','task',p||'{"task":"cooking"}');
 if jsonb_array_length(public.banya_list_trips_v8()->0->'meals'->'items'->0->'tasks')<>2 then raise exception 'Multiple volunteers failed'; end if;
 perform public.banya_meal_action('10000000-0000-0000-0000-000000000011','untask',p||'{"task":"cooking"}');
 if jsonb_array_length(public.banya_list_trips_v8()->0->'meals'->'items'->0->'tasks')<>1 then raise exception 'Own task removal failed'; end if;
 if jsonb_array_length(public.banya_list_trips_v8()->0->'meals'->'preferences')<>1 then raise exception 'Diet removal failed'; end if;
 perform public.banya_meal_action('10000000-0000-0000-0000-000000000011','reopen',p);
 if jsonb_array_length(public.banya_list_trips_v8()->0->'meals'->'items'->0->'tasks')<>0 then raise exception 'Reopen failed'; end if;
end $$;
select public.banya_set_status('10000000-0000-0000-0000-000000000011','past');
do $$ begin
 begin
   perform public.banya_meal_action('10000000-0000-0000-0000-000000000011','add','{}');
   raise exception 'Past write accepted';
 exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
 end;
end $$;
rollback;
