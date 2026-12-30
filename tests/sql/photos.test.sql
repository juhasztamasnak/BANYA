-- Disposable CI database only. Verifies SQL policies, not the storage HTTP API.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000099','Photos','',null,null,'coast');
select set_config('banya.test.code',public.banya_list_trips()->0->>'inviteCode',true);
select set_config('banya.test.photo','10000000-0000-0000-0000-000000000099/00000000-0000-0000-0000-000000000001/20000000-0000-0000-0000-000000000001.jpg',true);
insert into storage.objects(bucket_id,name) values('banya-photos',current_setting('banya.test.photo'));
select set_config('banya.test.thumb',left(current_setting('banya.test.photo'),-4)||'.thumb.jpg',true);
do $$ begin
 if public.banya_thumbnail_access('bad.thumb.jpg','upload') then raise exception 'Malformed thumbnail'; end if;
 if public.banya_thumbnail_access(replace(current_setting('banya.test.thumb'),'20000000','30000000'),'upload') then raise exception 'No source'; end if;
 if (public.banya_list_trips_v10()->0->'photos'->'items'->0->>'hasThumbnail') is distinct from 'false' then raise exception 'Legacy photo'; end if;
end $$;
insert into storage.objects(bucket_id,name) values('banya-photos',current_setting('banya.test.thumb'));
do $$ begin
 if (public.banya_list_trips_v10()->0->'photos'->'items'->0->>'hasThumbnail') is distinct from 'true' then raise exception 'Missing thumbnail'; end if;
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
 if not exists(select 1 from storage.objects where name=current_setting('banya.test.thumb')) then raise exception 'No preview'; end if;
 if public.banya_thumbnail_access(current_setting('banya.test.thumb'),'upload') then raise exception 'Thumbnail impersonation'; end if;
 delete from storage.objects where name=current_setting('banya.test.thumb');
 if found then raise exception 'Member deleted another thumbnail'; end if;
 if not exists(select 1 from storage.objects where name=current_setting('banya.test.photo')) then raise exception 'Member cannot read'; end if;
 if public.banya_photo_access(current_setting('banya.test.photo'),'upload') then raise exception 'Member impersonation'; end if;
 delete from storage.objects where name=current_setting('banya.test.photo');
 if found then raise exception 'Member deleted other photo'; end if;
end $$;
insert into storage.objects(bucket_id,name) values('banya-photos','10000000-0000-0000-0000-000000000099/00000000-0000-0000-0000-000000000002/20000000-0000-0000-0000-000000000002.jpg');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select public.banya_set_status('10000000-0000-0000-0000-000000000099','past');
do $$ begin
 if (select count(*) from storage.objects where bucket_id='banya-photos')<>3 then raise exception 'Closed album hidden'; end if;
 if public.banya_thumbnail_access(current_setting('banya.test.thumb'),'delete') then raise exception 'Closed thumbnail writable'; end if;
 if public.banya_photo_access(current_setting('banya.test.photo'),'upload') or public.banya_photo_access(current_setting('banya.test.photo'),'delete') then raise exception 'Closed album writable'; end if;
end $$;
select public.banya_set_status('10000000-0000-0000-0000-000000000099','active');
delete from storage.objects where bucket_id='banya-photos';
do $$ begin
 if exists(select 1 from storage.objects where bucket_id='banya-photos') then raise exception 'Owner could not delete'; end if;
end $$;
rollback;
