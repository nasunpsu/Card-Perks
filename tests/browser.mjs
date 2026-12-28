import { chromium } from "playwright";
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
test("mobile wallet demo, issuer selection, credit edits and SUB", async (t) => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Serve only local static files and replace project config before boot.
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    const file = url.pathname.slice(1) || "index.html";
    if (
      url.hostname !== "wallet.test" ||
      !/^([\w.-]+\/)?[\w.-]+$/.test(file) ||
      !existsSync(file)
    ) {
      errors.push(url.href);
      return route.abort();
    }
    if (file === "config.js")
      return route.fulfill({
        contentType: "application/javascript",
        body: "const cloudConfig={}",
      });
    return route.fulfill({ path: file });
  });
  await page.goto("https://wallet.test/");
  await page.click(".add");
  assert.ok(await page.isDisabled("[name=t]"));
  await page.selectOption("dialog select:not([name])", "0");
  await page.selectOption("[name=t]", "1");
  assert.equal(await page.inputValue("[name=fee]"), "895");
  await page.fill("[name=num]", "0123");
  await page.click("dialog form > .save:last-child");
  await page.locator(".cards button").filter({ hasText: "0123" }).click();
  await page.locator("dialog .grow").first().click();
  await page.fill("[name=used]", "4.25");
  await page.click("dialog form > .save:last-child");
  await page.reload();
  await page.locator("nav button").nth(1).click();
  assert.equal(await page.locator(".cards button").count(), 4);
  await page.locator(".cards button").filter({ hasText: "0123" }).click();
  await page.locator("dialog .grow").first().click();
  assert.equal(await page.inputValue("[name=used]"), "4.25");
  await page.click(".close");
  await page.locator("nav button").nth(3).click();
  await page.locator("main button").first().click();
  await page.fill("[name=spent]", "4900");
  await page.click("dialog form > .save:last-child");
  assert.match(await page.innerText("main"), /98%/);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (let i = 0; i < 5; i++) {
      await page.locator("nav button").nth(i).click();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
  }
  const annualCard = page.locator(".annual").filter({ hasText: "0123" });
  await annualCard.click();
  assert.match(await page.innerText("dialog"), /4\.25/);
  await page.locator("dialog .row").first().click();
  await page.locator("dialog .row").first().click();
  await page.fill("[name=actual]", "0");
  await page.fill("[name=note]", "zero value");
  await page.click("dialog form > .save:last-child");
  await annualCard.click();
  await page.getByText("记录实付年费与续卡决定").click();
  await page.fill("[name=fee]", "100");
  await page.selectOption("[name=choice]", "3");
  await page.click("dialog form > .save:last-child");
  assert.match(await annualCard.innerText(), /降级/);
  assert.match(await annualCard.innerText(), /−\$100/);
  await page.click(".legacy-summary");
  const picks = page.locator('dialog select[name^="pick"]');
  assert.ok((await picks.count()) >= 2);
  await picks.first().selectOption("0");
  await page.click("dialog form > .save:last-child");
  await page.reload();
  await page.locator("nav button").nth(4).click();
  await page.click(".legacy-summary");
  assert.equal(await picks.first().inputValue(), "0");
  assert.equal(await picks.last().inputValue(), "-1");
  await page.click(".close");
  const downloadPromise = page.waitForEvent("download");
  await page.click(".backup-entry");
  await page.click("dialog .save");
  const backup = await (await downloadPromise).path();
  await page.click(".close");
  await page.locator("nav button").nth(2).click();
  await page.check("#hide-used");
  await page.reload();
  await page.locator("nav button").nth(2).click();
  assert.ok(await page.isChecked("#hide-used"));
  assert.equal(await page.locator(".tick.done").count(), 0);
  await page.locator(".tick").first().click();
  await page.locator("nav button").nth(4).click();
  await page.click(".backup-entry");
  await page.setInputFiles("#restoreFile", {
    name: "backup.json",
    mimeType: "application/json",
    buffer: await (await import("node:fs/promises")).readFile(backup),
  });
  assert.ok(await page.isDisabled("#replace"));
  await page.click("#snapshot");
  await page.check("#ack");
  await page.click("#replace");
  await page.getByText("已恢复", { exact: true }).waitFor();
  assert.equal(await page.locator(".cards button").count(), 4);
  await page.click(".close");
  await page.locator("nav button").nth(4).click();
  assert.match(await annualCard.innerText(), /降级/);
  assert.match(await annualCard.innerText(), /−\$100/);
  await page.click(".add");
  await page.selectOption("dialog select:not([name])", "4");
  assert.equal(await page.inputValue("[name=t]"), "16");
  await page.fill("[name=num]", "5555");
  await page.click("dialog form > .save:last-child");
  await page.locator("nav button").first().click();
  await page.click(".quarter .qtag");
  await page.getByText("修正类别").click();
  await page.fill("[name=cats]", "Test stores");
  await page.click("dialog form > .save:last-child");
  await page.reload();
  assert.equal(
    await page.getAttribute(".quarter .qtag", "aria-pressed"),
    "true",
  );
  assert.equal(await page.innerText(".qcats"), "Test stores");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
});
test("site session skips password; owner controls requests; guest sees no wallet", async (t) => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  page.setDefaultTimeout(4500);
  await page.clock.setFixedTime(new Date("2026-12-30T12:00:00Z"));
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let role = "guest",
    bound = false,
    reads = 0;
  const { default: worker } = await import("../build/worker.mjs");
  await page.route("**/*", async (route) => {
    const { pathname, origin } = new URL(route.request().url());
    if (origin !== "https://wallet.test") return route.abort();
    if (pathname === "/quarters.json")
      return route.fulfill({
        json: {
          chase: {
            "2026-Q4": {
              categories: ["Seasonal stores"],
              checked: "2026-12-30",
              closed: true,
            },
          },
          discover: {},
        },
      });
    if (pathname === "/api/me")
      return route.fulfill({
        json: { role, bound, email: "owner@example.org" },
      });
    if (pathname === "/api/members")
      return route.fulfill({
        json: [
          { subject: "b", address: "guest@example.org", status: "pending" },
        ],
      });
    if (pathname === "/api/wallet") {
      reads++;
      return route.fulfill({
        json: {
          revision: 0,
          cards: [
            {
              t: 6,
              p: 1,
              fee: 895,
              renew: "2030-11-12",
              num: "1111",
              items: [
                {
                  name: "Quarter",
                  kind: "activation",
                  cycle: 3,
                  end: "2026-12-31",
                  value: 1500,
                  used: 123,
                },
              ],
            },
          ],
        },
      });
    }
    const response = await worker.fetch(new Request(origin + pathname), {});
    return route.fulfill({
      status: response.status,
      contentType: response.headers.get("content-type"),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  await page.goto("https://wallet.test/");
  await page.waitForSelector("#bindOwner");
  assert.equal(reads, 0);
  role = "owner";
  bound = true;
  await page.reload();
  await page.locator(".quarter").getByText("Seasonal stores").waitFor();
  await page.selectOption("#shopping", { label: "Seasonal stores" });
  assert.equal(await page.innerText(".pickRate"), "1%");
  assert.match(await page.innerText(".picker"), /未确认激活/);
  await page.locator("header").getByText("P2").click();
  assert.match(await page.innerText(".picker"), /没有适用/);
  await page.locator("header").getByText("P1").click();
  assert.match(await page.innerText(".picker"), /1111/);
  assert.match(await page.innerText(".quarter"), /激活已截止/);
  await page.click(".brand");
  await page.waitForSelector('[data-action="POST"]');
  assert.equal(reads, 1);
  role = "pending";
  await page.reload();
  await page.getByText(/申请已提交/).waitFor();
  assert.equal(reads, 1);
  assert.equal(await page.innerHTML("main"), "");
  assert.deepEqual(errors, []);
});
