import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../server/api.mjs";
const url = "https://example.test";
const env = { CP_GATEWAY: "fake-credential-for-tests" };
const config = { url, key: "publishable" };
const auth = {
  "oai-authenticated-user-id": "trusted",
  "oai-authenticated-user-email": "viewer@example.org",
};
function req(route, method = "GET", body, headers = auth) {
  return new Request(url + "/api/" + route, {
    method,
    headers: { origin: url, "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}
test("worker rejects bypass calls, untrusted origins, impersonation and malformed payloads", async () => {
  for (const [r, code] of [
    [req("wallet", "GET", undefined, {}), 401],
    [
      req("request", "POST", {}, { ...auth, origin: "https://other.test" }),
      403,
    ],
    [req("wallet", "PUT", { revision: 1, cards: [], visitor: "someone" }), 400],
    [req("wallet", "PUT", { revision: 1, cards: [{}] }), 400],
    [req("members", "DELETE", { target: "id", role: "owner" }), 400],
  ]) {
    const out = await handle(
      r,
      env,
      config,
      () => false,
      () => assert.fail("unexpected database request"),
    );
    assert.equal(out.status, code);
  }
});
test("identity is assigned by the gateway and auth token is confined to binding", async () => {
  const out = await handle(
    req("bind", "POST", { token: "a.b.c" }),
    env,
    config,
    null,
    async (u, opts) => {
      assert.equal(opts.headers.authorization, "Bearer a.b.c");
      assert.equal(opts.headers["x-cp-gateway"], env.CP_GATEWAY);
      assert.deepEqual(JSON.parse(opts.body), {
        op: "bind",
        visitor: "trusted",
        address: "viewer@example.org",
        args: {},
      });
      return Response.json(true);
    },
  );
  assert.equal(await out.json(), true);
  assert.match(out.headers.get("cache-control"), /no-store/);
});
test("no upstream details reach callers; version conflict preserved", async () => {
  const out = await handle(
    req("wallet", "PUT", { cards: [], revision: 2 }),
    env,
    config,
    () => true,
    async () => new Response("private detail", { status: 409 }),
  );
  assert.equal(out.status, 409);
  assert.equal(await out.text(), "null");
});
test("built worker serves only browser assets without credentials", async () => {
  const { default: worker } = await import("../build/worker.mjs");
  const fetchAsset = (path) => worker.fetch(new Request(url + path), env);
  for (const path of [
    "/server/api.mjs",
    "/worker.mjs",
    "/.env",
    "/build/worker.mjs",
  ])
    assert.equal((await fetchAsset(path)).status, 404);
  for (const path of [
    "/",
    "/cloud.js",
    "/sdk.js",
    "/config.js",
    "/annual.js",
  ]) {
    const res = await fetchAsset(path);
    assert.equal(res.status, 200);
    assert.ok(
      !/sb_secret_[A-Za-z0-9_-]{16,}|fake-credential-for-tests/.test(
        await res.text(),
      ),
    );
  }
  assert.equal((await fetchAsset("/api/me")).status, 401);
});
test("public feed forwards no credentials and serves bundled fallback", async (t) => {
  const { default: worker } = await import("../build/worker.mjs");
  const requests = [];
  t.mock.method(globalThis, "fetch", async (...args) => {
    requests.push(args);
    throw Error("unavailable");
  });
  const res = await worker.fetch(
    new Request(url + "/quarters.json", { headers: { cookie: "private" } }),
    env,
  );
  assert.equal(res.headers.get("x-fallback"), "1");
  assert.ok((await res.json()).discover);
  assert.equal(requests.length, 1);
  assert.equal(requests[0][1].headers, undefined);
  assert.match(
    requests[0][0],
    /^https:\/\/raw.githubusercontent.com\/nasunpsu\/Card-Perks\//,
  );
});
