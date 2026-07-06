from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from .. import models, schemas
from ..database import get_db

router = APIRouter(prefix="/api/balances", tags=["balances"])


def _compute(db: Session, user: models.User) -> schemas.UserBalance:
    expenses = (
        db.query(models.Expense)
        .options(joinedload(models.Expense.shares))
        .all()
    )
    users = {u.id: u for u in db.query(models.User).all()}

    total_paid = 0.0
    total_share = 0.0
    you_are_owed = 0.0
    you_owe = 0.0
    pairwise: dict[int, float] = defaultdict(float)  # other_user_id -> net (positive: they owe you)

    for exp in expenses:
        if exp.payer_id == user.id:
            total_paid += exp.amount
        for share in exp.shares:
            if share.user_id == user.id:
                total_share += share.amount
            if share.settled:
                continue
            # Someone owes the payer for this unsettled share.
            if exp.payer_id == user.id and share.user_id != user.id:
                you_are_owed += share.amount
                pairwise[share.user_id] += share.amount
            elif share.user_id == user.id and exp.payer_id != user.id:
                you_owe += share.amount
                pairwise[exp.payer_id] -= share.amount

    breakdown = [
        schemas.BalanceEntry(
            user_id=uid,
            user_name=users[uid].name if uid in users else "Unknown",
            net=round(net, 2),
        )
        for uid, net in sorted(pairwise.items())
        if abs(net) > 0.005
    ]

    return schemas.UserBalance(
        user_id=user.id,
        user_name=user.name,
        total_paid=round(total_paid, 2),
        total_share=round(total_share, 2),
        you_are_owed=round(you_are_owed, 2),
        you_owe=round(you_owe, 2),
        net=round(you_are_owed - you_owe, 2),
        breakdown=breakdown,
    )


@router.get("/{user_id}", response_model=schemas.UserBalance)
def user_balance(user_id: int, db: Session = Depends(get_db)):
    user = db.get(models.User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return _compute(db, user)


@router.get("", response_model=list[schemas.UserBalance])
def all_balances(db: Session = Depends(get_db)):
    users = db.query(models.User).order_by(models.User.name).all()
    return [_compute(db, u) for u in users]
