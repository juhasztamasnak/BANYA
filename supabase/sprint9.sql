-- Sprint 9: shared shopping list; additive migration after Sprint 8.
begin;
create table if not exists banya_private.shopping_items (
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references banya_private.trips(id) on delete cascade,
 name text not null check(length(btrim(name)) between 1 and 120),
 quantity numeric(12,3) not null check(quantity between 0.001 and 1000000),
 unit text not null check(unit in ('g','kg','ml','dl','l','db','csomag','adag','evőkanál','teáskanál')),
 category text not null check(category in ('food','drink','household','other')),
 note text not null default '' check(length(note)<=500),
 assignee uuid,
 checked boolean not null default false,
 token uuid not null default gen_random_uuid(),
 foreign key(trip_id,assignee) references banya_private.members(trip_id,user_id)
);
create index if not exists shopping_items_trip_idx on banya_private.shopping_items(trip_id);
create table if not exists banya_private.shopping_meal_state (
 trip_id uuid not null references banya_private.trips(id) on delete cascade,
 item_key text not null,
 version text not null,
 assignee uuid,
 checked boolean not null default false,
 primary key(trip_id,item_key),
 foreign key(trip_id,assignee) references banya_private.members(trip_id,user_id)
);
alter table banya_private.shopping_items enable row level security;
alter table banya_private.shopping_meal_state enable row level security;
revoke all on banya_private.shopping_items,banya_private.shopping_meal_state from public,anon,authenticated;

-- Same trimmed name (case-insensitive) and unit; quantities are total, not per person.
create or replace function banya_private.shopping_requirements(p_trip uuid)
returns table(item_key text,name text,unit text,quantity numeric,sources jsonb,version text)
language sql stable set search_path='' as $$
 with ingredients as (
   select a.id,a.name as meal_name,lower(btrim(i->>'name')) as normalized,btrim(i->>'name') as label,
     i->>'unit' as u,(i->>'quantity')::numeric as qty
   from banya_private.meals a cross join lateral jsonb_array_elements(a.ingredients) i
   where a.trip_id=p_trip and a.final
 ), per_meal as (
   select id,meal_name,normalized,u,min(label) as label,sum(qty) as qty
   from ingredients group by id,meal_name,normalized,u
 )
 select md5(jsonb_build_array(normalized,u)::text),min(label),u,sum(qty),
   jsonb_agg(meal_name order by meal_name,id),
   md5(jsonb_agg(jsonb_build_array(id,trim_scale(qty)) order by id)::text)
 from per_meal group by normalized,u;
$$;
revoke all on function banya_private.shopping_requirements(uuid) from public,anon,authenticated;

-- Clear obsolete checkmarks, even if a removed ingredient is later added again.
create or replace function banya_private.shopping_meal_changed() returns trigger
language plpgsql security definer set search_path='' as $$
declare tid uuid;
begin
 if tg_op='UPDATE' and old.final=new.final and old.ingredients=new.ingredients then return new; end if;
 if tg_op='DELETE' then tid:=old.trip_id; else tid:=new.trip_id; end if;
 delete from banya_private.shopping_meal_state s where s.trip_id=tid
   and not exists(select 1 from banya_private.shopping_requirements(tid) r where r.item_key=s.item_key);
 update banya_private.shopping_meal_state s set checked=false,version=r.version
   from banya_private.shopping_requirements(tid) r
   where s.trip_id=tid and s.item_key=r.item_key and s.version<>r.version;
 return null;
end $$;
revoke all on function banya_private.shopping_meal_changed() from public,anon,authenticated;
drop trigger if exists shopping_meal_changed on banya_private.meals;
create trigger shopping_meal_changed after insert or update or delete on banya_private.meals
for each row execute function banya_private.shopping_meal_changed();

create or replace function public.banya_list_trips_v9() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(j.trip || jsonb_build_object('shopping',jsonb_build_object(
 'items',(select coalesce(jsonb_agg(q.item order by q.item->>'name',q.item->>'id'),'[]') from (
   select jsonb_build_object('id',s.id,'token',s.token,'source','manual','name',s.name,'quantity',s.quantity,
     'unit',s.unit,'category',s.category,'note',s.note,'assignee',s.assignee,'checked',s.checked) item
   from banya_private.shopping_items s where s.trip_id=t.id
   union all
   select jsonb_build_object('id',r.item_key,'token',r.version,'source','meal','name',r.name,'quantity',r.quantity,
     'unit',r.unit,'category','food','sources',r.sources,'assignee',s.assignee,'checked',coalesce(s.checked and s.version=r.version,false))
   from banya_private.shopping_requirements(t.id) r
   left join banya_private.shopping_meal_state s on s.trip_id=t.id and s.item_key=r.item_key
 ) q),
 'members',j.trip->'meals'->'members'
 )) order by j.ordinality),'[]')
 from jsonb_array_elements(public.banya_list_trips_v8()) with ordinality j(trip,ordinality)
 join banya_private.trips t on t.id=(j.trip->>'id')::uuid;
