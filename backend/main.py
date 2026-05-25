from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from .database import engine
from . import models, APP_VERSION
from .routers import auth, modules, edges, admin, wallet, iterations, users, submits

models.Base.metadata.create_all(bind=engine)

# Add new columns to existing tables without losing data
def _run_migrations():
    with engine.connect() as conn:
        for sql in [
            "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'",
            "ALTER TABLE users ADD COLUMN balance REAL NOT NULL DEFAULT 0",
            "ALTER TABLE iteration_requests ADD COLUMN deposit_paid REAL NOT NULL DEFAULT 0",
            "ALTER TABLE iteration_requests ADD COLUMN deposit_refunded INTEGER NOT NULL DEFAULT 0",
            "ALTER TABLE modules ADD COLUMN owner_user_id TEXT",
            "ALTER TABLE module_edges ADD COLUMN owner_user_id TEXT",
            "ALTER TABLE users ADD COLUMN nickname TEXT",
            "ALTER TABLE users ADD COLUMN avatar_url TEXT",
            "ALTER TABLE iteration_requests ADD COLUMN ai_score REAL",
            "ALTER TABLE iteration_requests ADD COLUMN ai_review TEXT",
            "ALTER TABLE submit_requests ADD COLUMN ai_score REAL",
            "ALTER TABLE submit_requests ADD COLUMN ai_review TEXT",
            # submit_requests 表由 create_all 建好；这里留作后续给新表加列时用
        ]:
            try:
                conn.execute(text(sql))
                conn.commit()
            except Exception:
                pass  # column already exists

        # 一次性回填 user_module_seen：把现有所有 (user × module) 组合标为已读，
        # 仅在表空时执行（防止重启重复刷洗用户的"新"红点）。
        try:
            row = conn.execute(text("SELECT COUNT(*) FROM user_module_seen")).scalar()
            if row == 0:
                conn.execute(text(
                    "INSERT OR IGNORE INTO user_module_seen (user_id, module_id, seen_at) "
                    "SELECT u.id, m.id, CURRENT_TIMESTAMP FROM users u CROSS JOIN modules m"
                ))
                conn.commit()
        except Exception:
            pass  # 表还没建好 / 空库；下次启动时再尝试

_run_migrations()

app = FastAPI(title="知识平台 API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 静态资源（头像等）：托管 backend/static/ → /static/*
_STATIC_DIR = Path(__file__).resolve().parent / "static"
_STATIC_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=_STATIC_DIR), name="static")

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(modules.router)
app.include_router(edges.router)
app.include_router(admin.router)
app.include_router(wallet.router)
app.include_router(iterations.router)
app.include_router(submits.router)


@app.get("/")
def root():
    return {"status": "ok"}


@app.get("/version")
def version():
    """应用版本号——前端「关于」面板从这里读取，单点维护。"""
    return {"version": APP_VERSION}
