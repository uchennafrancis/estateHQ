"""Loading receipts and rendering the official PDF."""

from zoneinfo import ZoneInfo

from fpdf import FPDF
from sqlalchemy import ColumnElement, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from ..config import get_settings
from ..models import PaymentReceipt, Unit
from ..schemas import ReceiptOut

INDIGO = (91, 70, 232)
INK = (24, 24, 27)
MUTED = (100, 116, 139)
RULE = (226, 232, 240)
RED = (190, 18, 60)
LABEL_WIDTH = 38

RECEIPT_LOADS = (
    joinedload(PaymentReceipt.unit).joinedload(Unit.building),
    joinedload(PaymentReceipt.payer),
    joinedload(PaymentReceipt.recorder),
)


async def load_receipt(db: AsyncSession, *where: ColumnElement[bool]) -> PaymentReceipt | None:
    query = select(PaymentReceipt).where(*where).options(*RECEIPT_LOADS)
    return (await db.execute(query)).scalar_one_or_none()


def receipt_out(receipt: PaymentReceipt) -> ReceiptOut:
    return ReceiptOut(
        receipt_no=receipt.receipt_no,
        unit_id=receipt.unit_id,
        unit_number=receipt.unit.unit_number,
        property_name=receipt.unit.building.name,
        payer_name=receipt.payer.full_name,
        recorded_by=receipt.recorder.full_name,
        category=receipt.category,
        amount=receipt.amount,
        payment_method=receipt.payment_method,
        status=receipt.status,
        void_reason=receipt.void_reason,
        paid_at=receipt.paid_at,
    )


def _latin(value: str) -> str:
    """The built-in PDF fonts are Latin-1; replace anything outside it."""
    return value.encode("latin-1", "replace").decode("latin-1")


def _rows(receipt: PaymentReceipt) -> list[tuple[str, str]]:
    prop = receipt.unit.building
    issued = receipt.paid_at.astimezone(ZoneInfo(get_settings().timezone))
    rows = [
        ("Receipt number", receipt.receipt_no),
        ("Date issued", issued.strftime("%d %B %Y, %H:%M")),
        ("Received from", receipt.payer.full_name),
        ("Unit", f"{receipt.unit.unit_number} ({receipt.unit.unit_type})"),
        ("Property", f"{prop.code} {prop.name}, {prop.state}"),
        ("Ledger", receipt.category),
        ("Payment method", receipt.payment_method),
        ("Recorded by", receipt.recorder.full_name),
    ]
    if receipt.months_covered:
        rows.append(("Months covered", str(receipt.months_covered)))
    if receipt.void_reason:
        rows.append(("Void reason", receipt.void_reason))
    return rows


def render_pdf(receipt: PaymentReceipt) -> bytes:
    pdf = FPDF(format="A5")
    pdf.set_margin(14)
    pdf.set_title(f"Receipt {receipt.receipt_no}")
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 18)
    pdf.set_text_color(*INDIGO)
    pdf.cell(0, 9, "estateHQ(ptms)", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(*MUTED)
    pdf.cell(0, 6, "Official payment receipt", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)

    voided = receipt.status == "Voided"
    amount = f"${receipt.amount:,.2f}"
    pdf.set_font("Helvetica", "B", 26)
    pdf.set_text_color(*(RED if voided else INK))
    pdf.cell(0, 13, f"{amount}  VOID" if voided else amount, new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    pdf.set_draw_color(*RULE)
    for label, value in _rows(receipt):
        pdf.line(pdf.l_margin, pdf.get_y(), pdf.w - pdf.r_margin, pdf.get_y())
        pdf.ln(2)
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(*MUTED)
        pdf.cell(LABEL_WIDTH, 6, label)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(*INK)
        pdf.multi_cell(0, 6, _latin(value), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1)
    return bytes(pdf.output())
