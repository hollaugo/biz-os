"""
Email Tools for the Email MCP Server.

Provides tools for listing, viewing, classifying emails
and generating/sending replies.

Uses Gmail API via Auth0 Token Vault when available.
Returns errors if Gmail is not connected or the API fails.
"""

from __future__ import annotations

from datetime import datetime
from typing import Optional, List, Dict, Any

import mcp.types as types

# Mock data store (fallback)
from mcp_server.memory_store import email_store, EmailCategory, Email

# Real Gmail client
from mcp_server.gmail_client import (
    get_gmail_client,
    get_gmail_token_from_auth0_vault,
    get_gmail_token_from_web_app,
    GmailMessage,
    GmailTokens,
    TokenVaultError,
)


def _iso_now() -> str:
    """Return current UTC timestamp in ISO format."""
    return datetime.utcnow().replace(microsecond=0).isoformat() + "Z"

async def _get_gmail_tokens(user_subject: str) -> Optional[GmailTokens]:
    """
    Try to get Gmail tokens from Auth0 Token Vault first,
    then fall back to the web app's token store.
    Returns None if unavailable.
    """
    try:
        tokens = await get_gmail_token_from_auth0_vault(user_subject)
        if tokens:
            print(f"[DEBUG] Got Gmail tokens via Token Vault for {user_subject}")
            return tokens
    except Exception as e:
        print(f"[WARN] Token Vault exchange failed: {e}")

    try:
        # Get tokens from web app fallback
        tokens = await get_gmail_token_from_web_app(user_subject)
        if tokens:
            print(f"[DEBUG] Got Gmail tokens for {user_subject}")
        return tokens
    except TokenVaultError as e:
        print(f"[INFO] Gmail tokens unavailable for {user_subject}: {e}")
        return None
    except Exception as e:
        print(f"[WARN] Failed to get Gmail tokens: {e}")
        return None


def _gmail_to_dict(msg: GmailMessage, *, include_body: bool = True) -> Dict[str, Any]:
    """Convert GmailMessage to dict format matching our Email model."""
    return {
        "id": msg.id,
        "thread_id": msg.thread_id,
        "from_email": msg.from_email,
        "from_name": msg.from_name,
        "to_email": msg.to_email,
        "subject": msg.subject,
        "snippet": msg.snippet,
        "body_text": msg.body_text if include_body else "",
        "body_html": msg.body_html if include_body else None,
        "received_at": msg.received_at.isoformat(),
        "is_read": msg.is_read,
        "is_starred": msg.is_starred,
        "labels": msg.labels,
        "category": None,  # Will be classified separately
        "classification_confidence": None,
    }


# ========== Email List Tools ==========

async def list_emails(
    *,
    user_subject: str,
    label: Optional[str] = None,
    category: Optional[str] = None,
    unread_only: bool = False,
    limit: int = 20,
) -> types.CallToolResult:
    """
    List emails for the current user.
    """
    gmail_tokens = await _get_gmail_tokens(user_subject)

    if not gmail_tokens:
        return types.CallToolResult(
            content=[
                types.TextContent(
                    type="text",
                    text="Gmail not connected. Connect your account to list emails.",
                )
            ],
            structuredContent={
                "error": "gmail_not_connected",
                "source": "gmail",
            },
            isError=True,
        )

    try:
        # Build Gmail query
        label_ids = None
        
        if label:
            label_ids = [label.upper()]
        if unread_only:
            if label_ids:
                label_ids.append("UNREAD")
            else:
                label_ids = ["UNREAD"]
        
        # Fetch from Gmail
        messages = await get_gmail_client().list_messages(
            gmail_tokens,
            max_results=limit,
            label_ids=label_ids,
        )
        
        email_list = [_gmail_to_dict(m, include_body=False) for m in messages]
        unread_count = sum(1 for m in messages if not m.is_read)
        
        return types.CallToolResult(
            content=[
                types.TextContent(
                    type="text",
                    text=f"Found {len(email_list)} emails from Gmail ({unread_count} unread).",
                )
            ],
            structuredContent={
                "emails": email_list,
                "total_count": len(email_list),
                "unread_count": unread_count,
                "source": "gmail",
                "generated_at": _iso_now(),
            },
        )
    except Exception as e:
        print(f"[WARN] Gmail API failed: {e}")
        return types.CallToolResult(
            content=[
                types.TextContent(
                    type="text",
                    text=f"Gmail API failed to list emails: {e}",
                )
            ],
            structuredContent={
                "error": "gmail_list_failed",
                "source": "gmail",
            },
            isError=True,
        )


