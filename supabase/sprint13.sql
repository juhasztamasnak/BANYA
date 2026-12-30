-- B02. Apply after sprint12.sql. Existing RPCs stay available to installed clients.
begin;
create or replace function public.banya_view_v13(p_id uuid default null,p_tab text default 'list')
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(
   jsonb_build_object('id',t.id,'name',t.name,'destination',t.destination,
     'startDate',t.start_date,'endDate',t.end_date,'theme',t.theme,
     'status',t.status,'createdAt',t.created_at,
     'role',case when t.owner_id=auth.uid() then 'owner' else 'member' end)
   || case when p_tab in ('overview','stays') then jsonb_build_object(
     'members',(select coalesce(jsonb_agg(jsonb_build_object(
       'name',m.display_name,'role',case when m.user_id=t.owner_id then 'owner' else 'member' end,
       'self',m.user_id=auth.uid()) order by m.joined_at,m.user_id),'[]'::jsonb)
       from banya_private.members m where m.trip_id=t.id)) else '{}'::jsonb end
   || case p_tab
   when 'overview' then jsonb_build_object(
     'inviteCode',case when t.owner_id=auth.uid() then t.invite_code end,
     'inviteExpires',case when t.owner_id=auth.uid() then t.invite_expires end,
     'stays',(select jsonb_build_object('proposals',jsonb_build_array(jsonb_build_object('id',p.id,'name',p.name)),
       'final',jsonb_build_object('proposalId',p.id,'status',sf.booking_status))
       from banya_private.final_stays sf join banya_private.stay_proposals p
       on p.trip_id=sf.trip_id and p.id=sf.proposal_id where sf.trip_id=t.id))
   when 'schedule' then jsonb_build_object('schedule',jsonb_build_object(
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
    'final',case when df.token is not null then jsonb_build_object('proposalId',df.proposal_id,'token',df.token) end,
    'attendance',(select coalesce(jsonb_agg(jsonb_build_object('name',m.display_name,'self',m.user_id=auth.uid(),'answer',a.answer)
      order by m.joined_at,m.user_id),'[]'::jsonb) from banya_private.members m
      left join banya_private.attendance a on a.trip_id=m.trip_id and a.user_id=m.user_id where m.trip_id=t.id)
  ))
   when 'stays' then jsonb_build_object('stays',jsonb_build_object(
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
 ))
   || jsonb_build_object('schedule',jsonb_build_object('final',df.token is not null,
     'attendance',(select coalesce(jsonb_agg(jsonb_build_object('answer',a.answer)),'[]')
       from banya_private.attendance a where a.trip_id=t.id and a.token=df.token)))
   when 'expenses' then jsonb_build_object('expenses',jsonb_build_object(
 'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'self',m.user_id=auth.uid()) order by m.joined_at,m.user_id),'[]') from banya_private.members m where m.trip_id=t.id),
 'items',(select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'name',e.name,'amount',e.amount,'currency',e.currency,'category',e.category,'payer',e.payer,'shares',e.shares,'token',e.token,'editable',e.creator=auth.uid() or t.owner_id=auth.uid()) order by e.created_at desc,e.id),'[]') from banya_private.expenses e where e.trip_id=t.id),
 'transfers',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'from',x.sender,'to',x.receiver,'amount',x.amount,'currency',x.currency,'editable',x.creator=auth.uid() or t.owner_id=auth.uid()) order by x.created_at desc,x.id),'[]') from banya_private.expense_transfers x where x.trip_id=t.id)
 ))
   when 'activities' then jsonb_build_object('activities',jsonb_build_object(
 'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'self',m.user_id=auth.uid()) order by m.joined_at,m.user_id),'[]') from banya_private.members m where m.trip_id=t.id),
 'items',(select coalesce(jsonb_agg(jsonb_build_object(
 'id',a.id,'token',a.token,'editable',a.creator=auth.uid() or t.owner_id=auth.uid(),
 'name',a.name,'category',a.category,'location',a.location,'url',a.url,'price',a.price,'currency',a.currency,'duration',a.duration,'images',a.images,'note',a.note,
 'date',a.day,'start',left(a.starts::text,5),'end',left(a.ends::text,5),'final',a.final,'participants',a.participants,'booking',a.booking,'responsible',a.responsible,
 'votes',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'self',m.user_id=auth.uid(),'vote',v.vote) order by m.joined_at,m.user_id),'[]') from banya_private.members m left join banya_private.activity_votes v on v.activity_id=a.id and v.user_id=m.user_id where m.trip_id=t.id)
 ) order by a.created_at,a.id),'[]') from banya_private.activities a where a.trip_id=t.id)
 ))
   when 'meals' then jsonb_build_object('meals',jsonb_build_object(
 'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'self',m.user_id=auth.uid()) order by m.joined_at,m.user_id),'[]') from banya_private.members m where m.trip_id=t.id),
 'preferences',(select coalesce(jsonb_agg(jsonb_build_object('user',p.user_id,'tags',p.tags,'note',p.note) order by p.user_id),'[]') from banya_private.meal_preferences p where p.trip_id=t.id),
 'items',(select coalesce(jsonb_agg(jsonb_build_object(
 'id',a.id,'token',a.token,'editable',a.creator=auth.uid() or t.owner_id=auth.uid(),
 'name',a.name,'slot',a.slot,'kind',a.kind,'location',a.location,'url',a.url,'price',a.price,'currency',a.currency,'note',a.note,
 'date',a.day,'time',left(a.meal_time::text,5),'ingredients',a.ingredients,'final',a.final,'participants',a.participants,
 'tasks',(select coalesce(jsonb_agg(jsonb_build_object('user',k.user_id,'task',k.task) order by k.task,k.user_id),'[]') from banya_private.meal_tasks k where k.meal_id=a.id),
 'votes',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'self',m.user_id=auth.uid(),'vote',v.vote) order by m.joined_at,m.user_id),'[]') from banya_private.members m left join banya_private.meal_votes v on v.meal_id=a.id and v.user_id=m.user_id where m.trip_id=t.id)
 ) order by a.created_at,a.id),'[]') from banya_private.meals a where a.trip_id=t.id)
 ))
   when 'shopping' then jsonb_build_object('shopping',jsonb_build_object(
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
 'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'self',m.user_id=auth.uid()) order by m.joined_at,m.user_id),'[]') from banya_private.members m where m.trip_id=t.id)
 ))
   when 'photos' then jsonb_build_object('photos',jsonb_build_object(
   'thumbnails',true,'uploadPrefix',t.id::text||'/'||auth.uid()::text,
   'items',(select coalesce(jsonb_agg(jsonb_build_object(
     'path',o.name,'hasThumbnail',exists(
       select 1 from storage.objects thumb where thumb.bucket_id=o.bucket_id
         and thumb.name=left(o.name,-4)||'.thumb.jpg'
     ),'createdAt',o.created_at,'author',m.display_name,
     'canDelete',t.status='active' and (split_part(o.name,'/',2)=auth.uid()::text or t.owner_id=auth.uid())
   ) order by o.created_at desc,o.name),'[]'::jsonb)
   from storage.objects o
   left join banya_private.members m on m.trip_id=t.id and m.user_id::text=split_part(o.name,'/',2)
   where o.bucket_id='banya-photos' and split_part(o.name,'/',1)=t.id::text
     and public.banya_photo_access(o.name,'read'))
 ))
   else '{}'::jsonb end order by t.created_at desc,t.id),'[]'::jsonb)
 from banya_private.trips t
 join banya_private.members mine on mine.trip_id=t.id and mine.user_id=auth.uid()
 left join banya_private.final_dates df on df.trip_id=t.id and p_tab in ('schedule','stays')
 left join banya_private.final_stays f on f.trip_id=t.id and p_tab='stays'
 where (p_id is null and p_tab='list') or
       (t.id=p_id and p_tab in ('overview','schedule','stays','expenses','activities','meals','shopping','photos'));
