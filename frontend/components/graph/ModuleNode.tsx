"use client";
import { memo, useEffect, useRef, useState } from "react";
import { Handle, Position, NodeProps } from "reactflow";
import { useRouter } from "next/navigation";
import { useGraphStore } from "@/lib/store";
import { updateModule as apiUpdateModule, markModuleSeen } from "@/lib/api";
import { useT } from "@/lib/i18n";

// 类型 → 左侧色条 / 类型标签文字色。色值锁定（工具蓝/技能琥珀/原理紫），
// 这里只是从「整块填充」改为「左色条 + 同色标签」的语义用法。
const TYPE_BAR: Record<string, string> = {
  tool: "border-l-node-tool",
  skill: "border-l-node-skill",
  principle: "border-l-node-principle",
};
const TYPE_TEXT: Record<string, string> = {
  tool: "text-node-tool",
  skill: "text-node-skill",
  principle: "text-node-principle",
};
// 私有模块（用户自建）统一绿色，与公共模块明显区分
const OWNED_BAR = "border-l-emerald-500";
const OWNED_TEXT = "text-emerald-600 dark:text-emerald-400";

const TYPE_LABEL_KEY: Record<string, string> = {
  tool: "node.typeShort.tool",
  skill: "node.typeShort.skill",
  principle: "node.typeShort.principle",
};

