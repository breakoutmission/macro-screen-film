# Framing Choreography & Quality Gates

## 1. Diagonal Off-Frame Hero Rule

Unless the brief explicitly asks to show a complete floating device/card with all four corners inside the frame, **never pull back so far that all 4 window borders sit exposed in empty darkness**. That flattens perceived scale and shrinks typography on mobile screens.

Instead, use the **Diagonal Corner-Anchored Mid-Shot**:
- Anchor key UI content toward the upper-left-to-center region of the source canvas (e.g., `promptX = 240`, `heroY = 0.378 * SRC_H` on `2048px` width).
- In Act 3/4, pull back only to `distance: 21.5 – 23.5`, `zoom: 58 – 62`, `yaw: -24°`, `pitch: 24°`, `roll: -12°` to `-13°`, centered near `(0.31, 0.31)`.
- **Result**: The top-left edge (traffic lights, glass bevel Rim specular, and soft tabletop shadow) anchors the diagonal composition in the upper-left corner, while the right and bottom edges bleed generously off-frame — keeping the hero typography huge, readable, and immersive.

## 2. Automatic 3D Projection & Clipping Check (`checkUvRect`)

Never eyeball whether tilted 3D cards or headlines clip the left/right edges after rendering 900 frames. Use `MacroScreenEngine` projection math directly inside `film.html`:

- `MacroScreenEngine.projectUvToNdc(uvX, uvY, params, srcAspect, outAspect)` -> returns `{ visible, inFrame, screenX, screenY, ndcX, ndcY, depth }` (`screenX/Y` in `0..1` top-down output coordinates).
- `MacroScreenEngine.checkUvRect({ x0, y0, x1, y1 }, params, srcAspect, outAspect, margin)` -> returns `{ clipped, inSafeFrame, bounds, overflow }`.
- Expose `window.getQaBounds(t)` returning an array of `{ name, clipped, inSafeFrame, bounds, ... }` checks. Both `--shot` and `--contact-sheet` in `scripts/render.mjs` automatically execute `window.getQaBounds(t)` and emit `FRAMING_WARN` before you waste a full encode.

## 3. Four-Act Timing Archetype (10s Reference)

| Act | Time Window | Camera & Optical Intent |
| :--- | :--- | :--- |
| **1. Macro Hook** | `0.00s – 2.10s` | Extreme close-up (`distance: 5.8 -> 6.8`) on prompt + blinking vermilion cursor (`0.40s` hold + `26ms` phosphor decay). Every R\|G\|B transistor is large and sharp. |
| **2. Typing Track** | `2.10s – 5.45s` | Smoothly tracks right behind the typing cursor (`cursorUvX - 0.085`), slowly dollying out (`6.8 -> 15.5`). Each newly typed character gets a `~130ms` HDR white ignition flare. |
| **3. Enter Pullback** | `5.45s – 8.10s` | `enterTime` sweeps a crisp accent hairline beneath the command; camera glides via quintic ease-out (`15.5 -> 22.4`) to reveal the diagonal glass window + `ready` confirmation + quiet second prompt. |
| **4. Hero Settle** | `8.10s – 10.00s` | Subtle luxury drift (`22.4 -> 23.2`), calm final cursor blinks, lingering hardware chord decay. |

## 4. Fast Loop & Mandatory QA Rubric

Use `--shot` to verify single timestamps in seconds while dialing in dive targets (`'e'` cavity centers), extreme transistor crops, or light sweeps:
```bash
node scripts/render.mjs --dir <project-dir> --shot 0.25,7.99,23.10 --crop 520:520:540:340 --require-hdr
```
Then run `--contact-sheet` (renders dynamic `3×3`, `4×3`, or `4×4` grid with timestamp badges + `beats.qaShots` 1:1 crops):
```bash
node scripts/render.mjs --dir <project-dir> --contact-sheet --require-hdr
```

Score every dimension 1–10 and fix the 3 worst issues until every score is **8+**:

1. **Hook in first 2s**: Are R\|G\|B transistors and the glowing cursor unmistakable at `0.25s`?
2. **Readability at phone size**: Even scaled down in `contact-sheet.png`, can you read every headline and status line effortlessly?
3. **Zero Edge Clipping (`FRAMING_OK`)**: Does every tilted 3D card/headline keep 100% of its glyphs inside the frame (`getQaBounds` passes cleanly)?
4. **Motion & Cursor Clearance**: Does the cursor ever overlap the rightmost freshly typed glyph? Are there zero dead static holds > 2–3s?
5. **Macro Target Hit & Dive Seam**: On close-up transistor plunges, does the camera land on bright pixels/RGB bars (never an empty black gap), and is the final dive frame before a `TRANS-001` cut pure subpixel field with zero white border bleed?
6. **Glass Texture, Light & Grain Quality**: Is dark glass velvety with coherent 3D matte nano-texture (without heavy dynamic static), and are light-mode cards clean rather than overexposed?
7. **Audio Sync, Spectral Cleanliness & LRA**: Do hits lock to `analyze_bgm.py` measured peaks, does `spectral.harshness_warning` stay clear (or ducked/EQ'd), and does `mix_stems.py` land near `-14.0` to `-15.5 LUFS` with `LRA >= 5.5 LU` and `True Peak <= -1.2 dBFS`?
