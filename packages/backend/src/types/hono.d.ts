import type { MemberProfile } from "@anime-site/common";
import type { OidcIdentity } from "@/features/auth/OidcIdentity";
import "hono";

declare module "hono" {
  interface ContextVariableMap {
    requestId: string;
    member: MemberProfile | undefined;
    oidcIdentity: OidcIdentity | undefined;
    systemUploader: boolean | undefined;
  }
}