async def show_email_list(
    *,
    user_subject: str,
    label: Optional[str] = None,
    category: Optional[str] = None,
    unread_only: bool = False,
) -> types.CallToolResult:
    """
    Show emails in a visual list widget.
    """
    result = await list_emails(
        user_subject=user_subject,
        label=label,
        category=category,
        unread_only=unread_only,
        limit=50,
    )
    
    return types.CallToolResult(
        content=[
            types.TextContent(
                type="text",
                text="Here's your inbox.",
            )
        ],
        structuredContent=result.structuredContent,
    )


# ========== Email Detail Tools ==========

async def get_email(
    *,
    user_subject: str,
    email_id: str,
) -> types.CallToolResult:
    """
    Get a single email by ID.
    """
    gmail_tokens = await _get_gmail_tokens(user_subject)

    if not gmail_tokens:
        return types.CallToolResult(
            content=[types.TextContent(type="text", text="Gmail not connected.")],
            structuredContent={
                "error": "gmail_not_connected",
                "source": "gmail",
            },
            isError=True,
        )

    try:
        message = await get_gmail_client().get_message(gmail_tokens, email_id)
        if not message:
            return types.CallToolResult(
                content=[types.TextContent(type="text", text="Email not found in Gmail.")],
                structuredContent={
                    "error": "gmail_not_found",
                    "source": "gmail",
                },
                isError=True,
            )
        return types.CallToolResult(
            content=[
                types.TextContent(
                    type="text",
                    text=f"Email from {message.from_name}: {message.subject}",
                )
            ],
            structuredContent={
                "email": _gmail_to_dict(message, include_body=True),
                "source": "gmail",
            },
        )
    except Exception as e:
        print(f"[WARN] Gmail get_message failed: {e}")
        return types.CallToolResult(
            content=[types.TextContent(type="text", text=f"Gmail API failed: {e}")],
            structuredContent={
                "error": "gmail_get_failed",
                "source": "gmail",
            },
            isError=True,
        )


async def show_email_detail(
    *,
    user_subject: str,
    email_id: str,
) -> types.CallToolResult:
    """
    Show email detail in a visual widget.
    Includes classification and suggested actions.
    """
    result = await get_email(user_subject=user_subject, email_id=email_id)
    
    if result.isError:
        return result
    
    email = result.structuredContent["email"]
    
    # Add suggested actions based on category
    suggested_actions = []
    category = email.get("category")
    
    if category == "lead":
        suggested_actions = ["draft_reply", "schedule_call", "qualify"]
    elif category == "support":
        suggested_actions = ["draft_reply", "request_details", "escalate"]
    elif category == "vendor_communications":
        suggested_actions = ["review", "file", "acknowledge"]
    else:
        suggested_actions = ["draft_reply", "archive"]
    
    return types.CallToolResult(
        content=[
            types.TextContent(
                type="text",
                text=f"Showing email from {email['from_name']}.",
            )
        ],
        structuredContent={
            "email": email,
            "suggested_actions": suggested_actions,
            "source": result.structuredContent.get("source", "mock"),
            "generated_at": _iso_now(),
        },
    )


# ========== Classification Tools ==========

