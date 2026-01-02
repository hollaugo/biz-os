"""
Auth0-Backed OAuth Provider for MCP Server.

This provider delegates user authentication to Auth0 and issues its own
opaque access/refresh tokens that MCP clients can use.

Flow:
1. MCP client calls /authorize
2. We redirect to Auth0 /authorize
3. User logs in at Auth0
4. Auth0 redirects to /auth/callback with code
5. We exchange code for Auth0 tokens, extract user subject
6. We mint our own MCP authorization code
7. MCP client exchanges that code at /token
8. We return MCP access + refresh tokens

Adapted from tutorials/task-manager-app for biz-in-a-box tutorial.
Simplified to use in-memory storage only (no database).
"""

from __future__ import annotations

import os
import secrets
import time
import json
from datetime import datetime
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Dict, Optional
from urllib.parse import urlencode

import httpx
import jwt
from jwt.algorithms import RSAAlgorithm

from mcp.server.auth.provider import (
    AccessToken,
    AuthorizationCode,
    AuthorizationParams,
    OAuthAuthorizationServerProvider,
    RefreshToken,
    TokenError,
)
from mcp.shared.auth import OAuthClientInformationFull, OAuthToken


@dataclass
class _PendingAuth:
    """Stores pending authorization request while user authenticates at Auth0."""
    client_id: str
    params: AuthorizationParams


