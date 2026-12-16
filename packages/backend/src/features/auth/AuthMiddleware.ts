import type { Context, MiddlewareHandler } from "hono";
import type { AuthSession } from "./AuthSession";
import type { MemberResolver } from "./OidcIdentity";

export class AuthMiddleware {
  constructor(
    private readonly origin: string,
    private readonly session: AuthSession,
    private readonly startLogin: (c: Context) => Promise<Response>,
    private readonly resolveMember: MemberResolver,
  ) {}

  requireSession: MiddlewareHandler = async (c, next) => {
    try {
      const safeMethod = c.req.method === "GET" || c.req.method === "HEAD";
      const identity = await this.session.isValid(c);
      if (identity) {
        const member = await this.resolveMember(identity);
        c.set("oidcIdentity", identity);
        c.set("member", member);
        if (!safeMethod && c.req.header("origin") !== this.origin) {
          return c.text("Request origin is not allowed", 403);
        }
        await next();
        return;
      }

      if (c.req.path === "/api" || c.req.path.startsWith("/api/")) {
        return c.json({ message: "Sign-in required" }, 401);
      }
      const fetchMode = c.req.header("sec-fetch-mode");
      if (!safeMethod || (fetchMode && fetchMode !== "navigate")) {
        return c.text("Sign-in required", 401);
      }
      return await this.startLogin(c);
    } finally {
      c.header("Cache-Control", "private, no-store");
    }
  };
}