async def classify_email(
    *,
    user_subject: str,
    email_id: str,
) -> types.CallToolResult:
    """
    Classify an email using AI.
    
    In production, this would call an LLM to classify.
    For the tutorial, we use a lightweight keyword classifier.
    """
    result = await get_email(user_subject=user_subject, email_id=email_id)
    
    if result.isError:
        return result
    
    email = result.structuredContent["email"]
    
    # In production: call LLM for classification
    # For demo: use existing classification or infer from content
    category = email.get("category")
    confidence = email.get("classification_confidence")
    
    if not category:
        subject = email.get("subject", "").lower()
        body = email.get("body_text", "").lower()
        content = subject + " " + body

        lead_keywords = [
            "pricing",
            "quote",
            "proposal",
            "demo",
            "interested",
            "sales",
            "trial",
            "partnership",
        ]
        support_keywords = [
            "help",
            "support",
            "issue",
            "bug",
            "error",
            "problem",
            "failed",
            "unable",
        ]
        vendor_keywords = [
            "invoice",
            "receipt",
            "payment",
            "renewal",
            "contract",
            "vendor",
            "purchase",
            "bill",
        ]

        if any(word in content for word in lead_keywords):
            category = "lead"
            confidence = 0.78
        elif any(word in content for word in support_keywords):
            category = "support"
            confidence = 0.8
        elif any(word in content for word in vendor_keywords):
            category = "vendor_communications"
            confidence = 0.82
        else:
            category = "support"
            confidence = 0.45
    
    return types.CallToolResult(
        content=[
            types.TextContent(
                type="text",
                text=f"Email classified as: {category} (confidence: {confidence:.0%})",
            )
        ],
        structuredContent={
            "email_id": email_id,
            "category": category,
            "confidence": confidence,
            "classification_details": {
                "lead": category == "lead",
                "support": category == "support",
                "vendor_communications": category == "vendor_communications",
                "needs_response": category in ["lead", "support", "vendor_communications"],
            },
        },
    )


# ========== Reply Tools ==========

async def generate_reply(
    *,
    user_subject: str,
    email_id: str,
    tone: str = "professional",
    include_greeting: bool = True,
) -> types.CallToolResult:
    """
    Generate an AI-suggested reply to an email.
    """
    result = await get_email(user_subject=user_subject, email_id=email_id)
    
    if result.isError:
        return result
    
    email = result.structuredContent["email"]
    
    # Get or infer category for reply generation
    classify_result = await classify_email(user_subject=user_subject, email_id=email_id)
    category = classify_result.structuredContent.get("category", "other")
    
    # Generate reply based on category
    from_name = email.get("from_name", "there")
    first_name = from_name.split()[0] if from_name else "there"
    greeting = f"Hi {first_name},\n\n" if include_greeting else ""
    
    if category == "lead":
        body = f"""{greeting}Thanks for reaching out! I'd love to learn more about your needs and share how we can help.

Are you available for a quick 20-minute call this week? If you share your goals and timeline, I can prepare a tailored overview and pricing options.

Best regards"""
    
    elif category == "support":
        body = f"""{greeting}Thanks for flagging this. I'm looking into the issue now.

Could you share any error details, screenshots, or the exact steps that led to the problem? That will help me resolve this quickly.

I’ll follow up shortly with next steps.

Best regards"""
    
    elif category == "vendor_communications":
        body = f"""{greeting}Thanks for the update. I've received this and will review it on my end.

If there are any deadlines or required actions, please let me know and I’ll prioritize accordingly.

Best regards"""
    
    else:
        body = f"""{greeting}Thank you for your email. I've received it and will review the details.

I'll get back to you soon with my response.

Best regards"""
    
    # Store draft
    draft = email_store.create_draft(
        user_subject=user_subject,
        email_id=email_id,
        to_email=email.get("from_email", ""),
        subject=f"Re: {email.get('subject', '')}",
        body_text=body,
    )
    
    return types.CallToolResult(
        content=[
            types.TextContent(
                type="text",
                text=f"Generated reply draft for email from {email.get('from_name', 'sender')}.",
            )
        ],
        structuredContent={
            "draft": draft.to_dict(),
            "original_email": {
                "id": email.get("id"),
                "thread_id": email.get("thread_id"),
                "from_name": email.get("from_name"),
                "from_email": email.get("from_email"),
                "subject": email.get("subject"),
            },
            "tone": tone,
            "category_used": category,
            "generated_at": _iso_now(),
        },
    )


async def show_reply_composer(
    *,
    user_subject: str,
    email_id: str,
) -> types.CallToolResult:
    """
    Show the reply composer widget with AI-generated reply.
    """
    result = await generate_reply(
        user_subject=user_subject,
        email_id=email_id,
        tone="professional",
        include_greeting=True,
    )
    
    if result.isError:
        return result
    
    return types.CallToolResult(
        content=[
            types.TextContent(
                type="text",
                text="Reply composer ready. Review and edit the suggested reply.",
            )
        ],
        structuredContent={
            **result.structuredContent,
            "actions": ["send", "save_draft", "discard", "regenerate"],
        },
    )


