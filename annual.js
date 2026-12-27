// Benefit periods own the amount used. The transaction date determines the fee year.
const cents = (n) => Math.round(n * 100);
const anniversary = (renew, y) =>
  y +
  renew.slice(4, 8) +
  String(
    Math.min(+renew.slice(8), +endOfPeriod(y + renew.slice(4), 1).slice(8)),
  ).padStart(2, "0");
function feeYear(c, day = date(0)) {
  const y = +day.slice(0, 4);
  return day < anniversary(c.renew, y) ? y - 1 : y;
}
const periodsOf = (b) => [b, ...(b.history || [])];
const undated = (p) =>
  (cents(p.used) -
    (p.entries || []).reduce((sum, e) => sum + cents(e.amount), 0)) /
  100;
const choices = ["未决定", "保留", "取消", "降级", "申请挽留"];
function annualReport(c, y = feeYear(c)) {
  const start = anniversary(c.renew, y),
    next = anniversary(c.renew, y + 1);
  const end = new Date(Date.parse(next) - 86400000).toISOString().slice(0, 10);
  const year = c.years?.[y],
    fee = year?.fee ?? (y === feeYear(c) ? c.fee : null);
  let actual = 0,
    pending = 0,
    rows = [];
  c.items.forEach((b, j) => {
    if (spending(b)) return;
    for (const p of periodsOf(b)) {
      const legacy = legacyCredit(c, b, p);
      if (undated(p) > 0 && legacy?.year === undefined) pending++;
      if (legacy?.year === y) {
        actual += cents(legacy.amount);
        rows.push({
          j,
          b,
          e: { day: "", amount: legacy.amount, actual: legacy.amount },
        });
      }
      for (const e of p.entries || []) {
        if (e.day < start || e.day >= next) continue;
        actual += cents(e.actual);
        rows.push({ j, b, e });
      }
    }
  });
  rows.sort((a, b) => b.e.day.localeCompare(a.e.day));
  return {
    start,
    end,
    rows,
    fee,
    pending,
    estimated: !year || year.estimated,
    actual: actual / 100,
    net: fee === null ? null : (actual - cents(fee)) / 100,
    rate: fee ? Math.round((actual * 100) / cents(fee)) : null,
  };
}
function validAnnual(c) {
  const positive = (n) =>
    Number.isFinite(n) && n >= 0 && Number.isSafeInteger(cents(n));
  const record = (o) => o && typeof o === "object" && !Array.isArray(o);
  if (
    c.years !== undefined &&
    (!record(c.years) ||
      !Object.entries(c.years).every(
        ([y, v]) =>
          /^\d{4}$/.test(y) &&
          record(v) &&
          positive(v.fee) &&
          choices[v.choice] !== undefined &&
          Number.isInteger(v.choice) &&
          typeof v.note === "string",
      ))
  )
    return false;
  return c.items.every((b) =>
    periodsOf(b).every(
      (p) =>
        (p.allocation === undefined ||
          (record(p.allocation) &&
            Number.isInteger(p.allocation.year) &&
            (p.allocation.year === 0 ||
              (p.allocation.year >= 1000 && p.allocation.year <= 9999)) &&
            typeof p.allocation.boundary === "string" &&
            /^\d\d-\d\d$/.test(p.allocation.boundary) &&
            p.allocation.end === p.end)) &&
        (p.entries === undefined ||
          (Array.isArray(p.entries) &&
            p.entries.every(
              (e) =>
                record(e) &&
                typeof e.day === "string" &&
                /^\d{4}-\d\d-\d\d$/.test(e.day) &&
                Number.isFinite(Date.parse(e.day)) &&
                new Date(e.day).toISOString().slice(0, 10) === e.day &&
                positive(e.amount) &&
                cents(e.amount) > 0 &&
                positive(e.actual) &&
                typeof e.note === "string",
            ) &&
            undated(p) >= 0)),
    ),
  );
}
function postEntry(c, b, e, original, allocating = false) {
  const end = b.cycle ? periodEnd(e.day, b.cycle, c.renew) : b.end;
  if (e.day < "1000-01-01" || e.day > date(0) || e.day > end || end > b.end)
    throw Error("请选择已发生且在福利有效期内的日期。");
  const source = periodsOf(b).find((p) => p.entries?.includes(original));
  const target = periodsOf(b).find((p) => p.end === end) || {
    end,
    value: b.seasonal ? (end.slice(5, 7) === "12" ? 35 : 15) : b.value,
    used: 0,
  };
  if (
    allocating &&
    (allocating !== target || cents(e.amount) > cents(undated(target)))
  )
    throw Error("请核对原福利周期及待补金额。");
  const next =
    cents(target.used) +
    (allocating ? 0 : cents(e.amount)) -
    (source === target ? cents(original.amount) : 0);
  if (next > cents(target.value))
    throw Error("超过该期额度。已有金额请使用「补日期」，避免重复计入。");
  if (source) removeEntry(source, original);
  if (!periodsOf(b).includes(target)) (b.history ??= []).push(target);
  target.used = next / 100;
  (target.entries ??= []).push(e);
  if (!undated(target)) delete target.allocation;
  delete target.before;
}
function removeEntry(p, e) {
  p.entries.splice(p.entries.indexOf(e), 1);
  p.used = (cents(p.used) - cents(e.amount)) / 100;
  delete p.before;
}
function quickUse(b) {
  if (b.used === b.value) {
    const last = b.entries?.at(-1);
    if (last) removeEntry(b, last);
    else {
      b.used = b.before || 0;
      if (!b.used) delete b.allocation;
    }
  } else {
    const amount = (cents(b.value) - cents(b.used)) / 100;
    (b.entries ??= []).push({
      amount,
      day: date(0),
      actual: units(b) ? 0 : amount,
      note: "",
    });
    b.used = b.value;
  }
}
function netText(r) {
  return r.net === null
    ? "待填年费"
    : (r.net < 0 ? "−" : r.net > 0 ? "+" : "") + money(Math.abs(r.net));
}
function annualList(cards) {
  const reports = cards
    .map((c) => ({ c, r: annualReport(c) }))
    .sort((a, b) => a.r.net - b.r.net);
  const net = reports.reduce((n, { r }) => n + cents(r.net), 0) / 100;
  const total = reports.reduce((n, { r }) => n + cents(r.actual), 0) / 100;
  const overview = `<section class="hero"><small>各卡当前持卡年 · 合计净收益</small><strong>${netText({ net })}</strong><span>实际价值 ${money(total)}　·　年费 ${money(total - net)}</span></section>`;
  return (
    overview +
    legacySummary(cards) +
    "<h2>持卡年度净收益</h2><small>按每张卡的续费日划分 · 从净收益最低开始</small>" +
    reports
      .map(
        ({
          c,
          r,
        }) => `<button class="panel pad annual" onclick="reviewYear(${id(c)})">
 <div class="row">${img(c)}<div class="grow"><b>${title(c)}</b><small>${label(c)}</small></div>
 <b class="${r.net < 0 ? "loss" : "gain"}">${netText(r)}</b></div>
 <small>${r.start} — ${r.end}</small>
 <div class="line"><span>实际价值 ${money(r.actual)}</span><span>年费${r.estimated ? " (估)" : ""} ${money(r.fee)}</span></div>
 <small>${r.rate === null ? "无年费" : "回收率 " + r.rate + "%"} · ${choices[c.years?.[feeYear(c)]?.choice ?? 0]} ${r.pending ? " · " + r.pending + " 期待确认" : ""} ›</small></button>`,
      )
      .join("") +
    "<small>只计有日期的实际价值，含已隐藏福利的已用记录。消费目标和 SUB 不计入。年费默认采用卡片设置，可按年修改。</small>"
  );
}
function reviewYear(i, y = feeYear(db[i])) {
  const c = db[i],
    r = annualReport(c, y),
    prev = annualReport(c, y - 1);
  const pending = c.items
    .map((b, j) =>
      !spending(b) && periodsOf(b).some((p) => undated(p) > 0)
        ? `<button class="row" onclick="ledger(${i},${j})">${escapeText(b.name)} ›</button>`
        : "",
    )
    .join("");
  show(
    title(c),
    `<div class="line"><button class="more" onclick="reviewYear(${i},${y - 1})">‹ 上年</button><b>${y} – ${y + 1}</b><button class="more" ${y >= feeYear(c) ? "disabled" : ""} onclick="reviewYear(${i},${y + 1})">下年 ›</button></div>
 <p>${label(c)} · ${r.start} — ${r.end}</p>
 <h2>净收益 ${netText(r)}</h2><p>实际价值 ${money(r.actual)} · 年费 ${c.years?.[y]?.estimated || (!c.years?.[y] && r.fee !== null) ? "(估)" : ""}${r.fee === null ? "待填" : money(r.fee)} ${r.rate === null ? "" : "· " + r.rate + "%"}</p>
 <small>上年度净收益 ${netText(prev)} · 决策 ${choices[c.years?.[y]?.choice ?? 0]}</small>
 <p>${escapeText(c.years?.[y]?.note || "")}</p>
 <button class="save" onclick="editYear(${i},${y})">记录实付年费与续卡决定</button>
 <h3>收益明细</h3>${r.rows.map(({ b, j, e }) => `<button class="row" onclick="ledger(${i},${j})"><div class="grow">${escapeText(b.name)}<small>${e.day || "日期未知 · 按面值计入"} · 使用 ${amountText(b, e.amount)}</small></div>${money(e.actual)} ›</button>`).join("") || "<small>本年度暂无已确认记录</small>"}
 <button class="save" onclick="chooseBenefit(${i})">＋ 记录或补录福利</button>
 ${pending ? "<h3>日期未知 · 含已归属及排除项</h3>" + pending : ""}`,
  );
}
function editYear(i, y) {
  const c = db[i],
    v = c.years?.[y];
  form(
    y + " 年起 · 续卡评估",
    field(
      "fee",
      "该年度实付年费 USD",
      v?.fee ?? (y === feeYear(c) ? c.fee : ""),
    ) +
      `续卡决定<select name="choice">${choices.map((n, j) => '<option value="' + j + '" ' + (v?.choice === j ? "selected" : "") + ">" + n + "</option>").join("")}</select>` +
      noteField(v),
    (data) => {
      (c.years ??= {})[y] = data;
    },
  );
}
function noteField(v) {
  return (
    '<label>备注<input maxlength="180" name="note" value="' +
    escapeText(v?.note || "") +
    '"></label>'
  );
}
function chooseBenefit(i) {
  show(
    "选择福利",
    db[i].items
      .map((b, j) =>
        spending(b)
          ? ""
          : `<button class="row" onclick="ledger(${i},${j})">${escapeText(b.name)} ›</button>`,
      )
      .join("") +
      `<button class="save" onclick="benefit(${i})">添加自定义福利</button>`,
  );
}
function ledger(i, j) {
  const b = db[i].items[j];
  show(
    escapeText(b.name),
    `<p>本期已用 ${amountText(b, b.used)} / ${amountText(b, b.value)}</p>
 <button class="save" onclick="entryForm(${i},${j})">＋ 记录使用 / 历史补录</button>
 <small>按使用日期分配年度。券请手填实际节省金额。</small>` +
      periodsOf(b)
        .map((p, k) => {
          const gap = undated(p);
          const a = legacyCredit(db[i], b, p);
          return (
            (gap > 0
              ? `<button class="row" onclick="entryForm(${i},${j},${k},-1)">${a?.year ? a.year + " 年度已计入 · " : a?.year === 0 ? "已排除 · " : ""}截至 ${p.end} · ${amountText(b, gap)} · 补日期 ›</button>`
              : "") +
            (p.entries || [])
              .map(
                (e, n) =>
                  `<button class="row" onclick="entryForm(${i},${j},${k},${n})"><div class="grow">${e.day || "日期未知 · 按面值计入"} · 使用 ${amountText(b, e.amount)}<small>${escapeText(e.note)}</small></div>实际 ${money(e.actual)} ›</button>`,
              )
              .join("")
          );
        })
        .join("") +
      `<button class="more" onclick="reviewYear(${i})">查看持卡年度收益 ›</button>`,
  );
}
function entryForm(i, j, k, n) {
  const c = db[i],
    b = c.items[j],
    p = periodsOf(b)[k],
    original = p?.entries?.[n],
    allocating = n === -1 ? p : false;
  const amount =
    original?.amount ??
    (allocating ? undated(p) : (cents(b.value) - cents(b.used)) / 100 || "");
  form(
    original ? "修改记录" : allocating ? "确认旧记录日期" : "记录福利使用",
    field(
      "day",
      "实际使用日期",
      original?.day ?? (allocating ? "" : date(0)),
      "date",
    ) +
      field(
        "amount",
        units(b) ? "使用数量" : "使用金额 USD",
        amount,
        "number",
        units(b) ? 'min="1" step="1"' : 'min=".01" step=".01"',
      ) +
      field(
        "actual",
        "实际价值 USD（可填 0）",
        original?.actual ?? (units(b) ? 0 : amount),
      ) +
      noteField(original) +
      (original
        ? '<button type="button" class="more" id="removeRecord">删除本笔</button>'
        : ""),
    (v) => {
      try {
        postEntry(c, b, v, original, allocating);
      } catch (e) {
        alert(e.message);
        return false;
      }
    },
  );
  const f = $("form").elements;
  f.day.min = "1000-01-01";
  f.day.max = date(0);
  let linked = !units(b) && (!original || original.actual === original.amount);
  f.amount.oninput = () => {
    if (linked) f.actual.value = f.amount.value;
  };
  f.actual.oninput = () => {
    linked = false;
  };
  if (original)
    $("#removeRecord").onclick = () => {
      if (confirm("删除本笔记录并撤销对应使用量？")) {
        removeEntry(p, original);
        save();
      }
    };
}
function snapshotFees(cards) {
  for (const c of cards) {
    if (c.archived) continue;
    const y = feeYear(c);
    const years = (c.years ??= {});
    if (!years[y] || years[y].estimated)
      years[y] = { fee: c.fee, choice: 0, note: "", estimated: true };
  }
}

