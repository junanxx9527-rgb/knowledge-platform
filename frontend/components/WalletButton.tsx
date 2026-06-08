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
        className="text-xs font-medium border border-rule rounded-full px-3 py-1 text-muted hover:bg-paper-2 hover:text-ink whitespace-nowrap shrink-0"
      >
        {t("wallet.balanceShort")} <span className="tnum text-accent">¥{currentUser.balance.toFixed(2)}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[999] flex items-center justify-center bg-black/30 dark:bg-black/60"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div className="bg-paper border border-rule rounded-2xl shadow-soft w-80 max-h-[80vh] flex flex-col">
            {/* 头部 */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-rule">
              <span className="font-semibold text-ink">{t("wallet.title")}</span>
              <button
                onClick={() => setOpen(false)}
                className="text-muted hover:text-ink text-sm"
              >
                ✕
              </button>
            </div>

            <div className="px-5 py-4 overflow-y-auto">
              {/* 余额 */}
              <div className="mb-5">
                <div className="text-xs text-muted mb-0.5">{t("wallet.current")}</div>
                <div className="text-2xl font-bold text-accent tnum">
                  ¥{currentUser.balance.toFixed(2)}
                </div>
              </div>

              {/* 充值 */}
              <div className="mb-5">
                <label className="text-xs text-muted mb-1 block">{t("wallet.recharge.label")}</label>
                <div className="flex gap-2 mb-2">
                  {QUICK_AMOUNTS.map((a) => (
                    <button
                      key={a}
                      disabled={busy}
                      onClick={() => handleRecharge(a)}
                      className="flex-1 border border-rule rounded-lg py-1.5 text-sm text-ink hover:bg-paper-2 hover:border-accent transition-colors disabled:opacity-50"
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
                    className="flex-1 border border-rule bg-paper-2 text-ink placeholder-muted rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
                  />
                  <button
                    disabled={busy || !(parseFloat(amount) > 0)}
                    onClick={() => handleRecharge(parseFloat(amount))}
                    className="bg-accent text-accent-fg rounded-lg px-4 py-1.5 text-sm font-medium hover:opacity-90 disabled:opacity-50"
                  >
                    {t("wallet.recharge")}
                  </button>
                </div>
              </div>

              {/* 购买记录 */}
              <div>
                <div className="text-xs text-muted mb-1">{t("wallet.purchases")}</div>
                {purchases === null ? (
                  <div className="text-xs text-muted py-2">{t("common.loading")}</div>
                ) : purchases.length === 0 ? (
                  <div className="text-xs text-muted py-2">{t("wallet.noPurchases")}</div>
                ) : (
                  <ul className="divide-y divide-[var(--rule)] border border-rule rounded-lg overflow-hidden">
                    {purchases.map((p) => (
                      <li key={p.id} className="flex items-center justify-between px-3 py-2 text-sm">
                        <span className="text-ink truncate mr-2">{p.module_title}</span>
                        <span className="text-muted shrink-0 tnum">¥{p.price_paid.toFixed(2)}</span>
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