async def create_draft(
    *,
    user_subject: str,
    email_id: str,
    body_text: str,
    to_email: Optional[str] = None,
    subject: Optional[str] = None,
) -> types.CallToolResult:
    """
    Create a draft reply with a provided body.
    """
    result = await get_email(user_subject=user_subject, email_id=email_id)

    if result.isError:
        return result

    email = result.structuredContent["email"]
    resolved_to = to_email or email.get("from_email", "")
    resolved_subject = subject or f"Re: {email.get('subject', '')}"

    if not resolved_to:
        return types.CallToolResult(
            content=[types.TextContent(type="text", text="Recipient not found.")],
            isError=True,
        )

    draft = email_store.create_draft(
        user_subject=user_subject,
        email_id=email_id,
        to_email=resolved_to,
        subject=resolved_subject,
        body_text=body_text,
    )

    return types.CallToolResult(
        content=[
            types.TextContent(type="text", text="Draft created."),
        ],
        structuredContent={
            "draft": draft.to_dict(),
            "source": result.structuredContent.get("source", "mock"),
        },
    )


async def update_draft(
    *,
    user_subject: str,
    draft_id: str,
    body_text: str,
) -> types.CallToolResult:
    """
    Update a draft reply with edited content.
    """
    draft = email_store.update_draft(
        user_subject=user_subject,
        draft_id=draft_id,
        body_text=body_text,
    )
    
    if not draft:
        return types.CallToolResult(
            content=[types.TextContent(type="text", text="Draft not found.")],
            isError=True,
        )
    
    return types.CallToolResult(
        content=[
            types.TextContent(type="text", text="Draft updated successfully."),
        ],
        structuredContent={"draft": draft.to_dict()},
    )


async def send_reply(
    *,
    user_subject: str,
    draft_id: str,
) -> types.CallToolResult:
    """
    Send a draft reply via Gmail.
    
    NOTE: This is a sensitive action.
    Uses real Gmail API only.
    """
    draft = email_store.get_draft(user_subject, draft_id)
    
    if not draft:
        return types.CallToolResult(
            content=[types.TextContent(type="text", text="Draft not found.")],
            isError=True,
        )
    
    gmail_tokens = await _get_gmail_tokens(user_subject)

    if not gmail_tokens:
        return types.CallToolResult(
            content=[types.TextContent(type="text", text="Gmail not connected.")],
            structuredContent={
                "error": "gmail_not_connected",
                "source": "gmail",
            },
            isError=True,
        )

    try:
        # Get original email for thread ID when possible
        original_email = email_store.get_email(user_subject, draft.email_id)
        thread_id = original_email.thread_id if original_email else None
        if not thread_id:
            try:
                message = await get_gmail_client().get_message(gmail_tokens, draft.email_id)
                thread_id = message.thread_id if message else None
            except Exception as e:
                print(f"[WARN] Gmail get_message failed for thread_id: {e}")
        
        result = await get_gmail_client().send_message(
            gmail_tokens,
            to=draft.to_email,
            subject=draft.subject,
            body=draft.body_text,
            thread_id=thread_id,
        )
        
        email_store.update_draft(user_subject, draft_id, status="sent")
        
        return types.CallToolResult(
            content=[
                types.TextContent(
                    type="text",
                    text=f"Reply sent via Gmail to {draft.to_email}.",
                )
            ],
            structuredContent={
                "draft_id": draft_id,
                "gmail_message_id": result.get("id"),
                "sent_to": draft.to_email,
                "subject": draft.subject,
                "sent_at": _iso_now(),
                "status": "sent",
                "source": "gmail",
            },
        )
    except Exception as e:
        print(f"[WARN] Gmail send failed: {e}")
        return types.CallToolResult(
            content=[types.TextContent(type="text", text=f"Gmail send failed: {e}")],
            structuredContent={
                "error": "gmail_send_failed",
                "source": "gmail",
            },
            isError=True,
        )


