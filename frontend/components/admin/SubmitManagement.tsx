"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  listSubmits, adminDeleteSubmit, batchDeleteSubmits, SubmitRequest,
} from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";

const SEEN_KEY = "kp_submit_seen_ids";
type TFn = (key: string, vars?: Record<string, string | number>) => string;

const STATUS: Record<string, { labelKey: string; cls: string }> = {
  pending:  { labelKey: "app.status.pending",  cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  approved: { labelKey: "app.status.approved", cls: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300" },
  rejected: { labelKey: "app.status.rejected", cls: "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300" },
};

function fmt(t: string | null): string {
  return t ? new Date(t).toLocaleString() : "—";
}

function depositText(it: SubmitRequest, t: TFn): string {
  if (!it.deposit_paid) return t("sub.dep.none");
  const amt = it.deposit_paid.toFixed(2);
  if (it.status === "pending") return t("sub.dep.frozen", { amt });
  return it.deposit_refunded ? t("sub.dep.refunded", { amt }) : t("sub.dep.forfeited", { amt });
}

function RowMenu({
  x, y, it, onClose, onReview, onDelete,
}: {
  x: number; y: number; it: SubmitRequest;
  onClose: () => void; onReview: () => void; onDelete: () => void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  const pending = it.status === "pending";

  useEffect(() => {
    if (!ref.current) return;
    const r = ref.current.getBoundingClientRect();
    setPos({
      x: Math.min(x, window.innerWidth - r.width - 8),
      y: Math.min(y, window.innerHeight - r.height - 8),
    });
  }, [x, y]);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      className="fixed z-[1200] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl py-1 min-w-[168px] select-none"
      style={{ left: pos.x, top: pos.y }}
    >
      <button
        onClick={onReview}
        className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-2.5"
      >
        <span className="text-base">{pending ? "📝" : "👁"}</span>
        {pending ? t("sub.menu.review") : t("sub.menu.view")}
      </button>
      <div className="border-t border-gray-100 dark:border-gray-700 my-1" />
      <button
        onClick={pending ? undefined : onDelete}
        disabled={pending}
        className="w-full text-left px-4 py-2 text-sm text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center gap-2.5 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
      >
        <span className="text-base">🗑</span>
        {t("sub.menu.delete")}
      </button>
      {pending && (
        <div className="px-4 pb-1.5 -mt-0.5 text-[11px] text-gray-400 dark:text-gray-500 leading-snug">
          {t("sub.menu.pendingHint")}
        </div>
      )}
    </div>
  );
}

export default function SubmitManagement() {
  const t = useT();
  const router = useRouter();
  const [items, setItems] = useState<SubmitRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ x: number; y: number; it: SubmitRequest } | null>(null);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const initRef = useRef(false);

  const [batchMode, setBatchMode] = useState(false);
  const [headerMenu, setHeaderMenu] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement>(null);

  const refreshPending = useGraphStore((s) => s.refreshPendingSubmits);

  function load() {
    listSubmits()
      .then((r) => {
        setItems(r.data);
        if (!initRef.current) {
          initRef.current = true;
          let seen: Set<string> | null = null;
          try {
            const raw = localStorage.getItem(SEEN_KEY);
            if (raw) seen = new Set<string>(JSON.parse(raw));
          } catch { /* ignore */ }
          if (seen) {
            const s = seen;
            setNewIds(new Set(r.data.filter((i) => !s.has(i.id)).map((i) => i.id)));
          }
          localStorage.setItem(SEEN_KEY, JSON.stringify(r.data.map((i) => i.id)));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    refreshPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!headerMenu) return;
    function onDown(e: MouseEvent) {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
        setHeaderMenu(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [headerMenu]);

  function openReview(it: SubmitRequest) {
    // 清掉「新到」高亮
    setNewIds((prev) => {
      if (!prev.has(it.id)) return prev;
      const n = new Set(prev);
      n.delete(it.id);
      return n;
    });
    // 跳到审核图谱页（待审：进入操作模式；已审：只读查看）
    router.push(`/admin/submit/${it.id}`);
  }

  function exitBatch() {
    setBatchMode(false);
    setHeaderMenu(false);
    setSelected(new Set());
  }

  async function doDelete(ids: string[]) {
    if (ids.length === 0) return;
    if (!window.confirm(t("sub.deleteConfirm", { n: ids.length }))) return;
    setBusy(true);
    try {
      if (ids.length === 1) await adminDeleteSubmit(ids[0]);
      else await batchDeleteSubmits(ids);
      setMenu(null);
      exitBatch();
      load();
      refreshPending();
    } catch (e) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      alert(detail || t("auth.error.generic"));
    } finally {
      setBusy(false);
    }
  }

  const deletable = items.filter((i) => i.status !== "pending");
  const allSelected = deletable.length > 0 && deletable.every((i) => selected.has(i.id));

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(deletable.map((i) => i.id)));
  }
  function toggleOne(id: string) {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  if (loading) {
    return <div className="text-gray-400 dark:text-gray-500 text-sm px-6 py-8">{t("common.loading")}</div>;
  }

  const pendingCount = items.filter((i) => i.status === "pending").length;
  const newCount = items.filter((i) => newIds.has(i.id)).length;

  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-1">{t("admin.nav.submits")}</h2>
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
        {t("sub.desc1", { total: items.length, pending: pendingCount })}
        {newCount > 0 && <span className="text-red-500 dark:text-red-400 font-medium">{t("sub.descNew", { n: newCount })}</span>}
        {t("sub.desc2")}
      </p>

      {batchMode && (
        <div className="flex items-center gap-3 mb-3 bg-blue-50 border border-blue-200 dark:bg-blue-500/10 dark:border-blue-500/30 rounded-lg px-4 py-2.5">
          <span className="text-sm text-blue-700 dark:text-blue-300">
            {t("sub.batchMode", { n: selected.size })}
          </span>
          <button
            onClick={() => doDelete([...selected])}
            disabled={busy || selected.size === 0}
            className="px-3 py-1 rounded-lg bg-red-500 text-white text-xs font-medium hover:bg-red-600 disabled:opacity-50"
          >
            {busy ? t("sub.deleting") : t("sub.deleteSelected")}
          </button>
          <button onClick={exitBatch} className="ml-auto text-xs text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
            {t("sub.exitBatch")}
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm px-6 py-12 text-center text-sm text-gray-400 dark:text-gray-500">
          {t("sub.empty")}
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 dark:bg-gray-900/40 border-b border-gray-200 dark:border-gray-700">
                <th className="w-12 px-2 py-3 text-center">
                  {batchMode ? (
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      disabled={deletable.length === 0}
                      title={deletable.length === 0 ? t("sub.noDeletable") : t("sub.selectAll")}
                      className="align-middle accent-blue-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  ) : (
                    <div ref={headerMenuRef} className="relative inline-block">
                      <button
                        onClick={() => setHeaderMenu((o) => !o)}
                        title={t("sub.batchOps")}
                        className={`w-6 h-6 flex items-center justify-center rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 ${
                          headerMenu ? "bg-gray-200 dark:bg-gray-700" : ""
                        }`}
                      >
                        ⋯
                      </button>
                      {headerMenu && (
                        <div className="absolute top-7 left-0 z-[60] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg py-1 min-w-[140px]">
                          <button
                            onClick={() => { setBatchMode(true); setHeaderMenu(false); }}
                            className="w-full text-left px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-2"
                          >
                            <span className="text-base">🗑</span>
                            {t("sub.batchDelete")}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </th>
                <th className="text-left px-5 py-3 font-medium text-gray-600 dark:text-gray-300">{t("sub.col.module")}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">{t("sub.col.applicant")}</th>
                <th className="text-center px-4 py-3 font-medium text-gray-600 dark:text-gray-300">{t("sub.col.status")}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">{t("sub.col.deposit")}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">{t("sub.col.time")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => {
                const st = STATUS[it.status] ?? STATUS.pending;
                const pending = it.status === "pending";
                const isNew = newIds.has(it.id);
                return (
                  <tr
                    key={it.id}
                    onClick={() => {
                      if (batchMode) {
                        if (!pending) toggleOne(it.id);
                      } else {
                        openReview(it);
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setMenu({ x: e.clientX, y: e.clientY, it });
                    }}
                    className={`border-b border-gray-100 dark:border-gray-700/60 last:border-0 transition-colors ${
                      batchMode && pending ? "cursor-default" : "cursor-pointer"
                    } ${
                      selected.has(it.id)
                        ? "bg-blue-50 dark:bg-blue-500/15"
                        : isNew
                        ? "bg-red-50 hover:bg-red-100 dark:bg-red-500/10 dark:hover:bg-red-500/20"
                        : "hover:bg-gray-50 dark:hover:bg-gray-700/30"
                    }`}
                  >
                    <td
                      className="w-12 px-2 py-3 text-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {batchMode && (
                        <input
                          type="checkbox"
                          checked={selected.has(it.id)}
                          disabled={pending}
                          onChange={() => toggleOne(it.id)}
                          title={pending ? t("sub.pendingNoDelete") : ""}
                          className="align-middle accent-blue-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-30"
                        />
                      )}
                    </td>
                    <td className={`px-5 py-3 ${isNew ? "text-red-600 dark:text-red-400 font-medium" : "text-gray-800 dark:text-gray-100"}`}>
                      {it.module_title}
                    </td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{it.user_nickname || it.user_email}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${st.cls}`}>
                        {t(st.labelKey)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500 dark:text-gray-400 text-xs">{depositText(it, t)}</td>
                    <td className="px-4 py-3 text-gray-500 dark:text-gray-400 text-xs">{fmt(it.created_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {items.length > 0 && (
        <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-2">
          {t("sub.tip")}
        </p>
      )}

      {menu && (
        <RowMenu
          x={menu.x}
          y={menu.y}
          it={menu.it}
          onClose={() => setMenu(null)}
          onReview={() => {
            const it = menu.it;
            setMenu(null);
            openReview(it);
          }}
          onDelete={() => {
            const id = menu.it.id;
            setMenu(null);
            doDelete([id]);
          }}
        />
      )}
    </div>
  );
}
