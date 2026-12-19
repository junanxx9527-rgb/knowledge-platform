# 知识平台 Knowledge Platform

[English](README.md) · **简体中文**

**知识图谱编辑器 · 本地原型**

先建立「变量」和「循环」两个模块，拖动连线，再对照私有与公共图谱。钱包仅按测试账本评估。启用 AI 评审前，确认提交材料可发往所选服务。

> 全体用户共同建立的模块化知识图谱付费平台 —— 知识以模块为单位铸造、连线、迭代、交易。

每个知识点是图谱上的一个**模块节点**，节点之间用连线表达前置依赖关系；用户可以创建私有模块、申请发布为公共模块（押金 + 管理员审核）、对公共模块发起付费迭代，所有资金往来都有钱包流水可查。

## ✨ 核心功能

- **可视化知识图谱**：基于 React Flow 的可拖拽图谱，节点嵌套、连线建立依赖；语义缩放（LOD）——缩小时自动折叠为名片卡，保持大图流畅
- **私有 / 公共双图谱**：用户在私有图谱自由创作（绿色节点），公共图谱由社区共建、管理员审核把关
- **模块发布与迭代闭环**：申请发布冻结押金 → 管理员在审核图谱中通过/驳回 → 通过后发放发布奖励、私有连线提升为公共连线；公共模块支持付费申请迭代
- **钱包与流水**：充值、购买、迭代奖励、押金冻结/退还、管理员调整六类事件统一流水账
- **AI 辅助评审**：管理员可配置任意 OpenAI 兼容接口（厂商/模型/评审标准均后台可改），审核时一键触发 AI 评分
- **个人主页系统**：头像、作品集、申请进度、余额流水；他人主页自动脱敏（邮箱打码、私有模块仅显示标题）
- **富文本编辑**：Tiptap 编辑器，支持 JSON ↔ Markdown 完整互转
- **暗色模式 + 中英双语 + PWA**

## 🧱 技术栈

| 层 | 技术 |
|---|---|
| 前端 | Next.js (App Router) · TypeScript · React Flow · Tiptap · Tailwind CSS |
| 后端 | FastAPI · SQLAlchemy · SQLite · JWT 鉴权 |
| AI | OpenAI 兼容协议接入（可随时切换厂商/模型） |

## 🚀 本地启动

```bash
# 后端（终端 1，项目根目录）
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --reload-dir backend --port 8000

# 前端（终端 2）
cd frontend
npm install
npm run dev
```

打开 http://localhost:3000 注册账号即可使用。

> `--reload-dir backend` 把热重载监视限制在 backend 目录，避免前端写 `.next` 缓存触发后端反复重启。

可选：运行 `python backend/seed_knowledge.py` 一次性播种 Python / AI / 区块链三大域示例知识树。

## 📖 基本用法

1. 注册/登录后进入知识图谱主界面
2. 「+ 新建模块」创建节点，双击节点进入富文本编辑页
3. 从节点端点拖出连线建立前置依赖，双击连线删除
4. 私有模块右键「申请提交模块」可发布为公共模块（冻结押金，等待管理员审核）
5. 管理员后台：模块审核图谱、迭代申请管理、AI 接入设置

## 📁 项目结构

```
knowledge-platform/
├── backend/              # FastAPI 后端
│   ├── main.py           # 入口
│   ├── models.py         # 数据库模型（User/Module/Edge/SubmitRequest/WalletTransaction…）
│   ├── auth.py           # JWT 鉴权
│   ├── privacy.py        # 邮箱脱敏等隐私工具
│   ├── wallet_ledger.py  # 钱包流水
│   ├── services/         # AI 评审等服务
│   ├── routers/          # API 路由（auth/modules/edges/wallet…）
│   └── seed_knowledge.py # 示例知识树播种脚本
├── frontend/             # Next.js 前端
│   ├── app/              # 页面（登录 / graph 图谱 / module 编辑 / profile / admin）
│   ├── components/       # 图谱组件、富文本编辑器等
│   └── lib/              # API 客户端、全局状态、i18n、主题
└── knowledge.db          # SQLite 数据库（自动生成）
```

## 🗺 历史迭代记录（后端版本字段为 v2.0.0.0）

项目按版本号小步迭代（提交信息中有每版完整变更记录）：

- **v1.4** 用户自主发布私有模块、权限体系
- **v1.5** 个人主页系统、钱包流水、他人公开主页与隐私脱敏
- **v2.0** 私有模块发布为公共模块的完整审核闭环（押金/奖励/连线提升）
- **v2.1** AI 辅助评审（provider 无关、后台可配）、PWA
- **v2.2** 管理员只读模式、图谱语义缩放与性能优化、富文本 Markdown 还原

本仓库未声明标准开源许可证。如需再分发或商用，请先联系维护者。