async def save_draft(
    *,
    user_subject: str,
    draft_id: str,
) -> types.CallToolResult:
    """
    Save a draft for later.
    Saves to Gmail Drafts.
    """
    draft = email_store.get_draft(user_subject, draft_id)
    
    if not draft:
        return types.CallToolResult(
            content=[types.TextContent(type="text", text="Draft not found.")],
            isError=True,
        )
    
    gmail_tokens = await _get_gmail_tokens(user_subject)

    if not gmail_tokens:
        return types.CallToolResult(
            content=[types.TextContent(type="text", text="Gmail not connected.")],
            structuredContent={
                "error": "gmail_not_connected",
                "source": "gmail",
            },
            isError=True,
        )

    try:
        original_email = email_store.get_email(user_subject, draft.email_id)
        thread_id = original_email.thread_id if original_email else None
        if not thread_id:
            try:
                message = await get_gmail_client().get_message(gmail_tokens, draft.email_id)
                thread_id = message.thread_id if message else None
            except Exception as e:
                print(f"[WARN] Gmail get_message failed for draft thread_id: {e}")
        
        result = await get_gmail_client().create_draft(
            gmail_tokens,
            to=draft.to_email,
            subject=draft.subject,
            body=draft.body_text,
            thread_id=thread_id,
        )
        
        return types.CallToolResult(
            content=[
                types.TextContent(type="text", text="Draft saved to Gmail."),
            ],
            structuredContent={
                "draft": draft.to_dict(),
                "gmail_draft_id": result.get("id"),
                "saved_at": _iso_now(),
                "source": "gmail",
            },
        )
    except Exception as e:
        print(f"[WARN] Gmail create_draft failed: {e}")
        return types.CallToolResult(
            content=[types.TextContent(type="text", text=f"Gmail draft failed: {e}")],
            structuredContent={
                "error": "gmail_draft_failed",
                "source": "gmail",
            },
            isError=True,
        )


# ========== Gmail Label Tools ==========

async def list_labels(
    *,
    user_subject: str,
) -> types.CallToolResult:
    """
    List all Gmail labels for the user.
    
    Returns system labels (INBOX, SENT, etc.) and user-created labels.
    """
    gmail_tokens = await _get_gmail_tokens(user_subject)

    if not gmail_tokens:
        return types.CallToolResult(
            content=[types.TextContent(type="text", text="Gmail not connected.")],
            structuredContent={
                "error": "gmail_not_connected",
                "source": "gmail",
            },
            isError=True,
        )

    try:
        client = get_gmail_client()
        service = client._build_gmail_service(gmail_tokens)
        result = service.users().labels().list(userId="me").execute()
        labels = result.get("labels", [])
        
        # Organize labels by type
        system_labels = []
        user_labels = []
        
        for label in labels:
            label_info = {
                "id": label["id"],
                "name": label["name"],
                "type": label.get("type", "user"),
            }
            if label.get("type") == "system":
                system_labels.append(label_info)
            else:
                user_labels.append(label_info)
        
        return types.CallToolResult(
            content=[
                types.TextContent(
                    type="text",
                    text=f"Found {len(labels)} labels ({len(system_labels)} system, {len(user_labels)} user-created)",
                )
            ],
            structuredContent={
                "labels": labels,
                "system_labels": system_labels,
                "user_labels": user_labels,
                "total_count": len(labels),
                "source": "gmail",
            },
        )
    except Exception as e:
        print(f"[WARN] Gmail list_labels failed: {e}")
        return types.CallToolResult(
            content=[types.TextContent(type="text", text=f"Gmail labels failed: {e}")],
            structuredContent={
                "error": "gmail_labels_failed",
                "source": "gmail",
            },
            isError=True,
        )


