---
name: macro-screen-film
description: "Create cinematic deterministic WebGL2 macro screen films (CLI typing, terminal prompts, macOS/web UI demos, product launches) at any aspect ratio (4:3, 16:9, 9:16, 4K) with RGBA16F linear HDR, 256-tap golden-angle DOF, vivid Retina RGB subpixel transistors, decoupled 3D matte glass grain, sweep-lit dust, and beat-locked audio. Use whenever the user asks for macro screen video, 微距屏幕视频, 命令行打字动效, Rex-style terminal video, LCD/Retina subpixel close-up, Perfect Screen Macro film, or code-rendered UI showcase videos with shallow depth of field."
---

# Macro Screen Film

Build deterministic, code-rendered macro screen motion films where every frame is a pure function `window.seek(t)` rendered through a multi-pass WebGL2 linear-light HDR optical pipeline (`RGBA16F` + `256-tap` bokeh + vivid R\|G\|B transistors + physical studio glass).

Read [optical presets](references/optical-presets.md) and [framing & QA](references/framing-and-qa.md) before tuning camera paths or optical parameters.

## Capabilities & Modes

1. **Minimalist Terminal / CLI Mode**: Copy [terminal-film.html](assets/templates/terminal-film.html) and local [JetBrains Mono](assets/fonts/jetbrains-mono-var.woff2), define timing in `beats.json`, and drive blinking phosphor-afterglow cursors, per-key HDR character ignition, and Enter execution sweeps.
2. **Custom UI / Multi-Scene Promo Mode**: Feed any high-DPI `Canvas2D` surface, `@2x`/`@4x` screenshot, or HTML-twin still into `MacroScreenEngine.renderTo(outCanvas, srcCanvasOrImg, params)` inside [macro-screen-engine.js](assets/engine/macro-screen-engine.js). Supports dynamic output resizing (`4:3`, `16:9`, `9:16`, `4K`), named presets (`studio_glass`, `studio_glass_light`, `impact_strobe`, `classic_ae`, `hybrid_cinematic`), movable Studio Glass light sweeps (`lightPoolX`/`lightPoolY`), and `projectUvToNdc` / `checkUvRect` projection math.

## Workflow

### 1. Lock the Brief, Copy & BGM Before `beats.json`
- Confirm aspect ratio (`width × height`), `fps` (`30` or `24`), `duration`, preset (`studio_glass` default for dark hardware film, `studio_glass_light` for light UI cards, `impact_strobe` for 2-frame inverted cuts, `classic_ae` for AE macro style, or `hybrid_cinematic`), exact text/UI states, and audio mode.
- **For films > 12s or music-driven promos**: lock spoken-style copy and analyze any BGM track *first* via `scripts/analyze_bgm.py` so every cut, Enter hit, and `beatEnergy` pulse lands on measured real beats.
- Write `beats.json` as the single source of truth for both `window.seek(t)` and audio scripts:
```json
{
  "width": 1600,
  "height": 1200,
  "fps": 30,
  "duration": 10.0,
  "totalFrames": 300,
  "requireHdr": true,
  "text": "COMMAND",
  "preset": "studio_glass",
  "accentColor": "#ff5a26",
  "cursorBlinks": [0.15, 0.85, 1.55, 4.95, 8.15, 9.05],
  "keystrokes": [{ "char": "C", "t": 2.12 }],
  "enterTime": 5.45,
  "confirmTime": 5.72,
  "contactSheetTimes": [0.25, 1.60, 2.50, 3.65, 4.65, 5.52, 6.75, 8.20, 9.40],
  "qaShots": [
    { "t": 0.25, "name": "closeup_transistors", "crop": "center" },
    { "t": 9.40, "name": "hero_settle", "crop": "center" }
  ]
}
```

### 2. Scaffold the Project Directory
Copy into `<project-dir>/`:
- `assets/engine/macro-screen-engine.js`
- `assets/fonts/jetbrains-mono-var.woff2` (plus any CJK font such as `.ttf`/`.woff2` if rendering Chinese text)
- `film.html` (adapted from `assets/templates/terminal-film.html` or custom `window.seek(t)` scene)

