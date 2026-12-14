# Yz English 阿里云会员安全后端

This service is designed for Alibaba Cloud Function Compute. It keeps membership-code validation and OSS signing out of the browser.

## 沉浸刷片段签名与打包

在站点根目录安装开发依赖。将 API 源码和依赖复制到单独的打包目录后，**压缩前必须执行**以下命令。它将前端共用的筛选、排序和试用规则编译进函数包，直接压缩源码会缺少这些模块。源码测试使用支持 TypeScript 的 Node 22.18+ 或 24。

```sh
node aliyun-membership-api/scripts/build-clip-signing.cjs "$PACKAGE_DIR/src"
(cd "$PACKAGE_DIR" && node -e "require('./src/app.cjs')")
```

沉浸刷向 `POST /v1/content/sign` 提交 `exampleKeys`（最多三个条目 ID 与原始例句下标组成的键，如 `expression-let-me:1`）和 `filters`（q、scene、need、level、side）。函数从 OSS 读取目录、必要的难度清单和片段索引，按筛选后例句位置校验前十条与三集例外。超限匿名请求整批返回 401。成功时 `assets` 按键返回片段信息与 600 秒签名，缺片为 null。签名 URL 不应写入日志。OSS 权限由站点所有者单独切换。

## Endpoints

- `GET /health`
- `POST /v1/membership/redeem` with `{ "code": "..." }`
- `GET /v1/membership/status`
- `POST /v1/membership/logout`
- `POST /v1/content/sign` with `{ "sceneId": "FD-01-001", "objectKey": "content/FD-01-001/FD-01-001-no-subtitles.mp4" }`

Successful redemption sets an HttpOnly session cookie. At most three browser sessions are active at once by default (shared limit: `config/membership.json`). An inactive slot is released after 15 minutes, while the signed browser credential rolls forward for 30 days whenever the member returns. The browser never receives the membership-code hash list or an OSS credential.

## Safety boundary

- `MEMBERSHIP_REPOSITORY=memory` is for local tests only.
- Production fails closed unless both OSS buckets and RAM credentials are configured.
- Signed objects must stay below `content/<SCENE_ID>/` and use an allowed extension.
- Membership codes and device records live in a separate private bucket (`MEMBERSHIP_OSS_BUCKET`). They must never share the public content bucket.
- The OSS bucket remains public until staging is fully verified. Make it private only during the final cutover.

## Local test

```bash
cp .env.example .env.local
npm test
npm start
```

The local server does not load `.env.local` automatically. Export the variables in your shell or use the Function Compute configuration panel.

## Production records

Membership records live in the separate private `yz-english-membership` bucket under:

- `_private/membership/codes/<code-hash>.json`
- `_private/membership/devices/<code-hash>/<device-hash>.json`

The provisioning script uploads only keyed hashes. Plaintext codes must be delivered to the buyer and never stored in the frontend repository. The publishing manifest never references `_private/` objects.

## Member learning data (§十五)

- `GET /v1/learning` returns `{learningId, data: {progress, learned, mistakes}, migrated}`.
- `POST /v1/learning` accepts one validated operation: `progress`, `learn`, `unlearn`, `addMistake`, `removeMistake`, or the first-device `merge`.
- Both endpoints use the existing cookie session, validity check and exact origin allowlist. No code/hash or identity parameter is accepted from the caller. `learningId` is an opaque keyed cache namespace, not an authentication credential.
- Progress stores only `{percent, updatedAt}` per scene. Learned marks are entry IDs. Mistakes store `{entryId, source, sceneId, addedAt}`; repeated IDs update the timestamp instead of adding a row.
- The private bucket stores the three data categories as a change log at `_private/membership/learning/<code-hash>.jsonl`. `AppendObject` byte positions serialize concurrent device changes; conflicts re-read and retry. Device migration metadata prevents a retry from resurrecting a removed entry. No raw code, answer text, registration data or personal information is stored.
- The first merge chooses newer progress timestamps and unions learned/mistake IDs. Normal writes are single-item operations, so refresh never unions stale caches back over cloud removals.
- Browser caches and pending offline changes are scoped to `learningId`; legacy anonymous records and detailed lesson resume data stay local. Reconnect, returning to the tab, and bounded retries resume synchronization.
- Runtime RAM policy needs `oss:GetObject` and `oss:PutObject` on the new private learning prefix (`AppendObject` uses `oss:PutObject`). Keep that bucket private.

