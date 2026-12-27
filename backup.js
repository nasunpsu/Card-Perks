// A backup contains the whole wallet, never credentials or the server revision.
const backupLimit = 2_000_000;
const backupScope = () => (wallet ? "family" : "demo");
function exportWallet() {
  return JSON.stringify({
    format: "CardPerks",
    version: 2,
    scope: backupScope(),
    created: new Date().toISOString(),
    cards: db,
  });
}
function parseWallet(text) {
  const fail = () => {
    throw Error("备份格式、日期或金额无效。请使用 CardPerks 导出的原始文件。");
  };
  if (new TextEncoder().encode(text).length > backupLimit)
    throw Error("备份不能超过 2 MB。");
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    fail();
  }
  if (data?.format !== "CardPerks" || ![1, 2].includes(data.version))
    throw Error("不支持此文件或备份版本。");
  if (data.scope !== backupScope())
    throw Error("Demo 与家庭备份不能混用，请切换到对应模式。");
  const { cards, created } = data;
  if (
    typeof created !== "string" ||
    !Number.isFinite(Date.parse(created)) ||
    !validCards(cards)
  )
    fail();
  const realDate = (s) =>
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s;
  const check = (o, keys) => {
    if (Object.keys(o).some((k) => !keys.split(" ").includes(k))) fail();
  };
  for (const c of cards) {
    check(
      c,
      "t p num renew fee items archived activeNames category tier boost sub years",
    );
    if (
      !realDate(c.renew) ||
      c.activeNames?.some((n) => typeof n !== "string") ||
      [c.category, c.tier].some(
        (n) => n !== undefined && typeof n !== "string",
      ) ||
      (c.boost !== undefined && !Number.isFinite(c.boost)) ||
      (c.archived !== undefined && typeof c.archived !== "boolean")
    )
      fail();
    if (c.sub !== undefined) {
      if (!c.sub || !realDate(c.sub.end) || c.sub.goal <= 0) fail();
      check(c.sub, "reward goal spent end");
    }
    for (const b of c.items) {
      check(
        b,
        "name value used cycle kind hidden end seasonal enrolled allocation customCategories before history entries",
      );
      if (
        ![undefined, "", "券", "次", "activation", "spend", "enroll"].includes(
          b.kind,
        ) ||
        [b.hidden, b.enrolled, b.seasonal].some(
          (v) => v !== undefined && typeof v !== "boolean",
        ) ||
        b.before > b.value
      )
        fail();
      for (const h of [b, ...(b.history || [])]) {
        if (h !== b) check(h, "end used value allocation entries");
        if (!realDate(h.end) || h.value <= 0 || h.used > h.value) fail();
      }
    }
  }
  return data;
}
function downloadWallet() {
  const url = URL.createObjectURL(
    new Blob([exportWallet()], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download =
    "CardPerks-" +
    backupScope() +
    "-" +
    new Date().toISOString().replace(/[:.]/g, "-") +
    ".json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function summary(cards) {
  return (
    cards.length +
    " 张卡（含 " +
    cards.filter((c) => c.archived).length +
    " 张归档） · " +
    cards.reduce((n, c) => n + c.items.length, 0) +
    " 项福利"
  );
}
function backupMenu() {
  show(
    "备份与恢复",
    `<h3>${wallet ? "家庭云端" : "本机 Demo"}</h3><p>${summary(db)}</p>
 <small>包含所有持卡人、福利历史和开卡奖励。文件为明文，含卡号后四位，请妥善保存。不含登录凭据。</small>
 <button class="save" onclick="downloadWallet()">导出 JSON 备份</button>
 <label>从文件恢复<input id="restoreFile" type="file" accept=".json,application/json"></label>
 <small>选择文件后先预览，确认前不会改动卡包。</small>`,
  );
  const input = $("#restoreFile");
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      if (file.size > backupLimit) throw Error("备份不能超过 2 MB。");
      const data = parseWallet(await file.text());
      if (modal.open && input.isConnected) previewRestore(data);
    } catch (e) {
      input.value = "";
      alert(e.message);
    }
  };
}
async function replaceWallet(cards, source) {
  if (source !== wallet) throw Error("卡包已变更，请重新选择备份。");
  updatePeriods(cards, date(0));
  if (wallet) await persistWallet(cards);
  else localStorage.setItem("perks-v1", JSON.stringify(cards));
  db = cards;
  person = 0;
  page = 1;
}
function previewRestore(data) {
  const source = wallet;
  show(
    "恢复预览",
    `<small>${new Date(data.created).toLocaleString()}</small>
 <p>当前 · ${summary(db)}</p><p>备份 · ${summary(data.cards)}</p>
 <strong>将替换${wallet ? "全体成员的家庭卡包" : "本机 Demo"}，不会合并。</strong>
 <p>已跨期的福利按今天重置。请先下载并确认保存好当前副本。</p>
 <button class="save" id="snapshot">下载当前卡包</button>
 <label class="used-filter"><input type="checkbox" disabled id="ack">我已保存副本，确认替换</label>
 <button class="save" disabled id="replace">替换并恢复</button>`,
  );
  const ack = $("#ack"),
    replace = $("#replace");
  $("#snapshot").onclick = () => {
    downloadWallet();
    ack.disabled = false;
  };
  ack.onchange = () => (replace.disabled = !ack.checked);
  replace.onclick = () =>
    run(async () => {
      if (!ack.checked || ack.disabled) return;
      replace.disabled = true;
      try {
        await replaceWallet(data.cards, source);
      } catch {
        show(
          "未确认恢复",
          "当前页面仍保留原数据。请刷新核对云端版本或检查本机存储空间。",
        );
        return;
      }
      modal.close();
      render();
      show("已恢复", summary(db));
    });
}
