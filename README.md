<p align="center"><strong>简体中文</strong>　·　<a href="README.en.md">English</a></p>

![Orbital EVA — 距地面 400 公里的舱外行走](docs/images/orbital-eva.webp)

<h1 align="center">Orbital EVA</h1>

<p align="center"><b>近地轨道微重力漫游与真实感太空物理渲染</b></p>

<p align="center">
  <img alt="Node.js 18+" src="https://img.shields.io/badge/Node.js-18%2B-3C873A?style=flat-square">
  <img alt="WebGL 2" src="https://img.shields.io/badge/WebGL-2-990000?style=flat-square">
  <img alt="Three.js 0.180.0" src="https://img.shields.io/badge/Three.js-0.180.0-000000?style=flat-square">
  <img alt="tests 109 passing" src="https://img.shields.io/badge/tests-109%20passing-2EA44F?style=flat-square">
</p>

<p align="center">
  <a href="#快速开始">快速开始</a>　·　<a href="#核心特性">核心特性</a>　·　<a href="docs/flight-guide.md">飞行指南</a>　·　<a href="docs/graphics.zh-CN.md">图形学原理</a>　·　<a href="docs/engineering.md">工程与性能</a>　·　<a href="ASSETS.md">素材来源</a>
</p>

**Orbital EVA** 是一个基于 Three.js 与 WebGL 2 的实时舱外活动（EVA）模拟与渲染项目。在距地面 400 km 的近地轨道上，你可以完成空间站电源模块更换、近距离观察碎片撞击太阳能翼板，并把时间放慢到 **0.08 倍**、倒回撞击之前，从任意机位重看整个过程。

也可以直接离站，在「自由探索」中沿着晨昏线巡航地球。

项目为山东大学《计算机图形学》课程作品：模型、纹理与运行库均随仓库离线提供，无需联网，也无需安装 npm 依赖。

## 核心特性

- **行星级渲染**：解析式光线—球体求交，让米级舱外场景与公里级地球共存；昼夜地表、城市灯光、Rayleigh / Mie 大气散射与海面 GGX 高光全部实时着色。
- **体积云与极光**：历史卫星云图约束大尺度分布，三维周期噪声补充细节，沿视线累积光学厚度；夜侧高纬极光以发光体积积分呈现。
- **NASA 模型与角色动画**：国际空间站（ISS B）与舱外航天服（EMU）模型来自 NASA；运行时绑定骨骼，双骨 IK 驱动手臂完成维修动作，GPU 蒙皮。
- **可回溯的物理**：120 Hz 固定步长模拟；环形缓冲保存最近 1,800 个状态（约 15 秒），支持暂停、0.08× 子弹时间与倒流。
- **碰撞、碎片与安全绳**：BVH 碰撞检测；预切的 64 块翼板碎片按事件时钟翻滚；33 节点、32 段的单边 XPBD 安全绳与 Catmull–Rom 管状网格。
- **完全离线**：NASA 模型（约 2.86 MiB）、地球遥感纹理、Draco 解码器与 Three.js 0.180.0 全部本地化，`npm start` 即可运行。

## 快速开始

**环境要求**：Node.js 18 或更高版本；支持 WebGL 2 的桌面浏览器（建议开启硬件加速）。

```sh
git clone https://github.com/ZXFAgoni/orbital-eva.git
cd orbital-eva
npm start
```

