# 2026-12-07 正式上线交接

## 当前状态

用户已明确授权正式持续开放购买，不再采用五分钟测试截止。

- 正式网站：https://learnyzenglish.com/
- 正式 API：https://api.learnyzenglish.com/
- 前台 `VITE_PURCHASES_OPEN=true`、`VITE_TEST_MODE=false`。
- 后台 `PAYMENTS_ENVIRONMENT=production`、`PAYMENTS_CHECKOUT_ENABLED=true`；不要设置 `PAYMENTS_CHECKOUT_CLOSES_AT`。
- 前后台实际配置均保存在各自被 Git 忽略的 `.env.production.local` 中。不得把密钥、编辑器交换文件或部署包提交到 Git。
- 正式付款目录 `_private/payments-production`，仅正式函数角色获得此目录 GetObject/PutObject 权限。已通过真实订单保存和发码验证。
- Checkout 隐藏 Link：`wallet_options.link.display=never`；银行卡、支付宝等继续由 Stripe 动态提供。

## 套餐与首发活动

- 年卡：149 CNY；正式价格 `price_1Uk7POEzlVQYgeFEFl8WTZqA`。
- 双年卡：249 CNY；正式价格 `price_1Uk7QGEzlVQYgeFEUzZwzWxX`。
- 一次性付款，不自动续费；网站负责按会员期限发码。
- 优惠码 `YZ20`：两个套餐减20 CNY，优惠后129 / 229 CNY。
- 活动开始：2026-12-07 00:00；截止：2026-12-10 23:59；时区 America/Toronto。
- 截止对应北京时间2026-12-11 12:59；活动结束后购买仍开放，恢复原价。
- 前台活动启用 `VITE_SUPPORTER_OFFER_ENABLED=true`，ID `first-supporters-20261207`，起止值分别为 `2026-12-07T00:00:00-05:00` / `2026-12-10T23:59:00-05:00`。
- `VITE_SUPPORTER_OFFER_SHOW_MEMBERS=true`；手机活动条保持两行，关闭按钮悬浮右上角，重复的“立即开通”隐藏。

## 已完成验证

- 用户真实付款成功：年卡实付129 CNY，优惠生效。
- 订单落盘、自动发码一次、邮件状态 sent；用户反馈测试成功。
- 正式持续开放后 API 创建 Checkout 返回200，live=true、CNY14900、Link display=never、促销码入口启用。验证用未付款会话已作废。
- 锦囊卡片上下切换按钮修复：活动条显示时仍完整可见；电脑1280×720、手机390×844及390×667检查通过；正式“日常寒暄”页来回切换通过。
- 用户取消新增刷新按钮，已撤回源代码并恢复正式页面。
- 不使用历史临时目录中的关闭脚本或旧关闭配置覆盖当前正式状态。

## 尚未覆盖

真实付款、自动发码和邮件已验证；这轮没有逐项重新验收全部学习功能和所有真实 iPhone 行为。已有会员数据不得因更新而清除。
