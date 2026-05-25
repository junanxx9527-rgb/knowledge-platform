"use client";
import { useState } from "react";
import type { AIReview } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** 审核界面里的 AI 评分卡片：展示总分 / 建议 / 各维度 / 总评，并支持「重新评分」。
 *  评分仅供管理员参考——通过 / 驳回仍由管理员手动决定。 */
interface Props {
  score: number | null;
  review: AIReview | null;
  /** 父组件负责调用 rescore API 并把返回的新评分写回 state；抛错则卡片显示错误。 */
  onRescore: () => Promise<void>;
}

function scoreCls(s: number): string {
  if (s >= 75) return "text-green-600 dark:text-green-400";
  if (s >= 50) return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
}

const SUG: Record<string, { labelKey: string; cls: string }> = {
  approve: { labelKey: "airev.sug.approve", cls: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300" },
  review:  { labelKey: "airev.sug.review",  cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  reject:  { labelKey: "airev.sug.reject",  cls: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" },
};

export default function AIReviewCard({ score, review, onRescore }: Props) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function rescore() {
    setBusy(true);
    setErr("");
    try {
      await onRescore();
    } catch (e) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setErr(detail || t("airev.card.failGeneric"));
    } finally {
      setBusy(false);
    }
  }

  const has = typeof score === "number" && Number.isFinite(score) && review !== null;
  const dims =
    review?.dimensions && typeof review.dimensions === "object"
      ? Object.entries(review.dimensions)
      : [];
  const sug = review?.suggestion ? SUG[review.suggestion] : undefined;

  return (
    <div className="border border-rule rounded-xl bg-paper-2 p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span aria-hidden className="h-4 w-1 bg-accent rounded-full" />
          <span className="text-sm font-medium text-ink">{t("airev.card.title")}</span>
        </div>
        <button
          onClick={rescore}
          disabled={busy}
          className="text-xs rounded-lg border border-rule px-2.5 py-1 text-muted hover:bg-paper hover:text-ink disabled:opacity-50"
        >
          {busy ? t("airev.card.rescoring") : has ? t("airev.card.rescoreAgain") : t("airev.card.rescore")}
        </button>
      </div>

      {err && <div className="text-xs text-red-600 dark:text-red-400 leading-relaxed">{err}</div>}

      {!has ? (
        !err && <div className="text-xs text-muted leading-relaxed">{t("airev.card.unscored")}</div>
      ) : (
        <>
          {/* 总分 + 建议 */}
          <div className="flex items-end gap-3">
            <div className="flex items-baseline gap-1">
              <span className={`text-3xl font-bold tnum ${scoreCls(score!)}`}>{Math.round(score!)}</span>
              <span className="text-xs text-muted">/ 100</span>
            </div>
            {sug && (
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium mb-1 ${sug.cls}`}>
                {t(sug.labelKey)}
              </span>
            )}
          </div>

          {/* 总评 */}
          {review?.summary && (
            <div className="text-xs text-ink leading-relaxed">{review.summary}</div>
          )}

          {/* 各维度 */}
          {dims.length > 0 && (
            <div className="flex flex-col gap-2 pt-1">
              {dims.map(([name, d]) => {
                const raw = Number((d as { score?: number })?.score);
                const v = Number.isFinite(raw) ? Math.max(0, Math.min(10, raw)) : 0;
                const reason = (d as { reason?: string })?.reason;
                return (
                  <div key={name}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-ink">{name}</span>
                      <span className="tnum text-muted">{Number.isFinite(raw) ? raw : "—"}/10</span>
                    </div>
                    <div className="h-1.5 mt-0.5 bg-paper rounded-full overflow-hidden border border-rule">
                      <div className="h-full bg-accent" style={{ width: `${v * 10}%` }} />
                    </div>
                    {reason && <div className="text-[11px] text-muted mt-0.5 leading-snug">{reason}</div>}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <div className="text-[11px] text-muted leading-snug border-t border-rule pt-2">
        {t("airev.card.disclaimer")}
      </div>
    </div>
  );
}
