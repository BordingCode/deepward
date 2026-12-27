# Deepward — project notes

Pixel-art side-view **roguelike + incremental** mining game (phone-first PWA). **Current brief: `PROMPT.md` (v5 fresh start, 2026-12-27) — BUILT (all 6 steps in one go, Mathias said "build it all").** Old briefs: `PROMPT-v1.md`, `PROMPT-v4.md`.
Read `~/cc/gamedev-kb/INDEX.md` before changing game code.
**Mathias rule: very little text — less is more.** Short phrases, no paragraphs on screen.

## Code map (vanilla ES modules, no build)
- `js/data.js` — ALL numbers + content: tiles, 5 layers, gates, veins, tuning, upgrade web `TREE` (57 nodes, ore-recipe costs written `C('coal 4', ...)` one string per level), `BOONS` (37 incl. 4 cursed), `MILESTONES` (16) + `JOURNAL` (Mara Fenn's 16 pages), Heat mods.
- `js/meta.js` — between-dive state (pure): ore store, tree, `perks(meta)` (everything the web + milestones change), smelter, start options (waystones), milestones, `mergeMeta` for loading.
- `js/world.js` — ONE dive (pure sim): hits-vs-toughness digging, `refresh(w)` → `w.s` derived stats from perks+boons, boon offers (`w.offer` pauses `step`), gravity rock, gas, lava, tremors, blasts, Heart, teleport home, faint, run save/load.
- `js/gen.js` — mine generation per seed + opts {heat, seams, lanterns, crates, start}.
- `js/art.js` — all pixel art drawn in code; `buildSurface(built)` = village that grows (smithy/lamp shop/store/workshop/shrine/smelter/rig/waystone; lit after the ending).
- `js/render.js` — low-res canvas + crisp upscale, banded half-res light, per-layer darkness/tint, "3 hits" label, cracks, `drawEnding(t)`.
- `js/icons.js` — 12×12 pixel icons per upgrade node (`MAP` id → icon + accent).
- `js/main.js` — input, HUD, boon cards, summary, village tabs (Upgrades = visual icon tree per branch via `treeLayout`, tap a tile → card + Buy in the sticky dive bar / Milestones & journal + smelter + Heat), ending.
- `tools/pacing.mjs` — **pacing robot**: plays the whole game (dives + buying). `node tools/pacing.mjs [players] [maxDives] [careful|careless]`.
- Tests: `node --test tests/` (29 tests).
- Debug: `window.__dw` — `state()`, `run`, `meta`, `tp(x,y)`, `give(ore,n)`, `oil(v)`, `store({coal:5})`, `recall()`, `hold('down')`, `unlock(true|false)` (max/clear whole web), `offer()`, `heart()` (teleport next to the Heart), `village()`.
- **Deploy:** `tools/bump.sh` (bumps every `?v=` + SW cache), commit, push. Live: https://bordingcode.github.io/deepward/
- Save key `deepward_save_v5` = `{v:5, meta, run}`. v1–v4 saves are deleted (title says old saves start fresh).

## Design (Mathias's fixed decisions — don't change without asking)
Pixel art, portrait, one thumb · **no ladders, no rope**: Return home = charging teleport (1.5 s + 0.05 s/m) · **ore is the money**, no coins · **faint = lose the pack** · new mine every dive · readable numbers ("ORE 7/20", "3 hits", oil in seconds) · **real difficulty** (he found old versions "way too easy") · gravity rock creaks 1 s then falls.

## How v5 works
- **Numbers race:** tile hp × `hardAt(d)` (×1.25 per 10 m, ×1.7 per layer) vs power (×3 per pick head tier, +25%/Sharpen level) and speed (4 hits/s base). Gates at 40/80/120/160 m need pick head tier 1–4.
- **Layers:** Soil (coal, copper, gravel) → Stone (iron, silver, boulders 2♥) → Crystal Caves (crystal, gas: hisses 1 s when your lamp is within 1 tile, then burns 1♥) → Magma (emberstone, lava: waits 1 s then flows into opened space; standing on it burns 1♥/1.2 s; never swallows the player; heat near lava ×1.5 oil) → The Heart (heartstone, tremors every ~20 s shake rocks loose) → the 3×3 Heart at 196 m (shared hp; breaking it = ending, +25 heartstone, Heat 1 unlocked).
- **Boons:** offer every 10 m of new depth (+ relic crates, + gate blessing, + blessed start). 12 start boons; shrines add 4–5 each; Dark altar adds cursed cards. Tags: Blast/Ore/Light/Rock/Speed, some scale with tag count.
- **Waystones** (Gear) let dives start at 42/82/122/162 m. **Drill rig** = the one automation building. **Smelter** 6:1 up the ore chain.
- **Heat 1–5** after the ending: tougher rock, faster lamp, more hazards, more ore; badge per Heat.

## Pacing (robot, 2026-12-27, 5 careless players, median)
Stone 12 min · Crystal 48 · Magma 88 · Heart 135 · ending ~190 min (range 114–272). Dives 60–140 s. 1–3 buys per dive home. Robot faint rate is high (50–80%: it ignores hazards); a careful human should faint far less.
