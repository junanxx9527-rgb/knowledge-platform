"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import Toolbar from "@/components/graph/Toolbar";
import WalletButton from "@/components/WalletButton";
import Avatar from "@/components/Avatar";
import { listModules, listEdges, getMe, resetMyPositions } from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";

const KnowledgeGraph = dynamic(() => import("@/components/graph/KnowledgeGraph"), { ssr: false });

export default function GraphPage() {
  const router = useRouter();
  const t = useT();
  const {
    setModules, setEdges, searchQuery, setSearchQuery, currentUser, setCurrentUser,
    pendingIterations, refreshPendingIterations,
    pendingSubmits, refreshPendingSubmits,
  } = useGraphStore();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      router.push("/");
      return;
    }
    async function load() {
      try {
        const [modRes, edgeRes, meRes] = await Promise.all([listModules(), listEdges(), getMe()]);
        setModules(modRes.data);
        setEdges(edgeRes.data);
        setCurrentUser(meRes.data);
      } catch {
        router.push("/");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [router, setModules, setEdges, setCurrentUser]);

  // 管理员：拉取待审核迭代 + 模块提交数量并定时轮询，新申请到达时顶栏红点会更新
  useEffect(() => {
    if (currentUser?.role !== "admin") return;
    refreshPendingIterations();
    refreshPendingSubmits();
    const t = setInterval(() => {
      refreshPendingIterations();
      refreshPendingSubmits();
    }, 45000);
    return () => clearInterval(t);
  }, [currentUser, refreshPendingIterations, refreshPendingSubmits]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-gray-400 dark:text-gray-500">
        {t("common.loading")}
      </div>
    );
  }

  return (
    <div className="h-screen w-screen relative bg-gray-50 dark:bg-gray-900">
      {/* 顶部栏 */}
      <div className="absolute top-0 left-0 right-0 h-12 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 flex items-center px-4 z-20 gap-4">
        <span className="font-semibold text-gray-700 dark:text-gray-100 shrink-0">{t("graph.title")}</span>

        {/* 搜索框 */}
        <div className="relative">
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("graph.search.placeholder")}
            className="border border-gray-200 dark:border-gray-600 rounded-lg pl-8 pr-3 py-1.5 text-sm w-52 focus:outline-none focus:ring-2 focus:ring-blue-300 bg-gray-50 dark:bg-gray-700 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500"
          />
          <svg
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 dark:text-gray-500 pointer-events-none"
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
          </svg>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 text-xs leading-none"
            >
              ✕
            </button>
          )}
        </div>

        <span className="text-xs text-gray-400 dark:text-gray-500 hidden md:block">
          {t("graph.hint")}
        </span>

        <div className="ml-auto flex items-center gap-3">
          {currentUser && currentUser.role !== "admin" && (
            <button
              onClick={async () => {
                if (!confirm(t("graph.resetConfirm"))) return;
                try {
                  await resetMyPositions();
                  const r = await listModules();
                  setModules(r.data);
                } catch (err) {
                  console.error("reset positions failed:", err);
                }
              }}
              className="text-xs text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 font-medium"
              title={t("graph.resetTitle")}
            >
              {t("graph.reset")}
            </button>
          )}
          <WalletButton />
          {currentUser?.role === "admin" && (
            <button
              onClick={() => router.push("/admin")}
              className="text-xs text-blue-500 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 font-medium flex items-center gap-1.5"
            >
              {t("graph.adminPanel")}
              {(pendingIterations + pendingSubmits) > 0 && (
                <span className="min-w-[16px] h-4 px-1 flex items-center justify-center bg-red-500 text-white rounded-full text-[10px] font-semibold leading-none">
                  {(pendingIterations + pendingSubmits) > 99 ? "99+" : pendingIterations + pendingSubmits}
                </span>
              )}
            </button>
          )}
          {currentUser && (
            <button
              onClick={() => router.push("/profile")}
              className="flex items-center gap-2 text-xs text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-gray-100"
              title={t("graph.profileTitle")}
            >
              <Avatar user={currentUser} size={26} />
              <span className="hidden md:flex items-center gap-1.5">
                {currentUser.nickname || currentUser.email}
                {currentUser.role === "admin" && (
                  <span className="px-1.5 py-0.5 bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300 rounded text-[10px] font-medium">{t("shell.admin")}</span>
                )}
              </span>
            </button>
          )}
          <button
            onClick={() => { localStorage.removeItem("token"); setCurrentUser(null); router.push("/"); }}
            className="text-xs text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
          >
            {t("graph.logout")}
          </button>
        </div>
      </div>

      {/* 图谱画布 */}
      <div className="absolute top-12 left-0 right-0 bottom-0">
        <KnowledgeGraph />
        <Toolbar />
      </div>
    </div>
  );
}
