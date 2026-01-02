"""
Email MCP Server - Biz-in-a-Box Tutorial

An MCP server that provides email management capabilities:
- List and view emails
- Classify emails with AI
- Generate and send replies

Supports:
- Streamable HTTP transport (for production/ChatGPT)
- STDIO transport (for MCP Inspector testing)

Auth:
- Auth0-backed OAuth for multi-user authentication
- Can run without auth for local testing

Usage:
    # With MCP Inspector (STDIO, no auth):
    uv run python server.py --stdio

    # HTTP server with auth:
    REQUIRE_AUTH=true PUBLIC_URL=https://your-domain.ngrok.app uv run python server.py

    # HTTP server without auth (local dev):
    uv run python server.py
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
import mcp.types as types
from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings
from mcp.server.auth.settings import AuthSettings, ClientRegistrationOptions
from mcp.server.auth.middleware.auth_context import get_access_token
from starlette.responses import RedirectResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError

# Local imports
from mcp_server.oauth_provider import Auth0BackedOAuthProvider
from mcp_server.tools.emails import (
    list_emails,
    show_email_list,
    get_email,
    show_email_detail,
    classify_email,
    generate_reply,
    show_reply_composer,
    create_draft,
    update_draft,
    send_reply,
    save_draft,
    # Label tools
    list_labels,
    add_label,
    remove_label,
    create_label,
)

# Load environment variables from root .env.local
APP_DIR = Path(__file__).parent
ROOT_DIR = APP_DIR.parent.parent  # biz-os/
load_dotenv(ROOT_DIR / ".env.local", override=False)
load_dotenv(ROOT_DIR / ".env", override=False)

# ============================================================
# Server Configuration
# ============================================================

bind_host = os.environ.get("EMAIL_MCP_HOST") or os.environ.get("FASTMCP_HOST") or "127.0.0.1"
bind_port = int(os.environ.get("EMAIL_MCP_PORT") or os.environ.get("FASTMCP_PORT") or "8001")

# OAuth configuration
require_auth = os.environ.get("REQUIRE_AUTH", "").strip().lower() in ("1", "true", "yes")
public_base_url = os.environ.get("PUBLIC_URL", "").strip().rstrip("/")

auth0_domain = os.environ.get("AUTH0_DOMAIN")
auth0_client_id = os.environ.get("AUTH0_CLIENT_ID")
auth0_client_secret = os.environ.get("AUTH0_CLIENT_SECRET")

auth_settings: AuthSettings | None = None
auth_server_provider: Auth0BackedOAuthProvider | None = None

if require_auth:
    if not public_base_url:
        raise RuntimeError("REQUIRE_AUTH=true requires PUBLIC_URL to be set")
    
    if not auth0_domain or not auth0_client_id or not auth0_client_secret:
        raise RuntimeError("REQUIRE_AUTH=true requires AUTH0_DOMAIN, AUTH0_CLIENT_ID, AUTH0_CLIENT_SECRET")
    
    issuer_url = public_base_url + "/"
    
    auth_settings = AuthSettings(
        issuer_url=issuer_url,
        resource_server_url=public_base_url.rstrip("/") + "/mcp",
        client_registration_options=ClientRegistrationOptions(
            enabled=True,
            default_scopes=["email:read", "email:write"],
            valid_scopes=["email:read", "email:write", "email:send"],
        ),
    )
    
    auth_server_provider = Auth0BackedOAuthProvider(
        auth0_domain=auth0_domain,
        auth0_client_id=auth0_client_id,
        auth0_client_secret=auth0_client_secret,
        public_base_url=public_base_url,
    )

# Configure Gmail client to fetch tokens from web app
web_app_url = os.environ.get("WEB_APP_URL", "http://localhost:3000")
internal_api_secret = os.environ.get("INTERNAL_API_SECRET", "")

if internal_api_secret:
    from mcp_server.gmail_client import configure_gmail_client
    configure_gmail_client(web_app_url, internal_api_secret)
else:
    print("[WARN] INTERNAL_API_SECRET not set - Gmail integration disabled")

# Transport security (for ngrok)
def _truthy_env(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in ("1", "true", "yes")

disable_host_check = _truthy_env("DISABLE_DNS_REBINDING")
allowed_hosts_raw = os.environ.get("ALLOWED_HOSTS", "")
allowed_hosts = [h.strip() for h in allowed_hosts_raw.split(",") if h.strip()]

transport_security: TransportSecuritySettings | None = None
if disable_host_check:
    transport_security = TransportSecuritySettings(enable_dns_rebinding_protection=False)
elif allowed_hosts:
    transport_security = TransportSecuritySettings(
        enable_dns_rebinding_protection=True,
        allowed_hosts=allowed_hosts,
        allowed_origins=[],
    )

# ============================================================
# Create FastMCP Server
# ============================================================

mcp = FastMCP(
    name="email-mcp",
    host=bind_host,
    port=bind_port,
    sse_path="/mcp",
    message_path="/mcp/messages",
    streamable_http_path="/mcp",
    stateless_http=True,
    transport_security=transport_security,
    auth=auth_settings,
    auth_server_provider=auth_server_provider,
)

# ============================================================
# Custom Routes (OAuth discovery, health checks)
# ============================================================

@mcp.custom_route("/", methods=["GET"], include_in_schema=False)
async def _root(request):
    """Health check endpoint."""
    return JSONResponse({"status": "ok", "service": "email-mcp"}, status_code=200)


def _get_oauth_issuer() -> str | None:
    """Get OAuth issuer URL if auth is configured."""
    if not require_auth or not public_base_url:
        return None
    return public_base_url.rstrip("/") + "/"


def _oauth_metadata_response():
    """Build OAuth authorization server metadata response."""
    issuer = _get_oauth_issuer()
    if not issuer:
        return JSONResponse({"error": "auth_not_configured"}, status_code=404)
    
    return JSONResponse({
        "issuer": issuer,
        "authorization_endpoint": issuer + "authorize",
        "token_endpoint": issuer + "token",
        "registration_endpoint": issuer + "register",
        "scopes_supported": ["email:read", "email:write", "email:send"],
        "response_types_supported": ["code"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "token_endpoint_auth_methods_supported": ["client_secret_post", "client_secret_basic"],
        "code_challenge_methods_supported": ["S256"],
    })


@mcp.custom_route("/.well-known/oauth-authorization-server", methods=["GET", "OPTIONS"], include_in_schema=False)
async def _oauth_metadata(request):
    """OAuth authorization server metadata (RFC 8414)."""
    return _oauth_metadata_response()


@mcp.custom_route("/.well-known/oauth-authorization-server/mcp", methods=["GET", "OPTIONS"], include_in_schema=False)
async def _oauth_metadata_mcp(request):
    """OAuth authorization server metadata with /mcp suffix (some clients probe this)."""
    return _oauth_metadata_response()


@mcp.custom_route("/mcp/.well-known/oauth-authorization-server", methods=["GET", "OPTIONS"], include_in_schema=False)
async def _oauth_metadata_mcp_prefix(request):
    """OAuth authorization server metadata with /mcp prefix."""
    return _oauth_metadata_response()


@mcp.custom_route("/.well-known/oauth-protected-resource", methods=["GET", "OPTIONS"], include_in_schema=False)
async def _oauth_protected_resource(request):
    """RFC 9449 protected resource metadata."""
    issuer = _get_oauth_issuer()
    if not issuer:
        return JSONResponse({"error": "auth_not_configured"}, status_code=404)
    
    return JSONResponse({
        "resource": public_base_url.rstrip("/") + "/mcp",
        "authorization_servers": [issuer],
        "scopes_supported": ["email:read", "email:write", "email:send"],
    })


@mcp.custom_route("/.well-known/oauth-protected-resource/mcp", methods=["GET", "OPTIONS"], include_in_schema=False)
async def _oauth_protected_resource_mcp(request):
    """RFC 9449 protected resource metadata with /mcp suffix."""
    return await _oauth_protected_resource(request)


@mcp.custom_route("/mcp/.well-known/oauth-protected-resource", methods=["GET", "OPTIONS"], include_in_schema=False)
async def _oauth_protected_resource_mcp_prefix(request):
    """RFC 9449 protected resource metadata with /mcp prefix."""
    return await _oauth_protected_resource(request)


@mcp.custom_route("/.well-known/openid-configuration", methods=["GET", "OPTIONS"], include_in_schema=False)
async def _oidc_discovery(request):
    """OIDC discovery document (some clients probe for this)."""
    issuer = _get_oauth_issuer()
    if not issuer:
        return JSONResponse({"error": "auth_not_configured"}, status_code=404)
    
    return JSONResponse({
        "issuer": issuer,
        "authorization_endpoint": issuer + "authorize",
        "token_endpoint": issuer + "token",
        "registration_endpoint": issuer + "register",
        "response_types_supported": ["code"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "code_challenge_methods_supported": ["S256"],
        "token_endpoint_auth_methods_supported": ["client_secret_post", "client_secret_basic"],
    })


@mcp.custom_route("/auth/callback", methods=["GET"], include_in_schema=False)
async def _auth0_callback(request):
    """Auth0 OAuth callback handler."""
    if auth_server_provider is None:
        return JSONResponse({"error": "auth_not_configured"}, status_code=400)
    
    state = request.query_params.get("state")
    code = request.query_params.get("code")
    
    if not state or not code:
        return JSONResponse({"error": "invalid_callback", "message": "Missing state or code"}, status_code=400)
    
    try:
        redirect_to = await auth_server_provider.complete_auth0_callback(state=state, code=code)
        return RedirectResponse(url=redirect_to, status_code=302)
    except Exception as e:
        return JSONResponse({"error": "callback_failed", "message": str(e)}, status_code=400)


# ============================================================
# Input Schemas (Pydantic models for tool validation)
# ============================================================

class ListEmailsInput(BaseModel):
    label: Optional[str] = Field(None, description="Filter by label (INBOX, IMPORTANT, etc.)")
    category: Optional[str] = Field(None, description="Filter by category (lead, support, vendor_communications)")
    unread_only: bool = Field(False, description="Only show unread emails")
    limit: int = Field(20, ge=1, le=100, description="Maximum emails to return")
    model_config = ConfigDict(extra="forbid")


class EmailIdInput(BaseModel):
    email_id: str = Field(..., description="Email ID")
    model_config = ConfigDict(extra="forbid")


class GenerateReplyInput(BaseModel):
    email_id: str = Field(..., description="Email ID to reply to")
    tone: str = Field("professional", description="Reply tone: professional, friendly, formal")
    include_greeting: bool = Field(True, description="Include greeting in reply")
    model_config = ConfigDict(extra="forbid")


class UpdateDraftInput(BaseModel):
    draft_id: str = Field(..., description="Draft ID")
    body_text: str = Field(..., description="Updated reply text")
    model_config = ConfigDict(extra="forbid")


class CreateDraftInput(BaseModel):
    email_id: str = Field(..., description="Email ID to draft a reply for")
    body_text: str = Field(..., description="Draft reply text")
    to_email: Optional[str] = Field(None, description="Recipient override (defaults to sender)")
    subject: Optional[str] = Field(None, description="Subject override (defaults to 'Re: ...')")
    model_config = ConfigDict(extra="forbid")


class DraftIdInput(BaseModel):
    draft_id: str = Field(..., description="Draft ID")
    model_config = ConfigDict(extra="forbid")


class AddLabelInput(BaseModel):
    email_id: str = Field(..., description="Email ID to add labels to")
    label_ids: List[str] = Field(..., description="List of label IDs to add (e.g., ['IMPORTANT', 'Label_123'])")
    model_config = ConfigDict(extra="forbid")


class RemoveLabelInput(BaseModel):
    email_id: str = Field(..., description="Email ID to remove labels from")
    label_ids: List[str] = Field(..., description="List of label IDs to remove")
    model_config = ConfigDict(extra="forbid")


class CreateLabelInput(BaseModel):
    name: str = Field(..., description="Display name for the new label")
    background_color: Optional[str] = Field(None, description="Hex color for label background (e.g., '#4285f4')")
    text_color: Optional[str] = Field(None, description="Hex color for label text (e.g., '#ffffff')")
    model_config = ConfigDict(extra="forbid")


# Schema registry
EMPTY_OBJECT_SCHEMA: Dict[str, Any] = {
    "type": "object",
    "properties": {},
    "additionalProperties": False,
}

SCHEMAS: Dict[str, Dict[str, Any]] = {
    "list-emails": ListEmailsInput.model_json_schema(),
    "show-email-list": ListEmailsInput.model_json_schema(),
    "get-email": EmailIdInput.model_json_schema(),
    "show-email-detail": EmailIdInput.model_json_schema(),
    "classify-email": EmailIdInput.model_json_schema(),
    "generate-reply": GenerateReplyInput.model_json_schema(),
    "show-reply-composer": EmailIdInput.model_json_schema(),
    "create-draft": CreateDraftInput.model_json_schema(),
    "update-draft": UpdateDraftInput.model_json_schema(),
    "send-reply": DraftIdInput.model_json_schema(),
    "save-draft": DraftIdInput.model_json_schema(),
    # Label tools
    "list-labels": EMPTY_OBJECT_SCHEMA,  # No input required
    "add-label": AddLabelInput.model_json_schema(),
    "remove-label": RemoveLabelInput.model_json_schema(),
    "create-label": CreateLabelInput.model_json_schema(),
}

# Tool annotations (hints for clients)
def _annotation(read_only: bool, destructive: bool = False) -> Dict[str, Any]:
    return {
        "readOnlyHint": read_only,
        "destructiveHint": destructive,
        "openWorldHint": False,
    }

TOOL_ANNOTATIONS: Dict[str, Dict[str, Any]] = {
    "list-emails": _annotation(True),
    "show-email-list": _annotation(True),
    "get-email": _annotation(True),
    "show-email-detail": _annotation(True),
    "classify-email": _annotation(True),
    "generate-reply": _annotation(False),
    "show-reply-composer": _annotation(False),
    "create-draft": _annotation(False),
    "update-draft": _annotation(False),
    "send-reply": _annotation(False, destructive=True),  # Sensitive action!
    "save-draft": _annotation(False),
    # Label tools
    "list-labels": _annotation(True),
    "add-label": _annotation(False),
    "remove-label": _annotation(False),
    "create-label": _annotation(False),
}

# ============================================================
# MCP Tool Registration
# ============================================================

@mcp._mcp_server.list_tools()
async def _list_tools() -> List[types.Tool]:
    """Register all available tools."""
    tools = [
        types.Tool(
            name="list-emails",
            title="List Emails",
            description="List emails from inbox with optional filters",
            inputSchema=SCHEMAS["list-emails"],
            annotations=TOOL_ANNOTATIONS["list-emails"],
        ),
        types.Tool(
            name="show-email-list",
            title="Show Email List",
            description="Display emails in a visual list widget",
            inputSchema=SCHEMAS["show-email-list"],
            annotations=TOOL_ANNOTATIONS["show-email-list"],
        ),
        types.Tool(
            name="get-email",
            title="Get Email",
            description="Get a single email by ID",
            inputSchema=SCHEMAS["get-email"],
            annotations=TOOL_ANNOTATIONS["get-email"],
        ),
        types.Tool(
            name="show-email-detail",
            title="Show Email Detail",
            description="Display email detail with classification",
            inputSchema=SCHEMAS["show-email-detail"],
            annotations=TOOL_ANNOTATIONS["show-email-detail"],
        ),
        types.Tool(
            name="classify-email",
            title="Classify Email",
            description="Classify an email using AI",
            inputSchema=SCHEMAS["classify-email"],
            annotations=TOOL_ANNOTATIONS["classify-email"],
        ),
        types.Tool(
            name="generate-reply",
            title="Generate Reply",
            description="Generate an AI-suggested reply to an email",
            inputSchema=SCHEMAS["generate-reply"],
            annotations=TOOL_ANNOTATIONS["generate-reply"],
        ),
        types.Tool(
            name="show-reply-composer",
            title="Show Reply Composer",
            description="Show reply composer widget with AI-generated reply",
            inputSchema=SCHEMAS["show-reply-composer"],
            annotations=TOOL_ANNOTATIONS["show-reply-composer"],
        ),
        types.Tool(
            name="create-draft",
            title="Create Draft",
            description="Create a draft reply with a provided body",
            inputSchema=SCHEMAS["create-draft"],
            annotations=TOOL_ANNOTATIONS["create-draft"],
        ),
        types.Tool(
            name="update-draft",
            title="Update Draft",
            description="Update a draft reply with edited content",
            inputSchema=SCHEMAS["update-draft"],
            annotations=TOOL_ANNOTATIONS["update-draft"],
        ),
        types.Tool(
            name="send-reply",
            title="Send Reply",
            description="Send a draft reply (requires approval)",
            inputSchema=SCHEMAS["send-reply"],
            annotations=TOOL_ANNOTATIONS["send-reply"],
        ),
        types.Tool(
            name="save-draft",
            title="Save Draft",
            description="Save a draft for later",
            inputSchema=SCHEMAS["save-draft"],
            annotations=TOOL_ANNOTATIONS["save-draft"],
        ),
        # Label tools
        types.Tool(
            name="list-labels",
            title="List Labels",
            description="List all Gmail labels (system and user-created)",
            inputSchema=SCHEMAS["list-labels"],
            annotations=TOOL_ANNOTATIONS["list-labels"],
        ),
        types.Tool(
            name="add-label",
            title="Add Label",
            description="Add one or more labels to an email",
            inputSchema=SCHEMAS["add-label"],
            annotations=TOOL_ANNOTATIONS["add-label"],
        ),
        types.Tool(
            name="remove-label",
            title="Remove Label",
            description="Remove one or more labels from an email",
            inputSchema=SCHEMAS["remove-label"],
            annotations=TOOL_ANNOTATIONS["remove-label"],
        ),
        types.Tool(
            name="create-label",
            title="Create Label",
            description="Create a new Gmail label with optional colors",
            inputSchema=SCHEMAS["create-label"],
            annotations=TOOL_ANNOTATIONS["create-label"],
        ),
    ]
    return tools


# ============================================================
# Tool Call Handler
# ============================================================

def _get_user_subject() -> str:
    """
    Get the authenticated user's subject (ID).
    
    When auth is enabled, this comes from the access token.
    When auth is disabled (local dev), uses a default test user.
    """
    access = get_access_token()
    if access is not None:
        return access.client_id
    # Fallback for local dev without auth
    return "test-user"


async def _call_tool_request(req: types.CallToolRequest) -> types.ServerResult:
    """Handle tool calls and route to appropriate handler."""
    name = req.params.name
    args = req.params.arguments or {}
    user_subject = _get_user_subject()
    
    print(f"[DEBUG] Tool '{name}' called by user: {user_subject}")
    
    try:
        # Email listing
        if name == "list-emails":
            payload = ListEmailsInput.model_validate(args)
            result = await list_emails(
                user_subject=user_subject,
                label=payload.label,
                category=payload.category,
                unread_only=payload.unread_only,
                limit=payload.limit,
            )
            return types.ServerResult(result)
        
        if name == "show-email-list":
            payload = ListEmailsInput.model_validate(args)
            result = await show_email_list(
                user_subject=user_subject,
                label=payload.label,
                category=payload.category,
                unread_only=payload.unread_only,
            )
            return types.ServerResult(result)
        
        # Email detail
        if name == "get-email":
            payload = EmailIdInput.model_validate(args)
            result = await get_email(user_subject=user_subject, email_id=payload.email_id)
            return types.ServerResult(result)
        
        if name == "show-email-detail":
            payload = EmailIdInput.model_validate(args)
            result = await show_email_detail(user_subject=user_subject, email_id=payload.email_id)
            return types.ServerResult(result)
        
        # Classification
        if name == "classify-email":
            payload = EmailIdInput.model_validate(args)
            result = await classify_email(user_subject=user_subject, email_id=payload.email_id)
            return types.ServerResult(result)
        
        # Reply generation
        if name == "generate-reply":
            payload = GenerateReplyInput.model_validate(args)
            result = await generate_reply(
                user_subject=user_subject,
                email_id=payload.email_id,
                tone=payload.tone,
                include_greeting=payload.include_greeting,
            )
            return types.ServerResult(result)
        
        if name == "show-reply-composer":
            payload = EmailIdInput.model_validate(args)
            result = await show_reply_composer(user_subject=user_subject, email_id=payload.email_id)
            return types.ServerResult(result)

        # Draft management
        if name == "create-draft":
            payload = CreateDraftInput.model_validate(args)
            result = await create_draft(
                user_subject=user_subject,
                email_id=payload.email_id,
                body_text=payload.body_text,
                to_email=payload.to_email,
                subject=payload.subject,
            )
            return types.ServerResult(result)

        if name == "update-draft":
            payload = UpdateDraftInput.model_validate(args)
            result = await update_draft(
                user_subject=user_subject,
                draft_id=payload.draft_id,
                body_text=payload.body_text,
            )
            return types.ServerResult(result)
        
        if name == "send-reply":
            payload = DraftIdInput.model_validate(args)
            result = await send_reply(user_subject=user_subject, draft_id=payload.draft_id)
            return types.ServerResult(result)
        
        if name == "save-draft":
            payload = DraftIdInput.model_validate(args)
            result = await save_draft(user_subject=user_subject, draft_id=payload.draft_id)
            return types.ServerResult(result)
        
        # Label tools
        if name == "list-labels":
            result = await list_labels(user_subject=user_subject)
            return types.ServerResult(result)
        
        if name == "add-label":
            payload = AddLabelInput.model_validate(args)
            result = await add_label(
                user_subject=user_subject,
                email_id=payload.email_id,
                label_ids=payload.label_ids,
            )
            return types.ServerResult(result)
        
        if name == "remove-label":
            payload = RemoveLabelInput.model_validate(args)
            result = await remove_label(
                user_subject=user_subject,
                email_id=payload.email_id,
                label_ids=payload.label_ids,
            )
            return types.ServerResult(result)
        
        if name == "create-label":
            payload = CreateLabelInput.model_validate(args)
            result = await create_label(
                user_subject=user_subject,
                name=payload.name,
                background_color=payload.background_color,
                text_color=payload.text_color,
            )
            return types.ServerResult(result)
        
        # Unknown tool
        return types.ServerResult(
            types.CallToolResult(
                content=[types.TextContent(type="text", text=f"Unknown tool: {name}")],
                isError=True,
            )
        )
    
    except ValidationError as e:
        return types.ServerResult(
            types.CallToolResult(
                content=[types.TextContent(type="text", text=f"Invalid input: {e}")],
                isError=True,
            )
        )
    except Exception as e:
        print(f"[ERROR] Tool '{name}' failed: {e}")
        return types.ServerResult(
            types.CallToolResult(
                content=[types.TextContent(type="text", text=f"Error: {e}")],
                isError=True,
            )
        )


# Register the tool call handler
mcp._mcp_server.request_handlers[types.CallToolRequest] = _call_tool_request


# ============================================================
# Main Entry Point
# ============================================================

def main():
    """Run the MCP server."""
    import argparse
    
    parser = argparse.ArgumentParser(description="Email MCP Server")
    parser.add_argument(
        "--stdio",
        action="store_true",
        help="Run over STDIO (for MCP Inspector)",
    )
    args = parser.parse_args()
    
    if args.stdio:
        print("Starting Email MCP Server in STDIO mode (for MCP Inspector)...", file=sys.stderr)
        mcp.run("stdio")
    else:
        print(f"Starting Email MCP Server on http://{bind_host}:{bind_port}", file=sys.stderr)
        if require_auth:
            print(f"  Auth: enabled (Auth0: {auth0_domain})", file=sys.stderr)
            print(f"  Public URL: {public_base_url}", file=sys.stderr)
        else:
            print("  Auth: disabled (local dev mode)", file=sys.stderr)
        mcp.run("streamable-http")


if __name__ == "__main__":
    main()
