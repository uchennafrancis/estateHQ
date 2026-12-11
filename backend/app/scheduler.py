"""The worker process: `python -m app.scheduler`.

It runs apart from the API, so adding Uvicorn workers never duplicates a job.
"""

import asyncio
import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy import true

from .config import get_settings, today_local
from .database import SessionLocal
from .services.alerts import find_alerts, notify
from .services.ledger import accrue_maintenance
from .services.mailer import deliver_due

log = logging.getLogger(__name__)
DAILY_HOUR = 6
MAIL_INTERVAL_SECONDS = 30
MISFIRE_GRACE_SECONDS = 3600


async def run_daily() -> None:
    """Charge any new month, then notify about anything not yet notified."""
    today = today_local()
    async with SessionLocal() as db:
        await accrue_maintenance(db, today)
        await db.commit()
        alerts = await find_alerts(db, true(), today)
        queued = await notify(db, alerts)
        await db.commit()
    log.info("Daily run for %s: %s alerts, %s emails queued", today, len(alerts), queued)


async def run_mail() -> None:
    async with SessionLocal() as db:
        sent = await deliver_due(db)
    if sent:
        log.info("Sent %s emails", sent)


async def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    scheduler = AsyncIOScheduler(timezone=get_settings().timezone)
    scheduler.add_job(
        run_daily, "cron", hour=DAILY_HOUR, misfire_grace_time=MISFIRE_GRACE_SECONDS, coalesce=True
    )
    scheduler.add_job(
        run_mail, "interval", seconds=MAIL_INTERVAL_SECONDS, max_instances=1, coalesce=True
    )
    scheduler.start()
    # Catch up straight away after a restart; both jobs are safe to repeat.
    await run_daily()
    await asyncio.Event().wait()


if __name__ == "__main__":
    asyncio.run(main())
