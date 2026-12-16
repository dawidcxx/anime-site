import type { MemberProfile } from "@anime-site/common";

export type OidcIdentity = {
  issuer: string;
  subject: string;
  displayName: string;
};

export type MemberResolver = (identity: OidcIdentity) => Promise<MemberProfile>;