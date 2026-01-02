create table if not exists public.mcp_oauth_clients (
  id uuid primary key default gen_random_uuid(),
  auth0_sub text unique not null,
  client_id text not null,
  client_secret text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mcp_oauth_clients_auth0_sub_idx
  on public.mcp_oauth_clients (auth0_sub);

create trigger set_mcp_oauth_clients_updated_at
before update on public.mcp_oauth_clients
for each row execute function public.set_updated_at();
