"use client";
import { useEffect } from "react";
import { applyTheme, getStoredTheme } from "@/lib/theme";

/**
 * 挂在根布局里的全局主题守护：
 * - 挂载时按已保存偏好同步一次（兜底，正常情况下内联脚本已设好）。
 * - 当偏好为「跟随系统」时，监听系统明暗变化并实时跟随。
 * 本身不渲染任何 DOM。
 */
export default function ThemeWatcher() {
  useEffect(() => {
    applyTheme(getStoredTheme());

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      if (getStoredTheme() === "system") applyTheme("system");
    };
    mq.addEventListener("change", onSystemChange);
    return () => mq.removeEventListener("change", onSystemChange);
  }, []);

  return null;
}
