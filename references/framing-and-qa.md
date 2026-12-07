# Framing Choreography & Quality Gates

## 1. Diagonal Off-Frame Hero Rule

Unless the brief explicitly asks to show a complete floating device/card with all four corners inside the frame, **never pull back so far that all 4 window borders sit exposed in empty darkness**. That flattens perceived scale and shrinks typography on mobile screens.

Instead, use the **Diagonal Corner-Anchored Mid-Shot**:
- Anchor key UI content toward the upper-left-to-center region of the source canvas (e.g., `promptX = 240`, `heroY = 0.378 * SRC_H` on `2048px` width).
- In Act 3/4, pull back only to `distance: 21.5 – 23.5`, `zoom: 58 – 62`, `yaw: -24°`, `pitch: 24°`, `roll: -12°` to `-13°`, centered near `(0.31, 0.31)`.
- **Result**: The top-left edge (traffic lights, glass bevel Rim specular, and soft tabletop shadow) anchors the diagonal composition in the upper-left corner, while the right and bottom edges bleed generously off-frame — keeping the hero typography huge, readable, and immersive.

## 2. Four-Act Timing Archetype (10s Reference)

| Act | Time Window | Camera & Optical Intent |
| :--- | :--- | :--- |
| **1. Macro Hook** | `0.00s – 2.10s` | Extreme close-up (`distance: 5.8 -> 6.8`) on prompt + blinking vermilion cursor (`0.40s` hold + `26ms` phosphor decay). Every R\|G\|B transistor is large and sharp. |
| **2. Typing Track** | `2.10s – 5.45s` | Smoothly tracks right behind the typing cursor (`cursorUvX - 0.085`), slowly dollying out (`6.8 -> 15.5`). Each newly typed character gets a `~130ms` HDR white ignition flare. |
| **3. Enter Pullback** | `5.45s – 8.10s` | `enterTime` sweeps a crisp accent hairline beneath the command; camera glides via quintic ease-out (`15.5 -> 22.4`) to reveal the diagonal glass window + `ready` confirmation + quiet second prompt. |
| **4. Hero Settle** | `8.10s – 10.00s` | Subtle luxury drift (`22.4 -> 23.2`), calm final cursor blinks, lingering hardware chord decay. |

## 3. Mandatory 6-Dimension QA Rubric

Inspect `contact-sheet.png` AND `_qa/qa_closeup_crop.png` + `_qa/qa_hero_crop.png` before full render. Score each 1–10 and fix the 3 worst issues until every score is **8+**:

1. **Hook in first 2s**: Are R\|G\|B transistors and the glowing cursor unmistakable at `0.25s`?
2. **Readability at phone size**: Even scaled down in a 3×3 contact sheet, can you read the primary command and status line effortlessly?
3. **Motion & Cursor Clearance**: Does the cursor ever clip/overlap the rightmost freshly typed glyph? (Always pad `cursorX` cleanly after character advance and use fast `~28ms` slide.)
4. **Framing Variety & Edge Discipline**: Does Act 1 → Act 4 evolve from subpixel macro to diagonal mid-shot without awkwardly exposing all 4 borders?
5. **Glass Texture & Grain Quality**: Look at `qa_hero_crop.png` — is the dark glass velvety with fine 1px photographic grain and coherent nano-texture (neither plastic-smooth nor blocky TV static)?
6. **Sound Sync Alignment**: Do ticks, keystrokes, Enter impact, and confirmation chord align strictly with `beats.json` and measure near `-14 LUFS`?
