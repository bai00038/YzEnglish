# 《海外生活锦囊》第一册音频页

2026-12-01：先使用 `npm run deploy:staging` 发布至 https://staging.learnyzenglish.com/listen ，后经用户明确授权，以独立入口发布至 https://learnyzenglish.com/listen 。正式发布范围、构建命令及校验结果见 `LISTEN-PRODUCTION.md`；未覆盖正式首页或部署后端。

## 当前实现

- 独立手机宽列，最大 430px；无站点顶部导航、底部 nav、页脚或站内入口。
- `/listen` 从顶部打开；`/listen?ep=N` 按书目编号定位并高亮第 N 集，待用户点击才播放。非法或超出 1–50 的参数回到顶部及第 1 集待播。
- 六部分、50 集精确映射；标题与时长从运行时 manifest 获取，不显示 sceneId。
- 按编号包含匹配或中英文标题筛选。搜索不改变播放顺序。
- 单个原生 audio；复用会员校验与签名 API。全部集数均须会员，未开通点击弹原解锁窗且不出声。
- 按书目跨部连播、第 50 集结束停止、本集循环、0.8/1.0/1.2 倍速、拖动进度。
- 循环使用共享 LoopToggle 图标，默认白色 40% 不透明度，开启为青柠色；循环及倍速均为固定宽度胶囊。
- 标题「听」为 36px 宋体、180 度深绿至青柠渐变；副标题为「《海外生活锦囊》第一册同步音频」。
- 右上角唱片为 44px，logo 为 32px，顶部与右侧留白一致；播放旋转，暂停保持当前位置。暂停竖线缩短、加粗；加载环固定居中旋转。
- 设置 Media Session 当前集标题、YZ English、第一册名称与圆形 logo；提供上一集／下一集 handler。页面离开时释放音频与 Media Session。
- 本页不挂载场景 split-player；`engine.ts` 无修改。

## 已验证

- `node --test tools/player/book-listen.test.mjs tools/player/engine.test.mjs`：40/40 通过（音频页 17 项，原场景播放器 23 项）。
- staging 构建及 `git diff --check` 通过。
- Chrome 手机尺寸 390×844：编号及标题搜索、未开通弹窗。未开通时 audio 无 src、paused=true、currentTime=0。
- staging 已有会员 Chrome 实播：第 10→11 集跨部续播、循环重播、三档倍速、第 50 集结束停止；搜索不改变续播顺序。
- staging `?ep=38` 与 `?ep=50` 定位、高亮、无声待播通过；第 38 集点击后实播通过。
- 桌面内容宽度 430px；页面 nav/footer 数量为 0，仅一个 audio。
- 唱片播放时 animation-play-state=running，暂停后为 paused 并保留旋转角度。
- logo 匿名、不带 Referer 请求返回 200，Content-Type 为 image/png。

## 未解决：iPhone Safari 锁屏元数据

用户报告 iPhone Safari（自报 iOS 26.6.2）有完整锁屏播放卡片，但标题和封面为空；普通标签页也复现。

此前用户在无痕模式复测；WebKit 的 ephemeral session 确有清空 metadata 的策略，但普通页仍失败，因此不能把无痕当作本次根因。不要把桌面测试或设置 metadata 的单元测试当作 iPhone 真机通过。

下一步：用 https://staging.learnyzenglish.com/listen?ep=50&debug=media 播放、锁屏约 10 秒、返回并复制诊断。检查 Safari 实际收到的 metadata／API 状态，等待手机现场诊断后再定修复。

诊断仅在 `debug=media` 时显示，不记录音频签名 URL、cookie 或会员信息，不向服务端上传。普通页面不显示诊断区。

参考：https://github.com/WebKit/WebKit/blob/main/Source/WebCore/html/MediaElementSession.cpp ，https://github.com/WebKit/WebKit/blob/main/Source/WTF/Scripts/Preferences/UnifiedWebPreferences.yaml 。

## 仍需真机验收

- iPhone Safari／Chrome：锁屏标题、logo、继续播放及切回页面；搜索、点播、连播、循环、倍速与未开通拦截。
- 安卓：锁屏继续播放、上一集／下一集。
