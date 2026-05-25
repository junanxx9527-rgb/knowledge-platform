import type { MetadataRoute } from "next";

// PWA 清单：浏览器「安装为应用 / 创建快捷方式」时读取它来生成桌面/开始菜单图标，
// 并以独立窗口（standalone）打开。Next 会自动注入 <link rel="manifest">。
// 图标两套形状、同一标记：圆形（any，与标签页一致）+ 满版橙底白三角（maskable，
// 供系统加圆角遮罩的桌面磁贴用，满版才不会露出透明角）。
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "知识平台",
    short_name: "知识平台",
    description: "模块化知识图谱平台",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ff4f00",
    icons: [
      { src: "/favicon.ico", sizes: "any", type: "image/x-icon" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
