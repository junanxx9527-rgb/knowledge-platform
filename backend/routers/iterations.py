from fastapi import APIRouter, Depends, HTTPException, Query, BackgroundTasks
from sqlalchemy.orm import Session
from datetime import datetime
from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db
from ..wallet_ledger import (
    record_tx, TX_ITERATION_REWARD, TX_DEPOSIT_FREEZE, TX_DEPOSIT_REFUND,
)
from .modules import _has_full_access
from .admin import (
    require_admin, _get_setting, _to_float, KEY_ITERATE_REWARD, KEY_ITERATE_DEPOSIT,
)
from ..services.ai_review import score_content, coerce_score

router = APIRouter(prefix="/iterations", tags=["iterations"])


def _serialize(req: models.IterationRequest, module_title: str, user_email: str) -> schemas.IterationOut:
    return schemas.IterationOut(
        id=req.id,
        module_id=req.module_id,
        module_title=module_title,
        user_id=req.user_id,
        user_email=user_email,
        intro=req.intro,
        content=req.content,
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


@router.post("", response_model=schemas.IterationOut)
def submit_iteration(
    body: schemas.IterationCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """用户对某模块提交一条迭代申请，进入待审核状态。"""
    module = db.query(models.Module).filter(models.Module.id == body.module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")

    # 只能迭代自己能看到完整内容的模块（免费 / 已购买 / 创建者 / 管理员）
    if not _has_full_access(module, current_user, db):
        raise HTTPException(status_code=403, detail="需先解锁该模块内容才能申请迭代")

    if not body.intro.strip():
        raise HTTPException(status_code=400, detail="请填写迭代介绍")

    # 同一用户对同一模块若已有待审核申请，禁止重复提交
    dup = db.query(models.IterationRequest).filter(
        models.IterationRequest.module_id == body.module_id,
        models.IterationRequest.user_id == current_user.id,
        models.IterationRequest.status == "pending",
    ).first()
    if dup:
        raise HTTPException(status_code=400, detail="你对该模块已有一条待审核的迭代申请")

    # 押金：发起迭代需从钱包冻结一笔保证金，防止恶意/低质刷量提交
    deposit = _to_float(_get_setting(db, KEY_ITERATE_DEPOSIT, "0"))
    if deposit > 0 and (current_user.balance or 0) < deposit:
        raise HTTPException(
            status_code=400,
            detail=f"余额不足：发起迭代需冻结 ¥{deposit:.2f} 押金，"
                   f"当前余额 ¥{(current_user.balance or 0):.2f}",
        )
    if deposit > 0:
        current_user.balance = (current_user.balance or 0) - deposit

    req = models.IterationRequest(
        module_id=body.module_id,
        user_id=current_user.id,
        intro=body.intro.strip(),
        content=body.content,
        deposit_paid=deposit,
    )
    db.add(req)
    if deposit > 0:
        db.flush()  # 拿 req.id 写入流水的 ref_id
        record_tx(
            db, current_user, TX_DEPOSIT_FREEZE, -deposit,
            ref_id=req.id, ref_title=module.title, note=f"发起迭代「{module.title}」冻结押金",
        )
    db.commit()
    db.refresh(req)
    # 评审改为「管理员手动触发」（迭代管理页的 AI 评审按钮），这里不自动打分，保持可控、省 token。
    # 若将来想恢复「提交即自动评分」，取消下一行注释即可。
    # background_tasks.add_task(_score_iteration_bg, req.id)
    return _serialize(req, module.title, current_user.email)


@router.get("/mine", response_model=list[schemas.IterationOut])
def my_iterations(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """当前用户提交过的迭代申请（按时间倒序）。"""
    rows = (
        db.query(models.IterationRequest, models.Module.title, models.User.email)
        .join(models.Module, models.IterationRequest.module_id == models.Module.id)
        .join(models.User, models.IterationRequest.user_id == models.User.id)
        .filter(models.IterationRequest.user_id == current_user.id)
        .order_by(models.IterationRequest.created_at.desc())
        .all()
    )
    return [_serialize(r, title, email) for r, title, email in rows]


@router.get("/config", response_model=schemas.IterationConfig)
def iteration_config(
    db: Session = Depends(get_db),
    _user: models.User = Depends(get_current_user),
):
    """迭代相关配置（当前为押金金额），供发起申请前的客户端读取。"""
    return schemas.IterationConfig(
        deposit=_to_float(_get_setting(db, KEY_ITERATE_DEPOSIT, "0")),
    )


@router.get("/pending-count", response_model=schemas.IterationPendingCount)
def pending_count(
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    """待审核迭代申请的数量，供管理后台红点提醒使用。"""
    n = (
        db.query(models.IterationRequest)
        .filter(models.IterationRequest.status == "pending")
        .count()
    )
    return schemas.IterationPendingCount(count=n)


@router.get("", response_model=list[schemas.IterationOut])
def list_iterations(
    status: str | None = Query(None, description="按状态筛选：pending / approved / rejected"),
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    """管理员查看所有迭代申请（按时间倒序）。"""
    q = (
        db.query(models.IterationRequest, models.Module.title, models.User.email)
        .join(models.Module, models.IterationRequest.module_id == models.Module.id)
        .join(models.User, models.IterationRequest.user_id == models.User.id)
    )
    if status:
        q = q.filter(models.IterationRequest.status == status)
    rows = q.order_by(models.IterationRequest.created_at.desc()).all()
    return [_serialize(r, title, email) for r, title, email in rows]


@router.post("/{iteration_id}/review", response_model=schemas.IterationOut)
def review_iteration(
    iteration_id: str,
    body: schemas.IterationReview,
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    """管理员审核迭代申请：
    - approve：用申请内容替换模块内容、版本号 +1，并给申请人发放迭代奖励
    - reject：仅记录状态与（可选的）驳回理由"""
    if body.action not in ("approve", "reject"):
        raise HTTPException(status_code=400, detail="action 必须为 approve 或 reject")

    req = db.query(models.IterationRequest).filter(
        models.IterationRequest.id == iteration_id
    ).first()
    if not req:
        raise HTTPException(status_code=404, detail="迭代申请不存在")
    if req.status != "pending":
        raise HTTPException(status_code=400, detail="该申请已处理过，无法重复审核")

    module = db.query(models.Module).filter(models.Module.id == req.module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="对应模块已不存在，无法处理")

    applicant = db.query(models.User).filter(models.User.id == req.user_id).first()
    note = (body.review_note or "").strip() or None

    if body.action == "approve":
        # 直接用迭代内容替换模块内容，版本号 +1
        module.content = req.content
        module.version = (module.version or 1) + 1
        module.updated_at = datetime.utcnow()
        # 通过：退还押金 + 发放迭代奖励（金额取奖励管理里的全局配置）
        reward = _to_float(_get_setting(db, KEY_ITERATE_REWARD, "0"))
        if applicant:
            if req.deposit_paid:
                applicant.balance = (applicant.balance or 0) + req.deposit_paid
                record_tx(
                    db, applicant, TX_DEPOSIT_REFUND, req.deposit_paid,
                    ref_id=req.id, ref_title=module.title, note="迭代申请通过，押金退还",
                )
            if reward > 0:
                applicant.balance = (applicant.balance or 0) + reward
                record_tx(
                    db, applicant, TX_ITERATION_REWARD, reward,
                    ref_id=req.id, ref_title=module.title, note=f"迭代「{module.title}」奖励",
                )
        req.status = "approved"
        req.reward_paid = reward
        req.deposit_refunded = True
    else:
        # 驳回：由管理员决定退还或没收押金
        req.status = "rejected"
        req.reward_paid = 0.0
        if body.refund_deposit:
            if applicant and req.deposit_paid:
                applicant.balance = (applicant.balance or 0) + req.deposit_paid
                record_tx(
                    db, applicant, TX_DEPOSIT_REFUND, req.deposit_paid,
                    ref_id=req.id, ref_title=module.title, note="迭代申请驳回，押金退还",
                )
            req.deposit_refunded = True
        else:
            # 没收：押金 freeze 时已扣，这里只标记，不再发流水（避免和 freeze 重复）
            req.deposit_refunded = False

    req.review_note = note
    req.reviewed_at = datetime.utcnow()
    db.commit()
    db.refresh(req)
    return _serialize(req, module.title, applicant.email if applicant else "")


@router.delete("/{iteration_id}")
def delete_iteration(
    iteration_id: str,
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    """管理员删除一条迭代记录。待审核的申请不能删除（须先完成审核，避免漏掉押金处理）。"""
    req = db.query(models.IterationRequest).filter(
        models.IterationRequest.id == iteration_id
    ).first()
    if not req:
        raise HTTPException(status_code=404, detail="迭代申请不存在")
    if req.status == "pending":
        raise HTTPException(status_code=400, detail="待审核的申请不能删除，请先完成审核")
    db.delete(req)
    db.commit()
    return {"ok": True}


@router.post("/batch-delete")
def batch_delete_iterations(
    body: schemas.IterationBatchDelete,
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    """管理员批量删除迭代记录。若选中项中包含待审核申请，则整批拒绝。"""
    reqs = db.query(models.IterationRequest).filter(
        models.IterationRequest.id.in_(body.ids)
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

def _score_iteration_bg(iteration_id: str):
    """后台给迭代申请打分并写回 ai_score / ai_review。失败静默，绝不影响用户提交。"""
    from ..database import SessionLocal
    db = SessionLocal()
    try:
        req = db.query(models.IterationRequest).filter(
            models.IterationRequest.id == iteration_id
        ).first()
        if not req or req.status != "pending":
            return
        module = db.query(models.Module).filter(models.Module.id == req.module_id).first()
        if not module:
            return
        result = score_content(db, content=req.content, intro=req.intro, module_type=module.module_type)
        if result is None:
            return  # AI 未配置
        req.ai_score = coerce_score(result)
        req.ai_review = result
        db.commit()
    except Exception:
        db.rollback()  # 评分失败留空，管理员可在审核界面手动重评
    finally:
        db.close()


@router.post("/{iteration_id}/rescore", response_model=schemas.IterationOut)
def rescore_iteration(
    iteration_id: str,
    db: Session = Depends(get_db),
    _admin: models.User = Depends(require_admin),
):
    """管理员在审核界面手动触发（或重新）AI 评分，同步返回结果。"""
    req = db.query(models.IterationRequest).filter(
        models.IterationRequest.id == iteration_id
    ).first()
    if not req:
        raise HTTPException(status_code=404, detail="迭代申请不存在")
    module = db.query(models.Module).filter(models.Module.id == req.module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="对应模块已不存在")
    try:
        result = score_content(db, content=req.content, intro=req.intro, module_type=module.module_type)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"AI 评分失败：{e}")
    if result is None:
        raise HTTPException(status_code=400, detail="AI 接入未配置，请先在后台填写 base_url / api_key / model")
    req.ai_score = coerce_score(result)
    req.ai_review = result
    db.commit()
    db.refresh(req)
    applicant = db.query(models.User).filter(models.User.id == req.user_id).first()
    return _serialize(req, module.title, applicant.email if applicant else "")
