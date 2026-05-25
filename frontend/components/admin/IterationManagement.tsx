"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  listIterations, reviewIteration, deleteIteration, batchDeleteIterations,
  rescoreIteration, IterationRequest,
} from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import AIReviewCard from "@/components/admin/AIReviewCard";

const ModuleEditor = dynamic(() => import("@/components/editor/ModuleEditor"), { ssr: false });

// 上次浏览迭代管理时已存在的申请 ID 集，用于标记本次「新到」的记录
const SEEN_KEY = "kp_iteration_seen_ids";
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

/** 一条申请的押金状态文案。 */
function depositText(it: IterationRequest, t: TFn): string {
  if (!it.deposit_paid) return t("sub.dep.none");
  const amt = it.deposit_paid.toFixed(2);
  if (it.status === "pending") return t("sub.dep.frozen", { amt });
  return it.deposit_refunded ? t("sub.dep.refunded", { amt }) : t("sub.dep.forfeited", { amt });
}

/** 表格行的右键菜单：查看 / 审核 与 删除。 */
function RowMenu({
  x, y, it, onClose, onReview, onDelete,
}: {
  x: number; y: number; it: IterationRequest;
  onClose: () => void; onReview: () => void; onDelete: () => void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  const pending = it.status === "pending";

  // 贴边时回收到视口内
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
        {pending ? t("iter.menu.review") : t("sub.menu.view")}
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

/** 迭代管理：管理员查看用户提交的模块迭代申请，并选择通过 / 驳回。 */
export default function IterationManagement() {
  const t = useT();
  const [items, setItems] = useState<IterationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<IterationRequest | null>(null); // 当前查看/审核的申请
  const [busy, setBusy] = useState(false);
  const [scoring, setScoring] = useState<{ done: number; total: number } | null>(null);

  // 驳回子表单状态
  const [rejecting, setRejecting] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  const [rejectRefund, setRejectRefund] = useState(true);

  // 批量选择 / 右键菜单 / 新到记录高亮
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ x: number; y: number; it: IterationRequest } | null>(null);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const initRef = useRef(false); // 「新到」标记只在首次加载时计算一次

  // 批量删除模式：默认关闭，由表头左上角 ⋯ 菜单唤出
  const [batchMode, setBatchMode] = useState(false);
  const [headerMenu, setHeaderMenu] = useState(false); // ⋯ 下拉菜单是否展开
  const headerMenuRef = useRef<HTMLDivElement>(null);

  const refreshPending = useGraphStore((s) => s.refreshPendingIterations);

  // 拉取列表。loading 初值即为 true，故首屏不必再同步置位；
  // 操作后的重载直接原地刷新，避免整块「加载中…」闪烁。
  function load() {
    listIterations()
      .then((r) => {
        setItems(r.data);
        if (!initRef.current) {
          initRef.current = true;
          // 与上次浏览时记录的 ID 集对比，标出本次新到的申请
          let seen: Set<string> | null = null;
          try {
            const raw = localStorage.getItem(SEEN_KEY);
            if (raw) seen = new Set<string>(JSON.parse(raw));
          } catch {
            /* 解析失败按「无历史」处理 */
          }
          if (seen) {
            const s = seen;
            setNewIds(new Set(r.data.filter((i) => !s.has(i.id)).map((i) => i.id)));
          }
          // 把当前所有 ID 作为下次浏览的基线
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

  // ⋯ 下拉菜单：点击别处时收起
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

  function openReview(it: IterationRequest) {
    setActive(it);
    setRejecting(false);
    setRejectNote("");
    setRejectRefund(true);
    // 查看过的记录立即取消「新」高亮
    setNewIds((prev) => {
      if (!prev.has(it.id)) return prev;
      const n = new Set(prev);
      n.delete(it.id);
      return n;
    });
  }

  /** 手动触发 / 重新 AI 评分：更新弹窗与列表里的该条记录。抛错交给卡片显示。 */
  async function doRescore() {
    if (!active) return;
    const r = await rescoreIteration(active.id);
    setActive(r.data);
    setItems((prev) => prev.map((it) => (it.id === r.data.id ? r.data : it)));
  }

  async function approve() {
    if (!active) return;
    setBusy(true);
    try {
      await reviewIteration(active.id, "approve");
      setActive(null);
      load();
      refreshPending();
    } catch (e) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      alert(detail || t("auth.error.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function confirmReject() {
    if (!active) return;
    setBusy(true);
    try {
      await reviewIteration(active.id, "reject", {
        review_note: rejectNote.trim() || undefined,
        refund_deposit: rejectRefund,
      });
      setActive(null);
      load();
      refreshPending();
    } catch (e) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      alert(detail || t("auth.error.generic"));
    } finally {
      setBusy(false);
    }
  }

  /** 退出批量删除模式：关闭模式、清空选择与菜单。 */
  function exitBatch() {
    setBatchMode(false);
    setHeaderMenu(false);
    setSelected(new Set());
  }

  /** 删除一条或多条记录（带确认）。 */
  async function doDelete(ids: string[]) {
    if (ids.length === 0) return;
    if (!window.confirm(t("iter.deleteConfirm", { n: ids.length }))) return;
    setBusy(true);
    try {
      if (ids.length === 1) await deleteIteration(ids[0]);
      else await batchDeleteIterations(ids);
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

  /** 手动批量 AI 评审：对所有「待审核且尚未评分」的迭代申请逐条打分。可控、可重复点。 */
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
        const r = await rescoreIteration(targets[i].id);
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

  // 可删除（非待审核）的记录，用于全选与批量删除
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
        <h2 className="text-lg font-semibold text-ink">{t("admin.nav.iterations")}</h2>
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
        {t("iter.adminDesc1", { total: items.length, pending: pendingCount })}
        {newCount > 0 && <span className="text-red-600 dark:text-red-400 font-medium">{t("sub.descNew", { n: newCount })}</span>}
        {t("iter.adminDesc2")}
      </p>

      {/* 批量删除工具栏：进入批量模式后常驻 */}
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
          <button
            onClick={exitBatch}
            className="ml-auto text-xs text-muted hover:text-ink"
          >
            {t("sub.exitBatch")}
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-paper rounded-xl border border-rule shadow-soft px-6 py-12 text-center text-sm text-muted">
          {t("iter.empty")}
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
                    className={`border-b border-rule/60 last:border-0 transition-colors ${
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
                    <td className="px-4 py-3 text-muted">{it.user_email}</td>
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
          {t("iter.tip")}
        </p>
      )}

      {/* 行右键菜单 */}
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

      {/* 审核 / 查看详情弹窗 */}
      {active && (
        <div
          className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/30 dark:bg-black/50"
          onClick={(e) => { if (e.target === e.currentTarget && !busy) setActive(null); }}
        >
          <div className="bg-paper border border-rule rounded-xl shadow-soft w-[720px] max-w-[94vw] max-h-[88vh] flex flex-col">
            {/* 头部 */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-rule flex-shrink-0">
              <div className="min-w-0">
                <span className="font-semibold text-ink">{t("iter.reviewTitle")}</span>
                <span className="text-sm text-muted ml-2">{active.module_title}</span>
              </div>
              <button onClick={() => setActive(null)} className="text-muted hover:text-ink text-sm shrink-0">
                ✕
              </button>
            </div>

            <div className="px-5 py-4 overflow-y-auto flex-1 flex flex-col gap-4">
              {/* 元信息 */}
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted">
                <span>{t("iter.metaApplicant")}<span className="text-ink">{active.user_email}</span></span>
                <span>{t("iter.metaSubmitTime")}{fmt(active.created_at)}</span>
                <span>
                  {t("iter.metaStatus")}
                  <span className={`ml-1 px-1.5 py-0.5 rounded-full ${(STATUS[active.status] ?? STATUS.pending).cls}`}>
                    {t((STATUS[active.status] ?? STATUS.pending).labelKey)}
                  </span>
                </span>
                <span>{t("iter.metaDeposit")}<span className="text-ink">{depositText(active, t)}</span></span>
                {active.status !== "pending" && (
                  <span>{t("iter.metaReviewTime")}{fmt(active.reviewed_at)}</span>
                )}
                {active.status === "approved" && (
                  <span>{t("iter.metaReward")}<span className="text-amber-600 dark:text-amber-400 font-medium">¥{active.reward_paid.toFixed(2)}</span></span>
                )}
              </div>

              {active.review_note && (
                <div className="text-xs bg-paper-2 border border-rule rounded-lg px-3 py-2 text-muted">
                  {t("iter.reviewNote", { note: active.review_note })}
                </div>
              )}

              {/* AI 评审（仅供参考，不影响押金/奖励） */}
              <AIReviewCard score={active.ai_score} review={active.ai_review} onRescore={doRescore} />

              {/* 迭代介绍 */}
              <div>
                <div className="text-sm font-medium text-ink mb-1">{t("iter.introLabel")}</div>
                <div className="text-sm text-muted whitespace-pre-wrap border border-rule rounded-lg px-3 py-2 bg-paper-2">
                  {active.intro}
                </div>
              </div>

              {/* 完整内容 */}
              <div>
                <div className="text-sm font-medium text-ink mb-1">{t("iter.fullContent")}</div>
                <div className="border border-rule rounded-lg overflow-hidden h-[320px]">
                  <ModuleEditor key={active.id} content={active.content} readOnly />
                </div>
              </div>

              {/* 驳回子表单 */}
              {rejecting && (
                <div className="border border-rule rounded-lg p-3 bg-paper-2 flex flex-col gap-3">
                  <div className="text-sm font-medium text-ink">{t("iter.rejectThis")}</div>
                  <div>
                    <label className="text-xs text-muted block mb-1">{t("iter.rejectNoteLabel")}</label>
                    <textarea
                      value={rejectNote}
                      onChange={(e) => setRejectNote(e.target.value)}
                      rows={2}
                      placeholder={t("iter.rejectNotePlaceholder")}
                      className="w-full border border-rule rounded-lg px-3 py-2 text-sm bg-paper text-ink placeholder-muted focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft resize-y"
                    />
                  </div>
                  {active.deposit_paid > 0 && (
                    <div>
                      <label className="text-xs text-muted block mb-1">{t("iter.depositHandling")}</label>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setRejectRefund(true)}
                          className={`flex-1 rounded-lg py-1.5 text-sm font-medium border transition-colors ${
                            rejectRefund
                              ? "bg-accent text-accent-fg border-accent"
                              : "bg-paper text-muted border-rule hover:bg-paper-2"
                          }`}
                        >
                          {t("iter.refundDeposit", { amt: active.deposit_paid.toFixed(2) })}
                        </button>
                        <button
                          onClick={() => setRejectRefund(false)}
                          className={`flex-1 rounded-lg py-1.5 text-sm font-medium border transition-colors ${
                            !rejectRefund
                              ? "bg-red-500 text-white border-red-500"
                              : "bg-paper text-muted border-rule hover:bg-paper-2"
                          }`}
                        >
                          {t("iter.forfeitDeposit", { amt: active.deposit_paid.toFixed(2) })}
                        </button>
                      </div>
                      <p className="text-[11px] text-muted mt-1">
                        {rejectRefund ? t("iter.refundHint") : t("iter.forfeitHint")}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 底部操作 */}
            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-rule flex-shrink-0">
              {active.status !== "pending" ? (
                <button
                  onClick={() => setActive(null)}
                  className="px-4 py-2 text-sm text-muted hover:text-ink"
                >
                  {t("common.close")}
                </button>
              ) : rejecting ? (
                <>
                  <button
                    onClick={() => setRejecting(false)}
                    disabled={busy}
                    className="px-4 py-2 text-sm text-muted hover:text-ink disabled:opacity-50"
                  >
                    {t("iter.back")}
                  </button>
                  <button
                    onClick={confirmReject}
                    disabled={busy}
                    className="bg-red-500 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-red-600 disabled:opacity-50"
                  >
                    {busy ? t("common.processing") : t("iter.confirmReject")}
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setRejecting(true)}
                    disabled={busy}
                    className="px-4 py-2 text-sm rounded-lg border border-rule text-muted hover:bg-paper-2 hover:text-ink disabled:opacity-50"
                  >
                    {t("iter.reject")}
                  </button>
                  <button
                    onClick={approve}
                    disabled={busy}
                    className="bg-green-600 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-green-700 disabled:opacity-50"
                  >
                    {busy ? t("common.processing") : t("iter.approveUpdate")}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
