-- ======================================================================
-- TELEGRAM, ONE BOT PER WEDDING.  Run ONCE in the SQL Editor (after multi.sql).
-- Each wedding gets its own bot token + chat ID, set by the super admin in the
-- Weddings tab. Tokens are stored where no page can read them back.
-- If you used the earlier single-bot version, its chat IDs (and its token, for
-- those weddings) are copied over, and the shared token is then removed.
-- ======================================================================
create extension if not exists pg_net;

create table if not exists event_secrets (
  event_id uuid primary key references events(id) on delete cascade,
  telegram_token text,
  telegram_chat text
);
alter table event_secrets enable row level security;          -- no policies: only the functions below can use it
revoke all on event_secrets from anon, authenticated;

-- carry over the old setup, if any
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'event_private' and column_name = 'telegram_chat') then
    execute $q$ insert into event_secrets (event_id, telegram_token, telegram_chat)
      select p.event_id, (select value from app_secrets where key = 'telegram_token' and value not like 'PASTE%'), p.telegram_chat
      from event_private p where p.telegram_chat is not null on conflict (event_id) do nothing $q$;
    execute 'alter table event_private drop column telegram_chat';
  end if;
end $$;
delete from app_secrets where key = 'telegram_token';

-- couples no longer touch these private details; only the super admin does
drop policy if exists ep_all on event_private;
create policy ep_all on event_private for all to authenticated using (is_super()) with check (is_super());

-- super-admin tools used by the Weddings tab
create or replace function public.set_event_telegram(eid uuid, p_token text, p_chat text) returns void language plpgsql security definer set search_path = public as
$$ begin
  if not public.is_super() then raise exception 'Not allowed'; end if;
  insert into event_secrets (event_id, telegram_token, telegram_chat)
  values (eid, nullif(trim(p_token), ''), nullif(trim(p_chat), ''))
  on conflict (event_id) do update set
    telegram_token = coalesce(nullif(trim(p_token), ''), event_secrets.telegram_token),
    telegram_chat = nullif(trim(p_chat), '');
end $$;
create or replace function public.event_telegram_status(eid uuid) returns table (has_token boolean, bot_id text, chat text) language sql security definer set search_path = public as
$$ select (s.telegram_token is not null), split_part(s.telegram_token, ':', 1), s.telegram_chat from event_secrets s where s.event_id = eid and public.is_super() $$;
create or replace function public.clear_event_telegram(eid uuid) returns void language plpgsql security definer set search_path = public as
$$ begin
  if not public.is_super() then raise exception 'Not allowed'; end if;
  delete from event_secrets where event_id = eid;
end $$;
create or replace function public.send_telegram_test(eid uuid) returns bigint language plpgsql security definer set search_path = public as
$$ declare t text; c text; ev text; rid bigint;
begin
  if not public.is_super() then raise exception 'Not allowed'; end if;
  select telegram_token, telegram_chat into t, c from event_secrets where event_id = eid;
  if coalesce(t, '') = '' or coalesce(c, '') = '' then raise exception 'Save a bot token and a chat ID first.'; end if;
  select coalesce(label, slug) into ev from events where id = eid;
  select net.http_post(
    url := 'https://api.telegram.org/bot' || t || '/sendMessage',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('chat_id', c, 'text', '✅ Test message — alerts for ' || ev || ' are connected.')) into rid;
  return rid;
end $$;
create or replace function public.telegram_test_result(rid bigint) returns table (status_code int, content text) language sql security definer set search_path = public as
$$ select r.status_code, left(r.content::text, 300) from net._http_response r where r.id = rid and public.is_super() $$;
revoke all on function public.set_event_telegram(uuid, text, text), public.event_telegram_status(uuid), public.clear_event_telegram(uuid), public.send_telegram_test(uuid), public.telegram_test_result(bigint) from public, anon;
grant execute on function public.set_event_telegram(uuid, text, text), public.event_telegram_status(uuid), public.clear_event_telegram(uuid), public.send_telegram_test(uuid), public.telegram_test_result(bigint) to authenticated;

-- new RSVP -> that wedding's own bot and chat
create or replace function public.notify_telegram() returns trigger language plpgsql security definer set search_path = public as
$$ declare t text; c text; ev text; reply text; total int; msg text;
begin
  select telegram_token, telegram_chat into t, c from event_secrets where event_id = new.event_id;
  if coalesce(t, '') = '' or coalesce(c, '') = '' then return new; end if;
  select coalesce(e.label, e.slug) into ev from events e where e.id = new.event_id;
  reply := case new.attending when 'yes' then '✅ Attending' when 'maybe' then '🤔 Maybe' else '❌ Declined' end;
  select coalesce(sum(number_of_guests), 0) into total from rsvps where event_id = new.event_id and attending = 'yes';
  msg := '💌 New RSVP · ' || ev || E'\n👤 ' || new.full_name || E'\n' || reply
      || case when new.attending <> 'no' then E'\n👥 Guests: ' || new.number_of_guests else '' end
      || case when coalesce(new.message, '') <> '' then E'\n💬 ' || new.message else '' end
      || E'\n\n📊 Attending so far: ' || total || ' people';
  perform net.http_post(
    url := 'https://api.telegram.org/bot' || t || '/sendMessage',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('chat_id', c, 'text', msg));
  return new;
exception when others then
  return new;
end $$;
revoke all on function public.notify_telegram() from public, anon, authenticated;
drop trigger if exists rsvp_to_telegram on public.rsvps;
create trigger rsvp_to_telegram after insert on public.rsvps for each row execute function public.notify_telegram();

-- new guest photo -> that wedding's own bot and chat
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
