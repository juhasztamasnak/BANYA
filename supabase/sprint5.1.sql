-- Additive Sprint 5.1 migration. Run after sprint5.sql.
begin;
create or replace function public.banya_edit_stay(p_id uuid,p_data jsonb)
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
   note=coalesce(trim(p_data->>'note'),'')
 where trip_id=p_id and id=(p_data->>'proposalId')::uuid;
 if not found then raise exception 'INVALID_PROPOSAL'; end if;
end $$;
revoke all on function public.banya_edit_stay(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.banya_edit_stay(uuid,jsonb) to authenticated;
commit;
