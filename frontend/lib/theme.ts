// 主题（深色 / 浅色 / 跟随系统）引擎。
//
// 设计要点：
// - 用户偏好存在 localStorage 的 "theme" 键，取值 "light" | "dark" | "system"。
// - 实际生效的主题由 resolveTheme 算出：system 时读系统 prefers-color-scheme。
// - 应用方式：给 <html> 加/去 .dark 类（配合 Tailwind v4 的 class 版 dark 变体），
//   同时设置 color-scheme 让原生控件/滚动条跟着变。
// - 防首屏闪烁的内联脚本在 app/layout.tsx 里，逻辑必须与这里保持一致（共用 "theme" 键）。

export type ThemeMode = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "theme";

/** 读取已保存的偏好；非法或未设置时回退到「跟随系统」。 */
export function getStoredTheme(): ThemeMode {
  if (typeof window === "undefined") return "system";
  const v = localStorage.getItem(THEME_STORAGE_KEY);
  return v === "light" || v === "dark" || v === "system" ? v : "system";
}

/** 系统当前是否偏好深色。 */
export function systemPrefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

/** 把偏好解析成实际生效的明暗。 */
export function resolveTheme(mode: ThemeMode): "light" | "dark" {
  return mode === "system" ? (systemPrefersDark() ? "dark" : "light") : mode;
}

/** 把偏好应用到 <html>（不写 localStorage）。 */
export function applyTheme(mode: ThemeMode): void {
  if (typeof document === "undefined") return;
  const effective = resolveTheme(mode);
  const root = document.documentElement;
  root.classList.toggle("dark", effective === "dark");
  root.style.colorScheme = effective;
}

/** 保存偏好并立即应用。 */
export function setTheme(mode: ThemeMode): void {
  if (typeof window !== "undefined") {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  }
  applyTheme(mode);
}
