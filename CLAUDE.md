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
- Tests: `node --test tests/` (59 tests).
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

## v6 (2026-12-28, after Mathias finished v5 in < 1 h: "too easy", wants more story + after-ending + Heat + variety + polish; costs were easy to miss)
- **Harder:** LAYER_MUL 2.0 (was 1.7), lamp 70 s, gas fuse 0.8 s, COST_MUL 1.45 on every recipe. **The Heart fights back** (`updateHeartBoss`): wakes when you're in its chamber, beats every 4/3.2/2.4 s (phase by hp), each beat drops roof cinders (one right above you, creaks first); phase 2+ drains light ×1.3.
- **Prices under every tree tile** (`.tn .tc`, green = enough, red = short).
- **Story:** `PEOPLE` (Old Tobb, Brann, Pip, Biscuit the cat) — one line on the summary card after each dive, by `storyStage` (0–8); faint lines. `PAGES` = Orla's 12 lost pages (T.PAGE tile, one per dive at its depth, lost if you faint), listed in the journal tab. Orla = Tobb's sister, went for the Heart before you.
- **After the Heart** (`meta.heartBroken` → `gen opts.deep`, mine is 282 deep): Heart gone, gate under its floor (head5), **The Hollow** (202–239, huge caves, Glowroot), gate 240 (head6), **The Dark** (242–281: lamp ×1.4 drain, light radius 3 + Sun lens; Sunstone gives +3 s light). **The First Lamp** at 274 m: hit it to feed 1 Sunstone per hit from the pack, 30 in one dive → ending 2 (`kind 'lamp'`, `meta.lampLit`). Biscuit sits beside it. Deep upgrades cost ONLY root/sun (players start deep via waystones and never go back up).
- **Heat:** `HEAT_RULES` one rule per level (hard rock / short wick −15 s / restless rock / no lanterns / thin skin −1♥) + tougher rock, more ore each level. Goal = the current final thing (Heart, or the Lamp once broken). Beating Heat N unlocks boon pool `heatN` (Firefly, Mole, Earthshaker, Gold rush, Biscuit's luck) + a flag on the village bunting.
- **Variety:** `ROOMS` one rare room per dive (from dive 4): ore vault / old camp / the mole (trade a boon for 8 ore, "No thanks" button). `EVENTS` from dive 6 (rich seams, quiet mine, stale air, Biscuit came along). New boons Thrifty, Deep diver, Mender.
- **Polish:** villagers stroll on the surface (`WALKERS` in render.js), drips + deep hum, landing dust, gate-break flash, pack counter bump.
- Pacing robot: `node tools/pacing.mjs 6 700 skilled` (dodges 80% of hazards, hunts ore wider — closer to Mathias). Skilled median: Heart ~190 min, First Lamp ~300 min. Mathias played ~2.5–3× faster than the robot in v5 → expect ~75 min / ~2 h for him.

## Pacing (robot, 2026-12-27, 5 careless players, median)
Stone 12 min · Crystal 48 · Magma 88 · Heart 135 · ending ~190 min (range 114–272). Dives 60–140 s. 1–3 buys per dive home. Robot faint rate is high (50–80%: it ignores hazards); a careful human should faint far less.

## Chapter 2: The Black Sea (2026-12-28, Mathias: "a whole new world afterwards with another type of incremental game")
Unlocked by `meta.lampLit` (lamp ending → "Through the door ⛵"; also title + village buttons). Own save `deepward_sea_v1`. Clean new chapter: one currency **Light ✹**.
- `js/sea-data.js` (all numbers/words), `js/sea.js` (pure sim: `stepSea(s, dt, target)`), `js/sea-render.js` (top-down pixel sea on the shared canvas, half-res darkness), `js/sea-main.js` (HUD `#seahud`, docked sheet `#sea-sheet`, Orla note/bottles `#seanote`, town view `#town`, sunrise).
- Loop: hold a finger = boat sails there. 6 islands: Light it (✹) → machine makes ✹/s into the island store (cap = 75 s) → sail it home (hold) → dock banks it + buys Oars/Hold/Lantern/Hull. Old Pier unlocks **Light lines** (50%/100% straight home = the idle step). Spire ×1.5 all, Fog Bank clears fog + lantern ½ drain. **Sun Isle** = carry ✹30k in ONE trip ("Load light" at the dock) through eel water → SUNRISE ending.
- Stakes: dark water drains the lantern (out = towed home, cargo lost); eels ripple 1.1 s then bite (−1 hull, −25% cargo; 0 hull = towed). Tied up at any island = sheltered. Offline: islands keep making ✹ up to 8 h.
- Village grows: `buildSurface({town, dawn})` hill houses per island lit; `R.drawTown(t, dawn)`; villager line per island (`TOWN_LINES`).
- Robot: `node tools/sea-pacing.mjs 4 0.7` → Sun Isle ~65 min (plays perfectly; a human ~1.5 h). Debug `window.__sea` (`s`, `give`, `tp`, `lightAll`, `town`, `sunrise`).
- **New game** (title) wipes the mine AND the sea.
- **Glow fish** (Mathias: "long waiting time, can I speed up farming manually?"): up to 14 drift in dark water; sailing through scoops ✹ into the hold = max(4, 4 s of total ✹/s) × (1 + 2·danger). Active play beats waiting; eels + lantern are the price.
- **Never stuck** (Mathias spent his 30 ✹ on Hold first): with no island lit, the bank refills to 30; dock upgrades hidden until Moss Isle is lit; `#sea-goal` line ("Light Moss Isle", "Bring the light home", "Collect ✹ at …") + arrow guide the first 3 islands.

### Black Sea v2 (2026-12-28, Mathias: Valley "boring and one dimensional" → build the depth plan into the sea)
- **Each island works differently** (task block in its sheet, live meters by id): Moss = harvest the bloom at its peak (6 s pulse, brightness² × 40 s of output, regrows 18 s) · Kiln = stoke (+0.14±0.06 heat, ×1→×3 output, past the line it CRACKS for 35 s) · Reef = nets fill while away, haul them; after 40 s 1.5%/s chance they tear · Pier = buy lantern buoys, drop them (HUD button) in dark water = permanent light r36 · Spire = aim a ×2 beam at ONE island (replaces ×1.5 all) · Fog Bank = bellows blow fog away (+8 s a pump, max 180).
- **2 build slots per island**: lamp tower (light ×1.5 radius) / big store (cap ×2) / eel trap (no eels within 150) / jetty (load ×3 + mend hull) / glow pond (fish gather).
- **Crew** join when their island is lit (Pip fish ×1.5, Brann +1♥/20 s, Biscuit eel warning ×1.5, Tobb lantern −30% drain), 2 seats, swap at the dock.
- **Boat parts** from wrecks (pick 1 of 2; `s.offer` pauses the sim), 2 fitted: sail, harpoon (spears an eel every 6 s, drives off the Old One), wide net, big lantern, iron hull.
- **Sea events** every 60–110 s once an island is lit: wreck (first one early after island 2), storm (22 s push), glow-fish swarm.
- **The Old One**: north of y 470 in the dark it hunts the boat, rings a 1.3 s warning, lunges (−2♥, −40% cargo), can't enter light.
- **Sail again** (dock, after sunrise) restarts only the sea. Robot `node tools/sea-pacing.mjs 6 0.5` → Sun Isle ~50 min (tasks ≈ 25% faster than `notasks`). Debug `__sea.event()`, `__sea.wreck()`.

## Chapter 3: The Valley (2026-12-28, after Mathias finished the Black Sea: "another extension" + earlier "too simple": wanted islands that differ, trade-offs, events, crew)
Unlocked by `sea.sunLit` (sunrise ending → "Into the valley ☀"; title button). Own save `deepward_valley_v1`. Town-builder through the seasons on a fixed 12×22 tile map (`makeMap(7)`: river, forests, rocks, 6 ruins, Sun Hill at the top, village at the bottom, frost elsewhere).
- `js/valley-data.js` (numbers/words), `js/valley.js` (pure sim), `js/valley-render.js` (top-down pixel tiles, 4 season palettes, snow/leaves, frost), `js/valley-main.js` (HUD `#valhud`, tap-a-tile sheet `#val-sheet`, ruin/merchant cards `#val-offer`, notes `#val-note`, MIDSUMMER ending).
- Goods: food / wood / stone (+ people). **Placement matters**: field ×1.5 by the river, mills ×1.3 fields around, fisher/woodcutter/quarry scale with river/forest/rock neighbours. Buildings need workers (built order gets staff first); houses give room. **Winter**: fields stop, houses burn wood; no food or no wood → people leave. Frost: lamp posts clear r 3.6. Storehouses raise the 120 cap (the bell needs 500 wood + 600 stone + 60 people).
- **Helpers** (one per building): Pip food ×2, Brann wood/stone ×2, Tobb +4 room, Orla (first lamp) +2 frost radius, Biscuit (first ruin) no rats + storage. **Ruins**: pick 1 of 2 relics (trade-off). **Events** each season (from year 2): flood, sunny, rats, wolves (3 lamps stop them), travelers, merchant trade, hard frost.
- **Storage is shown** (Mathias: "you cannot get more than 120"): chips read "119/120", "full" + amber line "Stores full (120) · build a Storehouse: +100"; anything costing more than the stores hold says "Stores hold only N. Build Storehouses."
- **Never stuck without wood** (Mathias got stuck): idle people gather sticks (0.015 wood/s each, less than a house burns in winter), and tapping a forest = "Chop wood +3" (rock = "Pick stone +2").
- Robot `node tools/valley-pacing.mjs 1` → bell ~55 min. Debug `window.__val` (`s`, `give`, `tap`, `revealAll`, `ring`, `season`). Local server skips the SW (localhost) so edits show without cache clearing.

### Valley v2 (2026-12-28, Mathias: "make the valley less boring too")
- **Wishes**: from year 1 summer, each season one villager wishes for one concrete thing (`s.wish` {kind build/good/people/ruin}; chip `#val-wish` with face + progress). Granted in time → `offer.kind 'gift'` pick 1 of 2 (`GIFTS`: goods, or +10% food/wood/stone for good → `s.boost`). Missed = nothing (just lost). Good-wishes are never already met.
- **Wolves** (winter, runtime `s.wolves`): come from the frost edge toward the nearest building; **tap one** (`scareWolf`, r 1.2 tiles, checked before tile select) to chase it off; any lamp within 2.2 tiles scares it. Reaching a building: house/village −1 person, field/store −12% food, and the building stops 30 s (`s.spook`, red "!"). Rate rises with the year; the "wolves" event = big pack; law Night watch halves.
- **Spring council** (year 2+): `offer.kind 'law'` pick 1 of 2 `LAWS`, each with a price (Long days, Feast days, Stone first, Shared hearths, Night watch, Big families, Lamplighters, Smiths' guild). Listed on the village tile.
- **Sun Bell in 3 parts** (`s.bell` 0–3, `BELL_PARTS`): Foundation 300 stone (the hill "building") → Tower 700 wood + 400 stone → The bell 120 **bronze** + 70 people. **Forge** (after the foundation, 2 workers) turns wood+stone → bronze (4th good chip `#val-bronze`).
- "Build a new valley" on the ending + village tile once done. Robot `node tools/valley-pacing.mjs 1 0.6` (2nd arg = wolf alertness) → bell ~44 min. Debug `__val.wolf()`, `__val.wish()`, `__val.V`.
