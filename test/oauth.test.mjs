import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import lockfile from "proper-lockfile";
import { authorizationUrl, parseLoginScope } from "../dist/login.js";
import { discover } from "../dist/oauth.js";
import { SessionStore } from "../dist/session.js";

const gateway = new URL("https://cowork.example/");
const endpoint = new URL("/oauth/token", gateway);
const expired = { value: "old", refreshAt: 0, refreshToken: "once", tokenEndpoint: endpoint.href };
const token = () => Response.json({ access_token: "new", token_type: "Bearer", expires_in: 600, refresh_token: "rotated" });

async function directory(t) {
  const path = await mkdtemp(join(tmpdir(), "cowork-oauth-"));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

test("local login sends the selected scope with S256", () => {
  const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
  const uri = "http://127.0.0.1:43865/callback";
  for (const [args, expectedScope] of [
    [["login"], "workspace:read chat:read"],
    [["login", "--scope", "chat:read"], "chat:read"],
    [["login", "--write"], "workspace:read chat:read chat:write"],
  ]) {
    const scope = parseLoginScope(args);
    const { searchParams: p } = authorizationUrl(new URL("/authorize", gateway), gateway, uri, "test-state", verifier, scope);
    assert.equal(p.get("code_challenge"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    assert.equal(p.get("code_challenge_method"), "S256");
    assert.equal(p.get("redirect_uri"), uri);
    assert.equal(p.get("client_id"), "urn:cowork:mcp:local");
    assert.equal(p.get("resource"), gateway.href);
    assert.equal(p.get("state"), "test-state");
    assert.deepEqual(p.getAll("scope"), [expectedScope]);
  }
});

test("invalid login scope arguments fail before authorization", () => {
  assert.equal(parseLoginScope([]), undefined);
  for (const args of [
    ["login", "--scope"], ["login", "--scope", "read:chat"],
    ["login", "--scope", "chat:read", "--write"], ["login", "--write", "--scope", "chat:read"],
  ]) {
    assert.throws(() => parseLoginScope(args), /Usage: cowork-mcp/);
  }
});

test("discovery keeps OAuth endpoints on the configured gateway", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    issuer: gateway.origin, authorization_endpoint: new URL("/authorize", gateway).href,
    token_endpoint: "https://other.example/token",
  }));
  await assert.rejects(discover(gateway), /Invalid cowork OAuth endpoint/);
});

test("a failed unlock preserves the session result and the original session error", async (t) => {
  const sessions = new SessionStore(gateway, await directory(t));
  await sessions.save(expired);
  t.mock.method(lockfile, "lock", async () => async () => { throw new Error("unlock failed"); });
  const warning = t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async () => token());

  assert.equal((await sessions.access()).value, "new");
  const missing = new SessionStore(gateway, await directory(t));
  await assert.rejects(missing.access(), /No readable session/);
  assert.equal(warning.mock.callCount(), 2);
});

test("two session stores share a rotation even when both receive a 401 for the old access token", async (t) => {
  const dir = await directory(t);
  const first = new SessionStore(gateway, dir);
  const second = new SessionStore(gateway, dir);
  await first.save({ ...expired, refreshAt: Date.now() + 60_000 });
  const refresh = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url.href, endpoint.href);
    assert.equal(init.redirect, "error");
    assert.deepEqual(Object.fromEntries(init.body), {
      grant_type: "refresh_token", refresh_token: "once", client_id: "urn:cowork:mcp:local", resource: gateway.href,
    });
    return token();
  });
  assert.equal((await second.access()).value, "old");
  const results = await Promise.all([first.access("old"), second.access("old")]);
  assert.deepEqual(results.map(s => s.value), ["new", "new"]);
  assert.equal((await second.access()).value, "new");
  assert.equal(refresh.mock.callCount(), 1);
  await assert.rejects(new SessionStore(new URL("https://elsewhere.example"), dir).access(), /cowork-mcp login/);
});

test("a refused or rate-limited refresh can be retried and an indeterminate rotation cannot be replayed", async (t) => {
  const sessions = new SessionStore(gateway, await directory(t));
  await sessions.save(expired);
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    if (++calls === 1) throw new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } });
    if (calls === 2) return new Response(null, { status: 429 });
    throw new Error("Connection closed before the response");
  });
  await assert.rejects(sessions.access(), /Could not connect/);
  await assert.rejects(sessions.access(), /429/);
  await assert.rejects(sessions.access(), /Could not confirm/);
  await assert.rejects(sessions.access(), /cowork-mcp login/);
  assert.equal(calls, 3);
});
