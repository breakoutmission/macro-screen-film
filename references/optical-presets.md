# Optical Presets & Shader Calibration

`MacroScreenEngine` supports five named presets via `renderTo(outCanvas, srcCanvas, params)` (pass `preset: "<name>"` inside `params` or call `MacroScreenEngine.getPreset("<name>", overrides)`). All presets run in linear light (`RGBA16F` when `EXT_color_buffer_float` is available, `RGBA8` packed fallback otherwise) and dynamically adapt to any `outCanvas` aspect ratio (`4:3`, `16:9`, `9:16`, `4K`).

## Preset Parameter Matrix

| Parameter | `studio_glass` (Dark Hardware) | `studio_glass_light` (Light UI / Paper) | `impact_strobe` (2–3f Flash Cut) | `classic_ae` (AE Macro) | `hybrid_cinematic` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `subpixelStyle` | `1` (Retina) | `1` (Retina) | `1` (Retina) | `0` (Capsule SDF) | `1` (Retina) |
| `dofSamples` | `256` | `256` | `128` | `128` | `256` |
| `tonemapMode` | `1` (Soft Shoulder) | `1` (Soft Shoulder) | `1` (Soft Shoulder) | `0` (ACES Filmic) | `0` (ACES Filmic) |
| `pixelDensity` | `520 – 580` | `540` | `540` | `680 – 960` | `580 – 680` |
| `exposure` | `224 – 232` | **`134 – 142`** | **`140 – 148`** | `228` | `224` |
| `glowIntensity` | `0.30 – 0.36` | **`0.10 – 0.14`** | **`0.12 – 0.16`** | `0.26 – 0.45` | `0.32` |
| `glowThreshold` | `0.34 – 0.38` | **`0.62`** | **`0.58`** | `0.36` | `0.35` |
| `dof` / `baseBlur` | `48 – 56` / `38 – 42` | `40` / `30` | `16` / `10` | `48` / `40` | `48` / `38` |
| `distortion` | `0` | `0` | `0` | `-18` to `-24` | `-6` |
| `aberration` | `0` | `0` | `0` | `30` to `44` | `12` |
| `extraRadialBlur` | `0` | `0` | `0` | `6` to `10` | `2` |
| `dustStrength` | `0` (or `35–55` on sweep) | `0` | `0` | `25` to `32` | `12` |
| `sharpen` | `0` | `0` | `0` | `32` to `38` | `16` |
| `lightPoolStrength` | `1.0` | `0.85` | `0.65` | `0.0` | `0.85` |
| `rimStrength` | `1.0` | `0.90` | `0.70` | `0.0` | `0.85` |
| `surfaceStrength` | `1.0` | `1.0` | `1.0` | `0.0` | `0.85` |
| `matteGrainStrength` | `1.25` | `1.15` | `0.80` | `0.0` | `1.0` |
| `filmGrain` | `0.022 – 0.028` | `0.020 – 0.024` | `0.028` | `0.014` | `0.024` |
| `vignette` | `55 – 62` | `46` | `40` | `80 – 90` | `68` |

> **Light UI Warning**: Never feed a white/cream document card (`#f4f1ea` / `#ffffff`) into `studio_glass` defaults (`exposure: 228, glowIntensity: 0.32`). Always switch to `studio_glass_light` (`exposure ~138, glowIntensity ~0.12, glowThreshold ~0.62`) or highlights will clip and wash out typography.

## Close-Up Transistor Calibration (`studio_glass` / `subpixelStyle: 1`)

To make physical R\|G\|B subpixels unmistakably visible even on dark terminal backgrounds:
1. Keep **zero cross-channel bleed** (`crosstalk = 0.0`) on Retina stripes so R, G, and B bars stay saturated and discrete.
2. Maintain a subtle linear backlight floor (`0.0085 + 0.0012 * ch`) combined with terminal base color `#0f1116` so dark areas reveal faint dark-red / dark-green / dark-blue transistors separated by jet-black grid lines without washing out mid-shot contrast.
3. Keep `pixelDensity` around `540` (down to `445–485` during extreme transistor macro plunges) and Act 1 `distance` around `5.6 – 6.8` (`zoom: 116 – 126`).

## Movable Studio Light Pool & Sweep-Lit Physical Dust

Use `lightPoolX`, `lightPoolY` (top-down Canvas `0..1` coordinates, default `0.32, 0.32`), and `lightPoolSigma` (default `0.44`) to sweep the studio overhead key light across the glass.
- Both the glass surface illumination, tabletop `surfPool`, bevel `rimBand` directional bias, and `dustField` specular brightness react to `uLightPoolPos` in real time.
- For dedicated "dust on glass" reveal shots, pull back to `distance: 20–24`, set `dustStrength: 35–55`, `dustDensity: 68–76`, `lightPoolStrength: 1.2–1.4`, and sweep `lightPoolX` from `0.18` to `0.78` so specks catch the light smoothly instead of sitting uniformly flat.

## Decoupled 3D Matte Glass Grain, FPS Cadence & Bitrate

The Rex-style matte glass finish separates two complementary layers:
1. **3D-locked anti-glare nano-texture (`matteGrainStrength`, default `1.25`)**: Two-octave triangular-PDF micro-texture sampled on `uvG * gridSize` inside `SCREEN_FRAG_SRC`. Because it moves coherently with the 3D glass surface and naturally softens under DOF, H.264 P/B frames compress it cleanly without macroblock shimmer.
2. **Dynamic sensor film grain (`filmGrain`, default `0.026`)**: Per-frame triangular-PDF dither in `COMPOSITE_FRAG_SRC`, stepped by `frameIndex` (or `floor(time * fps + 0.5)`). **Always pass `fps: BEATS.fps`** in `params` so `24fps` films step on exact frames rather than aliasing against a `30fps` assumption.

**Encoding Profiles (`scripts/render.mjs`)**:
- `--profile web` (default): `--crf 16 --maxrate 24M --bufsize 48M` (~20–30 MB per 10s, crisp transistors + matte texture, smooth web/mobile playback).
- `--profile master`: `--crf 16` with no `--maxrate` cap (archival master).
