# 单句播放边界修正 · staging · 2026-12-12

## 变更

范围播放的定时器和音频时钟边界检查统一提前 40ms 触发。极短范围提前量不超过时长的 25%。完成事件、逻辑句尾、进度和再次播放起点保持原语义；整集连续播放不使用此提前量。保留现有页面前后余量和相邻句约束，不改数据时间戳、不改音量。

## 验证

- `node --test tools/player/*.test.mjs`：57 项通过。
- 新增覆盖提前停止、逻辑句尾与事件、0.8/1/1.2 倍速、精听/听写、循环、卡顿时钟、主/低码率回退、整集播放与极短范围。
- `git diff --check` 通过。
- `npm run deploy:staging` 成功（包含 `build:staging`），仅 staging bucket。
- 浏览器确认 staging 加载 `/assets/index-CZOn_IfW.js`，样式 `/assets/index-BD0Vv533.css`。

Chrome UI 实播，均返回“播放当前句”，音频和视频均 paused，当前句保持：

| 集 | 句 | 停止后的逻辑音频时间 |
| --- | --- | --- |
| ST-01-001 | 第 6 句 Good, thanks. | 7.859999 |
| SH-01-005 | 第 4 句 No, I don’t. | 8.64 |
| FD-01-001 | 第 15 句 No, that's everything. | 26.58 |
| HC-06-001 | 第 13 句 Have you noticed any swelling, fever, or a bad taste in your mouth? | 31.02 |

表中是停止后 seek 到的逻辑句尾，不能用来推断实际可听停止瞬间。页面使用 dialogue 原有时间范围，可能与公开 timing.json 的卡片时间不同。单元测试验证实际 pause 调用在提前阈值触发。

## 待人工听感验收

尝试通过 Computer Use 录制系统音频，工具返回当前模型不支持音频输入，未生成录音。因此以上是实际 UI 播放与自动化边界验证，不能据此声称已复听确认不带下句或尾音完整。请在 staging 手机端试听目标句及上述短间隔样本，确认 thanks 尾音与断句。

正式站未部署。本次未提交 Git。