$$;
revoke all on function public.banya_view_v13(uuid,text) from public,anon,authenticated;
grant execute on function public.banya_view_v13(uuid,text) to authenticated;

-- Only an invalidation marker leaves the private schema. No trip content in events.
create table if not exists public.banya_section_changes(
 trip_id uuid not null references banya_private.trips(id) on delete cascade,
 section text not null, stamp uuid not null default gen_random_uuid(),
 primary key(trip_id,section)
);
alter table public.banya_section_changes enable row level security;
revoke all on public.banya_section_changes from public,anon,authenticated;
grant select on public.banya_section_changes to authenticated;
create or replace function public.banya_can_watch(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from banya_private.members where trip_id=p_id and user_id=auth.uid());
$$;
revoke all on function public.banya_can_watch(uuid) from public,anon,authenticated;
grant execute on function public.banya_can_watch(uuid) to authenticated;
drop policy if exists banya_watch on public.banya_section_changes;
create policy banya_watch on public.banya_section_changes for select to authenticated
using (public.banya_can_watch(trip_id));

create or replace function banya_private.signal_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare tid uuid;
begin
 if tg_table_name='trips' then tid:=new.id;
 elsif tg_op='DELETE' then tid:=old.trip_id;
 else tid:=new.trip_id; end if;
 insert into public.banya_section_changes(trip_id,section)
 select tid,tg_argv[0] where exists(select 1 from banya_private.trips where id=tid)
 on conflict(trip_id,section) do update set stamp=gen_random_uuid();
 return null;
