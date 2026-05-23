"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  listIterations, reviewIteration, deleteIteration, batchDeleteIterations,
  IterationRequest,
} from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";

const ModuleEditor = dynamic(() => import("@/components/editor/ModuleEditor"), { ssr: false });

// 上次浏览迭代管理时已存在的申请 ID 集，用于标记本次「新到」的记录
const SEEN_KEY = "kp_iteration_seen_ids";
type TFn = (key: string, vars?: Record<string, string | number>) => string;

const STATUS: Record<string, { labelKey: string; cls: string }> = {
  pending:  { labelKey: "app.status.pending",  cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  approved: { labelKey: "app.status.approved", cls: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300" },
  rejected: { labelKey: "app.status.rejected", cls: "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300" },
};

function fmt(t: string | null): string {
  return t ? new Date(t).toLocaleString() : "—";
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
      className="fixed z-[1200] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl py-1 min-w-[168px] select-none"
      style={{ left: pos.x, top: pos.y }}
    >
      <button
        onClick={onReview}
        className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-2.5"
      >
        <span className="text-base">{pending ? "📝" : "👁"}</span>
        {pending ? t("iter.menu.review") : t("sub.menu.view")}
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

/** 迭代管理：管理员查看用户提交的模块迭代申请，并选择通过 / 驳回。 */
export default function IterationManagement() {
  const t = useT();
  const [items, setItems] = useState<IterationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<IterationRequest | null>(null); // 当前查看/审核的申请
  const [busy, setBusy] = useState(false);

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
    return <div className="text-gray-400 dark:text-gray-500 text-sm px-6 py-8">{t("common.loading")}</div>;
  }

  const pendingCount = items.filter((i) => i.status === "pending").length;
  const newCount = items.filter((i) => newIds.has(i.id)).length;

  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-1">{t("admin.nav.iterations")}</h2>
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
        {t("iter.adminDesc1", { total: items.length, pending: pendingCount })}
        {newCount > 0 && <span className="text-red-500 dark:text-red-400 font-medium">{t("sub.descNew", { n: newCount })}</span>}
        {t("iter.adminDesc2")}
      </p>

      {/* 批量删除工具栏：进入批量模式后常驻 */}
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
          <button
            onClick={exitBatch}
            className="ml-auto text-xs text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
          >
            {t("sub.exitBatch")}
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm px-6 py-12 text-center text-sm text-gray-400 dark:text-gray-500">
          {t("iter.empty")}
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
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{it.user_email}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${st.cls}`}>
                        {t(st.labelKey)}
                      </span>
                    </td>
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
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl w-[720px] max-w-[94vw] max-h-[88vh] flex flex-col">
            {/* 头部 */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 dark:border-gray-700 flex-shrink-0">
              <div className="min-w-0">
                <span className="font-semibold text-gray-800 dark:text-gray-100">{t("iter.reviewTitle")}</span>
                <span className="text-sm text-gray-400 dark:text-gray-500 ml-2">{active.module_title}</span>
              </div>
              <button onClick={() => setActive(null)} className="text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 text-sm shrink-0">
                ✕
              </button>
            </div>

            <div className="px-5 py-4 overflow-y-auto flex-1 flex flex-col gap-4">
              {/* 元信息 */}
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
                <span>{t("iter.metaApplicant")}<span className="text-gray-700 dark:text-gray-200">{active.user_email}</span></span>
                <span>{t("iter.metaSubmitTime")}{fmt(active.created_at)}</span>
                <span>
                  {t("iter.metaStatus")}
                  <span className={`ml-1 px-1.5 py-0.5 rounded ${(STATUS[active.status] ?? STATUS.pending).cls}`}>
                    {t((STATUS[active.status] ?? STATUS.pending).labelKey)}
                  </span>
                </span>
                <span>{t("iter.metaDeposit")}<span className="text-gray-700 dark:text-gray-200">{depositText(active, t)}</span></span>
                {active.status !== "pending" && (
                  <span>{t("iter.metaReviewTime")}{fmt(active.reviewed_at)}</span>
                )}
                {active.status === "approved" && (
                  <span>{t("iter.metaReward")}<span className="text-amber-600 dark:text-amber-400 font-medium">¥{active.reward_paid.toFixed(2)}</span></span>
                )}
              </div>

              {active.review_note && (
                <div className="text-xs bg-gray-50 border border-gray-200 dark:bg-gray-900/40 dark:border-gray-700 rounded-lg px-3 py-2 text-gray-600 dark:text-gray-300">
                  {t("iter.reviewNote", { note: active.review_note })}
                </div>
              )}

              {/* 迭代介绍 */}
              <div>
                <div className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-1">{t("iter.introLabel")}</div>
                <div className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-wrap border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 bg-gray-50 dark:bg-gray-900/40">
                  {active.intro}
                </div>
              </div>

              {/* 完整内容 */}
              <div>
                <div className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-1">{t("iter.fullContent")}</div>
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden h-[320px]">
                  <ModuleEditor key={active.id} content={active.content} readOnly />
                </div>
              </div>

              {/* 驳回子表单 */}
              {rejecting && (
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-3 bg-gray-50 dark:bg-gray-900/40 flex flex-col gap-3">
                  <div className="text-sm font-medium text-gray-700 dark:text-gray-200">{t("iter.rejectThis")}</div>
                  <div>
                    <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">{t("iter.rejectNoteLabel")}</label>
                    <textarea
                      value={rejectNote}
                      onChange={(e) => setRejectNote(e.target.value)}
                      rows={2}
                      placeholder={t("iter.rejectNotePlaceholder")}
                      className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-400 resize-y"
                    />
                  </div>
                  {active.deposit_paid > 0 && (
                    <div>
                      <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">{t("iter.depositHandling")}</label>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setRejectRefund(true)}
                          className={`flex-1 rounded-lg py-1.5 text-sm font-medium border transition-colors ${
                            rejectRefund
                              ? "bg-blue-500 text-white border-blue-500"
                              : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-700"
                          }`}
                        >
                          {t("iter.refundDeposit", { amt: active.deposit_paid.toFixed(2) })}
                        </button>
                        <button
                          onClick={() => setRejectRefund(false)}
                          className={`flex-1 rounded-lg py-1.5 text-sm font-medium border transition-colors ${
                            !rejectRefund
                              ? "bg-red-500 text-white border-red-500"
                              : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-700"
                          }`}
                        >
                          {t("iter.forfeitDeposit", { amt: active.deposit_paid.toFixed(2) })}
                        </button>
                      </div>
                      <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1">
                        {rejectRefund ? t("iter.refundHint") : t("iter.forfeitHint")}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 底部操作 */}
            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-100 dark:border-gray-700 flex-shrink-0">
              {active.status !== "pending" ? (
                <button
                  onClick={() => setActive(null)}
                  className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 dark:text-gray-300 dark:hover:text-gray-100"
                >
                  {t("common.close")}
                </button>
              ) : rejecting ? (
                <>
                  <button
                    onClick={() => setRejecting(false)}
                    disabled={busy}
                    className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 dark:text-gray-300 dark:hover:text-gray-100 disabled:opacity-50"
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
                    className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700 disabled:opacity-50"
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
