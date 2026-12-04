# go. 公开封面图 CDN 方案（仅方案，未执行）

## 建议结论

优先采用独立 `img.learnyzenglish.com` 只承载公开封面图，前端只改写符合白名单的图片 URL。`go.learnyzenglish.com` 的解析、证书和现有清单访问链保持原样；视频、音频、PDF 的签名 URL 保持 API 返回的原 URL，完全不经过新图片域名。

这样可避免同一 CDN 域名混合公开图片和私有媒体。当前签名器实际调用内容桶的 `signatureUrlV4`，并未配置自定义 go. 签名域名；不能把“原始 manifest 的 go. 地址”误当成“运行时签名 URL”。实施前仍需用实际返回值核对域名，只检查结构，不将完整签名写入日志。

用户目前未备案，加速区域只能选全球（不包含中国内地）；本方案没有开通域名、申请证书、修改解析或修改函数。

## A：独立图片域名（推荐）

1. 新 CDN 域名 `img.learnyzenglish.com`，HTTPS 回源新加坡内容桶公网 endpoint。只读取已有匿名可读的封面对象，不调整整个 Bucket 的 ACL，不授予 CDN 读取全部私有内容的角色权限。
2. 边缘访问白名单仅允许 GET/HEAD，且路径必须匹配明确公开图片，例如：
   `^/content/[A-Za-z0-9_-]+/(cover-card\.webp|cover-poster\.webp|cover\.(jpg|jpeg|png|webp))$`
   实施时还要核对这些文件确为公开资源；不是“任意扩展名为图片即公开”。路径必须先规范化，再匹配；编码斜线、`..`、双斜线和大小写绕过不能放行。
3. **所有非白名单路径在边缘拒绝，不回源**：包括 mp4、mp3、pdf、scene.json、manifest.json、字幕和私有目录。默认目录缓存 0，拒绝响应缓存 0。
4. 请求包含 OSS V1/V4 签名参数或 Authorization 时拒绝，不进入缓存：包括 `OSSAccessKeyId`、`Signature`、`Expires`、`security-token`、`x-oss-signature`、`x-oss-credential`、`x-oss-date`、`x-oss-expires`、`x-oss-security-token` 等（参数名规范化后判断）。不要将签名查询串去除后继续命中公开缓存。
5. 前端仅对上述公开图片路径换 host；其他 URL 原样返回。使用 `crossOrigin="anonymous"`，为图片配置相应公开 CORS 响应，避免把主站会员 Cookie 带给新图片域名。缓存内容不得因 Cookie/Authorization 变化，不记录这些请求头。
6. 如果现有混合 Bucket 无法实现可靠的边缘白名单，改用仅包含公开图片的独立 Bucket 作为源站。不要用“开启混合私有桶全量回源授权”绕过这一限制。

### 缓存与传输规则

| 请求 | CDN 与浏览器策略 |
| --- | --- |
| 图片域名默认路径 | 0 秒；非白名单拒绝，不回源 |
| 当前同名 `cover-card.webp` / poster / cover | 7 天；不忽略查询参数，同名替换发布时刷新精确 URL |
| 将来带内容 hash 或明确版本的新图片 URL | 365 天 immutable；必须版本改变即 URL 改变 |
| 签名参数、私有媒体、JSON/清单、鉴权响应 | 拒绝或保持原直连链；绝不配置正 TTL、忽略源站 no-store 或共享缓存 |
| 403/404/5xx、302 等异常/跳转 | 0 秒，不缓存错误或跳转到签名 URL |

允许的版本参数只有事先约定的 `v`；不开放任意 `x-oss-process` 图像处理参数。JPEG/WebP 保持原编码，不对其承诺二次 Gzip；文本 SVG 若纳入后续白名单可压缩。

### 证书

