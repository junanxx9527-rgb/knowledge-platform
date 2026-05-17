"use client";
import { useState } from "react";
import { createModule } from "@/lib/api";
import { useGraphStore } from "@/lib/store";

const TYPES = [
  { value: "tool", label: "工具层" },
  { value: "skill", label: "技能层" },
  { value: "principle", label: "原理层" },
];

export default function Toolbar() {
  const addModule = useGraphStore((s) => s.addModule);
  const modules = useGraphStore((s) => s.modules);

  const [title, setTitle] = useState("");
  const [moduleType, setModuleType] = useState("tool");
  const [level, setLevel] = useState(1);
  const [parentId, setParentId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  async function handleCreate() {
    if (!title.trim()) return;
    setLoading(true);
    try {
      const res = await createModule({
        title: title.trim(),
        module_type: moduleType,
        level,
        parent_id: parentId || null,
        pos_x: Math.random() * 600,
        pos_y: Math.random() * 400,
      });
      addModule(res.data);
      setTitle("");
      setOpen(false);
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
        + 新建模块
      </button>

      {open && (
        <div className="bg-white border border-gray-200 rounded-xl shadow-lg p-4 w-72 flex flex-col gap-3">
          <div className="font-semibold text-gray-700">新建模块</div>

          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            placeholder="模块名称"
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
          />

          <div className="flex gap-2">
            <div className="flex-1">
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

            <div className="flex-1">
              <label className="text-xs text-gray-500 mb-1 block">层级</label>
              <select
                value={level}
                onChange={(e) => setLevel(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg px-2 py-2 text-sm"
              >
                <option value={1}>基础模块</option>
                <option value={2}>大模块</option>
                <option value={3}>超大模块</option>
              </select>
            </div>
          </div>

          {modules.length > 0 && (
            <div>
              <label className="text-xs text-gray-500 mb-1 block">归属父模块（可选）</label>
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-2 py-2 text-sm"
              >
                <option value="">无</option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>{m.title}</option>
                ))}
              </select>
            </div>
          )}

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

          <p className="text-xs text-gray-400">双击节点可编辑内容，拖拽节点间连线建立依赖关系，双击连线可删除</p>
        </div>
      )}
    </div>
  );
}
