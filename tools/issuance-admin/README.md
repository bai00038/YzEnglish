# Yz English 发码台

Mac 本地后台第一个模块：发码、查人、统一总账。设计依据为上一级目录的《发码台设计-20261204.md》，与工单冲突时依设计稿。

## 启动

双击 `start.command`。它会启动 `http://127.0.0.1:4317` 并自动打开浏览器，关闭启动窗口或按 Control-C 停止。服务仅监听 IPv4 回环地址，不需登录。支持 PATH、Homebrew、Volta、nvm 安装的 Node 18+；依赖沿用 `aliyun-membership-api/node_modules`，没有新增安装项。

服务端读取 `aliyun-membership-api/.env.local`，继承的进程环境优先。配置更新后须重启。密钥不传给浏览器；没有本地账本或浏览器持久化状态。

- 已有会员桶配置：`CODE_PEPPER`、`MEMBERSHIP_OSS_BUCKET`、`MEMBERSHIP_DATA_PREFIX`、`OSS_REGION`、`ALIBABA_CLOUD_ACCESS_KEY_ID`、`ALIBABA_CLOUD_ACCESS_KEY_SECRET`。
- 邮件配置：`DIRECTMAIL_ACCOUNT_NAME`、`DIRECTMAIL_ACCESS_KEY_ID`、`DIRECTMAIL_ACCESS_KEY_SECRET`。缺少任一项时签码、归档照常，`mailStatus=pending_configuration`。
- 可选：`ISSUANCE_ADMIN_PORT`（默认 4317）、`ISSUANCE_NO_OPEN=1`（不打开浏览器）、`ADMIN_TOKEN`（启用 `X-Admin-Token` 校验）。页面右上角可输入 token，只放当前页面内存。

## 使用

1. 输入邮箱，选年卡 ¥149 或双年卡 ¥249；发放日默认今天。补发时改为原购买日，到期日自动计算，也可手工修改。日期输入的到期日按 UTC 当天结束保存；未传 `expiresAt` 的 API 则按 `basis`/当前时刻加 1/2 年。
2. 点击「生成并发送」。先查询同邮箱，有有效码时显示记录；只有点击「确认另发」才继续。取消不生成码。
3. 发码结果显示码、到期日与邮件状态。配置缺失、发信失败均保留码。补齐配置并重启后，查人卡片的「重试发送原码邮件」可补发原码，不新建码。
4. 查人可输入邮箱或码，列出该邮箱所有码。设备数沿现有后端语义，为最近 15 分钟活跃设备，不是历史绑定设备总数。
5. 总账可按邮箱、码、订单、备注搜索。「导出全部 CSV」导出全账（不受当前筛选限制）；有 UTF-8 BOM、引号转义和公式注入防护。
6. v1 可停用手动码并记录 `revokedAt`；Stripe 码返回明确的未支持提示，避免改动自动链。测试码按工单保留，不停用。

`sent` 表示通道受理，收件实况须另核实；`sending` 是发送中的状态，若进程中断则表示结果待核对，不会自动重发。`failed` 表示发送失败，操作员重试前应核实收件情况（通道超时也可能已受理）。

## 模块及数据

| 模块 | 职责 |
| --- | --- |
| `issuance-service.cjs` | 框架无关的 issue、expiry、lookup、list、export、revoke、retryMail，统一 schema、重复确认及发信编排 |
| `oss-store.cjs` | 云端记录、码库、设备列表，以及 Stripe 流水的只读映射 |
| `server.cjs` | Node HTTP 适配、鉴权入口、JSON/静态资源边界、127.0.0.1 监听 |
| `public/` | 三块 UI，仅通过 HTTP 调用服务，DOM 输出使用 textContent |
| `backend.cjs` | 唯一现有后端依赖边界；搬走时用 `ISSUANCE_BACKEND_ROOT` 指向后端模块包 |

唯一账本视图由会员桶两类记录合并：

- 手动流水：`${MEMBERSHIP_DATA_PREFIX}/issuance-manual/<id>.json`，每笔一个云端对象，后续邮件状态原位更新。
- Stripe 流水：`_private/payments-production/issuance.jsonl`，只读，`sessionId → id/orderId`、`planId → plan`、`paidAt → createdAt`，`source=stripe`；从原 outbox 和 outbox-status 读取邮件状态。每笔续费保留为一条发放记录，查码时用最新权益算有效期。
- 手动码库：`${MEMBERSHIP_DATA_PREFIX}/codes/<keyedHash>.json`，`type=year`，套餐在 `plan/planName` 区分，设备上限来自 `config/membership.json`。

统一基础字段：`{id,email,code,plan,expiresAt,source,orderId,note,mailStatus,createdAt}`。手动扩展字段 `issuanceStatus` 跟踪签码完成情况，`revokedAt` 记录停用意图。没有修改 Stripe 的任何写入方，也不把手动记录追加到 Stripe 的分配流水里。

先写云端准备流水，再条件创建码库对象，再更新签码状态，最后发送邮件。这样存储故障时仍有可核对的流水。`preparing/code_write_failed` 需核对码库及流水后人工处理；不会悄悄再签一个码。`requestId` 重试返回原记录，浏览器对同一未完成表单保留请求编号；刷新页面后若结果未知，先查总账。同邮箱操作在单服务实例内串行处理，OSS 条件创建保证请求编号及码对象不会覆盖。v1 只运行一个本地实例；将来多实例后台需在存储适配器增加跨实例的同邮箱互斥与状态条件更新。

## HTTP 合约

| 方法 | 路径 | 输入 |
| --- | --- | --- |
| POST | `/api/issue` | `{email,plan,expiresAt?,basis?,note?,requestId?,confirmExisting?}` |
| GET | `/api/lookup` | `?email=` 或 `?code=`（`email` 参数也兼容输入码） |
| GET | `/api/list` | `?query=` |
| GET | `/api/export` | 全账 CSV |
| POST | `/api/revoke` | `{code}` |
| POST | `/api/expiry` | `{plan,basis?,expiresAt?}` |
| POST | `/api/mail/retry` | `{id}`，只支持手动待配置/失败邮件 |
| GET | `/api/status` | 仅返回邮件配置齐备与否 |

`plan` 为 `year` / `two_year`。issue 成功返回统一记录，包含 `code/expiresAt/mailStatus`。有有效码时 HTTP 409 返回 `existing` 和 `confirmExisting`，UI 展示并在操作员确认后回传该标记；记录变化后旧标记失效。

迁移时保留服务层与仓储适配，HTTP handler 接入管理员登录；UI 只需调整 `public/app.js` 的 `client.baseURL` 及鉴权接入。当前静态页可从外部链接打开，但所有 API 校验 Host/Origin/Sec-Fetch-Site，写操作要求 JSON；无 CORS 放行，CSP 限制脚本和嵌入。

## 验证及交付

在本目录运行 `npm test`、`npm run check`。后端回归在 `aliyun-membership-api` 运行 `npm test`。

本单的架构逐条对照、六项验收及实测记录见 `DELIVERY-20261204.md`，原始证据在 `evidence/`。其中 CSV 与测试邮箱资料均为验收导出件；生产查询始终以会员桶为准。原助手手工 CSV 台账退役，不再将其作为发码来源或维护第二份账本。没有删除任何历史 CSV 文件。
