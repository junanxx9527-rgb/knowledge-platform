from pydantic import BaseModel, EmailStr, Field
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
    balance: float = 0.0
    nickname: str | None = None
    avatar_url: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class UserRoleUpdate(BaseModel):
    role: str


class ProfileUpdate(BaseModel):
    """用户更新自己的个人资料（昵称等）。头像走单独的上传接口。"""
    nickname: str | None = Field(default=None, max_length=32, description="昵称，留空 / 全空白即清空")


class PasswordChange(BaseModel):
    """用户修改自己的密码：必须提供当前密码以防 token 被劫持后改密。"""
    current_password: str = Field(min_length=1, description="当前密码，用于身份验证")
    new_password: str = Field(min_length=6, max_length=128, description="新密码，至少 6 位")


class PublicUserOut(BaseModel):
    """对其他用户公开的用户资料：不含 balance 等私密字段。"""
    id: str
    email: str
    role: str
    nickname: str | None = None
    avatar_url: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class PublicModuleSummary(BaseModel):
    """对外公开的作品集模块条目：仅元数据，不含 content / price 等。"""
    id: str
    title: str
    module_type: str
    owner_user_id: str | None     # None = 公共模块（可点开）；非 None = 私有模块（他人只能看标题）
    created_at: datetime
    updated_at: datetime


class PublicIteratedItem(BaseModel):
    """对外公开的一条已通过迭代记录。"""
    module_id: str
    module_title: str
    intro: str
    reviewed_at: datetime | None


class PublicPortfolioOut(BaseModel):
    created: list[PublicModuleSummary]
    iterated: list[PublicIteratedItem]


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
    owner_user_id: str | None = None  # NULL=公共模块；非 NULL=该用户的私有模块
    version: int
    is_published: bool
    pos_x: float
    pos_y: float
    created_at: datetime
    updated_at: datetime
    locked: bool = False   # True=付费未解锁，content 仅为试看片段
    is_new: bool = False   # True=管理员发布后、当前用户还未双击查看过；admin 永远 False
    pending_submit: bool = False  # True=该私有模块当前有待审核的「申请提交模块」记录（owner 视角）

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
    owner_user_id: str | None = None  # NULL=公共连线；非 NULL=该用户私有连线
    created_at: datetime

    model_config = {"from_attributes": True}


# ---- Wallet / Purchase ----

class WalletRecharge(BaseModel):
    amount: float = Field(gt=0, description="充值金额，必须为正数")


class BalanceGrant(BaseModel):
    amount: float = Field(description="发放/调整金额，可为负数（扣减）")


class PurchaseOut(BaseModel):
    id: str
    module_id: str
    module_title: str
    price_paid: float
    created_at: datetime


class WalletTransactionOut(BaseModel):
    """钱包流水一条：覆盖充值/购买/迭代奖励/发布奖励/押金冻结-退还/管理员调整。"""
    id: str
    type: str                        # recharge | purchase | iteration_reward | publish_reward | deposit_freeze | deposit_refund | admin_grant
    amount: float                    # 含正负号，直接对应余额变化
    balance_after: float
    ref_id: str | None = None
    ref_title: str | None = None
    note: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


# ---- Admin / Rewards ----

class RewardConfig(BaseModel):
    """全局奖励配置：发布 / 迭代模块的奖金金额（当前为统一值）。"""
    publish_reward: float = Field(default=0.0, ge=0, description="发布一个模块的奖励金额")
    iterate_reward: float = Field(default=0.0, ge=0, description="迭代一次模块的奖励金额")
    iterate_deposit: float = Field(default=0.0, ge=0, description="发起一次迭代申请需冻结的押金/保证金")


# ---- AI 评审接入 ----

class AIConfigOut(BaseModel):
    """后台读取 AI 接入配置：不回传完整 key，仅给脱敏串供展示。"""
    base_url: str = ""
    model: str = ""
    has_key: bool = False                 # 是否已存有 api_key
    key_masked: str | None = None         # 形如 sk-a****wx12；未设置则 None


class AIConfigUpdate(BaseModel):
    """保存 AI 接入配置。api_key 留空或仍为掩码串时，不覆盖已存的 key。"""
    base_url: str = ""
    model: str = ""
    api_key: str | None = None


class ReviewRubricConfig(BaseModel):
    """评审标准（喂给模型的打分 prompt 模板，含 {module_type}/{intro}/{content} 占位符）。"""
    rubric: str


