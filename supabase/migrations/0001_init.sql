-- openbuild-kr Phase 2 schema (Supabase Postgres).
--
-- Rules (SECURITY.md):
-- * No secrets or personal data: no visitor API keys, no LLM output made with a visitor key,
--   no request headers, no GITHUB_TOKEN, no email or IP address.
-- * Every table has Row Level Security on and no policy for anon/authenticated,
--   so only the server (service_role, which bypasses RLS) can read or write.
-- * The browser never talks to these tables. The app reaches them through server routes
--   with origin checks and rate limits.

create extension if not exists pgcrypto;

-- Shared repository-name rule. Mirrors SAFE_NAME in lib/github-name.ts.
create or replace function public.is_safe_repo_name(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_name is not null
    and char_length(p_name) <= 140
    and p_name ~ '^[A-Za-z0-9_-][A-Za-z0-9_.-]*/[A-Za-z0-9_-][A-Za-z0-9_.-]*$'
    and position('..' in p_name) = 0;
$$;

-- 1. Server-wide TTL cache for public GitHub data only.
create table if not exists public.api_cache (
  key text primary key check (char_length(key) between 1 and 512),
  value jsonb not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create index if not exists api_cache_expires_at_idx on public.api_cache (expires_at);

alter table public.api_cache enable row level security;

-- Deletes expired rows. Called now and then by the server; can also run from pg_cron.
create or replace function public.purge_expired_api_cache()
returns integer
language sql
set search_path = ''
as $$
  with gone as (
    delete from public.api_cache where expires_at <= now() returning 1
  )
  select count(*)::integer from gone;
$$;

-- 2. Anonymous interest counts per repository. Counts only, never who.
create table if not exists public.repo_stats (
  full_name text primary key check (public.is_safe_repo_name(full_name)),
  view_count bigint not null default 0 check (view_count >= 0),
  bookmark_count bigint not null default 0 check (bookmark_count >= 0),
  guide_count bigint not null default 0 check (guide_count >= 0),
  updated_at timestamptz not null default now()
);

create index if not exists repo_stats_view_count_idx on public.repo_stats (view_count desc);

alter table public.repo_stats enable row level security;

-- Atomic +1. p_field must be 'view', 'bookmark' or 'guide'.
create or replace function public.increment_repo_stat(p_full_name text, p_field text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_safe_repo_name(p_full_name) then
    raise exception 'invalid repository name' using errcode = '22023';
  end if;
  if p_field not in ('view', 'bookmark', 'guide') then
    raise exception 'invalid stat field' using errcode = '22023';
  end if;

  insert into public.repo_stats as s (full_name, view_count, bookmark_count, guide_count, updated_at)
  values (
    p_full_name,
    case when p_field = 'view' then 1 else 0 end,
    case when p_field = 'bookmark' then 1 else 0 end,
    case when p_field = 'guide' then 1 else 0 end,
    now()
  )
  on conflict (full_name) do update set
    view_count = s.view_count + case when p_field = 'view' then 1 else 0 end,
    bookmark_count = s.bookmark_count + case when p_field = 'bookmark' then 1 else 0 end,
    guide_count = s.guide_count + case when p_field = 'guide' then 1 else 0 end,
    updated_at = now();
end;
$$;

-- 3. Visitor suggestions of public GitHub repositories, reviewed by hand.
create table if not exists public.repo_submissions (
  id uuid primary key default gen_random_uuid(),
  repo_url text not null,
  full_name text not null check (public.is_safe_repo_name(full_name)),
  reason text not null check (char_length(reason) between 5 and 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  constraint repo_submissions_url_matches check (repo_url = 'https://github.com/' || full_name)
);

-- One open suggestion per repository; repeats are answered as "already received".
create unique index if not exists repo_submissions_pending_once
  on public.repo_submissions (lower(full_name)) where status = 'pending';
create index if not exists repo_submissions_created_at_idx on public.repo_submissions (created_at desc);

alter table public.repo_submissions enable row level security;

-- No public access at all: only service_role (server) may use the tables and functions.
revoke all on table public.api_cache, public.repo_stats, public.repo_submissions from anon, authenticated;
revoke all on function public.increment_repo_stat(text, text) from public, anon, authenticated;
revoke all on function public.purge_expired_api_cache() from public, anon, authenticated;
revoke all on function public.is_safe_repo_name(text) from anon, authenticated;
grant all on table public.api_cache, public.repo_stats, public.repo_submissions to service_role;
grant execute on function public.increment_repo_stat(text, text) to service_role;
grant execute on function public.purge_expired_api_cache() to service_role;
grant execute on function public.is_safe_repo_name(text) to service_role;
