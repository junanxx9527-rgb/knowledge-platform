"use client";
import { useEffect, useRef, useState } from "react";

interface Props {
  nodeId: string;
  nodeTitle: string;
  x: number;
  y: number;
  onClose: () => void;
  onDeleteSelf: () => void;
  onDeleteCascade: () => void;
  onAddChild: () => void;
  onRename: () => void;
}

export default function ContextMenu({
  x, y, onClose, onDeleteSelf, onDeleteCascade, onAddChild, onRename,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });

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
    </div>
  );
}
