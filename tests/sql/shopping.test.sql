-- Disposable CI database only.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Owner"}}',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000012','Shopping','',null,null,'coast');
select set_config('banya.test.code',public.banya_list_trips()->0->>'inviteCode',true);
select public.banya_shopping_action('10000000-0000-0000-0000-000000000012','add','{"source":"manual","name":"Water","quantity":2,"unit":"l","category":"drink"}');
select public.banya_meal_action('10000000-0000-0000-0000-000000000012','add','{"name":"Grill","slot":"dinner","kind":"grill","currency":"HUF","ingredients":[{"name":"Bread","quantity":2,"unit":"db"},{"name":"Bread","quantity":1,"unit":"kg"}]}');
select public.banya_meal_action('10000000-0000-0000-0000-000000000012','add','{"name":"Breakfast","slot":"breakfast","kind":"cooking","currency":"HUF","ingredients":[{"name":" bread ","quantity":3,"unit":"db"}]}');
do $$ declare p jsonb; tid uuid:='10000000-0000-0000-0000-000000000012'; begin
 if jsonb_array_length(public.banya_list_trips_v9()->0->'shopping'->'items')<>1 then raise exception 'Unfinalized meals included'; end if;
 for p in select value from jsonb_array_elements(public.banya_list_trips_v9()->0->'meals'->'items') loop
   perform public.banya_meal_action(tid,'finalize',p||'{"participants":["00000000-0000-0000-0000-000000000001"]}');
 end loop;
 if jsonb_array_length(public.banya_list_trips_v9()->0->'shopping'->'items')<>3 then raise exception 'Incorrect aggregation'; end if;
 select value into p from jsonb_array_elements(public.banya_list_trips_v9()->0->'shopping'->'items') where value->>'source'='meal' and value->>'unit'='db';
 if (p->>'quantity')::numeric<>5 or jsonb_array_length(p->'sources')<>2 then raise exception 'Incorrect sum'; end if;
 perform public.banya_shopping_action(tid,'check',p||'{"checked":true}');
 select value into p from jsonb_array_elements(public.banya_list_trips_v9()->0->'shopping'->'items') where value->>'source'='meal' and value->>'unit'='db';
 if not (p->>'checked')::boolean then raise exception 'Check failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
 if jsonb_array_length(public.banya_list_trips_v9())<>0 then raise exception 'Outsider read'; end if;
 begin
   perform public.banya_shopping_action('10000000-0000-0000-0000-000000000012','add','{"source":"manual"}');
   raise exception 'Outsider write';
 exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
 end;
end $$;
select public.banya_join_trip(current_setting('banya.test.code'));
do $$ declare p jsonb; tid uuid:='10000000-0000-0000-0000-000000000012'; begin
 select value into p from jsonb_array_elements(public.banya_list_trips_v9()->0->'shopping'->'items') where value->>'source'='meal' and value->>'unit'='db';
 if not (p->>'checked')::boolean then raise exception 'Check not shared'; end if;
 perform public.banya_shopping_action(tid,'assign',p||'{"assignee":"00000000-0000-0000-0000-000000000002"}');
 select value into p from jsonb_array_elements(public.banya_list_trips_v9()->0->'shopping'->'items') where value->>'source'='meal' and value->>'unit'='db';
 if not (p->>'checked')::boolean or p->>'assignee'<>'00000000-0000-0000-0000-000000000002' then raise exception 'Assign failed'; end if;
 select value into p from jsonb_array_elements(public.banya_list_trips_v9()->0->'meals'->'items') where value->>'name'='Breakfast';
 perform public.banya_meal_action(tid,'plan',p||'{"ingredients":[{"name":"Bread","quantity":4,"unit":"db"}]}');
 select value into p from jsonb_array_elements(public.banya_list_trips_v9()->0->'shopping'->'items') where value->>'source'='meal' and value->>'unit'='db';
 if (p->>'quantity')::numeric<>6 or (p->>'checked')::boolean then raise exception 'Changed amount must reopen shopping'; end if;
 select value into p from jsonb_array_elements(public.banya_list_trips_v9()->0->'shopping'->'items') where value->>'source'='manual';
 perform public.banya_shopping_action(tid,'edit',p||'{"quantity":3}');
 select value into p from jsonb_array_elements(public.banya_list_trips_v9()->0->'shopping'->'items') where value->>'source'='manual';
 if (p->>'quantity')::numeric<>3 then raise exception 'Edit failed'; end if;
 perform public.banya_shopping_action(tid,'delete',p);
 if jsonb_array_length(public.banya_list_trips_v9()->0->'shopping'->'items')<>2 then raise exception 'Delete failed'; end if;
 if has_function_privilege('anon','public.banya_shopping_action(uuid,text,jsonb)','EXECUTE') then raise exception 'Anonymous write'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select public.banya_set_status('10000000-0000-0000-0000-000000000012','past');
do $$ begin
 begin
   perform public.banya_shopping_action('10000000-0000-0000-0000-000000000012','add','{}');
   raise exception 'Past write accepted';
 exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
 end;
end $$;
rollback;