/** 付费模块的价格/锁定标记：locked=未解锁(琥珀)，否则免费查看权限(绿色)。 */
function PriceBadge({ price, locked }: { price?: number; locked?: boolean }) {
  if (!price || price <= 0) return null;
  return (
    <span
      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-medium border tnum ${
        locked
          ? "text-amber-600 border-amber-500/50 dark:text-amber-400"
          : "text-emerald-600 border-emerald-500/50 dark:text-emerald-400"
      }`}
    >
      ¥{price}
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
  const barClass = data.isOwned ? OWNED_BAR : (TYPE_BAR[data.module_type] ?? "border-l-rule");
  const typeTextClass = data.isOwned ? OWNED_TEXT : (TYPE_TEXT[data.module_type] ?? "text-muted");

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
    ? { boxShadow: "0 0 0 3px rgba(255,79,0,0.85), 0 0 16px rgba(255,79,0,0.35)" }
    : {};
  const opacityStyle: React.CSSProperties = dimmed ? { opacity: 0.25 } : {};

  // 审核中：琥珀呼吸边框 + 「⏳审核中」徽标（owner 视角才会出现 pendingSubmit）
  const pendingSubmit = !!data.pendingSubmit;
  const pulseClass = pendingSubmit && !matched ? " submit-pending-pulse" : "";

  // ── 语义缩放（LOD）──────────────────────────────────────────────────
  // lodCollapsed：本父模块过小，显示放大的名字卡片、淡出内部细节；
  // lodHidden：本节点被某个已折叠的祖先吞掉，整体淡出。
  const lodCollapsed = !!data.lodCollapsed;
  const lodHidden = !!data.lodHidden;
  const LOD_TRANSITION = "opacity 280ms ease";
  // 折叠卡片的标题字号随父模块 flow 宽度放大，使其缩到屏幕上时大小大致恒定、保持可读
  const groupW = (data.groupW as number) ?? 320;
  const collapsedFont = Math.min(96, Math.max(22, groupW * 0.05));

  function PendingBadge({ small = false }: { small?: boolean }) {
    if (!pendingSubmit) return null;
    return (
      <span
        title={t("node.pendingTitle")}
        className={`absolute z-20 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full font-medium
          bg-paper text-amber-600 dark:text-amber-400 border border-amber-500/60 pointer-events-none ${
            small ? "text-[9px] -top-2 -left-2" : "text-[10px] -top-2 -left-2"
          }`}
      >
        {t("node.pending")}
      </span>
    );
  }

  // 类型标签 + 私有标识 + 价签的公共头部
  function NodeHeader() {
    return (
      <div className="flex items-center justify-between gap-2 mb-0.5">
        <span className={`text-xs flex items-center gap-1 ${typeTextClass}`}>
          {data.isOwned && (
            <span className="text-[9px] font-medium text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 rounded-full px-1.5 leading-tight">
              {t("toolbar.private")}
            </span>
          )}
          {TYPE_LABEL_KEY[data.module_type] ? t(TYPE_LABEL_KEY[data.module_type]) : data.module_type}
        </span>
        <PriceBadge price={data.price} locked={data.locked} />
      </div>
    );
  }

  // ── Group (parent) node ──────────────────────────────────────────────
  if (data.isParent) {
    return (
      <div
        className="absolute inset-0"
        style={{
          transition: LOD_TRANSITION,
          opacity: lodHidden ? 0 : 1,
          pointerEvents: lodHidden ? "none" : "auto",
          // 提升到合成层：opacity 淡入淡出走 GPU 合成，避免 280ms 过渡里逐帧重绘
          // 内部的模糊阴影/半透明背景（缩放跨阈值时卡顿的根因）。
          willChange: "opacity",
        }}
      >
        {/* 展开态：半透明分组框 + 左上角小标题（缩放够大时显示内部细节） */}
        <div
          className={`absolute inset-0 rounded-xl border border-rule border-l-4 ${barClass} cursor-pointer${pulseClass}`}
          style={{
            backgroundColor: "color-mix(in srgb, var(--paper) 55%, transparent)",
            transition: LOD_TRANSITION,
            opacity: lodCollapsed ? 0 : 1,
            pointerEvents: lodCollapsed ? "none" : "auto",
            willChange: "opacity",
            ...highlightStyle,
            ...opacityStyle,
          }}
          onDoubleClick={handleDoubleClick}
        >
          <PendingBadge />
          {/* Title badge pinned to top-left（双击由外层容器统一处理，避免重复触发） */}
          <div
            className={`absolute top-3 left-3 rounded-lg px-3 py-2 border border-rule border-l-4 ${barClass} bg-paper shadow-soft cursor-pointer select-none z-10`}
          >
            {data.isNew && (
              <span
                className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-paper"
                title={t("node.newTitle")}
              />
            )}
            <NodeHeader />
            {isRenaming ? (
              <input
                ref={renameRef}
                value={renameVal}
                onChange={(e) => setRenameVal(e.target.value)}
                onBlur={commitRename}
                onKeyDown={onRenameKeyDown}
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                className="font-semibold text-sm text-ink bg-transparent outline-none border-b border-accent min-w-[100px] w-auto"
              />
            ) : (
              <div className="font-semibold text-sm text-ink min-w-[80px]">
                {data.title}
              </div>
            )}
          </div>
        </div>

        {/* 折叠态：实心卡片 + 居中放大的父模块名字（缩小到一定程度时取代内部细节） */}
        <div
          className={`absolute inset-0 rounded-xl border border-rule border-l-4 ${barClass} bg-paper shadow-soft cursor-pointer flex items-center justify-center px-[4%]${pulseClass}`}
          style={{
            transition: LOD_TRANSITION,
            opacity: lodCollapsed ? 1 : 0,
            pointerEvents: lodCollapsed ? "auto" : "none",
            fontSize: `${collapsedFont}px`,
            willChange: "opacity",
            ...highlightStyle,
            ...opacityStyle,
          }}
          onDoubleClick={handleDoubleClick}
        >
          <div className="text-center leading-tight overflow-hidden">
            <span className={`${typeTextClass} font-medium`} style={{ fontSize: "0.4em" }}>
              {data.isOwned && `${t("toolbar.private")} · `}
              {TYPE_LABEL_KEY[data.module_type] ? t(TYPE_LABEL_KEY[data.module_type]) : data.module_type}
            </span>
            <div className="font-bold text-ink" style={{ fontSize: "1em" }}>
              {data.title}
            </div>
          </div>
        </div>

        <Handle type="target" position={Position.Left} className="w-3 h-3 bg-muted" />
        <Handle type="source" position={Position.Right} className="w-3 h-3 bg-muted" />
      </div>
    );
  }

  // ── Leaf node ────────────────────────────────────────────────────────
  return (
    <div
      className={`relative rounded-lg px-4 py-3 border border-rule border-l-4 ${barClass} bg-paper shadow-soft min-w-[140px] cursor-pointer select-none${pulseClass}`}
      style={{
        transition: LOD_TRANSITION,
        opacity: lodHidden ? 0 : 1,
        pointerEvents: lodHidden ? "none" : "auto",
        willChange: "opacity",
        ...highlightStyle,
        ...opacityStyle,
      }}
      onDoubleClick={handleDoubleClick}
    >
      <PendingBadge />
      {data.isNew && (
        <span
          className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-paper z-10"
          title={t("node.newTitle")}
        />
      )}
      <Handle type="target" position={Position.Left} className="w-3 h-3 bg-muted" />

      <NodeHeader />

      {isRenaming ? (
        <input
          ref={renameRef}
          value={renameVal}
          onChange={(e) => setRenameVal(e.target.value)}
          onBlur={commitRename}
          onKeyDown={onRenameKeyDown}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className="font-medium text-sm text-ink bg-transparent outline-none border-b border-accent w-full"
        />
      ) : (
        <div className="font-medium text-sm text-ink leading-tight">{data.title}</div>
      )}

      <Handle type="source" position={Position.Right} className="w-3 h-3 bg-muted" />
    </div>
  );
});
