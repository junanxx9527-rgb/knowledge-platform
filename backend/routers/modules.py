from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db
from datetime import datetime

router = APIRouter(prefix="/modules", tags=["modules"])


def _require_modify(user: models.User):
    if not user.can_modify:
        raise HTTPException(status_code=403, detail="需要修改权限")


@router.post("", response_model=schemas.ModuleOut)
def create_module(
    body: schemas.ModuleCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_modify(current_user)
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
    # All authenticated users with at least can_read see all modules
    return db.query(models.Module).all()


@router.get("/{module_id}", response_model=schemas.ModuleOut)
def get_module(
    module_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    return module


@router.patch("/{module_id}", response_model=schemas.ModuleOut)
def update_module(
    module_id: str,
    body: schemas.ModuleUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_modify(current_user)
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
    _require_modify(current_user)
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
    if not (current_user.can_drag or current_user.can_modify):
        raise HTTPException(status_code=403, detail="需要拖动或修改权限")
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    module.pos_x = body.pos_x
    module.pos_y = body.pos_y
    db.commit()
    db.refresh(module)
    return module


def _cascade_delete(db: Session, module_id: str):
    children = db.query(models.Module).filter(models.Module.parent_id == module_id).all()
    for child in children:
        _cascade_delete(db, child.id)
        db.query(models.ModuleEdge).filter(
            (models.ModuleEdge.source_id == child.id) |
            (models.ModuleEdge.target_id == child.id)
        ).delete()
        db.delete(child)


@router.delete("/{module_id}")
def delete_module(
    module_id: str,
    cascade: bool = Query(True, description="True=级联删除所有子孙；False=只删本节点，子节点变根"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_modify(current_user)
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
    db.delete(module)
    db.commit()
    return {"ok": True}
