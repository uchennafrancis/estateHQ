"""Runtime configuration, read once from the environment."""

from datetime import date, datetime
from functools import lru_cache
from zoneinfo import ZoneInfo

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MIN_SECRET_LENGTH = 32


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "development"
    domain: str = "localhost"
    frontend_url: str = "http://localhost:5173"
    timezone: str = "Africa/Lagos"

    database_url: str = "postgresql+asyncpg://estatehq_admin@localhost:5432/estatehq_ptms"

    jwt_secret_key: str = "development-only-secret-do-not-deploy-0000"  # noqa: S105
    session_hours: int = 12
    invite_hours: int = 72
    reset_hours: int = 1

    r2_account_id: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket_name: str = ""
    local_storage_dir: str = "./storage"
    max_photo_bytes: int = 8 * 1024 * 1024

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "receipts@estateHQ.com"
    # Demo records use addresses on a domain the project may not control.
    # Mail to these domains is never sent. Comma separated.
    email_blocked_domains: str = "estatehq.com"

    seed_demo_data: bool = False
    seed_demo_password: str = ""

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def r2_enabled(self) -> bool:
        return all(
            (
                self.r2_account_id,
                self.r2_access_key_id,
                self.r2_secret_access_key,
                self.r2_bucket_name,
            )
        )

    @property
    def email_enabled(self) -> bool:
        return bool(self.smtp_host and self.smtp_password)

    @property
    def blocked_domains(self) -> frozenset[str]:
        parts = (part.strip().lower() for part in self.email_blocked_domains.split(","))
        return frozenset(part for part in parts if part)

    @model_validator(mode="after")
    def _refuse_weak_production_secret(self) -> "Settings":
        weak = len(self.jwt_secret_key) < MIN_SECRET_LENGTH or self.jwt_secret_key.startswith(
            ("change_me", "development-only")
        )
        if self.is_production and weak:
            raise ValueError("JWT_SECRET_KEY must be a random value of at least 32 characters")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


def now_local() -> datetime:
    return datetime.now(ZoneInfo(get_settings().timezone))


def today_local() -> date:
    """The business date. Expiry and accrual follow Lagos time, not UTC."""
    return now_local().date()
