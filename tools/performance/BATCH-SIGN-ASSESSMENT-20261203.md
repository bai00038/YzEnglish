# 详情页批量签名评估（仅评估，未实现）

> 后续状态：用户已批准并完成 staging 实现和部署，正式尚未部署。实际结果见 `PERF2-RELEASE-AND-BATCH-20261203.md`。以下保留批准前的评估与估算，不代表当前部署状态。

## 结论

可行。建议新增一集一次的批量签名端点，保留现有单资产端点兼容听页/原声词卡。复用当前 OSS V4 signer、会话认证与免费资产白名单，不改播放器同步引擎、支付、Stripe、环境变量或 RAM 权限。

主要收益是减少前端 POST 和重复身份核验，不应承诺等比例减少页面等待时间：当前资产签名本来就在 `Promise.all` 中并发，并非十次串行往返。

## 当前源码证据

- `src/data/membership.ts:216`：每调用一次 `requestProtectedAssetUrl`，POST 一次 `/v1/content/sign`。
- `src/app/components/ScenePlaybackProvider.tsx:33`：同一集 video、audio、low 三个独立签名并发。
- `src/app/pages/SceneDetailPage.tsx:243`：PDF 另外签一次，与 `openScene` 并发。
- `src/lib/split-player/engine.ts:153`：加载当前集后会调用 `warmAdjacent()`，前后相邻集各预签最多三个媒体 URL；这是“十几趟”的一个来源。
- 引擎已有 prepared/preparing 去重和过期前 60 秒重签规则；正在播放时每约 60 秒也会尝试预热相邻集。页面重入、鉴权刷新或过期也可能产生额外请求。
- `aliyun-membership-api/src/app.cjs:226`：现有端点逐资产校验路径/扩展名/所属 sceneId、免费精确白名单、会员设备会话，TTL 默认 600 秒并限在 60–900 秒。
- `src/runtime.cjs` 的 `objectSigner.sign` 使用 `signatureUrlV4`；它生成 URL，不需要逐个下载文件。`authenticate` 中会员查询和会话认领才是每次签名重复的后端工作之一。

## 可减少多少请求

以下是源码推导的签名 POST 数，不是已上线新端点的实测；不含素材下载、登录/学习记录或 CORS OPTIONS。

| 场景（资产齐全时） | 现在 | 一集一次批量 | 减少 |
| --- | ---: | ---: | ---: |
| 当前一集：video+audio+low+PDF | 4 | 1 | 3，75% |
| 合集中第一/最后一集，含一侧预取 | 7 | 2 | 5，约71% |
| 合集中间一集，含前后两集预取 | 10 | 3 | 7，70% |

没有 PDF 或 low 的课程会少一两个请求；匿名免费课的未解锁相邻会员集在签名前就被阻止，因此其节省不能按 10→3 计算。若现场超过十次，应按 sceneId/用途分组核查重复 effect、预取和过期重签，不可把所有请求归因于当前集。

## 拟改范围

1. API `src/app.cjs`：新增如 `POST /v1/content/sign-batch`，单 sceneId、去重后的 objectKeys 数组，建议上限 8 个、继续限制总请求体大小；原单签端点不删。
2. 每一个 key 都独立执行现有路径/扩展名/scene 前缀/`..` 校验；拒绝跨集拼接。只有所有 key 都在该集免费精确白名单时才可匿名；只要混有会员 key 就先做一次完整会员与设备会话认证。绝不能靠其中一个免费资产给整批放行。
3. 复用 signer 并发生成结果，返回逐 key 的 URL 和统一有效期，响应继续 `Cache-Control: no-store`，会员 Cookie 只续一次。非法/越权整批拒绝；可选资产失败保持当前降级语义，当前集必需视频失败不可当成功。
4. 前端 `src/data/membership.ts` 增加单集批量 client/in-flight 缓存；key 至少包含 sceneId、资产集合、会员会话身份和有效期。登出/换码清空，不缓存失败，不保存完整签名到 localStorage 或日志。
5. `ScenePlaybackProvider.tsx` 将视频三资产交给批量 client；`SceneDetailPage.tsx` 的 PDF 也必须纳入同一个单集资源请求/缓存，否则只会变成 3→1 加独立 PDF，即 4→2。相邻集各用一批并保持原预取时机。
6. 其他调用者如听页和词卡先沿原单签端点，分阶段兼容。播放器引擎的同步、MediaSession 和逐句播放逻辑不改。
7. API 测试补：一次认证、逐 key 校验、混合免费/会员拒绝、跨集与路径攻击、重复/超量/空数组、限流/设备上限、TTL 和 no-store。前端验：当前集只一 POST、预取数量、过期/切集/登出失效，以及可选 low/audio 失败降级。

## 上线前边界

- 正式函数与 staging 有过不同基线，实施时仍需下载/核对目标环境现行包，不能直接拿本地整包覆盖正式。
- 本单没有新增端点，没有更改函数文件、测试或环境配置，没有发起会员签名请求来模拟新功能。以上范围和节省量仅供决定是否立项。
