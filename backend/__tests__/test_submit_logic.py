"""SubmitRequest 关键逻辑断言：用临时 SQLite 数据库跑端到端流程。
   覆盖：发起 + 押金冻结、pending 拦截（内容/删除/连线）、取消退押金、通过后变公共并发奖。
   运行：python -m backend.__tests__.test_submit_logic"""
import os, tempfile, sys, json

# 用临时数据库以免污染主库
_db_path = tempfile.mkstemp(suffix=".db")[1]
os.environ["DATABASE_URL"] = f"sqlite:///{_db_path}"

# 必须在 import backend 之前 patch
import importlib
from backend import database as db_mod
db_mod.engine = db_mod.create_engine(os.environ["DATABASE_URL"], connect_args={"check_same_thread": False})
db_mod.SessionLocal.configure(bind=db_mod.engine)

from backend import models
models.Base.metadata.create_all(bind=db_mod.engine)

from backend.routers import modules as mod_router, edges as edge_router, submits as sub_router, admin as adm_router
from backend.wallet_ledger import record_tx, TX_RECHARGE
from datetime import datetime
import bcrypt

session = db_mod.SessionLocal()


def hash_pw(p): return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


# ─── 准备数据 ────────────────────────────────────────────────────────────────
admin = models.User(email="admin@x.com", password_hash=hash_pw("x"), role="admin", balance=0)
alice = models.User(email="alice@x.com", password_hash=hash_pw("x"), role="user", balance=100.0)
session.add_all([admin, alice])
session.commit()

# 配置 押金=10 / 发布奖励=20
adm_router._set_setting(session, adm_router.KEY_ITERATE_DEPOSIT, "10")
adm_router._set_setting(session, adm_router.KEY_PUBLISH_REWARD, "20")
session.commit()

# 公共模块（admin 创建）
pub_root = models.Module(title="Pub Root", module_type="tool", created_by=admin.id, owner_user_id=None)
session.add(pub_root)
session.commit()

# Alice 私有模块（待审）
priv = models.Module(
    title="Alice Module", module_type="skill", created_by=alice.id,
    owner_user_id=alice.id, parent_id=None, content={"hello": "world"},
)
session.add(priv)
session.commit()

# Alice 的另一个私有模块（不打算提交，用来测父子关系操作放行）
priv2 = models.Module(
    title="Alice Side", module_type="tool", created_by=alice.id, owner_user_id=alice.id,
)
session.add(priv2)
session.commit()

# ─── 1. 提交申请：冻结押金 ───────────────────────────────────────────────────
req = sub_router.submit_module(priv.id, db=session, current_user=alice)
assert alice.balance == 90.0, f"押金应已冻结，余额=90，实际 {alice.balance}"
assert req.deposit_paid == 10.0, f"押金额=10，实际 {req.deposit_paid}"
print("✓ 1. 提交冻结押金 OK，余额", alice.balance)

# ─── 2. pending 拦截：内容编辑禁 ──────────────────────────────────────────────
import backend.schemas as schemas
from fastapi import HTTPException
try:
    mod_router.update_content(priv.id, schemas.ModuleContentUpdate(content={"new": "data"}),
                              db=session, current_user=alice)
    assert False, "审核中应禁止编辑内容"
except HTTPException as e:
    assert "审核中" in e.detail, e.detail
print("✓ 2. pending 时内容编辑被拒")

# ─── 3. pending 拦截：删除禁 ─────────────────────────────────────────────────
try:
    mod_router.delete_module(priv.id, cascade=True, db=session, current_user=alice)
    assert False, "审核中应禁止删除"
except HTTPException as e:
    assert "审核中" in e.detail, e.detail
print("✓ 3. pending 时删除被拒")

# ─── 4. pending 拦截：与公共模块新连线禁 ────────────────────────────────────
try:
    edge_router.create_edge(schemas.EdgeCreate(source_id=priv.id, target_id=pub_root.id),
                            db=session, current_user=alice)
    assert False, "审核中应禁止与公共模块新建连线"
except HTTPException as e:
    assert "审核中" in e.detail, e.detail
print("✓ 4. pending 时与公共模块连线被拒")

# ─── 5. 放行：和自己另一个私有模块连线 ──────────────────────────────────────
e = edge_router.create_edge(schemas.EdgeCreate(source_id=priv.id, target_id=priv2.id),
                            db=session, current_user=alice)
assert e.id, "应能与自己其他私有模块连线"
print("✓ 5. pending 时与自己其他私有模块连线 OK")

# ─── 6. 放行：拖动位置（pos_x/pos_y） ───────────────────────────────────────
mod_router.update_module(priv.id, schemas.ModuleUpdate(pos_x=123, pos_y=456),
                         db=session, current_user=alice)
session.refresh(priv)
assert priv.pos_x == 123 and priv.pos_y == 456
print("✓ 6. pending 时位置可改 OK")

# ─── 7. 放行：parent_id 改到自己的另一个私有模块 ─────────────────────────
mod_router.update_module(priv.id, schemas.ModuleUpdate(parent_id=priv2.id),
                         db=session, current_user=alice)
session.refresh(priv)
assert priv.parent_id == priv2.id
print("✓ 7. pending 时 parent 改到自己私有模块 OK")

# ─── 8. 拦截：parent_id 改到公共模块 ────────────────────────────────────────
try:
    mod_router.update_module(priv.id, schemas.ModuleUpdate(parent_id=pub_root.id),
                             db=session, current_user=alice)
    assert False, "审核中应禁止挂到公共模块"
except HTTPException as e:
    assert "审核中" in e.detail, e.detail
print("✓ 8. pending 时挂到公共模块被拒")

