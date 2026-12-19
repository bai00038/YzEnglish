# 生活图鉴独立发布（staging）

前端在进入图鉴时读取同域 /atlas-content/v1/manifest.json。搜索索引随目录加载，选择后才请求对应版本的 data.json 和媒体。重新进入页面或刷新可看到最新目录。图鉴操作使用现有 ossutil 配置，目标固定为 yz-english-site-staging。不要在资源包中放密钥。

## 新增或更新

每个目录放一个 data.json、cover.jpg、图片和音视频。可以复制 public-staging/atlas-demo/TJ-02-001 参考全景格式。新场景将文件引用改为相对本目录的路径，如 audio/pan.mp3。文件名使用英文字母、数字、连字符或下划线。将 category 和中文 subtitle 直接写入 data.json。示例为最小平面图鉴。

~~~json
{
  "slug":"TJ-03-001", "code":"TJ-03-001", "title":"餐厅图鉴",
  "category":"家居空间", "subtitle":"认识餐桌上的物品", "keywords":["餐具"],
  "cover_url":"cover.jpg",
  "slides":[{"id":"table","image_url":"table.jpg","aspect_ratio":"4 / 3",
    "hotspots":[{"id":"plate","top":50,"left":55,"word":"plate","meaning_zh":"盘子",
      "example":"Take a plate.","example_zh":"拿一个盘子。",
      "audio_url":"audio/plate.mp3","example_audio_url":"audio/plate-example.mp3"}]}]
}
~~~

平面坐标用百分比。全景增加 pano_url、pano_projection（equirectangular）、pano_hotspots（用 yaw 和 pitch 角度替换 left 和 top），可加 pano_initial_view、pano_preview_url、pano_upscaled_url。多图按 slides 数组顺序显示。数据类型见 src/data/atlas.ts。

在项目根目录执行，替换目录路径。带参数的命令只操作图鉴，不构建或部署网页。

~~~sh
npm run deploy:staging -- --atlas-check /absolute/path/TJ-03-001
npm run deploy:staging -- --atlas-publish /absolute/path/TJ-03-001
~~~

同 slug 更新原图鉴并保留顺序，新 slug 追加。保留稳定 slug，避免重复消耗试用名额。一次只运行一个发布任务。先上传带内容哈希的目录，再写入历史快照并切换入口。记录输出的旧版本号以便回退。下架只更新目录，恢复会回退整个目录。

~~~sh
npm run deploy:staging -- --atlas-hide TJ-03-001
npm run deploy:staging -- --atlas-restore <旧版本号>
~~~

仅空桶初始化时使用 --atlas-init。常规 npm run deploy:staging 只发布网页，不覆盖独立目录。开发和本机预览使用 public-staging/atlas-demo 生成临时内容，改动后重启。Node 24 可执行 node --test tools/atlas/content.test.mjs。

## 试用边界

非会员首次自行选择，画面可用后将 slug 写入当前浏览器本地存储。最多六个不同图鉴，重复进入、切图、热点、搜索不额外计数。第七本调用原会员兑换弹窗。会员不扣名额。换设备、换浏览器或清除存储会重置。staging 使用公开 OSS 对象，页面限制不保护直链。正式资源若需强制鉴权，应使用服务端访客记录、私有桶与短时签名，并移除旧公开副本。
