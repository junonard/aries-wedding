-- ======================================================================
-- MULTI-WEDDING UPGRADE.  Run ONCE in the Supabase SQL Editor.
-- (Fresh project: run setup.sql first, then this file.)
-- Your existing wedding becomes the first one, with the link name "main".
-- Everyone who already has a login becomes a super admin (that is you).
-- ======================================================================

-- 1. Weddings ("events") and who may manage them
create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  label text,
  status text not null default 'draft' check (status in ('draft','active','archived')),
  max_hero int not null default 5,
  max_gallery int not null default 7,
  max_music int not null default 2,
  created_at timestamptz default now()
);
create table if not exists event_admins (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null references events(id) on delete cascade,
  primary key (user_id, event_id)
);
create table if not exists super_admins (user_id uuid primary key references auth.users(id) on delete cascade);
create table if not exists event_private (          -- admin-only extras (never public)
  event_id uuid primary key references events(id) on delete cascade,
  telegram_chat text,
  keep_until date
);
create table if not exists app_secrets (key text primary key, value text not null);   -- e.g. Telegram bot token

insert into events (slug, label, status) select 'main', 'First wedding', 'active' where not exists (select 1 from events);
insert into super_admins select id from auth.users where not exists (select 1 from super_admins);
insert into event_private select id from events on conflict do nothing;

-- 2. Every table belongs to one wedding
alter table settings add column if not exists event_id uuid references events(id) on delete cascade;
update settings set event_id = (select id from events order by created_at limit 1) where event_id is null;
alter table settings alter column event_id set not null;
alter table settings drop constraint if exists settings_id_check;
alter table settings drop constraint if exists settings_pkey;
alter table settings drop column if exists id;
alter table settings add primary key (event_id);

do $$
declare t text;
begin
  foreach t in array array['photos','music_tracks','rsvps','guests'] loop
    execute format('alter table %I add column if not exists event_id uuid references events(id) on delete cascade', t);
    execute format('update %I set event_id = (select id from events order by created_at limit 1) where event_id is null', t);
    execute format('alter table %I alter column event_id set not null', t);
    execute format('create index if not exists %I on %I (event_id)', t || '_event_idx', t);
  end loop;
end $$;

-- 3. Helper checks used by the security rules
create or replace function public.is_super() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from super_admins where user_id = auth.uid()) $$;
create or replace function public.can_manage(eid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select public.is_super() or exists (select 1 from event_admins where user_id = auth.uid() and event_id = eid) $$;
create or replace function public.event_visible(eid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from events e where e.id = eid and (e.status <> 'draft' or public.can_manage(e.id))) $$;
create or replace function public.event_accepts_rsvp(eid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from events where id = eid and status = 'active') $$;
create or replace function public.can_manage_path(p text) returns boolean language plpgsql stable security definer set search_path = public as
$$ begin return public.is_super() or public.can_manage(p::uuid); exception when others then return public.is_super(); end $$;

-- 4. Security rules (old single-wedding rules are replaced)
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies
           where schemaname = 'public' and tablename in ('settings','photos','music_tracks','rsvps','guests','events','event_admins','super_admins','event_private','app_secrets')
  loop execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename); end loop;
end $$;

alter table events enable row level security;       alter table event_admins enable row level security;
alter table super_admins enable row level security; alter table event_private enable row level security;
alter table app_secrets enable row level security;  alter table settings enable row level security;
alter table photos enable row level security;       alter table music_tracks enable row level security;
alter table rsvps enable row level security;        alter table guests enable row level security;

create policy events_read  on events for select to anon, authenticated using (status <> 'draft' or can_manage(id));
create policy events_write on events for all to authenticated using (is_super()) with check (is_super());
create policy ea_read  on event_admins for select to authenticated using (user_id = auth.uid() or is_super());
create policy ea_write on event_admins for all to authenticated using (is_super()) with check (is_super());
create policy ep_all on event_private for all to authenticated using (can_manage(event_id)) with check (can_manage(event_id));

