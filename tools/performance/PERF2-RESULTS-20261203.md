# 性能二期：四项交付（仅 staging）

## 一、封面按距离加载：已部署 staging

新增共享 `DeferredCoverImage.tsx`，由首页卡片与场景库 `SceneCard` 共用。可视范围内在 layout effect 立即设置 src；首页首张封面仍直接 eager/high。其余封面在进入视口周围 240px 时才赋予 src/srcSet，加载后不卸载，避免往返滚动重复请求。横向滚动容器的裁剪同样参与判断；隐藏的手机/桌面备用树不发起封面请求。

场景卡片的 `SceneCover` 16:9 占位与尺寸属性保留；首页编辑式卡片的既有预留高度保留，没有借性能改版重排首页布局。

### 复测口径

Lighthouse 13.7.0，staging，同一 Chrome、393×852/DPR2、首屏不滚动。场景库前后三次取中位数；首页前后各一次。使用 Chrome DevTools **Fast 4G** 原始预设：目标下行 9Mbps、上行 1.5Mbps、RTT60ms；按其修正后 CDP 参数为 8100Kbps / 1350Kbps / 165ms，CPU 不额外降速。不是上一期 Lighthouse 默认模拟 Slow 4G，数字不能直接跨期比较。

自定义 Lighthouse gatherer 在导航准备后设置 `Network.setCacheDisabled(true)`，在整个测量阶段保持禁用，检查审计八次均通过。每次是独立 Chrome profile，缓存不复用；没有刷新 OSS/CDN 服务器缓存。首次加载完成后继续采集 5 秒，包含正常后台请求。

预设依据：[Chrome DevTools 官方 Fast4GConditions](https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/core/sdk/NetworkManager.ts)。

### 场景库 `/explore` 首屏结果（三次中位数）

| 指标 | 修改前 | 修改后 | 变化 |
| --- | ---: | ---: | ---: |
| 全部请求数 | 39 | 25 | -35.9% |
| 总传输量 | 1,922,575 B | 1,494,595 B | -22.3% |
| cover-card 请求数 | 20 | 6 | -70% |
| cover-card 传输量 | 597,922 B | 169,154 B | -71.7% |
| CLS | 0 | 0 | 占位保持稳定 |
| LCP | 5.047s | 5.722s | 本轮没有改善 |

修改后总请求三次为 25、24、25，封面均为 6；少量分析后台请求有波动。这里的收益是首屏请求与流量减少，不能宣称 LCP 已变好。场景库 LCP 仍需后续围绕大 JS 与清单发现链定位，正式暂不发布。

### 首页首屏结果（各一次，仅供参考）

| 指标 | 修改前 | 修改后 |
| --- | ---: | ---: |
| 全部请求数 | 28 | 24 |
| 总传输量 | 1,665,651 B | 1,591,450 B |
| cover-card 请求数 | 5 | 2 |
| cover-card 传输量 | 153,565 B | 78,867 B |
| CLS | 0 | 0 |
| LCP | 5.873s | 5.740s |

### 布局与功能检查

- 手机 393×852：牙科首两张有 src，后七张初始无 src；隐藏桌面树的封面请求数为 0。
- 横滑到第九集后对应两张封面加载成功；九张容器高度均为 172.421875px（宽 306.539px，16:9），没有撑高页面。
- 旅行合集未滚近时无图片请求，快捷导航滚到附近后首两张加载成功，第三张横滑远处仍无 src；占位高度不变。
- 桌面首页首张仍 high，远处最新卡片没有提前加载；页脚新遮罩正常显示。
- 构建和 `git diff --check` 通过，部署使用 `npm run deploy:staging`。
- staging JS `index-DJnlqk_H.js`，CSS `index-DndMbJtr.css`；未同步正式桶。

原始摘要见 `perf2-metrics-20261203.json`；完整本机报告、配置与禁缓存 gatherer 在 `/private/tmp/yz-perf2-audit/`。

## 二、公开图 CDN：仅方案

见 `PUBLIC-COVER-CDN-PLAN-20261203.md`。推荐独立 img. 域名只分发白名单公开图，go. 与签名私有资源保持原链路。包括缓存、证书、日志/凭证风险、私有资源禁止缓存验收、go. 备选方案及回滚。

没有新增 CDN、申请证书、调整 Bucket 权限或修改 DNS。

## 三、详情页批量签名：仅评估

见 `BATCH-SIGN-ASSESSMENT-20261203.md`。当前集最多四个签名 POST，可合并成一个；计入前后集预签时最多 10→3。现状已并发，不能把请求减少比例直接换算成加载提速比例。

未修改 API、函数、播放器引擎或签名调用代码；未调用新的会员接口。

## 四、标语遮罩瘦身：已部署 staging

- 实际资源为 `Footer.tsx` 的透明 PNG alpha 遮罩，桌面首页等页脚使用；手机页脚本来不渲染。
- 原 `yz-english-slogan-transparent.png`：339,600 B。
- 新 `yz-english-slogan-mask.webp`：89,392 B，减少 250,208 B，**73.68%**。
- 尺寸保持 1844×853；使用无损 WebP，解码后透明通道逐像素相同。丢弃的是 CSS alpha mask 从不显示的 RGB 色彩信息，不是降低遮罩画质。
- CSS 明确 `maskMode: alpha`，原来的显示比例、大小、颜色、位置和 WebKit mask 属性保留；Chrome 桌面目视检查正常。
- 原 PNG 保留用于回退。没有重新绘制文字或更换字体。

本单没有正式发布，没有修改支付/Stripe，也没有部署任何函数。方案与评估等待用户决定下一步。
