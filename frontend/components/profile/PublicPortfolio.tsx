"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PublicPortfolio as PortfolioData } from "@/lib/api";

type Tab = "created" | "iterated";

const TYPE_LABEL: Record<string, string> = {
  tool: "工具",
  skill: "技能",
  principle: "原理",
};

const TYPE_CLS: Record<string, string> = {
  tool: "bg-blue-50 text-blue-600 border-blue-200",
  skill: "bg-amber-50 text-amber-700 border-amber-200",
  principle: "bg-purple-50 text-purple-600 border-purple-200",
};

function fmt(t: string | null): string {
  return t ? new Date(t).toLocaleString() : "—";
}

/** 他人主页的「作品集」板块：自创模块仅展示元数据，私有模块不允许点开；
 *  迭代模块均跳关联公共模块详情。 */
export default function PublicPortfolio({ data }: { data: PortfolioData }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("created");

  return (
    <div className="p-8">
      <h2 className="text-lg font-semibold text-gray-800 mb-1">作品集</h2>
      <p className="text-xs text-gray-400 mb-5">该用户创建的模块及已通过的迭代记录</p>

      {/* Tab */}
      <div className="flex gap-1 border-b border-gray-200 mb-5">
        <TabBtn active={tab === "created"} onClick={() => setTab("created")}>
          自创模块
          <span className="ml-1.5 text-xs text-gray-400">{data.created.length}</span>
        </TabBtn>
        <TabBtn active={tab === "iterated"} onClick={() => setTab("iterated")}>
          迭代模块
          <span className="ml-1.5 text-xs text-gray-400">{data.iterated.length}</span>
        </TabBtn>
      </div>

      {tab === "created" ? (
        data.created.length === 0 ? (
          <Empty>该用户还没有创建过模块</Empty>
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
                  title={isPrivate ? "私有模块，作者未公开内容" : "查看模块详情"}
                  className={`border border-gray-200 rounded-lg px-4 py-3 transition-colors ${
                    isPrivate
                      ? "opacity-80 cursor-not-allowed bg-gray-50/40"
                      : "cursor-pointer hover:border-blue-300 hover:bg-blue-50/30"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${TYPE_CLS[m.module_type] || ""}`}
                    >
                      {TYPE_LABEL[m.module_type] || m.module_type}
                    </span>
                    {isPrivate && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded border border-gray-300 bg-gray-100 text-gray-500 font-medium">
                        🔒 私有
                      </span>
                    )}
                    <span className="text-sm font-medium text-gray-800 truncate">{m.title}</span>
                  </div>
                  <div className="text-[11px] text-gray-400">更新于 {fmt(m.updated_at)}</div>
                </li>
              );
            })}
          </ul>
        )
      ) : data.iterated.length === 0 ? (
        <Empty>该用户还没有已通过的迭代记录</Empty>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {data.iterated.map((it, i) => (
            <li
              key={`${it.module_id}-${i}`}
              onClick={() => router.push(`/module/${it.module_id}`)}
              className="border border-gray-200 rounded-lg px-4 py-3 cursor-pointer hover:border-blue-300 hover:bg-blue-50/30 transition-colors"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-sm font-medium text-gray-800 truncate">
                  迭代到「{it.module_title}」
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-100 text-green-700 font-medium shrink-0">
                  已通过
                </span>
              </div>
              <div className="text-xs text-gray-500 line-clamp-2 mb-1">{it.intro}</div>
              <div className="text-[11px] text-gray-400">审核于 {fmt(it.reviewed_at)}</div>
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
          ? "border-blue-500 text-blue-600"
          : "border-transparent text-gray-500 hover:text-gray-700"
      }`}
    >
      {children}
    </button>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-xs text-gray-400 py-12 text-center leading-relaxed">{children}</div>
  );
}
