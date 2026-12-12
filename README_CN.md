<div align="center">

<img src="./media/logo.png" alt="macro-screen-film logo" width="120" />

# macro-screen-film

把任意命令行、产品界面或一句话想法，变成像真相机贴着屏幕微距拍出来的电影感短片——纯代码渲染，不用 AE，也不用真拿相机去拍。

[English](./README.md) · **简体中文**

适用于 Claude Code、Codex 与 Antigravity 的 Agent Skill · `4:3` / `16:9` / `9:16` / `4K` · 音画同步

</div>

<p align="center">
  <img src="./media/demo-promo.webp" alt="Macro Screen Film 效果展示" width="800" />
</p>
<p align="center">
  <em>全片 100% 由代码直接渲染——没有 AE 工程，没有录屏，也没有实拍。</em>
</p>

## 它能解决什么问题

- **像实拍，不像普通录屏**：镜头贴近时能看清一颗颗红绿蓝屏幕像素，拉远时有自然的景深虚化、顶光渐变和轻微的磨砂玻璃颗粒感。
- **任何画面都能套进这套镜头里**：终端打字、深色或浅色产品界面、发布预告、数据滚动、音频点阵，或者你手头现成的界面截图都能直接上镜。
- **各种画幅一次出片**：支持 `4:3`、`16:9`、`9:16` 竖屏以及 `4K` 的干净 MP4 导出。
- **声音跟画面自动卡点**：自带配音脚本，按每个动作的发生时间生成机械键盘敲击、光标滴答声和回车重击音效，不用手动去时间轴对帧。

## 两种常用玩法

### 1. 极简终端 / 命令行模式

<p align="center">
  <img src="./media/demo-cli.webp" alt="终端微距打字演示" width="720" />
</p>

给它一行命令或一句标题就行。镜头会贴着发光的红绿蓝像素一个字母一个字母敲完，按下回车后顺滑拉远，露出斜角放置的磨砂玻璃屏幕。

### 2. 自定义界面 / 截图 / 动画模式

把高清截图、网页界面或 Canvas2D 动画直接喂给渲染引擎，它会自动给你的界面套上同一套微距镜头、景深虚化和玻璃质感。

## 快速上手（搭配你的 AI Agent 使用）

把仓库克隆到对应 Agent 的技能目录里就能直接调用：

```bash
# Claude Code
git clone https://github.com/breakoutmission/macro-screen-film.git ~/.claude/skills/macro-screen-film

# Codex
git clone https://github.com/breakoutmission/macro-screen-film.git ~/.codex/skills/macro-screen-film

# 项目级目录（支持 .agents/skills 的任意 Agent）
git clone https://github.com/breakoutmission/macro-screen-film.git .agents/skills/macro-screen-film
```

装好之后，直接用自然语言跟 Agent 说你的需求就行：

- 「用 `macro-screen-film` 帮我做一个 10 秒 `16:9` 的终端打字微距视频，输入 `npx create-my-app`，配橙色高亮。」
- 「用 `macro-screen-film` 把这三张产品截图做成一条 `4:3` 的微距宣传短片。」
- 「用 `macro-screen-film` 做一条 `9:16` 竖屏产品发布预告，带上同步打字音效。」

## 环境依赖与手动渲染命令

如果你想自己在命令行里跑脚本或微调参数，需要提前准备：

- **Node.js**（安装好 `puppeteer-core` 或 `puppeteer`）
- **Google Chrome**、**Edge** 或 **Chromium**
- **FFmpeg**（确保命令行里可直接调用）
- **Python 3** + `numpy` / `scipy` *(可选，只在需要生成内置合成音效时用到)*

```bash
# 1. 单帧秒出检查，或生成带时间戳的预览网格与 1:1 像素特写裁剪图
node scripts/render.mjs --dir path/to/project --shot 0.25,9.40 --require-hdr
node scripts/render.mjs --dir path/to/project --contact-sheet --require-hdr

# 2A. 极简命令行短片：按 beats.json 自动合成打字声、滴答声和回车音效（-14 LUFS）
python scripts/synthesize_audio.py --dir path/to/project

# 2B. 或带背景音乐宣传片：分析 BGM 节拍/吵度，并做三轨呼吸混音（BGM + 音效 + 暗室白噪音）
python scripts/analyze_bgm.py --input path/to/bgm.mp3 --duration 30 --fps 30 --out-wav path/to/project/bgm_aligned.wav --write-beats path/to/project/beats.json
python scripts/mix_stems.py --dir path/to/project

# 3. 流式管道直出最终 H.264 + AAC 编码的 MP4 成片（默认 web 档位限速 24M；可选 --profile master）
node scripts/render.mjs --dir path/to/project --out path/to/project/output.mp4 --profile web --require-hdr
```

