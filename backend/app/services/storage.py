"""Photo storage: Cloudflare R2 in production, signed local files when R2 is not configured."""

import asyncio
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Any

import boto3
import jwt
from botocore.config import Config
from botocore.exceptions import ClientError

from ..config import get_settings

UPLOAD_TTL = timedelta(minutes=10)
VIEW_TTL = timedelta(minutes=15)
EXTENSIONS = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


@dataclass(frozen=True)
class StoredObject:
    size: int
    content_type: str


def new_key(unit_id: uuid.UUID, content_type: str) -> str:
    return f"units/{unit_id}/{uuid.uuid4().hex}.{EXTENSIONS[content_type]}"


def sign(purpose: str, lifetime: timedelta, **claims: Any) -> str:
    payload = {**claims, "purpose": purpose, "exp": datetime.now(UTC) + lifetime}
    return jwt.encode(payload, get_settings().jwt_secret_key, algorithm="HS256")


def unsign(purpose: str, token: str) -> dict[str, Any] | None:
    try:
        claims = jwt.decode(
            token, get_settings().jwt_secret_key, algorithms=["HS256"], options={"require": ["exp"]}
        )
    except jwt.PyJWTError:
        return None
    return claims if claims.get("purpose") == purpose else None


def detect_type(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


class R2Storage:
    def __init__(self) -> None:
        settings = get_settings()
        self._bucket = settings.r2_bucket_name
        self._client = boto3.client(
            "s3",
            endpoint_url=f"https://{settings.r2_account_id}.r2.cloudflarestorage.com",
            aws_access_key_id=settings.r2_access_key_id,
            aws_secret_access_key=settings.r2_secret_access_key,
            region_name="auto",
            config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
        )

    def upload_url(self, key: str, content_type: str, size: int) -> str:
        # Type and length are part of the signature, so the browser cannot change either.
        return self._client.generate_presigned_url(
            "put_object",
            Params={
                "Bucket": self._bucket,
                "Key": key,
                "ContentType": content_type,
                "ContentLength": size,
            },
            ExpiresIn=int(UPLOAD_TTL.total_seconds()),
        )

    def view_url(self, key: str) -> str:
        return self._client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self._bucket, "Key": key},
            ExpiresIn=int(VIEW_TTL.total_seconds()),
        )

    async def head(self, key: str) -> StoredObject | None:
        try:
            found = await asyncio.to_thread(self._client.head_object, Bucket=self._bucket, Key=key)
        except ClientError as error:
            if error.response.get("Error", {}).get("Code") in ("404", "NoSuchKey", "NotFound"):
                return None
            raise
        return StoredObject(found["ContentLength"], found["ContentType"])


class LocalStorage:
    def __init__(self) -> None:
        self._root = Path(get_settings().local_storage_dir).resolve()

    def _path(self, key: str) -> Path:
        path = (self._root / key).resolve()
        if not path.is_relative_to(self._root):
            raise ValueError("Storage key escapes the storage directory")
        return path

    def upload_url(self, key: str, content_type: str, size: int) -> str:
        token = sign("photo-put", UPLOAD_TTL, key=key, type=content_type, size=size)
        return f"/api/photos/local/{token}"

    def view_url(self, key: str) -> str:
        return f"/api/photos/local/{sign('photo-get', VIEW_TTL, key=key)}"

    def write(self, key: str, data: bytes) -> None:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def read(self, key: str) -> bytes | None:
        path = self._path(key)
        return path.read_bytes() if path.is_file() else None

    async def head(self, key: str) -> StoredObject | None:
        data = await asyncio.to_thread(self.read, key)
        return StoredObject(len(data), detect_type(data) or "") if data else None


@lru_cache
def get_storage() -> R2Storage | LocalStorage:
    return R2Storage() if get_settings().r2_enabled else LocalStorage()