Run `npm run learning:test` from the frontend root for client/server synchronization tests.

### Staging isolation

Before uploading, check actual domain bindings. On 2026-11-20 both `learnyzenglish.com` and `staging.learnyzenglish.com` were bound to **the same** `yz-english-site` bucket. Deploying to that bucket would change production. The intended isolated bucket is `yz-english-site-staging`; move only the staging domain binding/DNS and mirror the website hosting configuration there. Never sync to `yz-english-site` during staging acceptance.

Use a separate staging Function Compute function and `api-staging.learnyzenglish.com`. Preserve existing membership validation and code hashing; staging uses the existing membership code records and private learning store; use a dedicated test code for acceptance. Use host-only staging API cookies (`COOKIE_DOMAIN` unset, `MEMBERSHIP_COOKIE_PREFIX=yz_member_staging`) to avoid replacing production sessions. Do not update the production function or its route before acceptance.


## 当前部署与接管（2026-11-25）

- 源码位于本目录，包含会员验证、设备会话、学习数据、Stripe 测试结账、webhook、发码和邮件模板/发件适配模块；依赖由 `package-lock.json` 固定。
- 会员函数通过阿里云 Function Compute 控制台上传源码 ZIP 部署，不是 Git push 自动部署。当前 staging 函数为 `yz-english-membership-api-staging`，API 为 `https://api-staging.learnyzenglish.com`。
- 现有自定义运行时启动命令为 `npm run start`，端口为 `9000`，对应 `src/local-server.cjs`；`src/index.cjs` 另保留事件 handler，不能把两种入口混用。
- 重建上传包：在本目录执行 `npm ci --omit=dev`，将 `src/`、`config/`、`node_modules/`、`package.json`、`package-lock.json` 放在 ZIP 根目录，上传至 staging 函数后部署。不要包含任何 `.env`、私有配置导出、缓存或测试订单。
- 实际密钥和环境变量保留在函数控制台/本地忽略文件中，仓库仅提供 `.env.example` 和 `.env.payments.example`。RAM 策略 JSON 是权限配置参考，不会随 Git push 自动生效。
- 支付目前仅用 Stripe 测试模式。发码邮件已接阿里云邮件推送（DirectMail，`src/payment-mail-send.cjs`）：在函数环境变量中配齐 `DIRECTMAIL_ACCOUNT_NAME`、`DIRECTMAIL_ACCESS_KEY_ID`、`DIRECTMAIL_ACCESS_KEY_SECRET` 后自动启用（变量清单见 `.env.payments.example`）；未配齐时不发送，邮件留存于私有 outbox，状态接口返回 `pending_configuration`，配齐后由后续履约自动补发。发送成功另存只增状态记录 `outbox-status`，状态接口据此返回 `emailStatus: "sent"`。发送失败不回滚已分配的会员码，也不会谎报已发送。
- 前端执行 `npm run deploy:staging`，固定部署到 `yz-english-site-staging`；网站为 `https://staging.learnyzenglish.com`。此命令不会部署会员函数，也不会操作正式网站桶。

## 2026-12-01 正式码池代码与手动交付

以下记录首轮源码交付；后续码格式、邮件与弹窗更新见文末。本轮 API 上传由用户手动完成。

### 修改文件清单

