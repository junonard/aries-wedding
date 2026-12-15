-- ONE script for a brand-new Supabase project. Paste into SQL Editor and Run.
create table settings (
  id bigint primary key default 1 check (id = 1),
  couple_name_1 text not null default 'Partner 1',
  couple_name_2 text not null default 'Partner 2',
  wedding_date timestamptz, venue_name text, venue_address text,
  hero_title_en text default 'We are getting married', hero_title_am text default 'እኛ እንጋባለን',
  hero_message_en text, hero_message_am text, story_en text, story_am text,
  scripture_en text, scripture_am text, scripture_ref text,
  closing_en text, closing_am text,
  couple_photo_1 text, couple_photo_2 text,
  hero_photo text, hero_photo_pos text, couple_photo_1_pos text, couple_photo_2_pos text,
  cover_photo text, cover_photo_pos text, default_font text, accent_color text, photo_fit text,
  couple_name_1_am text, couple_name_2_am text, venue_name_am text, venue_address_am text, scripture_ref_am text,
  date_text_en text, date_text_am text,
  schedule_en jsonb default '[]'::jsonb, schedule_am jsonb default '[]'::jsonb,
  active_theme_index int default 0, music_autoplay boolean default false,
  updated_at timestamptz default now()
);
insert into settings (id) values (1);

create table photos (id uuid primary key default gen_random_uuid(), url text not null, caption_en text, caption_am text, focus int, section text not null default 'gallery', sort_order int default 0, created_at timestamptz default now());
create table music_tracks (id uuid primary key default gen_random_uuid(), title text not null, url text not null, sort_order int default 0, created_at timestamptz default now());
create table rsvps (id uuid primary key default gen_random_uuid(), full_name text not null, attending text check (attending in ('yes','no','maybe')) default 'yes', number_of_guests int default 1 check (number_of_guests >= 0), message text, created_at timestamptz default now());
create table guests (id uuid primary key default gen_random_uuid(), full_name text not null, full_name_am text, phone text, group_name text, seats int default 1, status text default 'invited', checked_in_at timestamptz, dinner_at timestamptz, created_at timestamptz default now());

alter table settings enable row level security; alter table photos enable row level security;
alter table music_tracks enable row level security; alter table rsvps enable row level security; alter table guests enable row level security;

create policy "public read settings" on settings for select to anon, authenticated using (true);
create policy "admin update settings" on settings for update to authenticated using (true) with check (true);
create policy "public read photos" on photos for select to anon, authenticated using (true);
create policy "admin all photos" on photos for all to authenticated using (true) with check (true);
create policy "public read music" on music_tracks for select to anon, authenticated using (true);
create policy "admin all music" on music_tracks for all to authenticated using (true) with check (true);
create policy "anyone submits rsvp" on rsvps for insert to anon, authenticated with check (true);
create policy "admin read rsvps" on rsvps for select to authenticated using (true);
create policy "admin delete rsvps" on rsvps for delete to authenticated using (true);
create policy "admin all guests" on guests for all to authenticated using (true) with check (true);

-- Storage: public buckets + admin-only uploads
insert into storage.buckets (id, name, public) values ('photos','photos',true), ('music','music',true) on conflict (id) do nothing;
create policy "public read files" on storage.objects for select to public using (bucket_id in ('photos','music'));
create policy "admin manage files" on storage.objects for all to authenticated using (bucket_id in ('photos','music')) with check (bucket_id in ('photos','music'));

-- Table access for the Supabase roles (without this you get "permission denied for table ...")
grant usage on schema public to anon, authenticated;
grant select on settings, photos, music_tracks to anon;
grant insert on rsvps to anon, authenticated;
grant select, update on settings to authenticated;
grant select, insert, update, delete on photos, music_tracks, guests to authenticated;
grant select, delete on rsvps to authenticated;
