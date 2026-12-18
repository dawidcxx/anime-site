import { createHash, timingSafeEqual } from "node:crypto";
import type { MemberProfile } from "@anime-site/common";
import type { MiddlewareHandler } from "hono";
import { signInRequired } from "./AuthMiddleware";

export function systemTokenAuth(
  tokens: readonly string[],
  member?: MemberProfile,
): MiddlewareHandler {
  const hashes = tokens.map(hashToken);

  return async (c, next) => {
    const authorization = c.req.header("authorization");
    if (authorization === undefined) return next();

    c.header("Cache-Control", "private, no-store");
    const token = /^Bearer +([A-Za-z0-9._~+/-]+=*)$/i.exec(authorization)?.[1];
    if (!member || !token) return signInRequired(c);

    const hash = hashToken(token);
    if (!hashes.some((expected) => timingSafeEqual(expected, hash))) {
      return signInRequired(c);
    }

    // A System token sets the member only; uploader checks require an OIDC identity.
    c.set("member", member);
    await next();
  };
}

function hashToken(token: string): Buffer {
  return createHash("sha256").update(token).digest();
}
