import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  CONFIG_PRELUDE_PLACEHOLDER,
  isPagePath,
  pickViteConfig,
  type RuntimeConfig,
  serializeConfigPrelude,
} from "@anime-site/common";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

const rootDir = import.meta.dirname;

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, rootDir, "VITE_");

  return {
    appType: "custom",
    plugins: [renderPagesPlugin(pickViteConfig(env)), react(), tailwindcss()],
    server: {
      proxy: {
        "/api": "http://localhost:8080",
      },
    },
    resolve: {
      alias: {
        "@": resolve(import.meta.dirname, "./src"),
      },
    },
    ssr: command === "build" ? { noExternal: true } : undefined,
  };
});

function renderPagesPlugin(runtimeConfig: RuntimeConfig): Plugin {
  return {
    name: "render-pages",
    configureServer(server) {
      // Run after Vite's proxy and asset handlers.
      return () =>
        server.middlewares.use(async (req, res, next) => {
          try {
            if (!req.url || (req.method !== "GET" && req.method !== "HEAD")) {
              return next();
            }
            const url = new URL(req.url, "http://localhost");
            if (!isPagePath(url.pathname)) return next();

            const source = await readFile(
              resolve(rootDir, "index.html"),
              "utf8",
            );
            const template = await server.transformIndexHtml(
              url.pathname,
              source.replace(CONFIG_PRELUDE_PLACEHOLDER, () =>
                serializeConfigPrelude(runtimeConfig),
              ),
            );
            const { renderPage } = await server.ssrLoadModule(
              "/src/entry-server.tsx",
            );
            const response: Response = await renderPage(
              new Request(url, { method: req.method }),
              template,
            );
            res.writeHead(
              response.status,
              Object.fromEntries(response.headers),
            );
            res.end(req.method === "HEAD" ? undefined : await response.text());
          } catch (error) {
            if (error instanceof Error) server.ssrFixStacktrace(error);
            next(error);
          }
        });
    },
  };
}
