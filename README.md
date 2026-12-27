# CardPerks

家庭信用卡管理交互原型。运行 `python3 -m http.server 8080`，访问 http://localhost:8080 。

在首页勾选福利，点福利名称调整已用金额和截止日期。在卡包点卡面编辑续费日、打开指南或添加 SUB。新卡默认以续费日作为示例福利截止日，请按实际条款调整。

数据使用当前浏览器的 localStorage（perks-v1）。示例数据仅供体验。没有登录、同步、自动重置或后台提醒。请勿录入敏感资料。

卡面来源为 [Gold](https://www.uscreditcardguide.com/amex-premier-rewards-gold-card/)、[Platinum](https://www.uscreditcardguide.com/amex-platinum-card/) 和 [Sapphire Preferred](https://www.uscreditcardguide.com/chase-sapphire-preferred-credit-card/) 信用卡指南，各品牌权利归原权利人。图标来自 Lucide，见 icons/LICENSE。
