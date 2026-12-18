-- Run only against the disposable CI database after auth-fixture.sql and sprint2.sql.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Owner"}}',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000001','Trip','Balaton','2027-06-10','2027-06-12','coast');
do $$ declare ts jsonb := public.banya_list_trips(); begin
  if jsonb_array_length(ts)<>1 or ts->0->>'role'<>'owner' or ts->0->'members'->0->>'name'<>'Owner'
    then raise exception 'Owner trip/role missing'; end if;
  if (ts->0->>'inviteCode') is null then raise exception 'Owner has no invite'; end if;
  perform set_config('banya.test.code',ts->0->>'inviteCode',true);
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Member"}}',true);
do $$ begin
  if jsonb_array_length(public.banya_list_trips())<>0 then raise exception 'Nonmember can read trip'; end if;
  begin
    perform public.banya_join_trip(repeat('0',32));
    raise exception 'Invalid code accepted';
  exception when raise_exception then if sqlerrm<>'INVALID_INVITE' then raise; end if;
  end;
end $$;
select public.banya_join_trip(current_setting('banya.test.code'));
select public.banya_join_trip(current_setting('banya.test.code'));
do $$ declare ts jsonb:=public.banya_list_trips(); begin
  if jsonb_array_length(ts)<>1 or ts->0->>'role'<>'member' or ts->0->>'inviteCode' is not null
    or jsonb_array_length(ts->0->'members')<>2 then raise exception 'Member visibility or duplicate membership'; end if;
  begin
    perform public.banya_edit_trip('10000000-0000-0000-0000-000000000001','Hacked','',null,null,'coast');
    raise exception 'Member edit allowed';
  exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
  end;
  begin
    perform public.banya_set_status('10000000-0000-0000-0000-000000000001','past');
    raise exception 'Member status change allowed';
  exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
  end;
  begin
    perform public.banya_renew_invite('10000000-0000-0000-0000-000000000001');
    raise exception 'Member invite renewal allowed';
  exception when raise_exception then if sqlerrm<>'NOT_ALLOWED' then raise; end if;
  end;
  if has_table_privilege('authenticated',(select c.oid from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='banya_private' and c.relname='trips'),'SELECT') then raise exception 'Direct table read allowed'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select public.banya_edit_trip('10000000-0000-0000-0000-000000000001','Updated','Balaton',null,null,'coast');
select public.banya_renew_invite('10000000-0000-0000-0000-000000000001');
select set_config('banya.test.new_code',public.banya_list_trips()->0->>'inviteCode',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',true);
do $$ begin
  if jsonb_array_length(public.banya_list_trips())<>0 then raise exception 'Outsider can read trip'; end if;
  begin
    perform public.banya_join_trip(current_setting('banya.test.code'));
    raise exception 'Old invite still works';
  exception when raise_exception then if sqlerrm<>'INVALID_INVITE' then raise; end if;
  end;
end $$;
select public.banya_join_trip(current_setting('banya.test.new_code'));
do $$ declare ts jsonb:=public.banya_list_trips(); begin
  if ts->0->>'name'<>'Updated' or jsonb_array_length(ts->0->'members')<>3 then raise exception 'Shared update not visible'; end if;
end $$;
set local role anon;
do $$ begin
  if has_function_privilege('anon','public.banya_list_trips()','EXECUTE') then raise exception 'Anonymous RPC permitted'; end if;
end $$;
rollback;