create policy settings_read   on settings for select to anon, authenticated using (event_visible(event_id));
create policy settings_update on settings for update to authenticated using (can_manage(event_id)) with check (can_manage(event_id));
create policy photos_read  on photos for select to anon, authenticated using (event_visible(event_id));
create policy photos_write on photos for all to authenticated using (can_manage(event_id)) with check (can_manage(event_id));
create policy music_read   on music_tracks for select to anon, authenticated using (event_visible(event_id));
create policy music_write  on music_tracks for all to authenticated using (can_manage(event_id)) with check (can_manage(event_id));
create policy guests_all   on guests for all to authenticated using (can_manage(event_id)) with check (can_manage(event_id));
create policy rsvps_insert on rsvps for insert to anon, authenticated with check (event_accepts_rsvp(event_id));
create policy rsvps_read   on rsvps for select to authenticated using (can_manage(event_id));
create policy rsvps_delete on rsvps for delete to authenticated using (can_manage(event_id));

grant usage on schema public to anon, authenticated;
grant select on events to anon, authenticated;
grant insert, update, delete on events to authenticated;
grant select, insert, delete on event_admins to authenticated;
grant select, insert, update, delete on event_private to authenticated;
grant select on settings, photos, music_tracks to anon;
grant select, update on settings to authenticated;
grant select, insert, update, delete on photos, music_tracks, guests to authenticated;
grant insert on rsvps to anon, authenticated;
grant select, delete on rsvps to authenticated;

-- 5. A new wedding automatically gets its settings row
create or replace function public.on_event_created() returns trigger language plpgsql security definer set search_path = public as
$$ begin
  insert into settings (event_id) values (new.id) on conflict do nothing;
  insert into event_private (event_id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists event_created on events;
create trigger event_created after insert on events for each row execute function public.on_event_created();

-- 6. Limits enforced by the database (the admin page also checks them)
create or replace function public.enforce_limits() returns trigger language plpgsql security definer set search_path = public as
$$ declare e events; n int; cap int;
begin
  select * into e from events where id = new.event_id;
  if tg_table_name = 'music_tracks' then
    select count(*) into n from music_tracks where event_id = new.event_id; cap := e.max_music;
  elsif new.section = 'hero' then
    select count(*) into n from photos where event_id = new.event_id and section = 'hero'; cap := e.max_hero;
  else
    select count(*) into n from photos where event_id = new.event_id and section = 'gallery'; cap := e.max_gallery;
  end if;
  if n >= cap then raise exception 'Limit reached: this wedding allows % item(s) here.', cap; end if;
  return new;
end $$;
drop trigger if exists photos_limit on photos;
create trigger photos_limit before insert on photos for each row execute function public.enforce_limits();
drop trigger if exists music_limit on music_tracks;
create trigger music_limit before insert on music_tracks for each row execute function public.enforce_limits();

-- 7. File rules: size + type limits, and each wedding uploads only into its own folder
update storage.buckets set file_size_limit = 2097152, allowed_mime_types = array['image/jpeg','image/png','image/webp'] where id = 'photos';
update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['audio/mpeg','audio/mp3','audio/mp4','audio/x-m4a','audio/aac','audio/ogg','audio/webm','audio/wav','audio/x-wav'] where id = 'music';
drop policy if exists "admin manage files" on storage.objects;
drop policy if exists "managers manage files" on storage.objects;
create policy "managers manage files" on storage.objects for all to authenticated
  using (bucket_id in ('photos','music') and public.can_manage_path((storage.foldername(name))[1]))
  with check (bucket_id in ('photos','music') and public.can_manage_path((storage.foldername(name))[1]));

-- 8. Super-admin helpers (look up / list the logins of a wedding)
create or replace function public.assign_event_admin(eid uuid, admin_email text) returns void language plpgsql security definer set search_path = public as
$$ declare uid uuid;
begin
  if not public.is_super() then raise exception 'Not allowed'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(admin_email));
  if uid is null then raise exception 'No user with that email. Create the login first in Authentication > Users.'; end if;
  insert into event_admins (user_id, event_id) values (uid, eid) on conflict do nothing;
end $$;
create or replace function public.list_event_admins(eid uuid) returns table (user_id uuid, email text) language sql security definer set search_path = public as
$$ select a.user_id, u.email::text from event_admins a join auth.users u on u.id = a.user_id where a.event_id = eid and public.is_super() $$;
revoke all on function public.assign_event_admin(uuid, text), public.list_event_admins(uuid) from public, anon;
grant execute on function public.assign_event_admin(uuid, text), public.list_event_admins(uuid) to authenticated;
