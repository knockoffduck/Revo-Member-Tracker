import { fileURLToPath } from "node:url";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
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

// The Node adapter serves dist/client through its static handler before
// middleware, so hashed assets there are sent uncompressed. Move hashed
// assets behind an app route with precompressed Brotli/gzip variants and
// immutable headers.
const COMPRESSIBLE_ASSET = {
  ".js": true,
  ".mjs": true,
  ".css": true,
  ".svg": true,
  ".json": true,
  ".txt": true,
  ".map": true,
};
async function assetFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = join(dir, entry.name);
      return entry.isDirectory() ? assetFiles(path) : [path];
    }),
  );
  return nested.flat();
}
function compressedStaticAssets() {
  return {
    name: "revo-compressed-static-assets",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        const clientDir = fileURLToPath(dir);
        const source = join(clientDir, "assets");
        const target = join(dirname(clientDir), "client-assets");
        await rm(target, { recursive: true, force: true });
        await mkdir(target, { recursive: true });
        await cp(source, target, { recursive: true });
        // Keep an uncompressed /_astro copy for pages cached by older workers.
        const legacy = join(clientDir, "_astro");
        await rm(legacy, { recursive: true, force: true });
        await cp(source, legacy, { recursive: true });
        await rm(source, { recursive: true, force: true });
        for (const file of await assetFiles(target)) {
          if (!COMPRESSIBLE_ASSET[extname(file)]) continue;
          const raw = await readFile(file);
          if (raw.byteLength < 1024) continue;
          await writeFile(
            file + ".br",
            brotliCompressSync(raw, {
              params: { [constants.BROTLI_PARAM_QUALITY]: 4 },
            }),
          );
          await writeFile(file + ".gz", gzipSync(raw, { level: 6 }));
        }
        logger.info(`Precompressed hashed assets in ${target}`);
      },
    },
  };
}

export default defineConfig({
  output: "server",
  prefetch: { defaultStrategy: "hover" },
  build: { inlineStylesheets: "always", assets: "assets" },
  adapter: node({ mode: "standalone" }),
  integrations: [solidRenderer(), compressedStaticAssets()],
  devToolbar: { enabled: false },
  security: { checkOrigin: true },
  vite: {
    plugins: [tailwind()],
    css: { postcss: { plugins: [] } },
  },
});
