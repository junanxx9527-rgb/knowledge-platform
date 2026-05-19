from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db

router = APIRouter(prefix="/wallet", tags=["wallet"])


@router.post("/recharge", response_model=schemas.UserOut)
def recharge(
    body: schemas.WalletRecharge,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """模拟充值：给自己的虚拟钱包加余额（无真实扣款）。"""
    current_user.balance = (current_user.balance or 0) + body.amount
    db.commit()
    db.refresh(current_user)
    return current_user


@router.get("/purchases", response_model=list[schemas.PurchaseOut])
def my_purchases(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """当前用户的购买记录（按时间倒序），含模块标题。"""
    rows = (
        db.query(models.Purchase, models.Module.title)
        .join(models.Module, models.Purchase.module_id == models.Module.id)
        .filter(models.Purchase.user_id == current_user.id)
        .order_by(models.Purchase.created_at.desc())
        .all()
    )
    return [
        schemas.PurchaseOut(
            id=p.id,
            module_id=p.module_id,
            module_title=title,
            price_paid=p.price_paid,
            created_at=p.created_at,
        )
        for p, title in rows
    ]
