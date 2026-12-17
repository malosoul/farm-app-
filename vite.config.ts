import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // 相対パスにしておくと GitHub Pages のサブパス（/farm-app-/）でもそのまま動く
  base: "./",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "農場管理",
        short_name: "農場管理",
        description: "作業日誌・出荷・資材・ToDo をまとめて管理する農場アプリ",
        lang: "ja",
        start_url: ".",
        scope: ".",
        display: "standalone",
        background_color: "#f5f3ec",
        theme_color: "#2f6b3a",
        icons: [
          { src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
          { src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg}"],
        navigateFallback: "index.html",
      },
    }),
  ],
  test: {
    environment: "jsdom",
  },
});
