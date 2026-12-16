// 生活图鉴只在本地开发和 staging 出现，正式站不带。
// `npm run build`（mode=production）里 SHOW_ATLAS 为 false，
// 图鉴路由、导航入口和 AtlasPage 懒加载分支会被构建摇掉；
// `npm run build:staging`（mode=staging）和 `npm run dev` 正常显示。
export const SHOW_ATLAS = import.meta.env.MODE !== "production";

// 英文版 2026-12-16 正式上线（她批准）：SHOW_ENGLISH 恒 true，正式站 /en 路由注册。
// 语言切换仍关（SHOW_LANGUAGE_SWITCH=false，防比价），英文版靠 /en 直达引流。
export const SHOW_ENGLISH = true;

// 语言切换按钮先关（2026-12-16 她定）：中英文 nav 都不显示 EN/中文切换，防外国用户比价人民币。
// /en 路由保留直达；将来需要时改 true 即可恢复，切换代码（languageSwitchPath 等）保留不动。
export const SHOW_LANGUAGE_SWITCH = false;
