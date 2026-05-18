from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db

router = APIRouter(prefix="/edges", tags=["edges"])


def _require_admin(user: models.User):
    """写操作仅管理员可执行；普通用户为只读。"""
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="需要管理员权限")


@router.post("", response_model=schemas.EdgeOut)
def create_edge(
    body: schemas.EdgeCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    # 检查两个模块都存在
    for mid in [body.source_id, body.target_id]:
        if not db.query(models.Module).filter(models.Module.id == mid).first():
            raise HTTPException(status_code=404, detail=f"模块 {mid} 不存在")

    # 防止重复连线
    existing = db.query(models.ModuleEdge).filter(
        models.ModuleEdge.source_id == body.source_id,
        models.ModuleEdge.target_id == body.target_id,
    ).first()
    if existing:
        return existing

    from ..models import new_uuid
    edge_id = body.id if body.id else new_uuid()
    edge = models.ModuleEdge(id=edge_id, source_id=body.source_id, target_id=body.target_id)
    db.add(edge)
    db.commit()
    db.refresh(edge)
    return edge


@router.get("", response_model=list[schemas.EdgeOut])
def list_edges(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    # 所有登录用户均可查看连线关系
    return db.query(models.ModuleEdge).all()


@router.delete("/{edge_id}")
def delete_edge(
    edge_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    _require_admin(current_user)
    edge = db.query(models.ModuleEdge).filter(models.ModuleEdge.id == edge_id).first()
    if not edge:
        raise HTTPException(status_code=404, detail="连线不存在")
    db.delete(edge)
    db.commit()
    return {"ok": True}
