-- BANYA Sprint 4: additive migration, run after sprint2.sql.
begin;
create table if not exists banya_private.date_proposals (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references banya_private.trips(id) on delete cascade,
  start_date date not null, end_date date not null,
  unique(trip_id,start_date,end_date), unique(trip_id,id),
  check(end_date>=start_date)
);
create table if not exists banya_private.date_votes (
  trip_id uuid not null, proposal_id uuid not null, user_id uuid not null,
  vote text not null check(vote in ('yes','maybe','no')),
  primary key(proposal_id,user_id),
  foreign key(trip_id,proposal_id) references banya_private.date_proposals(trip_id,id) on delete cascade,
  foreign key(trip_id,user_id) references banya_private.members(trip_id,user_id) on delete cascade
);
create table if not exists banya_private.duration_votes (
  trip_id uuid not null, user_id uuid not null, days integer not null check(days between 1 and 60),
  primary key(trip_id,user_id),
  foreign key(trip_id,user_id) references banya_private.members(trip_id,user_id) on delete cascade
);
create table if not exists banya_private.final_dates (
  trip_id uuid primary key, proposal_id uuid not null, token uuid not null default gen_random_uuid(),
  unique(trip_id,token),
  foreign key(trip_id,proposal_id) references banya_private.date_proposals(trip_id,id) on delete cascade
);
create table if not exists banya_private.attendance (
  trip_id uuid not null, token uuid not null, user_id uuid not null,
  answer text not null check(answer in ('yes','no')),
  primary key(trip_id,user_id),
  foreign key(trip_id,token) references banya_private.final_dates(trip_id,token) on delete cascade,
  foreign key(trip_id,user_id) references banya_private.members(trip_id,user_id) on delete cascade
);
alter table banya_private.date_proposals enable row level security;
alter table banya_private.date_votes enable row level security;
alter table banya_private.duration_votes enable row level security;
alter table banya_private.final_dates enable row level security;
alter table banya_private.attendance enable row level security;
revoke all on all tables in schema banya_private from public, anon, authenticated;

-- A manual date edit invalidates the previous decision and its confirmations.
create or replace function banya_private.invalidate_final_dates()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.start_date is distinct from old.start_date or new.end_date is distinct from old.end_date then
    delete from banya_private.final_dates where trip_id=new.id;
  end if;
  return new;
end $$;
drop trigger if exists banya_invalidate_final_dates on banya_private.trips;
create trigger banya_invalidate_final_dates after update of start_date,end_date on banya_private.trips
for each row execute function banya_private.invalidate_final_dates();
revoke all on function banya_private.invalidate_final_dates() from public, anon, authenticated;

-- Keep the Sprint 2 endpoint intact for older clients. Return the schedule only to trip members.
create or replace function public.banya_list_trips_v4() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(j.trip || jsonb_build_object('schedule',jsonb_build_object(
    'proposals', (select coalesce(jsonb_agg(jsonb_build_object(
      'id',p.id,'startDate',p.start_date,'endDate',p.end_date,
      'votes',(select coalesce(jsonb_agg(jsonb_build_object('name',m.display_name,'self',m.user_id=auth.uid(),'vote',v.vote)
        order by m.joined_at,m.user_id),'[]'::jsonb)
        from banya_private.members m left join banya_private.date_votes v
        on v.proposal_id=p.id and v.user_id=m.user_id where m.trip_id=t.id)
    ) order by p.start_date,p.end_date,p.id),'[]'::jsonb) from banya_private.date_proposals p where p.trip_id=t.id),
    'durations',(select coalesce(jsonb_agg(jsonb_build_object('name',m.display_name,'self',m.user_id=auth.uid(),'days',d.days)
      order by m.joined_at,m.user_id),'[]'::jsonb) from banya_private.members m
      left join banya_private.duration_votes d on d.trip_id=m.trip_id and d.user_id=m.user_id where m.trip_id=t.id),
    'final',case when f.token is not null then jsonb_build_object('proposalId',f.proposal_id,'token',f.token) end,
    'attendance',(select coalesce(jsonb_agg(jsonb_build_object('name',m.display_name,'self',m.user_id=auth.uid(),'answer',a.answer)
      order by m.joined_at,m.user_id),'[]'::jsonb) from banya_private.members m
      left join banya_private.attendance a on a.trip_id=m.trip_id and a.user_id=m.user_id where m.trip_id=t.id)
  )) order by j.ordinality),'[]'::jsonb)
  from jsonb_array_elements(public.banya_list_trips()) with ordinality as j(trip,ordinality)
  join banya_private.trips t on t.id=(j.trip->>'id')::uuid
  left join banya_private.final_dates f on f.trip_id=t.id;
