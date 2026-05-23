"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { listModules, listMyIterations, Module, IterationRequest } from "@/lib/api";
import { useGraphStore } from "@/lib/store";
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

/** 作品集：自创模块 + 迭代模块（status=approved） */
export default function ProfilePortfolio() {
  const router = useRouter();
  const t = useT();
  const currentUser = useGraphStore((s) => s.currentUser);
  const [tab, setTab] = useState<Tab>("created");
  const [createdLoading, setCreatedLoading] = useState(true);
  const [iteratedLoading, setIteratedLoading] = useState(true);
  const [created, setCreated] = useState<Module[]>([]);
  const [iterated, setIterated] = useState<IterationRequest[]>([]);

  useEffect(() => {
    if (!currentUser) return;
    listModules()
      .then((r) => {
        // 自创：用户私有的（owner_user_id===自己）+ admin 的所有公共模块（admin 视角时）
        // 对 user：仅 owner 是自己的私有模块（公共模块即使 created_by=自己，也是 admin 创建，
        //   普通用户成不了 created_by；保持简单）
        const mine = r.data.filter(
          (m) => m.owner_user_id === currentUser.id || (currentUser.role === "admin" && m.created_by === currentUser.id),
        );
        setCreated(mine);
      })
      .catch(() => setCreated([]))
      .finally(() => setCreatedLoading(false));

    listMyIterations()
      .then((r) => setIterated(r.data.filter((it) => it.status === "approved")))
      .catch(() => setIterated([]))
      .finally(() => setIteratedLoading(false));
  }, [currentUser]);

  return (
    <div className="p-8">
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-1">{t("section.portfolio")}</h2>
      <p className="text-xs text-gray-400 dark:text-gray-500 mb-5">{t("port.desc")}</p>

      {/* Tab */}
      <div className="flex gap-1 border-b border-gray-200 dark:border-gray-700 mb-5">
        <TabBtn active={tab === "created"} onClick={() => setTab("created")}>
          {t("port.created")}
          <span className="ml-1.5 text-xs text-gray-400 dark:text-gray-500">{created.length}</span>
        </TabBtn>
        <TabBtn active={tab === "iterated"} onClick={() => setTab("iterated")}>
          {t("port.iterated")}
          <span className="ml-1.5 text-xs text-gray-400 dark:text-gray-500">{iterated.length}</span>
        </TabBtn>
      </div>

      {/* 内容 */}
      {tab === "created" ? (
        <CreatedList loading={createdLoading} items={created} onOpen={(id) => router.push(`/module/${id}`)} />
      ) : (
        <IteratedList loading={iteratedLoading} items={iterated} onOpen={(id) => router.push(`/module/${id}`)} />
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
          ? "border-blue-500 text-blue-600 dark:text-blue-400"
          : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
      }`}
    >
      {children}
    </button>
  );
}

function CreatedList({
  loading,
  items,
  onOpen,
}: {
  loading: boolean;
  items: Module[];
  onOpen: (id: string) => void;
}) {
  const t = useT();
  if (loading) return <Loading />;
  if (items.length === 0) {
    return (
      <Empty>
        {t("port.emptyCreated1")}
        <br />
        {t("port.emptyCreated2")}
      </Empty>
    );
  }
  return (
    <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {items.map((m) => (
        <li
          key={m.id}
          onClick={() => onOpen(m.id)}
          className="border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-3 cursor-pointer hover:border-blue-300 hover:bg-blue-50/30 dark:hover:border-blue-500/50 dark:hover:bg-blue-500/10 transition-colors"
        >
          <div className="flex items-center gap-2 mb-1">
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${TYPE_CLS[m.module_type] || ""}`}
            >
              {t(`node.typeShort.${m.module_type}`)}
            </span>
            {m.owner_user_id && (
              <span className="text-[10px] px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 font-medium">
                {t("toolbar.private")}
              </span>
            )}
            <span className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">{m.title}</span>
          </div>
          <div className="text-[11px] text-gray-400 dark:text-gray-500 flex items-center justify-between">
            <span>{t("port.updatedAt", { time: fmt(m.updated_at) })}</span>
            {m.price > 0 && <span className="text-amber-600 dark:text-amber-400">¥{m.price.toFixed(2)}</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}

function IteratedList({
  loading,
  items,
  onOpen,
}: {
  loading: boolean;
  items: IterationRequest[];
  onOpen: (id: string) => void;
}) {
  const t = useT();
  if (loading) return <Loading />;
  if (items.length === 0) {
    return (
      <Empty>
        {t("port.emptyIterated1")}
        <br />
        {t("port.emptyIterated2")}
      </Empty>
    );
  }
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((it) => (
        <li
          key={it.id}
          onClick={() => onOpen(it.module_id)}
          className="border border-gray-200 dark:border-gray-700 rounded-lg px-4 py-3 cursor-pointer hover:border-blue-300 hover:bg-blue-50/30 dark:hover:border-blue-500/50 dark:hover:bg-blue-500/10 transition-colors"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">
              {t("port.iteratedTo", { title: it.module_title })}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300 font-medium shrink-0">
              {t("app.status.approved")}
            </span>
          </div>
          <div className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mb-1">{it.intro}</div>
          <div className="text-[11px] text-gray-400 dark:text-gray-500 flex items-center justify-between">
            <span>{t("app.reviewedAt", { time: fmt(it.reviewed_at) })}</span>
            {it.reward_paid > 0 && (
              <span className="text-amber-600 dark:text-amber-400">{t("port.reward", { amt: it.reward_paid.toFixed(2) })}</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Loading() {
  const t = useT();
  return <div className="text-xs text-gray-400 dark:text-gray-500 py-8 text-center">{t("common.loading")}</div>;
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="text-xs text-gray-400 dark:text-gray-500 py-12 text-center leading-relaxed">{children}</div>;
}
