# 主站 CDN 配置方案（待确认，尚未执行）

> 历史方案：用户已于 2026-12-03 批准并执行，实际配置与验收见 `CDN-RESULTS-20261203.md`。以下保留审批前清单供对照。

## 范围与前提

- 仅 `learnyzenglish.com`，源站为新加坡 OSS `yz-english-site`；不修改 API、支付、Stripe、TEST_MODE、其他域名或 Bucket。
- 站主确认目前没有 ICP 备案。当前只能选「全球（不包含中国内地）」加速，无法承诺中国内地节点就近访问。若目标必须为内地节点，先完成备案，再确认中国内地/全球区域。
- 本文不构成开通或付费操作：CDN 开通、计费方式、域名验证、DNS 切换、证书部署均等待单独确认。

## 拟配置

| 项目 | 建议 |
| --- | --- |
| 业务类型 | 图片小文件（静态网站） |
| 加速区域 | 全球（不包含中国内地）；备案后可另行确认调整 |
| 源站 | OSS 公网域名 `yz-english-site.oss-ap-southeast-1.aliyuncs.com`，实施前只读核对 Bucket 地域及 endpoint |
| 回源 | HTTPS / 443，回源 Host 使用 Bucket endpoint，避免指回 CDN 形成回环 |
| 访客 HTTPS | 沿用覆盖 `learnyzenglish.com` 的现有证书，在 CDN 绑定；不使用或修改 `go.learnyzenglish.com` 的证书 |
| 压缩与协议 | 静态文本启用 Brotli/Gzip，启用 HTTP/2 |
| DNS | 配好并验证 CDN 后，才将该域名记录改为 CDN 分配的 CNAME；保存原记录用于回退 |

## 缓存规则（高优先级例外先匹配）

| 内容 | CDN TTL / 策略 |
| --- | --- |
| `/`、`/index.html`、SPA 无扩展名路径、`/listen` | 不缓存 HTML，避免发布后继续旧入口 |
| `announcements.json`、`manifest.json` 等运行时清单 | 不缓存；保留前端 `no-store` |
| 会员、支付回跳、鉴权或个性化路径（如果该域名接收） | 不缓存，不忽略相关查询参数 |
| `/assets/*` 带内容 hash 的 JS/CSS/图片 | 365 天；文件名变更即更新 |
| 带版本号的 `/listen-assets/*` | 365 天；发布使用新版本目录 |
| 未版本化字体、Logo、普通静态图 | 7 天；替换同名文件时刷新对应 URL |

- 不全局忽略查询参数，不缓存带鉴权信息的响应，不把 API 路由纳入静态缓存。
- 实施时核实 CDN 对不缓存规则、源站 Cache-Control 的优先级，以响应头和命中状态验收。
- 验证 OSS 的 SPA 错误页回退：直接打开 `/explore`、场景详情、`/listen` 均正常，HTML 返回与脚本资源类型正确。
- 主站 CDN 只加速主站 HTML/JS/CSS/字体。场景封面和视频仍来自独立 `go.learnyzenglish.com`，不会随本次配置自动加速；首页 LCP 若落在该域名的封面，仍受其跨境链路影响。媒体 CDN 需要另立范围。

## 确认后实施与回退

1. 只读记录当前 DNS、证书、OSS endpoint、静态回退与响应头；确认计费方案及加速区域。
2. 添加单个加速域名、HTTPS、回源与缓存规则，不改 DNS；用指定 CDN 节点验证 Host/SNI、路径、查询参数与缓存。
3. 用户确认后切 CNAME，抽查首页、深链接、独立听页、新版本刷新；保持 OSS 原配置。
4. 若异常，将 DNS 恢复原记录并停止 CDN 切换；不覆盖站点文件，不更改函数。

## 开通操作清单（待用户确认）

- [ ] 记录原 DNS 的记录类型、值、TTL、线路及代理状态；记录当前证书 ID、到期日、源站 endpoint 和 OSS 静态网站设置。保存配置快照。
- [ ] 在阿里云 CDN 控制台确认计费方式与费用，开通服务；如出现服务协议或付费确认，先由用户确认。
- [ ] 添加 `learnyzenglish.com`，类型选图片小文件，区域选「全球（不包含中国内地）」。按控制台要求完成域名所有权验证；需要新增 DNS 验证记录时也先征得确认。
- [ ] 选择新加坡 OSS 公网源站，设置 HTTPS 回源及正确回源 Host；不变更 Bucket 权限，不开启额外鉴权或改写源站内容。
- [ ] 在 CDN HTTPS 配置中绑定主站现有证书。只处理主站证书，不触碰其他域名证书。
- [ ] 按上表配置规则；HTML、运行时清单、个性化响应的不缓存例外优先于长期静态资源缓存。保留查询参数。
- [ ] 配置 Brotli/Gzip、HTTP/2；先验证压缩头、Content-Type、CORS、证书链和 SPA 深链接。
- [ ] 在不切正式 DNS 的情况下，使用分配节点做 Host/SNI 定向访问，验首页、场景库、场景详情、`/listen`；确认缓存 MISS→HIT 与 HTML 每次回源。不能只凭控制台配置状态判断成功。
- [ ] 提交验证结果及新的 CNAME 值给用户。**此处再次停下；正式解析必须得到用户明确确认后才切换。**
- [ ] 确认后切 DNS，记录切换时间；从多个网络验收，并验证首页发布后 HTML/新 hash 资源更新不被旧缓存阻挡。

## 回滚清单

- [ ] 若尚未切 DNS：停止在配置验证阶段；现有源站访问链不受影响。
- [ ] 若已切 DNS：恢复原记录类型、值、TTL、线路，不改其他记录；记录回退时间。DNS 生效有延迟，期间保留 CDN、证书和源站可用。
- [ ] 不删除旧 hash 静态资源，不覆盖 `/listen`、公告或运行时清单，不借回退重发网站包。
- [ ] 用原源站链验证 HTTPS、首页、深链接、独立听页及资源状态码；确认 API 域名和原行为未变化。
- [ ] 等解析及旧缓存过渡完成后，再由用户确认是否停用新 CDN 域名；如有新增验证 DNS 记录，也只在确认用途结束后删除该单条记录。
- [ ] 留存故障响应头、节点、时间和配置差异，避免反复切换 DNS 试错。

## 官方依据

- [添加加速域名及备案前提](https://help.aliyun.com/zh/cdn/add-a-domain-name)
- [使用阿里云 CDN 的 ICP 备案要求](https://help.aliyun.com/zh/icp-filing/basic-icp-service/product-overview/use-alibaba-cloud-cdn)
- [CDN 加速 OSS](https://help.aliyun.com/zh/oss/user-guide/cdn-acceleration)
