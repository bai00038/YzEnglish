# 台词标记定版 staging 验收（2026-12-12）

本记录以用户最新定版规则为准。仅运行 npm run deploy:staging，目标 oss://yz-english-site-staging/。未部署正式前端、API 或函数；未写入 catalogue 或媒体；本轮未提交 Git。

## 当前规则

1. 仅 chunks＋words：词伙要求该 sceneId 已登记在 entry.occurrences 中，再在该集当前句按实际文本匹配；单词跨集全局匹配，包含复数与既有词形变形。
2. expression 层整句和句式框架完全不参与台词标记。本集核心表达列表不作为台词标记来源，相关数据映射、组件参数及合成条目分支已删除。
3. 词伙占据完整范围，排除所有重叠单词候选，再解决其余单词之间的重叠。词伙点线、单词实线；平铺单按钮渲染，无嵌套。词伙外单词保持可点。
4. 浮卡读取原 catalogue 卡片身份、释义、发音和例句；分类显示词伙/单词。单词按当前 occurrence.sense 读取 senses；不存在或无效时回到 meaningZh，不生成新义项。
5. 保留贴词 Popover、空白关闭、精听与滚动状态；发音 interruptMedia:false，普通锦囊库音频行为不变。原文依 start/end 切片，white-space:pre-wrap 保留空格。
6. 知识点列表维持纯文本＋喇叭，文字不可点、无 popover。

## 数据

用户补充并上传 chunk-reusable-bags，SH-01-005 anchor_start=18.4。前端继续读取原公开 URL，未写死或从核心表达兜底。实读 counts：表达178、词伙272、单词552，共1002。

## 验收

- npm run kit:test：54 项全过，覆盖表达不标记、本集词伙登记范围、全局词形、词伙优先、局部边界与外部单词、多义项、原文空格、匿名免费集与音频状态。
- 真实数据检查：HC-06-001 的 a dull ache、bite down 词伙以及 linger/lingers 单词均正确；Morning! 返回空标记；SH-01-005 reusable bags 仅一个 chunk。
- staging 浏览器实际加载 /assets/index-JAVcECQ1.js。
- HC-06-001 使用现有 staging 会员会话验收，未修改会员：第6句 a dull ache 点线可打开词伙卡并成功发音，外侧 throbbing 实线；第8句 bite down 点线可打开词伙卡，外侧 hurts 实线；第11、12句 linger/lingers 均实线并打开同一个 linger 单词卡。四处 nested DOM 均为0。
- SH-01-005 匿名验收：第10句 Yes, please. Two reusable bags. 仅一个 reusable bags 点线按钮，打开完整词伙卡，内部单词不单独标记；知识点标记数量为0。
- ST-01-001 Morning! 标记数量0；FD-01-001 What size would you like? 标记为空。临时 Chrome 验收页已关闭。
- git diff --check 通过；构建包仅含 staging API，无正式 API。

最终资源：/assets/index-JAVcECQ1.js、/assets/index-BD0Vv533.css。等待用户验收及新的正式发布授权。
