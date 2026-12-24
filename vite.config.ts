import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(path) {
          if (path.includes("node_modules/@firebase/")) {
            if (path.includes("/firestore/")) return "firestore";
            if (path.includes("/database/")) return "realtime";
            if (path.includes("/auth/")) return "authentication";
            return "firebase-core";
          }
        },
      },
    },
  },
  plugins: [
    react(),
    tailwind(),
    VitePWA({
      manifest: false,
      workbox: {
        importScripts: ["/image-cache.js"],
        globIgnores: ["scenes/**", "thumbs/**"],
        runtimeCaching: [
          {
            urlPattern: /\/(?:scenes|thumbs)\/[^/]+\.webp$/,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "battlefields-v1",
              expiration: { maxEntries: 32 },
            },
          },
        ],
        globPatterns: ["**/*.{html,js,css,woff2,webp}"],
      },
    }),
  ],
});
