import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";

// Load the same classic scripts as index.html, without credentials or network.
function app() {
  const nodes = {},
    storage = new Map(),
    alerts = [],
    calls = [];
  const document = {
    body: {},
    addEventListener() {},
    querySelector(key) {
      return (nodes[key] ??= {
        addEventListener() {},
        close() {
          this.open = false;
        },
        showModal() {
          this.open = true;
        },
      });
    },
  };
  const context = vm.createContext({
    document,
    structuredClone,
    TextEncoder,
    setInterval() {},
    cloudConfig: {},
    alert: (m) => alerts.push(m),
    localStorage: {
      getItem: (k) => storage.get(k),
      setItem: (k, v) => storage.set(k, v),
    },
  });
  const run = (source) => vm.runInContext(source, context);
  for (const file of [
    "periods.js",
    "storage.js",
    "backup.js",
    "cloud.js",
    "catalog.js",
    "annual.js",
    "quarters.js",
    "picker.js",
    "app.js",
  ])
    vm.runInContext(readFileSync(file, "utf8"), context, { filename: file });
  const remote = {
    owner_id: "family",
    revision: 3,
    cards: structuredClone(run("db")),
  };
  const api = {
    from(table) {
      assert.equal(table, "cp_wallets");
      return this;
    },
    select(cols) {
      assert.equal(cols, "owner_id,cards,revision");
      return this;
    },
    maybeSingle: async () => ({ data: structuredClone(remote) }),
    rpc: async (name, args) => {
      calls.push([name, structuredClone(args)]);
      return { data: 4 };
    },
  };
  context.mock = api;
  run(`api=async(path,method,args)=>{
 if(!method)return (await mock.maybeSingle()).data
 const result=await mock.rpc(path,args)
 if(result.error)throw result.error
 return result.data
 }`);
  return { run, api, remote, storage, calls, alerts, nodes, document };
}
test("each template has one issuer, card image, link and valid defaults", () => {
  const { run } = app();
  const ids = Array.from(run("issuers.flatMap(x=>x[1])")).sort((a, b) => a - b);
  assert.deepEqual(
    ids,
    Array.from({ length: run("templates.length") }, (_, i) => i),
  );
  for (const i of ids) {
    assert.ok(existsSync(run("templates[" + i + "][1]") + ".png"));
    assert.ok(run("official[" + i + "]"));
    assert.ok(run("validCards([card(" + i + ',1,"0001",date(90))])'));
    assert.equal(run("updates(card(" + i + ',1,"0001",date(90))).length'), 0);
  }
});
test("partial credit survives completion, undo and demo save without RPC", () => {
  const { run, storage, calls } = app();
  run("db[0].items[0].used=3.25;toggle(0,0)");
  assert.equal(run("db[0].items[0].used"), 10);
  run("toggle(0,0)");
  assert.equal(JSON.parse(storage.get("perks-v1"))[0].items[0].used, 3.25);
  assert.equal(calls.length, 0);
});
test("template merge preserves partial usage, hidden status and history", () => {
  const { run } = app();
  run(
    'const c=db[1];c.items.length=2;const b=c.items[1];b.hidden=true;b.history=[{used:11,value:300,end:"2022-06-30"}];const before=JSON.stringify(b);updates(c).forEach(x=>x.apply())',
  );
  assert.ok(
    run(
      "c.items.length>2 && JSON.stringify(c.items[1])===before && updates(c).length===0",
    ),
  );
});
test("cloud snapshot and local editing are isolated; writes include expected revision", async () => {
  const { run, calls, storage } = app();
  const demoSnapshot = [...storage];
  await run("loadWallet()");
  run("db[0].items[0].used=6.5");
  assert.equal(run("wallet.cards[0].items[0].used"), 0);
  await run("save()");
  assert.equal(calls.length, 1);
  const [[name, args]] = calls;
  assert.equal(name, "wallet");
  assert.equal(args.family, undefined);
  assert.equal(args.revision, 3);
  assert.equal(args.cards[0].items[0].used, 6.5);
  assert.equal(run("wallet.revision"), 4);
  assert.deepEqual([...storage], demoSnapshot);
});
for (const mode of ["offline", "conflict", "invalid"])
  test(mode + " rejects changes and restores the last snapshot", async () => {
    const { run, api, nodes, document } = app();
    await run("loadWallet()");
    const old = run("JSON.stringify(db)");
    let requests = 0;
    api.rpc = async () => {
      requests++;
      if (mode === "offline") throw Error("offline");
      return { error: Error("Refresh required") };
    };
    run(mode === "invalid" ? 'db[0].num="123456789"' : "db[0].fee=99");
    await run("save()");
    assert.equal(requests, mode === "invalid" ? 0 : 1);
    assert.equal(run("JSON.stringify(db)"), old);
    assert.equal(run("wallet.revision"), 3);
    assert.match(nodes.dialog.innerHTML, /保存未确认/);
    assert.equal(document.body.inert, false);
  });
