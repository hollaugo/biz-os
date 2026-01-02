alter table public.mcp_tokens
  add column if not exists scopes text[];

create index if not exists mcp_tokens_access_token_idx
  on public.mcp_tokens (access_token);

create index if not exists mcp_tokens_refresh_token_idx
  on public.mcp_tokens (refresh_token);
