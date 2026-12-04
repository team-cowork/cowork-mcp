import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { CoworkError } from "./client.js";
import { clientId, discover, exchangeGrant } from "./oauth.js";
import type { SessionStore } from "./session.js";

type LoginScope = "chat:read" | "workspace:read chat:read" | "workspace:read chat:read chat:write";

export function parseLoginScope(args: string[]): LoginScope | undefined {
  if (args.length === 0) return undefined;
  if (args[0] === "login") {
    if (args.length === 1) return "workspace:read chat:read";
    if (args.length === 2 && args[1] === "--write") return "workspace:read chat:read chat:write";
    if (args.length === 3 && args[1] === "--scope" && args[2] === "chat:read") return "chat:read";
  }
  throw new CoworkError("Usage: cowork-mcp [login [--scope chat:read | --write]]");
}

function openBrowser(url: URL) {
  console.error(`Open this address in your browser to sign in:\n${url.href}`);
  const windows = process.platform === "win32";
  const command = process.env.BROWSER || (windows ? "rundll32.exe" : process.platform === "darwin" ? "open" : "xdg-open");
  const args = windows && !process.env.BROWSER ? ["url.dll,FileProtocolHandler", url.href] : [url.href];
  const child = spawn(command, args, { stdio: "ignore", detached: true, windowsHide: true });
  child.on("error", () => console.error("Could not open the browser automatically. Use the address above."));
  child.unref();
}

export function authorizationUrl(endpoint: URL, gateway: URL, redirect: string, state: string, verifier: string, scope: LoginScope) {
  const url = new URL(endpoint);
  const params = {
    response_type: "code", client_id: clientId, redirect_uri: redirect, resource: gateway.href, state,
    code_challenge_method: "S256", code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    scope,
  };
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  return url;
}

export async function login(gateway: URL, store: SessionStore, scope: LoginScope) {
  const endpoints = await discover(gateway);
  const verifier = randomBytes(32).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const redirect = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/callback`);
  let timer: NodeJS.Timeout | undefined;
  try {
    const code = await new Promise<string>((resolve, reject) => {
      timer = setTimeout(() => reject(new CoworkError("Cowork browser login timed out.")), 600_000);
      server.on("request", (req, res) => {
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Referrer-Policy", "no-referrer");
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.setHeader("Connection", "close");
        const url = URL.parse(req.url || "", redirect);
        if (req.method !== "GET" || req.headers.host !== redirect.host || url?.origin !== redirect.origin || url.pathname !== "/callback") {
          res.writeHead(404).end();
          return;
        }
        const params = url.searchParams;
        if (params.getAll("state").length !== 1 || params.get("state") !== state) {
          res.writeHead(400).end("Invalid login state.");
          return;
        }
        if (params.has("error")) {
          res.writeHead(400).end("Sign-in was not approved. You can close this tab.");
          reject(new CoworkError("Cowork sign-in was not approved."));
          return;
        }
        const code = params.get("code");
        if (!code || params.getAll("code").length !== 1) {
          res.writeHead(400).end("Missing or invalid authorization code.");
          return;
        }
        res.end("Authorization received. Return to the terminal to finish signing in.");
        resolve(code);
      });
      openBrowser(authorizationUrl(endpoints.authorize, gateway, redirect.href, state, verifier, scope));
    });
    const session = await exchangeGrant(gateway, endpoints.token.href, {
      grant_type: "authorization_code", code, redirect_uri: redirect.href, code_verifier: verifier,
    });
    await store.save(session);
    console.error(`Signed in to ${gateway.origin}.`);
  } finally {
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();
  }
}