- 新图片域名需要覆盖 `img.learnyzenglish.com` 的证书；现有主站证书仅含主站/www，go. 的单域名证书也不能直接用于 img。
- 后续获批后可申请专用免费证书，启用 HTTPS/HTTP2；不替换 go. 现有证书。
- 证书自动续期或到期检查需纳入发布维护，不在本单申请或配置。

## B：必须把 go. 本身切到 CDN 时的备选（风险更高）

默认全路径 TTL=0、强制内容重验证关闭（no-store）；仅上面公开图片白名单可缓存。媒体、PDF、所有签名参数请求必须优先 bypass CDN 缓存，原样回源验证 OSS 签名；绝不忽略签名查询参数，绝不让更宽的文件后缀规则覆盖排除项。

这会让私有资源经过 CDN 的传输和日志链，风险大于 A；应确认请求头/查询串不写日志、Range/206/302/403 均不会进入任何缓存层。**仅写默认 0 秒不足以证明安全**，必须验证例外优先级和多个节点。

go. 可沿用其匹配证书，但 CDN 需要单独绑定。不得开启“OSS 私有 Bucket 回源”让 CDN 自动代签整个混合桶，否则终端用户原有 OSS 签名访问限制可能失效。若无法证明所有私有路径缓存完全旁路，停止 B，采用 A。

## 获批后的上线与验收顺序

1. 记录现有 DNS、源站 ACL/公开图清单、证书、私有签名基线；不先改解析。
2. 先 staging 使用新图片域名验证，旧 URL 保留为配置回退；主站/图片/媒体域名分别检查。
3. 节点定向请求验证公开图 MISS→HIT，核对字节 hash；清单仍 no-store。
4. 测试私有资源：未签名、有效签名、过期签名、篡改签名、HEAD、Range/206 和重定向，跨两个节点反复请求。A 的图片域名对这些请求全部拒绝；原私有链有效签名可用、失效签名拒绝，且无任何缓存 HIT。
5. 对带 Cookie、Authorization、编码路径和查询大小写做绕过测试；日志中不出现 token 或完整签名。
6. 只有安全用例全部通过，才提交结果申请正式启用。一次异常就停止，不能靠仅缩短 TTL 继续上线。

## 回滚清单

- A：前端图片 host 配置切回原 go./OSS URL，恢复旧包（保留原封面）。新图片 CDN 不承担私有流量，因此不需动签名器、函数或支付。
- 如已切新域名 DNS，恢复保存的记录；如果是首次添加的新域名，先停用前端引用，等 TTL/连接过渡结束后再确认停用域名。不要先拆证书导致旧客户端图片失败。
- B：go. CNAME 恢复保存的原值、线路、TTL；保持原 OSS 域名绑定和证书可用，缓存传播期不删除对象。
- 若私有响应意外被缓存：立即停止切换并回退解析/前端，关闭相应缓存及分发，清理受影响对象在各节点的缓存；不能把“DNS 已回退”视为旧节点缓存已清除。
- 不删除原始资源，不放宽 Bucket ACL，不改函数、会员或 Stripe 配置。

## 风险与依据

主要风险是混合桶的私有回源授权、规则优先级出错、去掉签名参数、签名写日志、同名图片更新未刷新、Cookie 泄漏，以及新域名 CORS/证书导致图片不显示。A 将前五项的影响面限制到仅公开图片；若需要更强隔离，再使用专门公开图片桶。

阿里云说明私有 Bucket 回源授权可能使原本签名访问的对象通过 CDN 可访问，因此本方案不启用该能力：[OSS 私有 Bucket 回源](https://help.aliyun.com/zh/cdn/user-guide/grant-alibaba-cloud-cdn-access-permissions-on-private-oss-buckets)、[CDN 加速 OSS 常见问题](https://help.aliyun.com/zh/cdn/use-cases/cdn-acceleration-oss-faq)。缓存规则按权重与源站标头共同决定，需实测而非只看配置：[缓存过期时间](https://help.aliyun.com/zh/cdn/user-guide/configure-the-cdn-cache-expiration-time)。
