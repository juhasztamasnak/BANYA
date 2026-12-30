-- Apply after Sprint 10. Only new clients use the added metadata.
begin;
create or replace function public.banya_thumbnail_access(p_name text, p_op text)
returns boolean language sql stable security definer set search_path='' as $$
 select right(p_name,10)='.thumb.jpg'
    and p_op in ('read','upload','delete')
    and public.banya_photo_access(left(p_name,-10)||'.jpg',p_op)
    and (p_op='delete' or exists (
      select 1 from storage.objects src
      where src.bucket_id='banya-photos' and src.name=left(p_name,-10)||'.jpg'
    ));
$$;
revoke all on function public.banya_thumbnail_access(text,text) from public,anon,authenticated;
grant execute on function public.banya_thumbnail_access(text,text) to authenticated;

drop policy if exists banya_thumbnail_read on storage.objects;
create policy banya_thumbnail_read on storage.objects for select to authenticated
using (bucket_id='banya-photos' and public.banya_thumbnail_access(name,'read'));
drop policy if exists banya_thumbnail_insert on storage.objects;
create policy banya_thumbnail_insert on storage.objects for insert to authenticated
with check (bucket_id='banya-photos' and public.banya_thumbnail_access(name,'upload'));
drop policy if exists banya_thumbnail_delete on storage.objects;
create policy banya_thumbnail_delete on storage.objects for delete to authenticated
using (bucket_id='banya-photos' and public.banya_thumbnail_access(name,'delete'));

create or replace function public.banya_list_trips_v10() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(j.trip || jsonb_build_object('photos',jsonb_build_object(
   'thumbnails',true,'uploadPrefix',t.id::text||'/'||auth.uid()::text,
   'items',(select coalesce(jsonb_agg(jsonb_build_object(
     'path',o.name,'hasThumbnail',exists(
       select 1 from storage.objects thumb where thumb.bucket_id=o.bucket_id
         and thumb.name=left(o.name,-4)||'.thumb.jpg'
     ),'createdAt',o.created_at,'author',m.display_name,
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
