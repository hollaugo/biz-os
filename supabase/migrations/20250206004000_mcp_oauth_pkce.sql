alter table public.mcp_oauth_clients
  add column if not exists code_verifier text,
  add column if not exists code_challenge text;
