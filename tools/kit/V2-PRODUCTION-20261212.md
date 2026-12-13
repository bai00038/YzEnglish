# 锦囊库 v2 正式发布（2026-12-12）

用户已明确授权本次正式发布。使用现有 production 配置执行 npm run build，正式 API 为 https://api.learnyzenglish.com；包内没有 api-staging 域名和 staging 音频索引。

发布前用当前 Git HEAD 及同一正式环境配置在临时目录构建基线，构建 JS 与正式现有 index-BKEHyyE9.js 逐字节一致。正式配置、支付开关、价格、购买流程、API 与函数均未改。

仅上传新资源 assets/index-C0OWZzGM.js、assets/index-BbnukucY.css，再对比正式入口无并发变化后替换其中 JS/CSS 引用。其他 HTML 内容保持原样；未同步其他静态文件、公告、清单、独立听页或配置；原资源保留。

正式公开入口 HTML、JS、CSS 下载后均与发布文件逐字节一致。JS SHA256：bc22d3e2dcd8a3ca6f329528902ad44bae89d7c20ecb7651bccd409e565b2a25。

验证：kit:test 39 项、learning:ui:test 17 项通过。正式浏览器实际加载 index-C0OWZzGM.js，显示 1001 条（178／271／552），核心框架 27、对方常说 33，表达不满隐藏。390px 手机视口无页面溢出，筛选行独立横向滚动，品牌绿 rgb(26,74,53)。

独立 Chrome 无痕窗口验证：前 10 条正常显示，第 11 条 Are you...? 显示锁并点击弹兑换码框；切换对方常说后原受限条目保持锁定。免费 How can I help you? 原声实测进入播放中。原有正式会员浏览器会话未退出或修改；临时无痕窗口已关闭。

回滚入口及原始程序备份：/private/tmp/yz-kit-v2-production/index.before.html、production.before.js；恢复入口即可切回旧 JS/CSS（index-BKEHyyE9.js / index-CErEzs7p.css）。本次发布未提交 Git。
