import { z } from "zod";

const claimsSchema = z.object({
  token_use: z.literal("agent"),
  iss: z.string(),
  aud: z.array(z.string()),
  exp: z.int(),
  sub: z.string().regex(/^\d+$/),
});

export function bearerToken(authorization: string | undefined): string | undefined {
  return /^Bearer +([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(authorization ?? "")?.[1];
}

export async function validateAccessToken(
  token: string, gateway: URL, issuer: string, resource: string, fetchRequest = fetch, now = Date.now,
): Promise<"valid" | "invalid" | "unavailable"> {
  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
  } catch {
    return "invalid";
  }
  const claims = claimsSchema.safeParse(payload);
  if (!claims.success || claims.data.iss !== issuer || claims.data.exp <= now() / 1000
    || !claims.data.aud.includes(resource) || !claims.data.aud.includes("cowork-gateway")) {
    return "invalid";
  }

  // The gateway verifies the signed JWT before its agent scope filter. HEAD on this protected
  // route is outside every agent scope, so only an authenticated agent JWT gets the scope 403.
  const response = await fetchRequest(new URL("/api/team/teams", gateway), {
    method: "HEAD",
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error",
    signal: AbortSignal.timeout(5_000),
  }).catch(() => undefined);
  if (response?.status === 401) return "invalid";
  if (response?.status !== 403) return "unavailable";
  return claims.data.exp > now() / 1000 ? "valid" : "invalid";
}
