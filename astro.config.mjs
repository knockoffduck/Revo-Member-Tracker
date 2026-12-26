import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import node from "@astrojs/node";
import solid from "vite-plugin-solid";
import tailwind from "@tailwindcss/vite";

// Replaces @astrojs/solid-js's integration so we can use our own server
// renderer (src/lib/server/solid-renderer.js) with a cheap renderer check.
// Everything else mirrors @astrojs/solid-js's integration config.
function solidRenderer() {
  return {
    name: "@astrojs/solid-js",
    hooks: {
      "astro:config:setup": ({ addRenderer, updateConfig }) => {
        addRenderer({
          name: "@astrojs/solid-js",
          clientEntrypoint: "@astrojs/solid-js/client.js",
          serverEntrypoint: fileURLToPath(
            new URL("./src/lib/server/solid-renderer.js", import.meta.url),
          ),
        });
        updateConfig({
          vite: {
            plugins: [
              solid({ ssr: true }),
              {
                name: "@astrojs/solid:config-environment",
                configEnvironment(environmentName) {
                  return {
                    optimizeDeps: {
                      include:
                        environmentName === "client"
                          ? ["@astrojs/solid-js/client.js"]
                          : [],
                      exclude: ["@astrojs/solid-js/server.js"],
                    },
                  };
                },
              },
            ],
          },
        });
      },
    },
  };
}

export default defineConfig({
  output: "server",
  build: { inlineStylesheets: "always" },
  adapter: node({ mode: "standalone" }),
  integrations: [solidRenderer()],
  devToolbar: { enabled: false },
  security: { checkOrigin: true },
  vite: {
    plugins: [tailwind()],
    css: { postcss: { plugins: [] } },
  },
});
