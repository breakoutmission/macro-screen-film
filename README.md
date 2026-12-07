# macro-screen-film

Private Agent Skill for deterministic WebGL2 macro screen films (`4:3`, `16:9`, `9:16`, `4K`) featuring:

- **Linear-light `RGBA16F` HDR pipeline** (with automatic `RGBA8` fallback)
- **256-tap golden-angle spiral DOF** with deterministic spatial phase (zero temporal flicker)
- **Vivid Retina R|G|B transistors** (pure channel separation + black matrix grid + anti-shimmer fade) and classic AE capsule subpixels
- **Studio Glass optical layer**: overhead Gaussian light pool, 3D anti-glare micro-texture, glass edge Rim specular, grounded tabletop shadow, and triangular-PDF photographic film grain
- **Offline `JetBrains Mono` variable font** and beat-synced audio synthesizer (`-14 LUFS` FFmpeg `loudnorm`)

## Layout

```text
macro-screen-film/
├── SKILL.md
├── assets/
│   ├── engine/macro-screen-engine.js
│   ├── fonts/jetbrains-mono-var.woff2
│   └── templates/terminal-film.html
├── scripts/
│   ├── render.mjs
│   └── synthesize_audio.py
└── references/
    ├── optical-presets.md
    └── framing-and-qa.md
```

## Quickstart

```bash
# 1. Render 3x3 contact sheet + 1:1 transistor/grain QA crops
node scripts/render.mjs --dir path/to/project --contact-sheet

# 2. Synthesize beat-synced audio (-14 LUFS)
python scripts/synthesize_audio.py --dir path/to/project

# 3. Render final H.264/AAC MP4
node scripts/render.mjs --dir path/to/project --out path/to/project/output.mp4
```

Requires Node.js (`puppeteer-core` or `puppeteer`), Chrome/Chromium, FFmpeg, and Python (`numpy`, `scipy`) for audio synthesis.