$$;

-- Lock the trip for each write: finalization, voting and manual date edits cannot race.
create or replace function public.banya_schedule_action(p_id uuid,p_action text,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); t banya_private.trips%rowtype;
  f banya_private.final_dates%rowtype; p banya_private.date_proposals%rowtype;
  choice text; sd date; ed date; n integer;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into t from banya_private.trips where id=p_id and status='active' for update;
  if not found or not exists(select 1 from banya_private.members where trip_id=p_id and user_id=uid)
    then raise exception 'NOT_ALLOWED'; end if;
  select * into f from banya_private.final_dates where trip_id=p_id;
  if p_action='reopen' and t.owner_id<>uid then raise exception 'NOT_ALLOWED'; end if;
  if p_action='attendance' then
    if f.token is null or (p_data->>'token') is distinct from f.token::text then raise exception 'STALE_DECISION'; end if;
    choice:=p_data->>'answer';
    if choice is null or choice not in ('yes','no') then raise exception 'INVALID_VOTE'; end if;
    insert into banya_private.attendance(trip_id,token,user_id,answer) values(p_id,f.token,uid,choice)
      on conflict(trip_id,user_id) do update set answer=excluded.answer;
    return;
  elsif p_action='reopen' then
    if f.token is null or (p_data->>'token') is distinct from f.token::text then raise exception 'STALE_DECISION'; end if;
    delete from banya_private.final_dates where trip_id=p_id;
    update banya_private.trips set start_date=null,end_date=null where id=p_id;
    return;
  end if;
  if f.token is not null then raise exception 'VOTING_CLOSED'; end if;
  if p_action='propose' then
    sd:=(p_data->>'startDate')::date; ed:=(p_data->>'endDate')::date;
    if sd is null or ed is null or ed<sd or not isfinite(sd) or not isfinite(ed) then raise exception 'INVALID_DATES'; end if;
    insert into banya_private.date_proposals(trip_id,start_date,end_date) values(p_id,sd,ed)
      on conflict(trip_id,start_date,end_date) do nothing;
    if not found then raise exception 'DUPLICATE_DATES'; end if;
  elsif p_action in ('vote','finalize') then
    select * into p from banya_private.date_proposals where trip_id=p_id and id=(p_data->>'proposalId')::uuid;
    if not found then raise exception 'INVALID_PROPOSAL'; end if;
    if p_action='vote' then
      choice:=p_data->>'vote';
      if choice is null or choice not in ('yes','maybe','no') then raise exception 'INVALID_VOTE'; end if;
      insert into banya_private.date_votes(trip_id,proposal_id,user_id,vote) values(p_id,p.id,uid,choice)
        on conflict(proposal_id,user_id) do update set vote=excluded.vote;
    else
      update banya_private.trips set start_date=p.start_date,end_date=p.end_date where id=p_id;
      insert into banya_private.final_dates(trip_id,proposal_id) values(p_id,p.id);
    end if;
  elsif p_action='duration' then
    n:=(p_data->>'days')::integer;
    if n is null or n not between 1 and 60 then raise exception 'INVALID_DURATION'; end if;
    insert into banya_private.duration_votes(trip_id,user_id,days) values(p_id,uid,n)
      on conflict(trip_id,user_id) do update set days=excluded.days;
  else raise exception 'INVALID_ACTION';
  end if;
end $$;
revoke all on function public.banya_list_trips_v4() from public, anon, authenticated;
revoke all on function public.banya_schedule_action(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.banya_list_trips_v4() to authenticated;
grant execute on function public.banya_schedule_action(uuid,text,jsonb) to authenticated;
commit;
