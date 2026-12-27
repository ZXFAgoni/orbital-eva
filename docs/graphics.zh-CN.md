# 从轨道到手套：画面是怎样算出来的

## 1. 项目整体是怎样构成的

本项目以近地轨道舱外活动为场景，将公开的空间站、宇航服模型和地球遥感影像作为基础，通过自定义 GLSL Shader、程序化几何、角色动画、物理约束和后处理，形成可交互的 Web 实时三维画面。

技术底座为 WebGL2 / Three.js。核心流程可以概括为：

```text
NASA 模型、地球影像、本地生成的几何与噪声
                    ↓
输入处理、固定步长物理、骨骼与相机更新
                    ↓
地球体积着色、PBR 材质、阴影与动态环境反射
                    ↓
HDR 场景渲染、镜头光晕、Bloom、色调映射与抗锯齿
                    ↓
浏览器中的实时交互画面
```

## 2. 画面效果与图形学知识的对应关系

| 可见效果 / 交互 | 图形学知识 | 项目中的实现 |
|---|---|---|
| 三维场景、跟拍、第一人称、环绕与特写 | 坐标系、矩阵变换、透视投影、四元数 | 组织模型层级、计算观察矩阵和投影矩阵，以身体姿态和相机参考系控制连续视向 |
| 地表、海洋和城市夜景 | 球面 UV、纹理采样、高程法线、微表面 BRDF、程序化纹理 | 用遥感影像确定宏观地貌，计算地形明暗和海面高光，在夜光掩膜内生成细灯点与路网 |
| 蓝色大气边缘、晨昏线与日出辉光 | Rayleigh / Mie 散射、光学厚度、光线与球体求交 | 沿观察路径与太阳光路径估计吸收和散射，按太阳位置实时改变颜色 |
| 立体云层 | Ray Marching、三维密度场、分形与 Worley 噪声、Beer–Lambert 定律 | 在云层球壳内采样，累计透射率和散射，计算云内遮蔽与地表云影 |
| 极光帷幕 | 发光体积积分、三维程序化密度、时间扰动 | 在夜侧高纬球壳中生成随时间流动的绿紫色发光密度 |
| 金属、隔热箔、太阳能板与宇航服 | PBR、金属度、粗糙度、法线扰动、纹理过滤 | 扩展基础材质的反射率、粗糙度及法线，形成接缝、褶皱、栅格和微织纹 |
| 直射阴影、头灯照明与地球反照光 | 阴影映射、PCF、聚光灯、辐照度近似 | 太阳和头灯产生阴影。按可见地球区域的受光程度调整下方蓝色填充光 |
| 镀金头盔面罩 | 动态 Cubemap、反射向量、菲涅尔公式 | 捕捉当前场景的六个方向，按每个面罩像素的反射方向取样 |
| 攀扶和维修手臂动作 | 骨骼层级、双骨 IK、蒙皮权重、GPU 蒙皮 | 根据真实把手位置反求肩、肘、腕姿态，让手掌抵达接触点 |
| 漂浮、拉紧和脱离的安全绳 | Verlet 积分、XPBD、样条曲线、管状曲面 | 先求解绳索节点，再用 Catmull–Rom 曲线与 TubeGeometry 生成实体绳面 |
| 碰撞与残骸翻滚 | BVH、球—三角形检测、最近点、碰撞冲量、角动量 | 对实际站体三角面加速查询。偏心撞击产生旋转，预切结构分离后持续漂散 |
| 喷气、金属火花、泄漏气体和速度尾迹 | GPU 顶点着色器、实例化、Billboard、透明混合 | 根据初始种子、速度、时间和寿命解析计算大量粒子的位置与外观 |
| 日出和撞击的电影感 | HDR、ACES、Bloom、镜头光晕、FXAA | 保留高亮层次，叠加眩光与泛光，并减轻边缘锯齿 |
| 米级宇航员与行星尺度地球同时稳定显示 | 对数深度缓冲、局部坐标、浮点精度管理 | 改善远近深度分配，使用局部骨骼矩阵和稳定阴影变换维护近景细节 |

其中，散射、体积、材质、反射、阴影和后处理属于渲染。骨骼与 IK 属于角色动画。绳索与碰撞属于物理动画。样条与管状网格属于几何建模。

## 3. 重点算法怎样工作

