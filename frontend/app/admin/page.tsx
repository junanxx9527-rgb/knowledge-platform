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

// 管理后台的导航项。以后新增管理模块时往这里加一条即可。
const SECTIONS = [
  { key: "users", labelKey: "admin.nav.users", icon: "👥", render: () => <UserManagement /> },
  { key: "submits", labelKey: "admin.nav.submits", icon: "📤", render: () => <SubmitManagement /> },
  { key: "iterations", labelKey: "admin.nav.iterations", icon: "🔀", render: () => <IterationManagement /> },
  { key: "rewards", labelKey: "admin.nav.rewards", icon: "🎁", render: () => <RewardManagement /> },
];

export default function AdminPage() {
  // useSearchParams 要求外层 Suspense 边界，否则 prerender 报错
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center text-gray-400 dark:text-gray-500">…</div>}>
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
    return <div className="flex h-screen items-center justify-center text-gray-400 dark:text-gray-500">{t("common.loading")}</div>;
  }

  const current = SECTIONS.find((s) => s.key === active) ?? SECTIONS[0];

  return (
    <div className="h-screen bg-gray-50 dark:bg-gray-900 flex flex-col">
      {/* 顶栏 */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-3 flex items-center gap-4 flex-shrink-0">
        <button
          onClick={() => router.push("/graph")}
          className="text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
        >
          {t("shell.backToGraph")}
        </button>
        <span className="font-semibold text-gray-800 dark:text-gray-100">{t("graph.adminPanel")}</span>
        <span className="px-2 py-0.5 bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300 rounded text-xs font-medium">{t("shell.admin")}</span>
      </div>

      {/* 主体：左侧导航 + 右侧内容 */}
      <div className="flex flex-1 overflow-hidden">
        <nav className="w-52 bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 p-3 flex flex-col gap-1 flex-shrink-0">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              onClick={() => setActive(s.key)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors ${
                active === s.key
                  ? "bg-blue-50 text-blue-700 font-medium dark:bg-blue-500/15 dark:text-blue-300"
                  : "text-gray-600 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-700/50"
              }`}
            >
              <span>{s.icon}</span>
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
