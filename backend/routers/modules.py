from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db
from ..wallet_ledger import record_tx, TX_PURCHASE, TX_DEPOSIT_REFUND
from ..privacy import mask_email
from datetime import datetime

router = APIRouter(prefix="/modules", tags=["modules"])


def _require_admin(user: models.User):
    """写操作仅管理员可执行；普通用户为只读。"""
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="需要管理员权限")


def _visible_to(module: models.Module, user: models.User) -> bool:
    """模块对当前用户是否可见。
      - 公共模块（owner=None）：所有登录用户可见
      - 私有模块：仅 owner 自己可见（admin 也无法跨越用户私有边界）"""
    if module.owner_user_id is None:
        return True
    return module.owner_user_id == user.id


def _can_modify(module: models.Module, user: models.User) -> bool:
    """用户能否修改该模块（标题/类型/价格/parent/位置/内容/删除）。
      - 公共模块：仅 admin
      - 私有模块：仅 owner 自己（admin 也不行——用户对自有私有模块有最高权限）"""
    if module.owner_user_id is None:
        return user.role == "admin"
    return module.owner_user_id == user.id


def _require_visible(module: models.Module, user: models.User):
    if not _visible_to(module, user):
        raise HTTPException(status_code=404, detail="模块不存在")


def _require_modify(module: models.Module, user: models.User):
    if not _can_modify(module, user):
        raise HTTPException(status_code=403, detail="无权修改该模块")


def _has_full_access(module: models.Module, user: models.User, db: Session) -> bool:
    """判断 user 是否能看到 module 的完整内容。
    管理员、模块创建者、私有模块的 owner、免费模块对所有人开放；付费模块需购买记录。"""
    if user.role == "admin":
        return True
    if module.created_by == user.id:
        return True
    if module.owner_user_id == user.id:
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


def _effective_position(module: models.Module, user: models.User, db: Session) -> tuple[float, float]:
    """计算用户视角下模块的有效位置。

    规则：
      - admin：直接用 Module 表里的全局位置
      - 用户：先查 UserModulePosition；命中则用之
      - 子模块（parent_id != None）：pos_x/pos_y 是 parent-relative，父节点位置由
        前端 ReactFlow 经 parentNode 自动接好，这里返回原值即可，子模块"跟着父跑"
      - 根模块且没有用户记录：若存在入向连线、且来源模块的用户位置已自定义，
        则用 来源用户位置 + (admin 视角下 admin_self - admin_source) 偏移
      - 都不命中：回退 admin 全局位置
    这样 admin 后续新加的模块会自然出现在用户自定义视图里的"应有位置"上。"""
    if user.role == "admin":
        return module.pos_x, module.pos_y

    # 私有模块：owner 自己看的位置直接存在 Module.pos_x/y（无需 UserModulePosition）
    if module.owner_user_id is not None:
        return module.pos_x, module.pos_y

    up = db.query(models.UserModulePosition).filter(
        models.UserModulePosition.user_id == user.id,
        models.UserModulePosition.module_id == module.id,
    ).first()
    if up:
        return up.pos_x, up.pos_y

    # 子模块的坐标是 parent-relative，原值即为 admin 已经选定的相对位置；
    # 父节点跟着用户视角走，子模块跟着父节点走
    if module.parent_id:
        return module.pos_x, module.pos_y

    # 根模块：若存在入向连线、且上游有用户位置，按 admin 视角下的相对偏移挂在用户上游旁边
    edge = db.query(models.ModuleEdge).filter(
        models.ModuleEdge.target_id == module.id
    ).first()
    if edge:
        src_up = db.query(models.UserModulePosition).filter(
            models.UserModulePosition.user_id == user.id,
            models.UserModulePosition.module_id == edge.source_id,
        ).first()
        if src_up:
            src = db.query(models.Module).filter(models.Module.id == edge.source_id).first()
            if src:
                return (
                    src_up.pos_x + (module.pos_x - src.pos_x),
                    src_up.pos_y + (module.pos_y - src.pos_y),
                )

    return module.pos_x, module.pos_y


