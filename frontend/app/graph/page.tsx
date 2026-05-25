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
      <div className="flex h-screen items-center justify-center text-muted bg-paper-2">
        {t("common.loading")}
      </div>
    );
  }

  return (
    <div className="h-screen w-screen relative bg-paper-2">
      {/* 顶部栏 */}
      <div className="absolute top-0 left-0 right-0 h-12 bg-paper border-b border-rule flex items-center px-4 z-20 gap-4">
        <div className="flex items-center gap-2 shrink-0">
          <span aria-hidden className="h-4 w-1 bg-accent" />
          <span className="font-bold text-ink tracking-tight">{t("graph.title")}</span>
        </div>

        {/* 搜索框 */}
        <div className="relative">
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("graph.search.placeholder")}
            className="border border-rule rounded-lg pl-8 pr-3 py-1.5 text-sm w-52 bg-paper-2 text-ink placeholder-muted focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
          />
          <svg
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted pointer-events-none"
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
          </svg>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-ink text-xs leading-none"
            >
              ✕
            </button>
          )}
        </div>

        <span className="text-xs text-muted hidden md:block">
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
              className="text-xs text-muted hover:text-ink font-medium"
              title={t("graph.resetTitle")}
            >
              {t("graph.reset")}
            </button>
          )}
          <WalletButton />
          {currentUser?.role === "admin" && (
            <button
              onClick={() => router.push("/admin")}
              className="text-xs text-accent hover:opacity-80 font-medium flex items-center gap-1.5"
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
              className="flex items-center gap-2 text-xs text-muted hover:text-ink"
              title={t("graph.profileTitle")}
            >
              <Avatar user={currentUser} size={26} />
              <span className="hidden md:flex items-center gap-1.5">
                {currentUser.nickname || currentUser.email}
                {currentUser.role === "admin" && (
                  <span className="px-2 py-0.5 bg-accent-soft text-accent rounded-full text-[10px] font-medium">{t("shell.admin")}</span>
                )}
              </span>
            </button>
          )}
          <button
            onClick={() => { localStorage.removeItem("token"); setCurrentUser(null); router.push("/"); }}
            className="text-xs text-muted hover:text-ink"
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
