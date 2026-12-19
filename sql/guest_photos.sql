-- ======================================================================
-- GUEST PHOTO SHARING.  Run ONCE in the SQL Editor (after multi.sql).
-- Guests upload photos from the invitation page; they are saved for the couple
-- (admin "Guest photos" tab) and, if Telegram is set up (telegram.sql), sent to
-- the wedding's Telegram chat or group.
-- ======================================================================
create extension if not exists pg_net;

alter table settings add column if not exists guest_upload text not null default 'off' check (guest_upload in ('off','guests','anyone'));
alter table settings add column if not exists photo_group_link text;
alter table events add column if not exists max_guest_photos int not null default 60;

create table if not exists guest_photos (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  guest_id uuid,
  guest_name text,
  url text not null check (url like 'https://%/storage/v1/object/public/guest-photos/%'),
  created_at timestamptz default now()
);
create index if not exists guest_photos_event_idx on guest_photos (event_id);
alter table guest_photos enable row level security;

-- Who may upload: off / invited guests only (personal link) / anyone with the link. Only while the wedding is active.
create or replace function public.guest_upload_ok(eid uuid, gid uuid) returns boolean language plpgsql stable security definer set search_path = public as
$$ declare m text; st text;
begin
  select s.guest_upload, e.status into m, st from settings s join events e on e.id = s.event_id where s.event_id = eid;
  if st is distinct from 'active' then return false; end if;
  if m = 'anyone' then return true; end if;
  if m = 'guests' then return gid is not null and exists (select 1 from guests where id = gid and event_id = eid); end if;
  return false;
end $$;

-- File path must look like  <wedding id>/<guest id or anon>/<file>, and the wedding must be under its file cap
create or replace function public.guest_upload_path_ok(p text) returns boolean language plpgsql stable security definer set search_path = public as
$$ declare parts text[] := string_to_array(p, '/'); eid uuid; gid uuid; n int; cap int;
begin
  if array_length(parts, 1) <> 3 then return false; end if;
  eid := parts[1]::uuid;
  gid := case when parts[2] = 'anon' then null else parts[2]::uuid end;
  if not public.guest_upload_ok(eid, gid) then return false; end if;
  select max_guest_photos into cap from events where id = eid;
  select count(*) into n from storage.objects where bucket_id = 'guest-photos' and name like eid::text || '/%';
  return n < cap + 10;
exception when others then return false;
end $$;

drop policy if exists gp_insert on guest_photos;
drop policy if exists gp_read on guest_photos;
drop policy if exists gp_delete on guest_photos;
create policy gp_insert on guest_photos for insert to anon, authenticated with check (guest_upload_ok(event_id, guest_id));
create policy gp_read   on guest_photos for select to authenticated using (can_manage(event_id));
create policy gp_delete on guest_photos for delete to authenticated using (can_manage(event_id));
grant insert on guest_photos to anon, authenticated;
grant select, delete on guest_photos to authenticated;

-- Fill in the guest's name, keep the photo inside its own wedding, enforce the cap
create or replace function public.guest_photo_prepare() returns trigger language plpgsql security definer set search_path = public as
$$ declare cap int; n int; nm text;
begin
  select max_guest_photos into cap from events where id = new.event_id;
  select count(*) into n from guest_photos where event_id = new.event_id;
  if n >= cap then raise exception 'The photo limit for this wedding has been reached.'; end if;
  if position('/guest-photos/' || new.event_id::text || '/' in new.url) = 0 then raise exception 'Invalid photo address.'; end if;
  if new.guest_id is not null then select full_name into nm from guests where id = new.guest_id and event_id = new.event_id; end if;
  new.guest_name := left(coalesce(nm, nullif(trim(new.guest_name), ''), 'A guest'), 60);
  return new;
end $$;
drop trigger if exists guest_photo_prepare on guest_photos;
create trigger guest_photo_prepare before insert on guest_photos for each row execute function public.guest_photo_prepare();

-- Send each photo to the wedding's own Telegram bot and chat (set up with telegram.sql; run that too)
create or replace function public.notify_guest_photo() returns trigger language plpgsql security definer set search_path = public as
$$ declare t text; c text; ev text;
begin
  select telegram_token, telegram_chat into t, c from event_secrets where event_id = new.event_id;
  if coalesce(t, '') = '' or coalesce(c, '') = '' then return new; end if;
  select coalesce(e.label, e.slug) into ev from events e where e.id = new.event_id;
  perform net.http_post(
    url := 'https://api.telegram.org/bot' || t || '/sendPhoto',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('chat_id', c, 'photo', new.url, 'caption', '📸 ' || new.guest_name || ' · ' || ev));
  return new;
exception when others then
  return new;
end $$;
revoke all on function public.notify_guest_photo() from public, anon, authenticated;
drop trigger if exists guest_photo_to_telegram on guest_photos;
create trigger guest_photo_to_telegram after insert on guest_photos for each row execute function public.notify_guest_photo();

-- Storage bucket: public links (Telegram needs them), 1 MB and JPEG/WebP only
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('guest-photos', 'guest-photos', true, 1048576, array['image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg','image/webp'];
drop policy if exists "guests upload photos" on storage.objects;
drop policy if exists "managers manage guest photos" on storage.objects;
create policy "guests upload photos" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'guest-photos' and public.guest_upload_path_ok(name));
create policy "managers manage guest photos" on storage.objects for all to authenticated
  using (bucket_id = 'guest-photos' and public.can_manage_path((storage.foldername(name))[1]))
  with check (bucket_id = 'guest-photos' and public.can_manage_path((storage.foldername(name))[1]));
