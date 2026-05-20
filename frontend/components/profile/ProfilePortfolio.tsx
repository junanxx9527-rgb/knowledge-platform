"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { listModules, listMyIterations, Module, IterationRequest } from "@/lib/api";
import { useGraphStore } from "@/lib/store";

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

/** 作品集：自创模块 + 迭代模块（status=approved） */
export default function ProfilePortfolio() {
  const router = useRouter();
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
      <h2 className="text-lg font-semibold text-gray-800 mb-1">作品集</h2>
      <p className="text-xs text-gray-400 mb-5">你创建过的模块，以及已通过审核的迭代记录</p>

      {/* Tab */}
      <div className="flex gap-1 border-b border-gray-200 mb-5">
        <TabBtn active={tab === "created"} onClick={() => setTab("created")}>
          自创模块
          <span className="ml-1.5 text-xs text-gray-400">{created.length}</span>
        </TabBtn>
        <TabBtn active={tab === "iterated"} onClick={() => setTab("iterated")}>
          迭代模块
          <span className="ml-1.5 text-xs text-gray-400">{iterated.length}</span>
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
          ? "border-blue-500 text-blue-600"
          : "border-transparent text-gray-500 hover:text-gray-700"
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
  if (loading) return <Loading />;
  if (items.length === 0) {
    return (
      <Empty>
        还没有自创模块。
        <br />
        在图谱中点左上角「新建模块」即可发布自己的私有模块。
      </Empty>
    );
  }
  return (
    <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {items.map((m) => (
        <li
          key={m.id}
          onClick={() => onOpen(m.id)}
          className="border border-gray-200 rounded-lg px-4 py-3 cursor-pointer hover:border-blue-300 hover:bg-blue-50/30 transition-colors"
        >
          <div className="flex items-center gap-2 mb-1">
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${TYPE_CLS[m.module_type] || ""}`}
            >
              {TYPE_LABEL[m.module_type] || m.module_type}
            </span>
            {m.owner_user_id && (
              <span className="text-[10px] px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-600 font-medium">
                个人
              </span>
            )}
            <span className="text-sm font-medium text-gray-800 truncate">{m.title}</span>
          </div>
          <div className="text-[11px] text-gray-400 flex items-center justify-between">
            <span>更新于 {fmt(m.updated_at)}</span>
            {m.price > 0 && <span className="text-amber-600">¥{m.price.toFixed(2)}</span>}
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
  if (loading) return <Loading />;
  if (items.length === 0) {
    return (
      <Empty>
        还没有已通过的迭代记录。
        <br />
        在图谱中右键模块即可发起「申请迭代」，审核通过后会出现在这里。
      </Empty>
    );
  }
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((it) => (
        <li
          key={it.id}
          onClick={() => onOpen(it.module_id)}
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
          <div className="text-[11px] text-gray-400 flex items-center justify-between">
            <span>审核于 {fmt(it.reviewed_at)}</span>
            {it.reward_paid > 0 && (
              <span className="text-amber-600">奖励 ¥{it.reward_paid.toFixed(2)}</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Loading() {
  return <div className="text-xs text-gray-400 py-8 text-center">加载中…</div>;
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="text-xs text-gray-400 py-12 text-center leading-relaxed">{children}</div>;
}
