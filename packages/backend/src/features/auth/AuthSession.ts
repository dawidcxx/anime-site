import type { Context } from "hono";
import { getSignedCookie, setSignedCookie } from "hono/cookie";
import type { OidcConfig } from "@/shared/OidcConfig";
import type { OidcIdentity } from "./OidcIdentity";

export const authCookieOptions = {
  path: "/",
  secure: true,
  httpOnly: true,
  sameSite: "Lax",
} as const;

const sessionCookie = "__Host-anime-oidc-session";
const sessionMaxAge = 8 * 60 * 60;

type SessionPayload = {
  v: 2;
  iss: string;
  sub: string;
  name: string;
  exp: number;
};

export class AuthSession {
  constructor(private readonly config: OidcConfig) {}

  async isValid(c: Context): Promise<OidcIdentity | null> {
    const raw = await getSignedCookie(
      c,
      this.config.sessionSecret,
      sessionCookie,
    );
    if (!raw) return null;
    try {
      const payload = JSON.parse(
        Buffer.from(raw, "base64url").toString("utf8"),
      ) as Partial<SessionPayload>;
      if (
        payload.v !== 2 ||
        typeof payload.iss !== "string" ||
        typeof payload.sub !== "string" ||
        typeof payload.name !== "string" ||
        typeof payload.exp !== "number" ||
        payload.exp <= Date.now() ||
        !payload.iss ||
        !payload.sub
      ) {
        return null;
      }
      return {
        issuer: payload.iss,
        subject: payload.sub,
        displayName: payload.name || "Member",
      };
    } catch {
      return null;
    }
  }

  async establish(c: Context, identity: OidcIdentity) {
    const payload: SessionPayload = {
      v: 2,
      iss: identity.issuer,
      sub: identity.subject,
      name: identity.displayName,
      exp: Date.now() + sessionMaxAge * 1000,
    };
    const value = Buffer.from(JSON.stringify(payload), "utf8").toString(
      "base64url",
    );
    await setSignedCookie(c, sessionCookie, value, this.config.sessionSecret, {
      ...authCookieOptions,
      maxAge: sessionMaxAge,
    });
  }
}