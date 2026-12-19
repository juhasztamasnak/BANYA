-- Additive Sprint 5.3 migration. Run after sprint5.1.sql.
begin;
alter table banya_private.stay_proposals add column if not exists extra_image_urls text[] not null default '{}';

create or replace function banya_private.extra_stay_images(p_data jsonb)
returns text[] language plpgsql immutable set search_path='' as $$
declare images jsonb:=coalesce(p_data->'extraImageUrls','[]'::jsonb);
begin
 if jsonb_typeof(images) is distinct from 'array' then raise exception 'INVALID_IMAGES'; end if;
 if jsonb_array_length(images)>5 then raise exception 'INVALID_IMAGES'; end if;
 if exists(select 1 from jsonb_array_elements(images) v where jsonb_typeof(v)<>'string' or length(v#>>'{}')>2000 or (v#>>'{}') !~* '^https://[^[:space:]]+$') then raise exception 'INVALID_IMAGES'; end if;
 return array(select value from jsonb_array_elements_text(images) with ordinality as x(value,n) order by n);
end $$;
revoke all on function banya_private.extra_stay_images(jsonb) from public, anon, authenticated;

create or replace function public.banya_list_trips_v5() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(j.trip || jsonb_build_object('stays',jsonb_build_object(
   'proposals',(select coalesce(jsonb_agg(jsonb_build_object(
     'id',p.id,'name',p.name,'location',p.location,'url',p.url,'imageUrl',p.image_url,'imageUrls',array_remove(array[p.image_url],'') || p.extra_image_urls,
     'price',p.price,'currency',p.currency,'capacity',p.capacity,'bedrooms',p.bedrooms,'note',p.note,
     'votes',(select coalesce(jsonb_agg(jsonb_build_object('name',m.display_name,'self',m.user_id=auth.uid(),'vote',v.vote)
       order by m.joined_at,m.user_id),'[]'::jsonb)
       from banya_private.members m left join banya_private.stay_votes v
       on v.proposal_id=p.id and v.user_id=m.user_id where m.trip_id=t.id)
   ) order by p.created_at,p.id),'[]'::jsonb) from banya_private.stay_proposals p where p.trip_id=t.id),
   'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name)
     order by m.joined_at,m.user_id),'[]'::jsonb) from banya_private.members m where m.trip_id=t.id),
   'final',case when f.token is not null then jsonb_build_object('proposalId',f.proposal_id,'token',f.token,
     'status',f.booking_status,'responsible',f.responsible,'deadline',f.deadline) end
 )) order by j.ordinality),'[]'::jsonb)
 from jsonb_array_elements(public.banya_list_trips_v4()) with ordinality as j(trip,ordinality)
 join banya_private.trips t on t.id=(j.trip->>'id')::uuid
 left join banya_private.final_stays f on f.trip_id=t.id;
$$;

create or replace function public.banya_stay_action_v53(p_id uuid,p_action text,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); t banya_private.trips%rowtype;
 f banya_private.final_stays%rowtype; p banya_private.stay_proposals%rowtype;
 choice text; person uuid;
begin
 if uid is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into t from banya_private.trips where id=p_id and status='active' for update;
 if not found or not exists(select 1 from banya_private.members where trip_id=p_id and user_id=uid)
 then raise exception 'NOT_ALLOWED'; end if;
 select * into f from banya_private.final_stays where trip_id=p_id;
 if p_action in ('reopen','booking') then
   if f.token is null or (p_data->>'token') is distinct from f.token::text then raise exception 'STALE_STAY'; end if;
   if p_action='reopen' then
     if t.owner_id<>uid then raise exception 'NOT_ALLOWED'; end if;
     delete from banya_private.final_stays where trip_id=p_id;
   else
     choice:=p_data->>'status'; person:=nullif(p_data->>'responsible','')::uuid;
     if choice is null or choice not in ('pending','booked','deposit','paid') then raise exception 'INVALID_BOOKING'; end if;
     if person is not null and not exists(select 1 from banya_private.members where trip_id=p_id and user_id=person) then raise exception 'NOT_ALLOWED'; end if;
     update banya_private.final_stays set booking_status=choice,responsible=person,deadline=nullif(p_data->>'deadline','')::date where trip_id=p_id;
   end if;
   return;
 end if;
 if f.token is not null then raise exception 'STAY_VOTING_CLOSED'; end if;
 if p_action='propose' then
   insert into banya_private.stay_proposals(trip_id,name,location,url,image_url,price,currency,capacity,bedrooms,note,extra_image_urls)
   values(p_id,trim(p_data->>'name'),coalesce(trim(p_data->>'location'),''),coalesce(trim(p_data->>'url'),''),
     coalesce(trim(p_data->>'imageUrl'),''),nullif(p_data->>'price','')::numeric,p_data->>'currency',
     nullif(p_data->>'capacity','')::integer,nullif(p_data->>'bedrooms','')::integer,coalesce(trim(p_data->>'note'),''),banya_private.extra_stay_images(p_data));
 elsif p_action in ('vote','finalize') then
   select * into p from banya_private.stay_proposals where trip_id=p_id and id=(p_data->>'proposalId')::uuid;
   if not found then raise exception 'INVALID_PROPOSAL'; end if;
   if p_action='vote' then
     choice:=p_data->>'vote';
     if choice is null or choice not in ('yes','maybe','no') then raise exception 'INVALID_VOTE'; end if;
     insert into banya_private.stay_votes(trip_id,proposal_id,user_id,vote) values(p_id,p.id,uid,choice)
     on conflict(proposal_id,user_id) do update set vote=excluded.vote;
   else
     insert into banya_private.final_stays(trip_id,proposal_id) values(p_id,p.id);
   end if;
 else raise exception 'INVALID_ACTION'; end if;
end $$;
create or replace function public.banya_edit_stay_v53(p_id uuid,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); t banya_private.trips%rowtype;
begin
 if uid is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into t from banya_private.trips where id=p_id and status='active' for update;
 if not found or not exists(select 1 from banya_private.members where trip_id=p_id and user_id=uid)
 then raise exception 'NOT_ALLOWED'; end if;
 if exists(select 1 from banya_private.final_stays where trip_id=p_id)
 then raise exception 'STAY_VOTING_CLOSED'; end if;
 update banya_private.stay_proposals set
   name=trim(p_data->>'name'), location=coalesce(trim(p_data->>'location'),''),
   url=coalesce(trim(p_data->>'url'),''), image_url=coalesce(trim(p_data->>'imageUrl'),''),
   price=nullif(p_data->>'price','')::numeric,currency=p_data->>'currency',
   capacity=nullif(p_data->>'capacity','')::integer,bedrooms=nullif(p_data->>'bedrooms','')::integer,
   note=coalesce(trim(p_data->>'note'),''),extra_image_urls=banya_private.extra_stay_images(p_data)
 where trip_id=p_id and id=(p_data->>'proposalId')::uuid;
 if not found then raise exception 'INVALID_PROPOSAL'; end if;
end $$;

revoke all on function public.banya_stay_action_v53(uuid,text,jsonb) from public, anon, authenticated;
revoke all on function public.banya_edit_stay_v53(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.banya_stay_action_v53(uuid,text,jsonb) to authenticated;
grant execute on function public.banya_edit_stay_v53(uuid,jsonb) to authenticated;
commit;
