let client,
  wallet,
  user,
  busy = false;
function account() {
  if (!client)
    return show("Demo 模式", "数据仅保存在当前浏览器。云端登录尚未配置。");
  if (!user)
    return show(
      "登录家庭卡包",
      `<form onsubmit="authenticate(event)">
 <label>邮箱<input name="email" type="email" autocomplete="email" required></label>
 <label>密码<input name="password" type="password" minlength="8" autocomplete="current-password" required></label>
 <button class="save">登录</button><button class="more" value="register">注册新账号</button></form>
 <p>Demo 数据不会自动上传。</p>`,
    );
  const action = wallet
    ? '<button class="save" onclick="loadWallet()">刷新云端数据</button>' +
      (wallet.owner_id === user.id
        ? `<form onsubmit="invite(event)"><label>伴侣的注册邮箱<input name="email" type="email" required></label><button class="save">允许此邮箱加入家庭</button></form><small>仅一个有效邀请，48 小时内有效。请自行通知对方登录后选择加入家庭。</small><button class="more" onclick="invite()">取消待接受邀请</button>`
        : "")
    : `<p>每个账号只能加入一个家庭。受邀成员请选择加入。</p><button class="save" onclick="setupFamily(true)">接受邀请并加入家庭</button><button class="more" onclick="setupFamily(false)">创建空白家庭卡包</button>`;
  show(
    "家庭账号",
    "<p>" +
      escapeText(user.email) +
      "</p>" +
      action +
      '<button class="save" onclick="logout()">退出并返回 Demo</button>',
  );
}
async function run(task) {
  if (busy) return;
  busy = true;
  document.body.inert = true;
  try {
    await task();
  } catch (e) {
    alert(e.message);
  } finally {
    busy = false;
    document.body.inert = false;
  }
}
async function logout() {
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) return alert("退出失败，请重试");
  location.reload();
}
function authenticate(event) {
  event.preventDefault();
  const credentials = Object.fromEntries(new FormData(event.target));
  const signup = event.submitter.value === "register";
  run(async () => {
    const { data, error } = signup
      ? await client.auth.signUp({
          ...credentials,
          options: { emailRedirectTo: location.origin + "/" },
        })
      : await client.auth.signInWithPassword(credentials);
    if (error) throw error;
    if (!data.session) return alert("请检查邮箱，验证后回到这里登录。");
    location.reload();
  });
}
async function rpc(name, args) {
  const { data, error } = await client.rpc(name, args);
  if (error) throw error;
  return data;
}
function setupFamily(join_family) {
  run(async () => {
    await rpc("cp_start", { join_family });
    location.reload();
  });
}
function invite(event) {
  event?.preventDefault();
  const email = event ? new FormData(event.target).get("email") : "";
  run(async () => {
    await rpc("cp_invite", { email });
    alert(email ? "邀请已生效，请自行通知对方。" : "已取消邀请");
    modal.close();
  });
}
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
function startCloud() {
  if (!cloudConfig.url || !cloudConfig.key) return;
  const script = document.createElement("script");
  script.src = "sdk.js";
  script.onerror = () => alert("云端模块加载失败，当前为 Demo");
  script.onload = async () => {
    client = Supabase.createClient(cloudConfig.url, cloudConfig.key, {
      auth: { flowType: "pkce" },
    });
    const { data } = await client.auth.getSession();
    user = data.session?.user;
    client.auth.onAuthStateChange((event, session) => {
      if (user && session?.user.id !== user.id) location.reload();
    });
    if (user) await loadWallet();
  };
  document.head.append(script);
}

async function persistWallet() {
  if (!validCards(db)) throw Error();
  const revision = await rpc("cp_save", {
    family: wallet.owner_id,
    expected: wallet.revision,
    payload: db,
  });
  wallet = { ...wallet, revision, cards: structuredClone(db) };
}
