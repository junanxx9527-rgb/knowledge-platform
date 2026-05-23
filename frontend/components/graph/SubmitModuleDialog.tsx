"use client";
import { useEffect, useState } from "react";
import { submitModule, getSubmitConfig, getMe } from "@/lib/api";
import type { Module } from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";

interface Props {
  module: Module;
  onClose: () => void;
  onSubmitted: () => void;   // 父级用来刷新 modules（让 pending_submit 立即生效）
}

/** 用户私有模块「申请提交模块」弹窗：确认押金 → 提交。提交成功后该模块进入「审核中」冻结态。 */
export default function SubmitModuleDialog({ module, onClose, onSubmitted }: Props) {
  const t = useT();
  const currentUser = useGraphStore((s) => s.currentUser);
  const setCurrentUser = useGraphStore((s) => s.setCurrentUser);

  const [deposit, setDeposit] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    getSubmitConfig()
      .then((r) => setDeposit(r.data.deposit))
      .catch(() => setDeposit(0));
  }, []);

  const balance = currentUser?.balance ?? 0;
  const notEnough = deposit !== null && deposit > 0 && balance < deposit;

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await submitModule(module.id);
      try {
        const me = await getMe();
        setCurrentUser(me.data);
      } catch { /* 余额刷新失败不影响提交结果 */ }
      onSubmitted();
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
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl w-[480px] max-w-[94vw] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 dark:border-gray-700">
          <div className="min-w-0">
            <span className="font-semibold text-gray-800 dark:text-gray-100">{t("submit.title")}</span>
            <span className="text-sm text-gray-400 dark:text-gray-500 ml-2">{module.title}</span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 text-sm">✕</button>
        </div>

        {done ? (
          <div className="px-6 py-10 text-center">
            <div className="text-4xl mb-3">📤</div>
            <div className="font-semibold text-gray-800 dark:text-gray-100 mb-1">{t("submit.submitted")}</div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-6 leading-relaxed">
              {t("submit.done1")}
              <br />
              {t("submit.done2")}
              <br />
              {t("submit.done3")}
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
            <div className="px-5 py-4 flex flex-col gap-3 text-sm">
              <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
                {t("submit.desc")}
              </p>
              <ul className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed pl-5 list-disc space-y-1">
                <li>{t("submit.li1")}</li>
                <li>{t("submit.li2")}</li>
                <li>{t("submit.li3")}</li>
                <li>{t("submit.li4")}</li>
              </ul>

              {deposit !== null && deposit > 0 && (
                <div
                  className={`text-xs rounded-lg px-3 py-2 border leading-relaxed ${
                    notEnough
                      ? "bg-red-50 border-red-200 text-red-600 dark:bg-red-500/10 dark:border-red-500/30 dark:text-red-300"
                      : "bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300"
                  }`}
                >
                  {notEnough
                    ? t("submit.notEnough", { amt: deposit.toFixed(2), bal: balance.toFixed(2) })
                    : t("submit.depositNote", { amt: deposit.toFixed(2), bal: balance.toFixed(2) })}
                </div>
              )}
              {deposit === 0 && (
                <div className="text-xs rounded-lg px-3 py-2 border border-gray-200 bg-gray-50 text-gray-500 dark:border-gray-700 dark:bg-gray-900/40 dark:text-gray-400">
                  {t("submit.noDeposit")}
                </div>
              )}

              {error && <p className="text-xs text-red-500 dark:text-red-400">{error}</p>}
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-100 dark:border-gray-700">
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
                  ? t("submit.confirmWithDeposit", { amt: deposit.toFixed(2) })
                  : t("submit.confirm")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
