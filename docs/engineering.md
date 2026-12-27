[中文首页](../README.md) · [English](../README.en.md) · [图形学原理](graphics.zh-CN.md)

# Orbital EVA · Engineering notes

![ISS above the day–night boundary](images/station.webp)

## 从输入到一帧画面 / Frame pipeline

| 模块 · Module | 数据流 | How it works |
| --- | --- | --- |
| [主循环 / Main loop](../src/main.js) | 输入和任务状态推动固定步长模拟，之后更新模型、相机、反射和后处理。 | The render loop consumes fixed simulation steps before updating the suit, camera, reflections and post-processing. |
| [地球 / Earth](../src/shaders/earth.js) | 光线与地球和大气球壳求交。近处使用米，着色器中的行星尺度使用公里。 | Analytic ray–sphere intersections separate planet-scale shading in kilometers from local geometry in meters. |
| [云层 / Clouds](../src/scene/cloud-noise.js) | 卫星云图约束大尺度分布，周期性三维噪声补充细节，沿视线累计消光。 | A historical cloud map sets broad coverage. Periodic 3D noise adds structure. Sampling along the ray accumulates optical depth. |
| [面罩 / Visor](../src/shaders/visor.js) | 头盔附近的立方体相机捕捉环境。金色菲涅尔项控制不同视角的反射。 | A cubemap captured near the helmet feeds a gold-tinted, view-dependent Fresnel response. |
| [手臂 / Arms](../src/scene/astronaut-arms.js) | 在运行时为静态 EMU 绑定骨骼，双骨 IK 解算肘腕姿态。 | A runtime skeleton drives the static suit. Two-bone IK moves the hand toward each service target. |
| [安全绳 / Tether](../src/physics/eva.js) | 33 个节点组成 32 段。单边 XPBD 约束在绳段拉紧时施加拉力。 | Unilateral XPBD constraints allow slack and resist extension across 32 segments. |
| [回溯 / Rewind](../src/director/history.js) | 环形历史保存 1,800 个状态。事件时钟驱动可重复的粒子与碎片运动。 | The ring buffer stores 1,800 states. Event time drives repeatable particle and fragment motion. |

<a id="benchmark"></a>

## 性能对照 / Benchmark

以下是项目开发时保留的一次实测。Windows、Chrome、ANGLE D3D11、RTX 4060 Laptop GPU，渲染缓冲固定为 **1600 × 900**。每档预热 1 秒后采样 3 秒，记录浏览器动画帧间隔，包含呈现等待。表中为平均 FPS 和第 95 百分位帧耗时。

These are historical measurements from one machine. Each pass used the same camera and buffer size, with a one-second warm-up and a three-second sample. Frame times include presentation waits. The simulation kept running in both scenarios.

| 云采样步数 · Steps | 风暴 1× · FPS | P95 (ms) | 慢动作 0.08× · FPS | P95 (ms) |
| ---: | ---: | ---: | ---: | ---: |
| 12 | 166.72 | 11.00 | 179.66 | 5.80 |
| 24 | 121.21 | 16.70 | 130.33 | 16.70 |
| 48 | 80.22 | 27.70 | 83.87 | 24.20 |

**复测**　打开「实验室」，选择实时风暴或实时子弹时间，点击「记录画质 / 帧率对照」。使用相同窗口大小，保持页面在前台，导出 JSON 时记录实际分辨率。画质预设会同时调整像素比，单独切换预设无法隔离采样步数的影响。

**Reproduce**　Open 实验室 (Lab), select a live scenario and run 记录画质 / 帧率对照. Keep the tab in the foreground and note the actual buffer size in the JSON export. Use the benchmark for comparisons because quality presets also change pixel ratio.

## 构建与验证 / Build and verify

```sh
npm test
npm run build
node scripts/check-offline.mjs --dist
node scripts/serve.mjs --dist
```

在项目根目录运行。若 4173 已被占用，请先停止旧服务或设置环境变量 `PORT`。离线检查遍历本地模块，核对模型、解码器、纹理与清单。构建目录只需要静态 HTTP 服务。

Run these commands from the repository root. Stop any server already listening on 4173 or set `PORT`. The offline check follows local imports, verifies textures and GLBs against the manifests and checks for Draco decoder files. The resulting `dist/` only needs a static HTTP server.

日常运行无需重新下载或处理素材。可选的 [地球纹理生成器](../scripts/prepare-earth.mjs) 需要网络和 `sharp`。模型处理前请先阅读 [素材说明](../ASSETS.md)。

Normal use requires no asset preparation. The optional Earth texture generator requires a network connection and `sharp`. Read the [asset notes](../ASSETS.md) before rebuilding the models.
