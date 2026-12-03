import { z } from "zod";
import { CoworkError } from "./client.js";

export const clientId = "urn:cowork:mcp:local";
export const loginHint = "Run cowork-mcp login to sign in.";
export const oauthSession = z.object({
  value: z.string().min(1),
  refreshAt: z.number().finite(),
  refreshToken: z.string().min(1),
  tokenEndpoint: z.string(),
});
export type OAuthSession = z.infer<typeof oauthSession>;

function gatewayEndpoint(raw: string, gateway: URL): URL {
  const url = URL.parse(raw);
  if (!url || url.origin !== gateway.origin || url.username || url.password || url.hash) {
    throw new CoworkError("Invalid cowork OAuth endpoint.");
  }
  return url;
}

export async function discover(gateway: URL) {
  const response = await fetch(new URL("/.well-known/oauth-authorization-server", gateway), {
    redirect: "error", signal: AbortSignal.timeout(10_000),
  }).catch(() => { throw new CoworkError("Could not reach the cowork OAuth server."); });
  const result = z.object({
    issuer: z.literal(gateway.origin), authorization_endpoint: z.string(), token_endpoint: z.string(),
  }).safeParse(response.ok ? await response.json().catch(() => null) : null);
  if (!result.success) throw new CoworkError("Invalid cowork OAuth server metadata.");
  return {
    authorize: gatewayEndpoint(result.data.authorization_endpoint, gateway),
    token: gatewayEndpoint(result.data.token_endpoint, gateway),
  };
}

export class OAuthRequestNotProcessed extends CoworkError {}

export async function exchangeGrant(gateway: URL, endpoint: string, grant: Record<string, string>): Promise<OAuthSession> {
  const started = Date.now();
  const response = await fetch(gatewayEndpoint(endpoint, gateway), {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({ ...grant, client_id: clientId, resource: gateway.href }),
  }).catch((error: unknown) => {
    const cause = error instanceof Error ? error.cause as NodeJS.ErrnoException | undefined : undefined;
    if (["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH", "UND_ERR_CONNECT_TIMEOUT"].includes(cause?.code ?? "")) {
      throw new OAuthRequestNotProcessed("Could not connect to the cowork gateway. Try again when it is reachable.");
    }
    throw new CoworkError(`Could not confirm the cowork token exchange. ${loginHint}`);
  });
  const json = await response.json().catch(() => null);
  if (response.status === 429) throw new OAuthRequestNotProcessed("Cowork rate limit reached (HTTP 429). Try again later.");
  if (!response.ok) throw new CoworkError(`Cowork token exchange failed (HTTP ${response.status}). ${loginHint}`);
  const result = z.object({
    token_type: z.literal("Bearer"), access_token: z.string().min(1),
    refresh_token: z.string().min(1), expires_in: z.number().positive(),
  }).safeParse(json);
  if (!result.success) throw new CoworkError(`Invalid cowork OAuth token response. ${loginHint}`);
  const lifetime = result.data.expires_in * 1_000;
  return {
    value: result.data.access_token, refreshToken: result.data.refresh_token, tokenEndpoint: endpoint,
    refreshAt: started + lifetime - Math.min(30_000, lifetime / 10),
  };
}
