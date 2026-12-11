"""Run the API locally without Docker, on a real embedded PostgreSQL 16.

python scripts/dev.py [--portfolio] [--reset]

Data lives outside the project folder, so OneDrive never syncs a live database.
"""

import argparse
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

import pgserver
from pgserver._commands import POSTGRES_BIN_PATH

BACKEND = Path(__file__).resolve().parent.parent
HOME = Path(os.environ.get("LOCALAPPDATA", Path.home() / ".local/share")) / "estatehq"
LOCK_RETRIES = 15
DEMO_PASSWORD = "estatehq-demo"  # noqa: S105 - local demo accounts only


def erase(data: Path) -> None:
    """Delete the demo database, first stopping a server left over from a closed terminal."""
    if (data / "postmaster.pid").exists():
        stop = [POSTGRES_BIN_PATH / "pg_ctl", "stop", "-D", data, "-m", "fast", "-w"]
        subprocess.run(stop, check=False)  # noqa: S603 - a stale pid file is harmless
    for attempt in range(LOCK_RETRIES):
        try:
            if data.exists():
                shutil.rmtree(data)
            return
        except PermissionError:  # Windows keeps files locked until the server has fully exited.
            if attempt == LOCK_RETRIES - 1:
                raise
            time.sleep(1)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--portfolio", action="store_true", help="seed all 50 buildings")
    parser.add_argument("--reset", action="store_true", help="start from an empty database")
    parser.add_argument("--port", default="8000")
    args = parser.parse_args()

    data = HOME / "pgdata"
    if args.reset:
        erase(data)
    server = pgserver.get_server(data, cleanup_mode="stop")
    env = os.environ | {
        "DATABASE_URL": server.get_uri().replace("postgresql://", "postgresql+asyncpg://"),
        "LOCAL_STORAGE_DIR": str(HOME / "storage"),
        "SEED_DEMO_DATA": "true",
        "SEED_DEMO_PASSWORD": DEMO_PASSWORD,
    }

    def run(*command: str) -> None:
        subprocess.run([sys.executable, "-m", *command], cwd=BACKEND, env=env, check=True)  # noqa: S603

    run("alembic", "upgrade", "head")
    run("app.seed", *(["--portfolio"] if args.portfolio else []))
    worker = subprocess.Popen([sys.executable, "-m", "app.scheduler"], cwd=BACKEND, env=env)  # noqa: S603
    try:
        run("uvicorn", "app.main:app", "--port", args.port)
    except KeyboardInterrupt:
        pass
    finally:
        worker.terminate()
        server.cleanup()


if __name__ == "__main__":
    main()
