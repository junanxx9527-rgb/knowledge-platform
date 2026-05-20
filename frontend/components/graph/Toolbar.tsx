"use client";
import { useState } from "react";
import { createModule, deleteModule } from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { viewportCenterFlowPos } from "@/lib/rfRef";

const TYPES = [
  { value: "tool", label: "工具层" },
  { value: "skill", label: "技能层" },
  { value: "principle", label: "原理层" },
];

export default function Toolbar() {
  const { addModule, removeModule, pushHistory, currentUser } = useGraphStore();
  const [title, setTitle] = useState("");
  const [moduleType, setModuleType] = useState("tool");
  const [price, setPrice] = useState("");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  // 登录用户均可见：admin 创建的是公共模块（进大图谱），user 创建的是私有模块（仅自己可见）
  if (!currentUser) return null;
  const isAdmin = currentUser.role === "admin";

  async function handleCreate() {
    if (!title.trim()) return;
    setLoading(true);
    try {
      // 新模块固定落在当前视口中心，无论画布缩放/平移到哪——避免出现在屏幕外
      const { x: pos_x, y: pos_y } = viewportCenterFlowPos();
      const res = await createModule({
        title: title.trim(),
        module_type: moduleType,
        price: Math.max(0, parseFloat(price) || 0),
        pos_x,
        pos_y,
      });
      const created = res.data;
      addModule(created);
      setTitle("");
      setPrice("");
      setOpen(false);

      pushHistory({
        undo: async () => {
          await deleteModule(created.id, true);
          removeModule(created.id);
        },
        redo: async () => {
          const r = await createModule({ id: created.id, title: created.title, module_type: created.module_type, price: created.price, pos_x: created.pos_x, pos_y: created.pos_y });
          addModule(r.data);
        },
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="absolute top-4 left-4 z-10 flex gap-2">
      <button
        onClick={() => setOpen((o) => !o)}
        className="bg-white border border-gray-300 rounded-lg px-4 py-2 text-sm font-medium shadow hover:bg-gray-50"
      >
        ＋ 新建模块
      </button>

      {open && (
        <div className="bg-white border border-gray-200 rounded-xl shadow-lg p-4 w-64 flex flex-col gap-3">
          <div className="font-semibold text-gray-700">
            新建模块
            {!isAdmin && (
              <span className="ml-2 text-[10px] font-normal text-emerald-600 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                个人
              </span>
            )}
          </div>

          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            placeholder="模块名称"
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
          />

          <div>
            <label className="text-xs text-gray-500 mb-1 block">类型</label>
            <select
              value={moduleType}
              onChange={(e) => setModuleType(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-2 py-2 text-sm"
            >
              {TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-gray-500 mb-1 block">价格（元，0 = 免费）</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              placeholder="0"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
            {!isAdmin && (
              <p className="text-[10px] text-gray-400 mt-1 leading-tight">
                私有模块仅你自己可见，定价目前无实际效果。
              </p>
            )}
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleCreate}
              disabled={loading || !title.trim()}
              className="flex-1 bg-blue-500 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-600 disabled:opacity-50"
            >
              {loading ? "创建中…" : "创建"}
            </button>
            <button
              onClick={() => setOpen(false)}
              className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
            >
              取消
            </button>
          </div>

          <p className="text-xs text-gray-400">
            {isAdmin
              ? "拖拽节点到另一节点内建立层级 · 拖出则解除层级 · 右键节点查看更多操作"
              : "你创建的模块仅自己可见 · 可拖到公共模块下建立层级 · 右键查看更多操作"}
          </p>
        </div>
      )}
    </div>
  );
}