| 文件（相对项目根目录） | 改动 |
| --- | --- |
| `aliyun-membership-api/src/payment-environment.cjs`（新增） | 集中定义两套环境、码池容量、前缀、订单标记及前缀校验 |
| `aliyun-membership-api/src/payment-issuance.cjs` | 正式/测试码池生成，正式容量 10,000，随机码去重 |
| `aliyun-membership-api/src/payments-config.cjs` | 显式正式模式，校验密钥模式、域名和存储前缀 |
| `aliyun-membership-api/src/payments-repository.cjs` | 按环境持久化和读取码池，兼容旧 staging 池 |
| `aliyun-membership-api/src/payments.cjs` | 按环境验证价格、订单、webhook 与回执 |
| `aliyun-membership-api/src/runtime.cjs` | 将环境传入支付存储层，只挂接本环境付费码 |
| `aliyun-membership-api/ram-production-payments-policy.json`（新增） | 正式支付前缀的最小 RAM 权限模板；未应用 |
| `src/app/components/MembershipUnlockModal.tsx` | 统一价、空码/错码红字、购买页入口，价格复用现有套餐 JSON |
| `src/app/pages/PurchasePage.tsx` | 删除「持续更新」，保留「会员期内新增免费同步解锁」 |
| `src/data/payments/client.ts` | 支持正式订单 ID 的结账与带凭证回执 |
| `aliyun-membership-api/test/payment-issuance.test.cjs` | 码池容量、格式、旧池兼容、并发和两套存储/兑换隔离测试 |
| `aliyun-membership-api/test/payments.test.cjs` | 正式支付流程及错误环境配置测试（Stripe 全部 mock） |
| `tools/payments/client.test.mjs` | 正式订单回执测试及合法 session ID fixture |
| `tools/payments/unlock.test.mjs`（新增） | 模拟空码/错码提交、红字及无空码请求、购买入口和统一价 |
| `tools/payments/ui.test.mjs` | 更新购买页文案验收；在测试中模拟非测试分支 |
| `tools/payments/membership-status.test.mjs` | 在测试中模拟非测试分支，适配已合入的 TEST_MODE 开关 |
| `aliyun-membership-api/README.md` | 本次文件清单、环境区分及用户手动部署步骤 |

本地自查：后端 39 项、前端支付/解锁相关 22 项全部通过；未执行网站 build、ZIP 打包或线上调用。原有设备数 3、`TEST_MODE=true`、体验版开关及实际环境变量保持不变。

### 环境边界

| 配置/数据 | staging（默认，兼容当前部署） | production（必须显式选择） |
| --- | --- | --- |
| `PAYMENTS_ENVIRONMENT` | `staging`，未设置也按此处理 | `production` |
| `STRIPE_SECRET_KEY` | `sk_test_…` / `rk_test_…` | `sk_live_…` / `rk_live_…` |
| `PAYMENTS_SITE_ORIGIN` | `https://staging.learnyzenglish.com`，本地测试允许 localhost | `https://learnyzenglish.com` |
| `PAYMENTS_DATA_PREFIX` | `_private/payments-staging` | `_private/payments-production` |
| 码池标识 | `staging-code-pool-v1` | `production-code-pool-v1` |
| 新池容量 / 新码前缀 | 100 / `YZ-TEST-` | 10,000 / `YZ-Y-` |
| Checkout metadata.integration | `yz-membership-staging-v1` | `yz-membership-production-v1` |

新池在首次履约时惰性生成，并以 OSS create-only 保存；多个实例并发只会使用同一份已保存的池。原 staging 池沿用原路径和内容，已有 `YZ-Y-…` 测试码不迁移、不重写。新码随机部分为 `XXXX-XXXX`（8 位，31 字符集：大写字母去 I/L/O，数字去 0/1），使用 crypto.randomInt 无偏采样；明文仅存私有支付数据与邮件记录，不打进前端。

配置的前缀必须在对应环境根路径下（可以增加子目录），不能跨环境或包含 `..`。Checkout 价格模式、session ID、webhook livemode 和 integration 一并校验；订单、邮箱续期、回执、发码流水、邮件及发送状态全部由同一环境前缀隔离。Stripe 的 Price ID 和 webhook secret 也需由部署者选取对应模式的值。正式模式不能直接拿测试付款来发正式码。

10,000 是首次正式池容量，现有池不会因升级自动覆盖或补池。池耗尽返回可重试的履约错误，不复用已售码，也不回退测试池；扩容需另行追加私有码池。相同邮箱续费复用本环境原码；同一订单重复回调不会重复发码或重复延长。

### 手动部署步骤清单（由用户执行）

