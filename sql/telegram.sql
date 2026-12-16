-- Sends every new RSVP to your Telegram. Run in the Supabase SQL Editor.
-- IMPORTANT: replace the two placeholders below IN THE SQL EDITOR ONLY.
-- Never save your real bot token in a file you upload to GitHub.

create extension if not exists pg_net;

create or replace function public.notify_telegram()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  bot_token constant text := '9010530009:AAEEgvttiYNaLNwc4P0xUsSe8QR3cdq1Mc0';
  chat      constant text := '369658015';
  reply text; total int; msg text;
begin
  reply := case new.attending when 'yes' then '✅ Attending' when 'maybe' then '🤔 Maybe' else '❌ Declined' end;
  select coalesce(sum(number_of_guests), 0) into total from rsvps where attending = 'yes';
  msg := '💌 New RSVP' || E'\n👤 ' || new.full_name || E'\n' || reply
      || case when new.attending <> 'no' then E'\n👥 Guests: ' || new.number_of_guests else '' end
      || case when coalesce(new.message, '') <> '' then E'\n💬 ' || new.message else '' end
      || E'\n\n📊 Attending so far: ' || total || ' people';
  perform net.http_post(
    url     := 'https://api.telegram.org/bot' || bot_token || '/sendMessage',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body    := jsonb_build_object('chat_id', chat, 'text', msg));
  return new;
exception when others then
  return new;  -- never block a guest's RSVP if Telegram is unreachable
end $$;

revoke all on function public.notify_telegram() from public, anon, authenticated;

drop trigger if exists rsvp_to_telegram on public.rsvps;
create trigger rsvp_to_telegram after insert on public.rsvps
  for each row execute function public.notify_telegram();

-- To check delivery after a test RSVP:
-- select status_code, content from net._http_response order by created desc limit 5;
