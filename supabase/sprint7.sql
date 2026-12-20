-- Sprint 7: additive migration after Sprint 6.
begin;
create table if not exists banya_private.activities (
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references banya_private.trips(id) on delete cascade,
 creator uuid not null,
 name text not null check(length(btrim(name)) between 1 and 120),
 category text not null check(category in ('hike','beach','food','culture','sport','other')),
 location text not null default '' check(length(location)<=200),
 url text not null default '' check(length(url)<=2000),
 price numeric(12,2) check(price between 0 and 1000000000),
 currency text not null check(currency in ('HUF','EUR','USD','GBP','CHF','PLN','CZK','JPY','RON')),
 duration integer check(duration between 1 and 1440),
 images jsonb not null default '[]',
 note text not null default '' check(length(note)<=2000),
 day date, starts time(0), ends time(0),
 final boolean not null default false,
 participants jsonb not null default '[]',
 booking text not null default 'none' check(booking in ('none','pending','booked')),
 responsible uuid,
 token uuid not null default gen_random_uuid(),
 created_at timestamptz not null default now(),
 unique(trip_id,id),
 foreign key(trip_id,creator) references banya_private.members(trip_id,user_id),
 foreign key(trip_id,responsible) references banya_private.members(trip_id,user_id),
 check((starts is null and ends is null) or (day is not null and starts is not null and ends is not null and starts<ends))
);
create table if not exists banya_private.activity_votes (
 trip_id uuid not null, activity_id uuid not null, user_id uuid not null,
 vote text not null check(vote in ('yes','maybe','no')),
 primary key(activity_id,user_id),
 foreign key(trip_id,activity_id) references banya_private.activities(trip_id,id) on delete cascade,
 foreign key(trip_id,user_id) references banya_private.members(trip_id,user_id)
);
create index if not exists activities_trip_idx on banya_private.activities(trip_id);
alter table banya_private.activities enable row level security;
alter table banya_private.activity_votes enable row level security;
revoke all on banya_private.activities,banya_private.activity_votes from public,anon,authenticated;

create or replace function public.banya_list_trips_v7() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(j.trip || jsonb_build_object('activities',jsonb_build_object(
 'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'self',m.user_id=auth.uid()) order by m.joined_at,m.user_id),'[]') from banya_private.members m where m.trip_id=t.id),
 'items',(select coalesce(jsonb_agg(jsonb_build_object(
 'id',a.id,'token',a.token,'editable',a.creator=auth.uid() or t.owner_id=auth.uid(),
 'name',a.name,'category',a.category,'location',a.location,'url',a.url,'price',a.price,'currency',a.currency,'duration',a.duration,'images',a.images,'note',a.note,
 'date',a.day,'start',left(a.starts::text,5),'end',left(a.ends::text,5),'final',a.final,'participants',a.participants,'booking',a.booking,'responsible',a.responsible,
 'votes',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'self',m.user_id=auth.uid(),'vote',v.vote) order by m.joined_at,m.user_id),'[]') from banya_private.members m left join banya_private.activity_votes v on v.activity_id=a.id and v.user_id=m.user_id where m.trip_id=t.id)
 ) order by a.created_at,a.id),'[]') from banya_private.activities a where a.trip_id=t.id)
 )) order by j.ordinality),'[]')
 from jsonb_array_elements(public.banya_list_trips_v6()) with ordinality j(trip,ordinality)
 join banya_private.trips t on t.id=(j.trip->>'id')::uuid;
$$;

create or replace function public.banya_activity_action(p_id uuid,p_action text,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); t banya_private.trips%rowtype; a banya_private.activities%rowtype;
 imgs jsonb; people jsonb; responsible_id uuid; d date; s time; e time; b text; link text;
