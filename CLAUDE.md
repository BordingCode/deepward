# Deepward — project notes

Pixel-art side-view mining game (phone-first PWA). **Current brief: `PROMPT.md` (v4 rethink, 2026-12-27).** Old brief: `PROMPT-v1.md`.
Read `~/cc/gamedev-kb/INDEX.md` before changing game code.

- Vanilla ES modules, no build. `js/world.js` + `js/gen.js` are a pure sim (no DOM) — test with `node --test tests/`.
- `js/art.js` draws ALL pixel art in code at boot. `js/render.js` draws world → low-res canvas → crisp upscale; light is a half-res darkness canvas with banded cut-outs.
- Debug: `window.__dw` (`state()`, `run`, `meta`, `tp(x,y)`, `give(ore,n)`, `oil(v)`, `coins(n)`, `reel(true|false)` = hold/release the rope, `hold('down')`).
- **Deploy:** run `tools/bump.sh` (bumps every `?v=` + SW cache together), then commit + push. Live at https://bordingcode.github.io/deepward/
- Save key `deepward_save_v3` = `{v:3, meta, run}` (meta = coins/tree/stats; run = current dive or null). v1/v2 saves are discarded (v4 step 1 = fresh start).
- Title font: Tiny5 (Pixelify Sans' "5" looked like "S"). All other text: system font.

## Design (changed after Mathias's first playtest, 2026-12-27)
- **New random mine every dive** (roguelite). Coins + skill tree persist (`meta`).
- **No ladders** (he disliked them). v4: NO wall-clinging either — you stand only on solid ground; you can step up a 1-tile ledge; open caves = falls.
- **Rope = HOLD the button** (or R/Space): winches you along your real tunnel (BFS path); let go = you hang there (can dig sideways/up, press up to shimmy slowly, down to let go). Oil keeps burning. Oil bar's white marker = oil the trip home costs.
- **Gravity (v4):** GRAVEL (soil) and BOULDER (stone/deep) are loose: when the tile under them opens they creak 1 s (shake + dust + sound), then fall; stacks follow in 0.12 s. A hit costs 1 heart (2 if it fell 3+ m) minus Steel helmet. Fallen rock can BLOCK the rope: button turns red, the rope only pulls you to the rock face, dig through or find another way up.
- **Oil pockets** (+25, glowing amber tile) and **lost lanterns** (+15, walk into them) refill the lamp. Lamp = 110 s.
- **Faint = whole pack lost.** Reel home = auto-sell.
- **Skill tree** (data `TREE` in data.js, effects in `perks()` in world.js): Lamp / Pick / Pack / Rope. Tempered pick gates deeprock (62 m+).
- **Text: system font, big, outlined** — he found the pixel font hard to read. Pixel font only for the title.

## Difficulty (v3, 2026-12-27 — Mathias: "way too easy")
90 s oil, reel 2 m/s, digs ×1.4 slower, falls hurt from 3 m (7 m = faint), 4 pack slots, tree prices ×1.6, more caves.
Robot check (straight-down digger, 30 mines): reaches the 62 m deeprock wall at ~50 s with ~6 s slack; reckless faint rate 7/30.
He wants REAL difficulty — don't soften without asking.

## v4 build order (PROMPT.md)
1. ✅ Gravity + tunnel-rope (2026-12-27) — waiting for Mathias's feel-test before step 2.
2. Run upgrades (pick 1 of 3). 3. Gadgets + reshaped tree. 4–5. Layers. 6. Heart/ending. 7. Polish + pacing bot.

## Old milestones (v1–v3)
1. ✅ Core loop (v2: rope, fresh mines, skill tree, readable text).
2. Gadgets branch + crafting from specific ores (dynamite, flares, scanner, grappling hook).
3. In-run hazards (cave-ins, gas, earthquakes) with clear warnings.
4. Village growth + villager requests.
5. Deeper layers (wet caves, crystal, magma) + their gates in the tree.
6. Mystery + ending.
7. Polish + pacing check.
