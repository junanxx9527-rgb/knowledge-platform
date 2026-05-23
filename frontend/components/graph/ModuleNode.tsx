"use client";
import { memo, useEffect, useRef, useState } from "react";
import { Handle, Position, NodeProps } from "reactflow";
import { useRouter } from "next/navigation";
import { useGraphStore } from "@/lib/store";
import { updateModule as apiUpdateModule, markModuleSeen } from "@/lib/api";
import { useT } from "@/lib/i18n";

const TYPE_COLOR: Record<string, string> = {
  tool: "bg-blue-100 border-blue-400",
  skill: "bg-amber-100 border-amber-400",
  principle: "bg-purple-100 border-purple-400",
};

// 私有模块（用户自建）统一绿色，与公共模块明显区分
const OWNED_COLOR = "bg-emerald-100 border-emerald-500";

const TYPE_LABEL_KEY: Record<string, string> = {
  tool: "node.typeShort.tool",
  skill: "node.typeShort.skill",
  principle: "node.typeShort.principle",
};

/** 付费模块的价格/锁定标记：locked=未解锁(琥珀锁)，否则免费查看权限(绿色价签)。 */
function PriceBadge({ price, locked }: { price?: number; locked?: boolean }) {
  if (!price || price <= 0) return null;
  return (
    <span
      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium border ${
        locked
          ? "bg-amber-100 text-amber-700 border-amber-300"
          : "bg-emerald-100 text-emerald-700 border-emerald-300"
      }`}
    >
      {locked ? `🔒 ¥${price}` : `¥${price}`}
    </span>
  );
}

export default memo(function ModuleNode({ data, id }: NodeProps) {
  const router = useRouter();
  const t = useT();
  const { renamingId, setRenamingId, searchQuery, updateModule: storeUpdate, pushHistory } = useGraphStore();

  // 双击节点进入模块详情页（管理员和普通用户都可查看）
  // 顺手清除新模块红点：本地立即更新（防止跳页前还看到红点），后端异步标记
  function handleDoubleClick() {
    // 只读模式（如 admin 审核图谱）：交给父级的 ReactFlow onNodeDoubleClick 处理
    if (data.readOnly) return;
    if (data.isNew) {
      storeUpdate(id, { is_new: false });
      markModuleSeen(id).catch((err) => console.error("mark seen failed:", err));
    }
    router.push(`/module/${id}`);
  }

  const isRenaming = renamingId === id;
  // 私有模块（owner != null）一律绿色；公共模块按 type 用蓝/琥珀/紫
  const colorClass = data.isOwned
    ? OWNED_COLOR
    : (TYPE_COLOR[data.module_type] ?? "bg-gray-100 border-gray-400");

  const [renameVal, setRenameVal] = useState<string>(data.title);
  const renameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isRenaming) {
      setRenameVal(data.title);
      const t = setTimeout(() => renameRef.current?.focus(), 50);
      return () => clearTimeout(t);
    }
  }, [isRenaming, data.title]);

  async function commitRename() {
    const trimmed = renameVal.trim();
    setRenamingId(null);
    if (!trimmed || trimmed === data.title) return;
    const prevTitle = data.title;
    await apiUpdateModule(id, { title: trimmed });
    storeUpdate(id, { title: trimmed });
    pushHistory({
      undo: async () => {
        await apiUpdateModule(id, { title: prevTitle });
        storeUpdate(id, { title: prevTitle });
      },
      redo: async () => {
        await apiUpdateModule(id, { title: trimmed });
        storeUpdate(id, { title: trimmed });
      },
    });
  }

  function onRenameKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") commitRename();
    if (e.key === "Escape") setRenamingId(null);
  }

  // Search highlight / dim
  const matched = searchQuery.length > 0 && data.title.toLowerCase().includes(searchQuery.toLowerCase());
  const dimmed = searchQuery.length > 0 && !matched;

  const highlightStyle: React.CSSProperties = matched
    ? { boxShadow: "0 0 0 3px rgba(251,191,36,0.85), 0 0 16px rgba(251,191,36,0.35)" }
    : {};
  const opacityStyle: React.CSSProperties = dimmed ? { opacity: 0.25 } : {};

  // 审核中：琥珀呼吸边框 + 「⏳审核中」徽标（owner 视角才会出现 pendingSubmit）
  const pendingSubmit = !!data.pendingSubmit;
  const pulseClass = pendingSubmit && !matched ? " submit-pending-pulse" : "";

  function PendingBadge({ small = false }: { small?: boolean }) {
    if (!pendingSubmit) return null;
    return (
      <span
        title={t("node.pendingTitle")}
        className={`absolute z-20 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full font-medium
          bg-amber-100 text-amber-700 border border-amber-300 shadow-sm pointer-events-none ${
            small ? "text-[9px] -top-2 -left-2" : "text-[10px] -top-2 -left-2"
          }`}
      >
        ⏳ {t("node.pending")}
      </span>
    );
  }

  // ── Group (parent) node ──────────────────────────────────────────────
  if (data.isParent) {
    return (
      <div
        className={`absolute inset-0 rounded-xl border-2 ${colorClass}${pulseClass}`}
        style={{
          backgroundColor: "rgba(255,255,255,0.55)",
          ...highlightStyle,
          ...opacityStyle,
        }}
      >
        <PendingBadge />
        {/* Title badge pinned to top-left */}
        <div
          className={`absolute top-3 left-3 px-3 py-2 rounded-lg border-2 ${colorClass} bg-white shadow-sm cursor-pointer select-none z-10`}
          onDoubleClick={handleDoubleClick}
        >
          {data.isNew && (
            <span
              className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-white"
              title={t("node.newTitle")}
            />
          )}
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className="text-xs text-gray-500 flex items-center gap-1">
              {data.isOwned && (
                <span className="text-[9px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1 leading-tight">
                  {t("toolbar.private")}
                </span>
              )}
              {TYPE_LABEL_KEY[data.module_type] ? t(TYPE_LABEL_KEY[data.module_type]) : data.module_type}
            </span>
            <PriceBadge price={data.price} locked={data.locked} />
          </div>
          {isRenaming ? (
            <input
              ref={renameRef}
              value={renameVal}
              onChange={(e) => setRenameVal(e.target.value)}
              onBlur={commitRename}
              onKeyDown={onRenameKeyDown}
              onClick={(e) => e.stopPropagation()}
              className="font-semibold text-sm text-gray-800 bg-transparent outline-none border-b border-blue-400 min-w-[100px] w-auto"
            />
          ) : (
            <div className="font-semibold text-sm text-gray-800 min-w-[80px]">
              {data.title}
            </div>
          )}
        </div>

        <Handle type="target" position={Position.Left} className="w-3 h-3 bg-gray-400" />
        <Handle type="source" position={Position.Right} className="w-3 h-3 bg-gray-400" />
      </div>
    );
  }

  // ── Leaf node ────────────────────────────────────────────────────────
  return (
    <div
      className={`relative px-4 py-3 rounded-lg border-2 shadow-sm min-w-[140px] cursor-pointer select-none ${colorClass}${pulseClass}`}
      style={{ ...highlightStyle, ...opacityStyle }}
      onDoubleClick={handleDoubleClick}
    >
      <PendingBadge />
      {data.isNew && (
        <span
          className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-white z-10"
          title={t("node.newTitle")}
        />
      )}
      <Handle type="target" position={Position.Left} className="w-3 h-3 bg-gray-400" />

      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-xs text-gray-500 flex items-center gap-1">
          {data.isOwned && (
            <span className="text-[9px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1 leading-tight">
              {t("toolbar.private")}
            </span>
          )}
          {TYPE_LABEL_KEY[data.module_type] ? t(TYPE_LABEL_KEY[data.module_type]) : data.module_type}
        </span>
        <PriceBadge price={data.price} locked={data.locked} />
      </div>

      {isRenaming ? (
        <input
          ref={renameRef}
          value={renameVal}
          onChange={(e) => setRenameVal(e.target.value)}
          onBlur={commitRename}
          onKeyDown={onRenameKeyDown}
          onClick={(e) => e.stopPropagation()}
          className="font-medium text-sm text-gray-800 bg-transparent outline-none border-b border-blue-400 w-full"
        />
      ) : (
        <div className="font-medium text-sm text-gray-800 leading-tight">{data.title}</div>
      )}

      <Handle type="source" position={Position.Right} className="w-3 h-3 bg-gray-400" />
    </div>
  );
});
