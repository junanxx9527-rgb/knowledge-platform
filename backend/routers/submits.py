"""「申请把私有模块提交为公共模块」的接口。

数据模型：SubmitRequest（参见 models.py 的注释）。流程：
  1. user 在私有模块上 POST /modules/{id}/submit → 冻结押金 + 建 pending 申请
  2. 申请期间该模块被「软冻结」：内容编辑禁、与公共模块的父子/连线修改禁、删除禁；
     与用户自己其他私有模块的关系、位置拖动均放行（见 routers/modules.py、edges.py）
  3. 用户可 DELETE /submit-requests/{id} 撤销，押金退还
  4. admin GET /submit-requests 列表 + POST /{id}/review 审核：
     - approve → 模块 owner_user_id=None，退押金 + 按 reward_publish 发奖
     - reject  → 由 admin 选退还 / 没收押金
"""
from fastapi import APIRouter, Depends, HTTPException, Query, BackgroundTasks
from sqlalchemy.orm import Session
from datetime import datetime
from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db
from ..wallet_ledger import (
    record_tx, TX_PUBLISH_REWARD, TX_DEPOSIT_FREEZE, TX_DEPOSIT_REFUND,
)
from .admin import (
    require_admin, _get_setting, _to_float,
    KEY_PUBLISH_REWARD, KEY_ITERATE_DEPOSIT,
)
from ..services.ai_review import score_content, coerce_score

router = APIRouter(tags=["submits"])


def _serialize(
    req: models.SubmitRequest,
    module_title: str,
    user: models.User | None,
) -> schemas.SubmitOut:
    return schemas.SubmitOut(
        id=req.id,
        module_id=req.module_id,
        module_title=module_title,
        user_id=req.user_id,
        user_email=user.email if user else "",
        user_nickname=user.nickname if user else None,
        user_avatar_url=user.avatar_url if user else None,
        content_snapshot=req.content_snapshot,
        status=req.status,
        review_note=req.review_note,
        reward_paid=req.reward_paid,
        deposit_paid=req.deposit_paid or 0.0,
        deposit_refunded=req.deposit_refunded or False,
        created_at=req.created_at,
        reviewed_at=req.reviewed_at,
        ai_score=req.ai_score,
        ai_review=req.ai_review,
    )


# ---- 用户侧：发起 / 我的列表 / 取消 ----

