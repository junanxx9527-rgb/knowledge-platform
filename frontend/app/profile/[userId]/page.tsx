"use client";
import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import {
  getMe,
  getPublicUser,
  getPublicPortfolio,
  type PublicUser,
  type PublicPortfolio,
} from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import PublicProfileInfo from "@/components/profile/PublicProfileInfo";
import PublicPortfolioView from "@/components/profile/PublicPortfolio";

const SECTIONS = [
  { key: "info", labelKey: "section.info", icon: "👤" },
  { key: "portfolio", labelKey: "section.portfolio", icon: "📁" },
];

/** 他人公开主页：仅展示「个人资料」+「作品集」，不暴露余额 / 申请 / 流水。
 *  当 userId 是自己时自动重定向到 /profile（私有视图）。 */
export default function PublicProfilePage() {
  const router = useRouter();
  const t = useT();
  const params = useParams();
  const userId = params.userId as string;
  const setCurrentUser = useGraphStore((s) => s.setCurrentUser);

  const [active, setActive] = useState(SECTIONS[0].key);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [portfolio, setPortfolio] = useState<PublicPortfolio | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/"); return; }
    let cancelled = false;
    async function load() {
      try {
        const meRes = await getMe();
        if (cancelled) return;
        setCurrentUser(meRes.data);
        if (meRes.data.id === userId) {
          router.replace("/profile");
          return;
        }
        const [u, p] = await Promise.all([getPublicUser(userId), getPublicPortfolio(userId)]);
        if (cancelled) return;
        setUser(u.data);
        setPortfolio(p.data);
        setReady(true);
      } catch (e: unknown) {
        if (cancelled) return;
        const detail =
          (e as { response?: { data?: { detail?: string }; status?: number } })?.response?.data?.detail;
        setError(detail || t("pub.loadFailed"));
        setReady(true);
      }
    }
    load();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, setCurrentUser, userId]);

  if (!ready) {
    return <div className="flex h-screen items-center justify-center text-gray-400 dark:text-gray-500">{t("common.loading")}</div>;
  }
  if (error || !user || !portfolio) {
    return (
      <div className="flex h-screen items-center justify-center flex-col gap-3 bg-gray-50 dark:bg-gray-900">
        <div className="text-gray-500 dark:text-gray-400 text-sm">{error || t("pub.notFound")}</div>
        <button
          onClick={() => router.push("/graph")}
          className="text-sm text-blue-500 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
        >
          {t("shell.backToGraph")}
        </button>
      </div>
    );
  }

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
        <span className="font-semibold text-gray-800 dark:text-gray-100">
          {t("pub.homeTitle", { name: user.nickname || user.email })}
        </span>
        {user.role === "admin" && (
          <span className="px-2 py-0.5 bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300 rounded text-xs font-medium">{t("shell.admin")}</span>
        )}
      </div>

      {/* 左导航 + 右内容 */}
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
            </button>
          ))}
        </nav>

        <main className="flex-1 overflow-y-auto">
          {active === "info" ? (
            <PublicProfileInfo user={user} />
          ) : (
            <PublicPortfolioView data={portfolio} />
          )}
        </main>
      </div>
    </div>
  );
}
