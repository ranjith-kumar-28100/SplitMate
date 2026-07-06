from fastapi import APIRouter, Depends, HTTPException, UploadFile
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..serializers import expense_out
from ..uploads import save_upload

router = APIRouter(prefix="/api/expenses", tags=["expenses"])


def _round2(value: float) -> float:
    return round(value + 1e-9, 2)


def _build_shares(payload: schemas.ExpenseCreate) -> list[tuple[int, float]]:
    """Return a list of (user_id, amount) tuples for the expense."""
    if payload.shares:
        total = _round2(sum(s.amount or 0 for s in payload.shares))
        if abs(total - _round2(payload.amount)) > 0.01:
            raise HTTPException(
                status_code=400,
                detail=f"Custom shares ({total}) must sum to the expense amount ({payload.amount})",
            )
        return [(s.user_id, _round2(s.amount or 0)) for s in payload.shares]

    ids = payload.participant_ids
    if not ids:
        raise HTTPException(status_code=400, detail="Provide participant_ids or explicit shares")

    # Equal split, distributing rounding remainder to the first participants.
    n = len(ids)
    base = _round2(payload.amount / n)
    amounts = [base] * n
    drift = _round2(payload.amount - base * n)
    # spread the leftover cents across the first entries
    cents = int(round(drift * 100))
    step = 1 if cents >= 0 else -1
    for i in range(abs(cents)):
        amounts[i % n] = _round2(amounts[i % n] + step * 0.01)
    return list(zip(ids, amounts))


@router.get("", response_model=list[schemas.ExpenseOut])
def list_expenses(db: Session = Depends(get_db)):
    expenses = db.query(models.Expense).order_by(models.Expense.created_at.desc()).all()
    return [expense_out(e) for e in expenses]


@router.get("/{expense_id}", response_model=schemas.ExpenseOut)
def get_expense(expense_id: int, db: Session = Depends(get_db)):
    expense = db.get(models.Expense, expense_id)
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    return expense_out(expense)


@router.post("", response_model=schemas.ExpenseOut, status_code=201)
def create_expense(payload: schemas.ExpenseCreate, db: Session = Depends(get_db)):
    payer = db.get(models.User, payload.payer_id)
    if not payer:
        raise HTTPException(status_code=404, detail="Payer not found")

    share_pairs = _build_shares(payload)
    user_ids = {uid for uid, _ in share_pairs}
    found = db.query(models.User).filter(models.User.id.in_(user_ids)).count()
    if found != len(user_ids):
        raise HTTPException(status_code=404, detail="One or more participants do not exist")

    expense = models.Expense(
        description=payload.description,
        amount=_round2(payload.amount),
        payer_id=payload.payer_id,
        notes=payload.notes,
    )
    for uid, amount in share_pairs:
        # The payer's own share is auto-settled (they already paid).
        expense.shares.append(
            models.ExpenseShare(user_id=uid, amount=amount, settled=(uid == payload.payer_id))
        )
    db.add(expense)
    db.commit()
    db.refresh(expense)
    return expense_out(expense)


@router.post("/{expense_id}/invoice", response_model=schemas.ExpenseOut)
def upload_invoice(expense_id: int, file: UploadFile, db: Session = Depends(get_db)):
    expense = db.get(models.Expense, expense_id)
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    expense.invoice_path = save_upload(file)
    db.commit()
    db.refresh(expense)
    return expense_out(expense)


@router.delete("/{expense_id}", status_code=204)
def delete_expense(expense_id: int, db: Session = Depends(get_db)):
    expense = db.get(models.Expense, expense_id)
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    db.delete(expense)
    db.commit()
