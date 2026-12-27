import { readFile, writeFile } from "node:fs/promises";

export const SOURCES = {
  chase: "https://creditcards.chase.com/cash-back-credit-cards/freedom/flex",
  discover:
    "https://card.discover.com/cardissuer/public/rewards/offer/v1/offer-categories",
};

const htmlText = (value) =>
  value
    .replace(/<br\s*\/?\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&reg;|&#174;/gi, "®")
    .replace(/&trade;|&#8482;/gi, "™")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) =>
      String.fromCodePoint(Number.parseInt(n, 16)),
    )
    .replace(/\s+/g, " ")
    .replace(/\s+([®™])/g, "$1")
    .replace(/\s+([,.)])/g, "$1")
    .replace(/([(])\s+/g, "$1")
    .trim();

const quarterKey = (date) => {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.valueOf())) throw Error(`Invalid quarter date: ${date}`);
  const month = parsed.getUTCMonth() + 1;
  return `${parsed.getUTCFullYear()}-Q${Math.ceil(month / 3)}`;
};

function validCategories(categories) {
  return (
    Array.isArray(categories) &&
    categories.length > 0 &&
    categories.length <= 8 &&
    categories.every(
      (name) =>
        typeof name === "string" &&
        name.length >= 2 &&
        name.length <= 100 &&
        !/coming soon|activate|cash back|earn 5%/i.test(name),
    ) &&
    new Set(categories).size === categories.length
  );
}

export function parseChase(source, checked) {
  const wrapperAt = source.indexOf("cmp-calendar-wrapper");
  if (wrapperAt < 0) throw Error("Chase calendar markup is missing");
  const openAt = source.lastIndexOf("<div", wrapperAt);
  const tagEnd = source.indexOf(">", wrapperAt);
  const tags = /<\/?div\b[^>]*>/gi;
  tags.lastIndex = openAt;
  let depth = 0;
  let closeAt = -1;
  let match;
  while ((match = tags.exec(source))) {
    if (/^<\//.test(match[0])) depth--;
    else depth++;
    if (depth === 0) {
      closeAt = tags.lastIndex;
      break;
    }
  }
  if (closeAt < 0) throw Error("Chase calendar markup is incomplete");
  const calendar = source.slice(tagEnd + 1, closeAt);
  const heading = /<h2\b[^>]*>\s*(JAN-MAR|APR-JUN|JUL-SEP|OCT-DEC)\s*<\/h2>\s*<p\b[^>]*>\s*(20\d{2})\s*<\/p>([\s\S]*?)(?=<h2\b|$)/gi;
  const quarterByMonths = {
    "JAN-MAR": "Q1",
    "APR-JUN": "Q2",
    "JUL-SEP": "Q3",
    "OCT-DEC": "Q4",
  };
  const result = {};
  while ((match = heading.exec(calendar))) {
    const [, months, year, content] = match;
    const list = content.match(/<ul\b[^>]*>([\s\S]*?)<\/ul>/i)?.[1];
    if (!list) continue;
    const items = [...list.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)];
    const closed = items.some(([, item]) => /activation period closed/i.test(item));
    const categories = items
      .filter(([, item]) => !/activate-state|coming soon|activation period closed/i.test(item))
      .map(([, item]) =>
        htmlText(item.replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, " ")),
      )
      .filter(Boolean);
    if (!validCategories(categories)) continue;
    result[`${year}-${quarterByMonths[months.toUpperCase()]}`] = {
      categories,
      checked,
      source: SOURCES.chase,
      ...(closed ? { closed: true } : {}),
    };
  }
  if (Object.keys(result).length === 0)
    throw Error("Chase published no parseable quarter categories");
  return result;
}

function dateString(value) {
  const parsed = new Date(/^[A-Za-z]+ \d{1,2}, \d{4}$/.test(value) ? value + " UTC" : value);
  if (Number.isNaN(parsed.valueOf())) throw Error(`Invalid offer date: ${value}`);
  return parsed.toISOString().slice(0, 10);
}

export function parseDiscover(data, checked) {
  if (!data || !Array.isArray(data.quarters))
    throw Error("Discover offer categories are missing");
  const result = {};
  for (const offer of data.quarters) {
    if (
      offer.defaultOffer ||
      !["qualification", "preenroll"].includes(offer.offerStatus) ||
      typeof offer.title !== "string"
    )
      continue;
    const categories = offer.title
      .replace(/\s+and\s+/i, ", ")
      .split(",")
      .map((item) => htmlText(item))
      .filter(Boolean);
    if (!validCategories(categories)) continue;
    const key = quarterKey(dateString(offer.quarterLabelStartDate));
    const preEnrollmentStartDate = offer.preEnrollmentStartDate
      ? dateString(offer.preEnrollmentStartDate)
      : undefined;
    result[key] = {
      categories,
      checked,
      source: SOURCES.discover,
      ...(preEnrollmentStartDate ? { activateFrom: preEnrollmentStartDate } : {}),
    };
  }
  if (Object.keys(result).length === 0)
    throw Error("Discover published no parseable quarter categories");
  return result;
}

function replaceBank(previous, fresh) {
  const next = { ...previous };
  for (const [quarter, data] of Object.entries(fresh)) {
    const old = previous[quarter];
    // Keep checked current even when categories do not change. This shows a
    // recent successful source check and also preserves publication metadata.
    next[quarter] = { ...old, ...data };
  }
  return next;
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: {
      accept: "text/html,application/json;q=0.9,*/*;q=0.8",
      "user-agent": "CardPerks quarterly category checker/1.0",
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw Error(`HTTP ${response.status} from official source`);
  return response.text();
}

export async function refreshQuarterData({
  previous,
  checked = new Date().toISOString().slice(0, 10),
  get = fetchText,
}) {
  const next = {
    chase: previous?.chase ?? {},
    discover: previous?.discover ?? {},
  };
  const errors = {};
  const outcomes = await Promise.allSettled([
    get(SOURCES.chase).then((body) => replaceBank(next.chase, parseChase(body, checked))),
    get(SOURCES.discover).then((body) =>
      replaceBank(next.discover, parseDiscover(JSON.parse(body), checked)),
    ),
  ]);
  for (const [index, bank] of ["chase", "discover"].entries()) {
    if (outcomes[index].status === "fulfilled") next[bank] = outcomes[index].value;
    else errors[bank] = outcomes[index].reason?.message ?? "Unknown source error";
  }
  return { data: next, errors };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const path = new URL("../data/quarters.json", import.meta.url);
  const previous = JSON.parse(await readFile(path, "utf8"));
  const { data, errors } = await refreshQuarterData({ previous });
  for (const bank of ["chase", "discover"])
    console.log(
      errors[bank]
        ? `${bank}: kept saved categories (${errors[bank]})`
        : `${bank}: refreshed ${Object.keys(data[bank]).length} published quarters`,
    );
  if (JSON.stringify(data) !== JSON.stringify(previous))
    await writeFile(path, `${JSON.stringify(data, null, 2)}\n`);
}