test("invalid cloud payload cannot replace an open wallet", async () => {
  const { run, remote, alerts } = app();
  await run("loadWallet()");
  remote.cards[0].items[0].used = -1;
  await run("loadWallet()");
  assert.equal(run("db[0].items[0].used"), 0);
  assert.match(alerts[0], /格式异常/);
});
test("double save sends a single request", async () => {
  const { run, calls } = app();
  await run("loadWallet()");
  await run("Promise.all([save(),save()])");
  assert.equal(calls.length, 1);
});
test("calendar boundaries include DST transitions, leap anniversaries and archived cards", () => {
  const { run } = app();
  for (const day of ["2026-03-08", "2026-11-01", "2028-02-29"]) {
    assert.equal(
      run('days("' + day + '")-days("' + day.slice(0, 8) + '01")'),
      Number(day.slice(-2)) - 1,
    );
  }
  assert.equal(run('periodEnd("2027-02-27",99,"2028-02-29")'), "2027-02-27");
  assert.equal(run('periodEnd("2027-02-28",99,"2028-02-29")'), "2028-02-28");
  assert.equal(run('endOfPeriod("2027-12-31",12)'), "2027-12-31");
  assert.equal(
    run('db[1].archived=true;updatePeriods([db[1]],"2050-01-01")'),
    false,
  );
});
test("statistics exclude hidden credits, archived cards, passes and spending goals", () => {
  const { run, nodes } = app();
  run(`db[0].items=[
 {value:20,used:5,end:date(1)},
 {value:90,used:70,hidden:true,end:date(2)},
 {value:5,used:2,kind:'次',end:date(3)},
 {value:5000,used:3000,kind:'spend',end:date(4)}
 ].map(b=>({...b,name:'test'}))
 db[2].archived=true;person=1;page=4;render()`);
  assert.ok(nodes.main.innerHTML.includes("$5 / $20"));
  assert.ok(nodes.main.innerHTML.includes("年费合计 $325"));
});
test("rollover saves exactly once when loading an old cloud period", async () => {
  const { run, remote, calls } = app();
  Object.assign(remote.cards[0].items[0], { end: "2020-01-31", used: 4 });
  await run("loadWallet()");
  assert.equal(calls.length, 1);
  const item = calls[0][1].cards[0].items[0];
  assert.equal(item.used, 0);
  assert.equal(item.history.at(-1).used, 4);
  remote.cards = calls[0][1].cards;
  remote.revision = 4;
  await run("loadWallet()");
  assert.equal(calls.length, 1);
});
test("backup roundtrip includes every template, history, archived cards and SUB", () => {
  const { run } = app();
  run(
    'db.push(...templates.map((_,i)=>card(i,1,"0001",date(300))));db[0].archived=true;db[0].items[0].history=[{used:4,value:10,end:"2024-02-29"}]',
  );
  assert.ok(
    run(
      "JSON.stringify(parseWallet(exportWallet()).cards)===JSON.stringify(db)",
    ),
  );
});
test("backup rejects invalid values, unsupported versions and mixed scopes", () => {
  const { run } = app();
  for (const change of [
    "x.version=3",
    'x.scope="family"',
    'x.cards[0].renew="2026-02-30"',
    "x.cards[0].items[0].used=1000",
    'x.cards[0].num="00000000"',
    "x.cards[0].tier={}",
    'x.cards[0].items[0].hidden="false"',
  ]) {
    assert.throws(() =>
      run(
        "(()=>{const x=JSON.parse(exportWallet());" +
          change +
          ";parseWallet(JSON.stringify(x))})()",
      ),
    );
  }
  assert.throws(() => run('parseWallet("{")'));
  assert.throws(() => run('parseWallet("x".repeat(2000001))'));
});
test("conflicting restore preserves wallet; successful retry uses current revision", async () => {
  const { run, api } = app();
  await run("loadWallet()");
  const previous = run("JSON.stringify(db)");
  api.rpc = async () => ({ error: Error("Refresh required") });
  await assert.rejects(run("replaceWallet(db.slice(1),wallet)"));
  assert.equal(run("JSON.stringify(db)"), previous);
  assert.equal(run("wallet.revision"), 3);
  api.rpc = async () => ({ data: 4 });
  await run("replaceWallet(db.slice(1),wallet)");
  assert.ok(run("db.length===2&&wallet.cards.length===2&&wallet.revision===4"));
});
test("hide completed keeps partial credits visible and leaves totals unchanged", () => {
  const { run, nodes, storage } = app();
  run("page=2;changeUsedFilter(true)");
  assert.equal(storage.get("perks-hide-used"), "1");
  assert.ok(!nodes.main.innerHTML.includes("撤销使用"));
  assert.ok(nodes.main.innerHTML.includes("Hotel Credit"));
  run("changeUsedFilter(false)");
  assert.ok(nodes.main.innerHTML.includes("撤销使用"));
});
test("renewal date splits a single monthly benefit, supports zero value and independent annual fees", () => {
  const { run } = app();
  run(`const c=card(1,1,'0001','2026-04-15'), b=c.items[0];db=[c]
 c.years={2022:{fee:5,choice:1,note:""},2023:{fee:0,choice:0,note:""}}
 const tx=(day,amount,actual)=>({day,amount,actual,note:""})
 postEntry(c,b,tx("2023-04-14",6,4.25))
 postEntry(c,b,tx("2023-04-15",5,0))
 postEntry(c,b,tx("2023-04-16",3,3))`);
  assert.equal(run("annualReport(c,2022).net"), -0.75);
  assert.equal(run("annualReport(c,2022).rate"), 85);
  assert.equal(run("annualReport(c,2023).rate"), null);
  assert.equal(run("annualReport(c,2023).net"), 3);
  assert.equal(run("annualReport(c,2021).net"), null);
  assert.throws(() => run('postEntry(c,b,tx("2023-04-16",2,2))'));
  run('postEntry(c,b,tx("2023-04-16",4,1),b.history[0].entries[2])');
  assert.equal(run("b.history[0].used"), 15);
  assert.equal(run("annualReport(c,2023).net"), 1);
  run("removeEntry(b.history[0],b.history[0].entries[2])");
  assert.equal(run("annualReport(c,2023).net"), 0);
  assert.ok(
    run(
      "JSON.stringify(parseWallet(exportWallet()).cards)===JSON.stringify(db)",
    ),
  );
});
test("v1 is undated until confirmed; no duplicate usage; rollover preserves values", () => {
  const { run } = app();
  run(`const x=JSON.parse(exportWallet());x.version=1;db=parseWallet(JSON.stringify(x)).cards
 const c=db[1],b=c.items[1], y=feeYear(c);b.hidden=true`);
  assert.equal(run("annualReport(c,y).actual"), 0);
  assert.equal(run("annualReport(c,y).pending"), 1);
  run(
    'postEntry(c,b,{day:date(0),amount:175,actual:90,note:"hotel"},undefined,b)',
  );
  assert.equal(run("b.used"), 175);
  assert.equal(run("annualReport(c,y).pending"), 0);
  run('updatePeriods(db,"2050-01-01")');
  assert.equal(run("b.used"), 0);
  assert.equal(run("annualReport(c,y).actual"), 90);
  assert.ok(run("validCards(db)"));
});
test("unit redemptions count only assigned value; spending and SUB excluded", () => {
  const { run } = app();
  run(`const c=card(3,1,'9999',date(100)), b=c.items.find(units)
 quickUse(b); b.entries[0].actual=260;c.sub={goal:4000,spent:4000};c.items.find(spending).used=25000`);
  assert.equal(run("annualReport(c).actual"), 260);
  run("quickUse(b)");
  assert.equal(run("annualReport(c).actual"), 0);
});
test("failed save rolls back transactions and recorded fees together", async () => {
  const { run, api } = app();
  await run("loadWallet()");
  const original = run("JSON.stringify(db)");
  api.rpc = async () => ({ error: Error("version conflict") });
  await run(
    'quickUse(db[0].items[0]);db[0].years={[feeYear(db[0])]:{fee:5,choice:2,note:"test"}};save()',
  );
  assert.equal(run("JSON.stringify(db)"), original);
});
test("invalid dated records cannot be restored", () => {
  const { run } = app();
  run("quickUse(db[0].items[0]);db[0].items[0].entries[0].actual=-1");
  assert.throws(() => run("parseWallet(exportWallet())"));
  run(
    'db[0].items[0].entries[0].actual=0;db[0].items[0].entries[0].day="2026-02-30"',
  );
  assert.throws(() => run("parseWallet(exportWallet())"));
});
test("quarter dates, manual overrides, per-card activation and backup", () => {
  const { run } = app();
  assert.equal(run('quarterKey("2026-12-31",1)'), "2027-Q1");
  assert.equal(run('quarterKey("2027-04-01")'), "2027-Q2");
  run(`db=[5,6,7,16].map((t,i)=>card(t,1,"000"+i,date(45)));
 const nowQ=quarterKey(date(0)), nxtQ=quarterKey(date(0),1);
 mergeQuarters({chase:{[nowQ]:{categories:["<b>Food"],checked:date(0)},[nxtQ]:{categories:["Future"],checked:date(0)}}});
 mergeQuarters({chase:{[nowQ]:{categories:["stale"],checked:date(-5)}},discover:{[nowQ]:{categories:["invalid"],checked:"2026-02-31"}}});
 markQuarter(0,0)`);
  assert.ok(run("db[0].items[0].enrolled&&!db[1].items[0].enrolled"));
  const html = run("quarterPanel(db)");
  assert.match(html, /&lt;b>Food/);
  assert.match(html, /Future/);
  assert.match(html, /Discover it/);
  assert.doesNotMatch(html, /Unlimited|invalid|stale/);
  run('db[0].items[0].customCategories="local";parseWallet(exportWallet())');
  assert.match(run("quarterPanel(db)"), /local/);
  run("updatePeriods(db,date(100))");
  assert.ok(run("!db[0].items[0].enrolled&&!db[0].items[0].customCategories"));
});
test("undated credits use the whole period, replace estimates and survive rollover", () => {
  const { run } = app();
  run(`const c=card(1,1,"0123","2024-04-15"),b=c.items[1];db=[c];c.items=[b];
 Object.assign(b,{cycle:6,end:"2023-12-31",used:100,value:300});`);
  assert.equal(run("annualReport(c,2023).actual"), 100);
  assert.equal(run("annualReport(c,2023).rows[0].e.day"), "");
  run(
    'postEntry(c,b,{day:"2023-09-10",amount:60,actual:25,note:""},undefined,b)',
  );
  assert.equal(run("annualReport(c,2023).actual"), 65);
  assert.equal(run("b.used"), 100);
  run("b.hidden=true");
  assert.equal(run("annualReport(c,2023).actual"), 25);
  run(
    'b.allocation={year:2023,boundary:"04-15",end:b.end};updatePeriods(db,"2024-01-01");db=parseWallet(exportWallet()).cards',
  );
  assert.equal(run("annualReport(db[0],2023).actual"), 65);
  assert.equal(run("db[0].items[0].allocation"), undefined);
  run("db[0].items[0].history[0].allocation.year=0");
  assert.equal(run("annualReport(db[0],2023).actual"), 25);
});
test("cross-year gaps await selection; fee boundary edits invalidate assignment", () => {
  const { run } = app();
  run(`const c=card(1,1,"0123","2024-04-15"),b=c.items[1];db=[c];c.items=[b];
 Object.assign(b,{cycle:6,end:"2023-06-30",used:100,value:300});`);
  assert.equal(run("annualReport(c,2023).pending"), 1);
  assert.equal(run("annualReport(c,2023).actual"), 0);
  run('b.allocation={year:2022,boundary:"04-15",end:b.end}');
  assert.equal(run("annualReport(c,2022).actual"), 100);
  assert.equal(run("annualReport(c,2023).actual"), 0);
  run('c.renew="2024-03-01"');
  assert.equal(run("annualReport(c,2022).actual"), 0);
  run('b.allocation.year="invalid"');
  assert.equal(run("validCards(db)"), false);
});

