-- Sprint 6: additive migration, after Sprint 5.6.
begin;
create table if not exists banya_private.expenses (
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references banya_private.trips(id) on delete cascade,
 creator uuid not null, payer uuid not null,
 name text not null check(length(btrim(name)) between 1 and 120),
 category text not null check(category in ('stay','travel','food','shopping','activity','other')),
 currency text not null check(currency in ('HUF','EUR','USD','GBP','CHF','PLN','CZK','JPY','RON')),
 amount bigint not null check(amount between 1 and 100000000000),
 shares jsonb not null, created_at timestamptz not null default now(), token uuid not null default gen_random_uuid(),
 foreign key(trip_id,creator) references banya_private.members(trip_id,user_id),
 foreign key(trip_id,payer) references banya_private.members(trip_id,user_id)
);
create table if not exists banya_private.expense_transfers (
 id uuid primary key default gen_random_uuid(), trip_id uuid not null references banya_private.trips(id) on delete cascade,
 creator uuid not null, sender uuid not null, receiver uuid not null,
 currency text not null check(currency in ('HUF','EUR','USD','GBP','CHF','PLN','CZK','JPY','RON')),
 amount bigint not null check(amount between 1 and 100000000000), created_at timestamptz not null default now(),
 check(sender<>receiver),
 foreign key(trip_id,creator) references banya_private.members(trip_id,user_id),
 foreign key(trip_id,sender) references banya_private.members(trip_id,user_id),
 foreign key(trip_id,receiver) references banya_private.members(trip_id,user_id)
);
create index if not exists expenses_trip_idx on banya_private.expenses(trip_id);
create index if not exists expense_transfers_trip_idx on banya_private.expense_transfers(trip_id);
alter table banya_private.expenses enable row level security;
alter table banya_private.expense_transfers enable row level security;
revoke all on banya_private.expenses,banya_private.expense_transfers from public,anon,authenticated;

create or replace function public.banya_list_trips_v6() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(j.trip || jsonb_build_object('expenses',jsonb_build_object(
 'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'self',m.user_id=auth.uid()) order by m.joined_at,m.user_id),'[]') from banya_private.members m where m.trip_id=t.id),
 'items',(select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'name',e.name,'amount',e.amount,'currency',e.currency,'category',e.category,'payer',e.payer,'shares',e.shares,'token',e.token,'editable',e.creator=auth.uid() or t.owner_id=auth.uid()) order by e.created_at desc,e.id),'[]') from banya_private.expenses e where e.trip_id=t.id),
 'transfers',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'from',x.sender,'to',x.receiver,'amount',x.amount,'currency',x.currency,'editable',x.creator=auth.uid() or t.owner_id=auth.uid()) order by x.created_at desc,x.id),'[]') from banya_private.expense_transfers x where x.trip_id=t.id)
 )) order by j.ordinality),'[]')
 from jsonb_array_elements(public.banya_list_trips_v5()) with ordinality j(trip,ordinality)
 join banya_private.trips t on t.id=(j.trip->>'id')::uuid;
$$;
create or replace function banya_private.expense_balance(p_id uuid,p_person uuid,p_currency text)
returns numeric language sql stable set search_path='' as $$
 select coalesce((select sum(case when payer=p_person then amount else 0 end-coalesce((shares->>p_person::text)::bigint,0)) from banya_private.expenses where trip_id=p_id and currency=p_currency),0)
 +coalesce((select sum(case when sender=p_person then amount when receiver=p_person then -amount else 0 end) from banya_private.expense_transfers where trip_id=p_id and currency=p_currency),0);
$$;
revoke all on function banya_private.expense_balance(uuid,uuid,text) from public,anon,authenticated;
create or replace function public.banya_expense_action(p_id uuid,p_action text,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); t banya_private.trips%rowtype; e banya_private.expenses%rowtype;
 a bigint; c text; payer_id uuid; sender_id uuid; receiver_id uuid; s jsonb; total numeric;