### 3.1 三维变换、相机和姿态

模型中的顶点从自身局部坐标出发，依次经过模型、观察和投影变换：

$$
p_{clip}=PVMp_{local}
$$

- 模型矩阵 `M`：确定宇航员、空间站等对象的位置、朝向和大小。
- 观察矩阵 `V`：将世界转换到相机视角。
- 投影矩阵 `P`：将三维位置映射到透视画面。
- 四元数：表示宇航员姿态，参与局部推进方向、旋转更新及机位计算。

推进方向先在宇航员自身坐标系中定义，再通过其旋转变换到场景坐标。因此按 W 时，推进方向会跟随宇航员朝向改变。开场和运行时机位还使用平滑插值，使视角切换连续。

对应代码：[main.js](../src/main.js)、[camera-rig.js](../src/scene/camera-rig.js)、[opening.js](../src/director/opening.js)、[eva.js](../src/physics/eva.js)。

### 3.2 地球表面、海面与夜景

地球方向向量转换为经纬度，再映射为二维 UV，以读取地表、云图和海陆掩膜。全局地表与近景区域影像按观察条件平滑混合。

高程图的相邻采样用于估计坡度，调整地表法线，使山地受光更丰富。地球整体轮廓采用球体。海洋通过 GGX 微表面分布、Smith 遮蔽项与菲涅尔反射计算太阳高光，粗糙度决定高光宽度。

城市夜光采用两层构成：原始影像决定城市区域与宏观亮度，程序化哈希点阵、多尺度灯点及细路网补充低轨近景细节。暖白和琥珀色变化由程序计算，点光大小还按屏幕导数过滤，减少远处闪烁。

对应代码：[earth.js](../src/shaders/earth.js)。

### 3.3 大气散射与日出

大气被看作包围地球的介质球壳。程序先求观察射线经过大气的区间，再估计该路径上的介质密度、太阳光衰减和进入观察方向的散射光。

- **Rayleigh 散射**：短波段散射较强，贡献蓝色大气边缘。
- **Mie 散射**：具有明显的前向散射，贡献太阳附近的辉光。
- **臭氧吸收近似**：补充不同波段的衰减与颜色过渡。
- **太阳方向与地球遮挡**：控制昼夜、晨昏及日出状态。

当前采用 RGB 单次散射近似，适配浏览器实时渲染的开销。太阳从地平线升起时，散射、地表照明和镜头光晕使用同一太阳方向驱动。

对应代码：[earth.js](../src/shaders/earth.js)、[lighting-state.js](../src/scene/lighting-state.js)、[lens.js](../src/shaders/lens.js)。

### 3.4 三维体积云与极光

每个像素对应一条观察射线。射线进入云层后，程序分多步采样三维密度，逐步累计光学厚度：

$$
\tau\approx\sum_i\sigma_t\rho_i\Delta s,
\qquad T=e^{-\tau}
$$

其中，`ρ` 是局部密度，`σt` 是消光系数，`Δs` 是步长，`T` 是透射率。云越密、经过路径越长，后方光线的透射率越低。太阳方向的密度采样形成云内遮蔽和明暗层次。

云的形状由以下内容共同构成：

1. NASA 云合成影像引导宏观云带分布。
2. 本地天气场控制云型、覆盖率和云顶参数。
3. 64³ 三维周期噪声、分形噪声与 Worley 结构形成云体与侵蚀细节。
4. 时间扰动形成缓慢流动，独立密度层形成薄卷云。

**IGN 抖动**将规则采样点轻微错开，减轻低步数时的分层条纹。mip / LOD 根据采样足迹过滤远处细节。实验室中的 12 / 24 / 48 步对照，用于观察积分采样精度与性能之间的关系。

极光使用另一组夜侧高纬发光密度场，对其沿视线积分，形成绿紫帷幕和细射线，并进入面罩的动态环境反射。极光外观由程序化模型生成。

对应代码：[earth.js](../src/shaders/earth.js)、[cloud-noise.js](../src/scene/cloud-noise.js)、[cloud-weather.js](../src/scene/cloud-weather.js)。

### 3.5 PBR 材质、阴影和 Earthshine

基础 PBR 由 Three.js 提供。项目按表面类型扩展材质：

