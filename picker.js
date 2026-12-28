// Keep the issuer's display text. Match only known equivalents and subsets.
const shoppingCategories = [
  "Restaurants",
  "Grocery Stores",
  "U.S. Supermarkets",
  "Gas Stations",
  "EV Charging",
  "Drugstores",
  "Travel",
  "Flights",
  "Hotels",
  "Public Transit",
  "Online Shopping",
  "U.S. Online Retail Purchases",
  "Wholesale Clubs",
  "Costco",
  "Costco Gas",
  "Costco.com",
  "Amazon.com",
  "Whole Foods Market",
  "Chase Travel",
  "Home Improvement Stores",
  "Department Stores",
  "Entertainment",
  "Utilities",
  "PayPal",
  "Walmart",
  "Target",
  "Amazon Fresh",
  "Other Purchases",
];
let selectedShopping = "";

function categoryKey(name) {
  const key = String(name)
    .toLowerCase()
    .replace(/[®™]/g, "")
    .trim();
  return categoryAliases.get(key) || key;
}
const categoryAliases = new Map([
  ["dining", "restaurants"],
  ["dining at restaurants", "restaurants"],
  ["grocery stores (excluding walmart and target)", "grocery stores"],
  ["electric vehicle charging", "ev charging"],
  ["ev charging stations", "ev charging"],
  ["drug stores", "drugstores"],
]);

function categoryTypes(name) {
  const key = categoryKey(name);
  return new Set([key, ...(categoryParents.get(key) || [])]);
}
const categoryParents = new Map(
  Object.entries({
    "grocery stores": ["u.s. supermarkets"],
    "u.s. supermarkets": ["grocery stores"],
    "whole foods market": ["grocery stores", "u.s. supermarkets"],
    costco: ["wholesale clubs"],
    "costco gas": ["gas stations"],
    "amazon fresh": ["grocery stores", "u.s. supermarkets"],
    "amazon.com": ["online shopping", "u.s. online retail purchases"],
    "u.s. online retail purchases": ["online shopping"],
    flights: ["travel"],
    hotels: ["travel"],
    "chase travel": ["travel"],
    "live entertainment": ["entertainment"],
  }),
);

