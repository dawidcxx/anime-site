import type { Context } from "hono";
import { getSignedCookie, setSignedCookie } from "hono/cookie";
import type { OidcConfig } from "@/shared/OidcConfig";

export const authCookieOptions = {
  path: "/",
  secure: true,
  httpOnly: true,
  sameSite: "Lax",
} as const;

const sessionCookie = "__Host-anime-oidc-session";
const sessionMaxAge = 8 * 60 * 60;

export class AuthSession {
  private readonly prefix: string;

  constructor(private readonly config: OidcConfig) {
    this.prefix = `session:${config.allowedGroup}:`;
  }

  async isValid(c: Context) {
    const session = await getSignedCookie(
      c,
      this.config.sessionSecret,
      sessionCookie,
    );
    if (!session || !session.startsWith(this.prefix)) return false;
    const expiresAt = Number(session.slice(this.prefix.length));
    return Number.isFinite(expiresAt) && expiresAt > Date.now();
  }

  async establish(c: Context) {
    await setSignedCookie(
      c,
      sessionCookie,
      `${this.prefix}${Date.now() + sessionMaxAge * 1000}`,
      this.config.sessionSecret,
      { ...authCookieOptions, maxAge: sessionMaxAge },
    );
  }
}
