from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db
from datetime import datetime

router = APIRouter(prefix="/modules", tags=["modules"])


@router.post("", response_model=schemas.ModuleOut)
def create_module(
    body: schemas.ModuleCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    module = models.Module(**body.model_dump(), created_by=current_user.id)
    db.add(module)
    db.commit()
    db.refresh(module)
    return module


@router.get("", response_model=list[schemas.ModuleOut])
def list_modules(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return db.query(models.Module).filter(models.Module.created_by == current_user.id).all()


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
    module = db.query(models.Module).filter(
        models.Module.id == module_id,
        models.Module.created_by == current_user.id,
    ).first()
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
    module = db.query(models.Module).filter(
        models.Module.id == module_id,
        models.Module.created_by == current_user.id,
    ).first()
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
    module = db.query(models.Module).filter(
        models.Module.id == module_id,
        models.Module.created_by == current_user.id,
    ).first()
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
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    module = db.query(models.Module).filter(
        models.Module.id == module_id,
        models.Module.created_by == current_user.id,
    ).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    _cascade_delete(db, module_id)
    db.query(models.ModuleEdge).filter(
        (models.ModuleEdge.source_id == module_id) |
        (models.ModuleEdge.target_id == module_id)
    ).delete()
    db.delete(module)
    db.commit()
    return {"ok": True}