打开 [http://127.0.0.1:4173/](http://127.0.0.1:4173/)。Windows 用户也可直接双击 **启动演示.cmd**（复用已运行的服务并自动打开浏览器）；端口被占用时，可用环境变量 `PORT` 指定其他端口。页面加载完成后可断网运行。

**第一次体验**：按空格跳过片头，回车进入。按 `F2` 可直接选择任一章节（界面为中文）。

| 想看什么 | 怎么进入 |
| --- | --- |
| 维修与撞击 | `F2` → 02 舱外维修。按 `E` 逐块更换，第四盏绿灯亮起后留意预警 |
| 从不同角度看碎片 | `F2` → 03 碎片来袭。点继续，按 `5` 环绕、`J` 回溯，再按 `J` 恢复 |
| 面罩里的极光 | `F2` → 04 极地夜航。按 `4` 切到面罩特写，按 `2` 看周围环境 |
| 绕地球飞行 | 按 `U` 打开自由探索，在「航行设置」将起始高度设为 850 km 并应用，再按 `O` 巡航 |

完整操作、任务流程与排障见 [飞行指南](docs/flight-guide.md)。

## 画面预览

### 从日出到极夜

| ![太阳越过地球边缘，夜侧城市灯光仍然可见](docs/images/sunrise.webp) | ![宇航员飞过绿紫色的极光带](docs/images/aurora.webp) |
| :--- | :--- |
| **轨道日出**　斜射的阳光穿过更长的大气路径，地平线泛起暖色。 | **极地夜航**　沿视线累积高空发光体积，形成有纵深的极光帷幕。 |
| ![镀金面罩反射极光和空间站灯光](docs/images/visor.webp) | ![撞击后翼板解体，残片和火花飞散](docs/images/impact.webp) |
| **动态反射**　在头盔位置捕捉六个方向的环境光，随视角更新面罩反射。 | **碎片风暴**　64 块翼板残片各自翻滚，火花和气体由 GPU 按事件时间求值。 |

### 同一片云，三种视图

打开 `F2` → **05 画面背后的算法**，对照下面三张同机位截图找一条明亮云带：中图颜色越暖，光学厚度 τ 越大；右图相应位置越暗，表示能穿过云层的光越少。

| 最终画面 | 光学厚度 τ | 透射率 T = exp(−τ) |
| :---: | :---: | :---: |
| ![地球彩色渲染](docs/images/earth.webp) | ![蓝色到黄色的光学厚度分布](docs/images/depth.webp) | ![黑白透射率图](docs/images/transmission.webp) |

同一面板还能显示肩、肘、腕的骨架与抓握目标，以及安全绳每一段的张力。想从画面找代码，可以从 [地球着色器](src/shaders/earth.js)、[双骨 IK](src/scene/arm-ik.js) 或 [XPBD 安全绳](src/physics/eva.js) 开始。

## 技术架构

```text
orbital-eva/
├─ index.html            入口页面（import map 指向本地 Three.js）
├─ src/
│  ├─ main.js            主循环：固定步长物理 → 场景更新 → 相机、反射与后处理
│  ├─ shaders/           地球、面罩与镜头 GLSL
│  ├─ scene/             地球、体积云、模型、骨骼、阴影与粒子
│  ├─ physics/           EVA 飞行、碰撞、XPBD 安全绳与自由探索
│  ├─ director/          任务状态机、回溯历史、开场与演示
│  └─ ui/                界面外壳与布局样式
├─ scripts/              启动、构建、离线检查与 node:test 测试
├─ public/assets/        NASA 模型与地球遥感纹理（离线）
├─ vendor/               Three.js 0.180.0 与 Draco 解码器（离线）
├─ docs/                 图形学原理、工程说明、飞行指南与配图
├─ ASSETS.md             素材来源、处理记录与署名
└─ package.json
```

| 模块 | 职责 |
| --- | --- |
| [`src/main.js`](src/main.js) | 主循环：输入与任务状态驱动的固定步长模拟，随后更新模型、相机、反射与后处理 |
| [`src/shaders/earth.js`](src/shaders/earth.js) | 解析式地球求交、昼夜照明、大气散射与海面反射 |
| [`src/scene/cloud-noise.js`](src/scene/cloud-noise.js) | 卫星云图约束的三维密度场、体积云与极光 |
| [`src/shaders/visor.js`](src/shaders/visor.js) | 头盔立方体环境捕捉与金色菲涅尔反射 |
| [`src/scene/astronaut-arms.js`](src/scene/astronaut-arms.js) | 运行时骨骼、双骨 IK 与 GPU 蒙皮 |
| [`src/physics/eva.js`](src/physics/eva.js) | EVA 飞行、碰撞与 32 段单边 XPBD 安全绳 |
| [`src/director/history.js`](src/director/history.js) | 环形历史缓冲（1,800 个状态）与事件时钟驱动的可重复回放 |

完整的帧管线与数据流见 [工程说明](docs/engineering.md)。

## 性能

RTX 4060 Laptop GPU、1600 × 900 渲染缓冲、Windows Chrome（ANGLE D3D11）实测；每档预热 1 秒、采样 3 秒，记录包含呈现等待的浏览器动画帧间隔。

| 云采样步数 | 风暴 1× FPS | P95 (ms) | 慢动作 0.08× FPS | P95 (ms) |
| ---: | ---: | ---: | ---: | ---: |
| 12 | 166.72 | 11.00 | 179.66 | 5.80 |
| 24 | 121.21 | 16.70 | 130.33 | 16.70 |
| 48 | 80.22 | 27.70 | 83.87 | 24.20 |

测试条件、复测方法与画质预设说明见 [docs/engineering.md#benchmark](docs/engineering.md#benchmark)。

## 设计取舍与边界

- **尺度**：航天服约两米高，地球半径 6,371 km；近处运动以米计算，地球着色器以公里求交，手臂蒙皮使用局部坐标。
- **时间**：近站物理以 120 Hz 更新，环形缓冲保留约 15 秒的状态；回溯后继续驾驶会从当前位置重新演算。
- **边界**：近站飞行采用局部微重力近似；巡航用于观察地表，云系使用历史卫星影像；安全绳尚未模拟绕过舱体的接触，手套也没有逐指碰撞。

## 构建与验证

```sh
npm test                               # 运行全部 node:test 测试（109 项）
npm run build                          # 生成可离线分发的 dist/
node scripts/check-offline.mjs --dist  # 校验本地模块闭包、纹理与 GLB 校验和
node scripts/serve.mjs --dist          # 用静态服务预览 dist/
```

日常运行无需重新下载或处理素材；可选的地球纹理生成器与模型重建流程见 [工程说明](docs/engineering.md) 与 [ASSETS.md](ASSETS.md)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/graphics.zh-CN.md](docs/graphics.zh-CN.md) | 图形学原理：从坐标变换、大气散射到体积云、IK 与后处理 |
| [docs/flight-guide.md](docs/flight-guide.md) | 飞行指南：任务流程、全部按键与排障 |
| [docs/engineering.md](docs/engineering.md) | 工程说明：帧管线、性能实测、构建与验证 |
| [ASSETS.md](ASSETS.md) | 模型与影像的取材、处理记录和署名 |
| [README.en.md](README.en.md) | English README |

## 素材与致谢

**山东大学 · 计算机科学与技术学院 · 计算机图形学**<br>
课程主题：太空场景渲染与仿真；作品原题：《妈妈，我要当太空人——近地轨道微重力漫游与真实感太空物理渲染》。

- 空间站与航天服基于 NASA 的 ISS B 与 EMU 模型（NASA 3D Resources），按 [NASA 媒体使用指引](https://www.nasa.gov/nasa-brand-center/images-and-media/) 署名使用。
- 地球影像来自 NASA Blue Marble Next Generation、GEBCO 高程与 MODIS 云合成，处理与署名记录见 [ASSETS.md](ASSETS.md)。
- 第三方组件：[Three.js 0.180.0](vendor/THREE-LICENSE.txt)（MIT）、[Google Draco](vendor/DRACO-LICENSE.txt)（Apache-2.0）。