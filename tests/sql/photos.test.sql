-- Disposable CI database only. Verifies SQL policies, not the storage HTTP API.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000099','Photos','',null,null,'coast');
select set_config('banya.test.code',public.banya_list_trips()->0->>'inviteCode',true);
select set_config('banya.test.photo','10000000-0000-0000-0000-000000000099/00000000-0000-0000-0000-000000000001/20000000-0000-0000-0000-000000000001.jpg',true);
insert into storage.objects(bucket_id,name) values('banya-photos',current_setting('banya.test.photo'));
do $$ begin
 if jsonb_array_length(public.banya_list_trips_v10()->0->'photos'->'items')<>1 then raise exception 'Missing photo'; end if;
 if not public.banya_photo_access(current_setting('banya.test.photo'),'delete') then raise exception 'Owner cannot delete'; end if;
 if public.banya_photo_access('bad','read') then raise exception 'Invalid path allowed'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
 if exists(select 1 from storage.objects where bucket_id='banya-photos') then raise exception 'Outsider read'; end if;
 if public.banya_photo_access(current_setting('banya.test.photo'),'upload') then raise exception 'Outsider upload'; end if;
end $$;
select public.banya_join_trip(current_setting('banya.test.code'));
do $$ begin
 if not exists(select 1 from storage.objects where name=current_setting('banya.test.photo')) then raise exception 'Member cannot read'; end if;
 if public.banya_photo_access(current_setting('banya.test.photo'),'upload') then raise exception 'Member impersonation'; end if;
 delete from storage.objects where name=current_setting('banya.test.photo');
 if found then raise exception 'Member deleted other photo'; end if;
end $$;
insert into storage.objects(bucket_id,name) values('banya-photos','10000000-0000-0000-0000-000000000099/00000000-0000-0000-0000-000000000002/20000000-0000-0000-0000-000000000002.jpg');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select public.banya_set_status('10000000-0000-0000-0000-000000000099','past');
do $$ begin
 if (select count(*) from storage.objects where bucket_id='banya-photos')<>2 then raise exception 'Closed album hidden'; end if;
 if public.banya_photo_access(current_setting('banya.test.photo'),'upload') or public.banya_photo_access(current_setting('banya.test.photo'),'delete') then raise exception 'Closed album writable'; end if;
end $$;
select public.banya_set_status('10000000-0000-0000-0000-000000000099','active');
delete from storage.objects where bucket_id='banya-photos';
do $$ begin
 if exists(select 1 from storage.objects where bucket_id='banya-photos') then raise exception 'Owner could not delete'; end if;
end $$;
rollback;