async def add_label(
    *,
    user_subject: str,
    email_id: str,
    label_ids: List[str],
) -> types.CallToolResult:
    """
    Add one or more labels to an email.
    
    Args:
        email_id: The email message ID
        label_ids: List of label IDs to add (e.g., ["IMPORTANT", "Label_123"])
    """
    gmail_tokens = await _get_gmail_tokens(user_subject)
    
    if gmail_tokens:
        try:
            client = get_gmail_client()
            service = client._build_gmail_service(gmail_tokens)
            
            result = service.users().messages().modify(
                userId="me",
                id=email_id,
                body={"addLabelIds": label_ids}
            ).execute()
            
            return types.CallToolResult(
                content=[
                    types.TextContent(
                        type="text",
                        text=f"Added {len(label_ids)} label(s) to email",
                    )
                ],
                structuredContent={
                    "email_id": email_id,
                    "added_labels": label_ids,
                    "current_labels": result.get("labelIds", []),
                    "source": "gmail",
                },
            )
        except Exception as e:
            print(f"[WARN] Gmail add_label failed: {e}")
            return types.CallToolResult(
                content=[types.TextContent(type="text", text=f"Failed to add labels: {e}")],
                isError=True,
            )
    
    # Mock fallback
    return types.CallToolResult(
        content=[types.TextContent(type="text", text="Gmail not connected - cannot add labels")],
        isError=True,
    )


async def remove_label(
    *,
    user_subject: str,
    email_id: str,
    label_ids: List[str],
) -> types.CallToolResult:
    """
    Remove one or more labels from an email.
    
    Args:
        email_id: The email message ID
        label_ids: List of label IDs to remove
    """
    gmail_tokens = await _get_gmail_tokens(user_subject)
    
    if gmail_tokens:
        try:
            client = get_gmail_client()
            service = client._build_gmail_service(gmail_tokens)
            
            result = service.users().messages().modify(
                userId="me",
                id=email_id,
                body={"removeLabelIds": label_ids}
            ).execute()
            
            return types.CallToolResult(
                content=[
                    types.TextContent(
                        type="text",
                        text=f"Removed {len(label_ids)} label(s) from email",
                    )
                ],
                structuredContent={
                    "email_id": email_id,
                    "removed_labels": label_ids,
                    "current_labels": result.get("labelIds", []),
                    "source": "gmail",
                },
            )
        except Exception as e:
            print(f"[WARN] Gmail remove_label failed: {e}")
            return types.CallToolResult(
                content=[types.TextContent(type="text", text=f"Failed to remove labels: {e}")],
                isError=True,
            )
    
    return types.CallToolResult(
        content=[types.TextContent(type="text", text="Gmail not connected - cannot remove labels")],
        isError=True,
    )


async def create_label(
    *,
    user_subject: str,
    name: str,
    background_color: Optional[str] = None,
    text_color: Optional[str] = None,
) -> types.CallToolResult:
    """
    Create a new Gmail label.
    
    Args:
        name: The display name for the new label
        background_color: Optional hex color for label background (e.g., "#4285f4")
        text_color: Optional hex color for label text (e.g., "#ffffff")
    """
    gmail_tokens = await _get_gmail_tokens(user_subject)
    
    if gmail_tokens:
        try:
            client = get_gmail_client()
            service = client._build_gmail_service(gmail_tokens)
            
            label_body: Dict[str, Any] = {
                "name": name,
                "labelListVisibility": "labelShow",
                "messageListVisibility": "show",
            }
            
            # Add colors if provided
            if background_color or text_color:
                label_body["color"] = {}
                if background_color:
                    label_body["color"]["backgroundColor"] = background_color
                if text_color:
                    label_body["color"]["textColor"] = text_color
            
            result = service.users().labels().create(
                userId="me",
                body=label_body
            ).execute()
            
            return types.CallToolResult(
                content=[
                    types.TextContent(
                        type="text",
                        text=f"Created label: {name}",
                    )
                ],
                structuredContent={
                    "label": {
                        "id": result["id"],
                        "name": result["name"],
                        "type": result.get("type", "user"),
                    },
                    "source": "gmail",
                },
            )
        except Exception as e:
            error_msg = str(e)
            if "Label name exists" in error_msg or "already exists" in error_msg.lower():
                return types.CallToolResult(
                    content=[types.TextContent(type="text", text=f"Label '{name}' already exists")],
                    isError=True,
                )
            print(f"[WARN] Gmail create_label failed: {e}")
            return types.CallToolResult(
                content=[types.TextContent(type="text", text=f"Failed to create label: {e}")],
                isError=True,
            )
    
    return types.CallToolResult(
        content=[types.TextContent(type="text", text="Gmail not connected - cannot create labels")],
        isError=True,
    )
