import * as oidc from "openid-client";
import type { OidcConfig } from "@/shared/OidcConfig";
import type { OidcIdentity } from "./OidcIdentity";

export const oidcCallbackPath = "/oauth2/callback";

export type LoginTransaction = {
  state: string;
  nonce: string;
  verifier: string;
  returnTo: string;
  expiresAt: number;
};

export class OidcService {
  private readonly callback: URL;
  private discovery?: Promise<oidc.Configuration>;

  constructor(private readonly config: OidcConfig) {
    this.callback = new URL(oidcCallbackPath, config.origin);
  }

  async beginLogin(returnTo: string, expiresAt: number) {
    const login: LoginTransaction = {
      state: oidc.randomState(),
      nonce: oidc.randomNonce(),
      verifier: oidc.randomPKCECodeVerifier(),
      returnTo,
      expiresAt,
    };
    const authorizationUrl = oidc.buildAuthorizationUrl(
      await this.getClient(),
      {
        redirect_uri: this.callback.href,
        scope: "openid groups",
        code_challenge_method: "S256",
        code_challenge: await oidc.calculatePKCECodeChallenge(login.verifier),
        state: login.state,
        nonce: login.nonce,
      },
    );
    return { login, authorizationUrl };
  }

  async verifyLogin(
    callbackQuery: string,
    login: LoginTransaction,
  ): Promise<OidcIdentity | undefined> {
    const callbackUrl = new URL(this.callback);
    callbackUrl.search = callbackQuery;
    const tokens = await oidc.authorizationCodeGrant(
      await this.getClient(),
      callbackUrl,
      {
        expectedState: login.state,
        expectedNonce: login.nonce,
        pkceCodeVerifier: login.verifier,
        idTokenExpected: true,
      },
    );
    const claims = tokens.claims();
    if (!claims) return undefined;
    const groups = claims.groups;
    if (!Array.isArray(groups) || !groups.includes(this.config.allowedGroup)) {
      return undefined;
    }
    if (typeof claims.sub !== "string" || claims.sub.length === 0) {
      return undefined;
    }
    const issuer =
      typeof claims.iss === "string" && claims.iss.length > 0
        ? claims.iss
        : this.config.issuer.href;
    return {
      issuer,
      subject: claims.sub,
      displayName: pickDisplayName(claims),
    };
  }

  private getClient() {
    this.discovery ??= oidc
      .discovery(
        this.config.issuer,
        this.config.clientId,
        this.config.clientSecret,
        undefined,
        { execute: [oidc.enableNonRepudiationChecks] },
      )
      .catch((error: unknown) => {
        this.discovery = undefined;
        throw error;
      });
    return this.discovery;
  }
}

function pickDisplayName(claims: Record<string, unknown>): string {
  const candidates: unknown[] = [
    claims.preferred_username,
    claims.name,
    claims.nickname,
    [claims.given_name, claims.family_name].filter(Boolean).join(" "),
    claims.given_name,
  ];
  for (const candidate of candidates) {
    if (
      typeof candidate === "string" &&
      candidate.trim().length > 0 &&
      !candidate.includes("@")
    ) {
      return candidate.trim().slice(0, 100);
    }
  }
  return "Member";
}