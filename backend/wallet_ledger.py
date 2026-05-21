"""钱包流水（WalletTransaction）写入工具。

每个修改 User.balance 的代码点都应当调用 record_tx() 紧随其后，确保流水与余额一致。
所有调用方必须自己处理 db.commit()；本函数只 add 不 commit。
"""
from typing import Optional
from sqlalchemy.orm import Session
from . import models


TX_RECHARGE = "recharge"
TX_PURCHASE = "purchase"
TX_ITERATION_REWARD = "iteration_reward"
TX_PUBLISH_REWARD = "publish_reward"
TX_DEPOSIT_FREEZE = "deposit_freeze"
TX_DEPOSIT_REFUND = "deposit_refund"
TX_ADMIN_GRANT = "admin_grant"


def record_tx(
    db: Session,
    user: models.User,
    tx_type: str,
    amount: float,
    ref_id: Optional[str] = None,
    ref_title: Optional[str] = None,
    note: Optional[str] = None,
) -> models.WalletTransaction:
    """记一条流水。amount 已包含正负号。balance_after 取当前 user.balance（调用方必须先改 balance 再调本函数）。"""
    tx = models.WalletTransaction(
        user_id=user.id,
        type=tx_type,
        amount=amount,
        balance_after=user.balance or 0.0,
        ref_id=ref_id,
        ref_title=ref_title,
        note=note,
    )
    db.add(tx)
    return tx
