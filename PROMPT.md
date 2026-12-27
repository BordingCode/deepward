# Build prompt: DEEPWARD — a pixel-art mining game

Build me a new private hobby game called **Deepward** in `~/cc/deepward`
(new GitHub repo under BordingCode, hosted on GitHub Pages). Before designing
anything, read my game-dev knowledge base at `~/cc/gamedev-kb/INDEX.md`.
Use my `game-designer` agent to deepen the design and my `playtester` agent to
verify each milestone in a real browser.

## The pitch
A side-view pixel-art mining game for phones. You start in a cozy village on the
surface, and below it is one big mine that you dig into and gradually build
through over the whole game. **Above ground it's cozy, below ground it's tense.**
The hook is **gadgets crafted from the ore you dig up**. Each gadget changes
*how* you dig, not just how fast. A finished game takes 3–5 hours and has a real
ending at the bottom.

## Core loop
1. **Village (safe, cozy):** sell ore, craft gadgets at the workshop, and deliver
   ore to grow the village (new buildings, more lights, more villagers with small
   requests). The village should visibly grow as you progress.
2. **Dive (tense):** go down the shaft and dig left, right and down with one
   thumb. Your **lamp oil** runs down the whole time. Get back up before it runs
   out.
3. **Failure has real stakes:** if the oil runs out you faint, wake up in the
   village, and **your backpack stays where you fell**. You get one chance to dig
   back down and fetch it. Faint again before you reach it and it's gone for good.
   No catch-up help and no hand-holding.

## The hook: gadgets and a persistent mine
- Ore is both money and **crafting material**. Recipes combine ores, for example
  copper + coal → flare, iron + powder → dynamite, silver + gears → grappling
  hook, crystal → ore scanner. Players discover recipes by finding new ores.
- **Each gadget opens up a new way to play:** dynamite opens big caves, beams
  stop cave-ins, ladders and lifts make the trip back up faster, the grappling
  hook crosses gaps, and the scanner shows hidden pockets.
- **The backpack has limited slots, shared between gadgets and ore.** Choosing
  what to bring before each dive is the main decision.
- **The mine is persistent.** Tunnels you dig and things you place (ladders,
  lifts, beams, lamps) stay there between dives, so the mine slowly becomes
  *yours* and each dive can start deeper. Occasional **earthquakes** break some
  of what you've built, so the mine never becomes completely safe.
- Hazards that get worse with depth: cave-ins (loose rock without support),
  gas pockets, water flooding, heat near the magma.

## Depth layers (each one a new world, with new ore, hazards and look)
Soil → Stone → Wet caves (underground water) → Crystal caverns → Magma depths
→ **The Bottom**: something old and strange is buried there. Tell this as a
light mystery through things you find on the way down (notes, old machines,
fossils), and end with a satisfying finale. The upper layers can be designed by
hand. Deeper layers should be generated from a fixed seed per save, so the mine
stays the same once it exists.

## Pacing (aim: 3–5 hours to the ending)
- Spread new gadgets and village upgrades out so there's always something new
  coming within the next 1–2 dives.
- Each new layer should need a new gadget or upgrade to get through properly.
  Being blocked should push you to craft, not to grind.
- Add a simple debug helper (`window.__dw`) so you can jump to any layer, give
  resources, and simulate a run, to check the pacing without playing for hours.

## Look and feel
- **Pixel art**, crisp (no blurry scaling). Draw the sprites and tiles in code or
  as small hand-made pixel sheets. No paid AI art.
- **Lighting is the star:** below ground it's dark, your lamp makes a warm circle
  of light that shrinks as the oil runs low, and flares and lamps light up
  caverns. Glowing crystals and magma should look beautiful.
- Juicy digging: crumble particles, small screen shake on dynamite, a satisfying
  sound when ore pops out. Use pleasant, soft sound effects and quiet ambient
  music, never harsh.

## Controls and platform
- Portrait phone, one thumb: tap or hold a direction to dig and move, plus a
  small gadget bar. Should also work with keyboard on desktop.
- Vanilla HTML/CSS/JS, no frameworks, using canvas. Installable offline PWA.
- Use `height: 100svh` for the full-screen layout. Version every script
  import plus the service-worker cache so updates actually reach the phone. Add
  `.nojekyll`.
- Save progress automatically in localStorage (the mine, village, inventory and
  story progress), with a save-format version number.

## Build in milestones, each tested in a browser with screenshots
1. Digging and movement, oil, return to surface, faint and backpack drop (the core
   tension must feel good first).
2. Ore, selling, crafting, the first 4 gadgets, and backpack slots.
3. Persistent mine (placed gadgets stay) and earthquakes.
4. Village growth and villager requests.
5. All layers, their hazards, and the gadgets that open them up.
6. Mystery, story finds, and the ending.
7. Polish: lighting, sound, music, juice, pacing check with `__dw`.

When it's live, add it to my Bording Hub and include the hub-stats visit
tracker.

**Start by showing me a short plan and asking anything that's unclear, then wait
for my go before building.**
