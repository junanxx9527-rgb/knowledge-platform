"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import Toolbar from "@/components/graph/Toolbar";
import { listModules, listEdges } from "@/lib/api";
import { useGraphStore } from "@/lib/store";

const KnowledgeGraph = dynamic(() => import("@/components/graph/KnowledgeGraph"), { ssr: false });

export default function GraphPage() {
  const router = useRouter();
  const { setModules, setEdges, searchQuery, setSearchQuery } = useGraphStore();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      router.push("/");
      return;
    }
    async function load() {
      try {
        const [modRes, edgeRes] = await Promise.all([listModules(), listEdges()]);
        setModules(modRes.data);
        setEdges(edgeRes.data);
      } catch {
        router.push("/");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [router, setModules, setEdges]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-gray-400">
        加载中…
      </div>
    );
  }

  return (
    <div className="h-screen w-screen relative bg-gray-50">
      {/* 顶部栏 */}
      <div className="absolute top-0 left-0 right-0 h-12 bg-white border-b border-gray-200 flex items-center px-4 z-20 gap-4">
        <span className="font-semibold text-gray-700 shrink-0">知识图谱</span>

        {/* 搜索框 */}
        <div className="relative">
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索模块…"
            className="border border-gray-200 rounded-lg pl-8 pr-3 py-1.5 text-sm w-52 focus:outline-none focus:ring-2 focus:ring-blue-300 bg-gray-50"
          />
          <svg
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none"
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
          </svg>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs leading-none"
            >
              ✕
            </button>
          )}
        </div>

        <span className="text-xs text-gray-400 hidden md:block">
          双击节点编辑 · 右键节点操作 · 拖入另一节点建立层级 · 拖出解除层级
        </span>

        <div className="ml-auto">
          <button
            onClick={() => { localStorage.removeItem("token"); router.push("/"); }}
            className="text-xs text-gray-400 hover:text-gray-600"
          >
            退出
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
