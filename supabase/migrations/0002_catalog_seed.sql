-- openbuild-kr: curated catalog and error patterns (Supabase Postgres).
-- Requires 0001_init.sql (public.is_safe_repo_name).
--
-- Same rules as 0001:
-- * Public data only. No visitor keys, LLM output, headers, tokens, emails or IP addresses.
-- * RLS on, no policies, grants revoked from anon/authenticated: service_role (server) only.
-- * Safe to run twice.

-- 1. Curated public GitHub repositories shown in the store.
create table if not exists public.curated_repos (
  full_name text primary key check (public.is_safe_repo_name(full_name)),
  name text not null check (char_length(name) between 1 and 100),
  owner text not null check (char_length(owner) between 1 and 39),
  category text not null
    check (category in ('pdf', 'media', 'finance', 'automation', 'agent', 'productivity', 'site', 'selfhost')),
  categories text[] not null default '{}',
  title_ko text not null check (char_length(title_ko) between 1 and 200),
  summary_ko text not null check (char_length(summary_ko) between 1 and 1000),
  use_cases text[] not null default '{}',
  tags text[] not null default '{}',
  difficulty text not null check (difficulty in ('beginner', 'intermediate', 'advanced')),
  runtime_env text not null
    check (runtime_env in ('desktop', 'docker', 'python', 'node', 'ruby', 'browser', 'cli', 'other')),
  setup_minutes integer not null default 15 check (setup_minutes between 1 and 600),
  license text check (license is null or char_length(license) <= 64),
  language text check (language is null or char_length(language) <= 64),
  stars integer not null default 0 check (stars >= 0),
  pushed_at text check (pushed_at is null or pushed_at ~ '^\d{4}-\d{2}-\d{2}'),
  default_branch text not null default 'main' check (default_branch ~ '^[A-Za-z0-9._/-]{1,100}$'),
  url text not null,
  featured boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint curated_repos_name_parts check (full_name = owner || '/' || name),
  constraint curated_repos_url_matches check (url = 'https://github.com/' || full_name)
);

-- Columns added after the first release are added here so a rerun upgrades an older table.
alter table public.curated_repos add column if not exists categories text[] not null default '{}';
alter table public.curated_repos add column if not exists setup_minutes integer not null default 15;

create index if not exists curated_repos_category_idx on public.curated_repos (category, stars desc);
create index if not exists curated_repos_stars_idx on public.curated_repos (stars desc);
create index if not exists curated_repos_featured_idx on public.curated_repos (featured) where featured;

alter table public.curated_repos enable row level security;

-- 2. Error 119 patterns (install and run errors, plain Korean fixes).
create table if not exists public.error_patterns (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  category text not null check (char_length(category) between 1 and 40),
  title_ko text not null check (char_length(title_ko) between 1 and 200),
  pattern text not null check (char_length(pattern) between 1 and 4000),
  match_keywords text[] not null default '{}',
  os text not null default 'all',
  cause_ko text not null check (char_length(cause_ko) between 1 and 2000),
  fix_steps_ko text[] not null default '{}',
  ai_fix_prompt_ko text,
  updated_at timestamptz not null default now()
);

alter table public.error_patterns add column if not exists match_keywords text[] not null default '{}';
alter table public.error_patterns add column if not exists os text not null default 'all';
alter table public.error_patterns add column if not exists ai_fix_prompt_ko text;

create index if not exists error_patterns_category_idx on public.error_patterns (category);

alter table public.error_patterns enable row level security;

-- Keep updated_at honest on every change, whoever writes.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists curated_repos_touch on public.curated_repos;
create trigger curated_repos_touch before update on public.curated_repos
  for each row execute function public.touch_updated_at();

drop trigger if exists error_patterns_touch on public.error_patterns;
create trigger error_patterns_touch before update on public.error_patterns
  for each row execute function public.touch_updated_at();

-- No public access: only service_role (server, seed and sync scripts).
revoke all on table public.curated_repos, public.error_patterns from anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
grant all on table public.curated_repos, public.error_patterns to service_role;
