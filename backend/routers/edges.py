from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db

router = APIRouter(prefix="/edges", tags=["edges"])


def _module_visible(module: models.Module | None, user: models.User) -> bool:
    if not module:
        return False
    if module.owner_user_id is None:
        return True
    return module.owner_user_id == user.id


def _is_pending_submit(module: models.Module, db: Session) -> bool:
    if module.owner_user_id is None:
        return False
    return db.query(models.SubmitRequest).filter(
        models.SubmitRequest.module_id == module.id,
        models.SubmitRequest.status == "pending",
    ).first() is not None


def _block_if_crosses_public(
    db: Session, source: models.Module, target: models.Module,
) -> None:
    """如果一端是「审核中私有模块」、另一端是公共模块，禁止新建/删除连线
    （会改变待审模块与公共图谱的关系，必须先「取消审核」）。"""
    s_pending = _is_pending_submit(source, db)
    t_pending = _is_pending_submit(target, db)
    if not (s_pending or t_pending):
        return
    other = target if s_pending else source
    if other.owner_user_id is None:
        raise HTTPException(
            status_code=400,
            detail="该模块正在审核中，不能调整与公共模块的连线关系；如需修改请先「取消审核」",
        )


@router.post("", response_model=schemas.EdgeOut)
def create_edge(
    body: schemas.EdgeCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """创建连线：
      - admin → 公共连线（owner=None），两端必须都是公共模块
      - user  → 私有连线（owner=current_user.id），两端必须对自己可见
                （公共模块 + 自己的私有模块均可，不能涉及他人私有模块）
    """
    source = db.query(models.Module).filter(models.Module.id == body.source_id).first()
    target = db.query(models.Module).filter(models.Module.id == body.target_id).first()
    if not _module_visible(source, current_user):
        raise HTTPException(status_code=404, detail=f"模块 {body.source_id} 不存在")
    if not _module_visible(target, current_user):
        raise HTTPException(status_code=404, detail=f"模块 {body.target_id} 不存在")

    if current_user.role == "admin":
        # admin 只能在公共模块之间连线
        if source.owner_user_id is not None or target.owner_user_id is not None:
            raise HTTPException(status_code=403, detail="无权操作他人私有模块")
        owner_user_id = None
    else:
        owner_user_id = current_user.id

    _block_if_crosses_public(db, source, target)

    # 防止重复连线（同 owner 范围内）
    dup_q = db.query(models.ModuleEdge).filter(
        models.ModuleEdge.source_id == body.source_id,
        models.ModuleEdge.target_id == body.target_id,
    )
    if owner_user_id is None:
        dup_q = dup_q.filter(models.ModuleEdge.owner_user_id.is_(None))
    else:
        dup_q = dup_q.filter(models.ModuleEdge.owner_user_id == owner_user_id)
    existing = dup_q.first()
    if existing:
        return existing

    from ..models import new_uuid
    edge_id = body.id if body.id else new_uuid()
    edge = models.ModuleEdge(
        id=edge_id,
        source_id=body.source_id,
        target_id=body.target_id,
        owner_user_id=owner_user_id,
    )
    db.add(edge)
    db.commit()
    db.refresh(edge)
    return edge


@router.get("", response_model=list[schemas.EdgeOut])
def list_edges(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """返回当前用户可见的连线：
      - admin：公共连线（owner=None）
      - user：公共连线 + 自己的私有连线"""
    q = db.query(models.ModuleEdge)
    if current_user.role == "admin":
        q = q.filter(models.ModuleEdge.owner_user_id.is_(None))
    else:
        q = q.filter(
            (models.ModuleEdge.owner_user_id.is_(None)) |
            (models.ModuleEdge.owner_user_id == current_user.id)
        )
    return q.all()


@router.delete("/{edge_id}")
def delete_edge(
    edge_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    edge = db.query(models.ModuleEdge).filter(models.ModuleEdge.id == edge_id).first()
    if not edge:
        raise HTTPException(status_code=404, detail="连线不存在")
    # 公共连线仅 admin 可删；私有连线仅 owner 自己可删
    if edge.owner_user_id is None:
        if current_user.role != "admin":
            raise HTTPException(status_code=403, detail="需要管理员权限")
    else:
        if edge.owner_user_id != current_user.id:
            raise HTTPException(status_code=403, detail="无权操作他人私有连线")

    # 审核中：禁止删除连接「审核模块 ↔ 公共模块」的私有连线
    source = db.query(models.Module).filter(models.Module.id == edge.source_id).first()
    target = db.query(models.Module).filter(models.Module.id == edge.target_id).first()
    if source and target:
        _block_if_crosses_public(db, source, target)

    db.delete(edge)
    db.commit()
    return {"ok": True}
