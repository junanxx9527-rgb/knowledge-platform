from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from .database import engine
from . import models
from .routers import auth, modules, edges, admin, wallet, iterations

models.Base.metadata.create_all(bind=engine)

# Add new columns to existing tables without losing data
def _run_migrations():
    with engine.connect() as conn:
        for sql in [
            "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'",
            "ALTER TABLE users ADD COLUMN balance REAL NOT NULL DEFAULT 0",
            "ALTER TABLE iteration_requests ADD COLUMN deposit_paid REAL NOT NULL DEFAULT 0",
            "ALTER TABLE iteration_requests ADD COLUMN deposit_refunded INTEGER NOT NULL DEFAULT 0",
        ]:
            try:
                conn.execute(text(sql))
                conn.commit()
            except Exception:
                pass  # column already exists

_run_migrations()

app = FastAPI(title="知识平台 API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(modules.router)
app.include_router(edges.router)
app.include_router(admin.router)
app.include_router(wallet.router)
app.include_router(iterations.router)


@app.get("/")
def root():
    return {"status": "ok"}
