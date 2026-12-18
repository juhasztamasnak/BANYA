-- BANYA Sprint 2. Run as the project database owner in SQL Editor.
begin;
create schema if not exists banya_private;
revoke all on schema banya_private from public, anon, authenticated;
create table if not exists banya_private.trips (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  destination text not null default '' check (char_length(destination)<=100),
  start_date date,
  end_date date,
  theme text not null check (theme in ('coast','mountains','sunset')),
  status text not null default 'active' check (status in ('active','past')),
  created_at timestamptz not null default now(),
  invite_code text not null unique default replace(gen_random_uuid()::text,'-',''),
  invite_expires timestamptz not null default now()+interval '7 days',
  check (end_date is null or (start_date is not null and start_date<=end_date))
);
create table if not exists banya_private.members (
  trip_id uuid not null references banya_private.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check(char_length(display_name) between 1 and 60),
  joined_at timestamptz not null default now(),
  primary key (trip_id,user_id)
);
create index if not exists banya_members_user_idx on banya_private.members(user_id);
alter table banya_private.trips enable row level security;
alter table banya_private.members enable row level security;
revoke all on all tables in schema banya_private from public, anon, authenticated;

-- No direct client table access. Only the authenticated RPCs below.
create or replace function public.banya_list_trips() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',t.id,'name',t.name,'destination',t.destination,
    'startDate',t.start_date,'endDate',t.end_date,'theme',t.theme,
    'status',t.status,'createdAt',t.created_at,
    'role',case when t.owner_id=auth.uid() then 'owner' else 'member' end,
    'inviteCode',case when t.owner_id=auth.uid() then t.invite_code end,
    'inviteExpires',case when t.owner_id=auth.uid() then t.invite_expires end,
    'members',(select coalesce(jsonb_agg(jsonb_build_object(
      'name',m.display_name,'role',case when m.user_id=t.owner_id then 'owner' else 'member' end,
      'self',m.user_id=auth.uid()) order by m.joined_at,m.user_id),'[]'::jsonb)
      from banya_private.members m where m.trip_id=t.id)
  ) order by t.created_at desc,t.id),'[]'::jsonb)
  from banya_private.trips t
  join banya_private.members mine on mine.trip_id=t.id and mine.user_id=auth.uid();
$$;

create or replace function public.banya_create_trip(p_id uuid,p_name text,p_destination text,p_start date,p_end date,p_theme text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  insert into banya_private.trips(id,owner_id,name,destination,start_date,end_date,theme)
    values(p_id,uid,btrim(p_name),btrim(coalesce(p_destination,'')),p_start,p_end,p_theme);
  insert into banya_private.members(trip_id,user_id,display_name) values(p_id,uid,
    coalesce(nullif(left(btrim(auth.jwt()->'user_metadata'->>'display_name'),60),''),'Utazó'));
  return p_id;
end; $$;

create or replace function public.banya_edit_trip(p_id uuid,p_name text,p_destination text,p_start date,p_end date,p_theme text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update banya_private.trips set name=btrim(p_name),destination=btrim(coalesce(p_destination,'')),
    start_date=p_start,end_date=p_end where id=p_id and owner_id=auth.uid();
  if not found then raise exception 'NOT_ALLOWED'; end if;
end; $$;

create or replace function public.banya_set_status(p_id uuid,p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update banya_private.trips set status=p_status where id=p_id and owner_id=auth.uid();
  if not found then raise exception 'NOT_ALLOWED'; end if;
end; $$;

create or replace function public.banya_join_trip(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); tid uuid;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_code is null or p_code !~ '^[a-f0-9]{32}$' then raise exception 'INVALID_INVITE'; end if;
  select id into tid from banya_private.trips
    where invite_code=p_code and invite_expires>now() and status='active' for update;
  if tid is null then raise exception 'INVALID_INVITE'; end if;
  insert into banya_private.members(trip_id,user_id,display_name) values(tid,uid,
    coalesce(nullif(left(btrim(auth.jwt()->'user_metadata'->>'display_name'),60),''),'Utazó'))
    on conflict(trip_id,user_id) do nothing;
  return tid;
end; $$;

create or replace function public.banya_renew_invite(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update banya_private.trips set invite_code=replace(gen_random_uuid()::text,'-',''),
    invite_expires=now()+interval '7 days' where id=p_id and owner_id=auth.uid() and status='active';
  if not found then raise exception 'NOT_ALLOWED'; end if;
end; $$;

revoke all on function public.banya_list_trips() from public, anon, authenticated;
revoke all on function public.banya_create_trip(uuid,text,text,date,date,text) from public, anon, authenticated;
revoke all on function public.banya_edit_trip(uuid,text,text,date,date,text) from public, anon, authenticated;
revoke all on function public.banya_set_status(uuid,text) from public, anon, authenticated;
revoke all on function public.banya_join_trip(text) from public, anon, authenticated;
revoke all on function public.banya_renew_invite(uuid) from public, anon, authenticated;
grant execute on function public.banya_list_trips() to authenticated;
grant execute on function public.banya_create_trip(uuid,text,text,date,date,text) to authenticated;
grant execute on function public.banya_edit_trip(uuid,text,text,date,date,text) to authenticated;
grant execute on function public.banya_set_status(uuid,text) to authenticated;
grant execute on function public.banya_join_trip(text) to authenticated;
grant execute on function public.banya_renew_invite(uuid) to authenticated;
commit;
