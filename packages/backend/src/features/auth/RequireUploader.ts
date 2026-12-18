import { HttpStatusCodes } from "@anime-site/common";
import type { Context, MiddlewareHandler } from "hono";
import type { Config } from "@/shared/Config";

export function isUploader(c: Context, config: Config): boolean {
  if (c.get("systemUploader")) return true;
  const uploader = config.uploaderOidcSubject;
  return Boolean(uploader && c.get("oidcIdentity")?.subject === uploader);
}

export function requireUploader(config: Config): MiddlewareHandler {
  return async (c, next) => {
    if (!isUploader(c, config)) {
      return c.json(
        {
          code: "UploaderRequired",
          message: "Only the configured uploader can change the catalog",
        },
        HttpStatusCodes.FORBIDDEN,
      );
    }
    await next();
  };
}
