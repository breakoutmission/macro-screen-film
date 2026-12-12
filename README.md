<div align="center">

<img src="./media/logo.png" alt="macro-screen-film logo" width="120" />

# macro-screen-film

Turn any terminal command, app UI, or idea into a macro screen video — shot like a real camera close-up of a matte Retina display, rendered purely in code.

**English** · [简体中文](./README_CN.md)

Agent Skill for Claude Code, Codex & Antigravity · `4:3` / `16:9` / `9:16` / `4K` · Synced Sound

</div>

<p align="center">
  <img src="./media/demo-promo.webp" alt="Macro Screen Film Showcase" width="800" />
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
# 1. Fast single-frame check or labeled contact sheet + 1:1 close-up crops
node scripts/render.mjs --dir path/to/project --shot 0.25,9.40 --require-hdr
node scripts/render.mjs --dir path/to/project --contact-sheet --require-hdr

# 2A. Standalone synth SFX for minimalist CLI films (-14 LUFS)
python scripts/synthesize_audio.py --dir path/to/project

# 2B. Or analyze BGM beats/harshness and mix 3 breathing stems (BGM + SFX + room tone)
python scripts/analyze_bgm.py --input path/to/bgm.mp3 --duration 30 --fps 30 --out-wav path/to/project/bgm_aligned.wav --write-beats path/to/project/beats.json
python scripts/mix_stems.py --dir path/to/project

# 3. Piped H.264 + AAC MP4 encode (default web profile: CRF 16, maxrate 24M; or --profile master)
node scripts/render.mjs --dir path/to/project --out path/to/project/output.mp4 --profile web --require-hdr
```

<details>
<summary>Under the hood (optical pipeline, presets &amp; repo layout)</summary>

### Optical Presets

| Preset | Look &amp; Feel | Best For |
| :--- | :--- | :--- |
| `studio_glass` *(default)* | Crisp rectangular Retina R\|G\|B stripes, movable overhead light pool, decoupled 3D matte glass texture, soft-shoulder highlight roll-off, and fine `fps`-accurate film grain | Hardware product demos, CLI films, clean dark UI showcases |
| `studio_glass_light` | Calibrated low-exposure (`138`) + restrained glow (`0.12`) Retina glass pipeline that keeps white/cream cards crisp without highlight clipping | Light-mode documents, white dashboards, bright UI cards |
| `impact_strobe` | Punchy shallow-blur (`dof 16`) flash preset for 2–3 frame inverted strobe cuts synced to drum accents | High-energy manifesto cuts and beat transitions |
| `classic_ae` | Rounded capsule subpixels, lens barrel distortion, chromatic aberration, dust specks, and punchy ACES filmic contrast | Stylized AE-inspired macro reels |
| `hybrid_cinematic` | Retina rectangular subpixels paired with mild lens aberration, subtle edge glow, and ACES filmic contrast | Dark cinematic trailers and mixed-media teasers |

### Technical Highlights

- **Linear-light `RGBA16F` HDR pipeline** (with automatic `RGBA8` fallback and `--require-hdr` preflight gate) so bright cursors and UI accents bloom naturally before tone mapping
- **256-tap golden-angle spiral DOF** with deterministic spatial phase (zero frame-to-frame shimmer)
- **Zero-crosstalk R\|G\|B subpixel mask** with black matrix grid, decoupled 3D UV-locked matte nano-texture, `fps`-accurate sensor grain (`24/30fps`), and movable `lightPoolX/Y` sweep-lit glass dust
- **3D projection QA & piped export**: `projectUvToNdc` / `checkUvRect` catch tilted 3D edge clipping during `--shot` / `--contact-sheet`, while full renders stream PNGs directly into FFmpeg (`--profile web|master`)
- **Pure `window.seek(t)` render contract**: deterministic frame painting with zero CSS transitions, timers, or `Math.random()`
- **Offline `JetBrains Mono` variable font** bundled locally with strict font preflight so renders never silently fall back
- **Beat-locked audio & breathing 3-stem mix**: `analyze_bgm.py` (BPM, `2.8–7.5 kHz` harshness audit, integer-beat ending splice, per-frame `beatEnergy`) + `mix_stems.py` (warm EQ, studio room tone, peak-only limiter preserving `LRA`) targeting `-14 to -15.5 LUFS`

### Repository Layout

```text
macro-screen-film/
├── SKILL.md                          # Agent workflow & quality checklist
├── README.md
├── README_CN.md
├── media/
│   ├── logo.png                      # Project logo (1024x1024 transparent PNG)
│   ├── logo.svg                      # Vector logo source
│   ├── demo-promo.webp               # Showcase preview
│   └── demo-cli.webp                 # Terminal mode preview
├── assets/
│   ├── engine/macro-screen-engine.js # WebGL2 optical & glass shader engine
│   ├── fonts/jetbrains-mono-var.woff2
│   └── templates/terminal-film.html  # Ready-to-use CLI typing template
├── scripts/
│   ├── render.mjs                    # Piped headless render, --shot QA & MP4 export
│   ├── synthesize_audio.py           # Beat-synced mechanical SFX generator
│   ├── analyze_bgm.py                # BGM BPM, harshness audit, splice & beatEnergy
│   └── mix_stems.py                  # Breathing 3-stem mixer (BGM + SFX + room tone)
└── references/
    ├── optical-presets.md            # Preset tuning matrix
    └── framing-and-qa.md             # Camera choreography & 7-point QA rubric
```

</details>
