# 知识平台

模块化知识图谱平台

## 启动方式

### 后端（终端1）
```bash
cd E:/cc-project/knowledge-platform
uvicorn backend.main:app --reload --reload-dir backend --port 8000
```
> `--reload-dir backend` 把热重载的文件监视限制在 backend 目录，
> 否则 uvicorn 会监视整个项目根目录，前端写 `.next` 缓存时会触发后端反复重启。

### 前端（终端2）
```bash
cd E:/cc-project/knowledge-platform/frontend
npm run dev
```

然后打开 http://localhost:3000

## 使用说明

1. 注册/登录账号
2. 进入知识图谱主界面
3. 点击「+ 新建模块」创建模块节点
4. 双击节点进入内容编辑页写内容
5. 从节点右侧端点拖出连线，连到另一个节点建立前置依赖关系
6. 双击连线可删除
7. 拖动节点可调整位置（自动保存）

## 项目结构

```
knowledge-platform/
├── backend/          # FastAPI 后端
│   ├── main.py       # 入口
│   ├── models.py     # 数据库模型
│   ├── schemas.py    # 请求/响应结构
│   ├── auth.py       # JWT 鉴权
│   ├── database.py   # SQLite 连接
│   └── routers/      # API 路由
│       ├── auth.py   # 注册/登录
│       ├── modules.py# 模块 CRUD
│       └── edges.py  # 连线管理
├── frontend/         # Next.js 前端
│   ├── app/          # 页面
│   │   ├── page.tsx  # 登录/注册
│   │   ├── graph/    # 知识图谱主页
│   │   └── module/   # 模块内容编辑页
│   ├── components/
│   │   ├── graph/    # 图谱相关组件
│   │   └── editor/   # 富文本编辑器
│   └── lib/
│       ├── api.ts    # API 客户端
│       └── store.ts  # 全局状态
└── knowledge.db      # SQLite 数据库（自动生成）
```
