"""
Gmail API Client for Biz-in-a-Box.

This client retrieves Gmail OAuth tokens from Auth0 Token Vault when
configured, and falls back to the web app's token store.

Flow:
1. User connects Gmail in web app (/connections page)
2. Auth0 Token Vault stores a refresh token per user
3. MCP server exchanges the refresh token for a Google access token
4. Falls back to the web app token endpoint if vault is unavailable

Requirements:
- Web app running with Gmail connections enabled
- INTERNAL_API_SECRET set in both web app and MCP server
- WEB_APP_URL set in MCP server environment
"""

from __future__ import annotations

import os
import base64
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Dict, List, Optional
from email.utils import parseaddr

import httpx

# Gmail API
from googleapiclient.discovery import build
from google.oauth2.credentials import Credentials


@dataclass
class GmailMessage:
    """Represents a Gmail message."""
    id: str
    thread_id: str
    from_email: str
    from_name: str
    to_email: str
    subject: str
    snippet: str
    body_text: str
    body_html: Optional[str]
    received_at: datetime
    is_read: bool
    is_starred: bool
    labels: List[str]

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "thread_id": self.thread_id,
            "from_email": self.from_email,
            "from_name": self.from_name,
            "to_email": self.to_email,
            "subject": self.subject,
            "snippet": self.snippet,
            "body_text": self.body_text,
            "body_html": self.body_html,
            "received_at": self.received_at.isoformat(),
            "is_read": self.is_read,
            "is_starred": self.is_starred,
            "labels": self.labels,
        }


class TokenVaultError(Exception):
    """Error retrieving Gmail token."""
    pass


# Configuration from environment
_web_app_url: str = ""
_internal_secret: str = ""


def configure_gmail_client(web_app_url: str, internal_secret: str) -> None:
    """Configure the Gmail client with web app connection details."""
    global _web_app_url, _internal_secret
    _web_app_url = web_app_url.rstrip("/")
    _internal_secret = internal_secret
    print(f"[DEBUG] GmailClient configured with web app: {_web_app_url}")


@dataclass
class GmailTokens:
    """Container for Gmail OAuth tokens."""
    access_token: str
    refresh_token: Optional[str] = None


async def _get_auth0_refresh_token_from_supabase(user_subject: str) -> Optional[str]:
    supabase_url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
    service_role_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()

    if not supabase_url or not service_role_key:
        return None

    try:
        url = f"{supabase_url}/rest/v1/auth0_refresh_tokens"
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(
                url,
                params={"auth0_sub": f"eq.{user_subject}", "select": "refresh_token"},
                headers={
                    "apikey": service_role_key,
                    "Authorization": f"Bearer {service_role_key}",
                },
            )
        if resp.status_code != 200:
            print(f"[WARN] Supabase refresh token lookup failed: {resp.status_code} {resp.text}")
            return None

        data = resp.json()
        if isinstance(data, list) and data:
            token = data[0].get("refresh_token")
            return token if token else None
    except Exception as e:
        print(f"[WARN] Supabase refresh token lookup error: {e}")
    return None


async def get_gmail_token_from_auth0_vault(user_subject: str) -> Optional[GmailTokens]:
    """
    Exchange Auth0 refresh token for a Google access token via Token Vault.
    Requires AUTH0_DOMAIN/CLIENT_ID/CLIENT_SECRET + Supabase refresh token storage.
    """
    auth0_domain = os.environ.get("AUTH0_DOMAIN", "").strip().rstrip("/")
    auth0_client_id = os.environ.get("AUTH0_CLIENT_ID", "").strip()
    auth0_client_secret = os.environ.get("AUTH0_CLIENT_SECRET", "").strip()
    connection = os.environ.get("AUTH0_TOKEN_VAULT_CONNECTION", "google-oauth2")

    if not auth0_domain or not auth0_client_id or not auth0_client_secret:
        return None

    refresh_token = await _get_auth0_refresh_token_from_supabase(user_subject)
    if not refresh_token:
        print(f"[WARN] No Auth0 refresh token for user: {user_subject}")
        return None

    token_url = f"https://{auth0_domain}/oauth/token"

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.post(
                token_url,
                data={
                    "grant_type": "urn:auth0:params:oauth:grant-type:token-exchange:federated-connection-access-token",
                    "client_id": auth0_client_id,
                    "client_secret": auth0_client_secret,
                    "subject_token_type": "urn:ietf:params:oauth:token-type:refresh_token",
                    "subject_token": refresh_token,
                    "requested_token_type": "http://auth0.com/oauth/token-type/federated-connection-access-token",
                    "connection": connection,
                },
            )

        if resp.status_code != 200:
            print(f"[ERROR] Token Vault exchange failed: {resp.status_code} {resp.text}")
            return None

        data = resp.json()
        access_token = data.get("access_token")
        if access_token:
            print(f"[DEBUG] Token Vault exchange ok for user: {user_subject}")
            return GmailTokens(access_token=access_token)
        print(f"[WARN] Token Vault response missing access_token: {data}")
        return None
    except Exception as e:
        print(f"[ERROR] Token Vault exchange error: {e}")
        return None


