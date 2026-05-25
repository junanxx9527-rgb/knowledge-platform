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
  { key: "info", labelKey: "section.info" },
  { key: "portfolio", labelKey: "section.portfolio" },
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
    return <div className="flex h-screen items-center justify-center bg-paper-2 text-muted">{t("common.loading")}</div>;
  }
  if (error || !user || !portfolio) {
    return (
      <div className="flex h-screen items-center justify-center flex-col gap-3 bg-paper-2">
        <div className="text-muted text-sm">{error || t("pub.notFound")}</div>
        <button
          onClick={() => router.push("/graph")}
          className="text-sm text-accent hover:opacity-80"
        >
          {t("shell.backToGraph")}
        </button>
      </div>
    );
  }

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
          <span className="font-bold tracking-tight text-ink">
            {t("pub.homeTitle", { name: user.nickname || user.email })}
          </span>
        </span>
        {user.role === "admin" && (
          <span className="px-2 py-0.5 bg-accent-soft text-accent rounded-full text-[10px] font-medium">{t("shell.admin")}</span>
        )}
      </div>

      {/* 左导航 + 右内容 */}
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
