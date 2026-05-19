"use client";
import { useEffect, useState } from "react";
import { getRewards, updateRewards } from "@/lib/api";

/** 奖励管理：配置发布 / 迭代模块的奖金金额。
 *  目前只存数值，实际发放逻辑待用户投稿功能上线后再接入。 */
export default function RewardManagement() {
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
    return <div className="text-gray-400 text-sm px-6 py-8">加载中…</div>;
  }

  return (
    <div className="max-w-2xl mx-auto px-6 py-8">
      <h2 className="text-lg font-semibold text-gray-800 mb-1">奖励管理</h2>
      <p className="text-sm text-gray-500 mb-6">
        设置用户发布模块、迭代模块时可获得的奖金金额。当前为全局统一金额。
      </p>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100">
        {/* 发布奖励 */}
        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <div className="font-medium text-gray-800 text-sm">发布模块奖励</div>
            <div className="text-xs text-gray-400 mt-0.5">用户成功发布一个新模块时获得</div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-sm text-gray-400">¥</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={publish}
              onChange={(e) => setPublish(e.target.value)}
              className="w-28 border border-gray-300 rounded-lg px-3 py-1.5 text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-300"
            />
          </div>
        </div>

        {/* 迭代奖励 */}
        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <div className="font-medium text-gray-800 text-sm">迭代模块奖励</div>
            <div className="text-xs text-gray-400 mt-0.5">用户成功迭代（更新）一个模块时获得</div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-sm text-gray-400">¥</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={iterate}
              onChange={(e) => setIterate(e.target.value)}
              className="w-28 border border-gray-300 rounded-lg px-3 py-1.5 text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-300"
            />
          </div>
        </div>

        {/* 迭代押金 / 保证金 */}
        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <div className="font-medium text-gray-800 text-sm">迭代押金（保证金）</div>
            <div className="text-xs text-gray-400 mt-0.5">
              发起迭代申请时从钱包冻结的金额，防止恶意提交；通过后退还，驳回时由管理员决定退还或没收。0 = 不收押金
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-sm text-gray-400">¥</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={deposit}
              onChange={(e) => setDeposit(e.target.value)}
              className="w-28 border border-gray-300 rounded-lg px-3 py-1.5 text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-300"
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
          {saving ? "保存中…" : "保存配置"}
        </button>
        {savedAt && <span className="text-xs text-gray-400">已保存 {savedAt}</span>}
      </div>

      <p className="text-xs text-gray-400 mt-6 leading-relaxed">
        说明：此处仅保存奖金规则。奖金的自动发放将在「用户可发布 / 迭代模块」功能上线后接入——
        届时用户投稿经管理员初筛、上图谱后，按此处金额计入其钱包余额。
      </p>
    </div>
  );
}
