import uuid
from datetime import datetime
from sqlalchemy import String, Float, Integer, Boolean, DateTime, ForeignKey, Text, JSON, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .database import Base


def new_uuid():
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_uuid)
    email: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String, nullable=False)
    role: Mapped[str] = mapped_column(String, default="user")       # "admin" | "user"
    balance: Mapped[float] = mapped_column(Float, default=0.0)       # 虚拟钱包余额
    nickname: Mapped[str | None] = mapped_column(String, nullable=True)     # 用户昵称（空时前端用邮箱前缀作回退）
    avatar_url: Mapped[str | None] = mapped_column(String, nullable=True)   # 头像 URL（/static/avatars/{uid}.{ext}）
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    # Module 有两个 FK 指向 users（created_by 与 owner_user_id），显式锚定到 created_by
    modules: Mapped[list["Module"]] = relationship(
        "Module", back_populates="creator", foreign_keys="Module.created_by"
    )


class Module(Base):
    __tablename__ = "modules"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_uuid)
    title: Mapped[str] = mapped_column(String, nullable=False)
    module_type: Mapped[str] = mapped_column(String, default="tool")  # tool | skill | principle
    level: Mapped[int] = mapped_column(Integer, default=1)            # 1=基础 2=大模块 3=超大模块
    parent_id: Mapped[str | None] = mapped_column(String, ForeignKey("modules.id"), nullable=True)
    content: Mapped[dict | None] = mapped_column(JSON, nullable=True) # Tiptap JSON
    price: Mapped[float] = mapped_column(Float, default=0.0)
    created_by: Mapped[str] = mapped_column(String, ForeignKey("users.id"))
    version: Mapped[int] = mapped_column(Integer, default=1)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False)
    pos_x: Mapped[float] = mapped_column(Float, default=0.0)          # 图谱中的 x 坐标
    pos_y: Mapped[float] = mapped_column(Float, default=0.0)          # 图谱中的 y 坐标
    # NULL = 公共模块（admin 大图谱）；非 NULL = 该用户的私有模块（仅 owner 自己可见与操作）
    owner_user_id: Mapped[str | None] = mapped_column(String, ForeignKey("users.id"), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    creator: Mapped["User"] = relationship("User", back_populates="modules", foreign_keys=[created_by])
    children: Mapped[list["Module"]] = relationship("Module", foreign_keys=[parent_id])

    # 出发的依赖边（本模块是前置）
    out_edges: Mapped[list["ModuleEdge"]] = relationship(
        "ModuleEdge", foreign_keys="ModuleEdge.source_id", back_populates="source"
    )
    # 进入的依赖边（本模块需要前置）
    in_edges: Mapped[list["ModuleEdge"]] = relationship(
        "ModuleEdge", foreign_keys="ModuleEdge.target_id", back_populates="target"
    )


class ModuleEdge(Base):
    """模块之间的有向连线：source → target（source 是 target 的前置依赖）"""
    __tablename__ = "module_edges"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_uuid)
    source_id: Mapped[str] = mapped_column(String, ForeignKey("modules.id"), nullable=False)
    target_id: Mapped[str] = mapped_column(String, ForeignKey("modules.id"), nullable=False)
    # NULL = 公共连线（所有人可见，admin 创建）；非 NULL = 该用户私有连线（仅 owner 自己可见）
    owner_user_id: Mapped[str | None] = mapped_column(String, ForeignKey("users.id"), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    source: Mapped["Module"] = relationship("Module", foreign_keys=[source_id], back_populates="out_edges")
    target: Mapped["Module"] = relationship("Module", foreign_keys=[target_id], back_populates="in_edges")


class Purchase(Base):
    """一条购买记录：某用户解锁了某付费模块。(user_id, module_id) 唯一，防重复购买。"""
    __tablename__ = "purchases"
    __table_args__ = (UniqueConstraint("user_id", "module_id", name="uq_purchase_user_module"),)

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False)
    module_id: Mapped[str] = mapped_column(String, ForeignKey("modules.id"), nullable=False)
    price_paid: Mapped[float] = mapped_column(Float, default=0.0)  # 下单时的成交价（模块改价不影响历史）
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Setting(Base):
    """全局键值配置表：存放奖励金额等可调参数。新增配置项无需改表结构。"""
    __tablename__ = "settings"

    key: Mapped[str] = mapped_column(String, primary_key=True)
    value: Mapped[str] = mapped_column(String, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class UserModulePosition(Base):
    """用户私有的模块位置记录：用户拖动后写入这里，仅对自己可见。
    无记录的模块在前端用 Module.pos_x/pos_y（管理员视图）作为回退；管理员视图永远使用 Module 本表。"""
    __tablename__ = "user_module_positions"

    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), primary_key=True)
    module_id: Mapped[str] = mapped_column(String, ForeignKey("modules.id"), primary_key=True)
    pos_x: Mapped[float] = mapped_column(Float, default=0.0)
    pos_y: Mapped[float] = mapped_column(Float, default=0.0)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class UserModuleSeen(Base):
    """一条「用户已看过某模块」的记录。用于"新模块红点提醒"：
      - 用户首次双击模块进详情页时插入此记录
      - is_new = (无对应记录) AND (用户不是 admin) AND (不是自己创建的模块)
      - 删模块时同步清理
    feature 上线时一次性回填所有现有 (user × module) 组合，避免老模块全部显示为新。"""
    __tablename__ = "user_module_seen"

    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), primary_key=True)
    module_id: Mapped[str] = mapped_column(String, ForeignKey("modules.id"), primary_key=True)
    seen_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class WalletTransaction(Base):
    """统一的钱包流水：每次余额变动都写一条，便于用户在「余额」页查看完整明细。
    type 取值：
      - recharge         充值（amount > 0）
      - purchase         购买模块（amount < 0）
      - iteration_reward 迭代奖励（amount > 0）
      - publish_reward   模块发布奖励（amount > 0）：私有模块通过审核成为公共模块时发放
      - deposit_freeze   提交迭代 / 发布申请冻结押金（amount < 0）
      - deposit_refund   押金退还（amount > 0）；通过 / 驳回时管理员选择退还
      - admin_grant      管理员调整余额（amount 任意正负）
    """
    __tablename__ = "wallet_transactions"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False, index=True)
    type: Mapped[str] = mapped_column(String, nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)            # 有正负方向，直接反映余额变化
    balance_after: Mapped[float] = mapped_column(Float, nullable=False)     # 此条流水后的余额，方便对账
    ref_id: Mapped[str | None] = mapped_column(String, nullable=True)       # 关联资源 id：Purchase / IterationRequest / Module
    ref_title: Mapped[str | None] = mapped_column(String, nullable=True)    # 关联模块标题等可读信息，列表展示用
    note: Mapped[str | None] = mapped_column(Text, nullable=True)           # 备注，如管理员调整原因
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)