1. 本地确认工作分支 `codex/visual-refresh` 已包含 `65ecd53`。可复跑 `npm test --prefix aliyun-membership-api` 与 `node --test tools/payments/*.test.mjs`。不要上传原有 `api.zip`。
2. **先只部署 staging 函数** `yz-english-membership-api-staging`：按上文重建上传包，将 `src/`、`config/`、`node_modules/`、`package.json`、`package-lock.json` 放 ZIP 根目录；不包含 `.env`、测试数据或缓存。保留现有启动方式 `npm run start` / 9000。
3. 在 staging 函数控制台手动核对：`PAYMENTS_ENVIRONMENT=staging`、测试 Stripe secret/Price IDs/webhook secret、staging origin 与 `_private/payments-staging` 前缀，保持 staging RAM 权限。DirectMail 沿用既有配置。不改体验版正式函数的 `LEARNING_DISABLED`、设备限制、密钥或路由。
4. 前端统一价、错误反馈和入口已改。`src/config/site.ts` 的 `TEST_MODE=true` **未改**；非测试价格分支在它为 false 时显示。若要验购买和非测试弹窗，由用户在 staging 验证版本手动设为 false，再执行 `npm run deploy:staging`（此脚本自己 build 并只同步 `yz-english-site-staging`，不另做一次 build）。前端 staging API 配置继续沿用现行设置。
5. staging 验收：空码红字且不发兑换请求；错码红字；「了解一下会员」进 `/membership`；年卡 149 / 双年卡 249 且无终身/月卡旧价；会员包含文案无「持续更新」。用 Stripe 测试支付跑下单 → 成功页发码 → 邮件送达 → **staging** 站兑换。重放同一订单只产生一份发码，同邮箱续费复用码。已有池发出的旧 staging 格式仍有效。
6. staging 通过后先反馈结果，**本清单不执行正式发布**。正式开卖当天，用户另行授权并手动选择生产模式、正式 Price IDs/secret/webhook、正式 origin 与 `_private/payments-production`，给正式函数角色增配 `ram-production-payments-policy.json` 中的私有前缀权限（该 JSON 仅为模板，本轮未应用），然后重建和部署正式函数。不要移动、复用或复制 staging 池/流水到正式前缀。会员原有验证、设备和学习数据前缀不做迁移。
7. 真正正式付款 → 正式池发码 → 邮件 → 正式站兑换，需要在用户手动正式部署之后验收；源码的 mock 测试不代表已通过线上验收。staging 支付不能跨到正式池，staging 付费码不能当正式付费码使用。

界面和后端开关是两件事：`TEST_MODE` 控制购买界面，`PAYMENTS_ENVIRONMENT` 控制后端支付/码池。关闭前者不会自动打开正式支付，也不会修改正式函数配置。

## 2026-12-01 上线前三件套更新

- `src/code-format.cjs` 共用随机码身；`src/payment-issuance.cjs` 保持环境前缀、容量和去重；`scripts/create-code.cjs` 只替换默认随机部分（默认 `YZ-` 前缀、`--code` 自定义值、类型/有效期等参数保持）。未改 `payments-repository.cjs`、兑换或查码逻辑；已有 staging 池继续发旧格式码是预期行为。
- `src/payment-mail.cjs` 只更新新购/续费标题、副标题及底部小字；主题、模板结构、按钮保持。已有 outbox 邮件不重写。
- 非 TEST_MODE 解锁面板两档价格复用 `startCheckout(planId)`，有等待、重复点击拦截、失败提示及返回页复位；企微二维码仅作付款帮助。测试面板及 `TEST_MODE=true` 保持不变。
- 前端用 `npm run deploy:staging`（内部先 build:staging，再只同步 staging 桶，排除运行时 announcements）。API ZIP 放 `aliyun-membership-api/api.zip`，根目录包含 src、config、scripts、node_modules 和两份 package 文件，不包含 .env、私有数据或测试文件；函数上传由用户手动完成。
- 本地格式样例未登记为可兑换码，也未写入任一 OSS 码池。


## 2026-12-01 免费体验课私有媒体修复（先 staging）

- `/v1/content/sign` 允许匿名签名 `config/free-experience-assets.json` 中的精确资源白名单（FD-01-001、ST-01-001、SH-01-005 的主视频、分轨音频、备用视频、讲义）。不能由前端传入“免费”标志扩大范围；其他对象仍走原会员验证，路径与 Origin 校验保留。
- 免费签名不创建/续期会员会话、不占设备名额；过期会员 Cookie 不影响免费课。签名沿用短有效期与 no-store，不更改 OSS ACL。新增/取消免费课时需同步这份后端白名单并部署 API。
- 前端所有场景媒体和讲义统一请求签名；播放引擎和声音链路不变。整集循环首次默认开启，保留手动选择；浏览器存储不可用时也默认开启。
- 先将新的 `api.zip` 上传 **staging 函数**，然后验证匿名请求 SH-01-005 的四类资源成功、匿名会员课请求仍返回 401。前端使用 `npm run deploy:staging`；不上传正式函数、不同步正式网站、不修改环境变量。
- 真机 Safari 验收：匿名进入“超市结账与付款”，整集有声、进度可拖动，逐句播放正常；须在 staging 函数上传后执行。

