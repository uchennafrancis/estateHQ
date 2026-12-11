"""The FastAPI application."""

from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import text

from .auth import Db
from .config import get_settings
from .routers import audit, auth_routes, billing, inbox, leases, photos, properties

CLIENT_HEADER = "x-ehq-client"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}

is_production = get_settings().is_production
app = FastAPI(
    title="estateHQ(ptms) API",
    docs_url=None if is_production else "/api/docs",
    redoc_url=None,
    openapi_url=None if is_production else "/api/openapi.json",
)


@app.middleware("http")
async def require_client_header(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """CSRF defence beside SameSite=Lax: other sites cannot set a custom header without CORS."""
    if request.method not in SAFE_METHODS and CLIENT_HEADER not in request.headers:
        return JSONResponse({"detail": "Missing client header."}, status_code=403)
    response = await call_next(request)
    response.headers.setdefault("Cache-Control", "no-store")
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.exception_handler(RequestValidationError)
async def readable_validation_error(_: Request, error: RequestValidationError) -> JSONResponse:
    """One sentence for people, plus the field it concerns. Never echoes the input back."""
    first = error.errors()[0]
    fields = [str(part) for part in first["loc"] if part not in ("body", "query", "path")]
    message = first["msg"].removeprefix("Value error, ")
    label = fields[-1].replace("_", " ").capitalize() if fields else ""
    detail = f"{label}: {message}" if label else message
    return JSONResponse({"detail": detail, "field": ".".join(fields) or None}, status_code=422)


@app.get("/api/health", tags=["health"])
async def health(db: Db) -> dict[str, str]:
    await db.execute(text("SELECT 1"))
    return {"status": "ok"}


for module_router in (
    auth_routes.router,
    auth_routes.users_router,
    properties.router,
    leases.router,
    billing.router,
    photos.router,
    inbox.router,
    audit.router,
):
    app.include_router(module_router)
