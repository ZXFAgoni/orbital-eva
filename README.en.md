<p align="center"><a href="README.md">简体中文</a>　·　<strong>English</strong></p>

![Orbital EVA — a spacewalk 400 km above Earth](docs/images/orbital-eva.webp)

<h1 align="center">Orbital EVA</h1>

<p align="center"><b>A real-time spacewalk in low Earth orbit, rendered with Three.js and WebGL 2</b></p>

<p align="center">
  <img alt="Node.js 18+" src="https://img.shields.io/badge/Node.js-18%2B-3C873A?style=flat-square">
  <img alt="WebGL 2" src="https://img.shields.io/badge/WebGL-2-990000?style=flat-square">
  <img alt="Three.js 0.180.0" src="https://img.shields.io/badge/Three.js-0.180.0-000000?style=flat-square">
  <img alt="tests 109 passing" src="https://img.shields.io/badge/tests-109%20passing-2EA44F?style=flat-square">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a>　·　<a href="#features">Features</a>　·　<a href="docs/flight-guide.md">Flight guide</a>　·　<a href="docs/engineering.md">Engineering notes</a>　·　<a href="docs/graphics.zh-CN.md">Graphics notes (ZH)</a>　·　<a href="ASSETS.md">Asset credits</a>
</p>

**Orbital EVA** is a real-time extravehicular activity (EVA) simulation and rendering project built with Three.js and WebGL 2. Four hundred kilometres above Earth, you can replace the station's power modules, watch a debris impact tear through a solar panel, slow time to **0.08×**, rewind to the moment before impact and watch it again from any camera.

Or simply step outside: in free flight, cruise along the day–night boundary.

A computer graphics course project at Shandong University. Models, textures and runtime libraries ship with the repository — no network access and no npm dependencies required.

## Features

- **Planet-scale rendering** — Analytic ray–sphere intersections keep a metre-scale EVA scene and a kilometre-scale Earth in one frame: day/night surface, city lights, Rayleigh / Mie atmosphere and GGX ocean highlights, all in real time.
- **Volumetric clouds and aurora** — A historical cloud map sets the broad coverage, 3D periodic noise adds detail, and extinction accumulates along the view ray. Aurora curtains integrate emissive volume on the night side.
- **NASA models and character animation** — ISS (B) and EMU suits come from NASA. A runtime skeleton drives the suit, two-bone IK moves the arms to each service target, and skinning runs on the GPU.
- **Rewindable physics** — Fixed 120 Hz simulation; a ring buffer stores the latest 1,800 states (about 15 s), enabling pause, 0.08× bullet time and rewind.
- **Collisions, debris and tether** — BVH collision queries, 64 pre-cut solar-panel fragments tumbling on the event clock, and a 33-node, 32-segment unilateral XPBD tether rendered as a Catmull–Rom tube.
- **Fully offline** — NASA models (~2.86 MiB), Earth imagery, the Draco decoder and Three.js 0.180.0 are all local; `npm start` is all you need.

## Quick start

**Requirements**: Node.js 18 or newer, and a desktop browser with **WebGL 2** (hardware acceleration recommended).

