import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const pg = new PGlite();
const id = (n) => "00000000-0000-4000-8000-00000000000" + n;
await pg.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
insert into auth.users values ('${id(1)}','a@example.org',now()),('${id(2)}','b@example.org',now()),('${id(3)}','c@example.org',now());
create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
grant usage on schema auth to authenticated;`);
await pg.exec(
  readFileSync("supabase/migrations/202612270001_wallet.sql", "utf8"),
);
const as = (n) => pg.exec(`set role authenticated;set app.uid='${id(n)}'`);
const query = async (sql) => (await pg.query(sql)).rows;
const write = `select cp_save('${id(1)}',0,'[]')`;
await pg.exec("set role anon");
await assert.rejects(query("select cp_start(false)"), /permission denied/);
await assert.rejects(
  query("select cards from cp_wallets"),
  /permission denied/,
);
await assert.rejects(query(write), /permission denied/);
await as(1);
await query("select cp_start(false)");
await query("select cp_invite('B@example.org')");
await as(3);
await assert.rejects(query("select cp_start(true)"), /No active/);
await query("select cp_start(false)");
await assert.rejects(query(write), /Refresh required/);
assert.deepEqual(await query("select owner_id from cp_wallets"), [
  { owner_id: id(3) },
]);
await assert.rejects(
  query("update cp_wallets set cards='[]'"),
  /permission denied/,
);
await assert.rejects(
  query("select invite_email from cp_wallets"),
  /permission denied/,
);
await pg.exec(
  "reset role;update cp_wallets set expires=now()-interval '1 minute'",
);
await as(2);
await assert.rejects(query("select cp_start(true)"), /No active/);
await as(1);
await query("select cp_invite('b@example.org')");
await pg.exec(
  "reset role;update auth.users set email_confirmed_at=null where email='b@example.org'",
);
await as(2);
await assert.rejects(query("select cp_start(true)"), /No active/);
await pg.exec(
  "reset role;update auth.users set email_confirmed_at=now() where email='b@example.org'",
);
await as(2);
await query("select cp_start(true)");
assert.deepEqual(await query("select owner_id from cp_wallets"), [
  { owner_id: id(1) },
]);
await assert.rejects(query("select cp_invite('c@example.org')"), /Owner only/);
await query(write);
await as(1);
await assert.rejects(query(write), /Refresh required/);
assert.equal((await query("select revision from cp_wallets"))[0].revision, 1);
await assert.rejects(query("select cp_start(false)"), /duplicate key/);
const cards = [{ t: 1, num: "0001", items: [{ name: "Dining", used: 5.25 }] }];
const save = (expected, payload) =>
  pg.query("select cp_save($1,$2,$3) as rev", [
    id(1),
    expected,
    JSON.stringify(payload),
  ]);
assert.equal((await save(1, cards)).rows[0].rev, 2);
await as(2);
assert.deepEqual((await query("select cards from cp_wallets"))[0].cards, cards);
await assert.rejects(save(1, []), /Refresh required/);
await assert.rejects(save(2, {}), /check constraint/);
cards[0].items[0].used = 9;
await save(2, cards);
await as(1);
assert.deepEqual(await query("select cards,revision from cp_wallets"), [
  { cards, revision: 3 },
]);
await as(3);
assert.deepEqual(await query("select cards from cp_wallets"), [{ cards: [] }]);
await pg.close();
console.log("Family permissions and conflict checks passed");
