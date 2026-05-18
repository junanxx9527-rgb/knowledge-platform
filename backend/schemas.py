from pydantic import BaseModel, EmailStr
from typing import Any
from datetime import datetime


# ---- Auth ----

class UserRegister(BaseModel):
    email: EmailStr
    password: str


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    id: str
    email: str
    role: str
    can_read: bool
    can_drag: bool
    can_modify: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class UserPermissionUpdate(BaseModel):
    can_read: bool | None = None
    can_drag: bool | None = None
    can_modify: bool | None = None
    role: str | None = None


# ---- Module ----

class ModuleCreate(BaseModel):
    id: str | None = None       # optional; client may provide UUID for undo/redo
    title: str
    module_type: str = "tool"   # tool | skill | principle
    level: int = 1
    parent_id: str | None = None
    price: float = 0.0
    pos_x: float = 0.0
    pos_y: float = 0.0


class ModuleUpdate(BaseModel):
    title: str | None = None
    module_type: str | None = None
    level: int | None = None
    parent_id: str | None = None
    price: float | None = None
    is_published: bool | None = None
    pos_x: float | None = None
    pos_y: float | None = None


class ModuleContentUpdate(BaseModel):
    content: Any  # Tiptap JSON


class ModulePositionUpdate(BaseModel):
    pos_x: float
    pos_y: float


class ModuleOut(BaseModel):
    id: str
    title: str
    module_type: str
    level: int
    parent_id: str | None
    content: Any | None
    price: float
    created_by: str
    version: int
    is_published: bool
    pos_x: float
    pos_y: float
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# ---- Edge ----

class EdgeCreate(BaseModel):
    id: str | None = None       # optional; client may provide UUID for undo/redo
    source_id: str
    target_id: str


class EdgeOut(BaseModel):
    id: str
    source_id: str
    target_id: str
    created_at: datetime

    model_config = {"from_attributes": True}
