# Deepward — fresh start brief (v5: roguelike + incremental)

> Paste-ready brief for building Deepward again from the ground up. Written 2026-12-27 after
> four rounds of Mathias's feedback. Old briefs: `PROMPT-v1.md` (ladders), `PROMPT-v4.md` (gravity rethink).
> Research behind it: `~/cc/gamedev-kb/research/mining-games.md` (incl. the roguelike-incremental section).

## What you are building

A **pixel-art, side-view mining game for the phone** (portrait, one thumb) that is two things at once:

- **Roguelike:** every dive is a short, fresh, random mine. Inside a dive you make choices
  (pick 1 of 3 boons) that combine into a different "build" each time, and a dive can go wrong.
- **Incremental:** between dives you pour ore into a big upgrade web. Numbers go up fast and
  visibly. Every dive buys something. The mine keeps getting deeper, harder and richer, and your
  pick keeps getting stronger to match.

The feeling to aim for: *"one more dive"*. Dives are short (about 1 to 2 minutes), the upgrade screen
always has something you can almost afford, and each dive shows you something you didn't have before.
Total length **3 to 5 hours to the ending**, then an optional harder ladder.

Think of the loop of Nodebuster (short session → big upgrade tree → next session clearly stronger),
the mining feel of Motherload/SteamWorld Dig, and the in-run picks of Deep Rock Galactic: Survivor.
Borrow ideas, not looks or names.

## Already decided with Mathias (do NOT change without asking him)

1. **Pixel art, side view, portrait phone, one thumb.** Floating thumb-stick on the screen; push
   into rock to dig. Keyboard (WASD/arrows) works too.
2. **No ladders. No rope.** Going home = tap **Return home**: the teleport charges for a moment
   (longer the deeper you are), you stand still, then you're in the village.
   The lamp keeps burning while it charges.
3. **Ore is the money.** There are no coins. Upgrades cost specific ores. The village keeps an
   **ore store**.
4. **Faint = you lose what's in your pack.** Lamp runs out, or hearts hit zero → you wake in the
   village with an empty pack. (Upgrades you already bought stay.)
5. **A new random mine every dive.**
6. **Readable everything.** System font, big, dark outline. Pixel font only for the title.
   Every number on screen must be instantly clear: "ORE 7/20" means 7 pieces of 20. No hidden
   slots/stacks maths. Short numbers (1.2k, 3.4M) once they get big.
7. **Real difficulty.** He found earlier versions "way too easy". Dives must be able to fail.
   No catch-up help, no infinite safety nets.
8. Gravity rock from v4 worked: **loose rock creaks ~1 s, then falls** when you dig out what
   holds it; it hurts. Keep it as one of the hazards.

## The core loop

```
VILLAGE  → spend ore on the upgrade web (always at least one thing to buy)
   ↓ Dive
DIVE (60–120 s) → dig, grab ore, pick boons, dodge hazards, decide when to go home
   ↓ Return home (keep the pack)  or  faint (lose the pack)
SUMMARY → what you got, new records, what's newly affordable → VILLAGE
```

### 1. Digging is a numbers race (the incremental heart)

- Every block has **hardness (HP)** and your pick has **power (damage per hit)** and **speed (hits/s)**.
  A block breaks when its HP runs out. Show a crack overlay; no hidden timers.
- **Hardness climbs with depth** (roughly ×1.25 every 10 m, with a big jump at each layer border).
  Your power climbs with upgrades and boons. The depth where your pick starts to feel slow is
  your current "edge", and pushing it is the game.
- Show your power vs the rock in front of you in plain words when it matters:
  "This rock: 3 hits" / "Too hard: 40 hits". Never a wall without a reason.
- **Layer gates:** each layer border is a band of very hard rock that needs a power level
  (or a special upgrade) to get through. Reaching a new layer is a milestone moment.

### 2. Ore and the pack

- Ore types climb with depth. Each layer adds one new ore, and that ore unlocks the next ring of
  the upgrade web. Suggested: Coal, Copper (soil) → Iron, Silver (stone) → Crystal (crystal caves)
  → Obsidian/Emberstone (magma) → Heartstone (the Heart).
- **Pack = pieces of ore, any mix**, e.g. 20 at start. Pack full → the ore crumbles, with a clear popup.
- Ore pops out with "+1 Copper" text, a sound note per ore, a little burst. Rich veins should feel
  like a jackpot.

### 3. The clock: lamp oil

- The lamp burns while you're underground (start ~75–90 s). Oil pockets and lost lanterns in the
  mine give some back.
- The oil bar has a **marker = oil the teleport home costs from here**. Below the marker → heartbeat,
  red bar, toast. That's the push-your-luck moment: go home now with a full pack, or push deeper.
- **Hearts** (3 to start) are the second gauge: falls of 3 m+ and falling rock cost hearts. Hearts
  don't refill during a dive.

### 4. Roguelike: boons inside a dive

- **Every 10 m of new depth** (and at rare relic crates) the game pauses and offers **pick 1 of 3
  boons**. They last for this dive only.
