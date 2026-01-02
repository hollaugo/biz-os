create table if not exists public.auth0_refresh_tokens (
  id uuid primary key default gen_random_uuid(),
  auth0_sub text unique not null,
  refresh_token text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists auth0_refresh_tokens_auth0_sub_idx
  on public.auth0_refresh_tokens (auth0_sub);

create trigger set_auth0_refresh_tokens_updated_at
before update on public.auth0_refresh_tokens
for each row execute function public.set_updated_at();
