-- CantaYollotl initial PostgreSQL schema, RLS policies, indexes, and account deletion RPC
-- Follows Supabase Postgres best practices:
--   * RLS enabled on all public tables using (select auth.uid())
--   * Foreign-key and composite query indexes
--   * Server-only billing authority (clients cannot escalate subscription_tier)
--   * Scoped SECURITY DEFINER delete_user_account() RPC

create extension if not exists pgcrypto;

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  preferred_locale text not null default 'en' check (preferred_locale in ('en', 'es')),
  subscription_tier text not null default 'free' check (subscription_tier in ('free', 'pro')),
  subscription_expires_at timestamptz,
  current_streak_days integer not null default 0 check (current_streak_days >= 0),
  longest_streak_days integer not null default 0 check (longest_streak_days >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy profiles_select_own on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy profiles_update_own on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Prevent non-service-role callers from modifying billing columns directly
create or replace function public.guard_profile_billing_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    if new.subscription_tier is distinct from old.subscription_tier
       or new.subscription_expires_at is distinct from old.subscription_expires_at then
      raise exception 'subscription_tier and subscription_expires_at are managed exclusively by server billing webhooks';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_billing on public.profiles;
create trigger trg_guard_profile_billing
  before update on public.profiles
  for each row
  execute function public.guard_profile_billing_columns();

-- Auto-create profile row on new auth user signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- 2. Vocal Ranges
create table if not exists public.vocal_ranges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  voice_category text not null check (voice_category in ('bass', 'baritone', 'tenor', 'alto', 'mezzo', 'soprano')),
  comfort_root_midi integer not null check (comfort_root_midi between 24 and 108),
  safe_min_midi integer not null check (safe_min_midi between 24 and 108),
  safe_max_midi integer not null check (safe_max_midi between 24 and 108),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint vocal_ranges_midi_bounds check (
    safe_min_midi <= comfort_root_midi and comfort_root_midi <= safe_max_midi
  )
);

create index if not exists vocal_ranges_user_id_idx
  on public.vocal_ranges (user_id);

create unique index if not exists vocal_ranges_one_active_per_user_idx
  on public.vocal_ranges (user_id)
  where is_active = true;

alter table public.vocal_ranges enable row level security;

create policy vocal_ranges_select_own on public.vocal_ranges
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy vocal_ranges_insert_own on public.vocal_ranges
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy vocal_ranges_update_own on public.vocal_ranges
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy vocal_ranges_delete_own on public.vocal_ranges
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Practice Sessions (metadata & numeric scores only — never raw audio)
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id text not null,
  score integer check (score is null or (score between 0 and 100)),
  created_at timestamptz not null default now()
);

create index if not exists sessions_user_id_created_at_idx
  on public.sessions (user_id, created_at desc);

alter table public.sessions enable row level security;

create policy sessions_select_own on public.sessions
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy sessions_insert_own on public.sessions
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy sessions_delete_own on public.sessions
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 4. Throat Safety Check-ins
create table if not exists public.safety_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  checked_in_at timestamptz not null default now(),
  notes text
);

create index if not exists safety_checkins_user_id_checked_in_at_idx
  on public.safety_checkins (user_id, checked_in_at desc);

alter table public.safety_checkins enable row level security;

create policy safety_checkins_select_own on public.safety_checkins
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy safety_checkins_insert_own on public.safety_checkins
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy safety_checkins_delete_own on public.safety_checkins
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 5. Account Deletion RPC (wired in app/(tabs)/profile.tsx)
create or replace function public.delete_user_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_uid uuid := (select auth.uid());
begin
  if target_uid is null then
    raise exception 'Not authenticated';
  end if;

  delete from public.safety_checkins where user_id = target_uid;
  delete from public.sessions where user_id = target_uid;
  delete from public.vocal_ranges where user_id = target_uid;
  delete from public.profiles where id = target_uid;
  delete from auth.users where id = target_uid;
end;
$$;

revoke execute on function public.delete_user_account() from public, anon;
grant execute on function public.delete_user_account() to authenticated;
