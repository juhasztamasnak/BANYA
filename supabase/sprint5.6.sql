-- Additive Sprint 5.6 migration. Run after sprint5.3.sql.
begin;
create or replace function public.banya_delete_stay(p_id uuid,p_proposal_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); t banya_private.trips%rowtype;
begin
 if uid is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into t from banya_private.trips where id=p_id and status='active' for update;
 if not found or t.owner_id<>uid or not exists(select 1 from banya_private.members where trip_id=p_id and user_id=uid)
 then raise exception 'NOT_ALLOWED'; end if;
 -- Preserve selected accommodation and booking records until the owner explicitly reopens voting.
 if exists(select 1 from banya_private.final_stays where trip_id=p_id)
 then raise exception 'STAY_VOTING_CLOSED'; end if;
 delete from banya_private.stay_proposals where trip_id=p_id and id=p_proposal_id;
 if not found then raise exception 'INVALID_PROPOSAL'; end if;
end $$;
revoke all on function public.banya_delete_stay(uuid,uuid) from public, anon, authenticated;
grant execute on function public.banya_delete_stay(uuid,uuid) to authenticated;
commit;
