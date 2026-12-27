const assert = require("node:assert/strict");
const { updatePeriods, endOfPeriod } = require("node:vm").runInNewContext(
  require("fs").readFileSync("periods.js", "utf8") +
    ";({updatePeriods,endOfPeriod})",
);
assert.equal(endOfPeriod("2028-02-02", 1), "2028-02-29");
const u = { name: "Uber Cash", used: 5, value: 15, end: "2028-03-10" },
  h = { name: "Hotel Credit", used: 100, value: 300, end: u.end },
  c = { ...h };
const cards = [
  { t: 1, items: [u, h] },
  { t: 2, items: [c] },
];
updatePeriods(cards, "2027-05-31");
assert.equal(u.used, 5);
assert.equal(u.end, "2027-05-31");
assert.equal(h.end, "2027-06-30");
assert.equal(c.end, "2028-03-10");
updatePeriods(cards, "2027-06-01");
assert.equal(u.used, 0);
assert.equal(u.history[0].used, 5);
assert.equal(h.used, 100);
updatePeriods(cards, "2027-07-01");
assert.equal(h.end, "2027-12-31");
assert.equal(h.used, 0);
assert.equal(h.history[0].used, 100);
assert.equal(updatePeriods(cards, "2027-12-31"), true);
assert.equal(updatePeriods(cards, "2027-12-31"), false);
updatePeriods(cards, "2028-01-01");
assert.equal(h.end, "2028-06-30");
assert.equal(u.end, "2028-01-31");
console.log("Periods passed");
const anniversary = require("node:vm").runInNewContext(
  require("fs").readFileSync("periods.js", "utf8") + ";periodEnd",
);
assert.equal(anniversary("2027-05-01", 99, "2027-06-15"), "2027-06-14");
assert.equal(anniversary("2027-06-15", 99, "2027-06-15"), "2028-06-14");
const monthly = {
  cycle: 1,
  seasonal: true,
  value: 15,
  used: 10,
  end: "2027-11-30",
};
const quarter = {
  cycle: 3,
  kind: "activation",
  enrolled: true,
  end: "2027-12-31",
  used: 500,
  value: 1500,
};
const batch = [{ items: [monthly, quarter] }];
updatePeriods(batch, "2027-12-01");
assert.equal(monthly.value, 35);
assert.equal(quarter.enrolled, true);
updatePeriods(batch, "2028-01-01");
assert.equal(monthly.value, 15);
assert.equal(quarter.enrolled, false);
assert.equal(quarter.history[0].used, 500);
