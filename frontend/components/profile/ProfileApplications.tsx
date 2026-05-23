"use client";
import { useEffect, useState } from "react";
import {
  listMyIterations, IterationRequest,
  listMySubmits, SubmitRequest,
} from "@/lib/api";
import { useT } from "@/lib/i18n";

type SubTab = "iteration" | "module";
type TFn = (key: string, vars?: Record<string, string | number>) => string;

const STATUS: Record<string, { labelKey: string; cls: string }> = {
  pending: { labelKey: "app.status.pending", cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  approved: { labelKey: "app.status.approved", cls: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300" },
  rejected: { labelKey: "app.status.rejected", cls: "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300" },
};

function fmt(t: string | null): string {
  return t ? new Date(t).toLocaleString() : "—";
}

function depositLine(it: IterationRequest, t: TFn): { text: string; cls: string } | null {
  if (!it.deposit_paid) return null;
  const amt = it.deposit_paid.toFixed(2);
  if (it.status === "pending") return { text: t("app.deposit.frozen", { amt }), cls: "text-gray-400 dark:text-gray-500" };
  if (it.deposit_refunded) return { text: t("app.deposit.refunded", { amt }), cls: "text-emerald-600 dark:text-emerald-400" };
  return { text: t("app.deposit.forfeited", { amt }), cls: "text-red-500 dark:text-red-400" };
}

/** 申请进度板块：左二级导航——迭代申请 / 模块申请（占位）。 */
export default function ProfileApplications() {
  const t = useT();
  const [sub, setSub] = useState<SubTab>("iteration");

  return (
    <div className="p-8 flex gap-6 h-full">
      {/* 二级导航 */}
      <nav className="w-40 flex flex-col gap-1 flex-shrink-0">
        <SubBtn active={sub === "iteration"} onClick={() => setSub("iteration")}>
          {t("app.iterProgress")}
        </SubBtn>
        <SubBtn active={sub === "module"} onClick={() => setSub("module")}>
          {t("app.modProgress")}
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
          ? "bg-blue-50 text-blue-700 font-medium dark:bg-blue-500/15 dark:text-blue-300"
          : "text-gray-600 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-800"
      }`}
    >
      {children}
    </button>
  );
}

function IterationProgress() {
  const t = useT();
  const [items, setItems] = useState<IterationRequest[] | null>(null);

  useEffect(() => {
    listMyIterations()
      .then((r) => setItems(r.data))
      .catch(() => setItems([]));
  }, []);

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-1">{t("app.iterProgress")}</h2>
      <p className="text-xs text-gray-400 dark:text-gray-500 mb-5">{t("app.iterDesc")}</p>

      {items === null ? (
        <div className="text-xs text-gray-400 dark:text-gray-500 py-8 text-center">{t("common.loading")}</div>
      ) : items.length === 0 ? (
        <div className="text-xs text-gray-400 dark:text-gray-500 py-12 text-center leading-relaxed">
          {t("app.emptyIter1")}
          <br />
          {t("app.emptyIter2")}
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((it) => {
            const st = STATUS[it.status] ?? STATUS.pending;
            const dep = depositLine(it, t);
            return (
              <li key={it.id} className="border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">
                    {it.module_title}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-xs font-medium shrink-0 ${st.cls}`}>
                    {t(st.labelKey)}
                  </span>
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mb-1">{it.intro}</div>
                <div className="text-[11px] text-gray-400 dark:text-gray-500 flex items-center gap-3">
                  <span>{t("app.submittedAt", { time: fmt(it.created_at) })}</span>
                  {it.reviewed_at && <span>· {t("app.reviewedAt", { time: fmt(it.reviewed_at) })}</span>}
                </div>
                {dep && <div className={`text-[11px] mt-1 ${dep.cls}`}>{dep.text}</div>}
                {it.status === "approved" && it.reward_paid > 0 && (
                  <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
                    {t("app.iterRewardPaid", { amt: it.reward_paid.toFixed(2) })}
                  </div>
                )}
                {it.status === "rejected" && it.review_note && (
                  <div className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                    {t("app.rejectReason", { note: it.review_note })}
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

function submitDepositLine(s: SubmitRequest, t: TFn): { text: string; cls: string } | null {
  if (!s.deposit_paid) return null;
  const amt = s.deposit_paid.toFixed(2);
  if (s.status === "pending") return { text: t("app.deposit.frozen", { amt }), cls: "text-gray-400 dark:text-gray-500" };
  if (s.deposit_refunded) return { text: t("app.deposit.refunded", { amt }), cls: "text-emerald-600 dark:text-emerald-400" };
  return { text: t("app.deposit.forfeited", { amt }), cls: "text-red-500 dark:text-red-400" };
}

function ModuleProgress() {
  const t = useT();
  const [items, setItems] = useState<SubmitRequest[] | null>(null);

  useEffect(() => {
    listMySubmits()
      .then((r) => setItems(r.data))
      .catch(() => setItems([]));
  }, []);

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-1">{t("app.modProgress")}</h2>
      <p className="text-xs text-gray-400 dark:text-gray-500 mb-5">
        {t("app.modDesc")}
      </p>

      {items === null ? (
        <div className="text-xs text-gray-400 dark:text-gray-500 py-8 text-center">{t("common.loading")}</div>
      ) : items.length === 0 ? (
        <div className="text-xs text-gray-400 dark:text-gray-500 py-12 text-center leading-relaxed">
          {t("app.emptyMod1")}
          <br />
          {t("app.emptyMod2")}
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((it) => {
            const st = STATUS[it.status] ?? STATUS.pending;
            const dep = submitDepositLine(it, t);
            return (
              <li key={it.id} className="border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">
                    {it.module_title}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-xs font-medium shrink-0 ${st.cls}`}>
                    {t(st.labelKey)}
                  </span>
                </div>
                <div className="text-[11px] text-gray-400 dark:text-gray-500 flex items-center gap-3">
                  <span>{t("app.submittedAt", { time: fmt(it.created_at) })}</span>
                  {it.reviewed_at && <span>· {t("app.reviewedAt", { time: fmt(it.reviewed_at) })}</span>}
                </div>
                {dep && <div className={`text-[11px] mt-1 ${dep.cls}`}>{dep.text}</div>}
                {it.status === "approved" && it.reward_paid > 0 && (
                  <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
                    {t("app.pubRewardPaid", { amt: it.reward_paid.toFixed(2) })}
                  </div>
                )}
                {it.status === "rejected" && it.review_note && (
                  <div className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                    {t("app.rejectReason", { note: it.review_note })}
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