end $$;
revoke all on function banya_private.signal_change() from public,anon,authenticated;
drop trigger if exists signal_change on banya_private.trips;
create trigger signal_change after update on banya_private.trips
 for each row execute function banya_private.signal_change('all');
drop trigger if exists signal_change on banya_private.members;
create trigger signal_change after insert or update or delete on banya_private.members
 for each row execute function banya_private.signal_change('all');
drop trigger if exists signal_change on banya_private.date_proposals;
create trigger signal_change after insert or update or delete on banya_private.date_proposals
 for each row execute function banya_private.signal_change('schedule');
drop trigger if exists signal_change on banya_private.date_votes;
create trigger signal_change after insert or update or delete on banya_private.date_votes
 for each row execute function banya_private.signal_change('schedule');
drop trigger if exists signal_change on banya_private.duration_votes;
create trigger signal_change after insert or update or delete on banya_private.duration_votes
 for each row execute function banya_private.signal_change('schedule');
drop trigger if exists signal_change on banya_private.final_dates;
create trigger signal_change after insert or update or delete on banya_private.final_dates
 for each row execute function banya_private.signal_change('schedule');
drop trigger if exists signal_change on banya_private.attendance;
create trigger signal_change after insert or update or delete on banya_private.attendance
 for each row execute function banya_private.signal_change('schedule');
drop trigger if exists signal_change on banya_private.stay_proposals;
create trigger signal_change after insert or update or delete on banya_private.stay_proposals
 for each row execute function banya_private.signal_change('stays');
drop trigger if exists signal_change on banya_private.stay_votes;
create trigger signal_change after insert or update or delete on banya_private.stay_votes
 for each row execute function banya_private.signal_change('stays');
drop trigger if exists signal_change on banya_private.final_stays;
create trigger signal_change after insert or update or delete on banya_private.final_stays
 for each row execute function banya_private.signal_change('stays');
drop trigger if exists signal_change on banya_private.expenses;
create trigger signal_change after insert or update or delete on banya_private.expenses
 for each row execute function banya_private.signal_change('expenses');
drop trigger if exists signal_change on banya_private.expense_transfers;
create trigger signal_change after insert or update or delete on banya_private.expense_transfers
 for each row execute function banya_private.signal_change('expenses');
drop trigger if exists signal_change on banya_private.activities;
create trigger signal_change after insert or update or delete on banya_private.activities
 for each row execute function banya_private.signal_change('activities');
drop trigger if exists signal_change on banya_private.activity_votes;
create trigger signal_change after insert or update or delete on banya_private.activity_votes
 for each row execute function banya_private.signal_change('activities');
drop trigger if exists signal_change on banya_private.meals;
create trigger signal_change after insert or update or delete on banya_private.meals
 for each row execute function banya_private.signal_change('meals');
drop trigger if exists signal_change on banya_private.meal_votes;
create trigger signal_change after insert or update or delete on banya_private.meal_votes
 for each row execute function banya_private.signal_change('meals');
drop trigger if exists signal_change on banya_private.meal_tasks;
create trigger signal_change after insert or update or delete on banya_private.meal_tasks
 for each row execute function banya_private.signal_change('meals');
drop trigger if exists signal_change on banya_private.meal_preferences;
create trigger signal_change after insert or update or delete on banya_private.meal_preferences
 for each row execute function banya_private.signal_change('meals');
drop trigger if exists signal_change on banya_private.shopping_items;
create trigger signal_change after insert or update or delete on banya_private.shopping_items
 for each row execute function banya_private.signal_change('shopping');
drop trigger if exists signal_change on banya_private.shopping_meal_state;
create trigger signal_change after insert or update or delete on banya_private.shopping_meal_state
 for each row execute function banya_private.signal_change('shopping');

-- Skip publication in plain PostgreSQL and on a second installation.
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables)
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'
 and schemaname='public' and tablename='banya_section_changes') then
   alter publication supabase_realtime add table public.banya_section_changes;
 end if;
end $$;
notify pgrst,'reload schema';
commit;
