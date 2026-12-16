export type OidcConfig = {
  issuer: URL;
  origin: string;
  clientId: string;
  clientSecret: string;
  sessionSecret: string;
  allowedGroup: string;
};

export function readOidcConfig(env: NodeJS.ProcessEnv): OidcConfig | undefined {
  const keys = [
    "OIDC_ISSUER_URL",
    "OIDC_PUBLIC_ORIGIN",
    "OIDC_CLIENT_ID",
    "OIDC_CLIENT_SECRET",
    "OIDC_SESSION_SECRET",
    "OIDC_ALLOWED_GROUP",
  ] as const;
  if (keys.every((key) => env[key] === undefined)) return;

  function required(key: (typeof keys)[number]) {
    const value = env[key];
    if (!value?.trim() || value.startsWith("REPLACE_WITH_")) {
      throw new Error(`${key} is required for OIDC`);
    }
    return value;
  }
  const issuer = new URL(required("OIDC_ISSUER_URL"));
  const origin = new URL(required("OIDC_PUBLIC_ORIGIN"));
  const sessionSecret = required("OIDC_SESSION_SECRET");
  if (
    issuer.protocol !== "https:" ||
    issuer.username ||
    issuer.password ||
    issuer.search ||
    issuer.hash
  ) {
    throw new Error("OIDC_ISSUER_URL must be an HTTPS issuer URL");
  }
  if (origin.protocol !== "https:" || origin.href !== `${origin.origin}/`) {
    throw new Error("OIDC_PUBLIC_ORIGIN must be an HTTPS origin");
  }
  if (sessionSecret.length < 32) {
    throw new Error("OIDC_SESSION_SECRET must be at least 32 characters");
  }
  return {
    issuer,
    origin: origin.origin,
    clientId: required("OIDC_CLIENT_ID"),
    clientSecret: required("OIDC_CLIENT_SECRET"),
    sessionSecret,
    allowedGroup: required("OIDC_ALLOWED_GROUP"),
  };
}
