import test from "node:test";
import assert from "node:assert/strict";
import { parseChase, parseDiscover, refreshQuarterData, SOURCES } from "../scripts/fetch-quarters.mjs";

const checked = "2026-12-27";

test("Chase parser reads official previous, current and next quarter blocks", () => {
  const html = `
    <div class="cmp-calendar-wrapper">
      <div><h2>OCT-DEC</h2><p>2026</p>
        <ul><li>Grocery Stores (excluding Walmart<sup>®</sup> and Target<sup>®</sup>)</li>
        <li>Dining</li><li>American Red Cross®</li>
        <li><span class="activate-state">Activation period closed</span></li></ul>
      </div>
      <div><h2>JAN-MAR</h2><p>2027</p><p>CURRENT QUARTER</p>
        <ul class="current-quarter"><li>Grocery Stores (excluding Walmart<sup>®</sup> and Target<sup>®</sup>)</li>
        <li>Top Streaming Services</li>
        <li><span class="activate-state">Activate starting December 15, 2026</span></li></ul>
      </div>
      <div><h2>APR-JUN</h2><p>2027</p><p>NEXT QUARTER</p>
        <ul><li>Gas Stations</li><li>Public Transit</li><li>EV Charging</li>
        <li>Live Entertainment</li><li><span class="activate-state">Activate starting March 15, 2027</span></li></ul>
      </div>
      <div><h2>JUL-SEP</h2><p>2027</p><ul><li>Coming Soon</li></ul></div>
    </div>`;
  assert.deepEqual(parseChase(html, checked), {
    "2026-Q4": {
      categories: [
        "Grocery Stores (excluding Walmart® and Target®)",
        "Dining",
        "American Red Cross®",
      ],
      checked,
      source: SOURCES.chase,
      closed: true,
    },
    "2027-Q1": {
      categories: [
        "Grocery Stores (excluding Walmart® and Target®)",
        "Top Streaming Services",
      ],
      checked,
      source: SOURCES.chase,
    },
    "2027-Q2": {
      categories: ["Gas Stations", "Public Transit", "EV Charging", "Live Entertainment"],
      checked,
      source: SOURCES.chase,
    },
  });
});

test("Discover parser accepts announced offers and skips coming-soon placeholders", () => {
  const data = {
    quarters: [
      {
        quarterLabelStartDate: "October 01, 2026",
        preEnrollmentStartDate: "September 01, 2026",
        offerStatus: "qualification",
        title: "Restaurants, Entertainment and Utilities",
        defaultOffer: false,
      },
      {
        quarterLabelStartDate: "January 01, 2027",
        preEnrollmentStartDate: "December 01, 2026",
        offerStatus: "preenroll",
        title: "Grocery Stores, Home Improvement Stores and Department Stores",
        defaultOffer: false,
      },
      {
        quarterLabelStartDate: "April 01, 2027",
        offerStatus: "future",
        title: "Coming Soon",
        defaultOffer: true,
      },
    ],
  };
  const result = parseDiscover(data, checked);
  assert.deepEqual(result["2026-Q4"].categories, [
    "Restaurants",
    "Entertainment",
    "Utilities",
  ]);
  assert.deepEqual(result["2027-Q1"].categories, [
    "Grocery Stores",
    "Home Improvement Stores",
    "Department Stores",
  ]);
  assert.equal(result["2027-Q1"].activateFrom, "2026-12-01");
  assert.equal(result["2027-Q2"], undefined);
});

test("bad source data retains that bank while a separate bank still updates", async () => {
  const previous = {
    chase: {
      "2026-Q4": { categories: ["Existing Chase value"], checked: "2026-01-01" },
    },
    discover: {
      "2026-Q4": { categories: ["Existing Discover value"], checked: "2026-01-01" },
    },
  };
  const chase = `<div class="cmp-calendar-wrapper"><div><h2>OCT-DEC</h2><p>2026</p><ul><li>Grocery Stores</li></ul></div></div>`;
  const fetch = async (url) => {
    if (url === SOURCES.chase) return chase;
    throw Error("Discover temporarily unavailable");
  };
  const result = await refreshQuarterData({ previous, checked, get: fetch });
  assert.deepEqual(result.data.chase["2026-Q4"].categories, ["Grocery Stores"]);
  assert.deepEqual(result.data.discover, previous.discover);
  assert.equal(result.errors.discover, "Discover temporarily unavailable");
  assert.equal(result.errors.chase, undefined);
});

test("unchanged categories still record a fresh successful check", async () => {
  const old = {
    categories: ["Grocery Stores"],
    checked: "2026-12-26",
    source: SOURCES.chase,
  };
  const previous = { chase: { "2026-Q4": old }, discover: {} };
  const html = `<div class="cmp-calendar-wrapper"><div><h2>OCT-DEC</h2><p>2026</p><ul><li>Grocery Stores</li></ul></div></div>`;
  const result = await refreshQuarterData({
    previous,
    checked,
    get: async (url) => {
      if (url === SOURCES.chase) return html;
      throw Error("offline");
    },
  });
  assert.equal(result.data.chase["2026-Q4"].checked, checked);
});

test("unrecognized source payloads fail closed", () => {
  assert.throws(() => parseChase("<html>blocked</html>", checked));
  assert.throws(() => parseDiscover({ quarters: [] }, checked));
});
