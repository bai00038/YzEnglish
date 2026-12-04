# staging 性能修复与复测

## CLS 占位修复

- 场景卡片共用 `SceneCover`，容器固定 16:9，图片绝对定位并注明宽高，图片加载不参与父容器尺寸计算。
- 首页免费体验三卡、最新上架四卡增加与实际卡片相同尺寸的骨架；栏目标题在加载前显示。
- 场景库首屏加载及滚动懒渲染共用匹配真实卡片尺寸的骨架，替代原先高度不同的占位。
- 数据条实际位于 `/about`，数值区域固定高度并增加数字骨架；保留上一单已经确认的文案。
- 预加载 Fraunces Hero 与关键 Lora 字体；首页首张封面改 eager/high，预连接内容域名。

## CLS 与 LCP 复测

Lighthouse 13.7.0，手机 412×823，模拟限速（RTT 150ms、1638.4Kbps、CPU 4 倍减速），每次独立冷启动。首页三次取中位数，其他页各一次。前后均为 staging，同一设置；测试主机在北美，不能代表中国内地实网。

| 页面 | 修改前 CLS | 修改后 CLS | 修改前 LCP | 修改后 LCP |
| --- | ---: | ---: | ---: | ---: |
| 首页（三次中位数） | 0.07958 | 0 | 8.574s | 11.994s |
| 场景库 `/explore` | 0.04846 | 0 | 8.622s | 7.655s |
| 数据条 `/about` | 0.000059 | 0.000059 | 2.426s | 2.771s |

首页修改后 LCP 三次为 12.454s、11.994s、11.770s，CLS 均为 0；无 Lighthouse 运行错误或警告。首次字体配置的中间复测首页 LCP 中位数为 11.906s，CLS 同样为 0，未计入最终版本结果。

**结论：本次实验室 CLS 小于 0.1；首页 LCP 反而变慢，不能当作 LCP 优化通过。** 下载瀑布仍包含未压缩约 1.14MB 的主 JS，以及 JS → 清单 → 首张封面的串行发现路径。主站 CDN 不会自动加速独立内容域名的封面。后续应针对这些瓶颈单独验证，而不能靠增加字体预加载保证 LCP 下降。

Clarity 原报 CLS 2.0、LCP 4.6s 是生产真实用户统计，与上表实验室数据不是同一口径。没有修改正式站，无法据此宣称真实用户指标已经下降；正式发布后仍需重新收集真实访问数据。

原始指标与测试配置见同目录 `staging-metrics-20261203.json`。完整本机审计报告暂存于 `/private/tmp/yz-performance-audit/reports/`。

复现命令（安装官方 Lighthouse 后）：

```sh
CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
npx lighthouse https://staging.learnyzenglish.com/ \
  --chrome-flags='--headless=new --no-first-run --no-default-browser-check' \
  --only-categories=performance --output=json --output-path=report.json \
  --max-wait-for-load=45000 --quiet --no-enable-error-reporting
```

## 布局回归

- Chrome 手机 393×852：牙科九张封面均为 306.539×172.422（16:9），横滑可到第九集。
- 桌面 1280×900：四列封面均为 267×150.188（16:9）。
- `git diff --check` 通过；`npm run deploy:staging` 构建和同步成功，最终资源为 `index-wa8O_dFr.js` / `index-DndMbJtr.css`。
- 未部署正式站，未操作 CDN、DNS、函数、支付或 Stripe。

## CDN 配置方案

另见 `CDN-PROPOSAL-20261203.md`。站主确认未备案，当前仅规划不包含中国内地的加速区域；开通与 DNS 操作等待确认。
