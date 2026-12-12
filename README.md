<div align="center">

# macro-screen-film

Turn any terminal command, app UI, or idea into a macro screen video — shot like a real camera close-up of a matte Retina display, rendered purely in code.

**English** · [简体中文](./README_CN.md)

Agent Skill for Claude Code, Codex & Antigravity · `4:3` / `16:9` / `9:16` / `4K` · Synced Sound

</div>

<p align="center">
  <img src="./media/demo-promo.webp" alt="Macro Screen Film Showcase" width="720" />
</p>
<p align="center">
  <em>100% rendered in code — no After Effects, no screen recording, no real camera.</em>
</p>

## Why use this

- **Looks filmed, not screen-recorded**: Zoom in to see individual red, green, and blue screen pixels; pull back for natural camera blur, soft overhead studio light, and subtle matte glass grain.
- **Works with any screen content**: Terminal typing, dark/light product UIs, launch teasers, stat counters, audio visualizers, or your own screenshots.
- **Fits every platform**: Export clean MP4 in `4:3`, `16:9`, `9:16` (vertical), or `4K`.
- **Sound stays in sync automatically**: Built-in audio script generates mechanical keystrokes, cursor ticks, and Enter impacts locked to the exact frame each action happens.

## Two ways to use it

### 1. Terminal / CLI Mode

<p align="center">
  <img src="./media/demo-cli.webp" alt="Terminal Macro Demo" width="720" />
</p>

Give it a command or headline. It types letter by letter up close on glowing RGB pixels, hits Enter, and pulls back to a tilted matte screen.

### 2. Custom UI / Screenshot / Animation Mode

Pass any high-res screenshot, HTML page, or Canvas2D scene into the engine, and it wraps your interface inside the same glass-and-lens camera rig.

## Quick Start (Use with your AI Agent)

Install this skill by cloning it into your agent's skills folder:

```bash
# Claude Code
git clone https://github.com/breakoutmission/macro-screen-film.git ~/.claude/skills/macro-screen-film

# Codex
git clone https://github.com/breakoutmission/macro-screen-film.git ~/.codex/skills/macro-screen-film

# Project-local (any agent supporting .agents/skills)
git clone https://github.com/breakoutmission/macro-screen-film.git .agents/skills/macro-screen-film
```

Then just tell your agent what you want:

- *"Use `macro-screen-film` to make a 10-second 16:9 terminal video typing `npx create-my-app` with orange highlights."*
- *"Wrap these three app screenshots in a 4:3 macro screen promo using `macro-screen-film`."*
- *"Create a vertical `9:16` product launch teaser with `macro-screen-film` and add synced keystroke audio."*

## Requirements & Manual Render Commands

If you want to run or customize renders directly from the terminal, you'll need:

- **Node.js** with `puppeteer-core` or `puppeteer`
- **Google Chrome**, **Edge**, or **Chromium**
- **FFmpeg** (in your `PATH`)
- **Python 3** with `numpy` and `scipy` *(optional, only needed for built-in synthesized SFX)*

```bash
# 1. Render a 3x3 preview sheet + 1:1 close-up crops to check pixels and framing first
node scripts/render.mjs --dir path/to/project --contact-sheet

# 2. Generate keystroke, tick, and Enter sound effects matched to beats.json (-14 LUFS)
python scripts/synthesize_audio.py --dir path/to/project

# 3. Render the final H.264 + AAC MP4 video
node scripts/render.mjs --dir path/to/project --out path/to/project/output.mp4
```

<details>
<summary>Under the hood (optical pipeline, presets &amp; repo layout)</summary>

### Optical Presets

| Preset | Look &amp; Feel | Best For |
| :--- | :--- | :--- |
| `studio_glass` *(default)* | Crisp rectangular Retina R\|G\|B stripes, overhead light pool, subtle 3D-locked matte glass texture, soft-shoulder highlight roll-off, and fine film grain | Hardware product demos, CLI films, clean UI showcases |
| `classic_ae` | Rounded capsule subpixels, lens barrel distortion, chromatic aberration, dust specks, and punchy ACES filmic contrast | Stylized AE-inspired macro reels |
| `hybrid_cinematic` | Retina rectangular subpixels paired with mild lens aberration, subtle edge glow, and ACES filmic contrast | Dark cinematic trailers and mixed-media teasers |

### Technical Highlights

- **Linear-light `RGBA16F` HDR pipeline** (with automatic `RGBA8` fallback) so bright cursors and UI accents bloom naturally before tone mapping
- **256-tap golden-angle spiral DOF** with deterministic spatial phase (zero frame-to-frame shimmer)
- **Zero-crosstalk R\|G\|B subpixel mask** with black matrix grid and automatic distance-based anti-shimmer fade
- **Pure `window.seek(t)` render contract**: deterministic frame painting with zero CSS transitions, timers, or `Math.random()`
- **Offline `JetBrains Mono` variable font** bundled locally so renders work without internet access
- **Broadcast-ready audio**: FFmpeg two-pass `loudnorm` targeting `-14 LUFS`

### Repository Layout

```text
macro-screen-film/
├── SKILL.md                          # Agent workflow & quality checklist
├── README.md
├── README_CN.md
├── media/
│   ├── demo-promo.webp               # Showcase preview
│   └── demo-cli.webp                 # Terminal mode preview
├── assets/
│   ├── engine/macro-screen-engine.js # WebGL2 optical & glass shader engine
│   ├── fonts/jetbrains-mono-var.woff2
│   └── templates/terminal-film.html  # Ready-to-use CLI typing template
├── scripts/
│   ├── render.mjs                    # Headless frame capture + FFmpeg MP4 export
│   └── synthesize_audio.py           # Beat-synced mechanical SFX generator
└── references/
    ├── optical-presets.md            # Preset tuning matrix
    └── framing-and-qa.md             # Camera choreography & 6-point QA rubric
```

</details>
