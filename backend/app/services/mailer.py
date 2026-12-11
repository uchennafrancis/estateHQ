"""Queue email inside the caller's transaction; the worker delivers it later."""

import asyncio
import logging
import smtplib
import ssl
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import get_settings
from ..models import EmailOutbox, PaymentReceipt, User
from .receipts import load_receipt, render_pdf

log = logging.getLogger(__name__)
MAX_ATTEMPTS = 6
SMTP_TIMEOUT_SECONDS = 20
BATCH_SIZE = 25


def can_email(address: str) -> bool:
    settings = get_settings()
    return settings.email_enabled and address.rpartition("@")[2] not in settings.blocked_domains


def wants(user: User, preference: str) -> bool:
    return bool(user.preferences.get(preference, True))


def queue(
    db: AsyncSession, to: str, subject: str, body: str, receipt: PaymentReceipt | None = None
) -> bool:
    """Returns False when the message cannot be sent, so callers never claim otherwise."""
    deliverable = can_email(to)
    db.add(
        EmailOutbox(
            to_email=to,
            subject=subject,
            body=body if deliverable else None,
            receipt_id=receipt.id if receipt else None,
            status="queued" if deliverable else "skipped",
        )
    )
    return deliverable


def _send(message: EmailMessage) -> None:
    settings = get_settings()
    with smtplib.SMTP(
        settings.smtp_host, settings.smtp_port, timeout=SMTP_TIMEOUT_SECONDS
    ) as server:
        server.starttls(context=ssl.create_default_context())
        server.login(settings.smtp_user, settings.smtp_password)
        server.send_message(message)


async def _build(db: AsyncSession, item: EmailOutbox) -> EmailMessage:
    message = EmailMessage()
    message["From"] = get_settings().smtp_from
    message["To"] = item.to_email
    # Names typed by staff end up here, and a line break is illegal in a header.
    message["Subject"] = " ".join(item.subject.split())
    message.set_content(item.body or "")
    if item.receipt_id is None:
        return message
    receipt = await load_receipt(db, PaymentReceipt.id == item.receipt_id)
    if receipt:
        message.add_attachment(
            render_pdf(receipt),
            maintype="application",
            subtype="pdf",
            filename=f"{receipt.receipt_no}.pdf",
        )
    return message


async def deliver_due(db: AsyncSession) -> int:
    """Send queued mail. Rows are locked, so a second worker would skip them."""
    if not get_settings().email_enabled:
        return 0
    now = datetime.now(UTC)
    query = (
        select(EmailOutbox)
        .where(EmailOutbox.status == "queued", EmailOutbox.next_attempt_at <= now)
        .order_by(EmailOutbox.created_at)
        .limit(BATCH_SIZE)
        .with_for_update(skip_locked=True)
    )
    sent = 0
    for item in (await db.scalars(query)).all():
        item.attempts += 1
        try:
            await asyncio.to_thread(_send, await _build(db, item))
        except (OSError, smtplib.SMTPException) as error:
            log.warning("Email %s failed on attempt %s: %s", item.id, item.attempts, error)
            item.last_error = str(error)[:500]
            item.next_attempt_at = now + timedelta(minutes=2**item.attempts)
            if item.attempts >= MAX_ATTEMPTS:
                item.status = "failed"
        else:
            item.status = "sent"
            item.body = None  # bodies can carry sign-in links
            sent += 1
    await db.commit()
    return sent
