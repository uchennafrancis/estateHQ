"""Create the first Property Manager, who then approves everyone else.

python -m app.cli create-manager --name "Full Name" --email you@example.com
"""

import argparse
import asyncio
import getpass
import sys
from datetime import UTC, datetime

from pydantic import ValidationError
from sqlalchemy import select

from .auth import hash_password
from .database import SessionLocal
from .models import User
from .schemas import RegisterIn
from .services import audit


async def create_manager(name: str, email: str, password: str) -> None:
    data = RegisterIn(full_name=name, email=email, password=password, role="manager")
    async with SessionLocal() as db:
        if await db.scalar(select(User.id).where(User.email == data.email)):
            raise SystemExit("An account with that email already exists.")
        user = User(
            full_name=data.full_name,
            email=data.email,
            role="manager",
            password_hash=hash_password(data.password),
            verified_at=datetime.now(UTC),
            preferences={},
        )
        db.add(user)
        await db.flush()
        audit.record(db, user, "Manager account created from the server console")
        await db.commit()


def main() -> None:
    parser = argparse.ArgumentParser(prog="app.cli")
    command = parser.add_subparsers(dest="command", required=True).add_parser("create-manager")
    command.add_argument("--name", required=True)
    command.add_argument("--email", required=True)
    args = parser.parse_args()
    password = getpass.getpass("Password (at least 10 characters): ")
    if password != getpass.getpass("Repeat password: "):
        raise SystemExit("The passwords do not match.")
    try:
        asyncio.run(create_manager(args.name, args.email, password))
    except ValidationError as error:
        raise SystemExit(error.errors()[0]["msg"]) from error
    sys.stdout.write(f"Created manager {args.email}\n")


if __name__ == "__main__":
    main()
