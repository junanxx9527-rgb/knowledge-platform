"use client";
import { useState } from "react";
import { rechargeWallet, listPurchases, Purchase } from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";

const QUICK_AMOUNTS = [10, 50, 100];

/** 顶栏钱包入口：显示余额，点击展开充值面板与购买记录。 */
export default function WalletButton() {
  const t = useT();
  const currentUser = useGraphStore((s) => s.currentUser);
  const setCurrentUser = useGraphStore((s) => s.setCurrentUser);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [purchases, setPurchases] = useState<Purchase[] | null>(null);

  if (!currentUser) return null;

  async function openModal() {
    setOpen(true);
    setPurchases(null);
    try {
      const r = await listPurchases();
      setPurchases(r.data);
    } catch {
      setPurchases([]);
    }
  }

  async function handleRecharge(amt: number) {
    if (!amt || amt <= 0) return;
    setBusy(true);
    try {
      const r = await rechargeWallet(amt);
      setCurrentUser(r.data);
      setAmount("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        onClick={openModal}
        className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 dark:text-amber-300 dark:bg-amber-500/15 dark:border-amber-500/30 rounded-full px-2.5 py-1 hover:bg-amber-100 dark:hover:bg-amber-500/25"
      >
        💰 {t("wallet.balanceShort")} ¥{currentUser.balance.toFixed(2)}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[999] flex items-center justify-center bg-black/20 dark:bg-black/50"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl w-80 max-h-[80vh] flex flex-col">
            {/* 头部 */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 dark:border-gray-700">
              <span className="font-semibold text-gray-800 dark:text-gray-100">{t("wallet.title")}</span>
              <button
                onClick={() => setOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 text-sm"
              >
                ✕
              </button>
            </div>

            <div className="px-5 py-4 overflow-y-auto">
              {/* 余额 */}
              <div className="text-center mb-4">
                <div className="text-xs text-gray-400 dark:text-gray-500 mb-0.5">{t("wallet.current")}</div>
                <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                  ¥{currentUser.balance.toFixed(2)}
                </div>
              </div>

              {/* 充值 */}
              <div className="mb-4">
                <label className="text-xs text-gray-500 dark:text-gray-400 mb-1 block">{t("wallet.recharge.label")}</label>
                <div className="flex gap-2 mb-2">
                  {QUICK_AMOUNTS.map((a) => (
                    <button
                      key={a}
                      disabled={busy}
                      onClick={() => handleRecharge(a)}
                      className="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg py-1.5 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50"
                    >
                      +{a}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder={t("wallet.custom")}
                    className="flex-1 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-300"
                  />
                  <button
                    disabled={busy || !(parseFloat(amount) > 0)}
                    onClick={() => handleRecharge(parseFloat(amount))}
                    className="bg-amber-500 text-white rounded-lg px-4 py-1.5 text-sm font-medium hover:bg-amber-600 disabled:opacity-50"
                  >
                    {t("wallet.recharge")}
                  </button>
                </div>
              </div>

              {/* 购买记录 */}
              <div>
                <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">{t("wallet.purchases")}</div>
                {purchases === null ? (
                  <div className="text-xs text-gray-400 dark:text-gray-500 py-2">{t("common.loading")}</div>
                ) : purchases.length === 0 ? (
                  <div className="text-xs text-gray-400 dark:text-gray-500 py-2">{t("wallet.noPurchases")}</div>
                ) : (
                  <ul className="divide-y divide-gray-100 dark:divide-gray-700 border border-gray-100 dark:border-gray-700 rounded-lg">
                    {purchases.map((p) => (
                      <li key={p.id} className="flex items-center justify-between px-3 py-2 text-sm">
                        <span className="text-gray-700 dark:text-gray-200 truncate mr-2">{p.module_title}</span>
                        <span className="text-gray-400 dark:text-gray-500 shrink-0">¥{p.price_paid.toFixed(2)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
