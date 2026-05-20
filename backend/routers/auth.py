import os
import uuid
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy.orm import Session
from .. import models, schemas
from ..auth import hash_password, verify_password, create_access_token, get_current_user
from ..database import get_db

router = APIRouter(prefix="/auth", tags=["auth"])

# 头像保存目录：backend/static/avatars/
_AVATAR_DIR = Path(__file__).resolve().parent.parent / "static" / "avatars"
_AVATAR_DIR.mkdir(parents=True, exist_ok=True)
_AVATAR_ALLOWED = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
_AVATAR_MAX_BYTES = 2 * 1024 * 1024  # 2MB


@router.post("/register", response_model=schemas.Token)
def register(body: schemas.UserRegister, db: Session = Depends(get_db)):
    if db.query(models.User).filter(models.User.email == body.email).first():
        raise HTTPException(status_code=400, detail="邮箱已注册")

    # First registered user becomes admin
    is_first = db.query(models.User).count() == 0
    user = models.User(
        email=body.email,
        password_hash=hash_password(body.password),
        role="admin" if is_first else "user",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"access_token": create_access_token(user.id, user.role)}


@router.post("/login", response_model=schemas.Token)
def login(body: schemas.UserLogin, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == body.email).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="邮箱或密码错误")
    return {"access_token": create_access_token(user.id, user.role)}


@router.get("/me", response_model=schemas.UserOut)
def me(current_user: models.User = Depends(get_current_user)):
    return current_user


@router.patch("/me", response_model=schemas.UserOut)
def update_me(
    body: schemas.ProfileUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """更新当前用户的个人资料：目前支持昵称。
    nickname 传 None 不动；传空字符串 / 全空白则清空（前端回退显示邮箱前缀）。"""
    data = body.model_dump(exclude_unset=True)
    if "nickname" in data:
        nick = (data["nickname"] or "").strip()
        current_user.nickname = nick or None
    db.commit()
    db.refresh(current_user)
    return current_user


@router.post("/me/password", status_code=204)
def change_password(
    body: schemas.PasswordChange,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """修改当前用户的密码。验证当前密码无误后，写入新密码哈希。"""
    if not verify_password(body.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="当前密码不正确")
    if body.new_password == body.current_password:
        raise HTTPException(status_code=400, detail="新密码不能与当前密码相同")
    current_user.password_hash = hash_password(body.new_password)
    db.commit()


@router.post("/me/avatar", response_model=schemas.UserOut)
async def upload_avatar(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """上传当前用户的头像。保存到 backend/static/avatars/{uid}{ext}，覆盖旧头像。"""
    ext = Path(file.filename or "").suffix.lower()
    if ext not in _AVATAR_ALLOWED:
        raise HTTPException(status_code=400, detail=f"不支持的图片格式，仅允许 {', '.join(sorted(_AVATAR_ALLOWED))}")

    data = await file.read()
    if len(data) > _AVATAR_MAX_BYTES:
        raise HTTPException(status_code=400, detail=f"图片过大，最大 {_AVATAR_MAX_BYTES // 1024 // 1024}MB")
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="文件为空")

    # 清掉同用户其他扩展名的旧头像，避免残留
    for old in _AVATAR_DIR.glob(f"{current_user.id}.*"):
        try:
            old.unlink()
        except OSError:
            pass

    # 用 uuid 后缀做缓存破坏：每次上传 URL 都不同，前端不用手动加时间戳
    cache_bust = uuid.uuid4().hex[:8]
    fname = f"{current_user.id}{ext}"
    (_AVATAR_DIR / fname).write_bytes(data)

    current_user.avatar_url = f"/static/avatars/{fname}?v={cache_bust}"
    db.commit()
    db.refresh(current_user)
    return current_user
