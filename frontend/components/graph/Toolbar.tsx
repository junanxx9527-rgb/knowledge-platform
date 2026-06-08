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
  const { addModule, removeModule, pushHistory, currentUser, adminReadOnly } = useGraphStore();
  const [title, setTitle] = useState("");
  const [moduleType, setModuleType] = useState("tool");
  const [price, setPrice] = useState("");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  // 登录用户均可见：admin 创建的是公共模块（进大图谱），user 创建的是私有模块（仅自己可见）
  if (!currentUser) return null;
  const isAdmin = currentUser.role === "admin";
  // 管理员只读模式：隐藏「新建模块」入口（普通用户不受影响，仍可建自己的私有模块）
  if (isAdmin && adminReadOnly) return null;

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
        className="bg-paper border border-rule text-ink rounded-lg shadow-soft px-4 py-2 text-sm font-medium hover:bg-paper-2"
      >
        ＋ {t("toolbar.newModule")}
      </button>

      {open && (
        <div className="bg-paper border border-rule rounded-xl shadow-soft p-4 w-64 flex flex-col gap-3">
          <div className="font-semibold text-ink">
            {t("toolbar.newModule")}
            {!isAdmin && (
              <span className="ml-2 text-[10px] font-normal text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 rounded-full px-2 py-0.5">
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
            className="border border-rule bg-paper-2 text-ink placeholder-muted rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
          />

          <div>
            <label className="text-xs text-muted mb-1 block">{t("toolbar.type")}</label>
            <select
              value={moduleType}
              onChange={(e) => setModuleType(e.target.value)}
              className="w-full border border-rule bg-paper-2 text-ink rounded-lg px-2 py-2 text-sm focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
            >
              {TYPES.map((ty) => (
                <option key={ty.value} value={ty.value}>{t(ty.labelKey)}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-muted mb-1 block">{t("toolbar.price")}</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              placeholder="0"
              className="w-full border border-rule bg-paper-2 text-ink placeholder-muted rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
            />
            {!isAdmin && (
              <p className="text-[10px] text-muted mt-1 leading-tight">
                {t("toolbar.priceHint")}
              </p>
            )}
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleCreate}
              disabled={loading || !title.trim()}
              className="flex-1 bg-accent text-accent-fg rounded-lg py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50"
            >
              {loading ? t("toolbar.creating") : t("toolbar.create")}
            </button>
            <button
              onClick={() => setOpen(false)}
              className="px-4 py-2 text-sm text-muted hover:text-ink"
            >
              {t("common.cancel")}
            </button>
          </div>

          <p className="text-xs text-muted">
            {isAdmin ? t("toolbar.hint.admin") : t("toolbar.hint.user")}
          </p>
        </div>
      )}
    </div>
  );
}
