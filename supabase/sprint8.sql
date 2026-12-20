-- Sprint 8: additive migration after Sprint 7.
begin;
create table if not exists banya_private.meals (
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references banya_private.trips(id) on delete cascade,
 creator uuid not null,
 name text not null check(length(btrim(name)) between 1 and 120),
 slot text not null check(slot in ('breakfast','lunch','dinner','other')),
 kind text not null check(kind in ('cooking','restaurant','grill','individual','delivery')),
 location text not null default '' check(length(location)<=200),
 url text not null default '' check(length(url)<=2000),
 price numeric(12,2) check(price between 0 and 1000000000),
 currency text not null check(currency in ('HUF','EUR','USD','GBP','CHF','PLN','CZK','JPY','RON')),
 note text not null default '' check(length(note)<=2000),
 day date, meal_time time(0),
 ingredients jsonb not null default '[]',
 final boolean not null default false,
 participants jsonb not null default '[]',
 token uuid not null default gen_random_uuid(),
 created_at timestamptz not null default now(),
 unique(trip_id,id),
 foreign key(trip_id,creator) references banya_private.members(trip_id,user_id),
 check(meal_time is null or day is not null)
);
create table if not exists banya_private.meal_votes (
 trip_id uuid not null, meal_id uuid not null, user_id uuid not null,
 vote text not null check(vote in ('yes','maybe','no')),
 primary key(meal_id,user_id),
 foreign key(trip_id,meal_id) references banya_private.meals(trip_id,id) on delete cascade,
 foreign key(trip_id,user_id) references banya_private.members(trip_id,user_id)
);
create table if not exists banya_private.meal_tasks (
 trip_id uuid not null, meal_id uuid not null, user_id uuid not null,
 task text not null check(task in ('shopping','cooking','prep','washing','booking')),
 primary key(meal_id,user_id,task),
 foreign key(trip_id,meal_id) references banya_private.meals(trip_id,id) on delete cascade,
 foreign key(trip_id,user_id) references banya_private.members(trip_id,user_id)
);
create table if not exists banya_private.meal_preferences (
 trip_id uuid not null references banya_private.trips(id) on delete cascade,
 user_id uuid not null, tags jsonb not null default '[]',
 note text not null default '' check(length(note)<=1000),
 primary key(trip_id,user_id),
 foreign key(trip_id,user_id) references banya_private.members(trip_id,user_id)
);
create index if not exists meals_trip_idx on banya_private.meals(trip_id);
alter table banya_private.meals enable row level security;
alter table banya_private.meal_votes enable row level security;
alter table banya_private.meal_tasks enable row level security;
alter table banya_private.meal_preferences enable row level security;
revoke all on banya_private.meals,banya_private.meal_votes,banya_private.meal_tasks,banya_private.meal_preferences from public,anon,authenticated;

create or replace function public.banya_list_trips_v8() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(j.trip || jsonb_build_object('meals',jsonb_build_object(
 'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'self',m.user_id=auth.uid()) order by m.joined_at,m.user_id),'[]') from banya_private.members m where m.trip_id=t.id),
 'preferences',(select coalesce(jsonb_agg(jsonb_build_object('user',p.user_id,'tags',p.tags,'note',p.note) order by p.user_id),'[]') from banya_private.meal_preferences p where p.trip_id=t.id),
 'items',(select coalesce(jsonb_agg(jsonb_build_object(
 'id',a.id,'token',a.token,'editable',a.creator=auth.uid() or t.owner_id=auth.uid(),
 'name',a.name,'slot',a.slot,'kind',a.kind,'location',a.location,'url',a.url,'price',a.price,'currency',a.currency,'note',a.note,
 'date',a.day,'time',left(a.meal_time::text,5),'ingredients',a.ingredients,'final',a.final,'participants',a.participants,
 'tasks',(select coalesce(jsonb_agg(jsonb_build_object('user',k.user_id,'task',k.task) order by k.task,k.user_id),'[]') from banya_private.meal_tasks k where k.meal_id=a.id),
 'votes',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'self',m.user_id=auth.uid(),'vote',v.vote) order by m.joined_at,m.user_id),'[]') from banya_private.members m left join banya_private.meal_votes v on v.meal_id=a.id and v.user_id=m.user_id where m.trip_id=t.id)
 ) order by a.created_at,a.id),'[]') from banya_private.meals a where a.trip_id=t.id)
 )) order by j.ordinality),'[]')
 from jsonb_array_elements(public.banya_list_trips_v7()) with ordinality j(trip,ordinality)
 join banya_private.trips t on t.id=(j.trip->>'id')::uuid;
