FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY alembic.ini .
COPY alembic alembic
COPY app app

RUN useradd --system --uid 10001 estatehq \
    && mkdir -p /data/photos \
    && chown estatehq /data/photos
USER estatehq

EXPOSE 8000
# The port is private to the compose network, so Caddy is the only proxy that can reach it.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
