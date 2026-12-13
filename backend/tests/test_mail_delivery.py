"""Email through a real SMTP server that insists on STARTTLS and a password, as Gmail does."""

import socket
import ssl
from email import message_from_bytes, policy

import pytest
import trustme
from aiosmtpd.controller import Controller
from aiosmtpd.smtp import AuthResult, LoginPassword
from sqlalchemy import select

from app import models as m
from app.config import get_settings
from app.services import mailer

from .conftest import payment

USER = "office@example.com"
PASSWORD = "app-password-for-tests"  # noqa: S105


class Inbox:
    def __init__(self):
        self.messages = []

    async def handle_DATA(self, server, session, envelope):  # noqa: N802 - aiosmtpd's hook name
        self.messages.append(message_from_bytes(envelope.content, policy=policy.default))
        return "250 OK"


def check_password(server, session, envelope, mechanism, auth_data):
    valid = isinstance(auth_data, LoginPassword) and (auth_data.login, auth_data.password) == (
        USER.encode(),
        PASSWORD.encode(),
    )
    return AuthResult(success=valid)


def free_port() -> int:
    with socket.socket() as probe:
        probe.bind(("localhost", 0))
        return probe.getsockname()[1]


@pytest.fixture
def smtp_server(monkeypatch):
    authority = trustme.CA()
    server_tls = ssl.create_default_context(ssl.Purpose.CLIENT_AUTH)
    authority.issue_cert("localhost").configure_cert(server_tls)
    inbox = Inbox()
    port = free_port()
    controller = Controller(
        inbox,
        hostname="localhost",
        port=port,
        tls_context=server_tls,
        require_starttls=True,
        auth_require_tls=True,
        authenticator=check_password,
    )
    controller.start()

    # The mailer still verifies the certificate; it just trusts this test's authority too.
    default_context = ssl.create_default_context

    def trusting_context():
        context = default_context()
        authority.configure_trust(context)
        return context

    monkeypatch.setattr(mailer.ssl, "create_default_context", trusting_context)
    settings = get_settings()
    for name, value in {
        "smtp_host": "localhost",
        "smtp_port": port,
        "smtp_user": USER,
        "smtp_password": PASSWORD,
        "smtp_from": USER,
    }.items():
        monkeypatch.setattr(settings, name, value)
    yield inbox
    controller.stop()


async def test_receipt_reaches_a_real_mail_server_with_its_pdf(world, login, db, smtp_server):
    made = await login(world.officer).post(
        "/api/billing/payments", json=payment(world.company_unit, 45)
    )
    assert made.json()["emailed"] is True
    assert await mailer.deliver_due(db) == 1

    [message] = smtp_server.messages
    assert (message["From"], message["To"]) == (USER, world.tenant.email)
    [attachment] = message.iter_attachments()
    assert attachment.get_content_type() == "application/pdf"
    assert attachment.get_content().startswith(b"%PDF")


async def test_password_link_is_emailed_instead_of_shown(world, login, db, smtp_server):
    response = await login(world.manager).post(
        "/api/auth/forgot", json={"email": world.tenant.email}
    )
    assert response.status_code == 202
    assert await mailer.deliver_due(db) == 1
    [message] = smtp_server.messages
    assert "/set-password#" in message.get_content()


async def test_a_wrong_mail_password_is_retried_not_lost(world, db, smtp_server, monkeypatch):
    monkeypatch.setattr(get_settings(), "smtp_password", "wrong")
    # This test server goes quiet after a refused password rather than replying 535.
    monkeypatch.setattr(mailer, "SMTP_TIMEOUT_SECONDS", 2)
    assert mailer.queue(db, "person@example.com", "Hi", "Body")
    await db.commit()
    assert await mailer.deliver_due(db) == 0
    item = (await db.scalars(select(m.EmailOutbox))).one()
    assert (item.status, item.attempts) == ("queued", 1)
    assert item.last_error
    assert smtp_server.messages == []
