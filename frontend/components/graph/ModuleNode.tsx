"use client";
import { memo, useState } from "react";
import { Handle, Position, NodeProps } from "reactflow";
import { useRouter } from "next/navigation";
import { deleteModule } from "@/lib/api";
import { useGraphStore } from "@/lib/store";

const TYPE_COLOR: Record<string, string> = {
  tool: "bg-blue-100 border-blue-400",
  skill: "bg-green-100 border-green-400",
  principle: "bg-purple-100 border-purple-400",
};

const TYPE_LABEL: Record<string, string> = {
  tool: "工具",
  skill: "技能",
  principle: "原理",
};

export default memo(function ModuleNode({ data, id }: NodeProps) {
  const router = useRouter();
  const removeModule = useGraphStore((s) => s.removeModule);
  const [deleting, setDeleting] = useState(false);

  const colorClass = TYPE_COLOR[data.module_type] ?? "bg-gray-100 border-gray-400";

  async function handleDelete(e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirm(`删除模块「${data.title}」？`)) return;
    setDeleting(true);
    await deleteModule(id);
    removeModule(id);
  }

  return (
    <div
      className={`relative px-4 py-3 rounded-lg border-2 shadow-sm min-w-[140px] cursor-pointer select-none ${colorClass}`}
      onDoubleClick={() => router.push(`/module/${id}`)}
    >
      {/* 左侧入口 handle（接受连线）*/}
      <Handle type="target" position={Position.Left} className="w-3 h-3 bg-gray-400" />

      {/* 类型标签 */}
      <div className="text-xs text-gray-500 mb-1">{TYPE_LABEL[data.module_type] ?? data.module_type}</div>

      {/* 标题 */}
      <div className="font-medium text-sm text-gray-800 leading-tight">{data.title}</div>

      {/* 删除按钮 */}
      <button
        onClick={handleDelete}
        disabled={deleting}
        className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-red-400 text-white text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 hover:opacity-100 hover:bg-red-600 transition-opacity"
        title="删除"
      >
        ×
      </button>

      {/* 右侧出口 handle（发起连线）*/}
      <Handle type="source" position={Position.Right} className="w-3 h-3 bg-gray-400" />
    </div>
  );
});
