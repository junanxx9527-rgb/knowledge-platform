"use client";
import { useEffect, useState } from "react";
import { submitModule, getSubmitConfig, getMe } from "@/lib/api";
import type { Module } from "@/lib/api";
import { useGraphStore } from "@/lib/store";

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
  onSubmitted: () => void;   // 父级用来刷新 modules（让 pending_submit 立即生效）
}

/** 用户私有模块「申请提交模块」弹窗：确认押金 → 提交。提交成功后该模块进入「审核中」冻结态。 */
export default function SubmitModuleDialog({ module, onClose, onSubmitted }: Props) {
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
      <div className="bg-white border border-gray-200 rounded-xl shadow-xl w-[480px] max-w-[94vw] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <div className="min-w-0">
            <span className="font-semibold text-gray-800">申请提交模块</span>
            <span className="text-sm text-gray-400 ml-2">{module.title}</span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-sm">✕</button>
        </div>

        {done ? (
          <div className="px-6 py-10 text-center">
            <div className="text-4xl mb-3">📤</div>
            <div className="font-semibold text-gray-800 mb-1">申请已提交</div>
            <p className="text-xs text-gray-500 mb-6 leading-relaxed">
              管理员审核期间，该模块会被标记为「审核中」并冻结：
              <br />
              不能修改内容 / 删除 / 调整与公共模块的关系。
              <br />
              如需变动，右键模块选「取消审核」。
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
            <div className="px-5 py-4 flex flex-col gap-3 text-sm">
              <p className="text-gray-600 leading-relaxed">
                把这个私有模块申请发布为<strong>公共模块</strong>，提交给管理员审核。
              </p>
              <ul className="text-xs text-gray-500 leading-relaxed pl-5 list-disc space-y-1">
                <li>审核通过：模块对所有用户可见，按「奖励管理」配置发放发布奖励。</li>
                <li>审核期间该模块完全冻结，子模块仍归你私有。</li>
                <li>通过后由你自己挂的私有子模块仍只对你可见；你不再可改这个模块。</li>
                <li>驳回时由管理员决定退还或没收押金；可改进后再次申请。</li>
              </ul>

              {deposit !== null && deposit > 0 && (
                <div
                  className={`text-xs rounded-lg px-3 py-2 border leading-relaxed ${
                    notEnough
                      ? "bg-red-50 border-red-200 text-red-600"
                      : "bg-amber-50 border-amber-200 text-amber-700"
                  }`}
                >
                  {notEnough
                    ? `余额不足：申请需冻结押金 ¥${deposit.toFixed(2)}，当前余额仅 ¥${balance.toFixed(2)}。请先充值。`
                    : `提交将从钱包冻结押金 ¥${deposit.toFixed(2)}（当前余额 ¥${balance.toFixed(2)}）。通过 / 取消时全额退还；驳回由管理员决定退还或没收。`}
                </div>
              )}
              {deposit === 0 && (
                <div className="text-xs rounded-lg px-3 py-2 border border-gray-200 bg-gray-50 text-gray-500">
                  当前未配置押金，可直接提交。
                </div>
              )}

              {error && <p className="text-xs text-red-500">{error}</p>}
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-100">
              <button
                onClick={onClose}
                disabled={busy}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 disabled:opacity-50"
              >
                取消
              </button>
              <button
                onClick={submit}
                disabled={busy || notEnough || deposit === null}
                className="bg-blue-500 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-blue-600 disabled:opacity-50"
              >
                {busy
                  ? "提交中…"
                  : deposit && deposit > 0
                  ? `确认提交（冻结押金 ¥${deposit.toFixed(2)}）`
                  : "确认提交"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