def _has_pending_submit(module: models.Module, db: Session) -> bool:
    """该模块当前是否有待审核的「申请提交模块」记录。
    仅私有模块有意义；公共模块（owner=None）永远 False。"""
    if module.owner_user_id is None:
        return False
    req = db.query(models.SubmitRequest).filter(
        models.SubmitRequest.module_id == module.id,
        models.SubmitRequest.status == "pending",
    ).first()
    return req is not None


def _require_no_pending_submit(module: models.Module, db: Session):
    """模块正处于发布审核中时禁止破坏性操作（编辑内容、删除、改与公共模块的关系）。"""
    if _has_pending_submit(module, db):
        raise HTTPException(
            status_code=400,
            detail="该模块正在审核中（申请提交为公共模块），如需修改请先在图谱上「取消审核」",
        )


def _is_new_for(module: models.Module, user: models.User, db: Session) -> bool:
    """模块是否是当前用户视角下"新发布、还没看过"的。
      - admin / 模块创建者 / 私有模块的 owner：永远不是新
      - 其他用户：UserModuleSeen 无记录即视为新（双击进详情页才会插记录）
    feature 上线时已对所有现存 (user×module) 回填，老模块不会误标为新。"""
    if user.role == "admin" or module.created_by == user.id:
        return False
    if module.owner_user_id == user.id:
        return False
    seen = db.query(models.UserModuleSeen).filter(
        models.UserModuleSeen.user_id == user.id,
        models.UserModuleSeen.module_id == module.id,
    ).first()
    return seen is None


def _serialize(module: models.Module, user: models.User, db: Session) -> dict:
    """把模块序列化为响应字典；未解锁时标记 locked 并把 content 截断为试看片段；
    位置按当前用户视角覆盖（管理员看 admin 位置，用户看自己拖过的位置或推导位置）；
    is_new 标记新发布、当前用户未双击过的模块（admin 永远 False）。"""
    data = schemas.ModuleOut.model_validate(module).model_dump()
    locked = not _has_full_access(module, user, db)
    data["locked"] = locked
    if locked:
        data["content"] = _preview_content(module.content)
    eff_x, eff_y = _effective_position(module, user, db)
    data["pos_x"] = eff_x
    data["pos_y"] = eff_y
    data["is_new"] = _is_new_for(module, user, db)
    data["pending_submit"] = _has_pending_submit(module, db)
    return data