### 3. Follow the Optical, Framing & Projection Rules
- Pass `preset: "studio_glass"` (or `"studio_glass_light"` / `"impact_strobe"`) inside `params`, or call `MacroScreenEngine.getPreset(name, overrides)`, and **always pass `fps`** (`params.fps = BEATS.fps`) so film grain steps cleanly at `24fps` as well as `30fps`.
- Keep `matteGrainStrength` (`~1.15–1.35`) carrying the 3D UV-locked anti-glare glass texture while keeping dynamic `filmGrain` low (`~0.022–0.028`) so H.264 compression stays clean without multi-hundred-MB bloat.
- For sweep-lit dust reveals, animate `lightPoolX` / `lightPoolY` (Canvas top-down `0..1`) alongside `dustStrength` (`30–55`) so the moving studio light illuminates dust specks across the glass.
- For pulled-back or multi-card scenes, expose `window.getQaBounds(t)` calling `MacroScreenEngine.checkUvRect(rect, params, srcAspect, outAspect)` to verify zero edge clipping before rendering.
- Keep close-up hooks at `pixelDensity` `500–580` and `distance` `5.5–7.5` so individual R\|G\|B transistors and black matrix grid lines are unmistakable; follow the diagonal off-frame rule in [framing-and-qa.md](references/framing-and-qa.md) for hero lockouts.

### 4. Fast Shot & Contact-Sheet QA Loop
Use `--shot` for instant single-frame checks while tuning a tricky shot (e.g., dive target hole or dust sweep), then run `--contact-sheet` for the full labeled grid + `qaShots` 1:1 crops:
```bash
node <skill-dir>/scripts/render.mjs --dir <project-dir> --shot 0.25,9.40 --require-hdr
node <skill-dir>/scripts/render.mjs --dir <project-dir> --contact-sheet --require-hdr
```
Inspect `contact-sheet.png` plus `_qa/*` visually:
1. Score 1–10 across all dimensions in [framing-and-qa.md](references/framing-and-qa.md) and ensure `FRAMING_OK` (zero `FRAMING_WARN` clipping).
2. Fix the worst 3 visual defects and re-run `--shot` / `--contact-sheet`.
3. Proceed to full render only once every score reaches **8+**.

### 5. Audio Pipeline (Standalone Synth OR BGM-Synced Three-Stem Mix)
Choose the path matching the project:

- **Path A — Minimalist CLI / No BGM**:
  ```bash
  python <skill-dir>/scripts/synthesize_audio.py --dir <project-dir>
  ```
- **Path B — BGM-Backed Promo / Multi-Scene Film**:
  1. **Analyze & align BGM first**:
     ```bash
     python <skill-dir>/scripts/analyze_bgm.py --input <bgm-file> --duration <sec> --fps <fps> --splice <a_sec>:<b_sec> --out-wav <project-dir>/bgm_aligned.wav --write-beats <project-dir>/beats.json
     ```
     Check `spectral.harshness_warning` and use the returned `peaks` + `beatEnergy` array so cuts and LED meters lock strictly to the track.
  2. **Generate short, crisp event SFX** (`sfx_events.wav` via `shouzhuo-sfx` or `video-sfx-director`) — keep cues short and percussive.
  3. **Mix 3 breathing stems (`BGM + SFX + studio room tone`)**:
     ```bash
     python <skill-dir>/scripts/mix_stems.py --dir <project-dir> --bgm <project-dir>/bgm_aligned.wav --sfx <project-dir>/sfx_events.wav --duck "[[0,7.86,-4.5],[7.86,8.04,-5.5]]"
     ```
     Target **`-14.0` to `-15.5 LUFS`**, **`LRA >= 5.5 LU`** (ideal `6–9 LU`), and **`true_peak_dbfs <= -1.2 dBFS`**.

### 6. Piped Full Render & Final Verification
Run the full encode (streams PNG frames directly into FFmpeg with zero disk frame bloat; add `--profile master` when archival bitrate is preferred over the default `24M` web cap):
```bash
node <skill-dir>/scripts/render.mjs --dir <project-dir> --out <project-dir>/output.mp4 --profile web --require-hdr
```
Verify before reporting completion:
1. `VIDEO_CHECK` output confirms exact resolution, fps, `h264 / yuv420p`, duration, and `aac 48000 Hz stereo`.
2. Extract and visually inspect decoded 1:1 close-up and hero frames from the finished MP4 to confirm transistors and matte grain survived H.264 compression cleanly.

## Hard Gates

- **Pure `window.seek(t)` contract**: Zero `setTimeout`, zero `requestAnimationFrame` in render mode, zero CSS transitions, zero `Math.random()` (use seeded PRNG or deterministic hashes only).
- **Audio anti-mud rules**: When BGM is present, **never** stack long-tail `swipe`/`whoosh` SFX over jazz cymbals/hi-hats, **never** squash mix dynamics with brute-force gain + global `tanh` clipping, and **always** preserve subtle studio room tone unless explicitly muted.
- **No unrequested clutter & strict font gate**: Do not inject unrelated brand logos, icons, corner watermarks, or generic particle bursts; never render with silent font fallback (`render.mjs` aborts on font check failure by default).
- **Verify `hdrFloat`**: Pass `--require-hdr` (or `beats.requireHdr: true`) so `RGBA8` silent fallback never ships by accident, and verify zero console or shader errors during render.