# ---- Iteration ----

class IterationCreate(BaseModel):
    """用户提交一条迭代申请。"""
    module_id: str
    intro: str = Field(min_length=1, description="迭代介绍：与原模块的区别")
    content: Any  # 迭代后的完整内容（Tiptap JSON）


class IterationReview(BaseModel):
    """管理员审核一条迭代申请。"""
    action: str                        # "approve" | "reject"
    review_note: str | None = None     # 审核备注 / 驳回理由（可选）
    refund_deposit: bool = True        # 仅 reject 时有意义：是否退还押金（False=没收）


class IterationOut(BaseModel):
    id: str
    module_id: str
    module_title: str
    user_id: str
    user_email: str
    intro: str
    content: Any | None
    status: str                       # pending | approved | rejected
    review_note: str | None
    reward_paid: float
    deposit_paid: float
    deposit_refunded: bool
    created_at: datetime
    reviewed_at: datetime | None
    ai_score: float | None = None         # AI 评审总分 0-100；未评为 None
    ai_review: Any | None = None          # AI 评审详情：维度分/理由/总评/建议


class IterationConfig(BaseModel):
    """迭代相关的全局配置，供发起申请前的客户端读取。"""
    deposit: float = 0.0              # 发起迭代需冻结的押金金额


class IterationBatchDelete(BaseModel):
    """管理员批量删除迭代记录。"""
    ids: list[str] = Field(min_length=1, description="要删除的迭代申请 ID 列表")


class IterationPendingCount(BaseModel):
    """待审核迭代申请数量，供后台红点提醒使用。"""
    count: int = 0


# ---- Module Contributors ----

class ModuleContributorOut(BaseModel):
    """模块的一位贡献者（铸块者或某次通过的迭代者）。"""
    user_id: str
    email: str
    nickname: str | None = None            # 用户昵称，若空前端回退邮箱
    avatar_url: str | None = None          # 用户头像 URL
    role: str                              # "creator" | "iterator"
    at: datetime                           # creator → module.created_at; iterator → reviewed_at
    intro: str | None = None               # 仅 iterator 有；creator 为 None
    iteration_id: str | None = None        # 仅 iterator 有
    contribution_percent: float | None = None  # 后期接公式计算；当前为 None（前端显示占位符）


class ModuleContributorsOut(BaseModel):
    creator: ModuleContributorOut
    iterators: list[ModuleContributorOut]


# ---- Submit Request（私有模块申请提交为公共模块）----

class SubmitReview(BaseModel):
    """管理员审核一条提交申请。"""
    action: str                        # "approve" | "reject"
    review_note: str | None = None     # 驳回理由（可选）
    refund_deposit: bool = True        # 仅 reject 时有意义：是否退还押金（False=没收）


class SubmitOut(BaseModel):
    id: str
    module_id: str
    module_title: str
    user_id: str
    user_email: str
    user_nickname: str | None = None
    user_avatar_url: str | None = None
    content_snapshot: Any | None
    status: str                       # pending | approved | rejected
    review_note: str | None
    reward_paid: float
    deposit_paid: float
    deposit_refunded: bool
    created_at: datetime
    reviewed_at: datetime | None
    ai_score: float | None = None         # AI 评审总分 0-100；未评为 None
    ai_review: Any | None = None          # AI 评审详情：维度分/理由/总评/建议


class SubmitConfig(BaseModel):
    """提交申请相关配置（押金沿用迭代押金），供前端发起前读取。"""
    deposit: float = 0.0


class SubmitPendingCount(BaseModel):
    """待审核提交申请数量，供管理后台红点提醒。"""
    count: int = 0


class SubmitBatchDelete(BaseModel):
    ids: list[str] = Field(min_length=1, description="要删除的提交申请 ID 列表")


class SubmitReviewView(BaseModel):
    """管理员审核某条提交申请时的图谱预览数据。
      - request：申请记录本体（含 content_snapshot）
      - pending_module：待审模块的最新元数据（按 admin 视角呈现：若 parent 是私有则置空）
      - related_edges：该模块与已有公共模块之间的连线（owner=申请人 的私有连线中、
        另一端是公共模块的那些）。admin 据此能在自己的公共图谱上叠出待审模块的关系
    admin 的公共模块 / 连线列表通过现有 /modules、/edges 接口拉取。"""
    request: SubmitOut
    pending_module: ModuleOut
    related_edges: list[EdgeOut]