```sh
git clone https://github.com/ZXFAgoni/orbital-eva.git
cd orbital-eva
npm start
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). On Windows you can also double-click **启动演示.cmd** (it reuses a running server and opens the browser). Set the `PORT` environment variable if 4173 is taken. Once loaded, the page runs offline.

**First flight**: press Space to skip the opening and Enter to start; press `F2` to jump to any chapter (the interface is in Chinese).

| Try this | How to get there |
| --- | --- |
| Repair and impact | `F2` → 02. Press `E` once per module; the fourth green light triggers a warning. |
| See the debris from every angle | `F2` → 03. Click 继续, press `5` for the director camera and `J` to rewind; press `J` again to resume. |
| Aurora in the visor | `F2` → 04. Press `4` for the visor close-up and `2` for the chase camera. |
| Cruise around Earth | Press `U`, set the start altitude to 850 km in 航行设置, click 应用, then press `O` to cruise. |

Full controls, mission flow and troubleshooting: [Flight guide](docs/flight-guide.md).

## Visuals

### From sunrise to polar night

| ![Sunrise over city lights](docs/images/sunrise.webp) | ![An astronaut above a curtain of aurora](docs/images/aurora.webp) |
| :--- | :--- |
| **Orbital sunrise** · Sunlight travels farther through the atmosphere at a grazing angle, warming the horizon. | **Polar night** · Integrating light along the view ray gives the aurora depth as you fly past it. |
| ![Aurora reflected in the gold visor](docs/images/visor.webp) | ![Sparks and fragments after impact](docs/images/impact.webp) |
| **Visor reflections** · Six views captured at the helmet feed a dynamic environment map. | **Impact** · 64 panel fragments tumble independently. GPU shaders evaluate sparks and gas from the event clock. |

### One cloud field, three views

Open `F2` → **05**. Follow a bright cloud band across these captures from the same camera: warmer colours in the middle mean greater optical depth τ, while dark areas on the right mean less light gets through.

| Rendered Earth | Optical depth τ | Transmittance T = exp(−τ) |
| :---: | :---: | :---: |
| ![Earth in color](docs/images/earth.webp) | ![Optical depth in blue and yellow](docs/images/depth.webp) | ![Grayscale transmittance](docs/images/transmission.webp) |

The same panel reveals the shoulder, elbow and wrist bones, grip targets, and the tension in every tether segment. To trace the picture back to code, start with the [Earth shader](src/shaders/earth.js), [two-bone IK](src/scene/arm-ik.js) or [XPBD tether](src/physics/eva.js).

## Architecture

```text
orbital-eva/
├─ index.html            Entry page (import map → local Three.js)
├─ src/
│  ├─ main.js            Main loop: fixed-step physics → scene update → cameras, reflections, post-processing
│  ├─ shaders/           GLSL for Earth, visor and lens
│  ├─ scene/             Earth, volumetric clouds, models, skeleton, shadows, particles
│  ├─ physics/           EVA flight, collision, XPBD tether, free exploration
│  ├─ director/          Mission state machine, rewind history, opening and showcase
│  └─ ui/                Interface shell and layout styles
├─ scripts/              Launch, build, offline check, node:test suites
├─ public/assets/        NASA models and Earth imagery (offline)
├─ vendor/               Three.js 0.180.0 and Draco decoder (offline)
├─ docs/                 Graphics notes, engineering notes, flight guide, images
├─ ASSETS.md             Asset sources, processing record and credits
└─ package.json
```

| Module | Responsibility |
| --- | --- |
| [`src/main.js`](src/main.js) | Main loop: input and mission state drive fixed-step simulation, then models, cameras, reflections and post-processing |
| [`src/shaders/earth.js`](src/shaders/earth.js) | Analytic Earth intersection, day/night lighting, atmosphere and ocean reflection |
| [`src/scene/cloud-noise.js`](src/scene/cloud-noise.js) | Satellite-map-driven 3D density field, volumetric clouds and aurora |
| [`src/shaders/visor.js`](src/shaders/visor.js) | Helmet cubemap capture and gold Fresnel reflections |
| [`src/scene/astronaut-arms.js`](src/scene/astronaut-arms.js) | Runtime skeleton, two-bone IK and GPU skinning |
| [`src/physics/eva.js`](src/physics/eva.js) | EVA flight, collision and the 32-segment unilateral XPBD tether |
| [`src/director/history.js`](src/director/history.js) | Ring buffer of 1,800 states and event-clock-driven repeatable playback |

See the [engineering notes](docs/engineering.md) for the full frame pipeline and data flow.

## Performance

Measured on an RTX 4060 Laptop GPU at a 1600 × 900 render buffer in Windows Chrome (ANGLE D3D11): 1 s warm-up and 3 s sample per setting, recording browser frame intervals including presentation waits.

| Cloud steps | Storm 1× FPS | P95 (ms) | Slow motion 0.08× FPS | P95 (ms) |
| ---: | ---: | ---: | ---: | ---: |
| 12 | 166.72 | 11.00 | 179.66 | 5.80 |
| 24 | 121.21 | 16.70 | 130.33 | 16.70 |
| 48 | 80.22 | 27.70 | 83.87 | 24.20 |

See [docs/engineering.md#benchmark](docs/engineering.md#benchmark) for test conditions, how to reproduce and notes on quality presets.

## Design trade-offs and limits

- **Scale** — The suit is about two metres tall; Earth's radius is 6,371 km. Local motion uses metres, the Earth shader intersects in kilometres, and arm skinning uses local coordinates.
- **Time** — Station-side physics steps at 120 Hz and the ring buffer keeps about 15 s of history; resuming from a rewind starts a new timeline from the current position.
- **Limits** — Station-side flight uses a local microgravity approximation. Cruise is for observing the surface, and clouds use historical satellite imagery. The tether does not yet wrap around the station, and the gloves have no per-finger collision.

## Build and verify

```sh
npm test                               # all node:test suites (109 tests)
npm run build                          # produce an offline dist/
node scripts/check-offline.mjs --dist  # verify the module closure, texture and GLB checksums
node scripts/serve.mjs --dist          # preview dist/ over a static server
```

Normal use requires no asset preparation; see the [engineering notes](docs/engineering.md) and [ASSETS.md](ASSETS.md) for the optional Earth texture generator and model rebuild workflow.

## Documentation

| Document | Contents |
| --- | --- |
| [docs/graphics.zh-CN.md](docs/graphics.zh-CN.md) | Graphics notes (Chinese): from transforms and atmospheric scattering to clouds, IK and post-processing |
| [docs/flight-guide.md](docs/flight-guide.md) | Flight guide: mission flow, full controls and troubleshooting |
| [docs/engineering.md](docs/engineering.md) | Engineering notes: frame pipeline, benchmarks, build and verification |
| [ASSETS.md](ASSETS.md) | Asset sources, processing record and credits |
| [README.md](README.md) | 简体中文 |

## Credits

**Shandong University · School of Computer Science and Technology · Computer Graphics**<br>
Course theme: rendering and simulating space scenes. Original title: 《妈妈，我要当太空人——近地轨道微重力漫游与真实感太空物理渲染》.

- Station and suit are based on NASA's ISS (B) and EMU models (NASA 3D Resources), credited under the [NASA media usage guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/).
- Earth imagery comes from NASA Blue Marble Next Generation, GEBCO elevation and MODIS cloud composites; see [ASSETS.md](ASSETS.md) for processing and attribution.
- Third-party components: [Three.js 0.180.0](vendor/THREE-LICENSE.txt) (MIT) and [Google Draco](vendor/DRACO-LICENSE.txt) (Apache-2.0).