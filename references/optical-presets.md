# Optical Presets & Shader Calibration

`MacroScreenEngine` supports three core looks via `renderTo(outCanvas, srcCanvas, params)`. All presets run in linear light (`RGBA16F` when `EXT_color_buffer_float` is available, seamless `RGBA8` fallback otherwise) and dynamically adapt to any `outCanvas` aspect ratio (`4:3`, `16:9`, `9:16`, `4K`).

## Preset Parameter Matrix

| Parameter | `studio_glass` (Rex Hardware) | `classic_ae` (AE Macro) | `hybrid_cinematic` |
| :--- | :--- | :--- | :--- |
| `subpixelStyle` | `1` (Retina Rectangular) | `0` (Rounded Capsule SDF) | `1` (Retina Rectangular) |
| `dofSamples` | `256` (Golden-Angle Spiral) | `128` | `256` |
| `tonemapMode` | `1` (Soft Shoulder knee `0.70`) | `0` (ACES Filmic) | `0` (ACES Filmic) |
| `pixelDensity` | `520 – 580` (vivid transistors) | `680 – 960` | `580 – 680` |
| `distortion` | `0` | `-18` to `-24` | `-6` |
| `aberration` | `0` | `30` to `44` | `12` |
| `extraRadialBlur` | `0` | `6` to `10` | `2` |
| `dustStrength` | `0` | `25` to `32` | `12` |
| `sharpen` | `0` | `32` to `38` | `16` |
| `lightPoolStrength` | `1.0` | `0.0` | `0.85` |
| `rimStrength` | `1.0` | `0.0` | `0.85` |
| `surfaceStrength` | `1.0` | `0.0` | `0.85` |
| `filmGrain` | `0.045 – 0.052` | `0.0` – `0.02` | `0.032` |
| `glowIntensity` | `0.30 – 0.36` | `0.26 – 0.45` | `0.32` |
| `glowThreshold` | `0.34 – 0.38` | `0.36` | `0.35` |
| `vignette` | `55 – 62` | `80 – 90` | `68` |

## Close-Up Transistor Calibration (`studio_glass` / `subpixelStyle: 1`)

To make physical R\|G\|B subpixels unmistakably visible even on dark terminal backgrounds:
1. Keep **zero cross-channel bleed** (`crosstalk = 0.0`) on Retina stripes so R, G, and B bars stay saturated and discrete.
2. Maintain a subtle linear backlight floor (`0.0085 + 0.0012 * ch`) combined with terminal base color `#0f1116` so dark areas reveal faint dark-red / dark-green / dark-blue transistors separated by jet-black grid lines without washing out mid-shot contrast.
3. Keep `pixelDensity` around `540` and Act 1 `distance` around `5.8 – 6.8` (`zoom: 116 – 124`).

## Fine Anti-Glare Glass Grain & Bitrate Tradeoff

The Rex-style matte glass finish combines two complementary layers:
1. **3D-locked anti-glare nano-texture (`SCREEN_FRAG_SRC`)**: Sampled at `floor(uvG * gridSize * 2.5)` and faded in via `smoothstep(0.18, 0.55, max(fw.x * 1.8, fw.y))` as the camera pulls back, so the glass surface moves coherently in 3D space.
2. **Luminance-weighted triangular-PDF photographic grain (`COMPOSITE_FRAG_SRC`)**: Uses `(g1 + g2 - 1.0) * uFilmGrain` weighted strongest in dark-to-mid charcoal tones.

**Encoding Note**: Dynamic 1px grain prevents inter-frame P/B macroblock skipping in H.264:
- Archival master (`--crf 16`, no `--maxrate`): preserves every single 1px grain speckle (`~80–95 Mbps`).
- Compact web/social delivery (`--crf 16 --maxrate 22M`): keeps crisp transistors and glass micro-texture at ~18–25 MB per 10s clip while remaining smooth in web/mobile players.
