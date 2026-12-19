# Codex 工单：生活图鉴 360 沉浸漫游（2026-12-18 修订版，取代平移版）

## 目标

给《生活英语图鉴》新增「沉浸漫游」模式：**360 全景 3D 漫游**——用户像站在房间中间，拖动旋转视角（上下左右转头）、缩放拉近，点物件热点弹出单词并播音，底部固定位置展示例句；文字开关关掉后只听声音（盲听）。

试点集：**TJ-02-001 厨房**，全景图已更新为高密度版（30 个可点物件）：`pano.jpg` 高清档 2816×1408 / 约 431KB + `pano-preview.jpg` 预览档 1408×704 / 约 96KB，严格 2:1 equirectangular。源图仍是 2816 宽（Gemini 当前输出上限），清晰度天花板在此；将来拿到 4096×2048 源图只换 pano.jpg 一档，代码不动。验收通过后再推广（每集补一张全景图 + yaw/pitch 热点，同一组件数据驱动）。

## 铁律（不可违反）

1. **图鉴只上 staging，绝不进正式包。** 现有隔离原样保留：`SHOW_ATLAS = import.meta.env.MODE !== "production"`、AtlasPage 懒加载与条件路由/导航、`vite.config.ts` stagingAtlasDemo 插件 `apply: mode !== 'production'`；数据只在 `public-staging/atlas-demo/`，不得复制到 `public/`。全景查看器库也必须在懒加载分支内，不得进正式 bundle。
2. 数据增量已备好，不要改语义：`data.json` 的 `slides[0].pano_url` + `pano_preview_url` + `pano_projection: "equirectangular"` + **`pano_hotspots`（漫游专用 30 个热点，含 yaw/pitch/word/音标/中文/例句/note/双音频）**。原 `hotspots`（10 个，top/left）只给原详情页，不要把 30 个塞进原详情页胶囊。漫游模式优先读 `pano_hotspots`，无则回退 `hotspots` 的 yaw/pitch。`src/data/atlas.ts` 类型补可选字段 `pano_url?`、`pano_preview_url?`、`pano_projection?`、`pano_hotspots?`、hotspot `yaw?/pitch?`。
3. 不动现有图鉴详情页默认形态：详情页加「沉浸漫游」按钮进入全屏漫游层，原左右分栏页保持可用、可返回。仅当该集有 `pano_url` 时显示按钮（无全景的集不显示）。
4. 只部署 staging；git 先 `git pull --rebase`，只提交本工单相关文件，不碰他人未提交改动（工作区可能有他人 WIP，不要一并提交、不要 stash 别人的文件，有冲突停下来报告）。

## yaw/pitch 约定（重要）

- `yaw`：水平角，度，范围 -180..180，**0 = 全景图水平中心**，向右为正。换算：`yaw = (x% - 50) × 3.6`。
- `pitch`：垂直角，度，**0 = 全景图垂直中心（地平线）**，向上为正。换算：`pitch = (50 - y%) × 1.8`。
- 厨房 **30 个 pano_hotspots** 已按新全景图视觉定位标好并叠加图验证（原 10：counter/sink/faucet/stove/oven/fridge/dishwasher/microwave/cabinet/island；新增 20：trash can/recycling bin/pantry/cutting board/drawer/sliding door/blender/dish rack/stand mixer/knife block/utensils/pot/frying pan/range hood/toaster/kettle/coffee maker/fruit bowl/window/dish towel，新增词双音频已生成）。数值以 data.json 为准。
- 若所选库的角度约定不同（如 Pannellum 的 yaw 0 在图中心、pitch 向上为正，与上面一致；Three.js 自行换算球面坐标），在适配层转换，**不要改 data.json 里的数值**。初始视角对准 sink/island 一带（yaw 约 15、pitch 约 -12），厨房主体一进门可见。

## 技术选型（二选一，优先轻量）

- **首选 Pannellum**（专做 equirectangular 全景，体积小，hotSpot 原生支持 yaw/pitch、点击回调）：注意其 CSS/JS 只在漫游层懒加载。
- 或 **Three.js** 球体内壁贴图 + Raycaster/投影算热点屏幕位置：体积大，仅当 Pannellum 满足不了交互时用；同样必须懒加载、不得进正式包与首屏包。
- 不引入需要后端/账号的服务；全景图就是一张静态 jpg。

