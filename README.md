# Knowledge Platform

**English** · [简体中文](README.zh-CN.md)

**Graph editor prototype · Next.js · FastAPI · SQLite**

Build a small learning path. Keep your first draft private, connect prerequisite concepts and submit a module for review when it is ready. The review flow tracks deposits, revisions and rewards in a ledger.

## Start two local processes

Use a fresh Python environment and Node.js with npm. From the repository root start the API.

```bash
git clone https://github.com/junanxx9527-rgb/knowledge-platform.git
cd knowledge-platform
python -m pip install -r backend/requirements.txt
python -m uvicorn backend.main:app --reload --reload-dir backend --port 8000
```

In a second terminal at the repository root start the editor.

```bash
cd frontend
npm ci
npm run dev
```

Open [localhost](http://localhost:3000), register a local account and create two modules called “Variables” and “Loops”. Drag a connection between them, reopen a node and edit the explanation. Compare the private and public graphs.

## Review boundaries

Treat wallet entries as test records. Real payment settlement is outside this walkthrough. Optional AI review may send submitted material to the configured provider. Keep private material out of shared test instances.

[Backend](backend) · [Frontend](frontend) · [Project notes](docs)

---

No standard license is declared here. Please contact the maintainer before redistribution or commercial use.
