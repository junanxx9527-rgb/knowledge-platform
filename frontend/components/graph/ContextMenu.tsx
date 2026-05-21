"use client";
import { useEffect, useRef, useState } from "react";

interface Props {
  nodeId: string;
  nodeTitle: string;
  x: number;
  y: number;
  isAdmin: boolean;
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
  x, y, isAdmin, isOwned, pendingSubmit, locked, onClose,
  onDeleteSelf, onDeleteCascade, onAddChild, onRename, onPriceSettings, onRequestIteration,
  onViewContributors, onSubmitModule, onCancelSubmit,
}: Props) {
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

  return (
    <div
      ref={ref}
      className="fixed z-[1000] bg-white border border-gray-200 rounded-xl shadow-xl py-1 min-w-[192px] select-none"
      style={{ left: pos.x, top: pos.y }}
    >
      {showFullMenu ? (
        <>
          <button
            onClick={onAddChild}
            className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2.5"
          >
            <span className="text-base">＋</span>
            添加下级模块
          </button>
          <button
            onClick={onRename}
            className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2.5"
          >
            <span className="text-base">✎</span>
            重命名
          </button>
          <div className="relative">
            <button
              onClick={toggleSubmenu}
              className={`w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 ${
                submenuOpen ? "bg-gray-50" : ""
              }`}
            >
              <span className="text-base">⚙</span>
              设置
              <span className="ml-auto text-gray-400 text-xs">▸</span>
            </button>
            {submenuOpen && (
              <div
                className={`absolute top-0 ${
                  submenuSide === "right" ? "left-full ml-1" : "right-full mr-1"
                } bg-white border border-gray-200 rounded-xl shadow-xl py-1 min-w-[180px]`}
              >
                <button
                  onClick={onPriceSettings}
                  className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2.5"
                >
                  <span className="text-base">💰</span>
                  模块价格设置
                </button>
                {/* 私有模块只有 owner 一人，没必要看贡献者列表；其余（admin 看公共）展示 */}
                {!isOwned && (
                  <button
                    onClick={onViewContributors}
                    className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2.5"
                  >
                    <span className="text-base">👥</span>
                    查看模块详情
                  </button>
                )}
                {/* 用户私有模块独有：申请把该模块发布为公共模块（带保证金） */}
                {isOwned && (
                  <button
                    onClick={onSubmitModule}
                    className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2.5"
                  >
                    <span className="text-base">📤</span>
                    申请提交模块
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="border-t border-gray-100 my-1" />
          <button
            onClick={onDeleteSelf}
            className="w-full text-left px-4 py-2.5 text-sm text-orange-500 hover:bg-orange-50 flex items-center gap-2.5"
          >
            <span className="text-base">✕</span>
            删除此节点（子节点保留）
          </button>
          <button
            onClick={onDeleteCascade}
            className="w-full text-left px-4 py-2.5 text-sm text-red-500 hover:bg-red-50 flex items-center gap-2.5"
          >
            <span className="text-base">✕</span>
            删除含所有子模块
          </button>
        </>
      ) : isOwned && pendingSubmit ? (
        /* 自己的私有模块、审核中：菜单收窄为查看 + 取消审核 */
        <>
          <div className="px-4 pt-2 pb-1.5 text-[11px] text-amber-700 leading-snug border-b border-gray-100">
            ⏳ 该模块正在审核中
            <div className="text-gray-400 mt-0.5">期间不能编辑 / 删除 / 改与公共模块的关系。</div>
          </div>
          <button
            onClick={onViewContributors}
            className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2.5"
          >
            <span className="text-base">👥</span>
            查看模块详情
          </button>
          <div className="border-t border-gray-100 my-1" />
          <button
            onClick={onCancelSubmit}
            className="w-full text-left px-4 py-2.5 text-sm text-red-500 hover:bg-red-50 flex items-center gap-2.5"
          >
            <span className="text-base">↩</span>
            取消审核（押金退还）
          </button>
        </>
      ) : (
        <>
          <button
            onClick={onViewContributors}
            className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2.5"
          >
            <span className="text-base">👥</span>
            查看模块详情
          </button>
          <button
            onClick={locked ? undefined : onRequestIteration}
            disabled={locked}
            className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          >
            <span className="text-base">🔀</span>
            申请迭代
          </button>
          {locked && (
            <div className="px-4 pb-2 -mt-0.5 text-[11px] text-gray-400 leading-snug">
              需先购买解锁模块内容
            </div>
          )}
        </>
      )}
    </div>
  );
}
