# CardPerks

本机 Demo 请在独立副本中将 config.js 的 cloudConfig.url 设为空字符串，再运行 npm ci、npm run build 和 python3 -m http.server 8080，访问 http://localhost:8080 。

在首页勾选福利，点福利名称调整已用金额和截止日期。在卡包点卡面编辑续费日、打开指南或添加 SUB。Amex Uber Cash 和 Gold Dining Credit 按月重置，Platinum Hotel Credit 按自然半年重置。其他福利可编辑周期和日期。

Demo 使用当前浏览器的 localStorage（perks-v1）。线上家庭卡包由 Supabase 保存，打开或刷新时拉取，保存时检查版本冲突。请勿录入敏感资料。

卡面来源为 [Gold](https://www.uscreditcardguide.com/amex-premier-rewards-gold-card/)、[Platinum](https://www.uscreditcardguide.com/amex-platinum-card/) 和 [Sapphire Preferred](https://www.uscreditcardguide.com/chase-sapphire-preferred-credit-card/) 信用卡指南，各品牌权利归原权利人。图标来自 Lucide，见 icons/LICENSE。

## v0.4.1 单家庭登录

主人核对当前 ChatGPT 账号后，通过原卡包主人的 Supabase 会话或邮箱密码一次性绑定。其他获准访问站点的账号需申请加入，由主人在左上角「家庭」批准或移除。成员可读写整个家庭。移除后禁止新的读写，已显示或下载的内容无法收回。

本次迁移针对已有单家庭卡包。应用 supabase/migrations 后，由管理员在 cp_private.gateway 配置原卡包 owner_id 和随机 32 字节十六进制口令文本的 SHA-256 摘要（bytea）。口令仅配置为 Sites 服务端 secret CP_GATEWAY。config.js 只存项目地址与公开 publishable key。npm run build 生成 build/worker.mjs。仅部署在强制访问控制并可信注入身份头的 Sites 入口，禁止直接暴露 Worker。绑定成功时事务撤销旧客户端权限，回退旧版需管理员先审查并恢复原授权，单独回退前端无效。

## 模板与记录

catalog.js 按固定编号追加卡片，多数卡面取自每张卡详情所链接的 US Credit Card Guide。官网入口用于核对条款，模板只覆盖常用权益。既有卡片在详情中选择更新。持卡年按续费月日推算，券数量按发放周期记录，不代表实际失效日。隐藏项、消费门槛、券和归档卡不计入可用报销金额。家庭成员共享修改权限，永久删除会影响整个家庭。

卡面来源见 [Costco Anywhere Visa（card_tracker）](https://github.com/chwrd/card_tracker/blob/3681b49e7ea777050d63ad1a446828df235d8b4b/public/cards/citi-costco-anywhere-visa.webp)、[Amazon Prime Visa（PocketWatch）](https://github.com/viperrcrypto/PocketWatch/blob/a4854186724af76a1ca6cc634b2118c14d0759fc/public/card-art/amazon-prime-visa.png)和 [Citi AAdvantage Platinum Select（SmartPay）](https://github.com/orancummins/smartpay/blob/2605dfced6de93d2ccef878518964bd57a4ed84d/app/static/cards/citi_aa_platinum_select.webp)。

## v0.3.2 测试

使用 Node 24，先执行 `npm ci` 和 `npm run build`。

- `npm test` 使用 Node 测试运行器执行模板、周期、统计、模拟 Supabase 读写和临时 PGlite 权限测试。测试在内存中模拟 auth.uid()，不连接正式项目。
- `npx playwright install chromium` 后运行 `npm run test:e2e`。已有 Chromium 时可设置 CHROMIUM_PATH。浏览器测试仅加载本地文件，替换云端配置并阻止外部请求。覆盖 Demo 操作与模拟站点会话，不覆盖真实邮件登录或 iOS Safari。
- GitHub Actions 工作流为 push、pull_request 和手动运行配置检查，不执行部署。发布前确认对应提交的检查结果。

## v0.3.3 备份与恢复

在「统计 → 备份与恢复」下载 JSON。文件包含所有持卡人的卡片、尾号、归档记录、福利历史和 SUB，不含登录凭据或家庭成员权限。请私密保存，勿上传至公开仓库。Demo 与家庭文件分开使用。仅导入可信文件，大小上限 2 MB，家庭数据仍受数据库单个卡包容量限制。

恢复会替换整个当前卡包。预览后先下载现有副本，确认文件可用再勾选替换。云端恢复通过版本检查后才切换本机视图。写入未确认时请刷新并核对。恢复时已跨期的福利按当前日期结转。

「福利 → 隐藏已用完」仅影响当前浏览器的列表，保留部分使用的福利及全部统计。

## v0.4 持卡年度收益

「统计」按各卡续费月日分别划分持卡年（起始日含，下一续费日不含）。2 月 29 日在平年按 2 月 28 日处理。修改续费月日会重新划分历史年度。汇总跨越不同日期范围。按使用日累计实际价值，扣除当年实付年费。未登记时当前年度暂按卡片年费估算，保存卡包时记录估值。无历史年费时不计算净收益。续卡选择只记录意向，不执行任何银行操作。

一键使用和增加累计金额将差额记在今天。券默认实际价值为零，现金类默认等于金额。点福利的使用明细可以录入多笔、折价、修改、删除和补录。旧版无日期记录按 v0.5.1 的归属规则处理。已隐藏福利的已用价值计入年度，消费目标及 SUB 不计入。已归档卡可从卡片详情查阅。历史补录沿用该福利的周期和历史额度，缺少历史额度时按模板当前额度估算。

v2 JSON 包含年度年费、续卡意向、备注和逐笔明细。支持导入 v1，请先刷新所有设备上的旧页面再编辑，避免旧版丢弃新字段。

## v0.5 季度 5% 返现

首页仅显示未归档且季度福利可见的 Freedom Visa、Freedom Flex 和 Discover it Cash Back。已持卡用户可在卡片详情检查模板更新。按设备本地日期选择季度，银行官网条款优先。点击「银行官网 · 激活」完成银行操作后，再手动标记激活。消费进度需自行填写，最高返现按上限的 5% 估算，不计入报销收益。手动修正类别只保留到本季度结束，清空可恢复自动值。

GitHub Actions 每日检查银行公开数据。线上 Worker 从公开仓库读取 data/quarters.json，失败时回退到发布快照。客户端按银行与季度保留最近核对的版本，打开页面和保持前台时检查更新，超过七天会提示延迟。公开文件不包含家庭记录。激活、消费及修正随原有卡包同步。离线 Demo 不请求线上数据。

来源包括 [Chase Freedom Flex](https://creditcards.chase.com/cash-back-credit-cards/freedom/flex)、[Discover 日历](https://www.discover.com/credit-cards/cash-back/cashback-calendar.html)、[Discover 官方数据](https://card.discover.com/cardissuer/public/rewards/offer/v1/offer-categories) 和 [Discover 卡面](https://www.uscreditcardguide.com/discover-it-credit-card/)。

## v0.5.1 旧记录核对

「统计 → 旧记录核对」汇总所选持卡人全部年度的未注明日期金额。完整自然月、季、半年或年落在同一持卡年时，可见现金福利按面值自动计入，保留日期未知。跨年和隐藏项需确认，选择年度或排除后统一保存。不计收益保留原使用量。未知周期请补实际日期，券和消费目标不自动折算。

自动归属在每次统计时计算，不改写历史。手动选择随家庭卡包和备份保存，换期时随历史记录保留。续费月日改变后重新评估归属。补日期时只按未分配余额计算，避免重复计入。各设备请刷新至新版后再编辑。
