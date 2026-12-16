# 单句播放拖尾修正 · staging · 2026-12-13

## 范围

用户已否决 40ms 提前 pause。本次替换该实现，只部署 staging；正式桶、API、媒体及 timing 数据未修改。保留此前已正式发布的知识点词组点击发音。

- 精听与挖空听写共用 sentencePlaybackRange：停点为 min(当前台词原 end, 下一台词原 start - 0.15s)，最后一句使用原 end；保留原先最多 0.25s 的前余量及上一句约束，取消旧 0.05s 后余量。
- 矛盾时间范围不扩展到安全边界之后，不生成非正范围。
- 范围播放首次点击时建立持久 WebAudio media-element → gain → destination 图（音视频均设置 anonymous CORS）；按播放速度将末 80ms 媒体时间的线性淡出预调度到音频时钟，停点 gain=0。
- JS 定时器只收尾逻辑 pause/seek/完成状态。currentTime 精度落后时的轮询重试不会重新抬起已经调度的 gain。
- 暂停、缓冲、seek、倍速、循环、码率回退、恢复和销毁取消/重排自动化。句尾保持零增益直到下一次播放；整集恢复 gain=1。上下文恢复失败可再次点击重试。
- 不支持 WebAudio 的环境使用元素音量渐变与句尾静音兜底，保存并恢复元素原音量/静音状态；不修改系统音量。
- popover 原声使用独立音频路径，本次未修改 kit-audio。

## 回归与构建

- node --test tools/player/*.test.mjs：61 项通过。
- npm run kit:test：54 项通过，包含 popover 发音/例句保持主播放状态。
- git diff --check 通过。
- npm run deploy:staging（含 build:staging）成功；仅 oss://yz-english-site-staging/。
- 最终 JS /assets/index-BjFcyrCM.js；CSS /assets/index-Ls1rLu9s.css。浏览器确认加载最终 JS。

## 浏览器点播

Chrome 现有 staging 会话，未修改会员权限。五集均逐句点播并检查主音频/视频结束暂停、无媒体 error；每集初版检查相邻两句，最终包复查以下停点：

| 集 | 抽查句 | 停止后逻辑音频时间 |
| --- | --- | --- |
| SH-01-005 | 第4句 No, I don’t. | 8.51 |
| ST-01-001 | 第6句 Good, thanks. | 7.80 |
| FD-01-001 | 第15句 No, that's everything. | 26.25 |
| HC-06-001 | 第13句 Have you noticed any swelling, fever, or a bad taste in your mouth? | 30.89 |
| CA-01-001 | 第1/2句 Hi, welcome to Bell... / Hi, my phone plan is expiring soon... | 2.10 / 6.24 |

注意：页面优先沿用 dialogue 原生时间，其数字可能不同于另一个 timing.json 卡片文件；本次未逐集修时间。表中是 seek 后逻辑停点，不是录音测量。

- SH 听写第1句挖空输入存在，单句播放结束在2.94，保持当前练习。
- SH 第3句 loyalty card popover 可打开，SH-01-009 其他集原声例句按钮进入“停止例句原声”状态，无加载错误；主播放器仍暂停于7.53，未跳集或改进度。
- 关闭浮卡后整集播放从7.78推进至12.56并跨句，继续到第10句；暂停正常，未被旧单句范围再次停止。
- 日志未见 CORS/MediaElementAudioSourceNode 媒体错误（有浏览器扩展警告）。临时页已关闭。

## 尚待用户听感验收

当前模型/Computer Use 不支持音频输入，无法录音复听。本记录只声明功能点播、状态和自动化验证，不能宣称听过并确认全部尾音完整。五集的“不带下一句开头、本句尾音不被切”须由用户在 staging 手机端试听后确认；不据此发布正式。

未提交 Git。


## 后续修正：end 前移100ms

用户否决 v2 听感后，停点改为 min(本句 end - 0.10, 下一句 start - 0.15)；最后一句同样减100ms，末80ms淡出不变。没有修改 WebAudio 引擎或任何集的 timing 文件。

- 单元测试以用户提供的 Good, thanks. 7.66/7.95 数据断言停点7.56，并以 This is me. 16.66/16.99 断言16.56；均用浮点容差。播放器61项通过，diff检查通过。
- build:staging / deploy:staging 成功，仅 staging；新JS /assets/index-vdOvP3Ap.js，CSS仍 /assets/index-Ls1rLu9s.css。
- 浏览器实播ST第6、10句均暂停、无媒体error。逻辑停点分别7.71、16.61。
- 重要差异：详情页当前用于范围播放的原end分别7.81、16.71，与公开 timing.json/用户引用的7.66、16.66并不相同。这次仅按现有页面end实施公式，并未修改时间数据或切换数据来源；已向用户明确说明，因此不声称页面已停在7.56/16.56，更不声称听感验收通过。
- 工具无法复听，待用户手机验收。未部署正式，未提交Git。
