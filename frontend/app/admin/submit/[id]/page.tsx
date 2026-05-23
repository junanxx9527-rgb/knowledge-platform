"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  getMe, listModules, listEdges, getSubmitReviewView, reviewSubmit,
  Module, Edge, SubmitReviewView,
} from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";

const SubmitReviewGraph = dynamic(
  () => import("@/components/admin/SubmitReviewGraph"),
  { ssr: false },
);
const ModuleEditor = dynamic(() => import("@/components/editor/ModuleEditor"), { ssr: false });

function fmt(t: string | null): string {
  return t ? new Date(t).toLocaleString() : "—";
}

const STATUS: Record<string, { labelKey: string; cls: string }> = {
  pending:  { labelKey: "app.status.pending",  cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  approved: { labelKey: "app.status.approved", cls: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300" },
  rejected: { labelKey: "app.status.rejected", cls: "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300" },
};

export default function SubmitReviewPage() {
  const router = useRouter();
  const t = useT();
  const params = useParams<{ id: string }>();
  const setCurrentUser = useGraphStore((s) => s.setCurrentUser);
  const refreshPendingSubmits = useGraphStore((s) => s.refreshPendingSubmits);

  const [ready, setReady] = useState(false);
  const [view, setView] = useState<SubmitReviewView | null>(null);
  const [publicModules, setPublicModules] = useState<Module[]>([]);
  const [publicEdges, setPublicEdges] = useState<Edge[]>([]);
  const [error, setError] = useState("");

  // 弹窗：节点详情查看
  const [showContent, setShowContent] = useState(false);

  // 审核操作
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  const [rejectRefund, setRejectRefund] = useState(true);

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/"); return; }
    let cancelled = false;
    (async () => {
      try {
        const meR = await getMe();
        if (cancelled) return;
        setCurrentUser(meR.data);
        if (meR.data.role !== "admin") { router.push("/graph"); return; }

        const [modR, edgeR, prevR] = await Promise.all([
          listModules(), listEdges(), getSubmitReviewView(params.id),
        ]);
        if (cancelled) return;
        setPublicModules(modR.data);
        setPublicEdges(edgeR.data);
        setView(prevR.data);
        setReady(true);
      } catch (e) {
        if (cancelled) return;
        const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
        setError(detail || t("auth.error.generic"));
        setReady(true);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, setCurrentUser, params.id]);

  async function doApprove() {
    if (!view) return;
    if (!confirm(t("srev.approveConfirm", { title: view.request.module_title }))) return;
    setBusy(true);
    try {
      await reviewSubmit(view.request.id, "approve");
      refreshPendingSubmits();
      router.push("/admin?section=submits");
    } catch (e) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      alert(detail || t("auth.error.generic"));
      setBusy(false);
    }
  }

  async function doReject() {
    if (!view) return;
    setBusy(true);
    try {
      await reviewSubmit(view.request.id, "reject", {
        review_note: rejectNote.trim() || undefined,
        refund_deposit: rejectRefund,
      });
      refreshPendingSubmits();
      router.push("/admin?section=submits");
    } catch (e) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      alert(detail || t("auth.error.generic"));
      setBusy(false);
    }
  }

  if (!ready) {
    return <div className="flex h-screen items-center justify-center text-gray-400 dark:text-gray-500">{t("common.loading")}</div>;
  }
  if (error || !view) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-900">
        <div>{error || t("srev.notFound")}</div>
        <button onClick={() => router.push("/admin?section=submits")} className="text-sm text-blue-500 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300">
          {t("srev.backAdmin")}
        </button>
      </div>
    );
  }

  const req = view.request;
  const pending = req.status === "pending";
  const st = STATUS[req.status] ?? STATUS.pending;
  const depAmt = req.deposit_paid.toFixed(2);
  const depText = req.deposit_paid
    ? (req.status === "pending"
        ? t("sub.dep.frozen", { amt: depAmt })
        : req.deposit_refunded ? t("sub.dep.refunded", { amt: depAmt }) : t("sub.dep.forfeited", { amt: depAmt }))
    : t("sub.dep.none");

  return (
    <div className="h-screen w-screen flex flex-col bg-gray-50 dark:bg-gray-900">
      {/* 顶栏 */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-3 flex items-center gap-4 flex-shrink-0">
        <button onClick={() => router.push("/admin?section=submits")} className="text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
          {t("srev.backSubmits")}
        </button>
        <span className="font-semibold text-gray-800 dark:text-gray-100">{t("srev.title")}</span>
        <span className={`px-2 py-0.5 rounded text-xs font-medium ${st.cls}`}>
          {t(st.labelKey)}
        </span>
        <span className="text-sm text-gray-400 dark:text-gray-500">{req.module_title}</span>
      </div>

      {/* 主体：左侧审核图谱（叠加待审节点） + 右侧申请信息 */}
      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 min-w-0 relative">
          <SubmitReviewGraph
            publicModules={publicModules}
            publicEdges={publicEdges}
            pendingModule={view.pending_module}
            relatedEdges={view.related_edges}
            onOpenContent={() => setShowContent(true)}
          />
          <div className="absolute top-3 left-3 bg-white/95 dark:bg-gray-800/95 border border-gray-200 dark:border-gray-700 rounded-lg shadow-sm px-3 py-2 text-xs text-gray-600 dark:text-gray-300 leading-relaxed pointer-events-none">
            {t("srev.hint1")}
            <br />
            {t("srev.hint2")}
            <br />
            <span className="text-gray-400 dark:text-gray-500">{t("srev.hint3")}</span>
          </div>
        </div>

        <aside className="w-[360px] border-l border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 flex flex-col flex-shrink-0">
          {/* 申请元信息 */}
          <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-700 flex flex-col gap-2 text-xs">
            <div className="text-sm font-semibold text-gray-800 dark:text-gray-100">{req.module_title}</div>
            <div className="text-gray-500 dark:text-gray-400">
              {t("iter.metaApplicant")}<span className="text-gray-700 dark:text-gray-200">{req.user_nickname || req.user_email}</span>
              <span className="text-gray-400 dark:text-gray-500 ml-1">({req.user_email})</span>
            </div>
            <div className="text-gray-500 dark:text-gray-400">{t("iter.metaSubmitTime")}{fmt(req.created_at)}</div>
            {req.reviewed_at && <div className="text-gray-500 dark:text-gray-400">{t("iter.metaReviewTime")}{fmt(req.reviewed_at)}</div>}
            <div className="text-gray-500 dark:text-gray-400">
              {t("iter.metaDeposit")}{depText}
            </div>
            {req.status === "approved" && req.reward_paid > 0 && (
              <div className="text-amber-600 dark:text-amber-400">{t("app.pubRewardPaid", { amt: req.reward_paid.toFixed(2) })}</div>
            )}
            {req.review_note && (
              <div className="bg-gray-50 border border-gray-200 dark:bg-gray-900/40 dark:border-gray-700 rounded p-2 text-gray-600 dark:text-gray-300">
                {t("iter.reviewNote", { note: req.review_note })}
              </div>
            )}
            <button
              onClick={() => setShowContent(true)}
              className="mt-1 text-xs text-blue-500 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 self-start"
            >
              {t("srev.viewContent")}
            </button>
          </div>

          {/* 审核操作 */}
          <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
            {!pending ? (
              <div className="text-xs text-gray-400 dark:text-gray-500 leading-relaxed">
                {t("srev.processed")}
              </div>
            ) : rejecting ? (
              <>
                <div className="text-sm font-medium text-gray-700 dark:text-gray-200">{t("iter.rejectThis")}</div>
                <div>
                  <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">{t("iter.rejectNoteLabel")}</label>
                  <textarea
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    rows={3}
                    placeholder={t("srev.rejectPlaceholder")}
                    className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-400 resize-y"
                  />
                </div>
                {req.deposit_paid > 0 && (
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
                        {t("iter.refundDeposit", { amt: req.deposit_paid.toFixed(2) })}
                      </button>
                      <button
                        onClick={() => setRejectRefund(false)}
                        className={`flex-1 rounded-lg py-1.5 text-sm font-medium border transition-colors ${
                          !rejectRefund
                            ? "bg-red-500 text-white border-red-500"
                            : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-700"
                        }`}
                      >
                        {t("iter.forfeitDeposit", { amt: req.deposit_paid.toFixed(2) })}
                      </button>
                    </div>
                    <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1">
                      {rejectRefund ? t("iter.refundHint") : t("iter.forfeitHint")}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <div className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                {t("srev.approveInfo1")}
                <br /><br />
                {t("srev.approveInfo2")}
              </div>
            )}
          </div>

          {/* 底部操作 */}
          {pending && (
            <div className="border-t border-gray-100 dark:border-gray-700 px-5 py-3 flex gap-2">
              {rejecting ? (
                <>
                  <button
                    onClick={() => setRejecting(false)}
                    disabled={busy}
                    className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 dark:text-gray-300 dark:hover:text-gray-100 disabled:opacity-50"
                  >
                    {t("iter.back")}
                  </button>
                  <button
                    onClick={doReject}
                    disabled={busy}
                    className="ml-auto bg-red-500 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-red-600 disabled:opacity-50"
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
                    onClick={doApprove}
                    disabled={busy}
                    className="ml-auto bg-green-600 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-green-700 disabled:opacity-50"
                  >
                    {busy ? t("common.processing") : t("srev.approvePublish")}
                  </button>
                </>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* 模块内容查看弹窗 */}
      {showContent && (
        <div
          className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/30 dark:bg-black/50"
          onClick={(e) => { if (e.target === e.currentTarget) setShowContent(false); }}
        >
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl w-[760px] max-w-[94vw] max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 dark:border-gray-700 flex-shrink-0">
              <div className="min-w-0">
                <span className="font-semibold text-gray-800 dark:text-gray-100">{t("srev.contentSnapshot")}</span>
                <span className="text-sm text-gray-400 dark:text-gray-500 ml-2">{req.module_title}</span>
              </div>
              <button onClick={() => setShowContent(false)} className="text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 text-sm">
                ✕
              </button>
            </div>
            <div className="px-5 py-4 overflow-y-auto flex-1">
              <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden h-[480px]">
                <ModuleEditor key={req.id} content={req.content_snapshot} readOnly />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
