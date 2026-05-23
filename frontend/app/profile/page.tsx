"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getMe } from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import ProfileInfo from "@/components/profile/ProfileInfo";
import ProfilePortfolio from "@/components/profile/ProfilePortfolio";
import ProfileApplications from "@/components/profile/ProfileApplications";
import ProfileBalance from "@/components/profile/ProfileBalance";
import ProfileSettings from "@/components/profile/ProfileSettings";

// 个人主页导航项；以后新增板块（如通知）往这里加一条。
// labelKey 是 i18n 翻译键，渲染时用 t(labelKey) 取当前语言文案。
const SECTIONS = [
  { key: "info", labelKey: "section.info", icon: "👤", render: () => <ProfileInfo /> },
  { key: "portfolio", labelKey: "section.portfolio", icon: "📁", render: () => <ProfilePortfolio /> },
  { key: "applications", labelKey: "section.applications", icon: "📝", render: () => <ProfileApplications /> },
  { key: "balance", labelKey: "section.balance", icon: "💰", render: () => <ProfileBalance /> },
  { key: "settings", labelKey: "section.settings", icon: "⚙️", render: () => <ProfileSettings /> },
];

export default function ProfilePage() {
  const router = useRouter();
  const t = useT();
  const currentUser = useGraphStore((s) => s.currentUser);
  const setCurrentUser = useGraphStore((s) => s.setCurrentUser);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(SECTIONS[0].key);

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/"); return; }
    getMe()
      .then((r) => { setCurrentUser(r.data); setReady(true); })
      .catch(() => router.push("/"));
  }, [router, setCurrentUser]);

  if (!ready || !currentUser) {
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
        <span className="font-semibold text-gray-800 dark:text-gray-100">{t("shell.title")}</span>
        {currentUser.role === "admin" && (
          <span className="px-2 py-0.5 bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300 rounded text-xs font-medium">{t("shell.admin")}</span>
        )}
        <button
          onClick={() => { localStorage.removeItem("token"); setCurrentUser(null); router.push("/"); }}
          className="ml-auto text-xs text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
        >
          {t("shell.logout")}
        </button>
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
