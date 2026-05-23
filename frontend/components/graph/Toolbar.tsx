"use client";
import { useState } from "react";
import { createModule, deleteModule } from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { viewportCenterFlowPos } from "@/lib/rfRef";
import { useT } from "@/lib/i18n";

const TYPES = [
  { value: "tool", labelKey: "module.type.tool" },
  { value: "skill", labelKey: "module.type.skill" },
  { value: "principle", labelKey: "module.type.principle" },
];

export default function Toolbar() {
  const t = useT();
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
        className="bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 text-gray-800 dark:text-gray-100 rounded-lg px-4 py-2 text-sm font-medium shadow hover:bg-gray-50 dark:hover:bg-gray-700"
      >
        ＋ {t("toolbar.newModule")}
      </button>

      {open && (
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg p-4 w-64 flex flex-col gap-3">
          <div className="font-semibold text-gray-700 dark:text-gray-100">
            {t("toolbar.newModule")}
            {!isAdmin && (
              <span className="ml-2 text-[10px] font-normal text-emerald-600 bg-emerald-50 border border-emerald-200 dark:text-emerald-400 dark:bg-emerald-500/15 dark:border-emerald-500/30 rounded px-1.5 py-0.5">
                {t("toolbar.private")}
              </span>
            )}
          </div>

          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            placeholder={t("toolbar.titlePlaceholder")}
            className="border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
          />

          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 mb-1 block">{t("toolbar.type")}</label>
            <select
              value={moduleType}
              onChange={(e) => setModuleType(e.target.value)}
              className="w-full border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 rounded-lg px-2 py-2 text-sm"
            >
              {TYPES.map((ty) => (
                <option key={ty.value} value={ty.value}>{t(ty.labelKey)}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 mb-1 block">{t("toolbar.price")}</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              placeholder="0"
              className="w-full border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
            {!isAdmin && (
              <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1 leading-tight">
                {t("toolbar.priceHint")}
              </p>
            )}
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleCreate}
              disabled={loading || !title.trim()}
              className="flex-1 bg-blue-500 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-600 disabled:opacity-50"
            >
              {loading ? t("toolbar.creating") : t("toolbar.create")}
            </button>
            <button
              onClick={() => setOpen(false)}
              className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 dark:text-gray-300 dark:hover:text-gray-100"
            >
              {t("common.cancel")}
            </button>
          </div>

          <p className="text-xs text-gray-400 dark:text-gray-500">
            {isAdmin ? t("toolbar.hint.admin") : t("toolbar.hint.user")}
          </p>
        </div>
      )}
    </div>
  );
}