function rotation(card) {
  const bank =
    card.t === 16 ? "discover" : [5, 6].includes(card.t) ? "chase" : null;
  if (!bank) return;
  const item = card.items.find((b) => currentActivation(b, date(0)));
  const categories = item?.customCategories
    ? item.customCategories
        .split(/[·,，;；\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
    : quarterFeed[bank][quarterKey(date(0))]?.categories || [];
  return { item, categories };
}

// Rates are per dollar. Points keep their native currency.
function shoppingRate(card, name) {
  const types = categoryTypes(name);
  const has = (...keys) => keys.some((key) => types.has(key));
  const dining = has("restaurants"),
    gas = has("gas stations");
  const grocery = has("u.s. supermarkets"),
    travel = has("travel");
  const visaOnly = has("costco", "costco gas");
  if (visaOnly && ![2, 5, 7, 8, 9, 10, 11, 13, 14, 15, 17, 19].includes(card.t))
    return;
  let quarterly = false;
  let rate = 1,
    unit = "%",
    note = "";
  function capped(bonus, item, fallback = 1) {
    if (!item || item.hidden || item.end < date(0)) {
      note = "额度待核实";
      return fallback;
    }
    const left = item.value - item.used;
    note = left > 0 ? "剩余消费额度 " + money(left) : "额度已用完";
    return left > 0 ? bonus : fallback;
  }
  const spend = (prefix) =>
    card.items.find((b) => b.kind === "spend" && b.name.startsWith(prefix));
  switch (card.t) {
    case 0:
      unit = "MR";
      rate = dining || grocery ? 4 : has("flights") ? 3 : 1;
      if (rate === 4) note = "年度上限内";
      break;
    case 1:
      unit = "MR";
      if (has("flights")) {
        rate = 5;
        note = "航司直订或 Amex Travel · 年度上限内";
      }
      break;
    case 2:
      rate = has("chase travel")
        ? 5
        : dining || has("top streaming services")
          ? 3
          : travel || has("public transit")
            ? 2
            : 1;
      break;
    case 3:
      unit = "Hilton";
      rate = dining || has("flights") ? 7 : 3;
      break;
    case 4: {
      const prefix = grocery
        ? "美国超市"
        : gas
          ? "美国加油站"
          : has("u.s. online retail purchases")
            ? "美国网上零售"
            : "";
      if (prefix) rate = capped(3, spend(prefix));
      break;
    }
    case 5:
    case 6:
    case 7:
    case 16: {
      if ([6, 7].includes(card.t))
        rate = has("chase travel")
          ? 5
          : dining || has("drugstores")
            ? 3
            : card.t === 7
              ? 1.5
              : 1;
      const offer = rotation(card);
      if (offer?.categories.some((cat) => has(categoryKey(cat)))) {
        quarterly = true;
        const bonus = rate + 4;
        const item = offer.item;
        if (!item) {
          note = "季度奖励 " + bonus + "% · 请核对模板、激活及额度";
        } else if (item.used >= item.value) {
          note = "季度额度已用完 · 仅计常规回报";
        } else {
          const remaining = "剩余消费额度 " + money(item.value - item.used);
          if (item.enrolled) {
            rate = bonus;
            note = "季度奖励 · " + remaining;
          } else {
            note = "未确认激活 · 若已激活可享 " + bonus + "% · " + remaining;
          }
        }
      }
      break;
    }
    case 8:
      unit = "Hyatt";
      if (dining || has("public transit", "flights")) rate = 2;
      break;
    case 9:
      unit = "Marriott";
      rate = dining || gas || grocery ? capped(3, spend("餐饮"), 2) : 2;
      break;
    case 10:
      unit = "United";
      if (dining || has("hotels")) rate = 2;
      break;
    case 11:
      unit = "Marriott";
      if (dining || has("flights")) rate = 2;
      break;
    case 12:
      unit = "Bilt";
      break;
    case 13: {
      const choice = categoryKey(card.category || "");
      const chosen =
        choice &&
        (has(choice) ||
          (["餐饮", "吃饭"].includes(choice) && dining) ||
          (choice === "网购" && has("online shopping")) ||
          (choice === "旅行" && travel) ||
          (["加油", "gas", "gas & ev charging stations"].includes(choice) &&
            has("gas stations", "ev charging")));
      if (chosen || grocery || has("wholesale clubs"))
        rate = capped(chosen ? 3 : 2, spend("自选类别"));
      rate *= 1 + (Number(card.boost ?? 25) || 0) / 100;
      break;
    }
    case 14:
      unit = "Atmos";
      if (gas || has("ev charging", "public transit", "top streaming services"))
        rate = 2;
      break;
    case 15:
      unit = "Atmos";
      if (dining) rate = 3;
      break;
    case 17:
      if (
        has("amazon.com", "amazon fresh", "whole foods market", "chase travel")
      ) {
        rate = 5;
        note = "需有效 Prime 会员";
      } else if (gas || dining || has("public transit")) rate = 2;
      break;
    case 18:
      unit = "AA";
      if (gas || dining) rate = 2;
      break;
    case 19:
      if (gas || has("ev charging"))
        rate = capped(has("costco gas") ? 5 : 4, spend("加油"));
      else if (dining || travel) rate = 3;
      else if (has("costco", "costco.com")) rate = 2;
      break;
    default:
      return;
  }
  return { card, rate, unit, note, quarterly };
}

function shoppingResults(cards) {
  const groups = new Map();
  const quarterly = [];
  for (const card of cards) {
    const result = shoppingRate(card, selectedShopping);
    if (!result) continue;
    if (result.quarterly) quarterly.push(result);
    const best = groups.get(result.unit);
    if (!best || result.rate > best[0].rate) groups.set(result.unit, [result]);
    else if (result.rate === best[0].rate) best.push(result);
  }
  if (!groups.size) return "<small>当前卡包没有适用的卡片。</small>";
  const hasBonus = [...groups.values()].some(
    (rows) => rows[0].rate > 1 || rows[0].unit === "%",
  );
  for (const [unit, winners] of groups) {
    if (unit !== "%" && winners[0].rate === 1 && hasBonus) groups.delete(unit);
  }
  const rows = ([unit, winners]) =>
    winners
      .map(
        ({ card, rate, note }) =>
          `<button class="row" onclick="detail(${id(card)})">${img(card)}
      <span class="grow"><b>${title(card)}</b><small>${label(card)}${note ? " · " + note : ""}</small></span>
      <b class="pickRate">${Number(rate.toFixed(3))}${unit === "%" ? "%" : "× " + unit}</b></button>`,
      )
      .join("");
  const cash = groups.get("%");
  groups.delete("%");
  const otherOffers = quarterly
    .filter(result => !cash.includes(result))
    .sort((a, b) => b.rate - a.rate);
  return `<div aria-live="polite"><small>${escapeText(selectedShopping)}</small>
    ${cash ? "<b>最高返现</b>" + rows(["%", cash]) : ""}
    ${otherOffers.length ? "<small>同类季度卡 · 右侧为当前计入的返现率</small>" + rows(["%", otherOffers]) : ""}
    ${groups.size ? "<b>各积分计划最高倍率</b>" + [...groups].map(rows).join("") : ""}
    <small>按美国消费估算，Chase 可兑换现金的积分按每点 1¢ 计算。积分按每 $1 显示。以商户分类、实际额度及银行条款为准。</small></div>`;
}

function shoppingPicker(cards) {
  const seen = new Set();
  function group(label, names) {
    const options = [];
    for (const name of names) {
      if (seen.has(name)) continue;
      seen.add(name);
      options.push(
        `<option${selectedShopping === name ? " selected" : ""}>${escapeText(name)}</option>`,
      );
    }
    return options.length
      ? `<optgroup label="${label}">${options.join("")}</optgroup>`
      : "";
  }
  const key = quarterKey(date(0));
  const bankGroup = (bank, title, ids) =>
    group(title, [
      ...(quarterFeed[bank][key]?.categories || []),
      ...cards
        .filter((c) => ids.includes(c.t))
        .flatMap((c) => rotation(c)?.categories || []),
    ]);
  const options =
    bankGroup("chase", "Freedom · " + key, [5, 6]) +
    bankGroup("discover", "Discover · " + key, [16]) +
    group("常用类别", shoppingCategories) +
    group(
      "其他季度类别",
      Object.values(quarterFeed).flatMap((bank) =>
        Object.values(bank).flatMap((row) => row.categories),
      ),
    );
  return `<section class="panel picker"><label for="shopping">刷哪张？</label>
    <select id="shopping" onchange="selectedShopping=this.value;render()">
      <option value="">选择消费类别</option>${options}</select>
    ${seen.has(selectedShopping) ? shoppingResults(cards) : ""}</section>`;
}