class Auth0BackedOAuthProvider(
    OAuthAuthorizationServerProvider[AuthorizationCode, RefreshToken, AccessToken]
):
    """
    OAuth provider for MCP that delegates user authentication to Auth0.

    - MCP client dynamically registers against this server (/register)
    - MCP client redirects user to this server's /authorize
    - We redirect user to Auth0 /authorize
    - Auth0 redirects back to our /auth/callback
    - We mint an OAuth authorization code for the MCP client
    - MCP client exchanges that code at /token for access + refresh tokens

    All state is stored in-memory (suitable for development/tutorials).
    For production, persist in a database.
    """

    def __init__(
        self,
        *,
        auth0_domain: str,
        auth0_client_id: str,
        auth0_client_secret: str,
        public_base_url: str,
    ) -> None:
        self.auth0_domain = auth0_domain.strip().rstrip("/")
        self.auth0_client_id = auth0_client_id
        self.auth0_client_secret = auth0_client_secret
        self.public_base_url = public_base_url.strip().rstrip("/")

        # In-memory stores
        self._clients: Dict[str, OAuthClientInformationFull] = {}
        self._pending: Dict[str, _PendingAuth] = {}  # state_id -> pending auth
        self._auth_codes: Dict[str, AuthorizationCode] = {}  # code -> AuthorizationCode
        self._auth_code_subject: Dict[str, str] = {}  # code -> user subject (Auth0 sub)
        self._access_tokens: Dict[str, AccessToken] = {}  # token -> AccessToken
        self._refresh_tokens: Dict[str, RefreshToken] = {}  # token -> RefreshToken
        
        # Store Auth0 refresh tokens for Token Vault access
        # Key: user_subject, Value: Auth0 refresh token
        self._auth0_refresh_tokens: Dict[str, str] = {}

        # Optional persistence via Supabase
        self._supabase_url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
        self._supabase_service_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()

        # JWKS cache for verifying Auth0 ID tokens
        self._jwks_cache: Optional[Dict[str, Any]] = None
        self._jwks_fetched_at: float = 0.0

    # ========== Client Registration ==========

    async def get_client(self, client_id: str) -> OAuthClientInformationFull | None:
        """Retrieve a registered client by ID."""
        return self._clients.get(client_id)

    async def register_client(self, client_info: OAuthClientInformationFull) -> None:
        """Register a new OAuth client."""
        self._clients[client_info.client_id] = client_info

    # ========== Authorization Flow ==========

    async def authorize(
        self, client: OAuthClientInformationFull, params: AuthorizationParams
    ) -> str:
        """
        Start the authorization flow by redirecting to Auth0.
        Returns the URL to redirect the user to.
        
        Requests offline_access to get a refresh token that can be used
        for Token Vault token exchange.
        """
        # Store the authorization params so we can complete after Auth0 login
        state_id = secrets.token_urlsafe(24)
        self._pending[state_id] = _PendingAuth(client_id=client.client_id, params=params)

        # Build Auth0 authorization URL
        callback = f"{self.public_base_url}/auth/callback"
        auth0_authorize = f"https://{self.auth0_domain}/authorize"
        
        # Request offline_access to get refresh token for Token Vault
        # Also request Gmail scopes via connection_scope for Google social login
        query = {
            "response_type": "code",
            "client_id": self.auth0_client_id,
            "redirect_uri": callback,
            "scope": "openid profile email offline_access",
            "state": state_id,  # Our internal state, round-tripped through Auth0
            # Request Gmail scopes from Google during social login
            "connection_scope": "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.compose",
            # Force Google to issue a federated refresh token for Token Vault
            "prompt": "consent",
            "access_type": "offline",
        }
        
        return f"{auth0_authorize}?{urlencode(query)}"

    async def load_authorization_code(
        self, client: OAuthClientInformationFull, authorization_code: str
    ) -> AuthorizationCode | None:
        """Load and validate an authorization code."""
        ac = self._auth_codes.get(authorization_code)
        if not ac:
            return None
        if ac.client_id != client.client_id:
            return None
        if ac.expires_at < time.time():
            return None
        return ac

    async def exchange_authorization_code(
        self, client: OAuthClientInformationFull, authorization_code: AuthorizationCode
    ) -> OAuthToken:
        """Exchange an authorization code for access + refresh tokens."""
        # Mint opaque tokens for this MCP server
        access = secrets.token_urlsafe(32)
        refresh = secrets.token_urlsafe(32)
        expires_at = int(time.time()) + 60 * 60  # 1 hour
        scopes = authorization_code.scopes

        # Get the authenticated user subject from our mapping
        user_subject = self._auth_code_subject.get(authorization_code.code)
        if not user_subject:
            raise TokenError(
                error="invalid_grant",
                error_description="Unknown authorization code subject"
            )

        # Store access token with user_subject as client_id
        # This allows tools to identify the user
        self._access_tokens[access] = AccessToken(
            token=access,
            client_id=user_subject,  # User identity from Auth0
            scopes=scopes,
            expires_at=expires_at,
            resource=self.public_base_url + "/",
        )
        print(f"[DEBUG] Created access token: {access[:20]}... for user: {user_subject}")
        
        self._refresh_tokens[refresh] = RefreshToken(
            token=refresh,
            client_id=user_subject,
            scopes=scopes,
            expires_at=None,  # Refresh tokens don't expire
        )
        await self._persist_mcp_tokens(
            user_subject=user_subject,
            access_token=access,
            refresh_token=refresh,
            expires_at=expires_at,
            scopes=scopes,
        )

        # Authorization codes are one-time use
        self._auth_codes.pop(authorization_code.code, None)
        self._auth_code_subject.pop(authorization_code.code, None)

        return OAuthToken(
            access_token=access,
            token_type="bearer",
            expires_in=3600,
            refresh_token=refresh,
            scope=" ".join(scopes),
        )

    # ========== Refresh Token Flow ==========

    async def load_refresh_token(
        self, client: OAuthClientInformationFull, refresh_token: str
    ) -> RefreshToken | None:
        """Load a refresh token."""
        rt = self._refresh_tokens.get(refresh_token)
        if rt:
            return rt
        return await self._load_refresh_token_from_supabase(refresh_token)

    async def exchange_refresh_token(
        self,
        client: OAuthClientInformationFull,
        refresh_token: RefreshToken,
        scopes: list[str],
    ) -> OAuthToken:
        """Exchange a refresh token for new access + refresh tokens."""
        # Rotate tokens
        access = secrets.token_urlsafe(32)
        refresh = secrets.token_urlsafe(32)
        expires_at = int(time.time()) + 60 * 60

        requested_scopes = scopes or refresh_token.scopes
        user_subject = refresh_token.client_id

        self._access_tokens[access] = AccessToken(
            token=access,
            client_id=user_subject,
            scopes=requested_scopes,
            expires_at=expires_at,
            resource=self.public_base_url + "/",
        )
        
        self._refresh_tokens[refresh] = RefreshToken(
            token=refresh,
            client_id=user_subject,
            scopes=requested_scopes,
            expires_at=None,
        )
        await self._persist_mcp_tokens(
            user_subject=user_subject,
            access_token=access,
            refresh_token=refresh,
            expires_at=expires_at,
            scopes=requested_scopes,
        )

        # Invalidate old refresh token
        self._refresh_tokens.pop(refresh_token.token, None)

        return OAuthToken(
            access_token=access,
            token_type="bearer",
            expires_in=3600,
            refresh_token=refresh,
            scope=" ".join(requested_scopes),
        )

    # ========== Access Token Verification ==========

    async def load_access_token(self, token: str) -> AccessToken | None:
        """Verify and load an access token."""
        print(f"[DEBUG] load_access_token called with token: {token[:20]}..." if token else "[DEBUG] load_access_token called with empty token")
        print(f"[DEBUG] Known tokens: {list(self._access_tokens.keys())[:3]}...")
        
        at = self._access_tokens.get(token)
        if not at:
            print(f"[DEBUG] Token not found in storage")
            return await self._load_access_token_from_supabase(token)
        if at.expires_at and at.expires_at < int(time.time()):
            print(f"[DEBUG] Token expired")
            return None
        print(f"[DEBUG] Token valid for user: {at.client_id}")
        return at

    async def revoke_token(self, token: str) -> None:
        """Revoke a token (access or refresh)."""
        self._access_tokens.pop(token, None)
        self._refresh_tokens.pop(token, None)
        await self._revoke_token_in_supabase(token)

    # ========== Auth0 Callback Handler ==========

    async def complete_auth0_callback(self, *, state: str, code: str) -> str:
        """
        Complete the Auth0 callback:
        1. Exchange Auth0 code for tokens
        2. Verify Auth0 ID token and extract user subject
        3. Store Auth0 refresh token for Token Vault access
        4. Mint our own authorization code
        5. Return redirect URL for MCP client
        """
        # Retrieve pending authorization
        pending = self._pending.pop(state, None)
        if not pending:
            raise TokenError(
                error="invalid_grant",
                error_description="Unknown or expired state"
            )

        # Exchange Auth0 code for tokens
        callback = f"{self.public_base_url}/auth/callback"
        token_url = f"https://{self.auth0_domain}/oauth/token"

        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.post(
                token_url,
                data={
                    "grant_type": "authorization_code",
                    "client_id": self.auth0_client_id,
                    "client_secret": self.auth0_client_secret,
                    "code": code,
                    "redirect_uri": callback,
                },
            )
            resp.raise_for_status()
            data = resp.json()

        # Extract and verify ID token
        id_token = data.get("id_token")
        if not isinstance(id_token, str):
            raise TokenError(
                error="invalid_grant",
                error_description="Auth0 did not return id_token"
            )

        user_subject = await self._verify_auth0_id_token(id_token)
        
        # Store Auth0 refresh token for Token Vault token exchange
        auth0_refresh_token = data.get("refresh_token")
        if auth0_refresh_token:
            self._auth0_refresh_tokens[user_subject] = auth0_refresh_token
            print(f"[DEBUG] Stored Auth0 refresh token for user: {user_subject}")
            await self._persist_auth0_refresh_token(user_subject, auth0_refresh_token)
        else:
            print(f"[WARN] No refresh token from Auth0 for user: {user_subject}")

        scopes = pending.params.scopes or []
        await self._upsert_connection(user_subject, scopes=scopes)

        # Mint our own authorization code for the MCP client
        mcp_code = secrets.token_urlsafe(24)
        expires_at = time.time() + 60.0  # 1 minute

        self._auth_codes[mcp_code] = AuthorizationCode(
            code=mcp_code,
            scopes=scopes,
            expires_at=expires_at,
            client_id=pending.client_id,
            code_challenge=pending.params.code_challenge,
            redirect_uri=pending.params.redirect_uri,
            redirect_uri_provided_explicitly=pending.params.redirect_uri_provided_explicitly,
            resource=pending.params.resource,
        )
        self._auth_code_subject[mcp_code] = user_subject

        # Build redirect URL for MCP client
        query = {"code": mcp_code}
        if pending.params.state:
            query["state"] = pending.params.state

        redirect_uri = str(pending.params.redirect_uri)
        separator = "&" if "?" in redirect_uri else "?"
        return f"{redirect_uri}{separator}{urlencode(query)}"

    # ========== Auth0 Token Verification ==========

    async def _get_auth0_jwks(self) -> Dict[str, Any]:
        """Fetch Auth0 JWKS (cached for 10 minutes)."""
        now = time.time()
        if self._jwks_cache and (now - self._jwks_fetched_at) < 600:
            return self._jwks_cache

        url = f"https://{self.auth0_domain}/.well-known/jwks.json"
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            jwks = resp.json()

        self._jwks_cache = jwks
        self._jwks_fetched_at = now
        return jwks

    async def _verify_auth0_id_token(self, id_token: str) -> str:
        """
        Verify Auth0 ID token signature and extract user subject.
        Returns the 'sub' claim (user ID).
        """
        header = jwt.get_unverified_header(id_token)
        kid = header.get("kid")
        alg = header.get("alg")
        
        if alg != "RS256" or not kid:
            raise TokenError(
                error="invalid_grant",
                error_description="Invalid id_token header"
            )

        jwks = await self._get_auth0_jwks()
        keys = jwks.get("keys") if isinstance(jwks, dict) else None
        if not isinstance(keys, list):
            raise TokenError(
                error="invalid_grant",
                error_description="Invalid JWKS"
            )

        # Find the signing key
        jwk = next(
            (k for k in keys if isinstance(k, dict) and k.get("kid") == kid),
            None
        )
        if not jwk:
            raise TokenError(
                error="invalid_grant",
                error_description="Unknown signing key"
            )

        # Verify the token
        public_key = RSAAlgorithm.from_jwk(json.dumps(jwk))
        claims = jwt.decode(
            id_token,
            key=public_key,
            algorithms=["RS256"],
            audience=self.auth0_client_id,
            issuer=f"https://{self.auth0_domain}/",
            options={"require": ["exp", "sub"]},
        )

        sub = claims.get("sub")
        if not isinstance(sub, str) or not sub.strip():
            raise TokenError(
                error="invalid_grant",
                error_description="Missing sub claim"
            )

        return sub

    # ========== Token Vault Token Exchange ==========

    async def get_federated_token(
        self, user_subject: str, connection: str = "google-oauth2"
    ) -> Optional[str]:
        """
        Get a federated connection access token (e.g., Google) via Token Vault.
        
        Uses Auth0's token exchange endpoint with the stored refresh token
        to retrieve the third-party access token.
        
        Args:
            user_subject: The Auth0 user ID (e.g., "google-oauth2|123...")
            connection: The Auth0 connection name (default: "google-oauth2")
            
        Returns:
            The federated access token (e.g., Google access token) or None
        """
        auth0_refresh_token = await self._get_auth0_refresh_token(user_subject)
        if not auth0_refresh_token:
            print(f"[WARN] No Auth0 refresh token stored for user: {user_subject}")
            return None
        
        token_url = f"https://{self.auth0_domain}/oauth/token"
        
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                resp = await client.post(
                    token_url,
                    data={
                        "grant_type": "urn:auth0:params:oauth:grant-type:token-exchange:federated-connection-access-token",
                        "client_id": self.auth0_client_id,
                        "client_secret": self.auth0_client_secret,
                        "subject_token_type": "urn:ietf:params:oauth:token-type:refresh_token",
                        "subject_token": auth0_refresh_token,
                        "requested_token_type": "http://auth0.com/oauth/token-type/federated-connection-access-token",
                        "connection": connection,
                    },
                )
                
                if resp.status_code != 200:
                    print(f"[ERROR] Token exchange failed: {resp.status_code} {resp.text}")
                    return None
                
                data = resp.json()
                access_token = data.get("access_token")
                
                if access_token:
                    print(f"[DEBUG] Successfully obtained {connection} token via Token Vault")
                    return access_token
                else:
                    print(f"[WARN] Token exchange response missing access_token: {data}")
                    return None
                    
        except Exception as e:
            print(f"[ERROR] Token exchange error: {e}")
            return None

    def get_auth0_refresh_token(self, user_subject: str) -> Optional[str]:
        """Get the stored Auth0 refresh token for a user."""
        return self._auth0_refresh_tokens.get(user_subject)

    async def _get_auth0_refresh_token(self, user_subject: str) -> Optional[str]:
        if user_subject in self._auth0_refresh_tokens:
            return self._auth0_refresh_tokens.get(user_subject)

        if not self._supabase_url or not self._supabase_service_key:
            return None

        try:
            url = f"{self._supabase_url}/rest/v1/auth0_refresh_tokens"
            async with httpx.AsyncClient(timeout=10) as client:
                resp = await client.get(
                    url,
                    params={"auth0_sub": f"eq.{user_subject}", "select": "refresh_token"},
                    headers={
                        "apikey": self._supabase_service_key,
                        "Authorization": f"Bearer {self._supabase_service_key}",
                    },
                )
            if resp.status_code != 200:
                print(f"[WARN] Failed to read refresh token: {resp.status_code} {resp.text}")
                return None

            data = resp.json()
            if isinstance(data, list) and data:
                token = data[0].get("refresh_token")
                if token:
                    self._auth0_refresh_tokens[user_subject] = token
                return token
        except Exception as e:
            print(f"[WARN] Error reading refresh token from Supabase: {e}")
        return None

    async def _persist_auth0_refresh_token(self, user_subject: str, refresh_token: str) -> None:
        if not self._supabase_url or not self._supabase_service_key:
            return

        payload = {"auth0_sub": user_subject, "refresh_token": refresh_token}
        try:
            url = f"{self._supabase_url}/rest/v1/auth0_refresh_tokens?on_conflict=auth0_sub"
            async with httpx.AsyncClient(timeout=10) as client:
                resp = await client.post(
                    url,
                    headers={
                        "Content-Type": "application/json",
                        "apikey": self._supabase_service_key,
                        "Authorization": f"Bearer {self._supabase_service_key}",
                        "Prefer": "resolution=merge-duplicates",
                    },
                    json=payload,
                )
            if resp.status_code >= 300:
                print(f"[WARN] Failed to persist refresh token: {resp.status_code} {resp.text}")
        except Exception as e:
            print(f"[WARN] Error persisting refresh token to Supabase: {e}")

    def _expires_at_iso(self, expires_at: int | None) -> str | None:
        if not expires_at:
            return None
        return datetime.utcfromtimestamp(expires_at).replace(microsecond=0).isoformat() + "Z"

    def _parse_expires_at(self, value: str | None) -> int | None:
        if not value:
            return None
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
            return int(parsed.timestamp())
        except Exception:
            return None

    async def _persist_mcp_tokens(
        self,
        *,
        user_subject: str,
        access_token: str,
        refresh_token: str,
        expires_at: int | None,
        scopes: list[str],
    ) -> None:
        if not self._supabase_url or not self._supabase_service_key:
            return

        payload = {
            "auth0_sub": user_subject,
            "access_token": access_token,
            "refresh_token": refresh_token,
            "expires_at": self._expires_at_iso(expires_at),
            "scopes": scopes,
        }

        try:
            url = f"{self._supabase_url}/rest/v1/mcp_tokens?on_conflict=auth0_sub"
            async with httpx.AsyncClient(timeout=10) as client:
                resp = await client.post(
                    url,
                    headers={
                        "Content-Type": "application/json",
                        "apikey": self._supabase_service_key,
                        "Authorization": f"Bearer {self._supabase_service_key}",
                        "Prefer": "resolution=merge-duplicates",
                    },
                    json=payload,
                )
            if resp.status_code >= 300:
                print(f"[WARN] Failed to persist MCP tokens: {resp.status_code} {resp.text}")
        except Exception as e:
            print(f"[WARN] Error persisting MCP tokens to Supabase: {e}")

    async def _load_access_token_from_supabase(self, token: str) -> AccessToken | None:
        if not self._supabase_url or not self._supabase_service_key:
            return None

        try:
            url = f"{self._supabase_url}/rest/v1/mcp_tokens"
            async with httpx.AsyncClient(timeout=10) as client:
                resp = await client.get(
                    url,
                    params={"access_token": f"eq.{token}", "select": "auth0_sub,expires_at,scopes"},
                    headers={
                        "apikey": self._supabase_service_key,
                        "Authorization": f"Bearer {self._supabase_service_key}",
                    },
                )

            if resp.status_code != 200:
                print(f"[WARN] Failed to load access token: {resp.status_code} {resp.text}")
                return None

            data = resp.json()
            if not isinstance(data, list) or not data:
                return None

            row = data[0]
            user_subject = row.get("auth0_sub")
            scopes = row.get("scopes") or []
            expires_at = self._parse_expires_at(row.get("expires_at"))
            if not user_subject:
                return None

            at = AccessToken(
                token=token,
                client_id=user_subject,
                scopes=scopes,
                expires_at=expires_at,
                resource=self.public_base_url + "/",
            )
            self._access_tokens[token] = at
            return at
        except Exception as e:
            print(f"[WARN] Error loading access token from Supabase: {e}")
            return None

    async def _load_refresh_token_from_supabase(self, refresh_token: str) -> RefreshToken | None:
        if not self._supabase_url or not self._supabase_service_key:
            return None

        try:
            url = f"{self._supabase_url}/rest/v1/mcp_tokens"
            async with httpx.AsyncClient(timeout=10) as client:
                resp = await client.get(
                    url,
                    params={"refresh_token": f"eq.{refresh_token}", "select": "auth0_sub,scopes"},
                    headers={
                        "apikey": self._supabase_service_key,
                        "Authorization": f"Bearer {self._supabase_service_key}",
                    },
                )

            if resp.status_code != 200:
                print(f"[WARN] Failed to load refresh token: {resp.status_code} {resp.text}")
                return None

            data = resp.json()
            if not isinstance(data, list) or not data:
                return None

            row = data[0]
            user_subject = row.get("auth0_sub")
            scopes = row.get("scopes") or []
            if not user_subject:
                return None

            rt = RefreshToken(
                token=refresh_token,
                client_id=user_subject,
                scopes=scopes,
                expires_at=None,
            )
            self._refresh_tokens[refresh_token] = rt
            return rt
        except Exception as e:
            print(f"[WARN] Error loading refresh token from Supabase: {e}")
            return None

    async def _revoke_token_in_supabase(self, token: str) -> None:
        if not self._supabase_url or not self._supabase_service_key:
            return

        try:
            url = f"{self._supabase_url}/rest/v1/mcp_tokens"
            async with httpx.AsyncClient(timeout=10) as client:
                await client.delete(
                    url,
                    params={"access_token": f"eq.{token}"},
                    headers={
                        "apikey": self._supabase_service_key,
                        "Authorization": f"Bearer {self._supabase_service_key}",
                    },
                )
        except Exception as e:
            print(f"[WARN] Error revoking token in Supabase: {e}")

    async def _upsert_connection(self, user_subject: str, *, scopes: list[str]) -> None:
        if not self._supabase_url or not self._supabase_service_key:
            return

        headers = {
            "Content-Type": "application/json",
            "apikey": self._supabase_service_key,
            "Authorization": f"Bearer {self._supabase_service_key}",
        }

        user_id = None
        try:
            user_payload = {"auth0_sub": user_subject}
            url = f"{self._supabase_url}/rest/v1/users?on_conflict=auth0_sub&select=id"
            async with httpx.AsyncClient(timeout=10) as client:
                resp = await client.post(
                    url,
                    headers={**headers, "Prefer": "resolution=merge-duplicates,return=representation"},
                    json=user_payload,
                )

            if resp.status_code < 300:
                data = resp.json()
                if isinstance(data, list) and data:
                    user_id = data[0].get("id")
            else:
                print(f"[WARN] User upsert failed: {resp.status_code} {resp.text}")
        except Exception as e:
            print(f"[WARN] Error upserting user in Supabase: {e}")

        if not user_id:
            try:
                url = f"{self._supabase_url}/rest/v1/users"
                async with httpx.AsyncClient(timeout=10) as client:
                    resp = await client.get(
                        url,
                        params={"auth0_sub": f"eq.{user_subject}", "select": "id"},
                        headers=headers,
                    )
                if resp.status_code < 300:
                    data = resp.json()
                    if isinstance(data, list) and data:
                        user_id = data[0].get("id")
                else:
                    print(f"[WARN] User lookup failed: {resp.status_code} {resp.text}")
            except Exception as e:
                print(f"[WARN] Error looking up user in Supabase: {e}")

        if not user_id:
            print("[WARN] Could not resolve user_id for connection upsert")
            return

        connection_payload = {
            "user_id": user_id,
            "provider": "gmail",
            "status": "connected",
            "scopes": scopes,
            "connected_at": datetime.utcnow().replace(microsecond=0).isoformat() + "Z",
        }

        try:
            url = f"{self._supabase_url}/rest/v1/connections?on_conflict=user_id,provider"
            async with httpx.AsyncClient(timeout=10) as client:
                resp = await client.post(
                    url,
                    headers={**headers, "Prefer": "resolution=merge-duplicates"},
                    json=connection_payload,
                )
            if resp.status_code >= 300:
                print(f"[WARN] Connection upsert failed: {resp.status_code} {resp.text}")
        except Exception as e:
            print(f"[WARN] Error upserting connection in Supabase: {e}")
