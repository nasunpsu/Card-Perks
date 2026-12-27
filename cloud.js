let wallet,
  user,
  busy = false,
  legacyClient;
// Empty config is reserved for the offline demo and regression tests.
const hosted = !!cloudConfig.url;
async function api(path, method = "GET", body) {
  const res = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    mode: "same-origin",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    if (wallet && [401, 403].includes(res.status)) location.reload();
    throw Error(
      {
        400: "数据格式无效。",
        401: "请重新验证登录状态。",
        403: "没有权限。绑定时请使用原家庭卡包主人的账号。",
        409: "卡包已有更新，请刷新。",
      }[res.status] || "暂时无法连接家庭卡包，请稍后刷新。",
    );
  }
  return res.json();
}
function account() {
  if (!hosted) return show("Demo 模式", "仅保存在本机");
  if (!wallet) return location.reload();
  run(async () => {
    const members = user.role === "owner" ? await api("members") : [];
    show(
      "家庭卡包",
      `<p>${escapeText(user.email)} · ${user.role === "owner" ? "主人" : "成员"}</p>
 <button class="save" onclick="loadWallet()">刷新卡包</button>
 ${user.role === "owner" ? "<h3>家庭成员与申请</h3><small>受邀账号首次打开网站后可申请加入。批准后可读写整个家庭卡包。</small>" : ""}
 ${members.map((m, i) => `<p>${escapeText(m.address)} · ${m.status === "pending" ? "待批准" : "共享中"}</p><div class="line">${m.status === "pending" ? '<button class="more" data-action="POST" data-index="' + i + '">批准</button>' : ""}<button data-action="DELETE" data-index="${i}">${m.status === "pending" ? "拒绝" : "移除"}</button></div>`).join("")}
 <p><a href="/signout-with-chatgpt" target="_top">退出网站</a></p>`,
    );
    for (const button of modal.querySelectorAll("[data-action]"))
      button.onclick = () => {
        const m = members[button.dataset.index];
        if (confirm(button.textContent + " " + m.address + "？"))
          run(async () => {
            await api("members", button.dataset.action, { target: m.subject });
            location.reload();
          });
      };
  });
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
async function legacy() {
  if (!legacyClient) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "sdk.js";
      script.onload = resolve;
      script.onerror = () => reject(Error("请刷新后重试"));
      document.head.append(script);
    });
    legacyClient = Supabase.createClient(cloudConfig.url, cloudConfig.key, {
      auth: { flowType: "pkce", detectSessionInUrl: false },
    });
  }
  return legacyClient;
}
function unlocked() {
  document
    .querySelectorAll("header,main,nav")
    .forEach((el) => (el.hidden = false));
  document.body.classList.remove("locked");
}
function gate(title, html) {
  document.body.classList.add("locked");
  show(
    title,
    html +
      '<button class="more" onclick="location.reload()">刷新状态</button><p><a href="/signout-with-chatgpt" target="_top">切换 ChatGPT 账号</a></p>',
  );
  modal.querySelector(".close").hidden = true;
  modal.oncancel = (e) => e.preventDefault();
}
async function prepareBind() {
  const client = await legacy();
  const { data } = await client.auth.getSession();
  const session = data.session;
  gate(
    "关联已有卡包",
    `<p>将原卡包关联至当前 ChatGPT 账号 <b>${escapeText(user.email)}</b>。请确认这是你的主人账号，绑定后旧登录将停用。</p>
 <form id="bindForm">${session ? "<p>原账号 " + escapeText(session.user.email) + "</p>" : '<label>原 CardPerks 邮箱<input required type="email" name="email" autocomplete="username"></label><label>原密码<input required type="password" name="password" autocomplete="current-password"></label>'}
 <button class="save">确认绑定</button></form>${session ? '<button class="more" id="switchLegacy">换一个原账号</button>' : ""}`,
  );
  if (session)
    $("#switchLegacy").onclick = async () => {
      await client.auth.signOut({ scope: "local" });
      location.reload();
    };
  $("#bindForm").onsubmit = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    run(async () => {
      let token = session?.access_token;
      if (!token) {
        const response = await client.auth.signInWithPassword(
          Object.fromEntries(new FormData(form)),
        );
        form.reset();
        if (response.error) throw Error("原账号验证失败，请检查邮箱和密码。");
        token = response.data.session.access_token;
      }
      await api("bind", "POST", { token });
      await client.auth.signOut({ scope: "local" }).catch(() => {});
      location.reload();
    });
  };
}
async function startCloud() {
  if (!hosted) return;
  document.body.classList.add("locked");
  try {
    user = await api("me");
    if (["owner", "member"].includes(user.role)) {
      await loadWallet();
      if (!wallet) throw Error("无法读取卡包，请刷新重试。");
      return;
    }
    gate(
      "家庭访问",
      `<p>已通过 ChatGPT 登录 · ${escapeText(user.email)}</p>
 ${!user.bound ? '<button class="save" id="bindOwner">我是原卡包主人 · 首次绑定</button>' : ""}
 ${user.role === "pending" ? "<p>申请已提交，请主人在左上角「家庭」中批准后刷新。</p>" : '<button class="save" id="requestJoin">申请加入家庭</button>'}`,
    );
    if ($("#bindOwner")) $("#bindOwner").onclick = () => run(prepareBind);
    if ($("#requestJoin"))
      $("#requestJoin").onclick = () =>
        run(async () => {
          await api("request", "POST", {});
          location.reload();
        });
  } catch (e) {
    gate("暂时无法连接", "<p>" + escapeText(e.message) + "</p>");
  }
}
