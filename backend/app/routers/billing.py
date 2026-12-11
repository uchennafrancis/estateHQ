"""Payments and official receipts."""

import uuid
from datetime import datetime, time
from itertools import batched, pairwise
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Query, Response, status
from sqlalchemy import and_, func, not_, select

from ..auth import CurrentUser, Db, Manager, Staff
from ..config import get_settings, today_local
from ..models import MAINTENANCE, PaymentReceipt, User
from ..schemas import MonthTotal, PaymentIn, PaymentOut, ReceiptOut, ReceiptPage, VoidIn
from ..scoping import not_found, receipt_scope
from ..services import audit, mailer
from ..services.ledger import record_payment, void_payment
from ..services.photos import add_months
from ..services.receipts import RECEIPT_LOADS, load_receipt, receipt_out, render_pdf

router = APIRouter(prefix="/api/billing", tags=["billing"])
TREND_MONTHS = 6


@router.get("/receipts")
async def list_receipts(
    user: CurrentUser,
    db: Db,
    unit_id: uuid.UUID | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ReceiptPage:
    where = [receipt_scope(user)]
    if unit_id:
        where.append(PaymentReceipt.unit_id == unit_id)
    total = await db.scalar(select(func.count()).select_from(PaymentReceipt).where(*where))
    query = (
        select(PaymentReceipt)
        .where(*where)
        .order_by(PaymentReceipt.paid_at.desc(), PaymentReceipt.receipt_no.desc())
        .options(*RECEIPT_LOADS)
        .limit(limit)
        .offset(offset)
    )
    items = [receipt_out(receipt) for receipt in await db.scalars(query)]
    return ReceiptPage(items=items, total=total or 0)


@router.get("/trend")
async def collection_trend(user: CurrentUser, db: Db) -> list[MonthTotal]:
    """Verified money received per month, rent and maintenance kept apart."""
    this_month = today_local().replace(day=1)
    months = [add_months(this_month, -back) for back in reversed(range(TREND_MONTHS))]
    zone = ZoneInfo(get_settings().timezone)
    # Month edges as exact instants in business time, so the database needs no timezone data.
    edges = [datetime.combine(day, time.min, zone) for day in (*months, add_months(this_month, 1))]
    is_maintenance = PaymentReceipt.category == MAINTENANCE

    sums = []
    for start, end in pairwise(edges):
        in_month = and_(PaymentReceipt.paid_at >= start, PaymentReceipt.paid_at < end)
        for bucket in (not_(is_maintenance), is_maintenance):
            sums.append(func.coalesce(func.sum(PaymentReceipt.amount).filter(in_month, bucket), 0))
    query = select(*sums).where(
        receipt_scope(user), PaymentReceipt.status == "Verified", PaymentReceipt.paid_at >= edges[0]
    )
    totals = (await db.execute(query)).one()
    return [
        MonthTotal(month=day, rent=rent, maintenance=maintenance)
        for day, (rent, maintenance) in zip(months, batched(totals, 2), strict=True)
    ]


def _email_receipt(db: Db, receipt: PaymentReceipt, payer: User) -> bool:
    if not mailer.wants(payer, "email_receipts"):
        return False
    place = f"{receipt.unit.unit_number}, {receipt.unit.building.name}"
    return mailer.queue(
        db,
        payer.email,
        f"Receipt {receipt.receipt_no} from estateHQ",
        f"Hello {payer.full_name},\n\nWe received ${receipt.amount:,.2f} for {place} "
        f"({receipt.category}). Your official receipt is attached.",
        receipt,
    )


@router.post("/payments", status_code=status.HTTP_201_CREATED)
async def log_payment(data: PaymentIn, actor: Staff, db: Db, response: Response) -> PaymentOut:
    """Ledger, receipt, audit entry and email all commit together or not at all."""
    created, is_new = await record_payment(db, actor, data)
    receipt = await load_receipt(db, PaymentReceipt.id == created.id)
    if not is_new:
        response.status_code = status.HTTP_200_OK
        was_emailed = mailer.wants(receipt.payer, "email_receipts") and mailer.can_email(
            receipt.payer.email
        )
        return PaymentOut(receipt=receipt_out(receipt), emailed=was_emailed)
    emailed = _email_receipt(db, receipt, receipt.payer)
    audit.record(
        db,
        actor,
        f"Received ${receipt.amount:,.2f} ({receipt.category}) from {receipt.payer.full_name} "
        f"for {receipt.unit.unit_number}, receipt {receipt.receipt_no}",
        receipt.unit.property_id,
    )
    await db.commit()
    return PaymentOut(receipt=receipt_out(receipt), emailed=emailed)


@router.post("/receipts/{receipt_no}/void")
async def void_receipt(receipt_no: str, data: VoidIn, manager: Manager, db: Db) -> ReceiptOut:
    voided = await void_payment(db, manager, receipt_no, data.reason)
    receipt = await load_receipt(db, PaymentReceipt.id == voided.id)
    audit.record(
        db,
        manager,
        f"Voided receipt {receipt_no} (${receipt.amount:,.2f}): {data.reason}",
        receipt.unit.property_id,
    )
    await db.commit()
    return receipt_out(receipt)


@router.get("/receipts/{receipt_no}/download")
async def download_receipt(receipt_no: str, user: CurrentUser, db: Db) -> Response:
    receipt = await load_receipt(db, PaymentReceipt.receipt_no == receipt_no, receipt_scope(user))
    if receipt is None:
        raise not_found("Receipt")
    return Response(
        render_pdf(receipt),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{receipt.receipt_no}.pdf"',
            "Cache-Control": "private, no-store",
        },
    )
