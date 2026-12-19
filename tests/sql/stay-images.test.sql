-- Disposable CI database only.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"user_metadata":{"display_name":"Owner"}}',true);
select public.banya_create_trip('10000000-0000-0000-0000-000000000007','Trip','',null,null,'coast');
select public.banya_stay_action('10000000-0000-0000-0000-000000000007','propose','{"name":"Old photo","currency":"HUF","imageUrl":"https://example.com/old.jpg"}');
select public.banya_stay_action_v53('10000000-0000-0000-0000-000000000007','propose','{"name":"New photos","currency":"HUF","imageUrl":"https://example.com/a.jpg","extraImageUrls":["https://example.com/b.jpg","https://example.com/c.jpg"]}');
do $$ declare j jsonb:=public.banya_list_trips_v5()->0->'stays'->'proposals'; begin
 if not exists(select 1 from jsonb_array_elements(j) p where p->>'name'='Old photo' and p->'imageUrls'='["https://example.com/old.jpg"]'::jsonb) then raise exception 'Legacy photo lost'; end if;
 if not exists(select 1 from jsonb_array_elements(j) p where p->>'name'='New photos' and p->'imageUrls'='["https://example.com/a.jpg","https://example.com/b.jpg","https://example.com/c.jpg"]'::jsonb) then raise exception 'Multiple photos missing'; end if;
end $$;
select set_config('banya.test.stay',(select p->>'id' from jsonb_array_elements(public.banya_list_trips_v5()->0->'stays'->'proposals') p where p->>'name'='New photos'),true);
select public.banya_edit_stay_v53('10000000-0000-0000-0000-000000000007',jsonb_build_object('proposalId',current_setting('banya.test.stay'),'name','Changed photos','currency','HUF','imageUrl','https://example.com/d.jpg','extraImageUrls',jsonb_build_array('https://example.com/e.jpg')));
do $$ declare j jsonb:=public.banya_list_trips_v5()->0->'stays'->'proposals'; begin
 if not exists(select 1 from jsonb_array_elements(j) p where p->>'name'='Changed photos' and p->'imageUrls'='["https://example.com/d.jpg","https://example.com/e.jpg"]'::jsonb) then raise exception 'Edit pictures failed'; end if;
 begin
   perform public.banya_edit_stay_v53('10000000-0000-0000-0000-000000000007',jsonb_build_object('proposalId',current_setting('banya.test.stay'),'name','Rejected','currency','HUF','imageUrl','https://example.com/d.jpg','extraImageUrls',jsonb_build_array('javascript:alert(1)')));
   raise exception 'Unsafe URL accepted';
 exception when raise_exception then if sqlerrm<>'INVALID_IMAGES' then raise; end if;
 end;
end $$;
select public.banya_edit_stay_v53('10000000-0000-0000-0000-000000000007',jsonb_build_object('proposalId',current_setting('banya.test.stay'),'name','No photos','currency','HUF','imageUrl','','extraImageUrls','[]'::jsonb));
do $$ begin
 if not exists(select 1 from jsonb_array_elements(public.banya_list_trips_v5()->0->'stays'->'proposals') p where p->>'name'='No photos' and p->'imageUrls'='[]'::jsonb) then raise exception 'Remove pictures failed'; end if;
end $$;
rollback;