test("wallet groups by issuer without changing indices or mixing archived cards", () => {
  const { run, nodes } = app();
  run(`db=[6,1,5,16,1].map((t,i)=>card(t,i===3?2:1,"000"+i,date(40)));
       db[4].archived=true;page=1;person=1;render()`);
  const html=nodes.main.innerHTML;
  assert.equal((html.match(/class="issuer-group"/g)||[]).length,2);
  assert.match(html,/American Express<\/h3><small>1 张/);
  assert.match(html,/Chase<\/h3><small>2 张/);
  assert.doesNotMatch(html,/Discover/);
  assert.ok(html.indexOf("detail(1)") < html.indexOf("detail(0)"));
  assert.match(html,/detail\(4\)">已归档/);
  assert.equal(run("db.map(c=>c.t).join()"),"6,1,5,16,1");
  run("person=2;render()");
  assert.match(nodes.main.innerHTML,/Discover<\/h3><small>1 张/);
  assert.doesNotMatch(nodes.main.innerHTML,/Chase|American Express|已归档/);
});

test("shopping picker preserves issuer labels and applies only active remaining bonuses", () => {
  const { run } = app();
  run(`db = [6,16,19].map(t => card(t,1,"1234",date(90)));
    const key = quarterKey(date(0));
    mergeQuarters({
      chase: {[key]: {checked:date(0),categories:["Dining","Grocery Stores (excluding Walmart® and Target®)"]}},
      discover: {[key]: {checked:date(0),categories:["Restaurants","Utilities"]}}
    })`);
  const picker = run("shoppingPicker(db)");
  for (const label of ["Dining", "Restaurants", "Utilities", "Grocery Stores (excluding Walmart® and Target®)"])
    assert.ok(picker.includes(">" + label + "</option>"));
  assert.equal(run('shoppingRate(db[0],"Restaurants").rate'), 3);
  run("db[0].items[0].enrolled = db[1].items[0].enrolled = true");
  assert.equal(run('shoppingRate(db[0],"Restaurants").rate'), 7);
  assert.equal(run('shoppingRate(db[1],"Dining").rate'), 5);
  assert.equal(run('shoppingRate(db[0],"Walmart").rate'), 1);
  run("db[0].items[0].used = 1500");
  assert.equal(run('shoppingRate(db[0],"Dining").rate'), 3);
  assert.equal(run('shoppingRate(db[1],"Costco")'), undefined);
  assert.equal(run('shoppingRate(db[2],"Costco Gas").rate'), 5);
  run('db[1].items[0].customCategories = "Drugstores · PayPal"');
  assert.equal(run('shoppingRate(db[1],"PayPal").rate'), 5);
  assert.equal(run('shoppingRate(db[1],"Restaurants").rate'), 1);
});

test("matching Freedom and Discover cards remain visible below a higher cash rate", () => {
  const { run } = app();
  run(`db = [5,6,16,7].map(t => card(t,1,"1234",date(90)));
    selectedShopping = "Dining";
    const current = quarterKey(date(0));
    mergeQuarters({
      chase: {[current]: {checked:date(0),categories:["Dining"]}},
      discover: {[current]: {checked:date(0),categories:["Restaurants"]}}
    })`);
  const pending = run("shoppingResults(db)");
  assert.match(pending, /最高返现.*Freedom Flex/s);
  assert.match(pending, /Freedom Visa.*若已激活可享 5%/s);
  assert.match(pending, /Discover it Cash Back.*若已激活可享 5%/s);
  run("db[0].items[0].enrolled = db[2].items[0].enrolled = true");
  const active = run("shoppingResults(db)");
  assert.equal((active.match(/class="pickRate">5%/g) || []).length, 2);
  run("db[1].items[0].enrolled = true; db[2].items[0].used = 1500");
  const stacked = run("shoppingResults(db)");
  assert.match(stacked, /Freedom Flex.*7%.*Discover it Cash Back.*季度额度已用完/s);
  assert.doesNotMatch(run("shoppingResults(db.slice(1))"), /Freedom Visa/);
});
