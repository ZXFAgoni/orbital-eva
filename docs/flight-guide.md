[中文首页](../README.md) · [English](../README.en.md)

# 飞行指南 / Flight guide

从标题页按回车开始。默认轻松驾驶会在松手后减速，切换到「实验室 → 飞行 → 驾驶方式 → 惯性驾驶」后才会持续漂移。

Press Enter on the title screen. Assisted flight slows you down when you release the keys. To coast, select 实验室 (Lab) → 飞行 (Flight) → 驾驶方式 (Driving mode) → 惯性驾驶 (Inertial).

## 第一次维修 / Your first repair

1. **靠近目标**　按 `F2` 选 02 直达维修板，或手动飞近四个金色模块。按 `N` 对准目标，用空格减速。<br>
   **Approach** · Pick chapter 02 from `F2` or fly toward the four gold modules. Press `N` to face the target and Space to brake.
2. **更换模块**　绿色边框出现后按 `E`，绿灯亮起再换下一块。也可以按住 `C` 连续操作。<br>
   **Replace** · When the outline turns green, press `E` and wait for a green light. Repeat for each module, or hold `C` to work continuously.
3. **观察撞击**　第四块换完后先有预警。撞击时按 `B` 放慢时间，用 `5` 环绕观察，`J` 开始或结束回溯。<br>
   **Inspect the impact** · A warning follows the fourth module. Press `B` to slow time, `5` to orbit the scene and `J` to toggle rewind.
4. **返回气闸**　安全绳脱离后先制动，按 `N` 朝向返回点，靠近气闸时按 `E` 锁定。<br>
   **Return** · Brake after the tether releases. Press `N` to face the return marker and `E` to secure the suit at the airlock.

## 自由探索 / Free flight

按 `U` 离站。在「航行设置」中将起始高度设为 **850 km**，点击「应用」，再按 `O` 巡航。靠近站体时，碰撞保护可能中断巡航。再次按 `U` 可返回 400 km 的近站任务。

Press `U`, expand 航行设置 (Flight settings), set 起始高度 (Starting altitude) to **850 km**, click 应用 (Apply) and press `O` for orbital cruise. Collision protection can interrupt cruise close to the station. Press `U` again to return to the EVA at 400 km.

## 操作 / Controls

| 输入 · Input | 功能 | Action |
| --- | --- | --- |
| `W A S D` · `R F` | 前后左右、升降 | Move relative to the suit, ascend or descend |
| `Shift` · `Space` | 加速、制动 | Boost or brake |
| 左拖 · 右拖 | 跟拍时环视、转身 | In chase view, drag left to look around or right to steer |
| `1` · `2` · `3` · `4` · `5` | 电影、跟拍、头盔、面罩、导演 | Cinematic, chase, helmet, visor and director cameras |
| `V` · `L` | 切换头盔与跟拍、头灯 | Toggle helmet/chase or headlights |
| `T` · `O` | 自由探索时定高、巡航 | Hold altitude for manual flight or enable cruise |
| `K` · `P` · `X` | 触发风暴、暂停、恢复初始场景 | Trigger a storm, pause or reset the scene |
| `H` · `Tab` · `Esc` | 帮助、纯净视图、关闭面板 | Help, hide the interface or dismiss a panel |

**排障 / Troubleshooting**　直接打开 `index.html` 会受浏览器文件访问限制。使用 `npm start`。卡顿时可在实验室降低画质或减少云采样步数。

Use `npm start` to serve the files over HTTP. If frame rates are low, reduce the quality preset or cloud sample count in the Lab.
