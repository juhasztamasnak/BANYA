begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000099','Sync','',null,null,'coast');
select set_config('banya.test.code',public.banya_list_trips()->0->>'inviteCode',true);
do $$
declare tid uuid:='10000000-0000-0000-0000-000000000099';
 tab text; full_trip jsonb:=public.banya_list_trips_v10()->0; part jsonb;
begin
 if not exists(select from public.banya_section_changes where trip_id=tid and section='all') then raise exception 'Missing signal'; end if;
 if public.banya_view_v13()->0 ?| array['members','inviteCode','schedule','stays','expenses','activities','meals','shopping','photos']
 or public.banya_view_v13()->0->>'id' is distinct from tid::text then raise exception 'Summary scope'; end if;
 foreach tab in array array['schedule','stays','expenses','activities','meals','shopping','photos'] loop
  part:=public.banya_view_v13(tid,tab)->0;
  if part->tab is null or part->tab is distinct from full_trip->tab then raise exception 'Response differs for %',tab; end if;
  if part ? 'inviteCode' or (tab<>'photos' and part ? 'photos') then raise exception 'Unexpected data'; end if;
 end loop;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
 if public.banya_view_v13('10000000-0000-0000-0000-000000000099','overview')<>'[]'::jsonb
 or exists(select from public.banya_section_changes) then raise exception 'Outsider access'; end if;
end $$;
select public.banya_join_trip(current_setting('banya.test.code'));
do $$ declare part jsonb:=public.banya_view_v13('10000000-0000-0000-0000-000000000099','overview')->0;
begin
 if part->>'inviteCode' is not null or jsonb_array_length(part->'members') is distinct from 2 then raise exception 'Member overview'; end if;
end $$;
rollback;
