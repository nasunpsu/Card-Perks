function validCards(cards) {
  const amount = (n) => Number.isFinite(n) && n >= 0;
  const dateOk = (d) => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d);
  return (
    Array.isArray(cards) &&
    cards.every(
      (c) =>
        c &&
        [1, 2].includes(c.p) &&
        Number.isInteger(c.t) &&
        templates[c.t] &&
        typeof c.num === "string" &&
        /^\d{4}$/.test(c.num) &&
        dateOk(c.renew) &&
        amount(c.fee) &&
        (c.activeNames === undefined || Array.isArray(c.activeNames)) &&
        Array.isArray(c.items) &&
        c.items.every(
          (b) =>
            b &&
            typeof b.name === "string" &&
            (b.cycle === undefined || [0, 1, 3, 6, 12, 99].includes(b.cycle)) &&
            (b.history === undefined ||
              (Array.isArray(b.history) &&
                b.history.every(
                  (h) =>
                    h && dateOk(h.end) && amount(h.used) && amount(h.value),
                ))) &&
            dateOk(b.end) &&
            amount(b.used) &&
            amount(b.value) &&
            (b.before === undefined || amount(b.before)),
        ) &&
        validAnnual(c) &&
        (!c.sub ||
          (typeof c.sub.reward === "string" &&
            amount(c.sub.goal) &&
            amount(c.sub.spent) &&
            dateOk(c.sub.end))),
    )
  );
}
function loadWallet() {
  return run(async () => {
    const { data, error } = await client
      .from("cp_wallets")
      .select("owner_id,cards,revision")
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      if (wallet) return location.reload();
      return account();
    }
    if (!validCards(data.cards)) throw Error("云端数据格式异常，已停止加载");
    wallet = data;
    db = structuredClone(data.cards);
    if (updatePeriods(db, date(0))) {
      try {
        await persistWallet();
      } catch {
        alert("周期已在本机更新，云端保存未确认，请刷新后核对。");
      }
    }
    modal.close();
    render();
    if (!db.length)
      show(
        "家庭卡包已就绪",
        '<p>从第一张信用卡开始。请核实模板中的福利及日期。</p><button class="save" onclick="edit()">添加信用卡</button>',
      );
  });
}
function saveCloud() {
  modal.close();
  return run(async () => {
    try {
      await persistWallet();
    } catch {
      db = structuredClone(wallet.cards);
      show(
        "保存未确认",
        '可能有新版本或网络异常。请刷新核对后再编辑。<button class="save" onclick="loadWallet()">刷新云端数据</button>',
      );
    } finally {
      render();
    }
  });
}
async function persistWallet(cards = db) {
  if (!validCards(cards)) throw Error();
  const revision = await rpc("cp_save", {
    family: wallet.owner_id,
    expected: wallet.revision,
    payload: cards,
  });
  wallet = { ...wallet, revision, cards: structuredClone(cards) };
}