<details>
<summary>技术细节（光学预设、渲染管线与目录结构）</summary>

### 光学预设（Optical Presets）

| 预设名 | 视觉特点 | 适合场景 |
| :--- | :--- | :--- |
| `studio_glass` *(默认)* | 清晰的矩形 Retina R\|G\|B 子像素条纹、可移动顶部光池、解耦的 3D 磨砂微纹、柔和的高光滚降与匹配 `fps` 的精细颗粒 | 硬件质感产品演示、命令行短片、深色 UI 展示 |
| `studio_glass_light` | 专为浅色界面标定的低曝光（`138`）与克制溢光（`0.12`）预设，白底卡片锐利通透不过曝 | 白底文档、浅色界面、高对比产品卡片 |
| `impact_strobe` | 浅景深低模糊（`dof 16`）反白冲击帧预设，适合踩着鼓点做 2–3 帧瞬切 | 高节奏宣言片与转场闪切 |
| `classic_ae` | 圆角胶囊形子像素、镜头桶形畸变、色散、镜头微尘与高对比度 ACES 胶片色调 | 经典 AE 风格的屏幕微距混剪 |
| `hybrid_cinematic` | Retina 矩形子像素搭配轻微色散、边缘辉光与 ACES 胶片色调 | 深色电影感预告片、多元素混剪 |

### 底层实现亮点

- **线性空间 `RGBA16F` HDR 管线**（支持 `--require-hdr` 硬门禁，不支持浮点缓冲时自动回退 `RGBA8`）：亮部光标与高亮元素先在线性空间自然溢光，再做色调映射
- **256 采样黄金角螺旋景深（DOF）**：固定空间相位分布，帧间零闪烁
- **零串扰 R\|G\|B 子像素矩阵 + 扫光显尘**：带黑色像素格栅、解耦的 3D 磨砂纳米纹理、匹配 `24/30fps` 的胶片颗粒，以及 `lightPoolX/Y` 扫过时物理提亮的玻璃微尘
- **3D 投影切字预警 & 流式管道压制**：内置 `projectUvToNdc` / `checkUvRect` 在 `--shot` / `--contact-sheet` 阶段直接查出斜角裁边，全片渲染直接通过管道喂给 FFmpeg（`--profile web|master`）
- **纯确定性 `window.seek(t)` 渲染契约**：禁用 CSS 过渡动画、定时器和 `Math.random()`，每一帧都可复现
- **内置离线 `JetBrains Mono` 可变字体**：默认开启严格字体加载门禁，断网也能可靠渲染
- **真节拍卡点与三轨呼吸混音**：`analyze_bgm.py`（BPM 测算、`2.8–7.5 kHz` 吵度预警、整数拍收尾无缝拼接、逐帧 `beatEnergy`）搭配 `mix_stems.py`（暖声 EQ、暗室白噪音底噪、Peak-only 限幅保 `LRA`），稳定对齐 `-14 ~ -15.5 LUFS`

### 仓库结构

```text
macro-screen-film/
├── SKILL.md                          # Agent 执行流程与 7 维质检标准
├── README.md
├── README_CN.md
├── media/
│   ├── logo.png                      # 项目 Logo（1024×1024 透明底 PNG）
│   ├── logo.svg                      # 矢量 Logo 源文件
│   ├── demo-promo.webp               # 综合宣传片动图
│   └── demo-cli.webp                 # 命令行模式动图
├── assets/
│   ├── engine/macro-screen-engine.js # WebGL2 光学与玻璃质感渲染引擎
│   ├── fonts/jetbrains-mono-var.woff2
│   └── templates/terminal-film.html  # 开箱即用的终端打字模板
├── scripts/
│   ├── render.mjs                    # 管道直出渲染、--shot 快拍与 MP4 导出
│   ├── synthesize_audio.py           # 按节拍自动合成机械键盘与环境音效
│   ├── analyze_bgm.py                # BGM 测拍、高频吵度预警、拼接与 beatEnergy
│   └── mix_stems.py                  # 三轨呼吸混音（BGM + 音效 + 暗室白噪音）
└── references/
    ├── optical-presets.md            # 预设参数矩阵
    └── framing-and-qa.md             # 运镜规范与 7 维评分表
```

</details>