- Boons must **combine** (that's where builds come from), not just "+10% dig speed". Examples:
  - *Chain reaction*: breaking an ore breaks the touching ore of the same type too.
  - *Blast pick*: every 8th hit explodes in a 3×3.
  - *Magnet*: ore within 2 tiles flies into the pack.
  - *Rock eater*: falling rock that hits you gives oil instead of damage.
  - *Greed*: +1 ore from every ore block, but the pack is 5 smaller.
  - *Deep breath*: +20 s oil now; the teleport charges 50% slower.
  - *Gravel surfer*: you ride falling rock down instead of being hurt.
  - *Prospector*: ore glints through rock in a wide circle.
  - *Lucky strike*: 10% chance a block drops double.
  - *Second wind*: the first time you'd faint, you get 10 s of light instead (once).
- Aim for **25+ boons by the end**, with **tags** (Blast, Ore, Light, Rock, Speed) and a few boons
  that grow stronger the more of a tag you hold. Some boons are **unlocked in the upgrade web**, so
  incremental progress widens the roguelike pool (content, not just power).
- **Risk offers:** some depth milestones offer a *cursed* choice ("double ore this dive, but rock
  falls twice as often"). Optional, never forced.

### 5. Hazards (introduced one layer at a time, always telegraphed)

- Soil: loose gravel (creaks, then falls). Open caves → fall damage.
- Stone: boulders (heavier, 2 hearts), hard-rock seams.
- Crystal caves: gas pockets (hiss, then a short burn; your lamp ignites them).
- Magma: heat that drains oil faster near lava, lava that flows into dug space.
- The Heart: tremors that shake loose rock across the screen every so often.

Every hazard gets **a warning you can see AND hear** at least ~1 s before it hurts.

### 6. Incremental: the upgrade web (between dives)

- One big **web/tree on a scrollable screen**, ~60–80 nodes in 4–5 branches:
  **Pick** (power, speed, crits), **Lamp** (oil, light radius, ember reserve), **Pack** (size, magnet,
  double drops), **Gear** (hearts, boots, helmet, teleport charge speed), **Boons** (unlock new boons,
  more choices per offer, rerolls).
- **Costs are ore recipes** ("6 Coal · 2 Copper"), written in words, with what you have in brackets
  and the missing part in red. Costs grow ~×1.5–1.8 per level, and later levels switch to deeper ores.
- **Pacing rule: every dive buys at least one thing in the first hour.** Early nodes are cheap and
  many; later nodes are big and few.
- **Milestones** (first time at 25 m, first Crystal, 100 ore in one dive, faint-free streak...)
  give a permanent small bonus and a line of story. Show them as a little list with ticks.
- **Village grows as you upgrade**: new buildings appear (smelter, lamp shop, boon shrine). It's
  the visible scoreboard of the incremental layer.
- Optional later (step 6+): **one automation building**, e.g. a drill rig that brings back a few ore
  of your best layer after every dive. Small, never replaces diving.

### 7. Ending + after

- Five layers to the **Heart** at the bottom (~200 m). Breaking the Heartstone = ending scene
  (short, earned, in pixel art) around the 3–5 h mark.
- After the ending: **Heat levels** (deeper start hardness, less oil, more hazards, better ore),
  each with a badge. This is the "keep playing" ladder, not more grind.
- A small story thread (an old miner's journal pages found in the mine, one per milestone) gives
  a non-power reason to dive again.

## Pacing targets (check with a robot bot, see below)

| Moment | Target |
|---|---|
| First dive length | 60–90 s |
| Purchases after dive 1 | 1–2 |
| First boon offer | within the first dive (10 m) |
| Layer 2 (stone) | ~15 min |
| Layer 3 (crystal) | ~45 min |
| Layer 4 (magma) | ~90 min |
| Layer 5 (Heart) | ~150 min |
| Ending | 3–4 h for a decent player |
| Faint rate for a careless player | 30–50% of dives |

## Tech (keep what worked)

- Vanilla HTML/CSS/JS, ES modules, **no build step**. PWA (manifest, service worker, works offline),
  GitHub Pages at `bordingcode.github.io/deepward` (repo BordingCode/deepward, branch master).
- **Start the code over**, but reuse the proven pieces from the current version where they fit:
  procedural pixel art at boot (`art.js`), low-res canvas + crisp integer upscale + banded light
  (`render.js`), the thumb-stick input, the gravity-rock code, `tools/bump.sh` + versioned imports +
  `cache:'reload'` service worker, the hub-stats tracker snippet.
- Keep the **simulation pure** (no DOM) so it runs in node tests and in a **pacing robot**: a script
  that plays hundreds of dives with simple strategies and reports dive length, ore per dive, buys per
  dive, time to each layer, faint rate. Tune numbers with it, not by feel alone.
- All balance numbers in one data file. Save in localStorage with a version number; a new save
  version = fresh start (tell Mathias).
- Debug handle `window.__dw` (state, teleport, give ore, set oil, unlock nodes).

## Build order (stop after each step: send Mathias the link and wait for his feedback)

1. **Core dive + numbers race:** hardness vs pick power, ore, pack count, oil + marker, Return home
   (charging teleport), faint, summary, ore store, a small first upgrade web (~15 nodes). Layer 1 only.
   *Stop: feel-test.*
2. **Boons:** pick 1 of 3 every 10 m, ~12 boons with tags, rerolls in the web. *Stop.*
3. **Layers 2–3 + their hazards + gates**, web grows to ~40 nodes, milestones list. *Stop.*
4. **Village growth + journal story + layers 4–5.** *Stop.*
5. **The Heart + ending + Heat levels.** *Stop.*
6. **Polish:** juice, sounds, pacing robot pass over the whole game, optional drill rig.

## Rules for the builder

- Read `~/cc/gamedev-kb/INDEX.md` and `research/mining-games.md` first.
- **Present a plan for the step and wait for Mathias's "go"** before coding.
- Mathias is not a developer: explain in plain words, no jargon.
- Verify every step in a real browser at phone size with screenshots (fresh local port each round),
  `node --test` green, then `tools/bump.sh`, commit, push, and check the live site loads the new version.
- Update the project `CLAUDE.md`, the Bording Hub entry and the KB after each step.
- Don't soften difficulty without asking him.
