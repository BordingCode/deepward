# Build prompt: DEEPWARD v4 — the rethink

Rework my game **Deepward** in `~/cc/deepward` (live at https://bordingcode.github.io/deepward/,
repo BordingCode/deepward). Before anything else, read:
1. `~/cc/deepward/CLAUDE.md`: how the project works, and what I already decided.
2. `~/cc/gamedev-kb/INDEX.md`, especially **`research/mining-games.md`** (written for this rethink),
   `research/stakes-that-matter-fair-failure.md` and `research/run-variety-and-meta-progression.md`.

Use my `game-designer` agent to pressure-test the design, and my `playtester` agent to verify
each milestone in a real browser.

## Why we're rethinking
The current version works, but it is **too easy and every dive feels the same**. Making the
numbers harsher didn't fix it. The real problem: the only decision in a dive is "when do I press
Reel up". Digging is just holding a direction. You can cling to any wall, so the route you dig
never matters. Nothing in the mine reacts to what you do, and every run plays the same apart
from the map. The research shows great mining games turn digging into **a steady stream of
small decisions**. That is the goal of this version.

## What stays (I decided these, don't undo them)
- Pixel art, side view, portrait phone, one-thumb floating stick. I said the controls and miner
  size are OK.
- **A new random mine every dive** (roguelite). Coins and the skill tree carry over.
- **No ladders.** I dislike them.
- **The rope gets me home automatically**, so I never have to climb all the way by hand.
- **Fainting loses the whole pack.**
- **A skill tree bought with coins** between dives.
- **Readable text**: big, outlined system font. Pixel font only for the title.
- **Real difficulty.** I said the game was "way too easy". Losses must sting but always be fair
  and warned (telegraphed). Never add hidden catch-up help.
- A 3–5 hour game with a real ending at the bottom.
- Keep the code that works (renderer, pixel art, lighting, tests, save, deploy) and change the
  rules around it.

## The new core: five ideas from the best mining games

### 1. Gravity: your digging moves the mine (Mr. Driller, Boulder Dash)
- **Loose rock** (boulders, gravel) falls when you dig out what holds it up. Before it falls it
  always **creaks and drips dust for about a second**, so you can step aside. Falling rock
  crushes you (costs hearts), fills tunnels and can **block your rope's way home**.
- Every dig becomes a small decision: *what's above this?*
- Rock that falls also lands on things: it can break open gas pockets, plug water, or crush
  creatures. Make the systems touch each other (Spelunky: everything follows the same rules).

### 2. Your tunnel is your way home (SteamWorld Dig)
- **Remove wall-clinging.** You can step up a ledge 1 tile high, nothing more. Going up means the
  rope.
