"use client";
import { useEffect, useState } from "react";
import { getRewards, updateRewards } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** 奖励管理：配置发布 / 迭代模块的奖金金额。
 *  目前只存数值，实际发放逻辑待用户投稿功能上线后再接入。 */
export default function RewardManagement() {
  const t = useT();
  const [publish, setPublish] = useState("");
  const [iterate, setIterate] = useState("");
  const [deposit, setDeposit] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState("");

  useEffect(() => {
    getRewards()
      .then((r) => {
        setPublish(String(r.data.publish_reward));
        setIterate(String(r.data.iterate_reward));
        setDeposit(String(r.data.iterate_deposit));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function save() {
    setSaving(true);
    try {
      const r = await updateRewards({
        publish_reward: Math.max(0, parseFloat(publish) || 0),
        iterate_reward: Math.max(0, parseFloat(iterate) || 0),
        iterate_deposit: Math.max(0, parseFloat(deposit) || 0),
      });
      setPublish(String(r.data.publish_reward));
      setIterate(String(r.data.iterate_reward));
      setDeposit(String(r.data.iterate_deposit));
      setSavedAt(new Date().toLocaleTimeString());
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="text-gray-400 dark:text-gray-500 text-sm px-6 py-8">{t("common.loading")}</div>;
  }

  const inputCls =
    "w-28 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100 rounded-lg px-3 py-1.5 text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-300";

  return (
    <div className="max-w-2xl mx-auto px-6 py-8">
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-1">{t("admin.nav.rewards")}</h2>
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
        {t("admin.rewards.desc")}
      </p>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm divide-y divide-gray-100 dark:divide-gray-700">
        {/* 发布奖励 */}
        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <div className="font-medium text-gray-800 dark:text-gray-100 text-sm">{t("admin.rewards.publish")}</div>
            <div className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{t("admin.rewards.publishHint")}</div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-sm text-gray-400 dark:text-gray-500">¥</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={publish}
              onChange={(e) => setPublish(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        {/* 迭代奖励 */}
        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <div className="font-medium text-gray-800 dark:text-gray-100 text-sm">{t("admin.rewards.iterate")}</div>
            <div className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{t("admin.rewards.iterateHint")}</div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-sm text-gray-400 dark:text-gray-500">¥</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={iterate}
              onChange={(e) => setIterate(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        {/* 迭代押金 / 保证金 */}
        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <div className="font-medium text-gray-800 dark:text-gray-100 text-sm">{t("admin.rewards.deposit")}</div>
            <div className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
              {t("admin.rewards.depositHint")}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-sm text-gray-400 dark:text-gray-500">¥</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={deposit}
              onChange={(e) => setDeposit(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 mt-4">
        <button
          onClick={save}
          disabled={saving}
          className="bg-blue-500 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-blue-600 disabled:opacity-50"
        >
          {saving ? t("common.saving") : t("admin.rewards.saveConfig")}
        </button>
        {savedAt && <span className="text-xs text-gray-400 dark:text-gray-500">{t("mod.savedAt", { time: savedAt })}</span>}
      </div>

      <p className="text-xs text-gray-400 dark:text-gray-500 mt-6 leading-relaxed">
        {t("admin.rewards.note")}
      </p>
    </div>
  );
}
