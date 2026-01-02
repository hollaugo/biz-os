# Email MCP Server

An MCP server for email management - part of the Biz-in-a-Box tutorial.

## Features

- **List emails** with filtering (label, category, unread)
- **View email details** with AI classification
- **Generate AI replies** with customizable tone
- **Send/save drafts**

## Quick Start

### 1. Install dependencies

```bash
cd mcp-servers/email-mcp
uv sync
```

### 2. Run the server

**For MCP Inspector testing (STDIO mode):**
```bash
uv run python server.py --stdio
```

**For HTTP mode (local development):**
```bash
uv run python server.py
# Server runs on http://127.0.0.1:8001
```

**With Auth0 authentication:**
```bash
# Create .env.local with:
# AUTH0_DOMAIN=your-tenant.auth0.com
# AUTH0_CLIENT_ID=your-client-id
# AUTH0_CLIENT_SECRET=your-client-secret

REQUIRE_AUTH=true \
PUBLIC_URL=https://your-domain.ngrok.app \
uv run python server.py
```

## Testing with MCP Inspector

### Option 1: STDIO Mode (Recommended for quick testing)

1. Install MCP Inspector:
   ```bash
   npm install -g @anthropic-ai/mcp-inspector
   ```

2. Create an MCP Inspector config file `inspector-config.json`:
   ```json
   {
     "mcpServers": {
       "email-mcp": {
         "command": "uv",
         "args": ["run", "python", "server.py", "--stdio"],
         "cwd": "/path/to/biz-in-a-box/mcp-servers/email-mcp"
       }
     }
   }
   ```

3. Run the inspector:
   ```bash
   mcp-inspector --config inspector-config.json
   ```

4. In the Inspector UI:
   - Select "email-mcp" server
   - Click "Connect"
   - Go to "Tools" tab
   - Try `list-emails` tool

### Option 2: HTTP Mode

1. Start the server:
   ```bash
   uv run python server.py
   ```

2. Use curl to test:
   ```bash
   # Check server health
   curl http://127.0.0.1:8001/

   # List tools (MCP protocol)
   curl -X POST http://127.0.0.1:8001/mcp \
     -H "Content-Type: application/json" \
     -d '{"jsonrpc":"2.0","method":"tools/list","id":1}'
   ```

## Available Tools

| Tool | Description |
|------|-------------|
| `list-emails` | List emails with optional filters |
| `show-email-list` | Display emails in widget format |
| `get-email` | Get single email by ID |
| `show-email-detail` | Show email detail with classification |
| `classify-email` | Classify email using AI |
| `generate-reply` | Generate AI reply draft |
| `show-reply-composer` | Show reply composer widget |
| `update-draft` | Update draft content |
| `send-reply` | Send draft (sensitive action) |
| `save-draft` | Save draft for later |

## Example Tool Calls

### List all emails
```json
{
  "name": "list-emails",
  "arguments": {}
}
```

### List unread emails only
```json
{
  "name": "list-emails",
  "arguments": {
    "unread_only": true
  }
}
```

### Get email details
```json
{
  "name": "get-email",
  "arguments": {
    "email_id": "<email-id-from-list>"
  }
}
```

### Generate a reply
```json
{
  "name": "generate-reply",
  "arguments": {
    "email_id": "<email-id>",
    "tone": "professional"
  }
}
```

## Mock Data

The server includes mock email data for testing:
- Urgent contract renewal email
- Customer inquiry about services
- Stripe receipt
- Calendar invitation
- Newsletter

Each user gets their own copy of the mock data.

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `EMAIL_MCP_HOST` | Bind host | `127.0.0.1` |
| `EMAIL_MCP_PORT` | Bind port | `8001` |
| `REQUIRE_AUTH` | Enable Auth0 OAuth | `false` |
| `PUBLIC_URL` | Public URL (for OAuth) | - |
| `AUTH0_DOMAIN` | Auth0 tenant domain | - |
| `AUTH0_CLIENT_ID` | Auth0 client ID | - |
| `AUTH0_CLIENT_SECRET` | Auth0 client secret | - |
| `DISABLE_DNS_REBINDING` | Disable host check | `false` |
| `ALLOWED_HOSTS` | Allowed hosts (comma-sep) | - |

## Architecture

```
server.py                 # Main FastMCP server
mcp_server/
├── oauth_provider.py     # Auth0-backed OAuth provider
├── memory_store.py       # In-memory email store + mock data
└── tools/
    └── emails.py         # Email tool implementations
```

