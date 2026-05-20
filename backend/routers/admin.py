from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db
from ..wallet_ledger import record_tx, TX_ADMIN_GRANT

router = APIRouter(prefix="/admin", tags=["admin"])


def require_admin(current_user: models.User = Depends(get_current_user)) -> models.User:
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="需要管理员权限")
    return current_user


@router.get("/users", response_model=list[schemas.UserOut])
def list_users(
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    return db.query(models.User).order_by(models.User.created_at).all()


@router.patch("/users/{user_id}/role", response_model=schemas.UserOut)
def update_role(
    user_id: str,
    body: schemas.UserRoleUpdate,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_admin),
):
    if user_id == admin.id:
        raise HTTPException(status_code=400, detail="不能修改自己的角色")
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    user.role = body.role
    db.commit()
    db.refresh(user)
    return user


@router.post("/users/{user_id}/balance", response_model=schemas.UserOut)
def grant_balance(
    user_id: str,
    body: schemas.BalanceGrant,
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    """管理员给指定用户的虚拟钱包发放（或扣减）余额。"""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    new_balance = (user.balance or 0) + body.amount
    if new_balance < 0:
        raise HTTPException(status_code=400, detail="扣减后余额不能为负")
    user.balance = new_balance
    note = "管理员发放" if body.amount > 0 else "管理员扣减"
    record_tx(db, user, TX_ADMIN_GRANT, body.amount, note=note)
    db.commit()
    db.refresh(user)
    return user


# ---- 奖励配置 ----

# 奖励 / 押金金额在 settings 表中的键名
KEY_PUBLISH_REWARD = "reward_publish"
KEY_ITERATE_REWARD = "reward_iterate"
KEY_ITERATE_DEPOSIT = "iterate_deposit"


def _get_setting(db: Session, key: str, default: str = "") -> str:
    s = db.query(models.Setting).filter(models.Setting.key == key).first()
    return s.value if s else default


def _set_setting(db: Session, key: str, value: str):
    s = db.query(models.Setting).filter(models.Setting.key == key).first()
    if s:
        s.value = value
    else:
        db.add(models.Setting(key=key, value=value))


def _to_float(value: str) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


@router.get("/rewards", response_model=schemas.RewardConfig)
def get_rewards(
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    """读取全局奖励配置（未设置过则返回 0）。"""
    return schemas.RewardConfig(
        publish_reward=_to_float(_get_setting(db, KEY_PUBLISH_REWARD, "0")),
        iterate_reward=_to_float(_get_setting(db, KEY_ITERATE_REWARD, "0")),
        iterate_deposit=_to_float(_get_setting(db, KEY_ITERATE_DEPOSIT, "0")),
    )


@router.put("/rewards", response_model=schemas.RewardConfig)
def update_rewards(
    body: schemas.RewardConfig,
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    """保存全局奖励配置。当前仅存数值，实际发放逻辑待用户投稿功能上线后接入。"""
    _set_setting(db, KEY_PUBLISH_REWARD, str(body.publish_reward))
    _set_setting(db, KEY_ITERATE_REWARD, str(body.iterate_reward))
    _set_setting(db, KEY_ITERATE_DEPOSIT, str(body.iterate_deposit))
    db.commit()
    return body
