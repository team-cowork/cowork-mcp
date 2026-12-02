import assert from "node:assert/strict";
import { createHmac, timingSafeEqual } from "node:crypto";
import { test } from "node:test";
import { bearerToken, validateAccessToken } from "../dist/auth.js";
import { CoworkClient } from "../dist/client.js";

const gateway = new URL("https://gateway.example");
const issuer = "https://cowork.example";
const resource = `${issuer}/mcp`;
const now = () => 10_000;
const audience = [resource, "cowork-gateway"];
const claims = { iss: issuer, sub: "1", aud: audience, exp: 20, token_use: "agent", scope: "workspace:read" };

function sign(payload, key = "test gateway key") {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const unsigned = `${header}.${Buffer.from(JSON.stringify(payload)).toString("base64url")}`;
  return `${unsigned}.${createHmac("sha256", key).update(unsigned).digest("base64url")}`;
}

test("only the Authorization bearer JWT is accepted", () => {
  assert.equal(bearerToken(undefined), undefined);
  assert.equal(bearerToken("Basic abc.def.ghi"), undefined);
  assert.equal(bearerToken("Bearer abc.def.ghi, Bearer a.b.c"), undefined);
  assert.equal(bearerToken("bearer abc.def.ghi"), "abc.def.ghi");
});

test("the same token must pass the gateway signature probe", async () => {
  const check = (token) => validateAccessToken(token, gateway, issuer, resource, async (url, init) => {
    assert.equal(url.href, "https://gateway.example/api/team/teams");
    assert.equal(init.method, "HEAD");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.Authorization, `Bearer ${token}`);
    const expected = sign(claims);
    const valid = timingSafeEqual(Buffer.from(token), Buffer.from(expected));
    return new Response(null, { status: valid ? 403 : 401 });
  }, now);

  assert.equal(await check(sign(claims)), "valid");
  assert.equal(await check(sign(claims, "a different key")), "invalid");
});

test("expired, legacy and other resource tokens are rejected before contacting the gateway", async () => {
  const inspect = async () => assert.fail("request reached the gateway");
  for (const payload of [
    { ...claims, exp: 10 },
    { ...claims, exp: undefined },
    { ...claims, aud: undefined },
    { ...claims, aud: ["cowork-gateway", `${issuer}/different`] },
    { ...claims, aud: [resource] },
    { ...claims, iss: "https://other.example" },
    { ...claims, token_use: undefined },
  ]) {
    assert.equal(await validateAccessToken(sign(payload), gateway, issuer, resource, inspect, now), "invalid");
  }
  assert.equal(await validateAccessToken("a.b.c", gateway, issuer, resource, inspect, now), "invalid");
});

test("unexpected gateway responses fail closed and a JWT can expire during validation", async () => {
  for (const status of [200, 404, 429, 503]) {
    const check = await validateAccessToken(sign(claims), gateway, issuer, resource,
      async () => new Response(null, { status }), now);
    assert.equal(check, "unavailable");
  }
  let time = 10_000;
  const check = await validateAccessToken(sign(claims), gateway, issuer, resource, async () => {
    time = 20_000;
    return new Response(null, { status: 403 });
  }, () => time);
  assert.equal(check, "invalid");
});

test("concurrent cowork requests and retries keep their own user's access token", async () => {
  const headerByPath = new Map();
  const request = async (url, init) => {
    const headers = headerByPath.get(url.pathname) ?? [];
    headerByPath.set(url.pathname, headers);
    headers.push(init.headers.get("authorization"));
    if (headers.length === 1) return new Response(null, { status: 503 });
    return Response.json({ data: [] });
  };
  const first = new CoworkClient(gateway, { accessToken: sign(claims) }, request, async () => {});
  const second = new CoworkClient(gateway, { accessToken: sign({ ...claims, sub: "2" }) }, request, async () => {});
  const firstPath = "/api/channel/teams/1/channels";
  const secondPath = "/api/channel/teams/2/channels";
  await Promise.all([first.request(firstPath, "workspace:read"), second.request(secondPath, "workspace:read")]);
  assert.deepEqual([...headerByPath], [
    [firstPath, Array(2).fill(`Bearer ${sign(claims)}`)],
    [secondPath, Array(2).fill(`Bearer ${sign({ ...claims, sub: "2" })}`)],
  ]);
});

test("a request access token is never exchanged after a gateway 401", async () => {
  let requests = 0;
  const client = new CoworkClient(gateway, { accessToken: sign(claims) }, async (url) => {
    requests++;
    assert.equal(url.pathname, "/api/team/teams");
    return new Response(null, { status: 401 });
  });
  await assert.rejects(client.request("/api/team/teams", "workspace:read"), /Reconnect to cowork/);
  assert.equal(requests, 1);
});

test("only recognized Forbidden reasons report team policy", async () => {
  for (const [body, expected] of [
    [{ data: { reason: "TEAM_AGENT_ACCESS_DISABLED" } }, /disabled agent access/],
    [{ data: { reason: "TEAM_AGENT_WRITE_DISABLED" } }, /disabled agent writes/],
    [{ data: { reason: "UNKNOWN" } }, /Required scope: chat:write/],
    [{ reason: "TEAM_AGENT_WRITE_DISABLED" }, /Required scope: chat:write/],
    [null, /Required scope: chat:write/],
  ]) {
    const client = new CoworkClient(gateway, { accessToken: sign(claims) }, async () => Response.json(body, { status: 403 }));
    await assert.rejects(client.request("/api/chat/chat/channels/2/messages", "chat:write"), expected);
  }
});
