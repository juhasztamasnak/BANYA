-- Sprint 10: private shared photo gallery. Run after Sprint 9.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('banya-photos','banya-photos',false,3145728,array['image/jpeg'])
on conflict(id) do update set public=false,file_size_limit=3145728,allowed_mime_types=array['image/jpeg'];

-- Storage is the source of truth; no separate metadata rows to orphan.
-- SECURITY DEFINER is necessary because the member tables are private.
create or replace function public.banya_photo_access(p_path text,p_operation text)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
   and p_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]jpg$'
   and exists (
     select 1 from banya_private.trips t
     join banya_private.members m on m.trip_id=t.id and m.user_id=auth.uid()
     where t.id::text=split_part(p_path,'/',1)
       and (p_operation='read' or (t.status='active' and (
         (p_operation='upload' and split_part(p_path,'/',2)=auth.uid()::text)
         or (p_operation='delete' and (split_part(p_path,'/',2)=auth.uid()::text or t.owner_id=auth.uid()))
       )))
   );
$$;
revoke all on function public.banya_photo_access(text,text) from public,anon,authenticated;
grant execute on function public.banya_photo_access(text,text) to authenticated;

drop policy if exists banya_photos_read on storage.objects;
create policy banya_photos_read on storage.objects for select to authenticated
using (bucket_id='banya-photos' and public.banya_photo_access(name,'read'));
drop policy if exists banya_photos_upload on storage.objects;
create policy banya_photos_upload on storage.objects for insert to authenticated
with check (bucket_id='banya-photos' and public.banya_photo_access(name,'upload'));
drop policy if exists banya_photos_delete on storage.objects;
create policy banya_photos_delete on storage.objects for delete to authenticated
using (bucket_id='banya-photos' and public.banya_photo_access(name,'delete'));
-- No UPDATE policy: no overwrite or moving existing photos.

create or replace function public.banya_list_trips_v10() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(j.trip || jsonb_build_object('photos',jsonb_build_object(
   'uploadPrefix',t.id::text||'/'||auth.uid()::text,
   'items',(select coalesce(jsonb_agg(jsonb_build_object(
     'path',o.name,'createdAt',o.created_at,'author',m.display_name,
     'canDelete',t.status='active' and (split_part(o.name,'/',2)=auth.uid()::text or t.owner_id=auth.uid())
   ) order by o.created_at desc,o.name),'[]'::jsonb)
   from storage.objects o
   left join banya_private.members m on m.trip_id=t.id and m.user_id::text=split_part(o.name,'/',2)
   where o.bucket_id='banya-photos' and split_part(o.name,'/',1)=t.id::text
     and public.banya_photo_access(o.name,'read'))
 )) order by j.ordinality),'[]'::jsonb)
 from jsonb_array_elements(public.banya_list_trips_v9()) with ordinality j(trip,ordinality)
 join banya_private.trips t on t.id=(j.trip->>'id')::uuid;
$$;
revoke all on function public.banya_list_trips_v10() from public,anon,authenticated;
grant execute on function public.banya_list_trips_v10() to authenticated;
commit;
