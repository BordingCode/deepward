# Deepward — project notes

Pixel-art side-view mining game (phone-first PWA). Full brief: `PROMPT.md`.
Read `~/cc/gamedev-kb/INDEX.md` before changing game code.

- Vanilla ES modules, no build. `js/world.js` + `js/gen.js` are a pure sim (no DOM) — test with `node --test tests/`.
- `js/art.js` draws ALL pixel art in code at boot. `js/render.js` draws world → low-res canvas → crisp upscale; light is a half-res darkness canvas with banded cut-outs.
- Debug: `window.__dw` (`state()`, `tp(x,y)`, `give(ore,n)`, `oil(v)`, `coins(n)`, `ladders(n)`, `hold('down')`).
- **Deploy:** run `tools/bump.sh` (bumps every `?v=` + SW cache together), then commit + push. Live at https://bordingcode.github.io/deepward/
- Save key `deepward_save_v1` (has `v` field — bump SAVE_VERSION + migrate if the format changes).
- Font: Tiny5 (Pixelify Sans' "5" looked like "S").

## Milestones
1. ✅ Core: dig/move/climb(ladders)/fall damage, oil, surface refill, faint + one-chance pack drop, basic village shop.
2. Ore crafting, workshop, first 4 gadgets, shared backpack slots.
3. Persistent placed gadgets + earthquakes.
4. Village growth + villager requests.
5. All layers (wet caves, crystal, magma) + hazards + gating gadgets.
6. Mystery + ending.
7. Polish + pacing check.
