from fastapi import APIRouter, Depends, HTTPException, UploadFile
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..serializers import payment_out
from ..uploads import save_upload

router = APIRouter(prefix="/api/payments", tags=["payments"])


@router.get("", response_model=list[schemas.PaymentOut])
def list_payments(share_id: int | None = None, db: Session = Depends(get_db)):
    query = db.query(models.Payment)
    if share_id is not None:
        query = query.filter(models.Payment.share_id == share_id)
    payments = query.order_by(models.Payment.created_at.desc()).all()
    return [payment_out(p) for p in payments]


@router.post("", response_model=schemas.PaymentOut, status_code=201)
def create_payment(payload: schemas.PaymentCreate, db: Session = Depends(get_db)):
    share = db.get(models.ExpenseShare, payload.share_id)
    if not share:
        raise HTTPException(status_code=404, detail="Share not found")
    if share.settled:
        raise HTTPException(status_code=400, detail="This share is already settled")

    payment = models.Payment(
        share_id=share.id,
        amount=payload.amount if payload.amount is not None else share.amount,
        method=payload.method,
        upi_ref=payload.upi_ref,
        status="pending",
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)
    return payment_out(payment)


@router.post("/{payment_id}/proof", response_model=schemas.PaymentOut)
def upload_proof(payment_id: int, file: UploadFile, db: Session = Depends(get_db)):
    payment = db.get(models.Payment, payment_id)
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    payment.proof_path = save_upload(file)
    if payment.method == "upi":
        payment.method = "screenshot"
    db.commit()
    db.refresh(payment)
    return payment_out(payment)


@router.post("/{payment_id}/confirm", response_model=schemas.PaymentOut)
def confirm_payment(payment_id: int, db: Session = Depends(get_db)):
    """The payer confirms they received the money; the share is then settled."""
    payment = db.get(models.Payment, payment_id)
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    payment.status = "confirmed"
    payment.share.settled = True
    db.commit()
    db.refresh(payment)
    return payment_out(payment)


@router.delete("/{payment_id}", status_code=204)
def delete_payment(payment_id: int, db: Session = Depends(get_db)):
    payment = db.get(models.Payment, payment_id)
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    was_confirmed = payment.status == "confirmed"
    share = payment.share
    db.delete(payment)
    db.flush()
    # If we removed the confirming payment, re-open the share unless another confirmed one exists.
    if was_confirmed and share:
        still_confirmed = any(p.status == "confirmed" for p in share.payments)
        share.settled = still_confirmed
    db.commit()
