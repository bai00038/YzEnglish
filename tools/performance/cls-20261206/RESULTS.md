# CLS 专项 staging 回执

仅发布前端静态包到 yz-english-site-staging，包内 API 为 https://api-staging.learnyzenglish.com。正式站、函数、支付、Stripe、TEST_MODE、会员与内容数据未改。源码只增加共用 AsyncPageSkeleton / async-page.css，并接入 SceneDetailPage、KitPage 的加载壳。

## 定位证据

先阅读 Clarity URL performance 与拍牙片录像首段 Page visit（CLS 1.7），再用 Lighthouse 定位 DOM。场景根容器由 512px 窄加载框变成整页，页脚初始出现在首屏再被推走；锦囊库单行加载提示也令页脚提前进入首屏。详见工单追加、before.json、scene-before-shift-trace.json。没有将当前不能复现的首页/explore 历史高值冒充已定位原因。

## 同口径桌面 Lighthouse 冷启动单次诊断

| 页面 | 修前 CLS | 修后 CLS | 修前模拟 LCP | 修后模拟 LCP |
| --- | ---: | ---: | ---: | ---: |
| 拍牙片 | 0.845158 | 0.000193 | 4.996s | 4.790s |
| 锦囊库 | 0.246476 | 0.000004 | 4.090s | 3.922s |

首页、explore 修前各一次 CLS 均为 0，因此未改已有 16:9 封面占位、首页骨架、swap/preload。首页 LCP 2.925s、explore 4.877s。本次没有修改这些页面，未重复全站审计来节省成本。桌面修后两页同时审计，LCP 数字仅作诊断记录，不宣称小幅差异为性能收益。

手机 Lighthouse 模拟补测拍牙片：CLS 0.000077、模拟 LCP 11.200s。没有同口径手机修前基线，不宣称 LCP 改善；这不是实际 iPhone 或 Clarity 的现场数字。LCP 元素为 cover-poster.webp，资源发现仍需脚本和场景数据，加载延迟未在本次修复，LCP ≤2.5s 尚未达成。详见 after.json。未因未达 LCP 而修改接口、拆包或扩大范围。

## 验收与限制

构建成功，staging 发布完成；现有 7 项礼遇/计数测试通过；验包确认 api-staging 存在、正式 API 不存在。Chrome 桌面目视首页、牙科合集、场景页；390×844 手机视口检查场景与锦囊卡片均正常，无横向溢出，视口已恢复。浏览器复用现有会员状态，Lighthouse 使用独立匿名冷启动。

iPhone Safari 真机尚待用户验收，手机视口不冒充真机。Clarity 的正式两天观察也尚未开始：本次只上 staging，没有新的正式用户 CLS/LCP 或 59/100 分数结论。用户验收授权后才可正式发布，之后按工单观察两天。

证据：before.json、after.json、package-check.json、regression-tests.txt。原始 Lighthouse 大报告/trace 留在 /private/tmp/yz-cls-*，仓库仅留精简归因，避免提交大文件和会话隐私。
