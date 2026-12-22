-- CI only: minimal Storage catalog stand-in, not the real Storage API.
create schema storage;
create table storage.buckets (
 id text primary key,name text not null,public boolean not null,
 file_size_limit bigint,allowed_mime_types text[]
);
create table storage.objects (
 id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),
 name text not null,created_at timestamptz not null default now(),unique(bucket_id,name)
);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated,anon;
grant select,insert,update,delete on storage.objects to authenticated,anon;
