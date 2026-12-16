// 生活图鉴只在本地开发和 staging 出现，正式站不带。
// `npm run build`（mode=production）里 SHOW_ATLAS 为 false，
// 图鉴路由、导航入口和 AtlasPage 懒加载分支会被构建摇掉；
// `npm run build:staging`（mode=staging）和 `npm run dev` 正常显示。
export const SHOW_ATLAS = import.meta.env.MODE !== "production";
