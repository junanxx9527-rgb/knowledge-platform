"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";

interface Props {
  nodeId: string;
  nodeTitle: string;
  x: number;
  y: number;
  isAdmin: boolean;
  readOnly?: boolean;        // 管理员只读模式：菜单收窄为「仅查看详情」，屏蔽全部编辑项
  isOwned?: boolean;         // 非管理员：当前节点是否是「自己的私有模块」（有最高权限）
  pendingSubmit?: boolean;   // owner 视角：该私有模块是否在审核「申请提交模块」
  locked?: boolean;          // 非管理员：模块内容是否锁定（锁定则不能申请迭代）
  onClose: () => void;
  onDeleteSelf: () => void;
  onDeleteCascade: () => void;
  onAddChild: () => void;
  onRename: () => void;
  onPriceSettings: () => void;
  onRequestIteration: () => void;
  onViewContributors: () => void;
  onSubmitModule: () => void;
  onCancelSubmit: () => void;
}

export default function ContextMenu({
  x, y, isAdmin, readOnly, isOwned, pendingSubmit, locked, onClose,
  onDeleteSelf, onDeleteCascade, onAddChild, onRename, onPriceSettings, onRequestIteration,
  onViewContributors, onSubmitModule, onCancelSubmit,
}: Props) {
  const t = useT();
  // 用户对自己私有模块享有与 admin 同款的全套菜单（添加下级/重命名/设置/删除）；
  // 审核中的私有模块被冻结：菜单收窄到「查看 + 取消审核」两项
  const showFullMenu = (isAdmin || isOwned) && !pendingSubmit;
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  const [submenuOpen, setSubmenuOpen] = useState(false);
  const [submenuSide, setSubmenuSide] = useState<"right" | "left">("right");

  // 「设置」二级菜单：若右侧空间不足则朝左展开
  function toggleSubmenu() {
    if (!submenuOpen && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      setSubmenuSide(rect.right + 200 > window.innerWidth - 8 ? "left" : "right");
    }
    setSubmenuOpen((o) => !o);
  }

  useEffect(() => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setPos({
      x: Math.min(x, window.innerWidth - rect.width - 8),
      y: Math.min(y, window.innerHeight - rect.height - 8),
    });
  }, [x, y]);

  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const itemCls =
    "w-full text-left px-4 py-2.5 text-sm text-ink hover:bg-paper-2 flex items-center";

  return (
    <div
      ref={ref}
      className="fixed z-[1000] bg-paper border border-rule rounded-xl shadow-soft py-1 min-w-[192px] select-none"
      style={{ left: pos.x, top: pos.y }}
    >
      {readOnly ? (
        /* 管理员只读模式：只保留「查看详情」，屏蔽全部编辑入口 */
        <button onClick={onViewContributors} className={itemCls}>
          {t("ctx.viewDetails")}
        </button>
      ) : showFullMenu ? (
        <>
          <button onClick={onAddChild} className={itemCls}>
            {t("ctx.addChild")}
          </button>
          <button onClick={onRename} className={itemCls}>
            {t("ctx.rename")}
          </button>
          <div className="relative">
            <button
              onClick={toggleSubmenu}
              className={`${itemCls} ${submenuOpen ? "bg-paper-2" : ""}`}
            >
              {t("ctx.settings")}
              <span className="ml-auto text-muted text-xs">▸</span>
            </button>
            {submenuOpen && (
              <div
                className={`absolute top-0 ${
                  submenuSide === "right" ? "left-full ml-1" : "right-full mr-1"
                } bg-paper border border-rule rounded-xl shadow-soft py-1 min-w-[180px]`}
              >
                <button onClick={onPriceSettings} className={itemCls}>
                  {t("ctx.priceSettings")}
                </button>
                {/* 私有模块只有 owner 一人，没必要看贡献者列表；其余（admin 看公共）展示 */}
                {!isOwned && (
                  <button onClick={onViewContributors} className={itemCls}>
                    {t("ctx.viewDetails")}
                  </button>
                )}
                {/* 用户私有模块独有：申请把该模块发布为公共模块（带保证金） */}
                {isOwned && (
                  <button onClick={onSubmitModule} className={itemCls}>
                    {t("ctx.submitModule")}
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="border-t border-rule my-1" />
          <button
            onClick={onDeleteSelf}
            className="w-full text-left px-4 py-2.5 text-sm text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 flex items-center"
          >
            {t("ctx.deleteSelf")}
          </button>
          <button
            onClick={onDeleteCascade}
            className="w-full text-left px-4 py-2.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center"
          >
            {t("ctx.deleteCascade")}
          </button>
        </>
      ) : isOwned && pendingSubmit ? (
        /* 自己的私有模块、审核中：菜单收窄为查看 + 取消审核 */
        <>
          <div className="px-4 pt-2 pb-1.5 text-[11px] text-amber-700 dark:text-amber-400 leading-snug border-b border-rule">
            {t("ctx.pendingTitle")}
            <div className="text-muted mt-0.5">{t("ctx.pendingDesc")}</div>
          </div>
          <button onClick={onViewContributors} className={itemCls}>
            {t("ctx.viewDetails")}
          </button>
          <div className="border-t border-rule my-1" />
          <button
            onClick={onCancelSubmit}
            className="w-full text-left px-4 py-2.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center"
          >
            {t("ctx.cancelSubmit")}
          </button>
        </>
      ) : (
        <>
          <button onClick={onViewContributors} className={itemCls}>
            {t("ctx.viewDetails")}
          </button>
          <button
            onClick={locked ? undefined : onRequestIteration}
            disabled={locked}
            className={`${itemCls} disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent`}
          >
            {t("ctx.requestIteration")}
          </button>
          {locked && (
            <div className="px-4 pb-2 -mt-0.5 text-[11px] text-muted leading-snug">
              {t("ctx.lockedHint")}
            </div>
          )}
        </>
      )}
    </div>
  );
}
