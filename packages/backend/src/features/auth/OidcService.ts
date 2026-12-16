import * as oidc from "openid-client";
import type { OidcConfig } from "@/shared/OidcConfig";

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
    const authorizationUrl = oidc.buildAuthorizationUrl(await this.getClient(), {
      redirect_uri: this.callback.href,
      scope: "openid groups",
      code_challenge_method: "S256",
      code_challenge: await oidc.calculatePKCECodeChallenge(login.verifier),
      state: login.state,
      nonce: login.nonce,
    });
    return { login, authorizationUrl };
  }

  async verifyGroup(callbackQuery: string, login: LoginTransaction) {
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
    const groups = tokens.claims()?.groups;
    return Array.isArray(groups) && groups.includes(this.config.allowedGroup);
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