$$;

create or replace function public.banya_meal_action(p_id uuid,p_action text,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); t banya_private.trips%rowtype; a banya_private.meals%rowtype;
 people jsonb; ingredients_data jsonb; tags_data jsonb; diet_note text; d date; tm time; link text; entry jsonb;
begin
 if uid is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into t from banya_private.trips where id=p_id and status='active' for update;
 if not found or not exists(select 1 from banya_private.members where trip_id=p_id and user_id=uid) then raise exception 'NOT_ALLOWED'; end if;
 if p_action not in ('add','edit','finalize','plan','vote','join','leave','delete','reopen','task','untask','diet') or p_action is null then raise exception 'INVALID_MEAL'; end if;
 if p_action='diet' then
   tags_data:=p_data->'tags'; diet_note:=btrim(coalesce(p_data->>'note',''));
   if jsonb_typeof(tags_data) is distinct from 'array' or length(diet_note)>1000 then raise exception 'INVALID_MEAL'; end if;
   if jsonb_array_length(tags_data)>6 or exists(select 1 from jsonb_array_elements(tags_data) x where jsonb_typeof(x)<>'string' or (x#>>'{}') not in ('vegetarian','vegan','gluten','lactose','allergy','other')) then raise exception 'INVALID_MEAL'; end if;
   select coalesce(jsonb_agg(distinct x),'[]') into tags_data from jsonb_array_elements(tags_data) x;
   if tags_data='[]' and diet_note='' then delete from banya_private.meal_preferences where trip_id=p_id and user_id=uid;
   else insert into banya_private.meal_preferences(trip_id,user_id,tags,note) values(p_id,uid,tags_data,diet_note)
     on conflict(trip_id,user_id) do update set tags=excluded.tags,note=excluded.note;
   end if;
   return;
 end if;
 if p_action<>'add' then
   select * into a from banya_private.meals where trip_id=p_id and id=(p_data->>'id')::uuid;
   if not found then raise exception 'NOT_ALLOWED'; end if;
   if p_action not in ('vote','join','leave','task','untask') and a.token::text is distinct from p_data->>'token' then raise exception 'STALE_MEAL'; end if;
 end if;
 if p_action='delete' then
   if a.creator<>uid and t.owner_id<>uid then raise exception 'NOT_ALLOWED'; end if;
   delete from banya_private.meals where id=a.id; return;
 elsif p_action='vote' then
   if a.final then raise exception 'STALE_MEAL'; end if;
   insert into banya_private.meal_votes(trip_id,meal_id,user_id,vote) values(p_id,a.id,uid,p_data->>'vote') on conflict(meal_id,user_id) do update set vote=excluded.vote;
   update banya_private.meals set token=gen_random_uuid() where id=a.id; return;
 elsif p_action in ('join','leave') then
   if not a.final then raise exception 'STALE_MEAL'; end if;
   people:=a.participants-uid::text;
   if p_action='join' then people:=people||jsonb_build_array(uid); end if;
   update banya_private.meals set participants=people,token=gen_random_uuid() where id=a.id; return;
 elsif p_action in ('task','untask') then
   if not a.final then raise exception 'STALE_MEAL'; end if;
   if p_data->>'task' is null or p_data->>'task' not in ('shopping','cooking','prep','washing','booking') then raise exception 'INVALID_MEAL'; end if;
   if p_action='task' then
     insert into banya_private.meal_tasks(trip_id,meal_id,user_id,task) values(p_id,a.id,uid,p_data->>'task') on conflict do nothing;
   else delete from banya_private.meal_tasks where meal_id=a.id and user_id=uid and task=p_data->>'task';
   end if;
   return;
 elsif p_action='reopen' then
   if not a.final or t.owner_id<>uid then raise exception 'NOT_ALLOWED'; end if;
   delete from banya_private.meal_tasks where meal_id=a.id;
   update banya_private.meals set final=false,participants='[]',token=gen_random_uuid() where id=a.id; return;
 end if;
 if (p_action in ('edit','finalize') and a.final) or (p_action='plan' and not a.final) then raise exception 'STALE_MEAL'; end if;
 ingredients_data:=coalesce(p_data->'ingredients','[]');
 if jsonb_typeof(ingredients_data) is distinct from 'array' then raise exception 'INVALID_MEAL'; end if;
 if jsonb_array_length(ingredients_data)>40 then raise exception 'INVALID_MEAL'; end if;
 for entry in select value from jsonb_array_elements(ingredients_data) loop
   if jsonb_typeof(entry) is distinct from 'object' or jsonb_typeof(entry->'name') is distinct from 'string' or length(btrim(entry->>'name')) not between 1 and 120
   or jsonb_typeof(entry->'quantity') is distinct from 'number' or jsonb_typeof(entry->'unit') is distinct from 'string'
   or entry->>'unit' not in ('g','kg','ml','dl','l','db','csomag','adag','evőkanál','teáskanál') then raise exception 'INVALID_MEAL'; end if;
   if (entry->>'quantity')::numeric<=0 or (entry->>'quantity')::numeric>1000000 then raise exception 'INVALID_MEAL'; end if;
 end loop;
 select coalesce(jsonb_agg(jsonb_build_object('name',btrim(x->>'name'),'quantity',(x->>'quantity')::numeric,'unit',x->>'unit') order by ord),'[]') into ingredients_data from jsonb_array_elements(ingredients_data) with ordinality q(x,ord);
 link:=coalesce(p_data->>'url','');
 if link<>'' and link !~ '^https?://[^/@[:space:]]+([/?#]|$)' then raise exception 'INVALID_MEAL'; end if;
 d:=nullif(p_data->>'date','')::date; tm:=nullif(p_data->>'time','')::time;
 if tm is not null and d is null then raise exception 'INVALID_MEAL'; end if;
 people:='[]';
 if p_action='plan' then people:=a.participants;
 elsif p_action='finalize' then
   people:=p_data->'participants';
   if jsonb_typeof(people) is distinct from 'array' then raise exception 'INVALID_MEAL'; end if;
   if exists(select 1 from jsonb_array_elements(people) x where jsonb_typeof(x)<>'string' or not exists(select 1 from banya_private.members m where m.trip_id=p_id and m.user_id::text=(x#>>'{}'))) then raise exception 'INVALID_MEAL'; end if;
   select coalesce(jsonb_agg(distinct x),'[]') into people from jsonb_array_elements(people) x;
 end if;
 if p_action='add' then
   insert into banya_private.meals(trip_id,creator,name,slot,kind,location,url,price,currency,note,day,meal_time,ingredients)
   values(p_id,uid,btrim(p_data->>'name'),p_data->>'slot',p_data->>'kind',coalesce(p_data->>'location',''),link,(p_data->>'price')::numeric,p_data->>'currency',coalesce(p_data->>'note',''),d,tm,ingredients_data);
 else
   update banya_private.meals set name=btrim(p_data->>'name'),slot=p_data->>'slot',kind=p_data->>'kind',location=coalesce(p_data->>'location',''),url=link,price=(p_data->>'price')::numeric,currency=p_data->>'currency',note=coalesce(p_data->>'note',''),day=d,meal_time=tm,ingredients=ingredients_data,final=p_action in ('finalize','plan'),participants=people,token=gen_random_uuid() where id=a.id;
 end if;
end $$;
revoke all on function public.banya_list_trips_v8() from public,anon,authenticated;
revoke all on function public.banya_meal_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.banya_list_trips_v8() to authenticated;
grant execute on function public.banya_meal_action(uuid,text,jsonb) to authenticated;
commit;
