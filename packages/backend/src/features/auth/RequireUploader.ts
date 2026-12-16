import { HttpStatusCodes } from "@anime-site/common";
import type { MiddlewareHandler } from "hono";
import type { Config } from "@/shared/Config";
import type { OidcIdentity } from "./OidcIdentity";

export function isUploader(
  identity: OidcIdentity | undefined,
  config: Config,
): boolean {
  const uploader = config.uploaderOidcSubject;
  return Boolean(uploader && identity?.subject === uploader);
}

export function requireUploader(config: Config): MiddlewareHandler {
  return async (c, next) => {
    if (!isUploader(c.get("oidcIdentity"), config)) {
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