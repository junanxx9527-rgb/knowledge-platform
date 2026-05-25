"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getMe } from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import UserManagement from "@/components/admin/UserManagement";
import RewardManagement from "@/components/admin/RewardManagement";
import IterationManagement from "@/components/admin/IterationManagement";
import SubmitManagement from "@/components/admin/SubmitManagement";
import AIReviewSettings from "@/components/admin/AIReviewSettings";

// 管理后台的导航项。以后新增管理模块时往这里加一条即可。
const SECTIONS = [
  { key: "users", labelKey: "admin.nav.users", render: () => <UserManagement /> },
  { key: "submits", labelKey: "admin.nav.submits", render: () => <SubmitManagement /> },
  { key: "iterations", labelKey: "admin.nav.iterations", render: () => <IterationManagement /> },
  { key: "rewards", labelKey: "admin.nav.rewards", render: () => <RewardManagement /> },
  { key: "aireview", labelKey: "admin.nav.aiReview", render: () => <AIReviewSettings /> },
];

export default function AdminPage() {
  // useSearchParams 要求外层 Suspense 边界，否则 prerender 报错
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center bg-paper-2 text-muted">…</div>}>
      <AdminPageInner />
    </Suspense>
  );
}

function AdminPageInner() {
  const router = useRouter();
  const t = useT();
  const searchParams = useSearchParams();
  const setCurrentUser = useGraphStore((s) => s.setCurrentUser);
  const pendingIterations = useGraphStore((s) => s.pendingIterations);
  const refreshPendingIterations = useGraphStore((s) => s.refreshPendingIterations);
  const pendingSubmits = useGraphStore((s) => s.pendingSubmits);
  const refreshPendingSubmits = useGraphStore((s) => s.refreshPendingSubmits);
  const [ready, setReady] = useState(false);
  // 初始 section：?section=xxx 命中合法 key 则用之，否则默认第一个
  const initialSection = (() => {
    const s = searchParams.get("section");
    return s && SECTIONS.some((sec) => sec.key === s) ? s : SECTIONS[0].key;
  })();
  const [active, setActive] = useState(initialSection);

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/"); return; }
    getMe()
      .then((r) => {
        setCurrentUser(r.data);
        if (r.data.role !== "admin") { router.push("/graph"); return; }
        setReady(true);
        refreshPendingIterations();
        refreshPendingSubmits();
      })
      .catch(() => router.push("/"));
  }, [router, setCurrentUser, refreshPendingIterations, refreshPendingSubmits]);

  if (!ready) {
    return <div className="flex h-screen items-center justify-center bg-paper-2 text-muted">{t("common.loading")}</div>;
  }

  const current = SECTIONS.find((s) => s.key === active) ?? SECTIONS[0];

  return (
    <div className="h-screen bg-paper-2 flex flex-col">
      {/* 顶栏 */}
      <div className="bg-paper border-b border-rule px-6 h-12 flex items-center gap-4 flex-shrink-0">
        <button
          onClick={() => router.push("/graph")}
          className="text-sm text-muted hover:text-ink"
        >
          {t("shell.backToGraph")}
        </button>
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-4 w-1 bg-accent" />
          <span className="font-bold tracking-tight text-ink">{t("graph.adminPanel")}</span>
        </span>
        <span className="px-2 py-0.5 bg-accent-soft text-accent rounded-full text-[10px] font-medium">{t("shell.admin")}</span>
      </div>

      {/* 主体：左侧导航 + 右侧内容 */}
      <div className="flex flex-1 overflow-hidden">
        <nav className="w-52 bg-paper border-r border-rule p-3 flex flex-col gap-1 flex-shrink-0">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              onClick={() => setActive(s.key)}
              className={`flex items-center rounded-lg px-3 py-2.5 text-sm text-left transition-colors ${
                active === s.key
                  ? "bg-accent-soft text-accent font-medium"
                  : "text-muted hover:text-ink hover:bg-paper-2"
              }`}
            >
              {t(s.labelKey)}
              {s.key === "iterations" && pendingIterations > 0 && (
                <span className="ml-auto min-w-[18px] h-[18px] px-1 flex items-center justify-center bg-red-500 text-white rounded-full text-[11px] font-semibold leading-none">
                  {pendingIterations > 99 ? "99+" : pendingIterations}
                </span>
              )}
              {s.key === "submits" && pendingSubmits > 0 && (
                <span className="ml-auto min-w-[18px] h-[18px] px-1 flex items-center justify-center bg-red-500 text-white rounded-full text-[11px] font-semibold leading-none">
                  {pendingSubmits > 99 ? "99+" : pendingSubmits}
                </span>
              )}
            </button>
          ))}
        </nav>

        <main className="flex-1 overflow-y-auto">
          {current.render()}
        </main>
      </div>
    </div>
  );
}