class IterationRequest(Base):
    """一条模块迭代申请：某用户提交对某模块的更新版本，待管理员审核。
    通过后用 content 替换模块内容、给申请人发放迭代奖励。"""
    __tablename__ = "iteration_requests"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_uuid)
    module_id: Mapped[str] = mapped_column(String, ForeignKey("modules.id"), nullable=False)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False)  # 申请人
    intro: Mapped[str] = mapped_column(Text, nullable=False)             # 迭代介绍：与原模块的区别
    content: Mapped[dict | None] = mapped_column(JSON, nullable=True)    # 迭代后的完整内容（Tiptap JSON）
    status: Mapped[str] = mapped_column(String, default="pending")       # pending | approved | rejected
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True) # 管理员审核备注（驳回理由，可选）
    reward_paid: Mapped[float] = mapped_column(Float, default=0.0)       # 通过时实际发放的奖励金额
    deposit_paid: Mapped[float] = mapped_column(Float, default=0.0)      # 提交时冻结的押金金额
    deposit_refunded: Mapped[bool] = mapped_column(Boolean, default=False)  # 押金是否已退还（驳回没收时为 False）
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # AI 辅助评审（仅供管理员参考，不影响押金/奖励）：总分 0-100；详情含各维度分/理由/总评/建议
    ai_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    ai_review: Mapped[dict | None] = mapped_column(JSON, nullable=True)


class SubmitRequest(Base):
    """一条「申请把私有模块提交为公共模块」的申请。
      - 待审核期间该模块在用户图谱里被冻结：不能编辑内容、与公共模块的关系不可改、
        不能删除（要撤销走「取消审核」→ 退押金）；与用户自己其他私有模块的关系仍可改
      - 通过：模块 owner_user_id 置为 None（变公共模块），退押金 + 按 reward_publish 发奖
      - 驳回：可由管理员选退还 / 没收押金
      - 用户取消：删本条记录 + 退押金，模块恢复完全可操作
    一个模块同时只能有一条 pending 申请；通过后模块已变公共，自然无法再次发起。"""
    __tablename__ = "submit_requests"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_uuid)
    module_id: Mapped[str] = mapped_column(String, ForeignKey("modules.id"), nullable=False)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False)  # 申请人（一定是模块 owner）
    # 提交时刻的内容快照——审核期间允许用户改自己图谱里别处的东西，但被审核的内容固定
    content_snapshot: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    status: Mapped[str] = mapped_column(String, default="pending")       # pending | approved | rejected
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True) # 驳回理由（可选）
    reward_paid: Mapped[float] = mapped_column(Float, default=0.0)       # 通过时实际发放的发布奖励
    deposit_paid: Mapped[float] = mapped_column(Float, default=0.0)      # 提交时冻结的押金（沿用迭代押金配置）
    deposit_refunded: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # AI 辅助评审（仅供管理员参考，不影响押金/奖励）：总分 0-100；详情含各维度分/理由/总评/建议
    ai_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    ai_review: Mapped[dict | None] = mapped_column(JSON, nullable=True)