@router.post("/modules/{module_id}/submit", response_model=schemas.SubmitOut)
def submit_module(
    module_id: str,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """把自己的私有模块提交申请变为公共模块。冻结一笔押金。"""
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")

    # 仅 owner 自己能提交（admin 的模块本身就是公共，无需提交）
    if module.owner_user_id != current_user.id:
        raise HTTPException(status_code=403, detail="只能提交自己创建的私有模块")

    # 已有 pending → 拒
    dup = db.query(models.SubmitRequest).filter(
        models.SubmitRequest.module_id == module_id,
        models.SubmitRequest.status == "pending",
    ).first()
    if dup:
        raise HTTPException(status_code=400, detail="该模块已有一条待审核的提交申请")

    deposit = _to_float(_get_setting(db, KEY_ITERATE_DEPOSIT, "0"))
    if deposit > 0 and (current_user.balance or 0) < deposit:
        raise HTTPException(
            status_code=400,
            detail=f"余额不足：申请提交模块需冻结 ¥{deposit:.2f} 押金，"
                   f"当前余额 ¥{(current_user.balance or 0):.2f}",
        )
    if deposit > 0:
        current_user.balance = (current_user.balance or 0) - deposit

    req = models.SubmitRequest(
        module_id=module_id,
        user_id=current_user.id,
        content_snapshot=module.content,
        deposit_paid=deposit,
    )
    db.add(req)
    if deposit > 0:
        db.flush()
        record_tx(
            db, current_user, TX_DEPOSIT_FREEZE, -deposit,
            ref_id=req.id, ref_title=module.title,
            note=f"申请提交「{module.title}」冻结押金",
        )
    db.commit()
    db.refresh(req)
    # 评审改为「管理员手动触发」（模块管理页的 AI 评审按钮），这里不自动打分，保持可控、省 token。
    # 若将来想恢复「提交即自动评分」，取消下一行注释即可。
    # background_tasks.add_task(_score_submit_bg, req.id)
    return _serialize(req, module.title, current_user)


@router.get("/submit-requests/mine", response_model=list[schemas.SubmitOut])
def my_submits(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """当前用户提交过的发布申请（按时间倒序，含历史驳回）。"""
    rows = (
        db.query(models.SubmitRequest, models.Module.title, models.User)
        .join(models.Module, models.SubmitRequest.module_id == models.Module.id)
        .join(models.User, models.SubmitRequest.user_id == models.User.id)
        .filter(models.SubmitRequest.user_id == current_user.id)
        .order_by(models.SubmitRequest.created_at.desc())
        .all()
    )
    return [_serialize(r, title, u) for r, title, u in rows]


@router.get("/submit-requests/config", response_model=schemas.SubmitConfig)
def submit_config(
    db: Session = Depends(get_db),
    _user: models.User = Depends(get_current_user),
):
    """押金沿用 iterate_deposit 配置；前端在弹窗里读取展示。"""
    return schemas.SubmitConfig(
        deposit=_to_float(_get_setting(db, KEY_ITERATE_DEPOSIT, "0")),
    )


@router.delete("/submit-requests/{request_id}")
def cancel_submit(
    request_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """用户主动取消自己的待审申请：删除记录 + 退押金。已通过 / 驳回的不可取消。"""
    req = db.query(models.SubmitRequest).filter(
        models.SubmitRequest.id == request_id
    ).first()
    if not req:
        raise HTTPException(status_code=404, detail="申请不存在")
    if req.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="只能取消自己的申请")
    if req.status != "pending":
        raise HTTPException(status_code=400, detail="该申请已审核，无法取消")

    module = db.query(models.Module).filter(models.Module.id == req.module_id).first()
    title = module.title if module else "(已删模块)"
    if req.deposit_paid and not req.deposit_refunded:
        current_user.balance = (current_user.balance or 0) + req.deposit_paid
        record_tx(
            db, current_user, TX_DEPOSIT_REFUND, req.deposit_paid,
            ref_id=req.id, ref_title=title, note="用户取消申请，押金退还",
        )
    db.delete(req)
    db.commit()
    return {"ok": True}


# ---- 管理员侧：列表 / 审核 / 红点 / 审核图谱 / 删除 ----

@router.get("/submit-requests/pending-count", response_model=schemas.SubmitPendingCount)
def pending_count(
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    n = (
        db.query(models.SubmitRequest)
        .filter(models.SubmitRequest.status == "pending")
        .count()
    )
    return schemas.SubmitPendingCount(count=n)


@router.get("/submit-requests", response_model=list[schemas.SubmitOut])
def list_submits(
    status: str | None = Query(None, description="按状态筛选：pending / approved / rejected"),
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    q = (
        db.query(models.SubmitRequest, models.Module.title, models.User)
        .join(models.Module, models.SubmitRequest.module_id == models.Module.id)
        .join(models.User, models.SubmitRequest.user_id == models.User.id)
    )
    if status:
        q = q.filter(models.SubmitRequest.status == status)
    rows = q.order_by(models.SubmitRequest.created_at.desc()).all()
    return [_serialize(r, title, u) for r, title, u in rows]


@router.get("/submit-requests/{request_id}/preview", response_model=schemas.SubmitReviewView)
def review_view(
    request_id: str,
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    """审核图谱预览：返回申请 + 待审模块 + 它与已有公共模块之间的私有连线。
    admin 前端拉 /modules、/edges 渲染公共图谱后，再把这三样叠上去。"""
    # 局部导入避免循环依赖（routers.modules 也会依赖本模块的辅助函数将来扩展时）
    from .modules import _serialize as _serialize_module

    req = db.query(models.SubmitRequest).filter(
        models.SubmitRequest.id == request_id
    ).first()
    if not req:
        raise HTTPException(status_code=404, detail="申请不存在")
    module = db.query(models.Module).filter(models.Module.id == req.module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="对应模块已删除")
    applicant = db.query(models.User).filter(models.User.id == req.user_id).first()

    # 序列化模块时按 admin 视角（看不到私有模块）——但本模块本身是私有，要单独构造
    # admin 视图：parent_id 若指向私有模块则隐藏（视为根挂在公共图谱上）；
    # owner_user_id 仍保留，让前端知道这是个「外来叠加」节点。
    parent_public_only = None
    if module.parent_id:
        parent = db.query(models.Module).filter(models.Module.id == module.parent_id).first()
        if parent and parent.owner_user_id is None:
            parent_public_only = parent.id

    pending_module = schemas.ModuleOut(
        id=module.id,
        title=module.title,
        module_type=module.module_type,
        level=module.level,
        parent_id=parent_public_only,
        content=req.content_snapshot,
        price=module.price,
        created_by=module.created_by,
        owner_user_id=module.owner_user_id,
        version=module.version,
        is_published=module.is_published,
        pos_x=module.pos_x,
        pos_y=module.pos_y,
        created_at=module.created_at,
        updated_at=module.updated_at,
        locked=False,
        is_new=False,
        pending_submit=True,
    )

    # 收集申请人的私有连线中、另一端是公共模块的边（admin 能看见的部分）
    edges = db.query(models.ModuleEdge).filter(
        models.ModuleEdge.owner_user_id == req.user_id,
        ((models.ModuleEdge.source_id == module.id) | (models.ModuleEdge.target_id == module.id)),
    ).all()
    related_edges: list[schemas.EdgeOut] = []
    for e in edges:
        other_id = e.target_id if e.source_id == module.id else e.source_id
        other = db.query(models.Module).filter(models.Module.id == other_id).first()
        if other and other.owner_user_id is None:
            related_edges.append(schemas.EdgeOut.model_validate(e))

    return schemas.SubmitReviewView(
        request=_serialize(req, module.title, applicant),
        pending_module=pending_module,
        related_edges=related_edges,
    )


@router.post("/submit-requests/{request_id}/review", response_model=schemas.SubmitOut)
def review_submit(
    request_id: str,
    body: schemas.SubmitReview,
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    """审核：
      - approve：模块 owner_user_id 置 None（变公共）+ 退押金 + 按 reward_publish 发奖
      - reject ：管理员选退还 / 没收押金"""
    if body.action not in ("approve", "reject"):
        raise HTTPException(status_code=400, detail="action 必须为 approve 或 reject")

    req = db.query(models.SubmitRequest).filter(
        models.SubmitRequest.id == request_id
    ).first()
    if not req:
        raise HTTPException(status_code=404, detail="申请不存在")
    if req.status != "pending":
        raise HTTPException(status_code=400, detail="该申请已处理过")

    module = db.query(models.Module).filter(models.Module.id == req.module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="对应模块已不存在")

    applicant = db.query(models.User).filter(models.User.id == req.user_id).first()
    note = (body.review_note or "").strip() or None

    if body.action == "approve":
        # 模块变公共：owner_user_id=None。其他字段（content/parent/pos）保持现状——
        # 「通过后该模块对该用户和其他公共模块没有区别」，位置即用户提交时的最新值。
        # 注：用户的私有子模块仍挂在它下面（parent_id 跨私公边界本来就允许，仅子模块 owner 可见）
        module.owner_user_id = None
        module.updated_at = datetime.utcnow()

        # 把该模块周围、申请人的私有连线中「另一端是公共模块」的边提升为公共连线，
        # 否则模块虽然公开了、admin 却看不到这些逻辑关系。
        # 另一端仍是申请人私有模块的边保持私有（admin 本就看不见那端，公开连线也无意义）。
        side_edges = db.query(models.ModuleEdge).filter(
            models.ModuleEdge.owner_user_id == req.user_id,
            ((models.ModuleEdge.source_id == module.id) | (models.ModuleEdge.target_id == module.id)),
        ).all()
        for e in side_edges:
            other_id = e.target_id if e.source_id == module.id else e.source_id
            other = db.query(models.Module).filter(models.Module.id == other_id).first()
            if not other or other.owner_user_id is not None:
                continue
            # 同源同向的公共连线已存在 → 删私有，避免视觉重复；否则 owner=None 就地提升
            existing_public = db.query(models.ModuleEdge).filter(
                models.ModuleEdge.source_id == e.source_id,
                models.ModuleEdge.target_id == e.target_id,
                models.ModuleEdge.owner_user_id.is_(None),
            ).first()
            if existing_public:
                db.delete(e)
            else:
                e.owner_user_id = None

        reward = _to_float(_get_setting(db, KEY_PUBLISH_REWARD, "0"))
        if applicant:
            if req.deposit_paid:
                applicant.balance = (applicant.balance or 0) + req.deposit_paid
                record_tx(
                    db, applicant, TX_DEPOSIT_REFUND, req.deposit_paid,
                    ref_id=req.id, ref_title=module.title, note="模块发布申请通过，押金退还",
                )
            if reward > 0:
                applicant.balance = (applicant.balance or 0) + reward
                record_tx(
                    db, applicant, TX_PUBLISH_REWARD, reward,
                    ref_id=req.id, ref_title=module.title, note=f"发布模块「{module.title}」奖励",
                )
        req.status = "approved"
        req.reward_paid = reward
        req.deposit_refunded = True
    else:
        req.status = "rejected"
        req.reward_paid = 0.0
        if body.refund_deposit:
            if applicant and req.deposit_paid:
                applicant.balance = (applicant.balance or 0) + req.deposit_paid
                record_tx(
                    db, applicant, TX_DEPOSIT_REFUND, req.deposit_paid,
                    ref_id=req.id, ref_title=module.title, note="模块发布申请驳回，押金退还",
                )
            req.deposit_refunded = True
        else:
            req.deposit_refunded = False

    req.review_note = note
    req.reviewed_at = datetime.utcnow()
    db.commit()
    db.refresh(req)
    return _serialize(req, module.title, applicant)


@router.delete("/submit-requests/{request_id}/admin")
def admin_delete_submit(
    request_id: str,
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    """管理员删除一条非待审记录（待审核记录不可删除）。"""
    req = db.query(models.SubmitRequest).filter(
        models.SubmitRequest.id == request_id
    ).first()
    if not req:
        raise HTTPException(status_code=404, detail="申请不存在")
    if req.status == "pending":
        raise HTTPException(status_code=400, detail="待审核的申请不能删除，请先完成审核")
    db.delete(req)
    db.commit()
    return {"ok": True}


@router.post("/submit-requests/batch-delete")
def admin_batch_delete(
    body: schemas.SubmitBatchDelete,
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    reqs = db.query(models.SubmitRequest).filter(
        models.SubmitRequest.id.in_(body.ids)
    ).all()
    if any(r.status == "pending" for r in reqs):
        raise HTTPException(
            status_code=400, detail="选中的记录中包含待审核申请，待审核的申请不能删除"
        )
    for r in reqs:
        db.delete(r)
    db.commit()
    return {"deleted": len(reqs)}


# ---- AI 辅助评分 ----

def _score_submit_bg(request_id: str):
    """后台给发布申请打分并写回 ai_score / ai_review。失败静默，绝不影响用户提交。"""
    from ..database import SessionLocal
    db = SessionLocal()
    try:
        req = db.query(models.SubmitRequest).filter(
            models.SubmitRequest.id == request_id
        ).first()
        if not req or req.status != "pending":
            return
        module = db.query(models.Module).filter(models.Module.id == req.module_id).first()
        if not module:
            return
        result = score_content(db, content=req.content_snapshot, intro=None, module_type=module.module_type)
        if result is None:
            return  # AI 未配置
        req.ai_score = coerce_score(result)
        req.ai_review = result
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()


@router.post("/submit-requests/{request_id}/rescore", response_model=schemas.SubmitOut)
def rescore_submit(
    request_id: str,
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    """管理员在审核界面手动触发（或重新）AI 评分，同步返回结果。"""
    req = db.query(models.SubmitRequest).filter(
        models.SubmitRequest.id == request_id
    ).first()
    if not req:
        raise HTTPException(status_code=404, detail="申请不存在")
    module = db.query(models.Module).filter(models.Module.id == req.module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="对应模块已不存在")
    try:
        result = score_content(db, content=req.content_snapshot, intro=None, module_type=module.module_type)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"AI 评分失败：{e}")
    if result is None:
        raise HTTPException(status_code=400, detail="AI 接入未配置，请先在后台填写 base_url / api_key / model")
    req.ai_score = coerce_score(result)
    req.ai_review = result
    db.commit()
    db.refresh(req)
    applicant = db.query(models.User).filter(models.User.id == req.user_id).first()
    return _serialize(req, module.title, applicant)
