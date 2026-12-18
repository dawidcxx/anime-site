import { isPagePath, signInPath } from "@anime-site/common";
import type { Context, Hono } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { Logger } from "@/lib/Logger";
import type { OidcConfig } from "@/shared/OidcConfig";
import { AuthMiddleware } from "./AuthMiddleware";
import { AuthSession, authCookieOptions } from "./AuthSession";
import type { MemberResolver } from "./OidcIdentity";
import {
  type LoginTransaction,
  OidcService,
  oidcCallbackPath,
} from "./OidcService";

const loginCookie = "__Host-anime-oidc-login";
const loginMaxAge = 10 * 60;
const logger = Logger.for("oidc");

class AuthApi {
  constructor(
    private readonly config: OidcConfig,
    private readonly oidc: OidcService,
    private readonly session: AuthSession,
  ) {}

  startLogin = async (c: Context) => {
    c.header("Cache-Control", "private, no-store");
    if (c.req.method !== "GET") return c.body(null, 405, { Allow: "GET" });
    const fetchMode = c.req.header("sec-fetch-mode");
    if (fetchMode && fetchMode !== "navigate") {
      return c.text("Open the sign-in link in your browser", 400);
    }

    const returnTo = c.req.query("returnTo");
    const origin = this.config.origin;
    const returnUrl =
      returnTo?.startsWith("/") && returnTo.length <= 1024
        ? URL.parse(returnTo, origin)
        : null;
    const returnHref =
      returnUrl?.origin === origin &&
      returnUrl.pathname !== oidcCallbackPath &&
      isPagePath(returnUrl.pathname) &&
      // Keep the signed transaction below the browser's cookie size limit.
      returnUrl.href.length <= 1024
        ? returnUrl.href
        : `${origin}/`;
    const { login, authorizationUrl } = await this.oidc.beginLogin(
      returnHref,
      Date.now() + loginMaxAge * 1000,
    );
    await setSignedCookie(
      c,
      loginCookie,
      JSON.stringify(login),
      this.config.sessionSecret,
      { ...authCookieOptions, maxAge: loginMaxAge },
    );
    return c.redirect(authorizationUrl.href);
  };

  completeLogin = async (c: Context) => {
    c.header("Cache-Control", "private, no-store");
    // HEAD can match GET routes, but must not consume a login transaction.
    if (c.req.method !== "GET") return c.body(null, 405, { Allow: "GET" });
    const signedLogin = await getSignedCookie(
      c,
      this.config.sessionSecret,
      loginCookie,
    );
    if (!signedLogin)
      return c.text("Sign-in session is missing or expired", 401);
    deleteCookie(c, loginCookie, authCookieOptions);

    try {
      const login: LoginTransaction = JSON.parse(signedLogin);
      if (login.expiresAt <= Date.now()) {
        return c.text("Sign-in session expired", 401);
      }
      const identity = await this.oidc.verifyLogin(
        new URL(c.req.url).search,
        login,
      );
      if (!identity) {
        return c.text("You do not have access to this site", 403);
      }
      await this.session.establish(c, identity);
      return c.redirect(login.returnTo);
    } catch (error) {
      logger.warn("OIDC callback failed", {
        type: error instanceof Error ? error.name : "unknown",
      });
      return c.text("Sign-in failed", 401);
    }
  };
}

export function mountAuth(
  app: Hono,
  config: OidcConfig,
  resolveMember: MemberResolver,
) {
  const session = new AuthSession(config);
  const authApi = new AuthApi(config, new OidcService(config), session);
  const authMiddleware = new AuthMiddleware(
    config.origin,
    session,
    resolveMember,
  );

  app.get(signInPath, authApi.startLogin);
  app.get(oidcCallbackPath, authApi.completeLogin);
  app.use("*", authMiddleware.loadSession);
}