# ─── 9. 通过审核：模块变公共、退押金 + 发奖 ─────────────────────────────────
balance_before = alice.balance  # 90
# 先建一条"私有连线 priv→公共 pub_root"，以及一条"私有连线 priv→自己另一私有 priv2"
# 用来验通过后只有"另一端是公共"的连线被提升为公共，另一端仍私有的保持私有
e_to_pub = models.ModuleEdge(source_id=priv.id, target_id=pub_root.id, owner_user_id=alice.id)
session.add(e_to_pub); session.commit()
# priv→priv2 在 case 5 已建过
e_to_priv = session.query(models.ModuleEdge).filter(
    models.ModuleEdge.source_id == priv.id,
    models.ModuleEdge.target_id == priv2.id,
    models.ModuleEdge.owner_user_id == alice.id,
).first()
assert e_to_priv, "case 5 中应已建过 priv→priv2 私有连线"

sub_router.review_submit(req.id, schemas.SubmitReview(action="approve"),
                         db=session, _admin=admin)
session.refresh(priv); session.refresh(alice)
req_db = session.query(models.SubmitRequest).filter(models.SubmitRequest.id == req.id).first()
assert priv.owner_user_id is None, "通过后 owner_user_id 应置空"
assert alice.balance == balance_before + 10 + 20, f"应退押金10+发奖20，实际={alice.balance}"
assert req_db.status == "approved" and req_db.reward_paid == 20.0
assert req_db.deposit_refunded is True

# 连线提升断言
e_to_pub_db = session.query(models.ModuleEdge).filter(
    models.ModuleEdge.id == e_to_pub.id
).first()
assert e_to_pub_db is not None and e_to_pub_db.owner_user_id is None, \
    "另一端是公共模块的私有连线应被提升为公共连线（owner=None）"
e_to_priv_db = session.query(models.ModuleEdge).filter(
    models.ModuleEdge.id == e_to_priv.id
).first()
assert e_to_priv_db is not None and e_to_priv_db.owner_user_id == alice.id, \
    "另一端仍是私有模块的连线应保持私有不变"
print("✓ 9b. 连线提升：→公共已转 owner=None，→私有仍保持私有")
# 私有子模块 priv2 应仍是 alice 私有
session.refresh(priv2)
assert priv2.owner_user_id == alice.id
print(f"✓ 9. 通过：模块变公共 + 余额={alice.balance}（押金退还 + 发奖）")

# ─── 10. 取消申请：押金退还 ─────────────────────────────────────────────────
# 新建一个私有模块再发起申请
priv3 = models.Module(title="Alice Three", module_type="tool",
                      created_by=alice.id, owner_user_id=alice.id)
session.add(priv3); session.commit()
req3 = sub_router.submit_module(priv3.id, db=session, current_user=alice)
bal_after_freeze = alice.balance  # 减少10
assert bal_after_freeze == 120 - 10
sub_router.cancel_submit(req3.id, db=session, current_user=alice)
session.refresh(alice)
assert alice.balance == 120, f"取消后押金应退回，实际={alice.balance}"
remaining = session.query(models.SubmitRequest).filter(models.SubmitRequest.id == req3.id).first()
assert remaining is None, "取消后申请记录应删除"
print(f"✓ 10. 取消申请：押金退还 余额={alice.balance}，记录已删")

# ─── 11. 重复提交防御：pending 期间不能再发起 ────────────────────────────
priv4 = models.Module(title="Alice Four", module_type="tool",
                      created_by=alice.id, owner_user_id=alice.id)
session.add(priv4); session.commit()
sub_router.submit_module(priv4.id, db=session, current_user=alice)
try:
    sub_router.submit_module(priv4.id, db=session, current_user=alice)
    assert False, "重复提交应被拒"
except HTTPException as e:
    assert "已有一条待审核" in e.detail
print("✓ 11. 重复提交被拒")

# ─── 12. 驳回 + 没收押金 ─────────────────────────────────────────────────
priv5 = models.Module(title="Alice Five", module_type="tool",
                      created_by=alice.id, owner_user_id=alice.id)
session.add(priv5); session.commit()
req5 = sub_router.submit_module(priv5.id, db=session, current_user=alice)
bal_before_reject = alice.balance  # priv4 + priv5 各冻结 10，所以从 120 减 20 = 100
sub_router.review_submit(req5.id, schemas.SubmitReview(action="reject", refund_deposit=False),
                         db=session, _admin=admin)
session.refresh(alice); session.refresh(priv5)
req5_db = session.query(models.SubmitRequest).filter(models.SubmitRequest.id == req5.id).first()
assert alice.balance == bal_before_reject, "没收：余额不变"
assert req5_db.deposit_refunded is False
assert priv5.owner_user_id == alice.id, "驳回不会改 owner_user_id"
print("✓ 12. 驳回 + 没收押金 OK")

# ─── 13. 驳回 + 退还押金后可重新提交 ─────────────────────────────────────
sub_router.review_submit(
    session.query(models.SubmitRequest).filter_by(module_id=priv4.id).first().id,
    schemas.SubmitReview(action="reject", review_note="质量不足", refund_deposit=True),
    db=session, _admin=admin,
)
session.refresh(alice)
# 重新提交
req4b = sub_router.submit_module(priv4.id, db=session, current_user=alice)
assert req4b.status == "pending"
print("✓ 13. 驳回后可重新提交 OK")

print("\n所有 SubmitRequest 关键逻辑断言通过 ✅")
session.close()
db_mod.engine.dispose()
try:
    os.unlink(_db_path)
except OSError:
    pass  # Windows 偶发文件锁，不影响测试结论
