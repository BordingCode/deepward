# Deepward — project notes

Pixel-art side-view mining game (phone-first PWA). **Current brief: `PROMPT.md` (v5 FRESH START: roguelike + incremental, 2026-12-27) — not built yet; the code in js/ is the v4 game.** Old briefs: `PROMPT-v1.md`, `PROMPT-v4.md`.
Read `~/cc/gamedev-kb/INDEX.md` before changing game code.

- Vanilla ES modules, no build. `js/world.js` + `js/gen.js` are a pure sim (no DOM) — test with `node --test tests/`.
- `js/art.js` draws ALL pixel art in code at boot. `js/render.js` draws world → low-res canvas → crisp upscale; light is a half-res darkness canvas with banded cut-outs.
- Debug: `window.__dw` (`state()`, `run`, `meta`, `tp(x,y)`, `give(ore,n)`, `oil(v)`, `coins(n)`, `recall()` = tap Return home, `store({coal:5})` = add ore to the store, `hold('down')`).
- **Deploy:** run `tools/bump.sh` (bumps every `?v=` + SW cache together), then commit + push. Live at https://bordingcode.github.io/deepward/
- Save key `deepward_save_v4` = `{v:4, meta, run}` (meta = ore store/tree/stats; run = current dive or null). Older saves are discarded.
- Title font: Tiny5 (Pixelify Sans' "5" looked like "S"). All other text: system font.

## Design (changed after Mathias's first playtest, 2026-12-27)
- **New random mine every dive** (roguelite). Coins + skill tree persist (`meta`).
- **No ladders** (he disliked them). v4: NO wall-clinging either — you stand only on solid ground; you can step up a 1-tile ledge; open caves = falls.
- **NO ROPE (Mathias, 2026-12-27: "you should just be teleported back up").** Tap **Return home** (or R/Space): you stand still while the teleport charges, 1.5 s + 0.06 s per metre (60 m ≈ 5 s), then you're on the surface. Oil burns and rocks can still hit you while charging; tap again to cancel. Oil bar's white marker = oil the charge costs. Tree "Tuned beacon" charges 25%/level faster.
- **Gravity (v4):** GRAVEL (soil) and BOULDER (stone/deep) are loose: when the tile under them opens they creak 1 s (shake + dust + sound), then fall; stacks follow in 0.12 s. A hit costs 1 heart (2 if it fell 3+ m) minus Steel helmet. Fallen rock fills tunnels and buries lanterns.
- **Oil pockets** (+25, glowing amber tile) and **lost lanterns** (+15, walk into them) refill the lamp. Lamp = 90 s (back from 110 when the rope went: the trip home got ~25 s cheaper).
- **Faint = whole pack lost.** Home = the pack goes into the village **ore store**.
- **NO COINS (Mathias: "it should be the materials who can be used to upgrade").** Every tree level costs an ore recipe (`TREE[].costs` = `{coal:6, copper:2}` etc.), climbing coal/copper → iron → silver (50 m+) → gold (66 m+, needs Tempered pick).
- **Pack = pieces of ore, any mix** (20 base; More pockets +5/level, Ore sacks +10/level). HUD shows `ORE 7/20` + a coloured count per ore — he found the old slots×stacks numbers confusing.
- **Skill tree** (data `TREE` in data.js, effects in `perks()` in world.js): Lamp / Pick / Pack / Gear. Tempered pick gates deeprock (62 m+).
- **Text: system font, big, outlined** — he found the pixel font hard to read. Pixel font only for the title.

## Difficulty (v3, 2026-12-27 — Mathias: "way too easy")
90 s oil, reel 2 m/s, digs ×1.4 slower, falls hurt from 3 m (7 m = faint), 4 pack slots, tree prices ×1.6, more caves.
Robot check (straight-down digger, 30 mines): reaches the 62 m deeprock wall at ~50 s with ~6 s slack; reckless faint rate 7/30.
He wants REAL difficulty — don't soften without asking.

## v4 build order (PROMPT.md)
1. ✅ Gravity (2026-12-27). Then on his feedback: rope → teleport home, coins → ore recipes, pack = simple ore count. Waiting for his feel-test before step 2.
2. Run upgrades (pick 1 of 3). 3. Gadgets + reshaped tree. 4–5. Layers. 6. Heart/ending. 7. Polish + pacing bot.

## Old milestones (v1–v3)
1. ✅ Core loop (v2: rope, fresh mines, skill tree, readable text).
2. Gadgets branch + crafting from specific ores (dynamite, flares, scanner, grappling hook).
3. In-run hazards (cave-ins, gas, earthquakes) with clear warnings.
4. Village growth + villager requests.
5. Deeper layers (wet caves, crystal, magma) + their gates in the tree.
6. Mystery + ending.
7. Polish + pacing check.
