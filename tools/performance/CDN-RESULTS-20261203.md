# 主站 CDN 开通与验收记录

## 发布范围与时间

- 域名仅 `learnyzenglish.com`；全球（不包含中国内地），新加坡 OSS 公网源站 `yz-english-site.oss-ap-southeast-1.aliyuncs.com`。
- 用户手动开通 CDN 服务，并另行确认数据跨境合规承诺。没有开通 ESA 或购买资源包。
- 主站 CNAME 在多伦多时间 2026-12-03 20:08:49 保存；命令行记录确认时间 20:09:23 EST。
- 原记录：`@ CNAME yz-english-site.ap-southeast-1.thepacificlmc.com`，默认线路，TTL 600 秒，权重 1，启用。
- 新记录：`@ CNAME learnyzenglish.com.queniuaa.com`；线路、TTL、权重及状态保持原样。
- 为首次域名归属验证新增 `verification` TXT；未改其他 DNS 记录。
- 未重建或上传站点代码，未修改 OSS 文件/权限/静态托管配置，未动函数、支付、Stripe、TEST_MODE、API 或媒体域名。

## 生效配置

| 配置 | 结果 |
| --- | --- |
| 默认目录 `/` | TTL 0，强制内容重新验证关闭（控制台标注等同 no-store）；默认不缓存 |
| `/assets/`、`/listen-assets/` | 31536000 秒；权重 80，客户端跟随 CDN；仅这些版本资源忽略源站 no-cache |
| 字体/图片后缀 | 604800 秒；权重 50，客户端跟随 CDN |
| 查询参数 | 保留；未启用忽略参数或自定义 Cachekey |
| 回源 | 固定 HTTPS / 443；Host 为源站 Bucket endpoint，无回环 |
| HTTPS | 沿用 `cert-2g0ts`，SAN 覆盖主站；到期 2027-01-31 23:59:59 UTC |
| 协议/压缩 | HTTP/2、Gzip、Brotli 已开启；未开启页面改写或付费图像处理 |

创建域名约数分钟处于正常配置下发状态，未在此期间切 DNS。创建向导里的预填项没有自动应用，随后在域名管理页逐条保存并确认实际规则为「成功」，再做节点测试。

## 切换前后自测

- 切换前：指定节点 IP，并保留主站 Host/SNI、启用证书校验，首页及独立听页均 200；内容 hash 与正式文件一致。
- 切换后：通过公共 DNS over HTTPS 解析真实主域名，未固定节点 IP，再验全部路径。HTTPS 主机名及证书链通过，ALPN 为 h2。
- 首页、`/index.html`、`/listen`、`/announcements.json` 连续两次均 MISS，`X-Swift-CacheTime: 0`，没有命中 CDN 缓存。
- 带 hash 的 JS、CSS、JPG 连续访问 HIT，`Cache-Control: max-age=31536000`、`X-Swift-CacheTime: 31536000`。
- JS Gzip 约 262 KB（原 1,136,033 字节，约减少 77%）；Brotli 约 335 KB，两者解压后均与正式 JS 的 SHA-256 一致。JPG 保留已压缩图片编码，无二次 Gzip。
- Chrome 刷新首页，Logo、Hero 和免费三集正常，加载的仍是正式包 `index-B19MSJgh.js`。
- 独立听页及公告内容 hash 与发布前一致。
- `/explore` 直达返回原 OSS 的既有 404+index.html SPA 回退；切换前后状态码和内容均一致，客户端可渲染。这是原有源站语义，未在本单改写状态码。
- 内容 manifest 在独立 `go.learnyzenglish.com`，未接入本次主站 CDN；前端读取仍为 `cache: 'no-store'`。

原始指标摘录见 `cdn-verification-20261203.json`；完整本机响应头/内容临时存于 `/private/tmp/yz-cdn-20261203/`。

## DNS 传播判定

权威 DNS、1.1.1.1、8.8.8.8 均已返回新 CNAME。公共 DoH 路径已命中 Tengine/CDN。切换初期本机普通 curl 仍有旧地址 `47.237.33.79`，返回 AliyunOSS；同一内容正确但没有 CDN 头，这是旧解析缓存，不能当作 CDN 配置失败。未宣称全球缓存全部刷新。

## 回滚

本次验收未发现新配置导致的页面或内容异常，未触发回滚。

若需回退：仅将上述 `@` CNAME 的值恢复为 `yz-english-site.ap-southeast-1.thepacificlmc.com`，保留默认线路、600 秒 TTL、权重 1、启用状态。保存后用权威 DNS 和普通解析分别验证；传播期间保持 CDN 证书、源站及静态资源可用。不要删除旧资源，不覆盖听页/公告，不重发代码包。验证 TXT 与 CDN 域名不在紧急回退时删除，待解析过渡结束后再确认清理。

## 参考

- [阿里云域名新增及配置下发时间](https://help.aliyun.com/zh/cdn/add-a-domain-name)
- [CNAME 配置和 TTL 传播](https://help.aliyun.com/zh/cdn/add-a-cname-record-for-a-domain-name)
