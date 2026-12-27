<p align="center"><a href="README.md">简体中文</a>　·　<strong>English</strong></p>

![Orbital EVA — a spacewalk 400 km above Earth](docs/images/orbital-eva.webp)

<p align="center"><b>A real-time spacewalk in low Earth orbit, built with Three.js and WebGL 2</b></p>
<p align="center"><a href="#run-locally">Run locally</a>　 ·　 <a href="docs/flight-guide.md">Flight guide</a>　 ·　 <a href="docs/engineering.md">Engineering notes</a>　 ·　 <a href="docs/engineering.md#benchmark">Benchmarks</a>　 ·　 <a href="ASSETS.md">Asset credits</a></p>

Replace the fourth power module and watch the solar array. A fragment is about to hit it. Slow the impact to **0.08×**, swing the camera behind the panel, then rewind and watch it again through the visor.

Or leave the station, hold your altitude and follow the line between day and night.

## Run locally

Use **Node.js 18+** and a desktop browser with **WebGL 2** and hardware acceleration enabled. The repository includes the models, textures and runtime libraries. You can skip `npm install`.

```sh
git clone https://github.com/ZXFAgoni/orbital-eva.git
cd orbital-eva
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173/). On Windows, you can also double-click **启动演示.cmd**. The local HTTP server loads modules and textures even when your computer is offline.

**First flight**　Press Space to skip the opening and Enter to start. The interface is in Chinese. Press `F2` and use the chapter numbers below.

| Try this | How to get there |
| --- | --- |
| Repair the station | `F2` → 02. Press `E` once per module. The fourth green light triggers a warning. |
| Replay the impact | `F2` → 03. Click 继续 (resume), press `5` for the director camera and `J` to rewind. Press `J` again to resume. |
| Find the aurora in the visor | `F2` → 04. Switch between the visor close-up with `4` and the chase camera with `2`. |
| Cruise around Earth | Press `U`, set the altitude to 850 km under 航行设置, click 应用 (Apply), then press `O` to cruise. |

## From sunrise to polar night

| ![Sunrise over city lights](docs/images/sunrise.webp) | ![An astronaut above a curtain of aurora](docs/images/aurora.webp) |
| :--- | :--- |
| **Orbital sunrise** · Sunlight travels farther through the atmosphere at a grazing angle, warming the horizon. | **Polar night** · Integrating light along the view ray gives the aurora depth as you fly past it. |
| ![Aurora reflected in the gold visor](docs/images/visor.webp) | ![Sparks and fragments after impact](docs/images/impact.webp) |
| **Visor reflections** · Six views captured at the helmet feed a dynamic environment map. | **Impact** · 64 panel fragments tumble independently. GPU shaders evaluate sparks and gas from the event clock. |

## One cloud field, three views

Open `F2` → **05**. Follow a bright cloud band across these captures from the same camera. Warm colors in the middle indicate greater optical depth. Those areas appear dark on the right because less light gets through.

| Rendered Earth | Optical depth τ | Transmittance T = exp(−τ) |
| :---: | :---: | :---: |
| ![Earth in color](docs/images/earth.webp) | ![Optical depth in blue and yellow](docs/images/depth.webp) | ![Grayscale transmittance](docs/images/transmission.webp) |

The same panel can reveal arm bones, grip targets and the tension in each tether segment. Start with the [Earth shader](src/shaders/earth.js), [two-bone IK solver](src/scene/arm-ik.js) or [XPBD tether](src/physics/eva.js).

## Engineering choices

- **Scale** · The suit is about two meters tall. Earth's radius is 6,371 km. Nearby physics uses meters, the planet shader uses kilometers and skinning runs in suit-local coordinates.
- **Time** · A 120 Hz physics loop stores roughly 15 seconds of local flight history. Resuming from an earlier state starts a new timeline.
- **Performance** · A live debris run averaged 121 FPS with 24 cloud samples at 1600 × 900 on an RTX 4060 Laptop GPU. See the [test conditions and comparison](docs/engineering.md#benchmark).
- **Limits** · Local microgravity and assisted cruise are approximations. Clouds use historical satellite imagery. The tether does not wrap around the station, and the gloves lack individual finger collisions.

```sh
npm test
npm run build
node scripts/check-offline.mjs --dist
```

## Credits

**Shandong University · School of Computer Science and Technology**<br>
A computer graphics course project on rendering and simulating space scenes.

The station and suit use NASA's ISS B and EMU models. See [asset sources and processing notes](ASSETS.md) for imagery and attribution. Third-party licenses are included for [Three.js](vendor/THREE-LICENSE.txt) and [Draco](vendor/DRACO-LICENSE.txt).
