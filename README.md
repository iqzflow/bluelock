# EGO XI

High-octane **3D anime soccer arena** inspired by *Blue Lock* — built in **Three.js** with **Unreal Bloom**, custom cel-shading & ink outlines, GLSL flame aura & volumetric floodlight shaders, anime cut-in animations, and Nano Banana generated art assets.

## Features
- **5 Selectable Ace Strikers** with custom 3D hair, glowing ego eyes, wrapped jerseys, unique stats, signature VFX, and anime cut-in banners:
  - **ISAGI (#11)** — *Direct Shot* / Meta Vision puzzle-piece aura
  - **RIN (#10)** — *Destruction Curve* / turquoise curve spiral
  - **NAGI (#7)** — *Black Hole Volley* / icy mist trap strike
  - **BAROU (#13)** — *King's Impact* / blazing crimson lightning cannon
  - **CHIGIRI (#44)** — *Panther Blitz* / supersonic rose wind streaks
- **Unreal Bloom VFX Pipeline** tuned for crisp anime neon glows without whiteout glare
- **Smooth GLSL Ball Energy Ribbon Trail**, holographic **Blue Lock puzzle sprites**, shockwave rings, crackling lightning arcs, soft circular bokeh motes, and billowing deformable 3D goal nets
- **Meta Vision Toggle (`M`)** with hexagonal tactical pitch grid and predicted shot curve arc
- **Procedural Web Audio Synthesizer** (whistle, kicks, bass-drop EGO awakening, goal horn, goalpost clang, stadium crowd swell)
- **Desktop Keyboard + Mobile Landscape Touch Controls** (floating analog joystick + radial charge shoot button + pulsing EGO ult button)

## Controls
| Action | Desktop | Android Touch |
|---|---|---|
| Move | `WASD` / Arrows | Left Joystick |
| Sprint | `Shift` | `DASH` |
| Shoot (hold to charge) | `Space` | `SHOT` |
| Pass | `E` / `J` | `PASS` |
| Tackle / Switch | `Q` / `K` | `TCKL` |
| EGO Awakening Cutscene | `F` / `Enter` | `EGO` |
| Meta Vision Grid | `M` | Eye Icon |
| Pause | `P` / `Esc` | Pause Icon |

## Building the Android APK (Fullscreen Landscape)
A GitHub Actions workflow is configured at [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml).
1. Push to `main` (or trigger **Build Android APK** manually in the **Actions** tab).
2. Download the **`EGO-XI-APK`** artifact (`EGO-XI.apk`).
3. Install on any Android device — launches directly in **sticky immersive fullscreen landscape mode** with the custom **EGO XI** icon and splash screen.

Tagging a commit `v1.0.0` automatically publishes a GitHub Release with `EGO-XI.apk` attached.

## Local Development
```bash
npm install
npm run dev       # Start local Vite dev server
npm run build     # Build production web bundle
npx cap sync android
```
