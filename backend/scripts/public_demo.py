"""Put a protected demo online: Cloudflare Pages in front, this computer behind a tunnel.

python scripts/public_demo.py

It has its own database, signing key and password, all apart from the local demo. The site works
only while this runs. Sign in to Cloudflare first, once: npx wrangler login
"""

import argparse
import json
import os
import queue
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
import urllib.request

from dev import BACKEND, HOME, start_database

FRONTEND = BACKEND.parent / "frontend"
PUBLIC = HOME / "public"
PORT = "8100"
TUNNEL_URL = re.compile(r"https://[a-z0-9-]+\.trycloudflare\.com")
START_SECONDS = 60


def private_settings() -> dict[str, str]:
    """Made once and kept outside the project, so they can never be committed."""
    file = PUBLIC / "private.json"
    if not file.exists():
        PUBLIC.mkdir(parents=True, exist_ok=True)
        made = {"password": secrets.token_urlsafe(12), "key": secrets.token_hex(32)}
        file.write_text(json.dumps(made), encoding="utf-8")
    return json.loads(file.read_text(encoding="utf-8"))


def wait_until_healthy() -> None:
    for _ in range(START_SECONDS):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{PORT}/api/health", timeout=2)  # noqa: S310
            return
        except OSError:
            time.sleep(1)
    raise SystemExit("The backend did not start.")


def open_tunnel() -> tuple[subprocess.Popen, str]:
    tunnel = subprocess.Popen(  # noqa: S603
        [shutil.which("cloudflared"), "tunnel", "--url", f"http://127.0.0.1:{PORT}"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=True,
    )
    found: queue.Queue[str] = queue.Queue()

    def read() -> None:  # Keeps reading, or the tunnel would stall once the pipe is full.
        for line in tunnel.stderr:
            if match := TUNNEL_URL.search(line):
                found.put(match.group())

    threading.Thread(target=read, daemon=True).start()
    try:
        return tunnel, found.get(timeout=START_SECONDS)
    except queue.Empty:
        tunnel.terminate()
        raise SystemExit("Cloudflare did not open a tunnel.") from None


def publish(project: str, address: str) -> None:
    """The tunnel's address changes every time, so tell Pages before deploying."""
    npm, npx = shutil.which("npm"), shutil.which("npx")
    wrangler = [npx, "-y", "wrangler@4", "pages"]
    subprocess.run([npm, "run", "build"], cwd=FRONTEND, check=True)  # noqa: S603
    # Fails harmlessly when the project exists. Any other problem stops the next command.
    subprocess.run(  # noqa: S603
        [*wrangler, "project", "create", project, "--production-branch", "main"],
        cwd=FRONTEND,
        check=False,
    )
    subprocess.run(  # noqa: S603
        [*wrangler, "secret", "put", "API_ORIGIN", "--project-name", project],
        cwd=FRONTEND,
        input=address,
        text=True,
        check=True,
    )
    subprocess.run(  # noqa: S603
        [*wrangler, "deploy", "dist", "--project-name", project, "--branch", "main"],
        cwd=FRONTEND,
        check=True,
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--project", default="estate-hq", help="Cloudflare Pages project name")
    parser.add_argument("--site", help="its address, if not https://PROJECT.pages.dev")
    parser.add_argument("--offline", action="store_true", help="run the backend only, for testing")
    args = parser.parse_args()
    site = args.site or f"https://{args.project}.pages.dev"

    private = private_settings()
    server = start_database(PUBLIC / "pgdata")
    env = os.environ | {
        "APP_ENV": "production",
        "JWT_SECRET_KEY": private["key"],
        "FRONTEND_URL": site,
        "DATABASE_URL": server.get_uri().replace("postgresql://", "postgresql+asyncpg://"),
        "LOCAL_STORAGE_DIR": str(PUBLIC / "storage"),
        "SEED_DEMO_DATA": "true",
        "SEED_DEMO_PASSWORD": private["password"],
    }
    running: list[subprocess.Popen] = []

    def start(*command: str) -> None:
        running.append(subprocess.Popen([sys.executable, "-m", *command], cwd=BACKEND, env=env))  # noqa: S603

    try:
        for command in (["alembic", "upgrade", "head"], ["app.seed"]):
            subprocess.run([sys.executable, "-m", *command], cwd=BACKEND, env=env, check=True)  # noqa: S603
        start("app.scheduler")
        # No proxy headers: the tunnel is reachable directly, so a caller could forge them.
        start("uvicorn", "app.main:app", "--port", PORT, "--no-proxy-headers")
        wait_until_healthy()
        if not args.offline:
            tunnel, address = open_tunnel()
            running.append(tunnel)
            publish(args.project, address)
        print(f"\n{site}\nPassword for the demo accounts: see {PUBLIC / 'private.json'}")
        print("Keep this window open. Press Ctrl+C to take the demo offline.")
        running[1].wait()
    except KeyboardInterrupt:
        pass
    finally:
        for process in reversed(running):
            process.terminate()
        server.cleanup()


if __name__ == "__main__":
    main()
