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
await as(1);
await query("select cp_start(false)");
await query("select cp_invite('B@example.org')");
await as(3);
await assert.rejects(query("select cp_start(true)"), /No active/);
await query("select cp_start(false)");
await assert.rejects(query(write), /Refresh required/);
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
await pg.close();
console.log("Family permissions and conflict checks passed");
