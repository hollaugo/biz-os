"""
In-Memory Email Store for Biz-in-a-Box Tutorial.

Provides mock email data for development and testing.
In production, this would connect to Gmail API via Token Vault.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional
from enum import Enum


class EmailCategory(str, Enum):
    """Email classification categories."""
    URGENT = "urgent"
    CUSTOMER_INQUIRY = "customer_inquiry"
    NEWSLETTER = "newsletter"
    RECEIPT = "receipt"
    MEETING = "meeting"
    PERSONAL = "personal"
    SPAM = "spam"
    OTHER = "other"


@dataclass
class Email:
    """Email data model."""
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
    is_read: bool = False
    is_starred: bool = False
    labels: List[str] = field(default_factory=list)
    category: Optional[EmailCategory] = None
    classification_confidence: Optional[float] = None

    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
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
            "category": self.category.value if self.category else None,
            "classification_confidence": self.classification_confidence,
        }


@dataclass
class DraftReply:
    """Draft email reply."""
    id: str
    email_id: str
    to_email: str
    subject: str
    body_text: str
    created_at: datetime
    status: str = "draft"  # draft, sent, discarded

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "email_id": self.email_id,
            "to_email": self.to_email,
            "subject": self.subject,
            "body_text": self.body_text,
            "created_at": self.created_at.isoformat(),
            "status": self.status,
        }


class InMemoryEmailStore:
    """
    In-memory storage for emails, drafts, and related data.
    
    Includes mock data for development and testing.
    Each user (identified by user_subject) has their own isolated data.
    """

    def __init__(self) -> None:
        # user_subject -> list of emails
        self._emails: Dict[str, List[Email]] = {}
        # user_subject -> list of draft replies
        self._drafts: Dict[str, List[DraftReply]] = {}
        # Initialize with mock data for demo user
        self._init_mock_data()

    def _init_mock_data(self) -> None:
        """Initialize mock email data for demonstration."""
        now = datetime.utcnow()
        
        # Mock emails that will be available for any user
        mock_emails = [
            Email(
                id=str(uuid.uuid4()),
                thread_id=str(uuid.uuid4()),
                from_email="sarah@acmecorp.com",
                from_name="Sarah Johnson",
                to_email="me@mybusiness.com",
                subject="URGENT: Contract renewal deadline tomorrow",
                snippet="Hi, I wanted to remind you that our contract renewal deadline is tomorrow...",
                body_text="""Hi,

I wanted to remind you that our contract renewal deadline is tomorrow at 5 PM EST. 

We need your signed agreement to continue services without interruption. Please review the attached terms and let me know if you have any questions.

This is time-sensitive - please respond ASAP.

Best regards,
Sarah Johnson
Account Manager, Acme Corp""",
                body_html=None,
                received_at=now - timedelta(hours=2),
                is_read=False,
                is_starred=True,
                labels=["INBOX", "IMPORTANT"],
                category=EmailCategory.URGENT,
                classification_confidence=0.95,
            ),
            Email(
                id=str(uuid.uuid4()),
                thread_id=str(uuid.uuid4()),
                from_email="mike@techstartup.io",
                from_name="Mike Chen",
                to_email="me@mybusiness.com",
                subject="Question about your consulting services",
                snippet="Hi there! I came across your website and I'm interested in learning more...",
                body_text="""Hi there!

I came across your website and I'm interested in learning more about your consulting services. We're a Series A startup looking for help with our go-to-market strategy.

Could you share:
1. Your typical engagement model
2. Pricing structure
3. Availability for a call next week

Looking forward to hearing from you!

Mike Chen
CEO, TechStartup.io""",
                body_html=None,
                received_at=now - timedelta(hours=5),
                is_read=False,
                is_starred=False,
                labels=["INBOX"],
                category=EmailCategory.CUSTOMER_INQUIRY,
                classification_confidence=0.88,
            ),
            Email(
                id=str(uuid.uuid4()),
                thread_id=str(uuid.uuid4()),
                from_email="noreply@stripe.com",
                from_name="Stripe",
                to_email="me@mybusiness.com",
                subject="Your receipt from ACME Corp",
                snippet="You sent a payment of $299.00 to ACME Corp...",
                body_text="""Receipt from Stripe

You sent a payment of $299.00 to ACME Corp.

Date: Today
Amount: $299.00 USD
Description: Monthly subscription - Pro Plan

View receipt: https://dashboard.stripe.com/receipts/...

Thanks for using Stripe!""",
                body_html=None,
                received_at=now - timedelta(hours=8),
                is_read=True,
                is_starred=False,
                labels=["INBOX", "RECEIPTS"],
                category=EmailCategory.RECEIPT,
                classification_confidence=0.99,
            ),
            Email(
                id=str(uuid.uuid4()),
                thread_id=str(uuid.uuid4()),
                from_email="calendar@google.com",
                from_name="Google Calendar",
                to_email="me@mybusiness.com",
                subject="Invitation: Weekly Sync @ Thu 3:00 PM",
                snippet="John Smith has invited you to Weekly Sync...",
                body_text="""Weekly Sync

Thursday, 3:00 PM - 3:30 PM (EST)

John Smith has invited you to this event.

Agenda:
- Project updates
- Q1 planning
- Open discussion

Join Zoom meeting: https://zoom.us/j/...