// Derive only the undated remainder. Recording a real date replaces that share.
function legacyCredit(c, b, p) {
  const amount = undated(p);
  if (amount <= 0 || units(b) || spending(b)) return null;
  const months = b.cycle;
  let first;
  if ([1, 3, 6, 12].includes(months) && endOfPeriod(p.end, months) === p.end) {
    first = new Date(
      Date.UTC(+p.end.slice(0, 4), +p.end.slice(5, 7) - months, 1),
    )
      .toISOString()
      .slice(0, 10);
  }
  const years = first
    ? [...new Set([feeYear(c, first), feeYear(c, p.end)])].filter(
        (y) => y <= feeYear(c),
      )
    : [];
  const automatic =
    !b.hidden &&
    first &&
    first <= date(0) &&
    feeYear(c, first) === feeYear(c, p.end);
  const choice = p.allocation;
  const selected =
    choice?.boundary === c.renew.slice(5) &&
    choice.end === p.end &&
    (choice.year === 0 || years.includes(choice.year))
      ? choice.year
      : null;
  const year = selected ?? (automatic ? years[0] : undefined);
  return {
    c,
    b,
    p,
    amount,
    years,
    year,
    selected,
    first,
    kind: b.hidden ? "隐藏福利" : automatic ? "自动归属" : "待确认年度",
  };
}
function legacyRows(cards) {
  return cards.flatMap((c) =>
    c.items.flatMap((b) =>
      periodsOf(b)
        .map((p) => legacyCredit(c, b, p))
        .filter(Boolean),
    ),
  );
}
function legacySummary(cards) {
  const rows = legacyRows(cards);
  if (!rows.length) return "";
  const sum = (items) =>
    money(items.reduce((n, x) => n + cents(x.amount), 0) / 100);
  const due = rows.filter((x) => x.year === undefined);
  return `<button class="legacy-summary row panel" onclick="legacyReview()"><div class="grow"><b>旧记录核对 · ${due.length} 项待确认 ›</b><small>全部年度 · 未计入 ${sum(due)}（含隐藏 ${sum(due.filter((x) => x.b.hidden))}）</small><small>日期未知 · 按面值计入 ${sum(rows.filter((x) => x.year))}</small></div></button>`;
}
function legacyReview() {
  const rows = legacyRows(
    db.filter((c) => !c.archived && (!person || c.p === person)),
  );
  let html =
    "<small>仅处理未注明日期的金额。选择持卡年按面值计入，保留原使用金额。部分使用或折价请在卡片收益明细中补日期。隐藏项请逐项核实。</small>";
  for (const kind of ["待确认年度", "隐藏福利", "自动归属"]) {
    const group = rows.filter((x) => x.kind === kind);
    if (!group.length) continue;
    html +=
      "<h3>" +
      kind +
      " · " +
      money(group.reduce((n, x) => n + cents(x.amount), 0) / 100) +
      "</h3>";
    for (const x of group) {
      const { c, b, p, amount, years, selected, first } = x;
      html += `<label>${escapeText(b.name)} · ${money(amount)}<small>${title(c)} · ${label(c)}<br>福利期 ${first || "起始日未知"} 至 ${p.end}</small><select name="pick${rows.indexOf(x)}">
 <option value="-1">${kind === "自动归属" ? "自动 · " + anniversary(c.renew, years[0]) + " 起" : "暂不确定 · 待补日期"}</option>
 ${years.map((y) => `<option value="${y}" ${selected === y ? "selected" : ""}>已使用 · ${anniversary(c.renew, y)} 起</option>`).join("")}
 <option value="0" ${selected === 0 ? "selected" : ""}>不计收益 · 保留原记录</option></select></label>`;
    }
  }
  form("旧记录核对", html, (v) => {
    rows.forEach(({ p, c }, i) => {
      const value = v["pick" + i];
      if (value === -1) delete p.allocation;
      else
        p.allocation = {
          year: Number(value),
          boundary: c.renew.slice(5),
          end: p.end,
        };
    });
  });
}