begin
 if uid is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into t from banya_private.trips where id=p_id and status='active' for update;
 if not found or not exists(select 1 from banya_private.members where trip_id=p_id and user_id=uid) then raise exception 'NOT_ALLOWED'; end if;
 if p_action not in ('add','edit','finalize','plan','vote','join','leave','delete','reopen') or p_action is null then raise exception 'INVALID_ACTIVITY'; end if;
 if p_action<>'add' then
   select * into a from banya_private.activities where trip_id=p_id and id=(p_data->>'id')::uuid;
   if not found then raise exception 'NOT_ALLOWED'; end if;
   if p_action not in ('vote','join','leave') and a.token::text is distinct from p_data->>'token' then raise exception 'STALE_ACTIVITY'; end if;
 end if;
 if p_action='delete' then
   if a.creator<>uid and t.owner_id<>uid then raise exception 'NOT_ALLOWED'; end if;
   delete from banya_private.activities where id=a.id; return;
 elsif p_action='vote' then
   if a.final then raise exception 'STALE_ACTIVITY'; end if;
   insert into banya_private.activity_votes(trip_id,activity_id,user_id,vote) values(p_id,a.id,uid,p_data->>'vote') on conflict(activity_id,user_id) do update set vote=excluded.vote;
   update banya_private.activities set token=gen_random_uuid() where id=a.id; return;
 elsif p_action in ('join','leave') then
   if not a.final then raise exception 'STALE_ACTIVITY'; end if;
   people:=a.participants-uid::text;
   if p_action='join' then people:=people||jsonb_build_array(uid); end if;
   update banya_private.activities set participants=people,token=gen_random_uuid() where id=a.id; return;
 elsif p_action='reopen' then
   if not a.final or t.owner_id<>uid then raise exception 'NOT_ALLOWED'; end if;
   update banya_private.activities set final=false,participants='[]',booking='none',responsible=null,token=gen_random_uuid() where id=a.id; return;
 end if;
 if (p_action in ('edit','finalize') and a.final) or (p_action='plan' and not a.final) then raise exception 'STALE_ACTIVITY'; end if;
 imgs:=coalesce(p_data->'images','[]');
 if jsonb_typeof(imgs) is distinct from 'array' then raise exception 'INVALID_ACTIVITY'; end if;
 if jsonb_array_length(imgs)>6 or exists(select 1 from jsonb_array_elements(imgs) i where jsonb_typeof(i)<>'string' or length(i#>>'{}')>2000 or (i#>>'{}') !~ '^https://[^/@[:space:]]+([/?#]|$)') then raise exception 'INVALID_ACTIVITY'; end if;
 link:=coalesce(p_data->>'url','');
 if link<>'' and link !~ '^https?://[^/@[:space:]]+([/?#]|$)' then raise exception 'INVALID_ACTIVITY'; end if;
 d:=nullif(p_data->>'date','')::date; s:=nullif(p_data->>'start','')::time; e:=nullif(p_data->>'end','')::time;
 if (s is not null or e is not null) and (d is null or s is null or e is null or s>=e) then raise exception 'INVALID_ACTIVITY'; end if;
 people:='[]'; b:='none'; responsible_id:=null;
 if p_action in ('finalize','plan') then
   b:=p_data->>'booking'; responsible_id:=nullif(p_data->>'responsible','')::uuid;
   if responsible_id is not null and not exists(select 1 from banya_private.members where trip_id=p_id and user_id=responsible_id) then raise exception 'INVALID_ACTIVITY'; end if;
   if p_action='plan' then people:=a.participants;
   else
     people:=p_data->'participants';
     if jsonb_typeof(people) is distinct from 'array' then raise exception 'INVALID_ACTIVITY'; end if;
     if exists(select 1 from jsonb_array_elements(people) x where jsonb_typeof(x)<>'string' or not exists(select 1 from banya_private.members m where m.trip_id=p_id and m.user_id::text=(x#>>'{}'))) then raise exception 'INVALID_ACTIVITY'; end if;
     select coalesce(jsonb_agg(distinct x),'[]') into people from jsonb_array_elements(people) x;
   end if;
 end if;
 if p_action='add' then
   insert into banya_private.activities(trip_id,creator,name,category,location,url,price,currency,duration,images,note,day,starts,ends)
   values(p_id,uid,btrim(p_data->>'name'),p_data->>'category',coalesce(p_data->>'location',''),link,(p_data->>'price')::numeric,p_data->>'currency',(p_data->>'duration')::integer,imgs,coalesce(p_data->>'note',''),d,s,e);
 else
   update banya_private.activities set name=btrim(p_data->>'name'),category=p_data->>'category',location=coalesce(p_data->>'location',''),url=link,price=(p_data->>'price')::numeric,currency=p_data->>'currency',duration=(p_data->>'duration')::integer,images=imgs,note=coalesce(p_data->>'note',''),day=d,starts=s,ends=e,final=p_action in ('finalize','plan'),participants=people,booking=b,responsible=responsible_id,token=gen_random_uuid() where id=a.id;
 end if;
end $$;
revoke all on function public.banya_list_trips_v7() from public,anon,authenticated;
revoke all on function public.banya_activity_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.banya_list_trips_v7() to authenticated;
grant execute on function public.banya_activity_action(uuid,text,jsonb) to authenticated;
commit;
