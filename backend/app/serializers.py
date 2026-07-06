from .config import settings
from . import models, schemas


def _abs_url(path: str | None) -> str | None:
    if not path:
        return None
    return f"{settings.public_base_url.rstrip('/')}/uploads/{path}"


def expense_out(expense: models.Expense) -> schemas.ExpenseOut:
    return schemas.ExpenseOut(
        id=expense.id,
        description=expense.description,
        amount=expense.amount,
        payer_id=expense.payer_id,
        payer_name=expense.payer.name if expense.payer else "",
        invoice_url=_abs_url(expense.invoice_path),
        notes=expense.notes,
        created_at=expense.created_at,
        shares=[
            schemas.ShareOut(
                id=s.id,
                user_id=s.user_id,
                user_name=s.user.name if s.user else "",
                amount=s.amount,
                settled=s.settled,
                payments=[payment_out(p) for p in s.payments],
            )
            for s in expense.shares
        ],
    )


def payment_out(payment: models.Payment) -> schemas.PaymentOut:
    return schemas.PaymentOut(
        id=payment.id,
        share_id=payment.share_id,
        amount=payment.amount,
        method=payment.method,
        upi_ref=payment.upi_ref,
        proof_url=_abs_url(payment.proof_path),
        status=payment.status,
        created_at=payment.created_at,
    )
