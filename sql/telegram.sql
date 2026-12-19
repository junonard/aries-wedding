-- Sends each new RSVP to the Telegram chat saved for THAT wedding.
-- Run multi.sql first. Run this file in the SQL Editor.
-- Replace PASTE_BOT_TOKEN_HERE in the SQL Editor only; never save the real token in a file you upload to GitHub.
-- Each wedding's chat ID is entered in the admin page: Details > Display > "Telegram chat ID".

create extension if not exists pg_net;

insert into app_secrets (key, value) values ('telegram_token', 'PASTE_BOT_TOKEN_HERE')
on conflict (key) do update set value = excluded.value;

create or replace function public.notify_telegram() returns trigger language plpgsql security definer set search_path = public as
$$ declare token text; chat text; ev text; reply text; total int; msg text;
begin
  select value into token from app_secrets where key = 'telegram_token';
  select telegram_chat into chat from event_private where event_id = new.event_id;
  if token is null or token like 'PASTE%' or coalesce(chat, '') = '' then return new; end if;
  select coalesce(e.label, e.slug) into ev from events e where e.id = new.event_id;
  reply := case new.attending when 'yes' then '✅ Attending' when 'maybe' then '🤔 Maybe' else '❌ Declined' end;
  select coalesce(sum(number_of_guests), 0) into total from rsvps where event_id = new.event_id and attending = 'yes';
  msg := '💌 New RSVP · ' || ev || E'\n👤 ' || new.full_name || E'\n' || reply
      || case when new.attending <> 'no' then E'\n👥 Guests: ' || new.number_of_guests else '' end
      || case when coalesce(new.message, '') <> '' then E'\n💬 ' || new.message else '' end
      || E'\n\n📊 Attending so far: ' || total || ' people';
  perform net.http_post(
    url := 'https://api.telegram.org/bot' || token || '/sendMessage',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('chat_id', chat, 'text', msg));
  return new;
exception when others then
  return new;
end $$;

revoke all on function public.notify_telegram() from public, anon, authenticated;
drop trigger if exists rsvp_to_telegram on public.rsvps;
create trigger rsvp_to_telegram after insert on public.rsvps for each row execute function public.notify_telegram();

-- Check delivery after a test RSVP:
-- select status_code, content from net._http_response order by created desc limit 5;
