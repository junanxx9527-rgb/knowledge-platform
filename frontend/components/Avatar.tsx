"use client";
import { absoluteUrl, CurrentUser } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** 头像组件：有 avatar_url 显示图片，否则用邮箱首字母作占位。
 *  size 单位为 px；默认 28px，正好适配顶栏。 */
export default function Avatar({
  user,
  size = 28,
  className = "",
}: {
  user: Pick<CurrentUser, "email" | "avatar_url" | "nickname"> | null;
  size?: number;
  className?: string;
}) {
  const t = useT();
  if (!user) return null;
  const url = absoluteUrl(user.avatar_url);
  const letter = (user.nickname || user.email || "?").trim().charAt(0).toUpperCase() || "?";
  const style = { width: size, height: size };

  if (url) {
    return (
      <img
        src={url}
        alt={t("common.avatar")}
        style={style}
        className={`rounded-full object-cover border border-rule bg-paper-2 ${className}`}
      />
    );
  }
  return (
    <div
      style={{ ...style, fontSize: Math.round(size * 0.45) }}
      className={`rounded-full flex items-center justify-center bg-paper-2 text-ink border border-rule font-semibold ${className}`}
    >
      {letter}
    </div>
  );
}
