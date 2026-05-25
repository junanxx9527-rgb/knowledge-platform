"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  listSubmits, adminDeleteSubmit, batchDeleteSubmits, rescoreSubmit, SubmitRequest,
} from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";

const SEEN_KEY = "kp_submit_seen_ids";
type TFn = (key: string, vars?: Record<string, string | number>) => string;

const STATUS: Record<string, { labelKey: string; cls: string }> = {
  pending:  { labelKey: "app.status.pending",  cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  approved: { labelKey: "app.status.approved", cls: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300" },
  rejected: { labelKey: "app.status.rejected", cls: "bg-paper-2 text-muted border border-rule" },
};

function fmt(t: string | null): string {
  return t ? new Date(t).toLocaleString() : "—";
}

/** AI 分数的语义色：高分绿 / 中分琥珀 / 低分红。 */
function aiScoreCls(s: number): string {
  if (s >= 75) return "text-green-600 dark:text-green-400";
  if (s >= 50) return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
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
      className="fixed z-[1200] bg-paper border border-rule rounded-xl shadow-soft py-1 min-w-[168px] select-none"
      style={{ left: pos.x, top: pos.y }}
    >
      <button
        onClick={onReview}
        className="w-full text-left px-4 py-2 text-sm text-ink hover:bg-paper-2 flex items-center"
      >
        {pending ? t("sub.menu.review") : t("sub.menu.view")}
      </button>
      <div className="border-t border-rule my-1" />
      <button
        onClick={pending ? undefined : onDelete}
        disabled={pending}
        className="w-full text-left px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
      >
        {t("sub.menu.delete")}
      </button>
      {pending && (
        <div className="px-4 pb-1.5 -mt-0.5 text-[11px] text-muted leading-snug">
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
  const [scoring, setScoring] = useState<{ done: number; total: number } | null>(null);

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

  /** 手动批量 AI 评审：对所有「待审核且尚未评分」的申请逐条打分。可控、可重复点。 */
  async function scorePending() {
    const targets = items.filter(
      (i) => i.status === "pending" && !(typeof i.ai_score === "number" && Number.isFinite(i.ai_score)),
    );
    if (targets.length === 0) {
      alert(t("airev.batch.none"));
      return;
    }
    setScoring({ done: 0, total: targets.length });
    let failed = 0;
    let lastErr = "";
    for (let i = 0; i < targets.length; i++) {
      try {
        const r = await rescoreSubmit(targets[i].id);
        setItems((prev) => prev.map((it) => (it.id === r.data.id ? r.data : it)));
      } catch (e) {
        failed++;
        lastErr = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "";
      }
      setScoring({ done: i + 1, total: targets.length });
    }
    setScoring(null);
    if (failed > 0) alert(t("airev.batch.failed", { n: failed }) + (lastErr ? `\n${lastErr}` : ""));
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
    return <div className="text-muted text-sm px-6 py-8">{t("common.loading")}</div>;
  }

  const pendingCount = items.filter((i) => i.status === "pending").length;
  const newCount = items.filter((i) => newIds.has(i.id)).length;

  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <div className="flex items-start justify-between gap-3 mb-1">
        <h2 className="text-lg font-semibold text-ink">{t("admin.nav.submits")}</h2>
        <button
          onClick={scorePending}
          disabled={scoring !== null}
          title={t("airev.batch.hint")}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-accent text-accent-fg px-4 py-1.5 text-sm font-medium shadow-soft hover:opacity-90 disabled:opacity-50"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
            <path d="M12 2l1.6 4.6L18 8.2l-4.4 1.6L12 14.4l-1.6-4.6L6 8.2l4.4-1.6L12 2zm6 9l.9 2.5L21.4 14.4l-2.5.9L18 17.8l-.9-2.5-2.5-.9 2.5-.9L18 11z" />
          </svg>
          {scoring ? t("airev.batch.scoring", { done: scoring.done, total: scoring.total }) : t("airev.batch.btn")}
        </button>
      </div>
      <p className="text-sm text-muted mb-6">
        {t("sub.desc1", { total: items.length, pending: pendingCount })}
        {newCount > 0 && <span className="text-red-600 dark:text-red-400 font-medium">{t("sub.descNew", { n: newCount })}</span>}
        {t("sub.desc2")}
      </p>

      {batchMode && (
        <div className="flex items-center gap-3 mb-3 bg-accent-soft border border-rule rounded-lg px-4 py-2.5">
          <span className="text-sm text-accent">
            {t("sub.batchMode", { n: selected.size })}
          </span>
          <button
            onClick={() => doDelete([...selected])}
            disabled={busy || selected.size === 0}
            className="px-3 py-1 rounded-lg bg-red-500 text-white text-xs font-medium hover:bg-red-600 disabled:opacity-50"
          >
            {busy ? t("sub.deleting") : t("sub.deleteSelected")}
          </button>
          <button onClick={exitBatch} className="ml-auto text-xs text-muted hover:text-ink">
            {t("sub.exitBatch")}
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-paper rounded-xl border border-rule shadow-soft px-6 py-12 text-center text-sm text-muted">
          {t("sub.empty")}
        </div>
      ) : (
        <div className="bg-paper rounded-xl border border-rule overflow-hidden shadow-soft">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-paper-2 border-b border-rule">
                <th className="w-12 px-2 py-3 text-center">
                  {batchMode ? (
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      disabled={deletable.length === 0}
                      title={deletable.length === 0 ? t("sub.noDeletable") : t("sub.selectAll")}
                      className="align-middle accent-accent cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  ) : (
                    <div ref={headerMenuRef} className="relative inline-block">
                      <button
                        onClick={() => setHeaderMenu((o) => !o)}
                        title={t("sub.batchOps")}
                        className={`w-6 h-6 flex items-center justify-center rounded-md text-muted hover:bg-paper-2 ${
                          headerMenu ? "bg-paper-2" : ""
                        }`}
                      >
                        ⋯
                      </button>
                      {headerMenu && (
                        <div className="absolute top-7 left-0 z-[60] bg-paper border border-rule rounded-lg shadow-soft py-1 min-w-[140px]">
                          <button
                            onClick={() => { setBatchMode(true); setHeaderMenu(false); }}
                            className="w-full text-left px-3 py-2 text-sm text-ink hover:bg-paper-2 flex items-center"
                          >
                            {t("sub.batchDelete")}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </th>
                <th className="text-left px-5 py-3 font-medium text-muted">{t("sub.col.module")}</th>
                <th className="text-left px-4 py-3 font-medium text-muted">{t("sub.col.applicant")}</th>
                <th className="text-center px-4 py-3 font-medium text-muted">{t("sub.col.status")}</th>
                <th className="text-center px-4 py-3 font-medium text-muted">{t("sub.col.aiScore")}</th>
                <th className="text-left px-4 py-3 font-medium text-muted">{t("sub.col.deposit")}</th>
                <th className="text-left px-4 py-3 font-medium text-muted">{t("sub.col.time")}</th>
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
                    className={`border-b border-rule last:border-0 transition-colors ${
                      batchMode && pending ? "cursor-default" : "cursor-pointer"
                    } ${
                      selected.has(it.id)
                        ? "bg-accent-soft"
                        : isNew
                        ? "bg-red-50 hover:bg-red-100 dark:bg-red-500/10 dark:hover:bg-red-500/20"
                        : "hover:bg-paper-2"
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
                          className="align-middle accent-accent cursor-pointer disabled:cursor-not-allowed disabled:opacity-30"
                        />
                      )}
                    </td>
                    <td className={`px-5 py-3 ${isNew ? "text-red-600 dark:text-red-400 font-medium" : "text-ink"}`}>
                      {it.module_title}
                    </td>
                    <td className="px-4 py-3 text-muted">{it.user_nickname || it.user_email}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${st.cls}`}>
                        {t(st.labelKey)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {typeof it.ai_score === "number" && Number.isFinite(it.ai_score) ? (
                        <span className={`tnum text-xs font-semibold ${aiScoreCls(it.ai_score)}`}>{Math.round(it.ai_score)}</span>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted text-xs">{depositText(it, t)}</td>
                    <td className="px-4 py-3 text-muted text-xs tnum">{fmt(it.created_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {items.length > 0 && (
        <p className="text-[11px] text-muted mt-2">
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
