# 资产来源与本地化

| 本地文件 | 来源 | 用途 |
|---|---|---|
| `vendor/three/*`、`vendor/addons/*` | [Three.js npm 0.180.0](https://registry.npmjs.org/three/-/three-0.180.0.tgz) | 引擎、PBR、阴影、后处理、GLTFLoader |
| `public/assets/earth-day.jpg` | [WebGL Earth 无云地表数据](https://github.com/turban/webgl-earth/blob/master/images/2_no_clouds_4k.jpg) | 4K 无云地表回退 |
| `public/assets/earth-night.png` | [Three.js 地球夜光数据](https://threejs.org/examples/textures/planets/earth_lights_2048.png) | 夜半球城市发光分布 |
| `public/assets/earth-specular.jpg` | [Three.js 海陆高光掩膜](https://threejs.org/examples/textures/planets/earth_specular_2048.jpg) | 海洋高光权重 |
| `public/assets/nasa/emu.glb` | [NASA EMU](https://science.nasa.gov/3d-resources/extravehicular-mobility-unit/) · NASA / Michael D. Carbajal | 默认宇航服，内嵌贴图与 Draco 几何 |
| `public/assets/nasa/iss.glb` | [NASA ISS (B)](https://science.nasa.gov/3d-resources/international-space-station-iss-b/) · NASA | 默认国际空间站，Draco 几何 |
| `vendor/addons/libs/draco/gltf/*` | Three.js 0.180.0 随附 Google Draco 解码器 | 本地 WASM / JS 解码；Apache-2.0，完整文本在 `vendor/DRACO-LICENSE.txt` |

Three.js 采用 MIT 许可证，完整文本在 `vendor/THREE-LICENSE.txt`。地球图像来自上述公开示例中的 NASA 地球影像衍生数据；本项目保留原始文件名映射和分发来源。复用或再分发素材前，请分别核对上游条款及 [NASA 媒体使用指引](https://www.nasa.gov/nasa-brand-center/images-and-media/)。

NASA 模型按 **NASA Public Domain（美国公有领域）** 使用，来源为 NASA 官方 [NASA-3D-Resources](https://github.com/nasa/NASA-3D-Resources) 仓库及上表官方页面。遵循 [NASA 媒体使用指引](https://www.nasa.gov/nasa-brand-center/images-and-media/)，模型署名 NASA；NASA 标志及其他机构标识仍适用其专门使用规范，NASA 未赞助或背书本项目。

## NASA 原始文件与优化记录

原始下载路径（仓库 `master`，下载于 2026-11-23）：

- EMU：`3D Models/Extravehicular Mobility Unit/Extravehicular Mobility Unit.glb`。
- ISS：`3D Models/International Space Station (ISS) (B)/International Space Station (ISS) (B).glb`。

| 指标 | EMU | ISS B |
|---|---:|---:|
| 原始文件字节 | 3,448,904 | 476,992 |
| 本地文件字节 | 2,523,344 | 477,028 |
| 原始三角面 | 343,455 | 174,440 |
| 原始包围盒 X / Y / Z（导出坐标单位） | 1.134869 / 2.002787 / 1.413388 | 14.417681 / 45.432487 / 45.544365 |
| 本地 GLB 可见装配三角面（运行时校准前） | 185,750 | 172,200 |
| 运行时主模型三角面 | 134,870 | 172,200 |
| 标定尺度 | 全高 2.000 m | 横向展宽 109.000 m |

EMU 去除重叠补丁与四层超密集灯透镜；保留原始服装褶皱、管线、标识和贴图，不重新量化 Draco 几何，也不缩放贴图。运行时再将 50,880 面的旧灯球替换成低面数嵌入式 LED，保留腰部金属附件；3,120 面的原曲面面罩使用自研动态反射材质。旧导出把布料误设为透射材质，此处改为不透明粗糙织物。

ISS B 删除 7 个游离建模辅助物的场景引用，原始包围盒含这些物体；主装配的轴向由加载器校正。保留原始模块、桁架、太阳能板及 radiator 几何，并给太阳能板叠加抗锯齿程序化电池栅格。原文件已有 Draco，重新整理二进制布局，保留单关键帧变换记录。本地两模型合计 **3,000,372 字节，约 2.86 MiB**。

`public/assets/nasa/manifest.json` 记录原始 / 本地 SHA-256、字节数和原始包围盒。如需重新处理模型，请先按清单下载两个原始文件并保存为 `tmp/nasa-original/emu.glb` 与 `tmp/nasa-original/iss.glb`。请勿把已优化的模型当作源文件。

程序化空间站与宇航服作为离线回退保留，在渲染实验室“离线模型”中可即时往返切换；任一 GLB 加载失败时该对象自动回退。程序化电池栅格、金属箔、标牌、星点、光晕、粒子和三维云密度仍由项目代码生成。运行时仅请求本地文件，GLB 内无外部 URI，Draco 不访问 CDN。

## 程序化几何与声音

金属接缝 / 粗糙度 / 微法线、MLI 褶皱与太阳能板栅格直接在 PBR Shader 中计算。服务窗、暖光、可破坏辅助翼板与 64 个预切碎片均由本项目几何生成器构建；NASA 原始装配保持为独立视觉子树。碎片尾迹、金属火花、电弧与泄漏气体使用本地种子和 Shader，无新增贴图或在线资产。呼吸、警报及宇航服传导低频震动由 Web Audio 的噪声缓冲、滤波器、振荡器与压缩器实时生成，无外部音频文件，默认静音。


## 电影开场的本地程序化内容

EVA 扶手、支撑杆、安装底座和踏板均由本项目圆柱 / 环 / 盒几何构建，没有新增下载资源。按连通分量暂存 NASA EMU 的手持控制盒、支架和握杆，运行时工作模型收起这些配件；卸载绑定后恢复原几何。原手套、UV、GLB 文件及其 SHA-256 保持不变，镀金面罩继续使用实际场景的动态 Cubemap。

## 运行时手臂与材质细节

七骨骼、双骨 IK、手套刚性蒙皮权重、躯干 / 手臂三角面分区均由本项目在内存中生成，不修改 NASA 原 GLB，也没有额外骨骼或动作资源下载。原始面数仍以本页官方资产统计为准，工作模型暂存控制器后仅绘制剩余面片。四个电源盒把手与八个支架、布料微织纹和硬壳粗糙度遮罩也由程序生成；局部骨骼矩阵、碰撞代理及镜头状态与渲染引擎配合，保持离线运行。

## 地球近景与体积云

默认地表使用 [NASA Blue Marble Next Generation，2004 年 7 月](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography/)。高程来自 [NASA 发布的 GEBCO 高程影像](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/topography-bathymetry-maps/)，灰度对应 0–6400 m。云系引导来自 [NASA Blue Marble 2002 / MODIS 云合成](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/)。地表与云合成采用不同时期的观测，用于离线外观，不表示实时天气。

| 文件 | 原始尺寸 | 本地尺寸 | 字节 | 角色 |
|---|---|---|---:|---|
| public/assets/earth-day-8k.jpg | 21600×10800 | 8192×4096 | 4,579,906 | 全局无云地表 |
| public/assets/earth-height.jpg | 21600×10800 | 4096×2048 | 588,157 | 高程法线 |
| public/assets/earth-region.jpg | 21600×10800 | 1920×1560 | 823,765 | 6–38°E、22–48°N 原生 2 km 近景区域 |
| public/assets/earth-clouds.jpg | 8192×4096 | 4096×2048 | 3,486,144 | 云系水平密度引导 |

地表 / 高程由 NASA 官方资源域名下载。云图原站连接失败后从公开镜像取得同一 TIFF，完整原件 35,870,468 字节，SHA-256 为 `d137775d8966ab8d443fd5126dc6e7ad72072bc1ed50555c5818d221735daf0f`；镜像和原始地址均记录在 `public/assets/earth-manifest.json`。沿 NASA 原署名保留 NASA/GSFC、Reto Stöckli、MODIS 团队及地形数据提供者的来源；NASA 媒体使用指引继续适用。

大尺寸源图未随仓库发布。`scripts/prepare-earth.mjs` 可从这些原件重新生成全部派生文件，离线校验核对输出 SHA-256。这四个文件合计 9.04 MiB；现有 4K 地表继续作为加载回退。区域纹理保留原采样密度，在边界与 1400–4000 km 观测高度间平滑混合。

云体的三维形状、风向扰动、侵蚀、起伏云顶、薄卷云、自遮蔽、地面阴影和光学厚度仍由自研 Shader 积分。64³ RGBA 周期噪声和 mip 在本地生成，占约 1.14 MiB GPU 存储；卫星云图只约束水平分布。昼夜照明、臭氧吸收、地表高程法线和 GGX 海面反射均实时计算。
