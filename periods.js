const cycles = {
  0: "自定义日期",
  1: "每月",
  3: "自然季度",
  6: "自然半年",
  12: "自然年",
  99: "持卡周年（按续费日）",
};
function endOfPeriod(today, months) {
  const [y, m] = today.split("-").map(Number);
  return new Date(Date.UTC(y, Math.ceil(m / months) * months, 0))
    .toISOString()
    .slice(0, 10);
}
function defaultCycle(t, name) {
  if (t === 0 && ["Dining Credit", "Uber Cash"].includes(name)) return 1;
  if (t === 1 && name === "Uber Cash") return 1;
  if (t === 1 && name === "Hotel Credit") return 6;
  return 0;
}
function updatePeriods(cards, today) {
  let changed = false;
  for (const c of cards.filter((c) => !c.archived))
    for (const b of c.items) {
      const legacy = b.cycle === undefined;
      if (legacy) b.cycle = defaultCycle(c.t, b.name);
      if (
        !b.cycle ||
        (b.name?.startsWith("Instacart ·") && today > "2027-12-31")
      )
        continue;
      const end = periodEnd(today, b.cycle, c.renew);
      if (!legacy && end <= b.end) continue;
      if (!legacy || b.end < today) {
        (b.history ??= []).push({
          end: b.end,
          used: b.used,
          value: b.value,
          ...(b.allocation ? { allocation: b.allocation } : {}),
          ...(b.entries ? { entries: b.entries } : {}),
        });
        delete b.entries;
        delete b.allocation;
        b.used = 0;
        delete b.before;
      }
      b.end = end;
      if (b.seasonal) b.value = end.slice(5, 7) === "12" ? 35 : 15;
      if (b.kind === "activation") {
        b.enrolled = false;
        delete b.customCategories;
      }
      changed = true;
    }
  return changed;
}
function periodEnd(today, cycle, renew) {
  if (cycle !== 99) return endOfPeriod(today, cycle);
  let year = +today.slice(0, 4);
  const boundary = (y) =>
    y +
    renew.slice(4, 8) +
    Math.min(+renew.slice(8), +endOfPeriod(y + renew.slice(4), 1).slice(8))
      .toString()
      .padStart(2, "0");
  if (boundary(year) <= today) year++;
  return new Date(Date.parse(boundary(year)) - 86400000)
    .toISOString()
    .slice(0, 10);
}