@router.post("", response_model=schemas.ModuleOut)
def create_module(
    body: schemas.ModuleCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """创建模块：
      - admin → 创建公共模块（owner_user_id=None），进入大图谱
      - user  → 创建私有模块（owner_user_id=current_user.id），仅自己可见
    父模块必须对当前用户可见；且不能挂到别人的私有模块下。"""
    data = body.model_dump(exclude_unset=True)
    if "id" not in data or data["id"] is None:
        from ..models import new_uuid
        data["id"] = new_uuid()

    # 校验 parent_id 可见性
    parent_id = data.get("parent_id")
    if parent_id:
        parent = db.query(models.Module).filter(models.Module.id == parent_id).first()
        if not parent or not _visible_to(parent, current_user):
            raise HTTPException(status_code=404, detail="父模块不存在")

    owner_user_id = None if current_user.role == "admin" else current_user.id
    module = models.Module(**data, created_by=current_user.id, owner_user_id=owner_user_id)
    db.add(module)
    db.commit()
    db.refresh(module)
    return _serialize(module, current_user, db)


@router.get("", response_model=list[schemas.ModuleOut])
def list_modules(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """返回当前用户可见的模块：
      - admin：仅公共模块（owner=None），不越界看任何用户私有数据
      - user：公共模块 + 自己的私有模块"""
    q = db.query(models.Module)
    if current_user.role == "admin":
        q = q.filter(models.Module.owner_user_id.is_(None))
    else:
        q = q.filter(
            (models.Module.owner_user_id.is_(None)) |
            (models.Module.owner_user_id == current_user.id)
        )
    return [_serialize(m, current_user, db) for m in q.all()]


@router.delete("/positions/mine")
def reset_my_positions(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """清空当前用户的所有私有模块位置记录 → 回到管理员的默认布局。
    管理员的位置就是默认布局本身，无需 reset。"""
    if current_user.role == "admin":
        raise HTTPException(status_code=400, detail="管理员的位置即默认布局，无需重置")
    db.query(models.UserModulePosition).filter(
        models.UserModulePosition.user_id == current_user.id
    ).delete()
    db.commit()
    return {"ok": True}


@router.get("/{module_id}", response_model=schemas.ModuleOut)
def get_module(
    module_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    _require_visible(module, current_user)
    # 付费门槛：未解锁时 content 截断为试看片段，locked=True
    return _serialize(module, current_user, db)


@router.get("/{module_id}/contributors", response_model=schemas.ModuleContributorsOut)
def list_module_contributors(
    module_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """返回模块的铸块者 + 所有 approved 状态的迭代者。
    可见性：和 get_module 一致——模块对当前用户可见才允许查阅。"""
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    _require_visible(module, current_user)

    def _email_for(u: models.User | None) -> str:
        # 本人查看自己时给完整邮箱，其他人看到的是 j*********7@gmail.com 式脱敏版
        if u is None:
            return "(用户已删除)"
        return u.email if u.id == current_user.id else mask_email(u.email)

    creator_user = db.query(models.User).filter(models.User.id == module.created_by).first()
    creator = schemas.ModuleContributorOut(
        user_id=module.created_by,
        email=_email_for(creator_user),
        nickname=creator_user.nickname if creator_user else None,
        avatar_url=creator_user.avatar_url if creator_user else None,
        role="creator",
        at=module.created_at,
    )

    rows = (
        db.query(models.IterationRequest, models.User)
        .join(models.User, models.IterationRequest.user_id == models.User.id)
        .filter(
            models.IterationRequest.module_id == module_id,
            models.IterationRequest.status == "approved",
        )
        .order_by(models.IterationRequest.reviewed_at.asc().nullslast())
        .all()
    )
    iterators = [
        schemas.ModuleContributorOut(
            user_id=u.id,
            email=_email_for(u),
            nickname=u.nickname,
            avatar_url=u.avatar_url,
            role="iterator",
            at=ir.reviewed_at or ir.created_at,
            intro=ir.intro,
            iteration_id=ir.id,
        )
        for ir, u in rows
    ]
    return schemas.ModuleContributorsOut(creator=creator, iterators=iterators)


@router.post("/{module_id}/purchase", response_model=schemas.ModuleOut)
def purchase_module(
    module_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """用虚拟余额购买（解锁）一个付费模块。私有模块仅 owner 自己可见，无购买场景。"""
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    _require_visible(module, current_user)

    if module.owner_user_id is not None:
        # 私有模块对 owner 自己就是完整内容，对其他人不可见——不存在购买场景
        raise HTTPException(status_code=400, detail="私有模块无需购买")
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
    purchase = models.Purchase(
        user_id=current_user.id,
        module_id=module_id,
        price_paid=module.price,
    )
    db.add(purchase)
    db.flush()  # 拿到 purchase.id 后写流水
    record_tx(
        db, current_user, TX_PURCHASE, -module.price,
        ref_id=purchase.id, ref_title=module.title, note=f"购买模块「{module.title}」",
    )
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
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    _require_visible(module, current_user)
    _require_modify(module, current_user)

    updates = body.model_dump(exclude_unset=True)
    # 如果改 parent_id：新 parent 必须对自己可见（防止挂到不可见模块上）
    new_parent_obj: models.Module | None = None
    if "parent_id" in updates and updates["parent_id"]:
        new_parent_obj = db.query(models.Module).filter(
            models.Module.id == updates["parent_id"]
        ).first()
        if not new_parent_obj or not _visible_to(new_parent_obj, current_user):
            raise HTTPException(status_code=404, detail="目标父模块不存在")

    # 审核期间冻结：只允许位置（pos_x/pos_y）调整，以及挂到「自己其他私有模块」上的 parent_id 切换；
    # 内容/标题/类型/价格修改 + 改与公共模块的父子关系 + 解除父子（parent_id=None）均拒
    if _has_pending_submit(module, db):
        ALLOWED = {"pos_x", "pos_y", "parent_id"}
        bad = [k for k in updates.keys() if k not in ALLOWED]
        if bad:
            raise HTTPException(
                status_code=400,
                detail="该模块正在审核中，仅允许调整位置或挂到自己其他私有模块下；"
                       "如需其他修改请先「取消审核」",
            )
        if "parent_id" in updates:
            new_pid = updates["parent_id"]
            if new_pid is None:
                raise HTTPException(
                    status_code=400, detail="审核中不能解除与公共模块的父子关系",
                )
            if new_parent_obj is None or new_parent_obj.owner_user_id != current_user.id:
                raise HTTPException(
                    status_code=400, detail="审核中只能挂到自己的私有模块下",
                )

    for k, v in updates.items():
        setattr(module, k, v)
    module.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(module)
    return _serialize(module, current_user, db)


@router.put("/{module_id}/content", response_model=schemas.ModuleOut)
def update_content(
    module_id: str,
    body: schemas.ModuleContentUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    _require_visible(module, current_user)
    _require_modify(module, current_user)
    _require_no_pending_submit(module, db)
    module.content = body.content
    module.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(module)
    return _serialize(module, current_user, db)


@router.post("/{module_id}/seen", response_model=schemas.ModuleOut)
def mark_module_seen(
    module_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """标记当前用户已查看过该模块——清掉红点。
    幂等：已有记录时直接返回当前模块；admin 调用会被静默忽略（admin 没有新模块红点）。"""
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    if current_user.role != "admin":
        existing = db.query(models.UserModuleSeen).filter(
            models.UserModuleSeen.user_id == current_user.id,
            models.UserModuleSeen.module_id == module_id,
        ).first()
        if not existing:
            db.add(models.UserModuleSeen(user_id=current_user.id, module_id=module_id))
            db.commit()
    return _serialize(module, current_user, db)


@router.put("/{module_id}/position", response_model=schemas.ModuleOut)
def update_position(
    module_id: str,
    body: schemas.ModulePositionUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """拖动保存位置：
      - admin → 写到 Module 全局表（影响所有人的默认布局）
      - user 自己的私有模块 → 直接写 Module 表（私有模块仅自己可见，无需走 UserModulePosition）
      - user 操作公共模块 → 写 UserModulePosition 私有表（仅自己可见，不动 Module）"""
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    _require_visible(module, current_user)

    if current_user.role == "admin":
        if module.owner_user_id is not None:
            raise HTTPException(status_code=403, detail="无权操作他人私有模块")
        module.pos_x = body.pos_x
        module.pos_y = body.pos_y
    elif module.owner_user_id == current_user.id:
        # 用户对自己的私有模块：位置直接存 Module 表
        module.pos_x = body.pos_x
        module.pos_y = body.pos_y
    else:
        # 公共模块的用户视图位置
        up = db.query(models.UserModulePosition).filter(
            models.UserModulePosition.user_id == current_user.id,
            models.UserModulePosition.module_id == module_id,
        ).first()
        if up:
            up.pos_x = body.pos_x
            up.pos_y = body.pos_y
        else:
            db.add(models.UserModulePosition(
                user_id=current_user.id,
                module_id=module_id,
                pos_x=body.pos_x,
                pos_y=body.pos_y,
            ))
    db.commit()
    db.refresh(module)
    return _serialize(module, current_user, db)


def _refund_pending_deposits(db: Session, module_id: str):
    """删除模块前，退还该模块下所有待审迭代申请 / 发布申请已冻结的押金，避免误吞用户押金。"""
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    title = module.title if module else "(已删模块)"
    pending = db.query(models.IterationRequest).filter(
        models.IterationRequest.module_id == module_id,
        models.IterationRequest.status == "pending",
        models.IterationRequest.deposit_paid > 0,
    ).all()
    for req in pending:
        applicant = db.query(models.User).filter(models.User.id == req.user_id).first()
        if applicant:
            applicant.balance = (applicant.balance or 0) + req.deposit_paid
            record_tx(
                db, applicant, TX_DEPOSIT_REFUND, req.deposit_paid,
                ref_id=req.id, ref_title=title, note="模块删除，押金自动退还",
            )
        req.deposit_refunded = True

    # 提交申请的押金同样要退；同时把申请本身删掉，避免遗留指向已不存在模块的孤儿记录
    pending_submits = db.query(models.SubmitRequest).filter(
        models.SubmitRequest.module_id == module_id,
        models.SubmitRequest.status == "pending",
    ).all()
    for sreq in pending_submits:
        applicant = db.query(models.User).filter(models.User.id == sreq.user_id).first()
        if applicant and sreq.deposit_paid and not sreq.deposit_refunded:
            applicant.balance = (applicant.balance or 0) + sreq.deposit_paid
            record_tx(
                db, applicant, TX_DEPOSIT_REFUND, sreq.deposit_paid,
                ref_id=sreq.id, ref_title=title, note="模块删除，押金自动退还",
            )
        sreq.deposit_refunded = True


def _cascade_delete(db: Session, module_id: str, deleter: models.User, promote_to: str | None):
    """递归级联删：
      - 子节点 deleter 能改的 → 真删
      - 不能改的（如 admin 删公共模块时挂在其下的用户私有模块）→ parent_id 升级到 promote_to，保留
    """
    children = db.query(models.Module).filter(models.Module.parent_id == module_id).all()
    for child in children:
        if not _can_modify(child, deleter):
            child.parent_id = promote_to
            continue
        _cascade_delete(db, child.id, deleter, promote_to)
        db.query(models.ModuleEdge).filter(
            (models.ModuleEdge.source_id == child.id) |
            (models.ModuleEdge.target_id == child.id)
        ).delete()
        _refund_pending_deposits(db, child.id)
        db.query(models.IterationRequest).filter(
            models.IterationRequest.module_id == child.id
        ).delete()
        db.query(models.SubmitRequest).filter(
            models.SubmitRequest.module_id == child.id
        ).delete()
        db.query(models.UserModulePosition).filter(
            models.UserModulePosition.module_id == child.id
        ).delete()
        db.query(models.UserModuleSeen).filter(
            models.UserModuleSeen.module_id == child.id
        ).delete()
        db.delete(child)


@router.delete("/{module_id}")
def delete_module(
    module_id: str,
    cascade: bool = Query(True, description="True=级联删除所有子孙；False=只删本节点，子节点变根"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    module = db.query(models.Module).filter(models.Module.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="模块不存在")
    _require_visible(module, current_user)
    _require_modify(module, current_user)
    _require_no_pending_submit(module, db)

    if cascade:
        _cascade_delete(db, module_id, current_user, module.parent_id)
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
    db.query(models.SubmitRequest).filter(
        models.SubmitRequest.module_id == module_id
    ).delete()
    db.query(models.UserModulePosition).filter(
        models.UserModulePosition.module_id == module_id
    ).delete()
    db.query(models.UserModuleSeen).filter(
        models.UserModuleSeen.module_id == module_id
    ).delete()
    db.delete(module)
    db.commit()
    return {"ok": True}