- 本轮后续确认：staging 以 `.env.staging` 的 `VITE_TEST_MODE=false` 显示上线版会员弹窗、购买/续费入口，其他构建仍默认 TEST_MODE。Stripe 继续 staging 测试通道，不切正式收款。
- 生词本“即将开通”来自 API `/v1/learning` 返回 404，并非前端 TEST_MODE。用户上传 staging 函数时，将 **staging 的 `LEARNING_DISABLED` 设为 `0`（或删除该变量）**，发布后刷新页面，即恢复加入单词本和学习同步。正式函数变量保持原样。前端不绕过 API 状态伪装开通。


## 2026-12-01 staging YZ20 优惠码验收包

- 年卡、双年卡共用 Checkout 创建入口，启用 `allow_promotion_codes: true`。
- webhook 保留签名、环境、商品、数量、原价 subtotal、邮箱与幂等校验。total 仅接受原价，或原价减 2000 且 Stripe 的 `total_details.amount_discount` 恰好为 2000；付款账本记录实付 total。邮件、签码、年限与续费规则未改。
- 48 项后端测试通过。测试覆盖年卡 14900→12900、双年卡 24900→22900、发码邮件调用/幂等和完整有效期兑换，以及 1 元/优惠额缺失或不匹配/错误 subtotal 拒付。本地邮件发送使用测试桩，不能当作真实收到邮件。
- 本次包仅供 staging 函数 `yz-english-membership-api-staging` 上传，不触碰正式函数、OSS 码池、环境变量或正式付款。
- 原 api.zip 的 `src/payments.cjs` 与修改前项目源码一致；本次包从项目 `aliyun-membership-api/` 生成，入口 `src/index.cjs` → `src/runtime.cjs` → `src/payments.cjs`。用户已确认 yz-api-work / api-src 是另一台虚拟机上的历史分析快照，不是部署副本，取消同步要求；仅维护此项目源码。
- staging 上传新包后，用年卡新建一单，输入测试优惠码 YZ20，确认 149→129、完成测试支付、Webhook 成功、实付账本 12900、收到码邮件，并在 staging 兑换为完整一年。测试收件使用用户指定的全新 Gmail 别名，走新购发新码分支；本地已断言 renewed=false、邮件新购文案和完整年限。真实端到端验收尚待 staging 函数上传，勿将上述本地测试记作线上验收。

## 电子书邮件下载入口（2026-12-02）

- `GET /ebook/book1` 固定签名会员桶 `MEMBERSHIP_OSS_BUCKET` 的 `ebook/book1.pdf`，返回 302；不使用内容桶，不接受对象路径或外部跳转目标。邮件收件人可直接打开，无需先兑换会员码。
- 每次请求重新生成 OSS V4 签名，响应 `Cache-Control: no-store`，PDF 以附件 `Yz-English-book1.pdf` 下载。签名失败返回 503，不暴露错误详情。
- `EBOOK_SIGNED_URL_TTL_SECONDS` 可选，默认 86400（一天），允许 60–604800 秒；现有 OSS 凭据和会员桶配置复用，不需新增密钥。
- 邮件 HTML/纯文本只包含自有域名链接：`PAYMENTS_ENVIRONMENT=staging` → `https://api-staging.learnyzenglish.com/ebook/book1`；`production` → `https://api.learnyzenglish.com/ebook/book1`。无需提前生成或定期替换签名长链接。
- 仅部署 staging 函数。自定义域名必须将 `/ebook/book1` 路由到同一函数；正式函数/域名留待正式发布时同步。
- staging 运行凭据还需 `ram-staging-ebook-policy.json` 中的单文件 `oss:GetObject` 权限。此 JSON 仅为配置参考，打包/上传函数不会自动应用 RAM 权限；禁止为此开放整个桶或授予写入权限。
- 2026-12-02 staging 验证：签名实际使用函数角色的 STS 临时凭据（由环境变量传入，含 security token），对应角色 `yzenglishmembershipstagingfunctionrole`。用户手动补齐 PDF 读取权限并确认 302→PDF 200；助手未修改 RAM 权限。随后重新完成沙盒年卡订单（YZ20，¥129），发码邮件状态为 sent，收件邮箱沿用用户提供的测试别名。本次走续费分支；邮件内容由用户查收验收。正式环境未部署。
