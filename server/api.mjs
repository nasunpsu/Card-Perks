const routes = {
  "GET /api/me": "me",
  "POST /api/bind": "bind",
  "POST /api/request": "request",
  "GET /api/members": "members",
  "POST /api/members": "approve",
  "DELETE /api/members": "remove",
  "GET /api/wallet": "read",
  "PUT /api/wallet": "save",
};
const reply = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "cache-control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
export async function handle(req, env, config, validate, send = fetch) {
  const url = new URL(req.url);
  const op = routes[req.method + " " + url.pathname];
  if (!op) return reply(null, 404);
  const visitor = req.headers.get("oai-authenticated-user-id");
  const address = req.headers.get("oai-authenticated-user-email") || "";
  if (!visitor) return reply(null, 401);
  if (!env.CP_GATEWAY) return reply(null, 503);
  let args = {},
    token;
  if (req.method !== "GET") {
    if (
      req.headers.get("origin") !== url.origin ||
      !req.headers.get("content-type")?.startsWith("application/json")
    )
      return reply(null, 403);
    try {
      if (+req.headers.get("content-length") > 1000000) return reply(null, 413);
      const raw = await req.text();
      if (raw.length > 1000000) return reply(null, 413);
      args = JSON.parse(raw);
      const fields = {
        bind: "token",
        request: "",
        approve: "target",
        remove: "target",
        save: "cards,revision",
      }[op];
      if (
        !args ||
        Array.isArray(args) ||
        typeof args !== "object" ||
        Object.keys(args).sort().join(",") !== fields
      )
        return reply(null, 400);
      if (fields === "target" && typeof args.target !== "string")
        return reply(null, 400);
      if (
        op === "save" &&
        (!Number.isSafeInteger(args.revision) || !validate(args.cards))
      )
        return reply(null, 400);
      if (op === "bind") {
        token = args.token;
        if (typeof token !== "string" || !token.match(/^[\w.-]+$/))
          return reply(null, 400);
        args = {};
      }
    } catch {
      return reply(null, 400);
    }
  }
  try {
    const headers = {
      "content-type": "application/json",
      apikey: config.key,
      "x-cp-gateway": env.CP_GATEWAY,
    };
    if (token) headers.authorization = "Bearer " + token;
    const res = await send(config.url + "/rest/v1/rpc/cp_site", {
      method: "POST",
      redirect: "error",
      headers,
      body: JSON.stringify({ op, visitor, address, args }),
    });
    if (!res.ok)
      return reply(
        null,
        [401, 403, 409, 400].includes(res.status) ? res.status : 502,
      );
    const data = await res.json();
    return reply(op === "me" ? { ...data, email: address } : data);
  } catch {
    return reply(null, 502);
  }
}
