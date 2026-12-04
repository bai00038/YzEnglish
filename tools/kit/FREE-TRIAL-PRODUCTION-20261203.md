# 锦囊库免费体验正式发布

## 后续回滚

本次前端发布后来已按用户要求回滚至 `index-_YWlDoH5.js` / `index-DndMbJtr.css`；回滚后的线上 HTML 与该版本备份逐字节一致。锦囊库新改动保留 staging，未再次发布正式。

回滚后匿名请求 SH-01-005、FD-01-001 的正式单资产签名接口仍返回 401 `membership_required`。现有会员会话可播放不代表匿名验收通过。用户随后告知问题已解决；后续修复细节不在本次记录内。本次 Git 提交不部署任何环境。

## 原发布记录（历史）

- 上线时间：2026-12-03 22:49:10 America/Toronto（EST）。
- 构建：`npm run build`，Vite production；没有使用 staging 构建包。
- 正式 JS：`/assets/index-BtWI7KWG.js`；CSS：`/assets/index-CxGj6_nN.css`。
- 包内 API 域名：`https://api.learnyzenglish.com`；没有 api-staging 域名。
- JS SHA-256：`f8277a2b6cee9901882c065aeedce144d3be81d4a5f6a0c7a1a7571daa75eb23`。
- 发布方式：先同步正式静态资源，后更新 index.html，保留旧 hash 资源；排除 dev-fixtures、staging 音频索引、公告和独立听页。
- 正式 HTML/JS 与构建包逐字节一致；公告和独立 /listen 前后字节相同。
- 正式音频索引对应每类前十条共 30 个 TTS 音频均以 Range 请求读取成功。
- 浏览器刷新实际加载本次 JS；现有正式会员会话显示 170 条表达、215 条词伙、531 条词汇；health card 卡片结构徽标数量为 0。
- 免费前十、推进/列表/直达第十一条拦截逻辑与已验收 staging 源码一致；具体功能验收见 FREE-TRIAL-STAGING-20261203.md。
- 未部署函数，未改支付、Stripe、会员接口或 TEST_MODE 配置；批量签名仍仅 staging 启用。

备份和发布验证文件：`/private/tmp/yz-kit-production-20261203/`。