async def get_gmail_token_from_web_app(user_subject: str) -> Optional[GmailTokens]:
    """
    Get Gmail tokens from the web app's token store.
    
    The web app stores Gmail tokens when users connect their accounts
    via the /connections page.
    
    Args:
        user_subject: The Auth0 user ID (e.g., "google-oauth2|123...")
        
    Returns:
        GmailTokens with access_token and refresh_token, or None if not connected
    """
    if not _web_app_url or not _internal_secret:
        print("[WARN] Gmail client not configured - call configure_gmail_client() first")
        return None
    
    try:
        url = f"{_web_app_url}/api/connections/gmail/token"
        
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                url,
                params={"user_subject": user_subject},
                headers={"X-Internal-Secret": _internal_secret},
            )
            
            if response.status_code == 404:
                print(f"[INFO] Gmail not connected for user: {user_subject}")
                return None
            
            if response.status_code == 401:
                data = response.json()
                error = data.get("error", "unknown")
                if error == "token_expired":
                    print(f"[WARN] Gmail token expired for user: {user_subject}")
                else:
                    print(f"[ERROR] Unauthorized: {data}")
                return None
            
            if response.status_code != 200:
                print(f"[ERROR] Failed to get Gmail token: {response.status_code} {response.text}")
                return None
            
            data = response.json()
            access_token = data.get("accessToken")
            refresh_token = data.get("refreshToken")
            
            if access_token:
                print(f"[DEBUG] Got Gmail token for user: {user_subject}")
                return GmailTokens(access_token=access_token, refresh_token=refresh_token)
            else:
                print(f"[WARN] No access token in response for user: {user_subject}")
                return None
                
    except Exception as e:
        print(f"[ERROR] Failed to get Gmail token from web app: {e}")
        return None


# Alias for backwards compatibility (returns just access_token string)
async def get_gmail_token_via_token_exchange(user_subject: str) -> Optional[str]:
    """Legacy alias that returns just the access token string."""
    tokens = await get_gmail_token_from_web_app(user_subject)
    return tokens.access_token if tokens else None


