"use client";
import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { submitIteration } from "@/lib/api";
import type { Module } from "@/lib/api";

const ModuleEditor = dynamic(() => import("@/components/editor/ModuleEditor"), { ssr: false });

/** 从 axios 异常里取后端 detail 文案。 */
function errMsg(e: unknown): string {
  if (typeof e === "object" && e && "response" in e) {
    const r = (e as { response?: { data?: { detail?: string } } }).response;
    if (r?.data?.detail) return r.data.detail;
  }
  return "提交失败，请重试";
}

interface Props {
  module: Module;
  onClose: () => void;
}

/** 用户对某模块发起「申请迭代」：填写迭代介绍 + 完整内容，提交至管理员审核。 */
export default function IterationDialog({ module, onClose }: Props) {
  // 冻结初始内容，避免编辑过程中把实时内容回灌编辑器导致光标跳动
  const frozenContent = useRef(module.content).current;
  const [intro, setIntro] = useState("");
  const [content, setContent] = useState<unknown>(module.content);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit() {
    if (!intro.trim()) {
      setError("请填写迭代介绍");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await submitIteration({ module_id: module.id, intro: intro.trim(), content });
      setDone(true);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/30"
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}
    >
      <div className="bg-white border border-gray-200 rounded-xl shadow-xl w-[720px] max-w-[94vw] max-h-[88vh] flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 flex-shrink-0">
          <div className="min-w-0">
            <span className="font-semibold text-gray-800">申请迭代</span>
            <span className="text-sm text-gray-400 ml-2">{module.title}</span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-sm shrink-0">✕</button>
        </div>

        {done ? (
          <div className="px-6 py-12 text-center">
            <div className="text-4xl mb-3">✅</div>
            <div className="font-semibold text-gray-800 mb-1">迭代申请已提交</div>
            <p className="text-xs text-gray-500 mb-6 leading-relaxed">
              管理员审核通过后，迭代奖励将计入你的钱包，<br />模块内容也会更新为你的版本。
            </p>
            <button
              onClick={onClose}
              className="bg-blue-500 text-white rounded-lg px-6 py-2 text-sm font-medium hover:bg-blue-600"
            >
              完成
            </button>
          </div>
        ) : (
          <>
            <div className="px-5 py-4 overflow-y-auto flex-1 flex flex-col gap-4">
              {/* 迭代介绍 */}
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">迭代介绍</label>
                <p className="text-xs text-gray-400 mb-1.5">
                  说明这次迭代相对原模块改了什么，方便管理员审核对比。
                </p>
                <textarea
                  value={intro}
                  onChange={(e) => setIntro(e.target.value)}
                  rows={3}
                  placeholder="例如：补充了 xx 章节、修正了 xx 处错误说明、重写了 xx 示例…"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 resize-y"
                />
              </div>

              {/* 完整内容 */}
              <div className="flex flex-col">
                <label className="text-sm font-medium text-gray-700 block mb-1">完整内容</label>
                <p className="text-xs text-gray-400 mb-1.5">
                  已预填模块当前内容，请在此基础上修改为你的迭代版本。
                </p>
                <div className="border border-gray-300 rounded-lg overflow-hidden h-[340px]">
                  <ModuleEditor content={frozenContent} onChange={setContent} />
                </div>
              </div>

              {error && <p className="text-xs text-red-500">{error}</p>}
            </div>

            {/* 底部操作 */}
            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-100 flex-shrink-0">
              <button
                onClick={onClose}
                disabled={busy}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 disabled:opacity-50"
              >
                取消
              </button>
              <button
                onClick={submit}
                disabled={busy}
                className="bg-blue-500 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-blue-600 disabled:opacity-50"
              >
                {busy ? "提交中…" : "提交申请"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