$$;

create or replace function public.banya_shopping_action(p_id uuid,p_action text,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); s banya_private.shopping_items%rowtype; r record; assigned uuid; qty numeric; item_name text;
begin
 if uid is null then raise exception 'AUTH_REQUIRED'; end if;
 perform 1 from banya_private.trips where id=p_id and status='active' for update;
 if not found or not exists(select 1 from banya_private.members where trip_id=p_id and user_id=uid) then raise exception 'NOT_ALLOWED'; end if;
 if p_action is null or p_action not in ('add','edit','delete','check','assign') then raise exception 'INVALID_SHOPPING'; end if;
 if p_action='assign' then
   assigned:=nullif(p_data->>'assignee','')::uuid;
   if assigned is not null and not exists(select 1 from banya_private.members where trip_id=p_id and user_id=assigned) then raise exception 'INVALID_SHOPPING'; end if;
 end if;
 if p_action='check' and jsonb_typeof(p_data->'checked') is distinct from 'boolean' then raise exception 'INVALID_SHOPPING'; end if;
 if p_data->>'source'='meal' then
   if p_action not in ('check','assign') then raise exception 'NOT_ALLOWED'; end if;
   select * into r from banya_private.shopping_requirements(p_id) where item_key=p_data->>'id';
   if not found or r.version is distinct from p_data->>'token' then raise exception 'STALE_SHOPPING'; end if;
   insert into banya_private.shopping_meal_state(trip_id,item_key,version,assignee,checked)
   values(p_id,r.item_key,r.version,assigned,case when p_action='check' then (p_data->>'checked')::boolean else false end)
   on conflict(trip_id,item_key) do update set
     version=excluded.version,
     checked=case when p_action='check' then excluded.checked when shopping_meal_state.version=excluded.version then shopping_meal_state.checked else false end,
     assignee=case when p_action='assign' then excluded.assignee else shopping_meal_state.assignee end;
   return;
 end if;
 if p_data->>'source' is distinct from 'manual' then raise exception 'INVALID_SHOPPING'; end if;
 if p_action<>'add' then
   select * into s from banya_private.shopping_items where trip_id=p_id and id=(p_data->>'id')::uuid;
   if not found or s.token::text is distinct from p_data->>'token' then raise exception 'STALE_SHOPPING'; end if;
 end if;
 if p_action='delete' then delete from banya_private.shopping_items where id=s.id; return;
 elsif p_action='check' then update banya_private.shopping_items set checked=(p_data->>'checked')::boolean,token=gen_random_uuid() where id=s.id; return;
 elsif p_action='assign' then update banya_private.shopping_items set assignee=assigned,token=gen_random_uuid() where id=s.id; return;
 end if;
 item_name:=btrim(p_data->>'name');
 if item_name is null or length(item_name) not between 1 and 120 or jsonb_typeof(p_data->'quantity') is distinct from 'number' then raise exception 'INVALID_SHOPPING'; end if;
 qty:=(p_data->>'quantity')::numeric;
 if qty not between 0.001 and 1000000 or qty<>round(qty,3)
 or coalesce(p_data->>'unit','') not in ('g','kg','ml','dl','l','db','csomag','adag','evőkanál','teáskanál')
 or coalesce(p_data->>'category','') not in ('food','drink','household','other')
 or length(coalesce(p_data->>'note',''))>500 then raise exception 'INVALID_SHOPPING'; end if;
 if p_action='add' then
   insert into banya_private.shopping_items(trip_id,name,quantity,unit,category,note) values(p_id,item_name,qty,p_data->>'unit',p_data->>'category',coalesce(p_data->>'note',''));
 else
   update banya_private.shopping_items set name=item_name,quantity=qty,unit=p_data->>'unit',category=p_data->>'category',note=coalesce(p_data->>'note',''),
     checked=case when s.name=item_name and s.quantity=qty and s.unit=p_data->>'unit' then s.checked else false end,token=gen_random_uuid() where id=s.id;
 end if;
end $$;
revoke all on function public.banya_list_trips_v9() from public,anon,authenticated;
revoke all on function public.banya_shopping_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.banya_list_trips_v9() to authenticated;
grant execute on function public.banya_shopping_action(uuid,text,jsonb) to authenticated;
commit;
