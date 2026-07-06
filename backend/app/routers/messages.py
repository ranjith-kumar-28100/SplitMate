from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..whatsapp import send_message

router = APIRouter(prefix="/api/messages", tags=["messages"])


def _share_body(share: models.ExpenseShare) -> str:
    exp = share.expense
    payer = exp.payer
    lines = [
        f"Hi {share.user.name}! 💸",
        f'Your share for "{exp.description}" (total ₹{exp.amount:.2f}) is '
        f"*₹{share.amount:.2f}*.",
        f"{payer.name} paid for it.",
    ]
    if payer.upi_id:
        lines.append(f"You can pay {payer.name} at UPI: {payer.upi_id}")
    lines.append("Please share a screenshot or UPI reference once done. Thanks!")
    return "\n".join(lines)


@router.post("/notify-share", response_model=schemas.MessagePreview)
def notify_share(share_id: int, db: Session = Depends(get_db)):
    share = db.get(models.ExpenseShare, share_id)
    if not share:
        raise HTTPException(status_code=404, detail="Share not found")
    body = _share_body(share)
    result = send_message(share.user.phone, body)
    return schemas.MessagePreview(
        to_name=share.user.name,
        to_phone=share.user.phone,
        body=body,
        whatsapp_url=result.whatsapp_url,
        sent=result.sent,
    )


@router.post("/notify-expense/{expense_id}", response_model=list[schemas.MessagePreview])
def notify_expense(expense_id: int, db: Session = Depends(get_db)):
    expense = db.get(models.Expense, expense_id)
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")

    previews: list[schemas.MessagePreview] = []
    for share in expense.shares:
        if share.settled or share.user_id == expense.payer_id:
            continue
        body = _share_body(share)
        result = send_message(share.user.phone, body)
        previews.append(
            schemas.MessagePreview(
                to_name=share.user.name,
                to_phone=share.user.phone,
                body=body,
                whatsapp_url=result.whatsapp_url,
                sent=result.sent,
            )
        )
    return previews
