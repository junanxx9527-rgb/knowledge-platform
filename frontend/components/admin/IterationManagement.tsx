"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { listIterations, reviewIteration, IterationRequest } from "@/lib/api";

const ModuleEditor = dynamic(() => import("@/components/editor/ModuleEditor"), { ssr: false });

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "待审核", cls: "bg-amber-100 text-amber-700" },
  approved: { label: "已通过", cls: "bg-green-100 text-green-700" },
  rejected: { label: "已驳回", cls: "bg-gray-200 text-gray-600" },
};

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

/** 一条申请的押金状态文案。 */
function depositText(it: IterationRequest): string {
  if (!it.deposit_paid) return "无押金";
  const amt = `¥${it.deposit_paid.toFixed(2)}`;
  if (it.status === "pending") return `${amt}（已冻结）`;
  return it.deposit_refunded ? `${amt}（已退还）` : `${amt}（已没收）`;
}

/** 迭代管理：管理员查看用户提交的模块迭代申请，并选择通过 / 驳回。 */
export default function IterationManagement() {
  const [items, setItems] = useState<IterationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<IterationRequest | null>(null); // 当前查看/审核的申请
  const [busy, setBusy] = useState(false);

  // 驳回子表单状态
  const [rejecting, setRejecting] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  const [rejectRefund, setRejectRefund] = useState(true);

  function load() {
    setLoading(true);
    listIterations()
      .then((r) => setItems(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  function openReview(it: IterationRequest) {
    setActive(it);
    setRejecting(false);
    setRejectNote("");
    setRejectRefund(true);
  }

  async function approve() {
    if (!active) return;
    setBusy(true);
    try {
      await reviewIteration(active.id, "approve");
      setActive(null);
      load();
    } catch (e) {
      alert(errMsg(e));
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
    } catch (e) {
      alert(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="text-gray-400 text-sm px-6 py-8">加载中…</div>;
  }

  const pendingCount = items.filter((i) => i.status === "pending").length;

  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <h2 className="text-lg font-semibold text-gray-800 mb-1">迭代管理</h2>
      <p className="text-sm text-gray-500 mb-6">
        用户提交的模块迭代申请共 {items.length} 条，其中 {pendingCount} 条待审核。
        通过后将用申请内容替换模块、退还押金并发放迭代奖励；驳回时可选择退还或没收押金。
      </p>

      {items.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-6 py-12 text-center text-sm text-gray-400">
          暂无迭代申请
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-5 py-3 font-medium text-gray-600">模块</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">申请人</th>
                <th className="text-center px-4 py-3 font-medium text-gray-600">状态</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">提交时间</th>
                <th className="text-right px-5 py-3 font-medium text-gray-600">操作</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => {
                const st = STATUS[it.status] ?? STATUS.pending;
                return (
                  <tr key={it.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                    <td className="px-5 py-3 text-gray-800">{it.module_title}</td>
                    <td className="px-4 py-3 text-gray-600">{it.user_email}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${st.cls}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{fmt(it.created_at)}</td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => openReview(it)}
                        className="px-2.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-700 hover:bg-blue-200"
                      >
                        {it.status === "pending" ? "审核" : "查看"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 审核 / 查看详情弹窗 */}
      {active && (
        <div
          className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/30"
          onClick={(e) => { if (e.target === e.currentTarget && !busy) setActive(null); }}
        >
          <div className="bg-white border border-gray-200 rounded-xl shadow-xl w-[720px] max-w-[94vw] max-h-[88vh] flex flex-col">
            {/* 头部 */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 flex-shrink-0">
              <div className="min-w-0">
                <span className="font-semibold text-gray-800">迭代申请</span>
                <span className="text-sm text-gray-400 ml-2">{active.module_title}</span>
              </div>
              <button onClick={() => setActive(null)} className="text-gray-400 hover:text-gray-600 text-sm shrink-0">
                ✕
              </button>
            </div>

            <div className="px-5 py-4 overflow-y-auto flex-1 flex flex-col gap-4">
              {/* 元信息 */}
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-500">
                <span>申请人：<span className="text-gray-700">{active.user_email}</span></span>
                <span>提交时间：{fmt(active.created_at)}</span>
                <span>
                  状态：
                  <span className={`ml-1 px-1.5 py-0.5 rounded ${(STATUS[active.status] ?? STATUS.pending).cls}`}>
                    {(STATUS[active.status] ?? STATUS.pending).label}
                  </span>
                </span>
                <span>押金：<span className="text-gray-700">{depositText(active)}</span></span>
                {active.status !== "pending" && (
                  <span>处理时间：{fmt(active.reviewed_at)}</span>
                )}
                {active.status === "approved" && (
                  <span>发放奖励：<span className="text-amber-600 font-medium">¥{active.reward_paid.toFixed(2)}</span></span>
                )}
              </div>

              {active.review_note && (
                <div className="text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-600">
                  审核备注：{active.review_note}
                </div>
              )}

              {/* 迭代介绍 */}
              <div>
                <div className="text-sm font-medium text-gray-700 mb-1">迭代介绍</div>
                <div className="text-sm text-gray-600 whitespace-pre-wrap border border-gray-200 rounded-lg px-3 py-2 bg-gray-50">
                  {active.intro}
                </div>
              </div>

              {/* 完整内容 */}
              <div>
                <div className="text-sm font-medium text-gray-700 mb-1">迭代后的完整内容</div>
                <div className="border border-gray-200 rounded-lg overflow-hidden h-[320px]">
                  <ModuleEditor key={active.id} content={active.content} readOnly />
                </div>
              </div>

              {/* 驳回子表单 */}
              {rejecting && (
                <div className="border border-gray-200 rounded-lg p-3 bg-gray-50 flex flex-col gap-3">
                  <div className="text-sm font-medium text-gray-700">驳回这条申请</div>
                  <div>
                    <label className="text-xs text-gray-500 block mb-1">驳回理由（可选，将展示给申请人）</label>
                    <textarea
                      value={rejectNote}
                      onChange={(e) => setRejectNote(e.target.value)}
                      rows={2}
                      placeholder="例如：内容与原模块差异不大 / 存在明显错误…"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-400 resize-y"
                    />
                  </div>
                  {active.deposit_paid > 0 && (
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
                          退还押金 ¥{active.deposit_paid.toFixed(2)}
                        </button>
                        <button
                          onClick={() => setRejectRefund(false)}
                          className={`flex-1 rounded-lg py-1.5 text-sm font-medium border transition-colors ${
                            !rejectRefund
                              ? "bg-red-500 text-white border-red-500"
                              : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
                          }`}
                        >
                          没收押金 ¥{active.deposit_paid.toFixed(2)}
                        </button>
                      </div>
                      <p className="text-[11px] text-gray-400 mt-1">
                        {rejectRefund
                          ? "善意但质量不足的提交，建议退还押金。"
                          : "恶意 / 刷量提交，可没收押金作为惩罚。"}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 底部操作 */}
            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-100 flex-shrink-0">
              {active.status !== "pending" ? (
                <button
                  onClick={() => setActive(null)}
                  className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
                >
                  关闭
                </button>
              ) : rejecting ? (
                <>
                  <button
                    onClick={() => setRejecting(false)}
                    disabled={busy}
                    className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 disabled:opacity-50"
                  >
                    返回
                  </button>
                  <button
                    onClick={confirmReject}
                    disabled={busy}
                    className="bg-red-500 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-red-600 disabled:opacity-50"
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
                    onClick={approve}
                    disabled={busy}
                    className="bg-green-600 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-green-700 disabled:opacity-50"
                  >
                    {busy ? "处理中…" : "通过并更新模块"}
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
