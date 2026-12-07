---
name: macro-screen-film
description: "Create cinematic deterministic WebGL2 macro screen films (CLI typing, terminal prompts, macOS/web UI demos, product launches) at any aspect ratio (4:3, 16:9, 9:16, 4K) with RGBA16F linear HDR, 256-tap golden-angle DOF, vivid Retina RGB subpixel transistors, fine anti-glare photographic grain, and Studio Glass lighting. Use whenever the user asks for macro screen video, 微距屏幕视频, 命令行打字动效, Rex-style terminal video, LCD/Retina subpixel close-up, Perfect Screen Macro film, or code-rendered UI showcase videos with shallow depth of field."
---

# Macro Screen Film

Build deterministic, code-rendered macro screen motion films where every frame is a pure function `window.seek(t)` rendered through a multi-pass WebGL2 linear-light HDR optical pipeline (`RGBA16F` + `256-tap` bokeh + vivid R\|G\|B transistors + physical studio glass).

Read [optical presets](references/optical-presets.md) and [framing & QA](references/framing-and-qa.md) before tuning camera paths or optical parameters.

## Capabilities & Modes

1. **Minimalist Terminal / CLI Mode**: Copy [terminal-film.html](assets/templates/terminal-film.html) and local [JetBrains Mono](assets/fonts/jetbrains-mono-var.woff2), define timing in `beats.json`, and drive blinking phosphor-afterglow cursors, per-key HDR character ignition, and Enter execution sweeps.
2. **Custom UI / HTML-Twin / Canvas2D Mode**: Feed any high-DPI `Canvas2D` surface, `@2x`/`@4x` screenshot, or HTML-twin still into `MacroScreenEngine.renderTo(outCanvas, srcCanvasOrImg, params)` inside [macro-screen-engine.js](assets/engine/macro-screen-engine.js). Supports dynamic output resizing (`4:3`, `16:9`, `9:16`, `4K`) and both `studio_glass` and `classic_ae` aesthetics.

## Workflow

### 1. Lock the Brief & `beats.json`
Confirm aspect ratio (`width × height`), `fps` (`30` or `24`), `duration`, preset (`studio_glass` default for hardware film, `classic_ae` for AE macro style, or `hybrid_cinematic`), exact text or UI states, and whether audio is required.

Write `beats.json` as the single source of truth for both `window.seek(t)` and audio synthesis:
```json
{
  "width": 1600,
  "height": 1200,
  "fps": 30,
  "duration": 10.0,
  "totalFrames": 300,
  "text": "COMMAND",
  "preset": "studio_glass",
  "accentColor": "#ff5a26",
  "cursorBlinks": [0.15, 0.85, 1.55, 4.95, 8.15, 9.05],
  "keystrokes": [{ "char": "C", "t": 2.12 }],
  "enterTime": 5.45,
  "confirmTime": 5.72,
  "contactSheetTimes": [0.25, 1.60, 2.50, 3.65, 4.65, 5.52, 6.75, 8.20, 9.40]
}
```

### 2. Scaffold the Project Directory
Copy into `<project-dir>/`:
- `assets/engine/macro-screen-engine.js`
- `assets/fonts/jetbrains-mono-var.woff2` (if rendering terminal typography)
- `film.html` (adapted from `assets/templates/terminal-film.html` or custom `window.seek(t)` scene)

### 3. Follow the Optical & Framing Rules
- Apply preset parameters from [optical-presets.md](references/optical-presets.md).
- For close-up hooks, verify `pixelDensity` (`500–600`) and camera `distance` (`5.5–7.5`) so individual R\|G\|B transistors and black matrix grid lines are unmistakably visible.
- For pulled-back hero shots, follow the diagonal off-frame rule in [framing-and-qa.md](references/framing-and-qa.md): anchor one corner (usually top-left) while extending right and bottom edges past the frame unless the user explicitly asks to see all four screen borders.

### 4. Mandatory Contact-Sheet & 1:1 Crop QA Loop
Before rendering all frames, run:
```bash
node <skill-dir>/scripts/render.mjs --dir <project-dir> --contact-sheet
```
Inspect `contact-sheet.png` plus `_qa/qa_closeup_crop.png` and `_qa/qa_hero_crop.png` visually:
1. Score 1–10 across all 6 dimensions in [framing-and-qa.md](references/framing-and-qa.md).
2. Fix the worst 3 visual defects (transistor visibility, cursor overlap, pulled-back edge framing, dark-glass contrast, grain texture) and re-run `--contact-sheet`.
3. Proceed to full render only once every score reaches **8+**.

### 5. Synthesize Synced Audio (or Handoff)
- For deterministic synthesized ticks, mechanical keystrokes, Enter sub-drop, and `-14 LUFS` normalization:
  ```bash
  python <skill-dir>/scripts/synthesize_audio.py --dir <project-dir>
  ```
- If the user prefers real CC0 recordings or specialized animation SFX pipelines, hand off `beats.json` / the silent render to `video-sfx-director` or `shouzhuo-sfx`.

### 6. Full Render & Final Verification
Run the full encode:
```bash
node <skill-dir>/scripts/render.mjs --dir <project-dir> --out <project-dir>/output.mp4
```
(Add `--maxrate 25M` when compact shareable file size is prioritized over archival 1px grain fidelity.)

Verify the encoded MP4 before reporting completion:
1. `ffprobe` confirms exact resolution, fps, `h264 / yuv420p`, duration, and `aac 48000 Hz stereo`.
2. Decode 1:1 close-up and hero frames from the finished MP4 to confirm transistors and fine grain survived compression cleanly.
3. Remove `_frames/` and temporary `_qa/` artifacts if clean delivery is desired.

## Hard Gates

- **Pure `window.seek(t)` contract**: Zero `setTimeout`, zero `requestAnimationFrame` in render mode, zero CSS transitions, zero `Math.random()` (use seeded PRNG or deterministic hashes only).
- **No unrequested clutter**: Do not inject unrelated brand logos, icons, corner watermarks, or generic particle bursts into minimalist terminal films.
- **Verify `hdrFloat`**: Check console log `caps.hdrFloat` and ensure zero console or shader errors during render.