| 表面 | 调整内容 |
|---|---|
| 金属舱体 | 面板接缝、分区粗糙度、细微法线变化 |
| 金色多层隔热箔 MLI | 高频褶皱、金属反射与粗糙度变化 |
| 太阳能板 | 深蓝晶硅表面、程序化电池栅格、屏幕空间过滤 |
| 宇航服 | 白色反射率校准、织物粗糙度、微织纹和镜面强度 |

太阳使用方向光和阴影映射，PCF 过滤柔化阴影边缘。双侧 LED 使用聚光灯。地球反照光通过采样可见地球帽的受光程度，动态调整半球光与环境填充，在夜侧衰减。

在大坐标下，阴影查询容易丢失宇航服尺度的精度。项目在 CPU 端组合阴影变换与相机变换，并约束阴影视锥范围，以稳定近景阴影。

对应代码：[station-finish.js](../src/scene/station-finish.js)、[suit-finish.js](../src/scene/suit-finish.js)、[stable-shadows.js](../src/scene/stable-shadows.js)、[lighting-state.js](../src/scene/lighting-state.js)、[practical-lights.js](../src/scene/practical-lights.js)。

### 3.6 镀金头盔的动态反射

从头盔附近向六个方向渲染场景，得到动态 Cubemap。对面罩每个像素，根据法线 `N` 和观察方向计算反射向量，用它查询 Cubemap。

面罩反射率使用金色 `F0` 与 Schlick 菲涅尔近似：

$$
F=F_0+(1-F_0)(1-\max(N\cdot V,0))^5
$$

所以观察角度会改变反射强度，金色基础反射率会改变反射颜色。细划痕通过微小法线扰动表现，并按像素足迹过滤。空间站、地球、极光和撞击特效都参与环境捕捉。

常规反射使用 128² Cubemap，特写提高到 256²，并采用定时更新控制开销。

对应代码：[visor.js](../src/shaders/visor.js)、[main.js](../src/main.js)。

### 3.7 角色骨骼、IK 与 GPU 蒙皮

项目从静态模型生成根骨骼和左右肩、肘、腕，共七个骨骼。为袖子和手套生成蒙皮权重，并分离静态躯干与运动手臂。

维修时，把手的世界坐标先变换到角色局部坐标。双骨 IK 根据上臂、前臂长度和目标距离，用余弦定理求解肘部位置，再计算肩、肘、腕旋转。GPU 蒙皮根据骨骼矩阵更新顶点，手掌部分维持刚性，保持抓点稳定。

动画还包含接近、抓扶手、抽插模块和撤手等动作阶段。其接触目标来自场景中实际把手的位置，动作随暂停、慢动作和倒流同步更新。

对应代码：[arm-ik.js](../src/scene/arm-ik.js)、[astronaut-arms.js](../src/scene/astronaut-arms.js)、[mission-kit.js](../src/scene/mission-kit.js)。

### 3.8 安全绳的物理与曲面建模

安全绳由 32 段、33 个节点组成。Verlet 更新利用当前位置与上一位置估计惯性运动。XPBD 对相邻节点执行绳长约束，使用柔度参数控制约束软硬。

绳长约束具有单边性：节点距离超过段长时产生拉力，松弛时可以弯曲。求解后的挂点修正会反馈宇航员位置和速度，约束乘子用于估计张力。脱离后，旧挂点继续作为自由节点运动。

显示部分以节点拟合 Catmull–Rom 曲线，再沿曲线建立局部标架，更新管状网格的位置与法线。网格拓扑复用，材质可受光并投影。

对应代码：[eva.js](../src/physics/eva.js)、[tether-mesh.js](../src/scene/tether-mesh.js)。

### 3.9 碰撞、破碎事件与 GPU 粒子

NASA 站体使用实际三角面建立 BVH。查询时先排除距离较远的包围盒，再检查候选三角面与宇航员球形部位代理的接触。接触位置和法线用于处理穿透、线性冲量与偏心旋转反馈。程序化回退使用胶囊和 OBB 等碰撞体。

可破坏附加翼板预切为 64 块。事件触发后，碎片按初始化的速度和旋转参数更新姿态。该结构与 NASA 原站体视觉子树分别管理，便于一键恢复。

