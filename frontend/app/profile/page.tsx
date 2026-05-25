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
  { key: "info", labelKey: "section.info", render: () => <ProfileInfo /> },
  { key: "portfolio", labelKey: "section.portfolio", render: () => <ProfilePortfolio /> },
  { key: "applications", labelKey: "section.applications", render: () => <ProfileApplications /> },
  { key: "balance", labelKey: "section.balance", render: () => <ProfileBalance /> },
  { key: "settings", labelKey: "section.settings", render: () => <ProfileSettings /> },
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
          <span className="font-bold tracking-tight text-ink">{t("shell.title")}</span>
        </span>
        {currentUser.role === "admin" && (
          <span className="px-2 py-0.5 bg-accent-soft text-accent rounded-full text-[10px] font-medium">{t("shell.admin")}</span>
        )}
        <button
          onClick={() => { localStorage.removeItem("token"); setCurrentUser(null); router.push("/"); }}
          className="ml-auto text-xs text-muted hover:text-ink"
        >
          {t("shell.logout")}
        </button>
      </div>

      {/* 主体：左侧导航 + 右侧内容 */}
      <div className="flex flex-1 overflow-hidden">
        <nav className="w-52 bg-paper border-r border-rule p-3 flex flex-col gap-1 flex-shrink-0">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              onClick={() => setActive(s.key)}
              className={`rounded-lg px-3 py-2.5 text-sm text-left transition-colors ${
                active === s.key
                  ? "bg-accent-soft text-accent font-medium"
                  : "text-muted hover:text-ink hover:bg-paper-2"
              }`}
            >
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
