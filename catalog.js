const templates = [
  [
    "Amex Gold",
    "amex-premier-rewards-gold-card",
    325,
    [
      ["Dining Credit", 10],
      ["Uber Cash", 10],
    ],
  ],
  [
    "Amex Platinum",
    "amex-platinum-card",
    895,
    [
      ["Uber Cash", 15],
      ["Hotel Credit", 300],
    ],
  ],
  [
    "Chase Sapphire Preferred",
    "chase-sapphire-preferred-credit-card",
    95,
    [["Hotel Credit", 50]],
  ],
];
const official = [
  "www.americanexpress.com/us/credit-cards/card/gold-card/",
  "www.americanexpress.com/us/credit-cards/card/platinum/",
  "creditcards.chase.com/rewards-credit-cards/sapphire/preferred",
  "www.americanexpress.com/us/credit-cards/card/hilton-honors-aspire/",
  "www.americanexpress.com/us/credit-cards/card/blue-cash-everyday/",
  "www.chase.com/personal/credit-cards/freedom/freedomfive",
  "creditcards.chase.com/cash-back-credit-cards/freedom/flex",
  "creditcards.chase.com/cash-back-credit-cards/freedom/unlimited",
  "creditcards.chase.com/travel-credit-cards/world-of-hyatt-credit-card",
  "creditcards.chase.com/travel-credit-cards/marriott-bonvoy/boundless",
  "creditcards.chase.com/travel-credit-cards/united/united-explorer",
  "www.chase.com/personal/credit-cards",
  "www.biltrewards.com/card",
  "www.bankofamerica.com/credit-cards/products/cash-back-credit-card/",
  "www.bankofamerica.com/credit-cards/products/alaska-airlines-credit-card/",
  "www.atmosrewards.com/",
  "www.discover.com/credit-cards/cash-back/cashback-calendar.html",
  "creditcards.chase.com/cash-back-credit-cards/amazon-prime-rewards",
  "www.citi.com/credit-cards/citi-aadvantage-platinum-elite-credit-card",
  "www.citi.com/credit-cards/citi-costco-anywhere-visa-credit-card",
];
// Existing numeric template IDs are persisted. Append only.
// name, amount, months (99 = anniversary), category, initially hidden
const freedom = [["季度 5% · 合计消费上限", 1500, 3, "activation"]];
const clear = ["CLEAR+ Credit", 219, 12];
const night = ["Free Night", 1, 99, "券"];
templates[0][3].push(
  ["Resy Credit", 50, 6, "enroll"],
  ["Dunkin’ Credit", 7, 1, "enroll"],
);
templates[1][3].push(
  ["Resy Credit", 100, 3, "enroll"],
  ["Airline Fee Credit", 200, 12, "enroll"],
  ["Digital Entertainment", 25, 1, "enroll"],
  ["lululemon", 75, 3, "enroll"],
  ["Uber One", 120, 12],
  clear,
  ["Oura Ring", 200, 12, "enroll"],
  ["Equinox", 300, 12, "enroll"],
  ["Walmart+ 月费", 12.95, 1],
  ["Saks · 仅符合条件的老卡", 50, 6, "enroll", true],
  ["Airbnb Experiences · 需满足 Luxe 条件", 250, 12, "", true],
);
templates[2][3] = [["Hotel Credit", 100, 99]];
templates.push(
  [
    "Hilton Aspire",
    "amex-hilton-aspire",
    550,
    [
      ["Hilton Resort Credit", 200, 6],
      ["Flight Credit", 50, 3],
      clear,
      night,
      ["额外免房券 · 第一档", 30000, 12, "spend"],
      ["额外免房券 · 第二档", 60000, 12, "spend"],
    ],
  ],
  [
    "Blue Cash Everyday",
    "blue-cash-everyday",
    0,
    [
      ["Disney Streaming", 7, 1, "enroll"],
      ...["美国超市", "美国加油站", "美国网上零售"].map((n) => [
        n + " · 3% 消费上限",
        6000,
        12,
        "spend",
      ]),
    ],
  ],
  ["Freedom Visa", "chase-freedom-credit-card", 0, freedom],
  ["Freedom Flex", "chase-freedom-flex", 0, freedom],
  ["Freedom Unlimited", "chase-freedom-unlimited", 0, []],
  [
    "World of Hyatt",
    "chase-world-of-hyatt",
    95,
    [night, ["额外 Category 1–4 免房券", 15000, 12, "spend"]],
  ],
  [
    "Marriott Boundless",
    "chase-marriott-premier-plus",
    95,
    [
      ["35K Free Night", 1, 99, "券"],
      ["餐饮、加油和超市 3×", 6000, 12, "spend"],
      ["Gold Elite", 35000, 99, "spend"],
    ],
  ],
  [
    "United Explorer",
    "chase-united-mileageplus-explorer",
    150,
    [
      ["United Club", 2, 99, "次"],
      ["United Hotels · 每次最高 $50", 100, 99],
      ["Avis / Budget · 每次 $25 TravelBank", 50, 99],
      ["Rideshare", 5, 1, "enroll"],
      ["Instacart · 至 2027 年底", 10, 1, "enroll"],
      ["JSX", 100, 99],
      ["$100 TravelBank", 10000, 12, "spend"],
    ],
  ],
  [
    "Ritz-Carlton",
    "chase-ritz-carlton",
    450,
    [
      ["Airline Incidentals", 300, 12],
      ["85K Free Night", 1, 99, "券"],
      ["Club Level Upgrade", 3, 99, "券"],
      ["Platinum Elite", 75000, 12, "spend"],
    ],
  ],
  ["Bilt Blue", "bilt-blue", 0, []],
  [
    "Customized Cash Rewards",
    "boa-cash-rewards",
    0,
    [["自选类别 + 超市及批发店", 2500, 3, "spend"]],
  ],
  [
    "Atmos Ascent",
    "boa-alaska-atmos-ascent",
    95,
    [["$99 Companion Fare + 税费", 6000, 99, "spend"]],
  ],
  [
    "Atmos Summit",
    "boa-alaska-atmos-summit",
    395,
    [
      ["25K Global Companion Award", 1, 99, "券"],
      ["100K Global Companion Award", 60000, 99, "spend"],
      ["Alaska Lounge", 2, 3, "次"],
      ["Wi-Fi", 2, 3, "次"],
    ],
  ],
);
templates.push(
  ["Discover it Cash Back", "discover-it-credit-card", 0, freedom],
  ["Amazon Prime Visa", "chase-amazon-prime-visa", 0, []],
  [
    "Citi / AAdvantage Platinum Select World Elite Mastercard",
    "citi-aadvantage-platinum-select-credit-card",
    99,
    [["$125 American Airlines 航班折扣 · 达标并续卡", 20000, 99, "spend"]],
  ],
  [
    "Costco Anywhere Visa Card by Citi",
    "citi-costco-credit-card",
    0,
    [["加油及电动车充电 · 5% 和 4% 共用消费上限", 7000, 12, "spend"]],
  ],
);
const notes = [
  "美国超市和全球餐厅符合条件的消费可赚 4× MR，分别受年度上限限制。",
  "Uber Cash 每月 $15，12 月 $35。Hotel Credit 限符合条款的预付住宿。Airline Fee 需选定航空公司。Walmart+ 按月费估算。另含 Centurion Lounge、Priority Pass、Delta Sky Club（有次数限制）、Marriott 与 Hilton Gold、租车会籍、Global Entry / TSA PreCheck、旅行及购物保障。按账户确认隐藏项资格。",
  "Chase Travel 酒店报销按持卡年计算。另有周年消费金额 10% 的奖励点数、餐饮 3×、旅行保障及符合条件的 Global Entry / TSA PreCheck 报销。",
  "Hilton Diamond · 每持卡年一晚免房券，另有两档自然年消费奖励。指定 Waldorf Astoria / Conrad 预订可享 $100 酒店消费额度。券实际有效期以邮件为准。",
  "三个美国 3% 类别分别计算 $6,000 年度上限，超出后 1%。Disney 需注册。未确认 Home Chef 仍适用。",
  "老版 Visa · 每季单独激活，指定类别合计前 $1,500 返现 5%。",
  "Mastercard · 每季独立激活。另有 Chase Travel 5%、餐饮及药店 3%、手机保障。",
  "Chase Travel 5% · 餐饮及药店 3% · 其他消费 1.5%。无固定周期报销。",
  "Discoverist · 每年 5 个会籍房晚，每消费 $5,000 再获 2 晚。续卡及年度消费达标奖励限 Category 1–4。",
  "Silver Elite · 每年 15 个会籍房晚，续卡赠 35K 免房券。每消费 $5,000 另积 1 个会籍房晚。",
  "标准年费，首年优惠请自行调整。首件行李、优先登机、机上消费返还、Global Entry / TSA PreCheck。Rideshare 需按年登记。",
  "Marriott Gold · 15 个会籍房晚 · Priority Pass · 指定住宿 $100 酒店额度 · Global Entry / TSA PreCheck。主副卡共享航空杂费额度。",
  "日常消费 1×，可按计划选择住房积分或 Bilt Cash。Rent Day 活动与住房支付规则请在 Bilt 确认。",
  "自选类别基础 3%，超市和批发店 2%，共用季度上限。会员加成依实际账户确认。",
  "新卡按持卡年消费 $6,000 后获同行票。符合条件的首件托运行李免费，优先登机及机上消费折扣。",
  "季度各发两张 Lounge 和 Wi-Fi 券。年度 10,000 定级点，另享行李、优先登机及符合条件的 TSA PreCheck 福利。",
];
notes.push(
  "每季度激活后，指定类别合计前 $1,500 返现 5%。激活前消费不追溯。",
  "信用卡无年费。符合条件的 Prime 会员在 Amazon.com、Amazon Fresh、Whole Foods Market 和 Chase Travel 享 5% 返现。餐厅、加油站及当地交通和通勤消费享 2%，其他消费享 1%。",
  "标准年费 $99，首年优惠按账户调整。符合条件的 American Airlines、餐厅和加油站消费每 $1 积 2 英里。符合条件的美国国内航班享首件托运行李免费及优先登机。每持卡年消费满 $20,000 并续卡后可获 $125 American Airlines 航班折扣。",
  "需持有效 Costco 会员卡，信用卡无额外年费。Costco 加油返 5%，其他符合条件的加油及电动车充电返 4%，每自然年合计前 $7,000 享上述比例，超出部分返 1%。餐饮和符合条件的旅行返 3%，其他 Costco 及 Costco.com 消费返 2%，其余消费返 1%。",
);
function makeItem(t, row, renew) {
  const [
    name,
    value,
    cycle = defaultCycle(t, name),
    kind = "",
    hidden = false,
  ] = row;
  const b = {
    name,
    value,
    used: 0,
    cycle,
    kind,
    hidden,
    end: cycle ? periodEnd(date(0), cycle, renew) : renew,
  };
  if (t === 1 && name === "Uber Cash") {
    b.seasonal = true;
    if (b.end.slice(5, 7) === "12") b.value = 35;
  }
  return b;
}
const spending = (b) => ["activation", "spend"].includes(b.kind);
const units = (b) => ["券", "次"].includes(b.kind);
const amountText = (b, n) => (units(b) ? n + b.kind : money(n));
const enroll = (b) => ["activation", "enroll"].includes(b.kind);
function updates(c) {
  const list = [];
  for (const row of templates[c.t][3]) {
    const fresh = makeItem(c.t, row, c.renew);
    const prior = c.items.find(
      (b) => b.name.trim().toLowerCase() === fresh.name.toLowerCase(),
    );
    if (!prior)
      list.push({
        text: "新增 " + fresh.name,
        apply: () => c.items.push(fresh),
      });
    else if (
      fresh.seasonal &&
      prior.seasonal === undefined &&
      prior.cycle === 1 &&
      [15, 35].includes(prior.value)
    )
      list.push({
        text: "Uber Cash · 12 月自动调整至 $35",
        apply: () => {
          prior.seasonal = true;
          prior.value = Math.max(prior.used, fresh.value);
        },
      });
    else if (c.t === 2 && prior.cycle === 0 && prior.value === 50)
      list.push({
        text: "Hotel Credit · $50 → $100 / 持卡年",
        apply: () =>
          Object.assign(prior, { cycle: 99, end: fresh.end, value: 100 }),
      });
  }
  return list;
}
function review(i) {
  const c = db[i],
    changes = updates(c);
  show(
    "补充模板",
    changes
      .map(
        (x, j) =>
          '<p><label><input type="checkbox" checked style="display:inline;width:auto" value="' +
          j +
          '"> ' +
          escapeText(x.text) +
          "</label></p>",
      )
      .join("") + '<button class="save" id="applyChanges">应用勾选项</button>',
  );
  $("#applyChanges").onclick = () => {
    modal
      .querySelectorAll("input:checked")
      .forEach((el) => changes[el.value].apply());
    save();
  };
}
function manage(i, remove = false) {
  const c = db[i];
  if (remove) {
    if (
      !confirm("永久删除 " + title(c) + " · " + label(c) + " 和全部历史记录？")
    )
      return;
    db.splice(i, 1);
  } else c.archived = !c.archived;
  save();
}
function extra(i) {
  const c = db[i],
    count = updates(c).length;
  return `<a href="https://${official[c.t]}" target="_blank" rel="noreferrer">官方参考 ↗</a>
 <p>${notes[c.t]}</p>
 <small>模板核对于 2026-12-27 · 资格和期限以账户条款为准。券按发放周期统计。</small>
 ${c.t === 13 ? '<button class="save" onclick="category(' + i + ')">' + escapeText(c.category || "选择返现类别") + " · " + escapeText(c.tier || "Gold") + " · " + (3 * (1 + (Number(c.boost ?? 25) || 0) / 100)).toFixed(2) + "%</button>" : ""}
 ${count ? '<button class="save" onclick="review(' + i + ')">查看模板更新 · ' + count + "</button>" : ""}
 <div class="line"><button class="more" onclick="manage(${i})">${c.archived ? "恢复" : "归档"}</button>${c.archived ? '<button onclick="manage(' + i + ',true)">永久删除</button>' : ""}</div>`;
}
function category(i) {
  const c = db[i];
  form(
    "返现设置",
    field("category", "自选类别", c.category || "", "text") +
      field("tier", "会员等级", c.tier || "Gold", "text") +
      field("boost", "会员加成 %（按账户核实）", c.boost ?? 25),
    (v) => Object.assign(c, v),
  );
}
function option(name, label, state) {
  return (
    '<label style="display:block;margin:12px 0"><input style="display:inline;width:auto" type="checkbox" name="' +
    name +
    '" ' +
    (state ? "checked" : "") +
    "> " +
    label +
    "</label>"
  );
}
const memberships = {
  1: [
    "Priority Pass",
    "Hilton Gold",
    "Marriott Gold",
    "Hertz",
    "Avis",
    "National",
  ],
  3: ["Hilton Diamond"],
  8: ["Discoverist"],
  9: ["Marriott Silver"],
  11: ["Marriott Gold", "Priority Pass"],
};
function memberPanel(i) {
  const c = db[i],
    names = memberships[c.t];
  if (!names) return "";
  return (
    "<details><summary>会籍与注册 · " +
    names.filter((n) => c.activeNames?.includes(n)).length +
    "/" +
    names.length +
    "</summary>" +
    names
      .map(
        (n, k) =>
          '<button class="row" onclick="membership(' +
          i +
          "," +
          k +
          ')">' +
          icon(c.activeNames?.includes(n) ? "circle-check" : "plus") +
          n +
          (c.activeNames?.includes(n) ? " · 已激活" : " · 待确认") +
          "</button>",
      )
      .join("") +
    "</details>"
  );
}
function membership(i, k) {
  const c = db[i],
    n = memberships[c.t][k],
    active = new Set(c.activeNames || []);
  if (active.has(n)) active.delete(n);
  else active.add(n);
  c.activeNames = [...active];
  Promise.resolve(save()).then(() => {
    if (!modal.open) {
      detail(i);
      modal.querySelector("details").open = true;
      modal.querySelector("details").scrollIntoView();
    }
  });
}
