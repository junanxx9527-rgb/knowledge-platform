from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db
from datetime import datetime

router = APIRouter(prefix="/modules", tags=["modules"])


def _require_admin(user: models.User):
    """写操作仅管理员可执行；普通用户为只读。"""
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="需要管理员权限")


def _has_full_access(module: models.Module, user: models.User, db: Session) -> bool:
    """判断 user 是否能看到 module 的完整内容。
    管理员、模块创建者、免费模块对所有人开放；付费模块需购买记录。"""
    if user.role == "admin":
        return True
    if module.created_by == user.id:
        return True
    if (module.price or 0) <= 0:
        return True
    owned = db.query(models.Purchase).filter(
        models.Purchase.user_id == user.id,
        models.Purchase.module_id == module.id,
    ).first()
    return owned is not None


def _preview_content(content):
    """付费未解锁时只返回正文首个块作为试看片段（Tiptap doc 的第一个 block）。"""
    if not isinstance(content, dict):
        return content
    blocks = content.get("content")
    if not isinstance(blocks, list) or len(blocks) <= 1:
        return content
    return {**content, "content": blocks[:1]}


def _serialize(module: models.Module, user: models.User, db: Session) -> dict:
    """把模块序列化为响应字典；未解锁时标记 locked 并把 content 截断为试看片段。"""
    data = schemas.ModuleOut.model_validate(module).model_dump()
    locked = not _has_full_access(module, user, db)
    data["locked"] = locked
    if locked:
        data["content"] = _preview_content(module.content)
    return data


@router.post("", response_model=schemas.ModuleOut)
def create_module(
    body: schemas.ModuleCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    data = body.model_dump(exclude_unset=True)
    if "id" not in data or data["id"] is None:
        from ..models import new_uuid
        data["id"] = new_uuid()
    module = models.Module(**data, created_by=current_user.id)
    db.add(module)
    db.commit()
    db.refresh(module)
    return module


@router.get("", response_model=list[schemas.ModuleOut])
def list_modules(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    # 所有登录用户均可查看完整图谱；付费未解锁的模块 content 仅返回试看片段
    modules = db.query(models.Module).all()
    return [_serialize(m, current_user, db) for m in modules]


@router.get("/{module_id}", response_model=schemas.ModuleOut)
def get_module(
    module_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    # 付费门槛：未解锁时 content 截断为试看片段，locked=True
    return _serialize(module, current_user, db)


@router.post("/{module_id}/purchase", response_model=schemas.ModuleOut)
def purchase_module(
    module_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """用虚拟余额购买（解锁）一个付费模块。"""
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")

    if current_user.role == "admin" or module.created_by == current_user.id:
        raise HTTPException(status_code=400, detail="你已拥有该模块的完整访问权限")
    if (module.price or 0) <= 0:
        raise HTTPException(status_code=400, detail="该模块免费，无需购买")

    existing = db.query(models.Purchase).filter(
        models.Purchase.user_id == current_user.id,
        models.Purchase.module_id == module_id,
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="你已购买过该模块")

    if (current_user.balance or 0) < module.price:
        raise HTTPException(
            status_code=400,
            detail=f"余额不足：当前余额 ¥{current_user.balance:.2f}，需要 ¥{module.price:.2f}",
        )

    current_user.balance -= module.price
    db.add(models.Purchase(
        user_id=current_user.id,
        module_id=module_id,
        price_paid=module.price,
    ))
    db.commit()
    db.refresh(module)
    return _serialize(module, current_user, db)


@router.patch("/{module_id}", response_model=schemas.ModuleOut)
def update_module(
    module_id: str,
    body: schemas.ModuleUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(module, k, v)
    module.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(module)
    return module


@router.put("/{module_id}/content", response_model=schemas.ModuleOut)
def update_content(
    module_id: str,
    body: schemas.ModuleContentUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    module.content = body.content
    module.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(module)
    return module


@router.put("/{module_id}/position", response_model=schemas.ModuleOut)
def update_position(
    module_id: str,
    body: schemas.ModulePositionUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    # 拖动即位置写入，仅管理员可执行
    _require_admin(current_user)
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    module.pos_x = body.pos_x
    module.pos_y = body.pos_y
    db.commit()
    db.refresh(module)
    return module


def _refund_pending_deposits(db: Session, module_id: str):
    """删除模块前，退还该模块下所有待审迭代申请已冻结的押金，避免误吞用户押金。"""
    pending = db.query(models.IterationRequest).filter(
        models.IterationRequest.module_id == module_id,
        models.IterationRequest.status == "pending",
        models.IterationRequest.deposit_paid > 0,
    ).all()
    for req in pending:
        applicant = db.query(models.User).filter(models.User.id == req.user_id).first()
        if applicant:
            applicant.balance = (applicant.balance or 0) + req.deposit_paid


def _cascade_delete(db: Session, module_id: str):
    children = db.query(models.Module).filter(models.Module.parent_id == module_id).all()
    for child in children:
        _cascade_delete(db, child.id)
        db.query(models.ModuleEdge).filter(
            (models.ModuleEdge.source_id == child.id) |
            (models.ModuleEdge.target_id == child.id)
        ).delete()
        _refund_pending_deposits(db, child.id)
        db.query(models.IterationRequest).filter(
            models.IterationRequest.module_id == child.id
        ).delete()
        db.delete(child)


@router.delete("/{module_id}")
def delete_module(
    module_id: str,
    cascade: bool = Query(True, description="True=级联删除所有子孙；False=只删本节点，子节点变根"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")

    if cascade:
        _cascade_delete(db, module_id)
    else:
        # Orphan mode: promote direct children to root (or to grandparent)
        db.query(models.Module).filter(
            models.Module.parent_id == module_id
        ).update({"parent_id": module.parent_id})

    db.query(models.ModuleEdge).filter(
        (models.ModuleEdge.source_id == module_id) |
        (models.ModuleEdge.target_id == module_id)
    ).delete()
    _refund_pending_deposits(db, module_id)
    db.query(models.IterationRequest).filter(
        models.IterationRequest.module_id == module_id
    ).delete()
    db.delete(module)
    db.commit()
    return {"ok": True}