- **The rope runs along the tunnel you actually dug.** **Hold Reel up** to be winched up along it,
  and let go to stop (so it's also how you climb short bits). The automatic trip home stays.
- If a rockfall blocks the tunnel, the rope can't pass, and you must dig a new way before you
  can reel home. A careless tunnel can trap you. A careful one is a safe highway.
- The oil marker ("what the trip home costs") stays. It now follows the *real* rope route, so it
  jumps when your tunnel collapses. That's a great tense moment.

### 3. An interesting clock (Dome Keeper, Mr. Driller)
- Lamp oil is still the clock, but there are **oil pockets and lost lanterns in the mine** to
  refill from. Where they are shapes your route: "do I detour to that glow?"
- Add a **second gauge, hearts**, lost to rockfalls, falls and hazards (like Motherload's hull).
  Two gauges that drain for different reasons give richer risk than one.
- Hazards, introduced layer by layer, each with a clear warning: **gas pockets** (green shimmer;
  the lamp ignites them, so blasting from a distance is the trick), **water** (seeps first, then
  floods downward), and later **critters** that snuff out light.

### 4. Choices inside every dive (Deep Rock Galactic: Survivor, Balatro)
- At **depth milestones** (every ~15 m) and at found **relic crates**, offer **pick 1 of 3 run
  upgrades** that last only for this dive. They should change how you play, and some should
  combine. Examples: "Every 8th dig is a small blast", "Gas refills your lamp", "Gold is worth
  ×2 but oil burns 20% faster", "Rockfalls you dodge give +2 s of oil", "Your rope can't be
  blocked once".
- Aim for 20+ run upgrades by the end, with clear synergies, so each dive tells its own story.
- **Gadgets** are limited tools (like Spelunky's bombs and ropes), bought in the village before
  a dive and occasionally found. They take **pack slots, shared with ore**, so choosing between
  gadgets and ore space is a real decision. Start with: **dynamite** (3×3 blast; triggers
  rockfalls and gas, which is dangerous and useful), **flare** (throw it to light and reveal an
  area), **support beam** (stops a rockfall above it), and **oil flask** (+20 s).

### 5. The skill tree unlocks OPTIONS more than numbers
- Keep the coin-bought tree, but reshape it so most nodes **unlock new things**: new gadgets in
  the shop, new run upgrades added to the pick pool, **starting kits** (pick one each dive: for
  example Demolition kit = 2 dynamite and a weaker lamp; Prospector = ore glints but a smaller
  pack). Fewer flat stat boosts.
- Prices should let **every dive buy something** (no grind walls), roughly one node per 1–3
  dives early on.

## Structure: layers, landmarks, ending
- **Layers** of about 40–60 m, each adding one new idea: Soil (gravity basics) → Stone (gas) →
  Wet caves (water) → Crystal (critters, light puzzles) → Magma (heat) → **the Heart**.
- Each layer has a **landmark** you can see coming: a lost miners' camp, an old machine, a sealed
  door. Reaching one gives a story fragment and unlocks something in the tree. This gives each
  dive a clear goal (SteamWorld Dig) and a reason to go deeper that isn't just money (light
  mystery, told in short notes).
- Mines are generated from a seed but should feel **hand-made**: mix in small hand-designed
  chunks (Spelunky's room templates) such as a boulder trap, a gas cave with an oil pocket
  behind it, or a collapsed camp.
- **Ending:** reach the Heart at the bottom and resolve the mystery. Afterwards, an opt-in harder
  mode ladder (my other games call it "Heat") for anyone who wants more.

## Feel (A Game About Digging a Hole)
The plain act of digging must feel great: chunky debris, a tiny screen nudge, a crisp crack
sound by material, ore popping into the pack with a pleasant note. Rockfalls should rumble,
and the creak warning should be unmistakable (sound + dust + tile shake). Keep sounds pleasant,
never harsh.

## Build order (each step tested in a browser with screenshots, then pushed live)
1. **Gravity + tunnel-rope.** Loose rock with warnings, no wall-clinging, hold-to-reel along the
   real tunnel, a blocked rope when the tunnel collapses, the second gauge (hearts) made
   meaningful, and oil pockets to route toward. *Stop here and send me the link to feel-test.*
   This is the heart of the new game.
2. Run upgrades: pick 1 of 3 at depth milestones and relic crates (first 10–12, with synergies).
3. Gadgets in pack slots (dynamite, flare, beam, flask) + the reshaped skill tree with
   unlocks and starting kits.
4. Layers 2–3 (gas, water) with their hazards, landmarks and hand-made chunks.
5. Layers 4–5 (critters, heat) + more run upgrades (20+).
6. The Heart: mystery, ending, Heat ladder.
7. Polish + pacing check: use a headless bot (like the one in the last session) to check that
   dives last about 3–5 minutes, a full game about 3–5 hours, and that there are no grind walls.

## Rules for working with me
- Show me a short plan for step 1 first and **wait for my "go"**.
- Test every step in a real browser (phone size) and show me screenshots. Use a fresh port for
  local testing (port 8811 is taken by another game on this machine).
- Keep `node --test tests/` green. The game rules live in `js/world.js` with no DOM, so test
  them headless.
- Deploy: run `tools/bump.sh`, then commit and push. Check that the live site updated.
- Old saves: bump the save version and start fresh (tell me).
- Update `CLAUDE.md`, the Bording Hub description (`~/cc/bording-hub/index.html`) and the
  knowledge base when you learn something new.