粒子使用预生成种子、出生时间、寿命和初速度，顶点着色器根据模拟时间解析计算运动。实例化减少大量相似图元的绘制调用。速度尾迹使用沿速度方向拉长的图元，气体使用面向相机的 Billboard。火花采用加法混合，气体随时间扩张并降低透明度。

对应代码：[mesh-bvh.js](../src/physics/mesh-bvh.js)、[collision.js](../src/physics/collision.js)、[storm-state.js](../src/director/storm-state.js)、[storm.js](../src/scene/storm.js)、[particles.js](../src/scene/particles.js)。

### 3.10 后处理、时间控制与精度

- **HDR / Half-float**：保存太阳、反射与火花的高亮能量。
- **ACES**：将场景亮度映射到显示器可见范围。
- **Bloom**：扩散高亮区域，表现辉光。
- **自定义 Lens Flare**：生成太阳辉光、横向光芒和镜头鬼影，结合遮挡控制可见程度。
- **FXAA**：在后处理中减轻锯齿。
- **对数深度缓冲**：改善从米级近景到行星尺度远景的深度分配。
- **局部骨骼矩阵与公里制 Shader 运算**：减轻大尺度浮点精度损失。

物理按 120 Hz 固定步长推进，渲染与物理解耦。子弹时间缩放模拟时间，导演相机仍可自由运动。倒流通过预分配环形历史恢复已有状态。

对应代码：[main.js](../src/main.js)、[lens.js](../src/shaders/lens.js)、[history.js](../src/director/history.js)。

## 4. 模型和几何从哪里来

### 4.1 NASA 官方模型

