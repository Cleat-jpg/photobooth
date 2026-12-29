-- Run this once in Supabase: SQL Editor > paste everything > Run.
-- It is safe to run again.

create table if not exists public.booths (
  id text primary key,
  host jsonb not null,
  guest jsonb,
  created_at timestamptz not null default now()
);

-- Visitors can't read or change the table directly. They can only use the
-- functions below, so nobody can list or browse other people's photos.
alter table public.booths enable row level security;
revoke all on table public.booths from public, anon, authenticated;

-- Exactly 4 JPEG photos, each under about 300 KB.
create or replace function public.photos_ok(p_photos jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
begin
  if p_photos is null or jsonb_typeof(p_photos) <> 'array' or jsonb_array_length(p_photos) <> 4 then
    return false;
  end if;
  return not exists (
    select 1 from jsonb_array_elements(p_photos) as t(photo)
    where jsonb_typeof(photo) <> 'string'
       or length(photo #>> '{}') > 400000
       or (photo #>> '{}') !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$'
  );
end $$;

-- Saves the first half and returns the booth's id. Also deletes booths older than 30 days.
create or replace function public.create_booth(p_photos jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  new_id text := replace(gen_random_uuid()::text, '-', '');
begin
  if not public.photos_ok(p_photos) then
    raise exception 'Expected 4 JPEG photos';
  end if;
  delete from public.booths where created_at < now() - interval '30 days';
  insert into public.booths (id, host) values (new_id, p_photos);
  return new_id;
end $$;

-- Returns {host, guest} for one booth, or null if it doesn't exist or has expired.
create or replace function public.get_booth(p_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('host', host, 'guest', guest)
  from public.booths
  where id = p_id and created_at >= now() - interval '30 days';
$$;

-- Saves the second half. Returns false if the booth is already complete or gone.
create or replace function public.add_guest(p_id text, p_photos jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.photos_ok(p_photos) then
    raise exception 'Expected 4 JPEG photos';
  end if;
  update public.booths set guest = p_photos
  where id = p_id and guest is null and created_at >= now() - interval '30 days';
  return found;
end $$;

revoke execute on function public.photos_ok(jsonb) from public, anon, authenticated;
revoke execute on function public.create_booth(jsonb) from public, anon, authenticated;
revoke execute on function public.get_booth(text) from public, anon, authenticated;
revoke execute on function public.add_guest(text, jsonb) from public, anon, authenticated;
grant execute on function public.create_booth(jsonb) to anon;
grant execute on function public.get_booth(text) to anon;
grant execute on function public.add_guest(text, jsonb) to anon;

-- Makes the new functions available straight away.
notify pgrst, 'reload schema';
