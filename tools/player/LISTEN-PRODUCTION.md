# 听：独立正式入口

用户于 2026-12-01 明确授权将「听」部署正式站，用固定链接制作静态二维码。

- 总码固定链接：https://learnyzenglish.com/listen
- 单集链接：https://learnyzenglish.com/listen?ep=N ，N 为书目编号 1–50。
- 本次版本资源：`oss://yz-english-site/listen-assets/20261201-7f9ab72/`。
- 正式 HTML 对象：`oss://yz-english-site/listen`，Content-Type 为 `text/html; charset=utf-8`，Cache-Control 为 `no-cache`。
- 仅发布该独立入口及其资源，没有覆盖正式站 `index.html`、其他页面或 API。

## 构建与发布方式

独立入口源文件：`listen.html`、`src/listen.tsx`、`vite.listen.config.ts`。共享 `ListenPage` 及原生音频播放器，不挂载全站外壳或 split-player。

构建命令（资源前缀与输出目录应随版本更新）：

```sh
VITE_MEMBERSHIP_API_URL=https://api.learnyzenglish.com \
VITE_PAYMENTS_API_URL=https://api.learnyzenglish.com \
VITE_TEST_MODE=true \
npm run build -- --config vite.listen.config.ts \
  --base /listen-assets/20261201-7f9ab72/ \
  --outDir /tmp/yz-listen-production-7f9ab72
```

`VITE_TEST_MODE=true` 保持正式站当前「测试阶段／暂未开放购买」的界面口径；会员验证与签名仍走正式 API。这不是切换后端支付环境。

上传构建目录的 `assets/`、`fonts/` 及 logo 到对应版本资源前缀，最后将 `listen.html` 上传为对象 `listen`。JS/CSS/字体版本资源使用 immutable 缓存；不要用本包替换正式首页。共享解锁弹窗跳往其他站内地址时，独立入口执行完整导航，载入正式站原有应用。

## 发布验证

- 40 项音频页及原播放器测试通过，独立 production 构建通过。
- `/listen`、`/listen?ep=38`、JS、CSS、宋体子集及 favicon 均为 200，内容 SHA256 与本地构建一致。
- 正式首页发布前后 SHA256 相同：`d00a2b3e56e24d5b590036560c8d706b6301cff3a17939d500977fe12a84e85a`。
- Chrome 390×844：50 行、无 nav/footer；扫码第 38 集高亮待播；未开通点播放弹原解锁窗，audio 无 src、paused=true、无声。
- 解锁弹窗的会员链接可完整跳往正式 `/membership`。
- 发布截图：`listen-production.jpg`（本地验证材料）。

## 未解决的问题

iPhone Safari 锁屏标题／封面为空仍待现场诊断；本次正式发布不代表该问题已修复。普通页面无诊断区；需要时使用 `?ep=50&debug=media`，详见 `LISTEN-QA.md`。


## 2026-12-03 正式听页定版放行

- 原因确认：正式 `/listen` 命中 2026-12-01 的独立 HTML 与旧 JS，而非全站 TEST_MODE 门控。本次只替换 OSS 对象 `listen`，新资源前缀 `listen-assets/20261203-listen-v2/`；首页 SHA256 发布前后相同。
- 部署身份：新建用户 `yz-deployer`，仅永久 AccessKey 访问、无控制台登录，按用户明确确认绑定系统策略 `AliyunFCFullAccess`。Serverless Devs 3.1.10 已安装，凭据别名 `default`；任何 Secret 不进入仓库或此文档。
- FC 基线：通过 FC API 从正式函数 `yz-english-membership-api` 下载现行包；GetFunction 与 GetFunctionCode 校验值均为 `14327227409563704907`。不是本地/staging 整包。正式源码是多个历史版本的组合，逐文件与本地/Git 对应关系见 `production-20261203/baseline-report.json`。
- 正式包原本没有白名单功能；用户再次确认后，仅修改原包 `src/app.cjs` 的签名入口并新增只有 NCP-001 实际音频路径的 `config/free-experience-assets.json`。原包 4,139 条目全部比较，其他条目内容不变。部署回下载包逐条匹配准备包；新 FC 校验值 `15459994938814608944`。
- 正式环境仅 `LEARNING_DISABLED` 从 `1` 改 `0`。其他全部环境变量、runtime、handler、role、customRuntimeConfig、vpcConfig、memorySize、timeout、cpu、instanceConcurrency、layers 均对比保持不变；Stripe/TEST_MODE/支付配置未改。
- API 验收：匿名 `/v1/learning` 404→401 membership_required；匿名 NCP-001 音频签名 200、Range 下载 206 audio/mpeg；第二集 HO-01-001 音频及首集 guide.pdf 仍 401。会员状态接口匿名 200 authenticated:false、登录后 200 authenticated:true；会员受保护音频签名 200。
- 使用用户指定验收码验证 learning GET 含 learningId 与 progress/learned/mistakes；POST 临时 QA learned 词条 200，随后 GET 读回，再 unlearn 恢复，临时 API 会话 logout 200。会员码、Cookie、学习内容未写入报告。
- 浏览器匿名验收（独立浏览器会话）：50 行、六部分、1 个免费听标、49 个锁图标；默认第 1 集加拿大入境，时长 35.285 秒、currentTime 实际推进、无媒体错误；锁定集打开专用弹窗，文案正确且无免费三集/购买本书入口；ep=38 正确高亮且不自动播放。指定验收码解锁后锁图标为零，第 50 集时长 21.098 秒、currentTime 实际推进。
- 页面诊断确认系统媒体标题为当前第 50 集、playbackState=playing；iPhone 真机锁屏/通知栏本轮未实测，不能视为通过。
- 第三项源码确认：无测试中徽章渲染；preview 模式保留；manifest 请求 cache:no-store。没有为第三项追加修改或部署全站/staging。
- 登录态页面验收：正式 `/my-learning/vocabulary` 展示生词本真实空态，`/my-learning/learned` 展示已学会真实空态；没有「即将开通」。
