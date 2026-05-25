"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getModuleContributors } from "@/lib/api";
import type { ModuleContributor, ModuleContributors } from "@/lib/api";
import Avatar from "@/components/Avatar";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";

interface Props {
  moduleId: string;
  moduleTitle: string;
  onClose: () => void;
}

function fmt(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
  } catch {
    return iso;
  }
}

/** 贡献百分比展示：当前为占位符，后期接公式后直接填值。 */
function percentText(p: number | null): string {
  return p === null || p === undefined ? "—" : `${(p * 100).toFixed(1)}%`;
}

function ContributorRow({
  c,
  onContextMenu,
  onOpenProfile,
  isSelf,
}: {
  c: ModuleContributor;
  onContextMenu: (e: React.MouseEvent, c: ModuleContributor) => void;
  onOpenProfile: (c: ModuleContributor) => void;
  isSelf: boolean;
}) {
  const t = useT();
  const tip = isSelf ? t("contrib.gotoSelf") : t("contrib.gotoOther");
  return (
    <div
      onContextMenu={(e) => onContextMenu(e, c)}
      onClick={() => onOpenProfile(c)}
      title={tip}
      className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-paper-2 cursor-pointer select-none"
    >
      <Avatar
        user={{ email: c.email, avatar_url: c.avatar_url, nickname: c.nickname }}
        size={36}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-ink truncate hover:text-accent">
            {c.nickname || c.email}
          </span>
          <span className="text-xs text-muted shrink-0 tnum">{fmt(c.at)}</span>
        </div>
        <div className="text-xs text-muted mt-0.5">
          {t("contrib.percent")} <span className="font-mono text-ink tnum">{percentText(c.contribution_percent)}</span>
        </div>
      </div>
    </div>
  );
}

export default function ContributorsDialog({ moduleId, moduleTitle, onClose }: Props) {
  const router = useRouter();
  const t = useT();
  const currentUser = useGraphStore((s) => s.currentUser);
  const [data, setData] = useState<ModuleContributors | null>(null);
  const [error, setError] = useState("");
  const [menu, setMenu] = useState<{ x: number; y: number; contributor: ModuleContributor } | null>(null);
  const [viewing, setViewing] = useState<ModuleContributor | null>(null);

  function goProfile(c: ModuleContributor) {
    if (currentUser?.id === c.user_id) router.push("/profile");
    else router.push(`/profile/${c.user_id}`);
  }

  useEffect(() => {
    let cancelled = false;
    getModuleContributors(moduleId)
      .then((r) => { if (!cancelled) setData(r.data); })
      .catch(() => { if (!cancelled) setError(t("contrib.loadError")); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleId]);

  useEffect(() => {
    function dismiss() { setMenu(null); }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (menu) setMenu(null);
        else if (viewing) setViewing(null);
        else onClose();
      }
    }
    window.addEventListener("click", dismiss);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", dismiss);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu, viewing, onClose]);

  function openRowMenu(e: React.MouseEvent, c: ModuleContributor) {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, contributor: c });
  }

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/30 dark:bg-black/50"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-paper border border-rule rounded-xl shadow-soft w-[520px] max-w-[94vw] max-h-[86vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-rule flex-shrink-0">
          <div className="min-w-0">
            <span className="font-semibold text-ink">{t("contrib.title")}</span>
            <span className="text-sm text-muted ml-2 truncate">{moduleTitle}</span>
          </div>
          <button onClick={onClose} className="text-muted hover:text-ink text-sm shrink-0">
            ✕
          </button>
        </div>

        <div className="px-4 py-3 overflow-y-auto flex-1">
          {!data && !error && (
            <div className="text-center text-sm text-muted py-12">{t("common.loading")}</div>
          )}
          {error && (
            <div className="text-center text-sm text-red-600 dark:text-red-400 py-12">{error}</div>
          )}
          {data && (
            <>
              <div className="mb-3">
                <div className="text-xs font-semibold text-muted px-1 mb-1">{t("contrib.creator")}</div>
                <ContributorRow
                  c={data.creator}
                  onContextMenu={openRowMenu}
                  onOpenProfile={goProfile}
                  isSelf={currentUser?.id === data.creator.user_id}
                />
              </div>

              <div className="mb-3">
                <div className="text-xs font-semibold text-muted px-1 mb-1">
                  {t("contrib.iterators")} ({data.iterators.length})
                </div>
                {data.iterators.length === 0 ? (
                  <div className="text-center text-xs text-muted py-6 border border-rule rounded-lg">
                    {t("contrib.noIterators")}
                  </div>
                ) : (
                  <div>
                    {data.iterators.map((it) => (
                      <ContributorRow
                        key={it.iteration_id ?? it.user_id}
                        c={it}
                        onContextMenu={openRowMenu}
                        onOpenProfile={goProfile}
                        isSelf={currentUser?.id === it.user_id}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="text-[11px] text-muted text-center pt-2 leading-relaxed">
                {t("contrib.tip")}
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end px-5 py-3 border-t border-rule flex-shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-muted hover:text-ink"
          >
            {t("common.close")}
          </button>
        </div>
      </div>

      {menu && (
        <div
          className="fixed z-[1200] bg-paper border border-rule rounded-xl shadow-soft py-1 min-w-[160px] select-none"
          style={{
            left: Math.min(menu.x, window.innerWidth - 180),
            top: Math.min(menu.y, window.innerHeight - 80),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => { setViewing(menu.contributor); setMenu(null); }}
            className="w-full text-left px-4 py-2.5 text-sm text-ink hover:bg-paper-2 flex items-center"
          >
            {t("contrib.viewDetail")}
          </button>
        </div>
      )}

      {viewing && (
        <div
          className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/30 dark:bg-black/50"
          onClick={(e) => { if (e.target === e.currentTarget) setViewing(null); }}
        >
          <div className="bg-paper border border-rule rounded-xl shadow-soft w-[460px] max-w-[92vw] max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3 border-b border-rule">
              <div className="min-w-0">
                <span className="font-semibold text-ink">
                  {viewing.role === "creator" ? t("contrib.creatorDetail") : t("contrib.iterationNote")}
                </span>
                <span className="text-xs text-muted ml-2 truncate">{viewing.email}</span>
              </div>
              <button onClick={() => setViewing(null)} className="text-muted hover:text-ink text-sm">
                ✕
              </button>
            </div>
            <div className="px-5 py-4 overflow-y-auto flex-1">
              <div className="text-xs text-muted mb-2 tnum">
                {viewing.role === "creator" ? t("contrib.createdAt") : t("contrib.approvedAt")}{fmt(viewing.at)}
              </div>
              {viewing.role === "creator" ? (
                <div className="text-sm text-muted italic">
                  {t("contrib.creatorNote")}
                </div>
              ) : viewing.intro ? (
                <div className="text-sm text-ink whitespace-pre-wrap leading-relaxed">
                  {viewing.intro}
                </div>
              ) : (
                <div className="text-sm text-muted italic">{t("contrib.emptyNote")}</div>
              )}
            </div>
            <div className="flex items-center justify-end px-5 py-3 border-t border-rule">
              <button
                onClick={() => setViewing(null)}
                className="px-4 py-2 text-sm text-muted hover:text-ink"
              >
                {t("common.close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
