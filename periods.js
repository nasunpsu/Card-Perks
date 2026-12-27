const cycles = {
  0: "自定义日期",
  1: "每月",
  3: "自然季度",
  6: "自然半年",
  12: "自然年",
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
  for (const c of cards)
    for (const b of c.items) {
      const legacy = b.cycle === undefined;
      if (legacy) b.cycle = defaultCycle(c.t, b.name);
      if (!b.cycle) continue;
      const end = endOfPeriod(today, b.cycle);
      if (!legacy && end <= b.end) continue;
      if (!legacy || b.end < today) {
        (b.history ??= []).push({ end: b.end, used: b.used, value: b.value });
        b.used = 0;
        delete b.before;
      }
      b.end = end;
      changed = true;
    }
  return changed;
}
