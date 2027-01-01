-- Security hardening migration for IsraDev Portfolio
-- Applies:
--   1. Restricted contact_messages INSERT policy & column-level grants
--   2. Server-side MIME type and 10 MB size restrictions for project-images bucket
--   3. Storage object extension restriction on admin image uploads
--   4. Atomic distributed rate-limit table & RPC for serverless API routes

-- 1. Harden public.contact_messages access control and validation
alter table public.contact_messages enable row level security;

revoke all on public.contact_messages from anon;
revoke insert, select, update, delete on public.contact_messages from authenticated;

grant insert (name, email, subject, message)
  on public.contact_messages
  to anon, authenticated;

grant select, update, delete
  on public.contact_messages
  to authenticated;

drop policy if exists "Visitors can submit contact messages" on public.contact_messages;
create policy "Visitors can submit contact messages"
on public.contact_messages
for insert
to anon, authenticated
with check (
  char_length(trim(name)) between 1 and 120
  and char_length(trim(email)) between 3 and 200
  and trim(email) ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  and char_length(trim(subject)) between 1 and 200
  and char_length(trim(message)) between 1 and 5000
  and delivered = false
  and delivery_method = 'none'
  and delivery_error is null
);

drop policy if exists "Only admins can read contact messages" on public.contact_messages;
create policy "Only admins can read contact messages"
on public.contact_messages
for select
to authenticated
using (public.is_project_admin());

drop policy if exists "Only admins can update contact messages" on public.contact_messages;
create policy "Only admins can update contact messages"
on public.contact_messages
for update
to authenticated
using (public.is_project_admin())
with check (
  public.is_project_admin()
  and delivery_method in ('none', 'EmailJS', 'Resend', 'SMTP')
);

drop policy if exists "Only admins can delete contact messages" on public.contact_messages;
create policy "Only admins can delete contact messages"
on public.contact_messages
for delete
to authenticated
using (public.is_project_admin());

-- 2. Enforce file size and MIME type restrictions on project-images bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'project-images',
  'project-images',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'];

-- 3. Restrict admin image uploads to allowed image file extensions
drop policy if exists "Only admins can manage project images" on storage.objects;
create policy "Only admins can manage project images"
on storage.objects
for all
to authenticated
using (
  bucket_id = 'project-images'
  and public.is_project_admin()
)
with check (
  bucket_id = 'project-images'
  and public.is_project_admin()
  and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'gif', 'webp', 'avif')
);

-- 4. Serverless distributed rate limiting (service_role only)
create table if not exists public.api_rate_limits (
  rate_key text primary key,
  request_count integer not null default 1 check (request_count >= 1),
  window_reset_at timestamptz not null
);

alter table public.api_rate_limits enable row level security;
revoke all on public.api_rate_limits from public, anon, authenticated;

create or replace function public.check_rate_limit(
  p_key text,
  p_window_seconds integer,
  p_max_requests integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_reset timestamptz := v_now + make_interval(secs => greatest(1, least(p_window_seconds, 86400)));
  v_count integer;
begin
  if p_key is null or char_length(p_key) = 0 or char_length(p_key) > 128 then
    return false;
  end if;

  -- Prune a small batch of expired entries opportunistically
  delete from public.api_rate_limits
  where rate_key in (
    select rate_key
    from public.api_rate_limits
    where window_reset_at < v_now
    limit 50
  );

  insert into public.api_rate_limits as rl (rate_key, request_count, window_reset_at)
  values (p_key, 1, v_reset)
  on conflict (rate_key) do update
  set
    request_count = case
      when rl.window_reset_at <= v_now then 1
      else rl.request_count + 1
    end,
    window_reset_at = case
      when rl.window_reset_at <= v_now then v_reset
      else rl.window_reset_at
    end
  returning rl.request_count into v_count;

  return v_count <= greatest(1, least(p_max_requests, 10000));
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

-- MANUAL SUPABASE DASHBOARD ACTION REQUIRED:
-- Public sign-ups cannot be disabled from SQL migrations or client code.
-- Open Supabase Dashboard -> Authentication -> Sign In / Providers -> User Signups
-- and disable "Allow new users to sign up" (disable_signup = true).