## 功能规格

### 入口与布局
- 详情页「沉浸漫游」按钮 → 全屏漫游层（`100dvh` 防移动端地址栏跳动）。
- 顶部左：返回 + 集名；顶部右：文字开关。底部固定例句条（不随视角移动）：选中词例句英文 + 中文 + 例句播放按钮；未选中显示「转一转，点一点房间里的物件」。

### 旋转漫游（核心）
- 单指/鼠标拖动旋转视角（yaw/pitch），带惯性阻尼；双指捏合 / 滚轮缩放（改 FOV，建议 40–90°，以手指/光标方向为中心感即可）；双击拉近/还原。
- pitch 钳制（如 -70..70）防翻转眩晕；yaw 360 无缝循环（全景图左右边缘已接缝）。
- 热点圆点钉在物件上随视角移动，视觉大小基本恒定，手机触控区 ≥40px；背向视角的热点不显示/不可点。选中高亮品牌绿，其余弱化但可见。
- 拖动与点击区分：位移超阈值（~6px）视为旋转，不触发热点点击。

### 点击弹出单词
- 点热点：弹出单词小卡（手机优先底部浮卡、例句条上方，不遮热点），含 word、音标、中文、note、单词播放按钮；同时自动播 `audio_url`。
- 例句条同步更新，不自动播例句（点喇叭播 `example_audio_url`）；快速连点停旧播新，音频不叠加。
- 点空白/关闭钮收卡，例句条保留最后一句。

### 文字开关（盲听）
- 默认开；关掉后单词卡、例句条、集名文字全隐藏，只剩热点、返回、开关、播放反馈；点热点只播单词音，例句条位置只剩例句播放按钮。状态 localStorage 记住。

### 其他
- **两档加载（快+清）**：先加载 `pano_preview_url`（96KB）立即进漫游可旋转，再后台加载 `pano_url`（431KB）无缝替换纹理（保持当前 yaw/pitch/FOV 不跳）；高清失败保留预览可重试。不要等高清才显示。图片走浏览器/CDN 长缓存（文件名不变时注意 staging 缓存，必要时加版本参数）。将来 4096 源图同理：预览档不变、高清档替换，仍两档。
- 键盘：热点 button + aria-label/aria-pressed，Esc 退出；`prefers-reduced-motion` 关闭惯性/动画。
- 注意 AtlasPage 曾有 Hooks 顺序崩溃：不要在条件返回后加 Hook。

## 试点与推广

1. 第一阶段：只 TJ-02-001 有 pano_url，按钮自然只在厨房集出现，staging 验收（含热点逐个核对落在物件上；若个别热点偏差，报告词名与偏差方向，数据侧修正，不在代码里写死偏移）。
2. 验收通过后，其余集逐集补全景图与 yaw/pitch 后自动开放，代码不再改。
3. 两阶段只 staging；上正式等用户另行决定。

## 验收清单（staging，桌面 + 手机）

- [ ] 厨房集进漫游：360 旋转流畅无接缝，缩放/双击可用，初始视角对准水槽一带
- [ ] 30 个 pano_hotspots 逐个落在对应物件上（清单见上），密集区 toaster/kettle/coffee maker、pot/frying pan/stove、sink/faucet/dish towel 手机可分别点中，转到背面不误显；原详情页仍 10 词胶囊不变
- [ ] 两档加载：预览图秒开可转，高清后台替换不跳视角、不闪白
- [ ] 拖动不误触；轻点弹卡播单词音，底部例句条同步，例句喇叭播例句
- [ ] 文字关：无文字、只出声、例句按钮可盲听；刷新状态保留
- [ ] 返回/Esc 回详情页状态不丢；原详情页、胶囊、上一个/下一个、锦囊库↔图鉴无回归
- [ ] 正式包隔离复验：`npm run build` 后 bundle grep 无「生活图鉴」、无 `atlas-demo`、无 `api-staging`，dist 无 atlas-demo 目录（只验证不部署）
- [ ] `npm run deploy:staging` 后实测（部署由用户或经确认执行）

## 参考文件

