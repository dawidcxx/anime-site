import { assertNotNull } from "@anime-site/common";
import type { Context, MiddlewareHandler } from "hono";
import type { AuthSession } from "./AuthSession";
import type { MemberResolver } from "./OidcIdentity";

export class AuthMiddleware {
  constructor(
    private readonly origin: string,
    private readonly session: AuthSession,
    private readonly resolveMember: MemberResolver,
  ) {}

  loadSession: MiddlewareHandler = async (c, next) => {
    if (c.get("member")) return next();

    try {
      const safeMethod = c.req.method === "GET" || c.req.method === "HEAD";
      const identity = await this.session.isValid(c);
      if (!safeMethod && !identity) return signInRequired(c);
      if (!safeMethod && c.req.header("origin") !== this.origin) {
        return c.text("Request origin is not allowed", 403);
      }
      if (identity) {
        const member = await this.resolveMember(identity);
        c.set("oidcIdentity", identity);
        c.set("member", member);
      }
      await next();
    } finally {
      c.header("Cache-Control", "private, no-store");
    }
  };
}

export function signInRequired(c: Context) {
  return c.json({ message: "Sign-in required" }, 401);
}

export const requireMember: MiddlewareHandler = async (c, next) => {
  if (!c.get("member")) return signInRequired(c);
  await next();
};

/** Call from handlers protected by the session or uploader middleware. */
export function getSignedInMember(c: Context) {
  const member = c.get("member");
  assertNotNull(member);
  return member;
}
