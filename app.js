const $ = (s) => document.querySelector(s),
  modal = $("dialog"),
  icon = (n) => '<i style="--icon:url(icons/' + n + '.svg)"></i>';
const date = (n) => {
  let d = new Date();
  d.setDate(d.getDate() + n);
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
const money = (n) => "$" + Number(n.toFixed(2)).toLocaleString("en-US"),
  days = (d) => Math.round((Date.parse(d) - Date.parse(date(0))) / 86400000),
  left = (d) =>
    days(d) < 0 ? "已过期" : days(d) ? "剩 " + days(d) + " 天" : "今天截止";
function card(t, p, num, renew) {
  let [name, slug, fee, items] = templates[t];
  return {
    t,
    p,
    num,
    renew,
    fee,
    items: items.map((row) => makeItem(t, row, renew)),
  };
}
function demo() {
  let a = card(0, 1, "4281", date(19)),
    b = card(1, 2, "6025", date(47)),
    c = card(2, 1, "3190", date(135));

  a.items[1].used = 10;

  b.items[1].used = 175;
  c.items[0].end = date(12);
  c.sub = { reward: "75,000 UR", goal: 5000, spent: 3250, end: date(32) };
  return [a, b, c];
}
let db = JSON.parse(localStorage.getItem("perks-v1") || "null") || demo(),
  person = 0,
  page = 0;
const title = (c) => templates[c.t][0],
  id = (c) => db.indexOf(c),
  img = (c, k = "thumb") =>
    '<img class="' +
    k +
    '" alt="' +
    title(c) +
    '" src="' +
    templates[c.t][1] +
    '.png">',
  label = (c) => "P" + c.p + " · •• " + c.num;
const tabs = ["首页", "卡包", "福利", "SUB", "统计"],
  icons = ["house", "wallet", "gift", "target", "chart-no-axes-column"];
function go(n) {
  page = n;
  render();
  scrollTo(0, 0);
}
function save() {
  snapshotFees(db);
  updatePeriods(db, date(0));
  if (wallet) return saveCloud();
  localStorage.setItem("perks-v1", JSON.stringify(db));
  modal.close();
  render();
}
function heading(s, n) {
  return (
    '<div class="line"><h2>' +
    s +
    "</h2>" +
    (n
      ? '<button class="more" onclick="go(' +
        n +
        ')">查看全部' +
        icon("chevron-right") +
        "</button>"
      : "") +
    "</div>"
  );
}
function benefits(items) {
  return (
    '<section class="panel">' +
    (items
      .map(({ c, b }) => {
        let done = b.used === b.value,
          k = id(c) + "," + c.items.indexOf(b);
        return (
          '<div class="row">' +
          img(c) +
          '<button class="grow" onclick="benefit(' +
          k +
          ')"><b>' +
          (b.hidden ? "已隐藏 · " : "") +
          escapeText(b.name) +
          (spending(b) ? " · 消费" : "") +
          (enroll(b) ? (b.enrolled ? " · 已激活" : " · 待激活") : "") +
          "</b><small>" +
          title(c) +
          " · " +
          label(c) +
          "<br>" +
          cycles[b.cycle || 0] +
          " · " +
          b.end +
          '</small></button><div class="price">' +
          amountText(b, done ? b.value : b.value - b.used) +
          "<small>" +
          (done ? "已使用" : left(b.end)) +
          '</small></div><button aria-label="' +
          (done ? "撤销使用" : "全部使用") +
          '" class="tick ' +
          (done ? "done" : "") +
          '" onclick="toggle(' +
          k +
          ')">' +
          icon(done ? "circle-check" : "check") +
          "</button></div>"
        );
      })
      .join("") || '<div class="row">暂无待使用福利</div>') +
    "</section>"
  );
}
function toggle(i, j) {
  let b = db[i].items[j];
  if (!spending(b)) {
    if (b.used < b.value && b.end < date(0)) return ledger(i, j);
    quickUse(b);
  } else if (b.used === b.value) b.used = b.before || 0;
  else {
    b.before = b.used;
    b.used = b.value;
  }
  let d = modal.open ? detailId : null;
  save();
  if (d !== null) detail(d);
}
let detailId = null;
function bonus(c) {
  let s = c.sub;
  return (
    '<button class="panel pad" style="width:100%;text-align:left" onclick="sub(' +
    id(c) +
    ')"><div class="line"><b>' +
    escapeText(s.reward) +
    "</b><span>" +
    left(s.end) +
    "</span></div><small>" +
    title(c) +
    " · " +
    label(c) +
    '</small><progress value="' +
    s.spent +
    '" max="' +
    s.goal +
    '"></progress><div class="line">' +
    money(s.spent) +
    " / " +
    money(s.goal) +
    "<b>" +
    Math.round((s.spent / s.goal) * 100) +
    "%</b></div></button>"
  );
}
let hideUsed = localStorage.getItem("perks-hide-used") === "1";
function changeUsedFilter(enabled) {
  hideUsed = enabled;
  localStorage.setItem("perks-hide-used", enabled ? "1" : "0");
  render();
}
function render() {
  refreshQuarters();
  let cards = db.filter((c) => !c.archived && (!person || c.p === person)),
    items = cards
      .flatMap((c) => c.items.filter((b) => !b.hidden).map((b) => ({ b, c })))
      .sort((a, b) => a.b.end.localeCompare(b.b.end)),
    pending = items.filter(({ b }) => b.used < b.value && days(b.end) >= 0);
  let sum = (k) =>
      items
        .filter(({ b }) => !units(b) && !spending(b))
        .reduce((n, { b }) => n + b[k], 0),
    total = sum("used"),
    fees = cards.reduce((n, c) => n + c.fee, 0);
  $("header").innerHTML =
    '<button class="brand" onclick="account()">' +
    icon("layers") +
    "CardPerks <small>" +
    (wallet ? "家庭 ▾" : "Demo · 登录") +
    '</small></button><div class="seg">' +
    ["全部家庭", "P1", "P2"]
      .map(
        (s, i) =>
          '<button class="' +
          (person === i ? "active" : "") +
          '" onclick="person=' +
          i +
          ';render()">' +
          s +
          "</button>",
      )
      .join("") +
    '</div><button aria-label="添加信用卡" class="add" onclick="edit()">' +
    icon("plus") +
    "</button>";
  $("nav").innerHTML = tabs
    .map(
      (s, i) =>
        '<button class="' +
        (page === i ? "selected" : "") +
        '" onclick="go(' +
        i +
        ')">' +
        icon(icons[i]) +
        s +
        "</button>",
    )
    .join("");
  let hero =
    '<section class="hero"><small>当期已用福利 · USD</small><strong>' +
    money(total) +
    "</strong><span>" +
    cards.length +
    " 张卡　·　" +
    pending.length +
    ' 项待用</span><button aria-label="打开卡包" class="fan" onclick="go(1)">' +
    cards
      .slice(0, 3)
      .reverse()
      .map((c) => img(c, ""))
      .join("") +
    "</button></section>";
  let subs =
    cards
      .filter((c) => c.sub)
      .map(bonus)
      .join("") ||
    '<button class="save" onclick="go(1)">从卡包添加开卡奖励</button>';
  let renew =
    '<div class="panel">' +
    [...cards]
      .sort((a, b) => a.renew.localeCompare(b.renew))
      .map(
        (c) =>
          '<button class="row" onclick="detail(' +
          id(c) +
          ')">' +
          img(c) +
          '<div class="grow"><b>' +
          title(c) +
          "</b><small>" +
          label(c) +
          " · " +
          c.renew +
          "</small></div>" +
          money(c.fee) +
          "</button>",
      )
      .join("") +
    "</div>";
  const cardGrid = issuers
    .map(([bank, ids]) => {
      const group = cards.filter((c) => ids.includes(c.t));
      if (!group.length) return "";
      const tiles = group
        .map(
          (c) => `<button class="panel pad" onclick="detail(${id(c)})">
            ${img(c, "full")}<b>${title(c)}</b>
            <small>${label(c)} · 续费 ${c.renew}</small>
          </button>`,
        )
        .join("");
      return `<section class="issuer-group" aria-label="${bank}">
        <div class="line"><h3>${bank}</h3><small>${group.length} 张</small></div>
        <div class="cards">${tiles}</div>
      </section>`;
    })
    .join("");
  $("main").innerHTML =
    [
      shoppingPicker(cards) +
      hero +
        quarterPanel(cards) +
        '<div class="grid"><div>' +
        heading("即将到期", 2) +
        benefits(pending.slice(0, 4)) +
        "</div><div>" +
        heading("开卡奖励", 3) +
        subs +
        "</div></div>" +
        heading("下次续费", 1) +
        renew,
      heading("我的卡包") +
        cardGrid +
        db
          .map((c, i) =>
            c.archived && (!person || person === c.p)
              ? '<button class="row" onclick="detail(' +
                i +
                ')">已归档 · ' +
                title(c) +
                " · " +
                label(c) +
                "</button>"
              : "",
          )
          .join(""),
      `<div class="line"><h2>当期福利</h2><label class="used-filter"><input type="checkbox" id="hide-used" onchange="changeUsedFilter(this.checked)" ${hideUsed ? "checked" : ""}>隐藏已用完</label></div>` +
        benefits(hideUsed ? items.filter(({ b }) => b.used < b.value) : items),
      heading("开卡奖励 · SUB") + subs,
      annualList(cards) +
        `<button class="backup-entry row" onclick="backupMenu()">备份与恢复 <small>JSON　›</small></button>` +
        heading("当期福利使用率") +
        '<div class="panel pad">' +
        money(total) +
        " / " +
        money(sum("value")) +
        '<progress value="' +
        total +
        '" max="' +
        (sum("value") || 1) +
        '"></progress>年费合计 ' +
        money(fees) +
        "</div>" +
        renew,
    ][page] +
    "<footer>" +
    (wallet
      ? "家庭云端 · 模板权益与日期请核实"
      : "Demo · 示例权益与日期 · 仅保存在本机") +
    "</footer>";
}
function show(name, html) {
  modal.innerHTML =
    '<div class="line"><h2>' +
    name +
    '</h2><button aria-label="关闭" class="close" onclick="modal.close()">' +
    icon("x") +
    "</button></div>" +
    html;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function detail(i) {
  detailId = i;
  let c = db[i];
  show(
    title(c),
    img(c, "full") +
      '<div class="line">' +
      label(c) +
      '<button class="more" onclick="edit(' +
      i +
      ')">编辑卡片</button></div><p>Renewal　' +
      c.renew +
      "　·　年费 " +
      money(c.fee) +
      '</p><a target="_blank" rel="noopener noreferrer" href="https://www.uscreditcardguide.com/' +
      templates[c.t][1] +
      '/">北美信用卡指南 ' +
      icon("arrow-up-right") +
      "</a>" +
      `<button class="save" onclick="reviewYear(${i})">持卡年度收益 ›</button>` +
      extra(i) +
      memberPanel(i) +
      "<h3>当期福利</h3>" +
      benefits(c.items.map((b) => ({ b, c }))) +
      '<button class="save" onclick="benefit(' +
      i +
      ')">添加福利</button>' +
      (c.sub
        ? bonus(c)
        : '<button class="more" onclick="sub(' +
          i +
          ')">添加开卡奖励</button>'),
  );
}
const escapeText = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
function field(
  key,
  name,
  value = "",
  type = "number",
  extra = 'min="0" step=".01"',
) {
  return (
    "<label>" +
    name +
    '<input required type="' +
    type +
    '" name="' +
    key +
    '" value="' +
    escapeText(value) +
    '" ' +
    (type === "number"
      ? extra
      : type === "text"
        ? 'maxlength="42" pattern=".*\\S.*"'
        : extra === "digits"
          ? 'pattern="[0-9]{4}" maxlength="4"'
          : "") +
    "></label>"
  );
}
function form(name, html, fn) {
  show(name, "<form>" + html + '<button class="save">保存</button></form>');
  $("form").onsubmit = (e) => {
    e.preventDefault();
    let v = Object.fromEntries(new FormData(e.target));
    for (let el of e.target.querySelectorAll("[type=number],select[name]"))
      v[el.name] = +v[el.name];
    if (fn(v) === false) return;
    save();
  };
}
const issuers = [
  ["American Express", [0, 1, 3, 4]],
  ["Chase", [2, 5, 6, 7, 8, 9, 10, 11, 17]],
  ["Bank of America", [13, 14, 15]],
  ["Bilt", [12]],
  ["Discover", [16]],
  ["Citi", [18, 19]],
];
function issuerPicker() {
  return `<label>发卡银行 / 品牌<select required onchange="selectIssuer(this)">
 <option value="" disabled selected>请选择银行</option>
 ${issuers.map(([name, ids], i) => `<option value="${i}">${name} · ${ids.length} 张</option>`).join("")}
 </select></label>
 <label>卡片模板<select name="t" required disabled onchange="this.form.fee.value=templates[this.value][2]"><option>请先选择银行</option></select></label>`;
}
function selectIssuer(select) {
  const ids = issuers[select.value][1],
    { t, fee } = select.form.elements;
  t.replaceChildren(...ids.map((id) => new Option(templates[id][0], id)));
  t.disabled = false;
  fee.value = templates[t.value][2];
}
function edit(i) {
  let c = db[i] || card(0, person || 1, "", date(365));
  form(
    db[i] ? "编辑信用卡" : "添加信用卡",
    (!db[i] ? issuerPicker() : "") +
      '持卡人<select name="p"><option value="1">P1</option><option value="2" ' +
      (c.p === 2 ? "selected" : "") +
      ">P2</option></select>" +
      field("num", "卡号后四位", c.num, "tel", "digits") +
      field("renew", "下次续费", c.renew, "date") +
      field("fee", "年费 USD", db[i] ? c.fee : ""),
    (v) => {
      if (db[i]) {
        Object.assign(c, v);
        for (const b of c.items)
          if (b.cycle === 99 && b.end >= date(0))
            b.end = periodEnd(date(0), 99, c.renew);
      } else db.push({ ...card(v.t, v.p, v.num, v.renew), ...v });
      if (person) person = v.p;
      page = 1;
    },
  );
}
function benefit(i, j) {
  let c = db[i],
    b = c.items[j] || { name: "", value: 10, used: 0, end: date(30) };
  form(
    "记录福利",
    (j !== undefined && !spending(b)
      ? `<button type="button" class="save" onclick="ledger(${i},${j})">使用明细 · 补日期 / 编辑 ›</button>`
      : "") +
      field("name", "福利名称", b.name, "text") +
      option("hidden", "隐藏并排除当期统计", b.hidden) +
      (enroll(b) ? option("enrolled", "已注册 / 已激活", b.enrolled) : "") +
      (b.seasonal !== undefined
        ? option("seasonal", "按月自动使用 $15 / 12 月 $35", b.seasonal)
        : "") +
      `重置周期<select name="cycle" onchange="this.form.end.readOnly=!!+this.value;if(+this.value)this.form.end.value=periodEnd(date(0),+this.value,'${c.renew}')">${Object.entries(
        cycles,
      )
        .map(
          ([key, label]) =>
            '<option value="' +
            key +
            '" ' +
            (+key === (b.cycle || 0) ? "selected" : "") +
            ">" +
            label +
            "</option>",
        )
        .join("")}</select>` +
      field("end", "截止日期", b.end, "date").replace(
        "<input",
        b.cycle ? "<input readonly" : "<input",
      ) +
      field(
        "value",
        units(b) ? "数量" : spending(b) ? "消费目标 USD" : "额度 USD",
        b.value,
        "number",
        'min=".01" step=".01" oninput="this.form.used.max=this.value"',
      ) +
      field(
        "used",
        units(b) ? "已使用数量" : spending(b) ? "累计消费 USD" : "已使用 USD",
        b.used,
        "number",
        'min="0" step=".01" max="' + b.value + '"',
      ) +
      (!spending(b)
        ? "<small>增加累计用量会按今天记录差额。折价或补录请使用明细。</small>"
        : "") +
      (b.history?.length
        ? "<details><summary>历史记录</summary>" +
          b.history
            .slice()
            .reverse()
            .map(
              (h) =>
                "<p>" +
                escapeText(h.end) +
                " · " +
                amountText(b, h.used) +
                " / " +
                amountText(b, h.value) +
                "</p>",
            )
            .join("") +
          "</details>"
        : ""),
    (v) => {
      if (!spending(b)) {
        if (v.used < b.used) {
          alert("请在使用明细中修改或删除记录。旧金额请先补日期。");
          return false;
        }
        const amount = (cents(v.used) - cents(b.used)) / 100;
        if (b.entries) v.entries = b.entries.slice();
        if (amount > 0) {
          if (!v.cycle && v.end < date(0)) {
            alert("请在使用明细中补录实际日期");
            return false;
          }
          (v.entries ??= []).push({
            day: date(0),
            amount,
            actual: units(b) ? 0 : amount,
            note: "",
          });
        }
      }
      if (v.cycle) v.end = periodEnd(date(0), v.cycle, c.renew);
      v.hidden = !!v.hidden;
      v.kind = b.kind || "";
      if (enroll(b)) v.enrolled = !!v.enrolled;
      if (b.seasonal !== undefined)
        v.seasonal =
          !!v.seasonal &&
          v.cycle === 1 &&
          v.value === (v.end.slice(5, 7) === "12" ? 35 : 15);

      if (b.allocation && b.end === v.end) v.allocation = b.allocation;
      if (b.history) v.history = b.history;
      c.items[j ?? c.items.length] = v;
    },
  );
}
function sub(i) {
  let c = db[i],
    s = c.sub || { reward: "", goal: 4000, spent: 0, end: date(90) };
  form(
    "开卡奖励",
    field("reward", "奖励", s.reward, "text") +
      field("goal", "消费目标 USD", s.goal, "number", 'min=".01" step=".01"') +
      field("spent", "累计消费 USD", s.spent) +
      field("end", "截止日期", s.end, "date"),
    (v) => {
      c.sub = v;
    },
  );
}
function refreshPeriods() {
  if ((hosted && !wallet) || busy || modal.open || document.hidden) return;
  if (updatePeriods(db, date(0))) save();
  else refreshQuarters();
}
document.addEventListener("visibilitychange", refreshPeriods);
modal.addEventListener("close", refreshPeriods);
setInterval(refreshPeriods, 60000);
if (!hosted) {
  refreshPeriods();
  render();
}
startCloud();
