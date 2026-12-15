import { defineConfig } from "astro/config";
import node from "@astrojs/node";
import solid from "@astrojs/solid-js";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
  integrations: [solid()],
  publicDir: "../public",
  devToolbar: { enabled: false },
  vite: {
    plugins: [tailwind()],
    css: { postcss: { plugins: [] } },
    server: { fs: { allow: [".."] } },
  },
});
