# 性能二期：正式发布 1＋4、staging 批量签名

## 正式首页 LCP 与首排加载检查

本次改动前后的手机首页审计，LCP 均为免费体验区第一张「超市结账与付款」封面：`content/SH-01-005/cover-card.webp`。该图一直为 `loading=eager`、`fetchpriority=high`，初始渲染即附带 src，不经过 IntersectionObserver 等待。

为覆盖第一排不同屏宽的情况，免费体验区三张封面全部设为立即加载；第一张继续 high，另外两张 auto。只有最新上架等后续列表按距离加载。没有修改图片既有占位布局。

正式发布后在 393×852 页面核验：三张免费封面均 eager、都有 src 且加载完成；首张 high。线上 JS 是本次正式构建的 `index-_YWlDoH5.js`。

## 正式 1＋4 发布检查

- 使用 `npm run build` 正式构建；包内会员 API 域名只有 `https://api.learnyzenglish.com`，没有 `api-staging`。
- 正式入口上传时间：**2026-12-03 21:20:58.333 America/Toronto（EST）**。
- JS：`/assets/index-_YWlDoH5.js`；CSS：`/assets/index-DndMbJtr.css`。
- 先上传资源再更新入口；远端 HTML、JS 和 WebP 与正式包逐字节一致。
- 页脚 alpha mask 从 339,600 B PNG 换成 89,392 B 无损 WebP，减少 73.68%，1844×853 透明通道逐像素一致。
- `/listen` 独立入口及运行时 `announcements.json` 与发布前一致。
- 本次正式包在批量签名实现之前构建并部署，正式仍使用原有单资产签名；批量开关只写入 `.env.staging`。

发布备份与逐字节验证文件：`/private/tmp/yz-perf2-production-20261203/`。

## staging 批量签名部署与安全检查

通过阿里云现有登录会话导出 `yz-english-membership-api-staging` 现行包。逐文件比对 src、config、package.json 和 package-lock.json：除本次新增批量端点的 `src/app.cjs` 外，全部与本地相同。上传包以该现行包为基线，只替换 `src/app.cjs`，其他文件（包括支付、邮件、依赖与配置）字节不变；控制台仅上传代码，没有修改环境变量。

- 部署包：`/private/tmp/yz-batch-staging-20261203/api-batch-staging.zip`，6,603,454 B。
- SHA-256：`dbea9549ca5b62646d5e53b00ab4f080eb3e20f78d79c55e6db3ddfc8b285c16`。
- 新增 `POST /v1/content/sign-batch`：一集最多 8 个 key，逐个校验路径，整批会员鉴权一次；只有所有 key 都在免费精确白名单才匿名放行；失败资产单独返回错误；响应 no-store。
- 前端媒体与 PDF 共用同一批请求，内存缓存合并重复 effect；有效期前 60 秒重签，换码/退出/跨标签会员变化清空，不保存签名到 localStorage。
- staging 前端通过 `npm run deploy:staging` 构建并同步；JS `index-jCTRk0fR.js`，API `https://api-staging.learnyzenglish.com`。
- staging 入口 OSS 更新时间：2026-12-03 21:44:49 EST。
- 实际 staging 请求：四资产批签 200；视频、audio、low、PDF 均可 Range 读取（206，类型正确）。混合免费/私有资产 401、非免费课匿名 401、路径穿越 400、外站 Origin 403。旧单签 200、health 200。
- 58 项 API 测试、4 项缓存测试、26 项播放器/控制条测试通过，构建及 `git diff --check` 通过。
- Chrome 页面实测整集 audio/video 时间正常前进，无媒体错误；逐句播放和下一句切换正常（第二句结束停在 4.43 秒）。播放器引擎文件未改。

## staging 请求数与打开速度复测

匿名免费课 `/scenes/grocery-checkout-and-paying`，393×852/DPR2，DevTools Fast 4G（8100/1350 Kbps、165ms，CPU 1），浏览器禁用缓存，每次独立 Chrome profile；前后三次取中位数。禁缓存审计六次全部通过。与前一期默认 Slow 4G 不可直接比较。

| 指标 | 修改前 | 修改后 |
| --- | ---: | ---: |
| 签名 POST | 8 | 1 |
| 签名 OPTIONS 预检 | 8 | 1 |
| 详情页全部请求 | 46 | 32 |
| 全部请求传输量 | 1,902,882 B | 1,897,736 B |
| 导航至最后一个签名响应结束 | 6.512s | 6.052s |
| LCP | 4.613s | 5.188s |
| CLS | 0.000217 | 0.000217 |

六次签名 POST 分别为 8、8、8 → 1、1、1。旧实现同一集四资产被两个加载过程重复请求；新实现将媒体/PDF 与重复请求一起合并。

签名就绪中位数减少约 0.460 秒（7.1%），但前后区间重叠（5.876–6.885s 与 5.850–7.130s），不能宣称体感显著提速；LCP 本轮反而更慢。确定收益是签名请求减少 87.5%、总请求减少 30.4%，布局稳定。页面播放/切句正常；媒体流量本身未减少，首屏渲染瓶颈仍需另行定位。未用会员登录测相邻集预取，不能把源码估算的 10→3 写成实测。

去敏汇总：`batch-signing-metrics-20261203.json`。完整 Lighthouse 报告含临时签名 URL，仅保留在本机私有临时目录，不入 Git。

## 公开图片 CDN 检查

独立图片域名＋公开图白名单方向已批准。尚未创建图片域名、配证书或修改解析；激活仍等用户另行确认。现有方案见 `PUBLIC-COVER-CDN-PLAN-20261203.md`。

本单没有部署正式函数，没有修改支付或 Stripe。
