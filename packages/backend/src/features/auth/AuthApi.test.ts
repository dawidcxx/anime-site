import { expect, spyOn, test } from "bun:test";
import { uuidFromString } from "@anime-site/common";
import { Hono } from "hono";
import { calculatePKCECodeChallenge } from "openid-client";
import { readOidcConfig } from "@/shared/OidcConfig";
import { mountAuth } from "./AuthApi";

test("disables OIDC only when all settings are absent", () => {
  expect(readOidcConfig({})).toBeUndefined();
  expect(() =>
    readOidcConfig({
      OIDC_ISSUER_URL: "https://issuer.example/",
      OIDC_PUBLIC_ORIGIN: "https://anime.example",
      OIDC_SESSION_SECRET: "REPLACE_WITH_RANDOM_BASE64_COOKIE_SECRET",
    }),
  ).toThrow("OIDC_SESSION_SECRET is required");
});

test("gates the app and only starts a session for a verified group member", async () => {
  const issuer = new URL("https://issuer.example/");
  const origin = "https://anime.example";
  const clientId = "anime";
  const allowedGroup = "anime-site";
  const app = new Hono();
  mountAuth(
    app,
    {
      issuer,
      origin,
      clientId,
      clientSecret: "client secret",
      allowedGroup,
      sessionSecret: "dev-only-session-secret-of-at-least-32-characters",
    },
    async (identity) => ({
      id: uuidFromString("11111111-1111-4111-8111-111111111111"),
      displayName: identity.displayName,
      createdAt: new Date(),
    }),
  );
  app.get("/design", (c) => c.text("design page"));
  app.post("/api/todos", (c) => c.text("created"));

  const keys = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const jwk = {
    ...(await crypto.subtle.exportKey("jwk", keys.publicKey)),
    alg: "RS256",
    kid: "test",
  };
  let authorization: URL;
  const originalFetch = globalThis.fetch;
  const mockFetch = spyOn(globalThis, "fetch");
  const issuerFetch = async (...[input, init]: Parameters<typeof fetch>) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.origin !== issuer.origin) return originalFetch(input, init);
    switch (url.pathname) {
      case "/.well-known/openid-configuration":
        return Response.json({
          issuer: issuer.href,
          authorization_endpoint: new URL("authorize", issuer),
          token_endpoint: new URL("token", issuer),
          jwks_uri: new URL("jwks", issuer),
          id_token_signing_alg_values_supported: ["RS256"],
          code_challenge_methods_supported: ["S256"],
        });
      case "/jwks":
        return Response.json({ keys: [jwk] });
      case "/token": {
        const body = new URLSearchParams(String(init?.body));
        expect(body.get("redirect_uri")).toBe(`${origin}/oauth2/callback`);
        expect(
          await calculatePKCECodeChallenge(body.get("code_verifier")!),
        ).toBe(authorization.searchParams.get("code_challenge") ?? "");
        const now = Math.floor(Date.now() / 1000);
        const claims = {
          iss: issuer.href,
          aud: clientId,
          sub: "test-user",
          nonce: authorization.searchParams.get("nonce"),
          iat: now,
          exp: now + 60,
          groups: body.get("code") === "member" ? [allowedGroup] : [],
        };
        const payload = `${encode({ alg: "RS256", kid: "test" })}.${encode(claims)}`;
        const signature = await crypto.subtle.sign(
          "RSASSA-PKCS1-v1_5",
          keys.privateKey,
          new TextEncoder().encode(payload),
        );
        return Response.json({
          access_token: "unused",
          token_type: "Bearer",
          id_token: `${payload}.${Buffer.from(signature).toString("base64url")}`,
        });
      }
      default:
        throw new Error(`Unexpected issuer URL: ${url.pathname}`);
    }
  };
  mockFetch.mockImplementation(
    Object.assign(issuerFetch, { preconnect: originalFetch.preconnect }),
  );

  async function signIn(code: string, mismatchedState = false) {
    const start = await app.request(`${origin}/design?tab=components`);
    expect(start.status).toBe(302);
    authorization = new URL(start.headers.get("location")!);
    expect(authorization.origin).toBe(issuer.origin);
    const callback = new URL("/oauth2/callback", origin);
    callback.searchParams.set(
      "state",
      mismatchedState ? "wrong" : authorization.searchParams.get("state")!,
    );
    callback.searchParams.set("code", code);
    return app.request(callback, { headers: { cookie: firstCookie(start) } });
  }

  try {
    const missingLogin = await app.request(`${origin}/oauth2/callback`);
    expect(missingLogin.status).toBe(401);
    expect(missingLogin.headers.get("cache-control")).toBe("private, no-store");
    const headCallback = await app.request(`${origin}/oauth2/callback`, {
      method: "HEAD",
    });
    expect(headCallback.status).toBe(302);
    expect(
      (await app.request(`${origin}/api/todos`, { method: "POST" })).status,
    ).toBe(401);
    expect(
      (
        await app.request(`${origin}/design`, {
          headers: { "sec-fetch-mode": "cors" },
        })
      ).status,
    ).toBe(401);
    expect((await signIn("member", true)).status).toBe(401);
    expect((await signIn("non-member")).status).toBe(403);

    const callback = await signIn("member");
    expect(callback.status).toBe(302);
    expect(callback.headers.get("location")).toBe(
      `${origin}/design?tab=components`,
    );
    const session = callback.headers
      .getSetCookie()
      .find((value) => value.startsWith("__Host-anime-oidc-session="))!;
    expect(session).toContain("Secure");
    expect(session).toContain("HttpOnly");
    const cookie = session.split(";")[0]!;
    const page = await app.request(`${origin}/design`, { headers: { cookie } });
    expect(await page.text()).toBe("design page");
    expect(page.headers.get("cache-control")).toBe("private, no-store");
    expect(
      (
        await app.request(`${origin}/api/todos`, {
          method: "POST",
          headers: { cookie, origin: "https://other.example" },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request(`${origin}/api/todos`, {
          method: "POST",
          headers: { cookie, origin },
        })
      ).status,
    ).toBe(200);
  } finally {
    mockFetch.mockRestore();
  }
});

function firstCookie(response: Response) {
  return response.headers.getSetCookie()[0]!.split(";")[0]!;
}

function encode(value: object) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}