class GmailClient:
    """
    Gmail API client that fetches tokens from the web app's token store.
    
    The web app stores Gmail tokens when users connect their accounts
    via the /connections page.
    
    Usage:
        tokens = await get_gmail_token_from_web_app(user_id)
        if tokens:
            messages = await gmail_client.list_messages(tokens, max_results=10)
    """

    def __init__(self) -> None:
        """Initialize the Gmail client."""
        print("[DEBUG] GmailClient initialized")

    def _build_gmail_service(self, tokens: GmailTokens):
        """Build Gmail API service with credentials.
        
        Args:
            tokens: GmailTokens containing access_token and optionally refresh_token
        """
        # Get Google OAuth client credentials from environment
        # These are needed for token refresh
        google_client_id = os.environ.get("GOOGLE_CLIENT_ID", "")
        google_client_secret = os.environ.get("GOOGLE_CLIENT_SECRET", "")
        
        # Create credentials with all necessary fields for refresh
        credentials = Credentials(
            token=tokens.access_token,
            refresh_token=tokens.refresh_token,
            token_uri="https://oauth2.googleapis.com/token",
            client_id=google_client_id,
            client_secret=google_client_secret,
        )
        
        print(f"[DEBUG] Building Gmail service with refresh_token: {'yes' if tokens.refresh_token else 'no'}")
        return build("gmail", "v1", credentials=credentials, cache_discovery=False)

    async def list_messages(
        self,
        tokens: GmailTokens,
        max_results: int = 20,
        label_ids: Optional[List[str]] = None,
        query: Optional[str] = None,
    ) -> List[GmailMessage]:
        """
        List Gmail messages.
        
        Args:
            tokens: GmailTokens with access_token and optionally refresh_token
            max_results: Maximum messages to return
            label_ids: Filter by label IDs (e.g., ["INBOX", "UNREAD"])
            query: Gmail search query
        
        Returns:
            List of GmailMessage objects
        """
        service = self._build_gmail_service(tokens)
        
        # Build request parameters
        params: Dict[str, Any] = {
            "userId": "me",
            "maxResults": max_results,
        }
        if label_ids:
            params["labelIds"] = label_ids
        if query:
            params["q"] = query
        
        # List messages (returns IDs only)
        result = service.users().messages().list(**params).execute()
        message_refs = result.get("messages", [])
        
        # Fetch full message details
        messages = []
        for ref in message_refs:
            try:
                msg = await self._get_message_details(service, ref["id"])
                if msg:
                    messages.append(msg)
            except Exception as e:
                print(f"[WARN] Failed to fetch message {ref['id']}: {e}")
        
        return messages

    async def _get_message_details(
        self, service, message_id: str
    ) -> Optional[GmailMessage]:
        """Fetch and parse a single message."""
        msg = service.users().messages().get(
            userId="me",
            id=message_id,
            format="full",
        ).execute()
        
        # Parse headers
        headers = {h["name"].lower(): h["value"] for h in msg.get("payload", {}).get("headers", [])}
        
        from_header = headers.get("from", "")
        from_name, from_email = parseaddr(from_header)
        if not from_name:
            from_name = from_email
        
        to_header = headers.get("to", "")
        _, to_email = parseaddr(to_header)
        
        subject = headers.get("subject", "(no subject)")
        
        # Parse date
        date_str = headers.get("date", "")
        try:
            from email.utils import parsedate_to_datetime
            received_at = parsedate_to_datetime(date_str)
        except Exception:
            received_at = datetime.utcnow()
        
        # Get body
        body_text, body_html = self._extract_body(msg.get("payload", {}))
        
        # Get labels
        labels = msg.get("labelIds", [])
        is_read = "UNREAD" not in labels
        is_starred = "STARRED" in labels
        
        return GmailMessage(
            id=msg["id"],
            thread_id=msg["threadId"],
            from_email=from_email,
            from_name=from_name,
            to_email=to_email,
            subject=subject,
            snippet=msg.get("snippet", ""),
            body_text=body_text,
            body_html=body_html,
            received_at=received_at,
            is_read=is_read,
            is_starred=is_starred,
            labels=labels,
        )

    def _extract_body(self, payload: Dict) -> tuple[str, Optional[str]]:
        """Extract text and HTML body from message payload."""
        body_text = ""
        body_html = None
        
        def process_part(part: Dict):
            nonlocal body_text, body_html
            
            mime_type = part.get("mimeType", "")
            body = part.get("body", {})
            data = body.get("data", "")
            
            if data:
                decoded = base64.urlsafe_b64decode(data).decode("utf-8", errors="replace")
                if mime_type == "text/plain" and not body_text:
                    body_text = decoded
                elif mime_type == "text/html" and not body_html:
                    body_html = decoded
            
            # Recursively process nested parts
            for sub_part in part.get("parts", []):
                process_part(sub_part)
        
        process_part(payload)
        
        # If no plain text but have HTML, strip tags for text version
        if not body_text and body_html:
            import re
            body_text = re.sub(r'<[^>]+>', '', body_html)[:1000]
        
        return body_text, body_html

    async def get_message(self, tokens: GmailTokens, message_id: str) -> Optional[GmailMessage]:
        """Get a single message by ID."""
        service = self._build_gmail_service(tokens)
        return await self._get_message_details(service, message_id)

    async def send_message(
        self,
        tokens: GmailTokens,
        to: str,
        subject: str,
        body: str,
        thread_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Send an email via Gmail API.
        
        Args:
            tokens: GmailTokens with access_token and optionally refresh_token
            to: Recipient email address
            subject: Email subject
            body: Email body (plain text)
            thread_id: Optional thread ID for replies
        
        Returns:
            Gmail API response
        """
        import base64
        from email.mime.text import MIMEText
        
        service = self._build_gmail_service(tokens)
        
        # Create message
        message = MIMEText(body)
        message["to"] = to
        message["subject"] = subject
        
        raw = base64.urlsafe_b64encode(message.as_bytes()).decode("utf-8")
        
        body_data: Dict[str, Any] = {"raw": raw}
        if thread_id:
            body_data["threadId"] = thread_id
        
        result = service.users().messages().send(
            userId="me",
            body=body_data,
        ).execute()
        
        return result

    async def create_draft(
        self,
        tokens: GmailTokens,
        to: str,
        subject: str,
        body: str,
        thread_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Create a draft email in Gmail.
        
        Returns:
            Gmail API draft response
        """
        import base64
        from email.mime.text import MIMEText
        
        service = self._build_gmail_service(tokens)
        
        message = MIMEText(body)
        message["to"] = to
        message["subject"] = subject
        
        raw = base64.urlsafe_b64encode(message.as_bytes()).decode("utf-8")
        
        message_body: Dict[str, Any] = {"raw": raw}
        if thread_id:
            message_body["threadId"] = thread_id
        
        result = service.users().drafts().create(
            userId="me",
            body={"message": message_body},
        ).execute()
        
        return result


# Lazy-initialized client instance
_gmail_client: Optional[GmailClient] = None


def get_gmail_client() -> GmailClient:
    """Get the Gmail client instance (creates lazily)."""
    global _gmail_client
    if _gmail_client is None:
        _gmail_client = GmailClient()
    return _gmail_client
