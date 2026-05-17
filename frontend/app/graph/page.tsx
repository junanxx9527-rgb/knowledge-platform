"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import Toolbar from "@/components/graph/Toolbar";
import { listModules, listEdges } from "@/lib/api";
import { useGraphStore } from "@/lib/store";

// ReactFlow 必须客户端渲染
const KnowledgeGraph = dynamic(() => import("@/components/graph/KnowledgeGraph"), { ssr: false });

export default function GraphPage() {
  const router = useRouter();
  const { setModules, setEdges } = useGraphStore();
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
        <span className="font-semibold text-gray-700">知识图谱</span>
        <span className="text-xs text-gray-400">双击节点编辑内容 · 拖拽节点右侧端点连线 · 双击连线删除</span>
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
