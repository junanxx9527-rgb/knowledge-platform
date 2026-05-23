"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { submitIteration, getIterationConfig, getMe } from "@/lib/api";
import type { Module } from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";

const ModuleEditor = dynamic(() => import("@/components/editor/ModuleEditor"), { ssr: false });

interface Props {
  module: Module;
  onClose: () => void;
}

/** 用户对某模块发起「申请迭代」：填写迭代介绍 + 完整内容，提交至管理员审核。
 *  提交时会从钱包冻结一笔押金（金额由管理后台配置）。 */
export default function IterationDialog({ module, onClose }: Props) {
  const t = useT();
  const currentUser = useGraphStore((s) => s.currentUser);
  const setCurrentUser = useGraphStore((s) => s.setCurrentUser);

  // 冻结初始内容，避免编辑过程中把实时内容回灌编辑器导致光标跳动
  const frozenContent = useRef(module.content).current;
  const [intro, setIntro] = useState("");
  const [content, setContent] = useState<unknown>(module.content);
  const [deposit, setDeposit] = useState<number | null>(null); // null = 配置加载中
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    getIterationConfig()
      .then((r) => setDeposit(r.data.deposit))
      .catch(() => setDeposit(0));
  }, []);

  const balance = currentUser?.balance ?? 0;
  const notEnough = deposit !== null && deposit > 0 && balance < deposit;

  async function submit() {
    if (!intro.trim()) {
      setError(t("iter.introRequired"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await submitIteration({ module_id: module.id, intro: intro.trim(), content });
      // 押金已被冻结扣除，刷新本地余额
      try {
        const me = await getMe();
        setCurrentUser(me.data);
      } catch { /* 余额刷新失败不影响提交结果 */ }
      setDone(true);
    } catch (e) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(detail || t("common.submitFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/30 dark:bg-black/50"
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}
    >
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl w-[720px] max-w-[94vw] max-h-[88vh] flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 dark:border-gray-700 flex-shrink-0">
          <div className="min-w-0">
            <span className="font-semibold text-gray-800 dark:text-gray-100">{t("iter.title")}</span>
            <span className="text-sm text-gray-400 dark:text-gray-500 ml-2">{module.title}</span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 text-sm shrink-0">✕</button>
        </div>

        {done ? (
          <div className="px-6 py-12 text-center">
            <div className="text-4xl mb-3">✅</div>
            <div className="font-semibold text-gray-800 dark:text-gray-100 mb-1">{t("iter.submitted")}</div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-6 leading-relaxed">
              {deposit && deposit > 0
                ? t("iter.doneDeposit", { amt: deposit.toFixed(2) })
                : t("iter.doneNoDeposit")}
            </p>
            <button
              onClick={onClose}
              className="bg-blue-500 text-white rounded-lg px-6 py-2 text-sm font-medium hover:bg-blue-600"
            >
              {t("common.done")}
            </button>
          </div>
        ) : (
          <>
            <div className="px-5 py-4 overflow-y-auto flex-1 flex flex-col gap-4">
              {/* 迭代介绍 */}
              <div>
                <label className="text-sm font-medium text-gray-700 dark:text-gray-200 block mb-1">{t("iter.introLabel")}</label>
                <p className="text-xs text-gray-400 dark:text-gray-500 mb-1.5">
                  {t("iter.introHint")}
                </p>
                <textarea
                  value={intro}
                  onChange={(e) => setIntro(e.target.value)}
                  rows={3}
                  placeholder={t("iter.introPlaceholder")}
                  className="w-full border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 resize-y"
                />
              </div>

              {/* 完整内容 */}
              <div className="flex flex-col">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-200 block mb-1">{t("iter.contentLabel")}</label>
                <p className="text-xs text-gray-400 dark:text-gray-500 mb-1.5">
                  {t("iter.contentHint")}
                </p>
                <div className="border border-gray-300 dark:border-gray-600 rounded-lg overflow-hidden h-[340px]">
                  <ModuleEditor content={frozenContent} onChange={setContent} />
                </div>
              </div>

              {/* 押金提示 */}
              {deposit !== null && deposit > 0 && (
                <div
                  className={`text-xs rounded-lg px-3 py-2 border leading-relaxed ${
                    notEnough
                      ? "bg-red-50 border-red-200 text-red-600 dark:bg-red-500/10 dark:border-red-500/30 dark:text-red-300"
                      : "bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300"
                  }`}
                >
                  {notEnough
                    ? t("iter.notEnough", { amt: deposit.toFixed(2), bal: balance.toFixed(2) })
                    : t("iter.depositNote", { amt: deposit.toFixed(2), bal: balance.toFixed(2) })}
                </div>
              )}

              {error && <p className="text-xs text-red-500 dark:text-red-400">{error}</p>}
            </div>

            {/* 底部操作 */}
            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-100 dark:border-gray-700 flex-shrink-0">
              <button
                onClick={onClose}
                disabled={busy}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 dark:text-gray-300 dark:hover:text-gray-100 disabled:opacity-50"
              >
                {t("common.cancel")}
              </button>
              <button
                onClick={submit}
                disabled={busy || notEnough || deposit === null}
                className="bg-blue-500 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-blue-600 disabled:opacity-50"
              >
                {busy
                  ? t("common.submitting")
                  : deposit && deposit > 0
                  ? t("iter.submitWithDeposit", { amt: deposit.toFixed(2) })
                  : t("iter.submit")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
