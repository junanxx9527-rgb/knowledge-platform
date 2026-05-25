"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PublicPortfolio as PortfolioData } from "@/lib/api";
import { useT } from "@/lib/i18n";

type Tab = "created" | "iterated";

const TYPE_CLS: Record<string, string> = {
  tool: "bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
  skill: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  principle: "bg-purple-50 text-purple-600 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30",
};

function fmt(t: string | null): string {
  return t ? new Date(t).toLocaleString() : "—";
}

/** 他人主页的「作品集」板块：自创模块仅展示元数据，私有模块不允许点开；
 *  迭代模块均跳关联公共模块详情。 */
export default function PublicPortfolio({ data }: { data: PortfolioData }) {
  const router = useRouter();
  const t = useT();
  const [tab, setTab] = useState<Tab>("created");

  return (
    <div className="p-8">
      <h2 className="text-lg font-semibold text-ink mb-1">{t("section.portfolio")}</h2>
      <p className="text-xs text-muted mb-5">{t("pub.portfolioDesc")}</p>

      {/* Tab */}
      <div className="flex gap-1 border-b border-rule mb-5">
        <TabBtn active={tab === "created"} onClick={() => setTab("created")}>
          {t("port.created")}
          <span className="ml-1.5 text-xs text-muted tnum">{data.created.length}</span>
        </TabBtn>
        <TabBtn active={tab === "iterated"} onClick={() => setTab("iterated")}>
          {t("port.iterated")}
          <span className="ml-1.5 text-xs text-muted tnum">{data.iterated.length}</span>
        </TabBtn>
      </div>

      {tab === "created" ? (
        data.created.length === 0 ? (
          <Empty>{t("pub.emptyCreated")}</Empty>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.created.map((m) => {
              const isPrivate = !!m.owner_user_id;
              return (
                <li
                  key={m.id}
                  onClick={() => {
                    if (!isPrivate) router.push(`/module/${m.id}`);
                  }}
                  title={isPrivate ? t("pub.privateTip") : t("pub.viewTip")}
                  className={`border border-rule rounded-xl px-4 py-3 ${
                    isPrivate
                      ? "opacity-70 cursor-not-allowed bg-paper-2"
                      : "bg-paper cursor-pointer card-hover"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-md border font-medium ${TYPE_CLS[m.module_type] || ""}`}
                    >
                      {t(`node.typeShort.${m.module_type}`)}
                    </span>
                    {isPrivate && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full border border-rule bg-paper-2 text-muted font-medium">
                        {t("pub.private")}
                      </span>
                    )}
                    <span className="text-sm font-medium text-ink truncate">{m.title}</span>
                  </div>
                  <div className="text-[11px] text-muted">{t("port.updatedAt", { time: fmt(m.updated_at) })}</div>
                </li>
              );
            })}
          </ul>
        )
      ) : data.iterated.length === 0 ? (
        <Empty>{t("pub.emptyIterated")}</Empty>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {data.iterated.map((it, i) => (
            <li
              key={`${it.module_id}-${i}`}
              onClick={() => router.push(`/module/${it.module_id}`)}
              className="border border-rule rounded-xl px-4 py-3 bg-paper cursor-pointer card-hover"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-sm font-medium text-ink truncate">
                  {t("port.iteratedTo", { title: it.module_title })}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300 font-medium shrink-0">
                  {t("app.status.approved")}
                </span>
              </div>
              <div className="text-xs text-muted line-clamp-2 mb-1">{it.intro}</div>
              <div className="text-[11px] text-muted">{t("app.reviewedAt", { time: fmt(it.reviewed_at) })}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TabBtn({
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
      className={`px-4 py-2 -mb-px border-b-2 text-sm font-medium transition-colors ${
        active
          ? "border-accent text-accent"
          : "border-transparent text-muted hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-xs text-muted py-12 text-center leading-relaxed">{children}</div>
  );
}