begin
 if uid is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into t from banya_private.trips where id=p_id and status='active' for update;
 if not found or not exists(select 1 from banya_private.members where trip_id=p_id and user_id=uid) then raise exception 'NOT_ALLOWED'; end if;
 if p_action in ('edit','delete') then
   select * into e from banya_private.expenses where trip_id=p_id and id=(p_data->>'id')::uuid;
   if not found or (e.creator<>uid and t.owner_id<>uid) then raise exception 'NOT_ALLOWED'; end if;
   if e.token::text is distinct from p_data->>'token' then raise exception 'STALE_EXPENSE'; end if;
   if p_action='delete' then delete from banya_private.expenses where id=e.id; return; end if;
 elsif p_action='undo' then
   delete from banya_private.expense_transfers where trip_id=p_id and id=(p_data->>'id')::uuid and (creator=uid or t.owner_id=uid);
   if not found then raise exception 'NOT_ALLOWED'; end if;
   return;
 end if;
 if p_action not in ('add','edit','settle') then raise exception 'INVALID_ACTION'; end if;
 if coalesce(p_data->>'amount','') !~ '^[0-9]{1,12}$' then raise exception 'INVALID_EXPENSE'; end if;
 a:=(p_data->>'amount')::bigint; c:=p_data->>'currency';
 if a<1 or a>100000000000 or c is null or c not in ('HUF','EUR','USD','GBP','CHF','PLN','CZK','JPY','RON') then raise exception 'INVALID_EXPENSE'; end if;
 if p_action='settle' then
   sender_id:=(p_data->>'from')::uuid; receiver_id:=(p_data->>'to')::uuid;
   if sender_id is null or receiver_id is null or sender_id=receiver_id or not exists(select 1 from banya_private.members where trip_id=p_id and user_id=sender_id) or not exists(select 1 from banya_private.members where trip_id=p_id and user_id=receiver_id) then raise exception 'INVALID_EXPENSE'; end if;
   if a> -banya_private.expense_balance(p_id,sender_id,c) or a>banya_private.expense_balance(p_id,receiver_id,c) then raise exception 'STALE_EXPENSE'; end if;
   insert into banya_private.expense_transfers(trip_id,creator,sender,receiver,currency,amount) values(p_id,uid,sender_id,receiver_id,c,a);
   return;
 end if;
 payer_id:=(p_data->>'payer')::uuid; s:=p_data->'shares';
 if payer_id is null or not exists(select 1 from banya_private.members where trip_id=p_id and user_id=payer_id) or jsonb_typeof(s) is distinct from 'object' then raise exception 'INVALID_EXPENSE'; end if;
 if exists(select 1 from jsonb_each(s) x where jsonb_typeof(x.value)<>'number' or x.value::text !~ '^[0-9]{1,12}$' or not exists(select 1 from banya_private.members m where m.trip_id=p_id and m.user_id::text=x.key)) then raise exception 'INVALID_EXPENSE'; end if;
 if exists(select 1 from jsonb_each_text(s) x where x.value::bigint<1) then raise exception 'INVALID_EXPENSE'; end if;
 select sum(value::bigint) into total from jsonb_each_text(s);
 if total is distinct from a::numeric then raise exception 'INVALID_EXPENSE'; end if;
 if p_action='add' then
   insert into banya_private.expenses(trip_id,creator,payer,name,category,currency,amount,shares) values(p_id,uid,payer_id,btrim(p_data->>'name'),p_data->>'category',c,a,s);
 else
   update banya_private.expenses set payer=payer_id,name=btrim(p_data->>'name'),category=p_data->>'category',currency=c,amount=a,shares=s,token=gen_random_uuid() where id=e.id;
 end if;
end $$;
revoke all on function public.banya_list_trips_v6() from public,anon,authenticated;
revoke all on function public.banya_expense_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.banya_list_trips_v6() to authenticated;
grant execute on function public.banya_expense_action(uuid,text,jsonb) to authenticated;
commit;