Going? Yes - No - Maybe""",
                body_html=None,
                received_at=now - timedelta(days=1),
                is_read=True,
                is_starred=False,
                labels=["INBOX", "CALENDAR"],
                category=EmailCategory.MEETING,
                classification_confidence=0.92,
            ),
            Email(
                id=str(uuid.uuid4()),
                thread_id=str(uuid.uuid4()),
                from_email="newsletter@techcrunch.com",
                from_name="TechCrunch Daily",
                to_email="me@mybusiness.com",
                subject="Today's top stories in tech",
                snippet="AI startups raise record funding in Q4...",
                body_text="""TechCrunch Daily Newsletter

Today's Headlines:

1. AI startups raise record $15B in Q4
2. New iPhone features leaked ahead of announcement
3. Startup of the week: BuildAI raises $50M

Read more at techcrunch.com

Unsubscribe | Manage preferences""",
                body_html=None,
                received_at=now - timedelta(days=1, hours=3),
                is_read=True,
                is_starred=False,
                labels=["INBOX", "NEWSLETTERS"],
                category=EmailCategory.NEWSLETTER,
                classification_confidence=0.97,
            ),
        ]
        
        self._mock_emails = mock_emails

    def _get_user_emails(self, user_subject: str) -> List[Email]:
        """Get or initialize email list for a user."""
        if user_subject not in self._emails:
            # Copy mock emails for new users
            self._emails[user_subject] = [
                Email(
                    id=e.id,
                    thread_id=e.thread_id,
                    from_email=e.from_email,
                    from_name=e.from_name,
                    to_email=e.to_email,
                    subject=e.subject,
                    snippet=e.snippet,
                    body_text=e.body_text,
                    body_html=e.body_html,
                    received_at=e.received_at,
                    is_read=e.is_read,
                    is_starred=e.is_starred,
                    labels=list(e.labels),
                    category=e.category,
                    classification_confidence=e.classification_confidence,
                )
                for e in self._mock_emails
            ]
        return self._emails[user_subject]

    def _get_user_drafts(self, user_subject: str) -> List[DraftReply]:
        """Get or initialize drafts list for a user."""
        if user_subject not in self._drafts:
            self._drafts[user_subject] = []
        return self._drafts[user_subject]

    # ========== Email Operations ==========

    def list_emails(
        self,
        user_subject: str,
        *,
        label: Optional[str] = None,
        category: Optional[str] = None,
        unread_only: bool = False,
        limit: int = 50,
    ) -> List[Email]:
        """List emails for a user with optional filters."""
        emails = self._get_user_emails(user_subject)
        
        # Apply filters
        filtered = emails
        if label:
            filtered = [e for e in filtered if label.upper() in e.labels]
        if category:
            filtered = [e for e in filtered if e.category and e.category.value == category]
        if unread_only:
            filtered = [e for e in filtered if not e.is_read]
        
        # Sort by received date (newest first)
        filtered = sorted(filtered, key=lambda e: e.received_at, reverse=True)
        
        return filtered[:limit]

    def get_email(self, user_subject: str, email_id: str) -> Optional[Email]:
        """Get a single email by ID."""
        emails = self._get_user_emails(user_subject)
        for email in emails:
            if email.id == email_id:
                return email
        return None

    def mark_as_read(self, user_subject: str, email_id: str) -> bool:
        """Mark an email as read."""
        email = self.get_email(user_subject, email_id)
        if email:
            email.is_read = True
            return True
        return False

    def star_email(self, user_subject: str, email_id: str, starred: bool = True) -> bool:
        """Star or unstar an email."""
        email = self.get_email(user_subject, email_id)
        if email:
            email.is_starred = starred
            return True
        return False

    def classify_email(
        self, user_subject: str, email_id: str, category: EmailCategory, confidence: float
    ) -> bool:
        """Update email classification."""
        email = self.get_email(user_subject, email_id)
        if email:
            email.category = category
            email.classification_confidence = confidence
            return True
        return False

    # ========== Draft Operations ==========

    def create_draft(
        self,
        user_subject: str,
        email_id: str,
        to_email: str,
        subject: str,
        body_text: str,
    ) -> DraftReply:
        """Create a draft reply."""
        draft = DraftReply(
            id=str(uuid.uuid4()),
            email_id=email_id,
            to_email=to_email,
            subject=subject,
            body_text=body_text,
            created_at=datetime.utcnow(),
            status="draft",
        )
        self._get_user_drafts(user_subject).append(draft)
        return draft

    def get_draft(self, user_subject: str, draft_id: str) -> Optional[DraftReply]:
        """Get a draft by ID."""
        drafts = self._get_user_drafts(user_subject)
        for draft in drafts:
            if draft.id == draft_id:
                return draft
        return None

    def update_draft(
        self,
        user_subject: str,
        draft_id: str,
        body_text: Optional[str] = None,
        status: Optional[str] = None,
    ) -> Optional[DraftReply]:
        """Update a draft."""
        draft = self.get_draft(user_subject, draft_id)
        if draft:
            if body_text is not None:
                draft.body_text = body_text
            if status is not None:
                draft.status = status
            return draft
        return None

    def list_drafts(self, user_subject: str, email_id: Optional[str] = None) -> List[DraftReply]:
        """List drafts, optionally filtered by email ID."""
        drafts = self._get_user_drafts(user_subject)
        if email_id:
            drafts = [d for d in drafts if d.email_id == email_id]
        return sorted(drafts, key=lambda d: d.created_at, reverse=True)


# Global store instance
email_store = InMemoryEmailStore()