| 资产 | 官方来源 | 本地文件 | 本项目处理 |
|---|---|---|---|
| EMU 宇航服 | [NASA EMU](https://science.nasa.gov/3d-resources/extravehicular-mobility-unit/)，官方署名 NASA / Michael D. Carbajal | `public/assets/nasa/emu.glb` | 全高标定为 2 m。优化高密度旧灯球。替换面罩材质。添加运行时骨骼、蒙皮和 IK |
| ISS B 空间站 | [NASA ISS (B)](https://science.nasa.gov/3d-resources/international-space-station-iss-b/)，官方页面署名 NASA / Michael D. Carbajal | `public/assets/nasa/iss.glb` | 整理辅助物引用。校正坐标轴。展宽标定为 109 m。补充材质与实际三角面碰撞 |

本地清单记录的原始三角面为 EMU 343,455、ISS B 174,440。经过资源整理与运行时处理后，实际绘制的面数随装配状态变化。两个本地模型合计约 2.86 MiB，详细统计见 [ASSETS.md](../ASSETS.md)。

模型来自 NASA 官方 3D Resources 页面及 [NASA-3D-Resources 仓库](https://github.com/nasa/NASA-3D-Resources)。原始文件需另行下载到 `tmp/nasa-original/`，处理脚本为 [prepare-nasa.mjs](../scripts/prepare-nasa.mjs)，原始和本地 SHA-256 记录在 [NASA 资产清单](../public/assets/nasa/manifest.json)。许可与署名沿用资产记录，NASA 标识适用其[媒体使用规范](https://www.nasa.gov/nasa-brand-center/images-and-media/)。

### 4.2 本项目生成的几何

| 几何内容 | 构建方式 |
|---|---|
| 程序化备用宇航员、空间站 | 球体、圆柱、胶囊、盒体及参数化装配 |
| 安全绳 | XPBD 节点 → Catmull–Rom 曲线 → 管状网格 |
| 扶手、支撑杆、底座和踏板 | 圆柱、环和盒体组合 |
| 维修板、电源盒、把手和支架 | 按尺寸生成实体几何并绑定交互位置 |
| 服务窗、隔热箔节点、可破坏辅助翼板 | 程序化网格、PBR 材质及局部灯光 |
| 残骸、电弧与粒子图元 | 预切几何、曲线管体、实例化四边形和点精灵 |

对应代码：[models.js](../src/scene/models.js)、[eva-platform.js](../src/scene/eva-platform.js)、[mission-kit.js](../src/scene/mission-kit.js)、[storm.js](../src/scene/storm.js)。

## 5. 地球影像与其他数据从哪里来

### 5.1 地球真实影像数据

| 内容 | 原始来源 | 本地用途 |
|---|---|---|
| 白天地表 | [NASA Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography/)，本项目记录选取 2004 年 7 月影像 | 生成 8192×4096 全局地表 `earth-day-8k.jpg` |
| 开场区域细节 | 同一 NASA 地表原件 | 裁剪为 `earth-region.jpg`，1920×1560，覆盖约 6–38°E、22–48°N，保留所选原件的采样密度 |
| 地表高程 | [NASA 发布的 GEBCO 高程影像](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/topography-bathymetry-maps/) | 生成 4096×2048 的 `earth-height.jpg`，用于法线计算 |
| 云系分布 | [NASA Blue Marble 2002 / MODIS 云合成](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) | 生成 4096×2048 的 `earth-clouds.jpg`，引导宏观云带 |
| 备用地表 | [WebGL Earth 项目公开影像](https://github.com/turban/webgl-earth/blob/master/images/2_no_clouds_4k.jpg) | `earth-day.jpg`，4K 加载回退 |
| 城市夜光 | [Three.js 地球夜光示例纹理](https://threejs.org/examples/textures/planets/earth_lights_2048.png) | `earth-night.png`，城市区域与宏观亮度掩膜 |
| 海陆高光掩膜 | [Three.js 地球高光示例纹理](https://threejs.org/examples/textures/planets/earth_specular_2048.jpg) | `earth-specular.jpg`，区分海洋高光权重 |

地表与云图来自不同时期的历史遥感合成，用于离线场景外观。云的三维厚度、侵蚀、云顶、阴影和散射由运行时算法构成，城市中的高频灯点和道路细节由程序生成。

地表与高程从 NASA 官方资源地址取得。云图原站连接失败后，从公开镜像获取同一 TIFF。原地址、镜像地址、原始尺寸与哈希均保存在 [earth-manifest.json](../public/assets/earth-manifest.json)。

数据加工脚本为 [prepare-earth.mjs](../scripts/prepare-earth.mjs)。脚本按需下载大图并在本地生成纹理。运行时使用处理后的本地文件。

### 5.2 程序生成的数据与场景参数

| 内容 | 数据形成方式 |
|---|---|
| 三维云噪声与天气场 | 本地确定性哈希、分形噪声、Worley 结构与天气组织算法 |
| 极光形态 | 高纬夜侧密度函数、色彩分布与时间扰动 |
| 星空点位与亮度 | 固定种子的伪随机生成 |
| 示意轨道粒子 | 初始种子与解析轨迹函数 |
| 碎片风暴、近掠与命中 | 为演示编排的情景轨迹和事件时序 |
| 残骸运动 | 预切几何、质量 / 惯量参数及初始速度、旋转参数 |
| 推进羽流、火花和气体 | 出生时间、寿命、初速度、扩散和衰减参数 |
| 太阳角度、云量、采样步数、曝光 | 用户可调的场景 / 渲染参数 |
| 地球半径与 EVA 高度 | 6,371 km 与约 400 km 的参考场景尺度 |
| 呼吸、警报和低频震动声音 | Web Audio 噪声、滤波器和振荡器实时合成 |

EVA 采用随站局部微重力运动近似，服务于舱外活动和交互演示。自由探索采用辅助驾驶与定高等交互运动模型。

## 6. 框架能力与项目实现各承担什么

| 层次 | 主要内容 |
|---|---|
| WebGL / 浏览器 | GPU 图元绘制、Shader 执行、纹理、深度与混合 |
| Three.js 及其附加模块 | 场景图、基础几何、标准 PBR 材质、阴影框架、GLTFLoader、EffectComposer、Bloom、ACES 和 FXAA 等 |
| 项目编写的渲染内容 | 地球散射与体积 Shader、夜光细节、海面着色、面罩着色、程序化材质扩展、Earthshine、镜头光晕和精度处理 |
| 项目编写的动画与物理 | XPBD、双骨 IK、运行时蒙皮、BVH 与接触响应、碎片事件、GPU 粒子运动、相机与时间状态管理 |
| 外部资产 | NASA 几何、地球遥感影像、公开示例纹理，以及本地 Three.js / Draco 依赖 |

所使用的散射、Ray Marching、菲涅尔、XPBD、IK 等是已有经典方法，项目工作在于完成适合本场景的实现、组合、优化和验证。Three.js 的版本及许可证、NASA 与其他素材来源均记录在 [ASSETS.md](../ASSETS.md)。
