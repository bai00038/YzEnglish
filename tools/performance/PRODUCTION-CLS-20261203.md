# CLS 修复正式发布记录

- 入口上传完成：2026-12-03 19:11:54 America/Toronto（EST，UTC−05:00）。
- 构建命令：`npm run build`，Vite 明确显示 production；没有使用 staging 包。
- 发布桶：`oss://yz-english-site/`。先同步正式资源，后上传入口 `index.html`，未删除旧资源。
- JS：`/assets/index-B19MSJgh.js`。
- CSS：`/assets/index-DndMbJtr.css`。
- JS SHA-256：`90c65c7836f9996b11c265bef735cce5915839eb852dc6dfa688298b60299468`。
- 包内 API 域名：`https://api.learnyzenglish.com`；未包含 `api-staging.learnyzenglish.com`。
- 正式 HTML、JS、CSS 均 200，解压后字节与本次构建一致。
- 公告 `/announcements.json`、独立听页 `/listen` 的前后内容 hash 一致，未覆盖它们。
- Chrome 打开正式站并刷新：实际加载 `index-B19MSJgh.js`，新字体预加载已存在，免费体验数据正常显示；场景库桌面封面为 267×150.188，即 16:9。
- 未改函数、支付、Stripe、TEST_MODE 配置或 DNS，未开通 CDN；未进行额外 LCP 代码修改。
- 首次资源同步因 ossutil 不支持带目录的 exclude 参数而在校验阶段退出；随后从正式构建复制资源到临时发布目录，排除测试数据/公告/入口后同步成功，再上传原始正式入口。没有使用 staging 构建替代。

构建前原入口备份与发布验证记录在 `/private/tmp/yz-cls-production-20261203/`。原入口引用 `index-B7PCVyba.js` / `index-CxWiRl_7.css`，旧资源仍保留。

LCP 原因分析见 `LCP-DIAGNOSIS-20261203.md`；CDN 待确认方案见 `CDN-PROPOSAL-20261203.md`。
