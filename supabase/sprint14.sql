-- Personal home. All rows derive from the caller's membership.
begin;
create or replace function public.banya_home_v14() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(j.trip || case when t.status='active' then
 jsonb_build_object('home',jsonb_build_object(
 'me',mine.display_name,'uid',mine.user_id,
 'dates',not exists(select from banya_private.final_dates f where f.trip_id=t.id)
 and exists(select from banya_private.date_proposals p where p.trip_id=t.id and not exists
 (select from banya_private.date_votes v where v.proposal_id=p.id and v.user_id=mine.user_id)),
 'stays',not exists(select from banya_private.final_stays f where f.trip_id=t.id)
 and exists(select from banya_private.stay_proposals p where p.trip_id=t.id and not exists
 (select from banya_private.stay_votes v where v.proposal_id=p.id and v.user_id=mine.user_id)),
 'activities',exists(select from banya_private.activities a where a.trip_id=t.id and not a.final and not exists
 (select from banya_private.activity_votes v where v.activity_id=a.id and v.user_id=mine.user_id)),
 'meals',exists(select from banya_private.meals m where m.trip_id=t.id and not m.final and not exists
 (select from banya_private.meal_votes v where v.meal_id=m.id and v.user_id=mine.user_id)),
 'tasks',(select jsonb_agg(jsonb_build_object('name',m.name,'task',k.task,'date',m.day) order by m.day,m.id,k.task)
 from banya_private.meals m join banya_private.meal_tasks k on k.meal_id=m.id
 where m.trip_id=t.id and m.final and k.user_id=mine.user_id),
 'shopping',exists(select from banya_private.shopping_items s where s.trip_id=t.id and not s.checked and s.assignee=mine.user_id)
 or exists(select from banya_private.shopping_meal_state s where s.trip_id=t.id and not s.checked and s.assignee=mine.user_id),
 'events',(select jsonb_agg(jsonb_build_object('name',a.name,'date',a.day,'time',left(a.starts::text,5),
 'location',a.location,'responsible',coalesce(a.responsible=mine.user_id,false)) order by a.day,a.starts,a.id)
 from banya_private.activities a where a.trip_id=t.id and a.final
 and (a.participants ? mine.user_id::text or a.responsible=mine.user_id)),
 'booking',exists(select from banya_private.final_stays f where f.trip_id=t.id and f.responsible=mine.user_id and f.booking_status='pending'),
 'balances',(select jsonb_agg(jsonb_build_object('currency',b.currency,'id',b.person,'name',m.display_name,'amount',b.total)
 order by b.currency,b.person) from (
 select currency,person,sum(amount) total from (
 select currency,payer person,amount from banya_private.expenses where trip_id=t.id
 union all select e.currency,s.key::uuid,-s.value::bigint from banya_private.expenses e
 cross join lateral jsonb_each_text(e.shares) s where e.trip_id=t.id
 union all select currency,sender,amount from banya_private.expense_transfers where trip_id=t.id
 union all select currency,receiver,-amount from banya_private.expense_transfers where trip_id=t.id
 ) parts group by currency,person having sum(amount)<>0
 ) b join banya_private.members m on m.trip_id=t.id and m.user_id=b.person)
 )) else '{}'::jsonb end order by j.ordinality),'[]'::jsonb)
 from jsonb_array_elements(public.banya_view_v13()) with ordinality j(trip,ordinality)
 join banya_private.trips t on t.id=(j.trip->>'id')::uuid
 join banya_private.members mine on mine.trip_id=t.id and mine.user_id=auth.uid();
$$;
revoke all on function public.banya_home_v14() from public,anon,authenticated;
grant execute on function public.banya_home_v14() to authenticated;
notify pgrst,'reload schema';
commit;
