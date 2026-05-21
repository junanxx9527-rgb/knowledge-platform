"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  getMe, listModules, listEdges, getSubmitReviewView, reviewSubmit,
  Module, Edge, SubmitReviewView,
} from "@/lib/api";
import { useGraphStore } from "@/lib/store";

const SubmitReviewGraph = dynamic(
  () => import("@/components/admin/SubmitReviewGraph"),
  { ssr: false },
);
const ModuleEditor = dynamic(() => import("@/components/editor/ModuleEditor"), { ssr: false });

function errMsg(e: unknown): string {
  if (typeof e === "object" && e && "response" in e) {
    const r = (e as { response?: { data?: { detail?: string } } }).response;
    if (r?.data?.detail) return r.data.detail;
  }
  return "操作失败，请重试";
}

function fmt(t: string | null): string {
  return t ? new Date(t).toLocaleString() : "—";
}

export default function SubmitReviewPage() {
  const router = useRouter();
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
        setError(errMsg(e));
        setReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, [router, setCurrentUser, params.id]);

  async function doApprove() {
    if (!view) return;
    if (!confirm(`通过申请并把模块「${view.request.module_title}」发布为公共模块？`)) return;
    setBusy(true);
    try {
      await reviewSubmit(view.request.id, "approve");
      refreshPendingSubmits();
      router.push("/admin?section=submits");
    } catch (e) {
      alert(errMsg(e));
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
      alert(errMsg(e));
      setBusy(false);
    }
  }

  if (!ready) {
    return <div className="flex h-screen items-center justify-center text-gray-400">加载中…</div>;
  }
  if (error || !view) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 text-gray-500">
        <div>{error || "申请不存在"}</div>
        <button onClick={() => router.push("/admin?section=submits")} className="text-sm text-blue-500 hover:text-blue-700">
          ← 返回管理后台
        </button>
      </div>
    );
  }

  const req = view.request;
  const pending = req.status === "pending";
  const STATUS_CLS: Record<string, string> = {
    pending:  "bg-amber-100 text-amber-700",
    approved: "bg-green-100 text-green-700",
    rejected: "bg-gray-200 text-gray-600",
  };
  const STATUS_LABEL: Record<string, string> = {
    pending: "待审核", approved: "已通过", rejected: "已驳回",
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-gray-50">
      {/* 顶栏 */}
      <div className="bg-white border-b border-gray-200 px-6 py-3 flex items-center gap-4 flex-shrink-0">
        <button onClick={() => router.push("/admin?section=submits")} className="text-sm text-gray-500 hover:text-gray-700">
          ← 返回模块管理
        </button>
        <span className="font-semibold text-gray-800">审核模块发布申请</span>
        <span className={`px-2 py-0.5 rounded text-xs font-medium ${STATUS_CLS[req.status]}`}>
          {STATUS_LABEL[req.status]}
        </span>
        <span className="text-sm text-gray-400">{req.module_title}</span>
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
          <div className="absolute top-3 left-3 bg-white/95 border border-gray-200 rounded-lg shadow-sm px-3 py-2 text-xs text-gray-600 leading-relaxed pointer-events-none">
            琥珀闪烁节点是待审模块。
            <br />
            它与已有公共模块的私有连线已叠加在图谱上。
            <br />
            <span className="text-gray-400">双击或点右上「查看模块内容」可查看正文。</span>
          </div>
        </div>

        <aside className="w-[360px] border-l border-gray-200 bg-white flex flex-col flex-shrink-0">
          {/* 申请元信息 */}
          <div className="px-5 py-4 border-b border-gray-100 flex flex-col gap-2 text-xs">
            <div className="text-sm font-semibold text-gray-800">{req.module_title}</div>
            <div className="text-gray-500">
              申请人：<span className="text-gray-700">{req.user_nickname || req.user_email}</span>
              <span className="text-gray-400 ml-1">({req.user_email})</span>
            </div>
            <div className="text-gray-500">提交时间：{fmt(req.created_at)}</div>
            {req.reviewed_at && <div className="text-gray-500">处理时间：{fmt(req.reviewed_at)}</div>}
            <div className="text-gray-500">
              押金：
              {req.deposit_paid
                ? `¥${req.deposit_paid.toFixed(2)}（${
                    req.status === "pending"
                      ? "已冻结"
                      : req.deposit_refunded ? "已退还" : "已没收"
                  }）`
                : "无押金"}
            </div>
            {req.status === "approved" && req.reward_paid > 0 && (
              <div className="text-amber-600">已发放发布奖励 ¥{req.reward_paid.toFixed(2)}</div>
            )}
            {req.review_note && (
              <div className="bg-gray-50 border border-gray-200 rounded p-2 text-gray-600">
                审核备注：{req.review_note}
              </div>
            )}
            <button
              onClick={() => setShowContent(true)}
              className="mt-1 text-xs text-blue-500 hover:text-blue-700 self-start"
            >
              查看模块内容 ▸
            </button>
          </div>

          {/* 审核操作 */}
          <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
            {!pending ? (
              <div className="text-xs text-gray-400 leading-relaxed">
                该申请已处理，仅供回顾查看。
              </div>
            ) : rejecting ? (
              <>
                <div className="text-sm font-medium text-gray-700">驳回这条申请</div>
                <div>
                  <label className="text-xs text-gray-500 block mb-1">驳回理由（可选，将展示给申请人）</label>
                  <textarea
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    rows={3}
                    placeholder="例如：内容过于简略 / 与已有模块重复 / 描述含错误信息…"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-400 resize-y"
                  />
                </div>
                {req.deposit_paid > 0 && (
                  <div>
                    <label className="text-xs text-gray-500 block mb-1">押金处理</label>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setRejectRefund(true)}
                        className={`flex-1 rounded-lg py-1.5 text-sm font-medium border transition-colors ${
                          rejectRefund
                            ? "bg-blue-500 text-white border-blue-500"
                            : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
                        }`}
                      >
                        退还押金 ¥{req.deposit_paid.toFixed(2)}
                      </button>
                      <button
                        onClick={() => setRejectRefund(false)}
                        className={`flex-1 rounded-lg py-1.5 text-sm font-medium border transition-colors ${
                          !rejectRefund
                            ? "bg-red-500 text-white border-red-500"
                            : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
                        }`}
                      >
                        没收押金 ¥{req.deposit_paid.toFixed(2)}
                      </button>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-1">
                      {rejectRefund
                        ? "善意但质量不足的提交，建议退还押金。"
                        : "恶意 / 刷量提交，可没收押金作为惩罚。"}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <div className="text-xs text-gray-500 leading-relaxed">
                确认通过后：模块将变为<strong>公共模块</strong>对所有用户可见，
                按「奖励管理」的发布奖励金额计入申请人钱包，押金退还。
                <br /><br />
                建议先在图谱中观察待审模块的位置、双击查看内容，再做决定。
              </div>
            )}
          </div>

          {/* 底部操作 */}
          {pending && (
            <div className="border-t border-gray-100 px-5 py-3 flex gap-2">
              {rejecting ? (
                <>
                  <button
                    onClick={() => setRejecting(false)}
                    disabled={busy}
                    className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 disabled:opacity-50"
                  >
                    返回
                  </button>
                  <button
                    onClick={doReject}
                    disabled={busy}
                    className="ml-auto bg-red-500 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-red-600 disabled:opacity-50"
                  >
                    {busy ? "处理中…" : "确认驳回"}
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setRejecting(true)}
                    disabled={busy}
                    className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                  >
                    驳回
                  </button>
                  <button
                    onClick={doApprove}
                    disabled={busy}
                    className="ml-auto bg-green-600 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-green-700 disabled:opacity-50"
                  >
                    {busy ? "处理中…" : "通过并发布"}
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
          className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/30"
          onClick={(e) => { if (e.target === e.currentTarget) setShowContent(false); }}
        >
          <div className="bg-white border border-gray-200 rounded-xl shadow-xl w-[760px] max-w-[94vw] max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 flex-shrink-0">
              <div className="min-w-0">
                <span className="font-semibold text-gray-800">模块内容（提交时快照）</span>
                <span className="text-sm text-gray-400 ml-2">{req.module_title}</span>
              </div>
              <button onClick={() => setShowContent(false)} className="text-gray-400 hover:text-gray-600 text-sm">
                ✕
              </button>
            </div>
            <div className="px-5 py-4 overflow-y-auto flex-1">
              <div className="border border-gray-200 rounded-lg overflow-hidden h-[480px]">
                <ModuleEditor key={req.id} content={req.content_snapshot} readOnly />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
