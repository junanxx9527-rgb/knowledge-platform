"use client";
import { useEffect, useState } from "react";
import {
  listMyIterations, IterationRequest,
  listMySubmits, SubmitRequest,
} from "@/lib/api";

type SubTab = "iteration" | "module";

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "待审核", cls: "bg-amber-100 text-amber-700" },
  approved: { label: "已通过", cls: "bg-green-100 text-green-700" },
  rejected: { label: "已驳回", cls: "bg-gray-200 text-gray-600" },
};

function fmt(t: string | null): string {
  return t ? new Date(t).toLocaleString() : "—";
}

function depositLine(it: IterationRequest): { text: string; cls: string } | null {
  if (!it.deposit_paid) return null;
  const amt = `押金 ¥${it.deposit_paid.toFixed(2)}`;
  if (it.status === "pending") return { text: `${amt}已冻结`, cls: "text-gray-400" };
  if (it.deposit_refunded) return { text: `${amt}已退还`, cls: "text-emerald-600" };
  return { text: `${amt}已没收`, cls: "text-red-500" };
}

/** 申请进度板块：左二级导航——迭代申请 / 模块申请（占位）。 */
export default function ProfileApplications() {
  const [sub, setSub] = useState<SubTab>("iteration");

  return (
    <div className="p-8 flex gap-6 h-full">
      {/* 二级导航 */}
      <nav className="w-40 flex flex-col gap-1 flex-shrink-0">
        <SubBtn active={sub === "iteration"} onClick={() => setSub("iteration")}>
          迭代申请进度
        </SubBtn>
        <SubBtn active={sub === "module"} onClick={() => setSub("module")}>
          模块申请进度
        </SubBtn>
      </nav>

      {/* 内容 */}
      <div className="flex-1 min-w-0">
        {sub === "iteration" ? <IterationProgress /> : <ModuleProgress />}
      </div>
    </div>
  );
}

function SubBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-2 rounded-lg text-sm text-left transition-colors ${
        active
          ? "bg-blue-50 text-blue-700 font-medium"
          : "text-gray-600 hover:bg-gray-50"
      }`}
    >
      {children}
    </button>
  );
}

function IterationProgress() {
  const [items, setItems] = useState<IterationRequest[] | null>(null);

  useEffect(() => {
    listMyIterations()
      .then((r) => setItems(r.data))
      .catch(() => setItems([]));
  }, []);

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-800 mb-1">迭代申请进度</h2>
      <p className="text-xs text-gray-400 mb-5">你对图谱中模块发起的迭代申请及其审核状态</p>

      {items === null ? (
        <div className="text-xs text-gray-400 py-8 text-center">加载中…</div>
      ) : items.length === 0 ? (
        <div className="text-xs text-gray-400 py-12 text-center leading-relaxed">
          还没有提交过迭代申请。
          <br />
          在图谱中右键模块即可发起「申请迭代」。
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((it) => {
            const st = STATUS[it.status] ?? STATUS.pending;
            const dep = depositLine(it);
            return (
              <li key={it.id} className="border border-gray-200 rounded-lg px-4 py-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-sm font-medium text-gray-800 truncate">
                    {it.module_title}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-xs font-medium shrink-0 ${st.cls}`}>
                    {st.label}
                  </span>
                </div>
                <div className="text-xs text-gray-500 line-clamp-2 mb-1">{it.intro}</div>
                <div className="text-[11px] text-gray-400 flex items-center gap-3">
                  <span>提交于 {fmt(it.created_at)}</span>
                  {it.reviewed_at && <span>· 审核于 {fmt(it.reviewed_at)}</span>}
                </div>
                {dep && <div className={`text-[11px] mt-1 ${dep.cls}`}>{dep.text}</div>}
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
  );
}

function submitDepositLine(s: SubmitRequest): { text: string; cls: string } | null {
  if (!s.deposit_paid) return null;
  const amt = `押金 ¥${s.deposit_paid.toFixed(2)}`;
  if (s.status === "pending") return { text: `${amt}已冻结`, cls: "text-gray-400" };
  if (s.deposit_refunded) return { text: `${amt}已退还`, cls: "text-emerald-600" };
  return { text: `${amt}已没收`, cls: "text-red-500" };
}

function ModuleProgress() {
  const [items, setItems] = useState<SubmitRequest[] | null>(null);

  useEffect(() => {
    listMySubmits()
      .then((r) => setItems(r.data))
      .catch(() => setItems([]));
  }, []);

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-800 mb-1">模块申请进度</h2>
      <p className="text-xs text-gray-400 mb-5">
        你提交申请发布为公共模块的私有模块及其审核状态。取消的申请不会显示在此处。
      </p>

      {items === null ? (
        <div className="text-xs text-gray-400 py-8 text-center">加载中…</div>
      ) : items.length === 0 ? (
        <div className="text-xs text-gray-400 py-12 text-center leading-relaxed">
          还没有提交过模块发布申请。
          <br />
          在图谱中右键自己的私有模块 →「设置」→「申请提交模块」即可发起。
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((it) => {
            const st = STATUS[it.status] ?? STATUS.pending;
            const dep = submitDepositLine(it);
            return (
              <li key={it.id} className="border border-gray-200 rounded-lg px-4 py-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-sm font-medium text-gray-800 truncate">
                    {it.module_title}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-xs font-medium shrink-0 ${st.cls}`}>
                    {st.label}
                  </span>
                </div>
                <div className="text-[11px] text-gray-400 flex items-center gap-3">
                  <span>提交于 {fmt(it.created_at)}</span>
                  {it.reviewed_at && <span>· 审核于 {fmt(it.reviewed_at)}</span>}
                </div>
                {dep && <div className={`text-[11px] mt-1 ${dep.cls}`}>{dep.text}</div>}
                {it.status === "approved" && it.reward_paid > 0 && (
                  <div className="text-[11px] text-amber-600 mt-0.5">
                    已发放发布奖励 ¥{it.reward_paid.toFixed(2)}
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
  );
}
