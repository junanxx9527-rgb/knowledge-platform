"use client";
import { useState } from "react";
import { listMyIterations, IterationRequest } from "@/lib/api";

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "待审核", cls: "bg-amber-100 text-amber-700" },
  approved: { label: "已通过", cls: "bg-green-100 text-green-700" },
  rejected: { label: "已驳回", cls: "bg-gray-200 text-gray-600" },
};

function fmt(t: string | null): string {
  return t ? new Date(t).toLocaleString() : "—";
}

/** 一条申请的押金状态行（无押金时返回 null）。 */
function depositLine(it: IterationRequest): { text: string; cls: string } | null {
  if (!it.deposit_paid) return null;
  const amt = `押金 ¥${it.deposit_paid.toFixed(2)}`;
  if (it.status === "pending") return { text: `${amt}已冻结`, cls: "text-gray-400" };
  if (it.deposit_refunded) return { text: `${amt}已退还`, cls: "text-emerald-600" };
  return { text: `${amt}已没收`, cls: "text-red-500" };
}

/** 顶栏入口：用户查看自己提交过的模块迭代申请及其审核状态。 */
export default function MyIterationsButton() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<IterationRequest[] | null>(null);

  async function openModal() {
    setOpen(true);
    setItems(null);
    try {
      const r = await listMyIterations();
      setItems(r.data);
    } catch {
      setItems([]);
    }
  }

  return (
    <>
      <button
        onClick={openModal}
        className="text-xs font-medium text-blue-600 hover:text-blue-800"
      >
        🔀 我的迭代申请
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[999] flex items-center justify-center bg-black/20"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div className="bg-white border border-gray-200 rounded-xl shadow-xl w-[460px] max-w-[94vw] max-h-[80vh] flex flex-col">
            {/* 头部 */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 flex-shrink-0">
              <span className="font-semibold text-gray-800">我的迭代申请</span>
              <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600 text-sm">
                ✕
              </button>
            </div>

            <div className="px-5 py-4 overflow-y-auto">
              {items === null ? (
                <div className="text-xs text-gray-400 py-4 text-center">加载中…</div>
              ) : items.length === 0 ? (
                <div className="text-xs text-gray-400 py-8 text-center">
                  还没有提交过迭代申请。<br />
                  在图谱中右键模块即可发起「申请迭代」。
                </div>
              ) : (
                <ul className="flex flex-col gap-2">
                  {items.map((it) => {
                    const st = STATUS[it.status] ?? STATUS.pending;
                    return (
                      <li key={it.id} className="border border-gray-200 rounded-lg px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-sm font-medium text-gray-800 truncate">
                            {it.module_title}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-xs font-medium shrink-0 ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                        <div className="text-xs text-gray-500 line-clamp-2 mb-1">{it.intro}</div>
                        <div className="text-[11px] text-gray-400">提交于 {fmt(it.created_at)}</div>
                        {(() => {
                          const d = depositLine(it);
                          return d ? <div className={`text-[11px] mt-0.5 ${d.cls}`}>{d.text}</div> : null;
                        })()}
                        {it.status === "approved" && it.reward_paid > 0 && (
                          <div className="text-[11px] text-amber-600 mt-0.5">
                            已发放迭代奖励 ¥{it.reward_paid.toFixed(2)}
                          </div>
                        )}
                        {it.status === "rejected" && it.review_note && (
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            驳回理由：{it.review_note}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
