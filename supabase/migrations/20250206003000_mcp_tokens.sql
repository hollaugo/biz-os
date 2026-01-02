create table if not exists public.mcp_tokens (
  id uuid primary key default gen_random_uuid(),
  auth0_sub text unique not null,
  access_token text not null,
  refresh_token text,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mcp_tokens_auth0_sub_idx
  on public.mcp_tokens (auth0_sub);

create trigger set_mcp_tokens_updated_at
before update on public.mcp_tokens
for each row execute function public.set_updated_at();
