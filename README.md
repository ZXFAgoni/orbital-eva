<p align="center"><strong>简体中文</strong>　·　<a href="README.en.md">English</a></p>

![Orbital EVA — 距地面 400 公里的舱外行走](docs/images/orbital-eva.webp)

<p align="center"><b>近地轨道微重力漫游与真实感太空物理渲染</b></p>
<p align="center"><a href="#启动">启动</a>　 ·　 <a href="docs/flight-guide.md">飞行指南</a>　 ·　 <a href="docs/graphics.zh-CN.md">图形学原理</a>　 ·　 <a href="docs/engineering.md">架构与性能</a>　 ·　 <a href="ASSETS.md">素材来源</a></p>

在空间站外换完第四块电源模块，先别急着返航。一枚碎片即将撞上太阳能翼板。你可以把时间放慢到 **0.08 倍**，绕到翼板背面看它怎样破碎，再倒回撞击前，从头盔里看第二遍。

也可以直接离站。在地球上空保持高度，沿着晨昏线飞一段。

## 启动

使用 **Node.js 18+** 和支持 **WebGL 2** 的桌面浏览器，建议开启硬件加速。模型、纹理和运行库随仓库提供，无需安装 npm 依赖。

```sh
git clone https://github.com/ZXFAgoni/orbital-eva.git
cd orbital-eva
npm start
```

打开 [127.0.0.1:4173](http://127.0.0.1:4173/)。Windows 用户也可以解压项目后双击 **启动演示.cmd**。浏览器需要通过本地 HTTP 服务读取模块和纹理，下载完成后可断网运行。

**第一次体验**　按空格跳过片头，回车进入。按 `F2` 可直接选择任一章节。游戏界面为中文。

| 想看什么 | 怎么进入 |
| --- | --- |
| 维修和撞击 | `F2` → 02 舱外维修。按 `E` 逐块更换，第四盏绿灯亮起后留意预警 |
| 从不同角度看碎片 | `F2` → 03 碎片来袭。点继续，按 `5` 环绕、`J` 回溯，再按 `J` 恢复 |
| 面罩里的极光 | `F2` → 04 极地夜航。按 `4` 切到面罩特写，按 `2` 看周围环境 |
| 绕地球飞行 | 按 `U` 打开自由探索，在「航行设置」将起始高度设为 850 km 并应用，再按 `O` 巡航 |

## 从日出到极夜

| ![太阳越过地球边缘，夜侧城市灯光仍然可见](docs/images/sunrise.webp) | ![宇航员飞过绿紫色的极光带](docs/images/aurora.webp) |
| :--- | :--- |
| **轨道日出**　斜射的阳光穿过更长的大气路径，地平线泛起暖色。 | **极地夜航**　沿视线累积高空发光体积，形成有纵深的极光帷幕。 |
| ![镀金面罩反射极光和空间站灯光](docs/images/visor.webp) | ![撞击后翼板解体，残片和火花飞散](docs/images/impact.webp) |
| **动态反射**　在头盔位置捕捉六个方向的环境光，随视角更新面罩反射。 | **碎片风暴**　64 块翼板残片各自翻滚，火花和气体由 GPU 按事件时间求值。 |

## 同一片云，三种视图

打开 `F2` → **05 画面背后的算法**。对照下方三张同机位实拍，找一条明亮的云带。中图颜色越暖，光学厚度越大，右图相应位置越暗，表示能穿过云层的光越少。

| 最终画面 | 光学厚度 τ | 透射率 T = exp(−τ) |
| :---: | :---: | :---: |
| ![地球彩色渲染](docs/images/earth.webp) | ![蓝色到黄色的光学厚度分布](docs/images/depth.webp) | ![黑白透射率图](docs/images/transmission.webp) |

同一面板还能显示肩、肘、腕的骨架和抓握目标，以及安全绳每一段的张力。想沿着画面找代码，可以从 [地球着色器](src/shaders/earth.js)、[双骨 IK](src/scene/arm-ik.js) 或 [XPBD 安全绳](src/physics/eva.js) 开始。

## 实现与取舍

- **尺度**　航天服约两米高，地球半径 6,371 公里。近处运动以米计算，地球着色器以公里求交，手臂蒙皮使用局部坐标。
- **时间**　以 120 Hz 更新近站物理，环形缓冲保留最近约 15 秒的状态。回溯后继续驾驶会从当前位置重新演算。
- **性能**　在 RTX 4060 Laptop、1600 × 900 的一次实时风暴测试中，24 步体积云平均为 121 FPS。[测试条件与对照数据](docs/engineering.md#benchmark)
- **边界**　近站飞行采用局部微重力近似。巡航用于观察地表，云系使用历史卫星影像。安全绳尚未模拟绕过舱体的接触，手套也没有逐指碰撞。

```sh
npm test
npm run build
node scripts/check-offline.mjs --dist
```

## 项目与素材

**山东大学 · 计算机科学与技术学院 · 计算机图形学**<br>
主题为「太空场景渲染与仿真」，课程作品原题为《妈妈，我要当太空人——近地轨道微重力漫游与真实感太空物理渲染》。

空间站和航天服基于 NASA 的 ISS B 与 EMU 模型。地球影像、作者署名和处理记录见 [ASSETS.md](ASSETS.md)。第三方许可分别见 [Three.js](vendor/THREE-LICENSE.txt) 和 [Draco](vendor/DRACO-LICENSE.txt)。
