"""公开的用户主页接口：任何登录用户都可查看他人的「个人资料」+「作品集」。
不暴露余额、申请、流水等私密信息——那些只在 /auth/me + /wallet/* + /iterations/mine 暴露给当事人。
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from .. import models, schemas
from ..auth import get_current_user
from ..database import get_db
from ..privacy import mask_email

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/{user_id}", response_model=schemas.PublicUserOut)
def get_public_user(
    user_id: str,
    db: Session = Depends(get_db),
    viewer: models.User = Depends(get_current_user),
):
    """任意登录用户都可查看的他人公开资料：头像、昵称、邮箱、角色、注册时间。
    邮箱对非本人脱敏（j*********7@gmail.com）。"""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    return schemas.PublicUserOut(
        id=user.id,
        email=user.email if user.id == viewer.id else mask_email(user.email),
        role=user.role,
        nickname=user.nickname,
        avatar_url=user.avatar_url,
        created_at=user.created_at,
    )


@router.get("/{user_id}/portfolio", response_model=schemas.PublicPortfolioOut)
def get_public_portfolio(
    user_id: str,
    db: Session = Depends(get_db),
    _viewer: models.User = Depends(get_current_user),
):
    """公开作品集：
      - created：该用户创建过的模块（公共模块来自 admin；私有模块仅本人 owner）
        私有模块只暴露元数据（标题/类型/时间），前端不允许点击进入详情——
        即"他人能看到列表，但看不到内容"，符合「自创即私有」语义
      - iterated：该用户提交并通过审核的所有迭代记录，关联到公共模块
    """
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")

    # 自创：created_by=user_id 的所有模块（公共/私有都列出）
    created_rows = (
        db.query(models.Module)
        .filter(models.Module.created_by == user_id)
        .order_by(models.Module.updated_at.desc())
        .all()
    )
    created = [
        schemas.PublicModuleSummary(
            id=m.id,
            title=m.title,
            module_type=m.module_type,
            owner_user_id=m.owner_user_id,
            created_at=m.created_at,
            updated_at=m.updated_at,
        )
        for m in created_rows
    ]

    # 迭代：该用户 approved 的迭代记录，附模块标题
    iter_rows = (
        db.query(models.IterationRequest, models.Module.title)
        .join(models.Module, models.IterationRequest.module_id == models.Module.id)
        .filter(
            models.IterationRequest.user_id == user_id,
            models.IterationRequest.status == "approved",
        )
        .order_by(models.IterationRequest.reviewed_at.desc().nullslast())
        .all()
    )
    iterated = [
        schemas.PublicIteratedItem(
            module_id=req.module_id,
            module_title=title,
            intro=req.intro,
            reviewed_at=req.reviewed_at,
        )
        for req, title in iter_rows
    ]

    return schemas.PublicPortfolioOut(created=created, iterated=iterated)
