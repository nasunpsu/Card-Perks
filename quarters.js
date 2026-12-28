// Public observations are cached separately from private, per-card usage.
const quarterFeed = { chase: {}, discover: {} };
function quarterKey(day, offset = 0) {
  const n = Math.floor((Number(day.slice(5, 7)) - 1) / 3) + offset;
  return Number(day.slice(0, 4)) + Math.floor(n / 4) + "-Q" + ((n % 4) + 1);
}
function mergeQuarters(feed) {
  const validDay = (s) =>
    typeof s === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s;
  for (const bank of Object.keys(quarterFeed)) {
    for (const [key, row] of Object.entries(feed?.[bank] || {})) {
      if (
        !/^20\d\d-Q[1-4]$/.test(key) ||
        !validDay(row?.checked) ||
        !Array.isArray(row.categories) ||
        !row.categories.length ||
        row.categories.length > 20 ||
        !row.categories.every(
          (v) => typeof v === "string" && v.trim() && v.length <= 180,
        )
      )
        continue;
      if (
        row.deadline &&
        (!validDay(row.deadline) || quarterKey(row.deadline) !== key)
      )
        continue;
      if ((quarterFeed[bank][key]?.checked || "") <= row.checked)
        quarterFeed[bank][key] = row;
    }
  }
}
let quarterFetchTime = 0,
  feedOffline = false;
async function refreshQuarters() {
  if (!hosted || !wallet || Date.now() - quarterFetchTime < 3600000) return;
  quarterFetchTime = Date.now();
  try {
    mergeQuarters(JSON.parse(localStorage.getItem("quarter-feed")));
  } catch {}
  try {
    const response = await fetch("/quarters.json", {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error();
    mergeQuarters(await response.json());
    feedOffline = response.headers.has("x-fallback");
    try {
      localStorage.setItem("quarter-feed", JSON.stringify(quarterFeed));
    } catch {}
  } catch {
    feedOffline = true;
  }
  if (wallet && page === 0 && !modal.open && !busy) render();
}
function currentActivation(b, today) {
  return b.kind === "activation" && b.cycle === 3 && !b.hidden &&
    b.end === endOfPeriod(today, 3);
}
function quarterPanel(cards) {
  const today = date(0),
    key = quarterKey(today),
    next = quarterKey(today, 1);
  const rows = cards
    .map((c) => {
      const bank =
        c.t === 16 ? "discover" : [5, 6].includes(c.t) ? "chase" : null;
      if (!bank) return "";
      const j = c.items.findIndex(b => currentActivation(b, today));
      if (j < 0) return "";
      const b = c.items[j],
        i = id(c),
        row = quarterFeed[bank][key],
        preview = quarterFeed[bank][next];
      const cats =
        b.customCategories ||
        row?.categories
          .join(" · ")
          .replace(/\s+®/g, "®")
          .replace(/ ®?\)/g, ")");
      const link = "https://" + official[bank === "discover" ? 16 : 5];
      return `<section class="quarter panel">
  <div class="line"><div class="grow"><b>${title(c)}</b><small>${label(c)}</small></div>
  <button class="more qtag" aria-pressed="${!!b.enrolled}" onclick="markQuarter(${i},${j})">${b.enrolled ? "✓ 已激活" : "标记已激活"}</button></div>
  <div class="qcats">${escapeText(cats || "本季类别待核实")}</div>
  <small>${b.customCategories ? "手动设置 · " : ""}${!b.enrolled ? (row?.closed === true ? "本季激活已截止" : row?.deadline ? "激活截止 " + row.deadline + (row.deadline < today ? "（已过）" : "") : "待激活 · 截止日请查官网") : "已手动确认"} · 季末 ${b.end}</small>
  <div class="line"><button class="more" onclick="benefit(${i},${j})">消费 ${money(b.used)} / ${money(b.value)} ›</button><small>最高返现 ${money(b.value * 0.05)}</small></div>
  <div class="qbar"><div style="width:${Math.min(100, (100 * b.used) / (b.value || 1))}%"></div></div>
  <div class="line"><a href="${link}" target="_blank" rel="noopener noreferrer">银行官网 · 激活 ↗</a><button class="more" onclick="editQuarter(${i},${j})">修正类别</button></div>
  <small>${row ? "官网数据核对 " + row.checked + (days(row.checked) < -7 ? " · 更新延迟" : "") : "暂无已核实数据"}${feedOffline ? " · 更新连接失败" : ""}</small>
  ${preview ? `<small>下季 ${next} · ${escapeText(preview.categories.join(" · "))}</small>` : ""}</section>`;
    })
    .join("");
  return rows ? heading("季度 5% 返现 · " + key) + rows : "";
}
function markQuarter(i, j) {
  const b = db[i].items[j];
  if (b.end === endOfPeriod(date(0), 3)) b.enrolled = !b.enrolled;
  save();
}
function editQuarter(i, j) {
  const b = db[i].items[j];
  form(
    "修正本季类别",
    `<label>仅这张卡 · 留空恢复自动更新<input name="cats" maxlength="160" value="${escapeText(b.customCategories || "")}"></label>`,
    ({ cats }) => {
      if (cats.trim()) b.customCategories = cats.trim();
      else delete b.customCategories;
    },
  );
}