- `src/app/pages/AtlasPage.tsx`、`src/styles/atlas.css`、`src/data/atlas.ts`、`src/config/features.ts`
- 数据：`public-staging/atlas-demo/TJ-02-001/data.json`（pano_url + yaw/pitch）、`pano.jpg`
- 热点样式、品牌绿、音频逻辑复用现有，不另起一套。

## 放大与切片实测（2026-12-18 晚追加；非 AI 超分）

- 实测：2816×1408 / 431KB → Lanczos 2x + 锐化 5632×2816，JPG q82 = 1.41MB、q75 = 1.18MB。裁切对比见 `docs/atlas-upscale-test/crop-compare.jpg`，5632 放大图见 `docs/atlas-upscale-test/pano-5632.jpg`：边缘更脆，但**没有新增真实细节**（本机无 Real-ESRGAN/torch；Gemini 生成式重绘会移动物件、破坏 30 热点坐标与左右接缝，不可用作超分）。**真正的 AI 超分尚未完成、仍待办**：需另装 Real-ESRGAN 或拿到 Gemini 原生更高分辨率源图；在此之前不要把 5632 版宣传为高清源。
- 切片可行且与源图无关：5632 equirect → cubemap 六面（面宽 1408）→ Pannellum multires 三级金字塔，tileResolution 512：L1 面352/6片/106KB，L2 面704/24片/356KB，L3 面1408/54片/802KB，全集 84 片共 1.26MB。首屏只下 L1 + 当前视角 L3 数片（约 200KB 量级），转头/缩放按需补片，长缓存。
- Pannellum 配置要点：`type:"multires"`, `multiRes:{basePath:"/atlas-demo/TJ-02-001/tiles", path:"/%l/%s%y_%x", fallbackPath:"/fallback/%s", extension:"jpg", tileResolution:512, maxLevel:3, cubeResolution:1408}`。切片须用 Pannellum 官方 generate.py（或等价工具）从 equirect 生成，保证面序 f/b/r/l/u/d 与接缝正确，不要手切 equirect 矩形块冒充 multires。
- 采用顺序：先按现两档（preview 96KB + pano 431KB）验收交互；清晰度仍不满意再上 multires 切片（数据侧出 tiles 目录，代码只换加载方式，热点 yaw/pitch 不变）。图鉴 staging 隔离铁律不变，tiles 只进 public-staging。

## 真 AI 超分实测（2026-12-19 00:02 EST 追加；Real-ESRGAN 2× 已完成）

- 方法：官方 `RealESRGAN_x2plus`（RRDBNet 23 blocks）ONNX 版（skillsafe-ai/realesrgan-x2plus，model.onnx SHA256 `7eb5e9eb…c331888` 与模型卡一致），ONNX Runtime CPU 分块推理：384px 块、24px 重叠羽化拼接，水平 wrap padding 保左右接缝、垂直 reflect；45 块共 639 秒（约 10.6 分钟/间，离线批处理可接受，非实时）。
- 结果：2816×1408 / 431KB → 5632×2816，JPG q82 = 1.22MB（Lanczos 版 q82 = 1.41MB），q75 = 1.10MB（Lanczos q75 = 1.18MB）。同画质档 ESRGAN 文件更小（噪声更少）。
- 画质对比（`docs/atlas-upscale-test/crop-compare-realesrgan.jpg`，原图/Lanczos/ESRGAN 三联裁切）：ESRGAN 版颗粒感明显更低、边缘更干净无锐化光晕、窗外树叶成团更清晰、瓷砖缝与把手更利落；Lanczos 版更「脆」但带噪点与光晕。接缝：左右边缘列 MAE 原图 8.35 / Lanczos 10.49 / ESRGAN 5.17，ESRGAN 接缝最平。热点坐标不变（纯像素放大，不移物件）。
- 产物：`docs/atlas-upscale-test/pano-realesrgan-5632.jpg`（q82 全景）、`crop-compare-realesrgan.jpg`（三联对比）。
- 建议（待用户定）：清晰度方案采用 Real-ESRGAN 2× 出 5632 源 → Pannellum multires 切片（规格见上节，84 片约 1.26MB 量级，ESRGAN 源切片预计略小）；每间离线跑约 11 分钟，数据侧出 tiles，代码只换加载方式。先按两档验收交互不变。
