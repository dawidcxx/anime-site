import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import {
  CONFIG_PRELUDE_PLACEHOLDER,
  invariant,
  isPagePath,
  type RuntimeConfig,
  serializeConfigPrelude,
} from "@anime-site/common";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";

const isProduction = () => process.env["NODE_ENV"] === "production";

export type RenderPage = (
  request: Request,
  template: string,
) => Promise<Response>;

export const serveStaticAssets = (
  absoluteStaticAssetsPath: string,
  runtimeConfig: RuntimeConfig,
  renderPage: RenderPage,
) => {
  invariant(
    isAbsolute(absoluteStaticAssetsPath),
    "serveStaticAssets: absoluteStaticAssetsPath must be an absolute path",
  );
  const indexHtmlPath = resolve(absoluteStaticAssetsPath, "index.html");

  const template = existsSync(indexHtmlPath)
    ? readFileSync(indexHtmlPath, "utf8").replace(
        CONFIG_PRELUDE_PLACEHOLDER,
        () => serializeConfigPrelude(runtimeConfig),
      )
    : null;
  const assetLookupMap =
    template === null
      ? new Map<string, string>()
      : collectStaticAssets(absoluteStaticAssetsPath);
  assetLookupMap.delete("/index.html");

  return createMiddleware(async (ctx, next) => {
    const path = ctx.req.path;
    if (path === "/api" || path.startsWith("/api/")) return next();
    if (ctx.req.method !== "GET" && ctx.req.method !== "HEAD") return next();

    if (isProduction() && path.endsWith(".map")) {
      return ctx.text("Not Found", 404);
    }

    const filePath = assetLookupMap.get(path);
    if (filePath) {
      return serveFile(ctx, filePath, absoluteStaticAssetsPath);
    }
    if (!isPagePath(path)) return next();
    if (template === null) return ctx.text("Missing frontend assets", 404);

    const response = await renderPage(ctx.req.raw, template);
    response.headers.set("Cache-Control", "no-cache");
    return response;
  });
};

function collectStaticAssets(
  absoluteStaticAssetsPath: string,
  assetLookupMap: Map<string, string> = new Map(),
  dirPath?: string,
) {
  for (const entry of readdirSync(dirPath ?? absoluteStaticAssetsPath, {
    withFileTypes: true,
  })) {
    const fullPath = resolve(dirPath ?? absoluteStaticAssetsPath, entry.name);
    if (entry.isDirectory()) {
      collectStaticAssets(absoluteStaticAssetsPath, assetLookupMap, fullPath);
      continue;
    }
    const requestPath = `/${fullPath
      .slice(absoluteStaticAssetsPath.length)
      .replace(/\\/g, "/")
      .replace(/^\/+/, "")}`;
    assetLookupMap.set(requestPath, fullPath);
  }
  return assetLookupMap;
}

type CachedFile = {
  content: Uint8Array;
  etag: string;
};

function createCachedFile(content: Uint8Array): CachedFile {
  return {
    content,
    etag: `"${createHash("sha1").update(content).digest("base64url")}"`,
  };
}

const fileCache = new Map<string, CachedFile>();

async function serveFile(
  ctx: Context,
  filePath: string,
  root: string,
): Promise<Response> {
  if (!isUnderRoot(filePath, root)) {
    return new Response("Not Found", { status: 404 });
  }

  let cached = fileCache.get(filePath);
  if (!cached) {
    let content: Uint8Array;
    try {
      content = await readFile(filePath);
    } catch {
      return new Response("Not Found", { status: 404 });
    }
    cached = createCachedFile(content);
    fileCache.set(filePath, cached);
  }

  const headers: Record<string, string> = {
    "Content-Type": getContentType(filePath),
    "Cache-Control": getCacheControl(filePath, root),
    ETag: cached.etag,
  };

  if (ctx.req.header("If-None-Match") === cached.etag) {
    return new Response(null, { status: 304, headers });
  }

  if (ctx.req.method === "HEAD") {
    return new Response(null, { status: 200, headers });
  }

  return new Response(cached.content, { headers });
}

function getCacheControl(filePath: string, root: string): string {
  if (filePath.endsWith(".html")) {
    return "no-cache";
  }
  const relativePath = relative(root, filePath).replace(/\\/g, "/");
  if (relativePath.startsWith("assets/")) {
    return "public, max-age=31536000, immutable";
  }
  return "public, max-age=3600";
}

const mimeTypes: Record<string, string> = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".mjs": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".map": "application/json",
};

function getContentType(filePath: string): string {
  const dotIdx = filePath.lastIndexOf(".");
  if (dotIdx === -1) return "application/octet-stream";
  return mimeTypes[filePath.slice(dotIdx)] ?? "application/octet-stream";
}

function isUnderRoot(filePath: string, root: string): boolean {
  const rel = relative(root, filePath);
  return !rel.startsWith("..") && !isAbsolute(rel);
}