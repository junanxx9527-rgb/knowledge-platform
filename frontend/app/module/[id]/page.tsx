"use client";
import { useEffect, useState, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import dynamic from "next/dynamic";
import { getModule, updateContent, updateModule, Module } from "@/lib/api";
import { useGraphStore } from "@/lib/store";

const ModuleEditor = dynamic(() => import("@/components/editor/ModuleEditor"), { ssr: false });

const TYPE_OPTIONS = [
  { value: "tool", label: "工具层" },
  { value: "skill", label: "技能层" },
  { value: "principle", label: "原理层" },
];

export default function ModulePage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const currentUser = useGraphStore((s) => s.currentUser);

  // 仅管理员可修改；普通用户只能进入页面查看内容
  const canModify = currentUser?.role === "admin";

  const [module, setModule] = useState<Module | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string>("");
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState("");

  // 加载模块数据（只在 id 变化时运行）
  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/"); return; }
    getModule(id).then((res) => {
      setModule(res.data);
      setTitleInput(res.data.title);
    }).catch(() => router.push("/graph"));
  }, [id, router]);

  // 自动保存内容（防抖 1.5s）
  const saveContent = useCallback(
    (() => {
      let timer: ReturnType<typeof setTimeout>;
      return (content: unknown) => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          setSaving(true);
          await updateContent(id, content);
          setSaving(false);
          setSavedAt(new Date().toLocaleTimeString());
        }, 1500);
      };
    })(),
    [id]
  );

  async function saveTitle() {
    if (!titleInput.trim() || titleInput === module?.title) {
      setEditingTitle(false);
      return;
    }
    await updateModule(id, { title: titleInput });
    setModule((m) => m ? { ...m, title: titleInput } : m);
    setEditingTitle(false);
  }

  async function togglePublish() {
    if (!module) return;
    const updated = await updateModule(id, { is_published: !module.is_published });
    setModule(updated.data);
  }

  if (!module) {
    return <div className="flex h-screen items-center justify-center text-gray-400">加载中…</div>;
  }

  return (
    <div className="flex flex-col h-screen bg-white">
      {/* 顶部栏 */}
      <div className="flex items-center gap-3 px-6 py-3 border-b border-gray-200 flex-shrink-0">
        <button onClick={() => router.push("/graph")} className="text-gray-400 hover:text-gray-600 text-sm">
          ← 返回图谱
        </button>

        <div className="w-px bg-gray-200 h-5" />

        {/* 标题 */}
        {editingTitle && canModify ? (
          <input
            autoFocus
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => e.key === "Enter" && saveTitle()}
            className="text-lg font-semibold border-b-2 border-blue-400 focus:outline-none px-1"
          />
        ) : (
          <h1
            className={`text-lg font-semibold text-gray-800 ${canModify ? "cursor-pointer hover:text-blue-600" : ""}`}
            onClick={() => canModify && setEditingTitle(true)}
            title={canModify ? "点击编辑标题" : undefined}
          >
            {module.title}
          </h1>
        )}

        {/* 类型选择 */}
        <select
          value={module.module_type}
          disabled={!canModify}
          onChange={async (e) => {
            if (!canModify) return;
            const updated = await updateModule(id, { module_type: e.target.value });
            setModule(updated.data);
          }}
          className="border border-gray-200 rounded-md px-2 py-1 text-xs text-gray-600 ml-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {TYPE_OPTIONS.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>

        <div className="ml-auto flex items-center gap-3">
          {/* 只读标识 / 保存状态 */}
          <span className="text-xs text-gray-400">
            {!canModify ? "只读浏览" : saving ? "保存中…" : savedAt ? `已保存 ${savedAt}` : ""}
          </span>

          {/* 发布状态 */}
          <button
            onClick={canModify ? togglePublish : undefined}
            disabled={!canModify}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
              module.is_published
                ? "bg-green-100 text-green-700 hover:bg-green-200"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {module.is_published ? "已发布" : "草稿"}
          </button>
        </div>
      </div>

      {/* 编辑器（普通用户为只读，ModuleEditor 会隐藏格式工具栏并禁止编辑） */}
      <div className="flex-1 overflow-hidden">
        <ModuleEditor
          content={module.content}
          onChange={canModify ? saveContent : undefined}
          readOnly={!canModify}
        />
      </div>
    </div>
  );
}
