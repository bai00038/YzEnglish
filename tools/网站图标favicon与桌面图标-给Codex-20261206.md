# 网站图标工单：修搜索结果图标「边框」＋ 补齐桌面图标（添加到主屏幕）

## 背景（为什么改）

现行 favicon 是 `/yz-english-logo.png`（652×664、**透明底**的圆标）。Google 搜索结果会把 favicon 装进一个浅色圆形框：透明底的圆标缩在框里，圆标外圈到框边之间那一圈，就是用户看到的「边框」。修法＝换成**白底方形图标**（圆标居中、占画面约 94%，和 Chrome 桌面图标同样的呈现方式）：白底与 Google 的浅色圆框融为一体，边框感消失。同理，iOS「添加到主屏幕」也需要不透明的方形图，顺带一次补齐全套图标与 manifest，让用户能把网站当 App 装到桌面。

## 素材（已备好，不要改图）

本工单同目录 `网站图标-20261206/` 内 9 个文件，由她本人定版的 `logo-无边框.svg` 矢量圆标渲染：白底、圆标居中；比例已定版——桌面图标（apple-touch-icon、icon-192、icon-512）圆标占 86%，favicon 系列占 94%（小尺寸要占满才醒目），maskable 版占约 78% 留安全区。文件已按此生成，不要再改图或调整比例：
favicon.ico、favicon-48.png、favicon-96.png、favicon-144.png、favicon-192.png、apple-touch-icon.png（180）、icon-192.png、icon-512.png、icon-512-maskable.png。

## 要做的

1. 9 个图标文件放进 `public/`。
2. 新建 `public/site.webmanifest`：
   - name / short_name：`YZ English`
   - display：`standalone`
   - theme_color：`#1A4A35`；background_color：`#FFFFFF`
   - icons：icon-192（purpose any）、icon-512（any）、icon-512-maskable（maskable）
3. `index.html` 头部：把现有单行 `rel="icon"` 换成全套——favicon.ico + 48/96/144/192 四个 png 尺寸各一行（带 sizes 属性）、`apple-touch-icon`（180）、`<link rel="manifest" href="/site.webmanifest">`、`<meta name="theme-color" content="#1A4A35">`、`<meta name="apple-mobile-web-app-title" content="YZ English">`、`mobile-web-app-capable` 与 `apple-mobile-web-app-capable` 均为 yes。
4. `/yz-english-logo.png` 本体不要动、不要删（站内页头还在用），只是不再被 favicon 引用。

## 环境

- **只上 staging**：`npm run build:staging` 后同步 staging。正式站并入开卖批次，未经她亲口说「正式上线」不要动正式。

## 验收（staging，逐条过）

- 9 个图标路径与 /site.webmanifest 在 staging 域名下全部 200；
- 首页 head 含上述全部标签，旧的单行 icon 引用已移除；
- 桌面浏览器打开 staging，标签页图标为白底圆标、无透明边；
- iPhone Safari 打开 staging → 分享 →「添加到主屏幕」：图标白底、无黑边，名称为 YZ English，点开为全屏（无浏览器框）；
- Android Chrome 打开 staging 出现「安装应用 / 添加到主屏幕」，图标正常。

## 注意

- Google 搜索结果里的图标**不会立刻变**：要等 Google 重新抓取 favicon（数天至数周），这是平台节奏，不是部署失败。浏览器标签页与桌面图标会先变。
- 本单只动静态文件与 head，不动任何业务代码与接口。
