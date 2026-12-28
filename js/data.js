// Deepward v5 — every number and every piece of content lives here. No logic, no DOM.
// Roguelike + incremental: short dives into a fresh mine, ore pays for a big upgrade web,
// pick-1-of-3 boons inside a dive, five layers down to the Heart.

export const TS = 16;              // tile size in game pixels
export const W = 40;               // mine width in tiles
export const GROUND = 10;          // row of the grass; rows above are sky
export const BASE_DEPTH = 202;     // the mine ends here until the Heart is broken
export const MINE_DEPTH = 282;     // diggable rows below the grass after that (0..281)
export const H = GROUND + MINE_DEPTH + 3;
export const SHAFT_X = 20;
export const HEART_DEPTH = 196;    // top row of the 3×3 Heart
export const LAMP_DEPTH = 274;     // top row of the 3×3 First Lamp, at the very bottom
export const LAMP_NEED = 30;       // sunstone it takes to light the First Lamp (in one dive)

// ---------- tiles ----------
export const T = {
  AIR: 0, DIRT: 1, GRASS: 2, CLAY: 3, GRAVEL: 4, STONE: 5, GRANITE: 6, BOULDER: 7,
  CRYS: 8, QUARTZ: 9, SHARDS: 10, BASALT: 11, OBSID: 12, CINDER: 13, HROCK: 14, VEIN: 15,
  GATE: 16, EDGE: 17, BEDROCK: 18, OIL: 19, LANTERN: 20, CRATE: 21, GAS: 22, LAVA: 23, HEART: 24,
  COAL: 25, COPPER: 26, IRON: 27, SILVER: 28, CRYSTAL: 29, EMBER: 30, HEARTSTONE: 31, PAGE: 32,
  ROOTROCK: 33, BONE: 34, ROTTEN: 35, GLOWROOT: 36, DARK: 37, SHALE: 38, DUST: 39, SUNSTONE: 40, FIRSTLAMP: 41, MOLE: 42,
};

export const ORES = {
  coal:    { name: 'Coal',       color: '#2a2a30', shine: '#a8a8bc', note: 0 },
  copper:  { name: 'Copper',     color: '#c8723a', shine: '#f0a868', note: 1 },
  iron:    { name: 'Iron',       color: '#a9876f', shine: '#ecd2bc', note: 2 },
  silver:  { name: 'Silver',     color: '#b9c6d2', shine: '#ffffff', note: 3 },
  crystal: { name: 'Crystal',    color: '#3ab8e0', shine: '#c8f6ff', note: 4 },
  ember:   { name: 'Emberstone', color: '#e0501e', shine: '#ffd27a', note: 5 },
  heart:   { name: 'Heartstone', color: '#e02a5a', shine: '#ffc0d4', note: 6 },
  root:    { name: 'Glowroot',   color: '#5ac88a', shine: '#d8ffe8', note: 7 },
  sun:     { name: 'Sunstone',   color: '#f0c840', shine: '#fffbe0', note: 8 },
};
export const ORE_KEYS = Object.keys(ORES);

// hp = toughness before the depth multiplier. mat = sound/particles. loose = falls when undercut.
export const TILES = [];
const tile = (id, o) => { TILES[id] = { solid: true, ...o }; };
tile(T.AIR,     { name: 'air', solid: false });
tile(T.DIRT,    { name: 'dirt', hp: 2, mat: 'soft' });
tile(T.GRASS,   { name: 'grass', hp: 1, mat: 'soft' });
tile(T.CLAY,    { name: 'packed clay', hp: 5, mat: 'hard' });
tile(T.GRAVEL,  { name: 'gravel', hp: 1.4, mat: 'soft', loose: true, rockDmg: 1 });
tile(T.STONE,   { name: 'stone', hp: 2, mat: 'hard' });
tile(T.GRANITE, { name: 'granite', hp: 5, mat: 'hard' });
tile(T.BOULDER, { name: 'boulder', hp: 4, mat: 'hard', loose: true, rockDmg: 2 });
tile(T.CRYS,    { name: 'crystal rock', hp: 2, mat: 'glass' });
tile(T.QUARTZ,  { name: 'quartz', hp: 5, mat: 'glass' });
tile(T.SHARDS,  { name: 'crystal shards', hp: 1.4, mat: 'glass', loose: true, rockDmg: 1 });
tile(T.BASALT,  { name: 'basalt', hp: 2, mat: 'hard' });
tile(T.OBSID,   { name: 'obsidian', hp: 5, mat: 'glass' });
tile(T.CINDER,  { name: 'cinders', hp: 1.4, mat: 'soft', loose: true, rockDmg: 1 });
tile(T.HROCK,   { name: 'heartrock', hp: 2, mat: 'hard' });
tile(T.VEIN,    { name: 'vein rock', hp: 5, mat: 'hard' });
tile(T.GATE,    { name: 'gate rock', hp: 25, mat: 'hard', gate: true });
tile(T.EDGE,    { name: 'bedrock', dig: false });
tile(T.BEDROCK, { name: 'bedrock', dig: false });
tile(T.OIL,     { name: 'oil pocket', hp: 1.5, mat: 'soft', oil: 22 });
tile(T.LANTERN, { name: 'lost lantern', solid: false, oil: 14 });
tile(T.CRATE,   { name: 'relic crate', hp: 3, mat: 'wood', crate: true });
tile(T.PAGE,    { name: "Orla's page", hp: 1.5, mat: 'wood', page: true });
tile(T.GAS,     { name: 'gas', solid: false, gas: true });
tile(T.LAVA,    { name: 'lava', solid: false, lava: true });
tile(T.HEART,   { name: 'the Heart', hp: 60, mat: 'glass', heart: true });
tile(T.COAL,    { name: 'coal', hp: 2.5, mat: 'soft', ore: 'coal' });
tile(T.COPPER,  { name: 'copper', hp: 3.5, mat: 'hard', ore: 'copper' });
tile(T.IRON,    { name: 'iron', hp: 3, mat: 'hard', ore: 'iron' });
tile(T.SILVER,  { name: 'silver', hp: 4, mat: 'hard', ore: 'silver' });
tile(T.CRYSTAL, { name: 'crystal', hp: 3.5, mat: 'glass', ore: 'crystal' });
tile(T.EMBER,   { name: 'emberstone', hp: 3.5, mat: 'hard', ore: 'ember' });
tile(T.HEARTSTONE, { name: 'heartstone', hp: 4, mat: 'glass', ore: 'heart' });
tile(T.ROOTROCK, { name: 'root rock', hp: 2, mat: 'soft' });
tile(T.BONE,     { name: 'old bone', hp: 5, mat: 'hard' });
tile(T.ROTTEN,   { name: 'rotten root', hp: 1.4, mat: 'soft', loose: true, rockDmg: 1 });
tile(T.GLOWROOT, { name: 'glowroot', hp: 3.5, mat: 'soft', ore: 'root' });
tile(T.DARK,     { name: 'dark rock', hp: 2, mat: 'hard' });
tile(T.SHALE,    { name: 'black shale', hp: 5, mat: 'glass' });
tile(T.DUST,     { name: 'dark dust', hp: 1.4, mat: 'soft', loose: true, rockDmg: 1 });
tile(T.SUNSTONE, { name: 'sunstone', hp: 4, mat: 'glass', ore: 'sun', oilGive: 3 });
tile(T.MOLE,     { name: 'the mole', solid: false, mole: true });
tile(T.FIRSTLAMP, { name: 'the First Lamp', hp: 1, mat: 'glass', firstLamp: true });

// ---------- layers ----------
// Each layer border is a 2-row band of gate rock that needs a better pick head (tier).
export const LAYERS = [
  { id: 'soil',    name: 'The Soil',      top: 0,   bottom: 39,  rock: T.DIRT,   hard: T.CLAY,    loose: T.GRAVEL,  ores: ['coal', 'copper'] },
  { id: 'stone',   name: 'The Stone',     top: 42,  bottom: 79,  rock: T.STONE,  hard: T.GRANITE, loose: T.BOULDER, ores: ['iron', 'silver'] },
  { id: 'crystal', name: 'Crystal Caves', top: 82,  bottom: 119, rock: T.CRYS,   hard: T.QUARTZ,  loose: T.SHARDS,  ores: ['crystal'] },
  { id: 'magma',   name: 'The Magma',     top: 122, bottom: 159, rock: T.BASALT, hard: T.OBSID,   loose: T.CINDER,  ores: ['ember'] },
  { id: 'heart',   name: 'The Heart',     top: 162, bottom: 199, rock: T.HROCK,  hard: T.VEIN,    loose: T.BOULDER, ores: ['heart'] },
  { id: 'hollow',  name: 'The Hollow',    top: 202, bottom: 239, rock: T.ROOTROCK, hard: T.BONE,  loose: T.ROTTEN,  ores: ['root'] },
  { id: 'dark',    name: 'The Dark',      top: 242, bottom: 281, rock: T.DARK,   hard: T.SHALE,   loose: T.DUST,    ores: ['sun'] },
];
export const GATES = [40, 80, 120, 160, 200, 240];  // gate band = these rows and the one below (the last two only after the Heart)
export const layerIndex = (d) => Math.max(0, Math.min(6, Math.floor(d / 40)));
// toughness multiplier at depth d (metres below the grass): ×1.25 every 10 m, ×1.7 per layer
export const LAYER_MUL = 2.0;           // each new layer is this much tougher
export const hardAt = (d) => Math.pow(1.25, Math.max(0, d) / 10) * Math.pow(LAYER_MUL, layerIndex(d));

// Ore veins: depth band, vein count, vein length
export const VEINS = [
  { ore: T.COAL,       from: 2,   to: 60,  count: 80, len: [2, 6] },
  { ore: T.COPPER,     from: 6,   to: 60,  count: 60, len: [2, 5] },
  { ore: T.IRON,       from: 42,  to: 119, count: 70, len: [2, 5] },
  { ore: T.SILVER,     from: 50,  to: 105, count: 46, len: [1, 4] },
  { ore: T.CRYSTAL,    from: 82,  to: 165, count: 65, len: [2, 4] },
  { ore: T.EMBER,      from: 122, to: 201, count: 60, len: [2, 4] },
  { ore: T.HEARTSTONE, from: 162, to: 199, count: 45, len: [1, 3] },
  { ore: T.GLOWROOT,   from: 202, to: 239, count: 60, len: [2, 4] },
  { ore: T.SUNSTONE,   from: 242, to: 272, count: 70, len: [1, 3] },
];

// ---------- core tuning ----------
export const OIL_BASE = 70;            // seconds of light (oil is measured in seconds)
export const PACK_BASE = 20;           // pieces of ore
export const HEARTS = 3;
export const POWER_BASE = 1;
export const SPEED_BASE = 4;           // pick hits per second
export const TIER_MUL = [1, 3, 9, 27, 81, 243, 729];
export const TIER_NAMES = ['Stone pick', 'Copper pick', 'Iron pick', 'Crystal pick', 'Ember pick', 'Heart pick', 'Glowroot pick'];
export const DARK_DRAIN = 1.4;         // the Dark: the lamp burns this much faster...
export const DARK_LIGHT = 3;           // ...and lights only this many tiles (Sun lens adds)
export const FALL_HURT = [3, 5, 7];    // a fall of >= n tiles costs 1, 2, 3 hearts
export const GRAVITY = 34;
export const MAX_FALL = 16;
export const WALK_TIME = 0.13;
export const CLIMB_DOWN_TIME = 0.17;
export const HOP_TIME = 0.22;
export const RECALL_BASE = 1.5;        // teleport charge: seconds, plus...
export const RECALL_PER_M = 0.05;      // ...per metre of depth
export const CREAK_TIME = 1.0;
export const CHAIN_CREAK = 0.12;
export const GAS_FUSE = 0.8;
export const LAVA_WARN = 1.0;
export const LAVA_TICK = 0.16;
export const LAVA_HURT_EVERY = 1.2;
export const TREMOR_GAP = [18, 28];
export const TREMOR_WARN = 1.5;
export const SMELT_RATE = 6;           // 6 of an ore -> 1 of the next ore
export const TOO_HARD = 25;            // hits at which we call a block "too hard"

// ---------- the upgrade web ----------
export const BRANCHES = [
  { id: 'pick',  name: 'Pick',  icon: '⛏', blurb: 'Hit harder and faster. New pick heads break the layer gates.' },
  { id: 'lamp',  name: 'Lamp',  icon: '✹', blurb: 'More light, and more ways to find oil.' },
  { id: 'pack',  name: 'Pack',  icon: '▣', blurb: 'Carry more and get more ore from every block.' },
  { id: 'gear',  name: 'Gear',  icon: '⛑', blurb: 'Hearts, boots, the teleport, and waystones to start deeper.' },
  { id: 'boons', name: 'Boons', icon: '✦', blurb: 'More boons to pick from inside a dive.' },
];

// costs: one recipe per level, written "ore n ore n" (scaled by COST_MUL)
export const COST_MUL = 1.45;
const C = (...levels) => levels.map((s) => {
  const o = {}; const p = s.split(' ');
  for (let i = 0; i < p.length; i += 2) o[p[i]] = Math.ceil(+p[i + 1] * COST_MUL);
  return o;
});

export const TREE = [
  // ----- PICK -----
  { id: 'sharp1', branch: 'pick', name: 'Sharpen', costs: C('coal 4', 'coal 7 copper 2', 'coal 10 copper 5', 'copper 10 coal 10', 'copper 15 coal 12'), desc: (l) => `+25% pick power per level (+${25 * l}% now)` },
  { id: 'swing1', branch: 'pick', name: 'Lighter haft', req: 'sharp1', costs: C('coal 6', 'coal 8 copper 3', 'copper 8 coal 8', 'copper 10 iron 3', 'iron 8 silver 3'), desc: (l) => `+12% swing speed per level (+${12 * l}% now)` },
  { id: 'head1', branch: 'pick', name: 'Copper pick head', req: 'sharp1', reqLv: 2, costs: C('copper 12 coal 8'), desc: () => 'Power ×3. Breaks the soil gate at 40 m.' },
  { id: 'crit', branch: 'pick', name: 'Keen edge', req: 'swing1', costs: C('copper 8 coal 8', 'iron 8 copper 6', 'crystal 8 silver 4'), desc: (l) => `+6% chance per level for a critical hit (${6 * l}% now)` },
  { id: 'head2', branch: 'pick', name: 'Iron pick head', req: 'head1', costs: C('iron 16 silver 5'), desc: () => 'Power ×3 again. Breaks the stone gate at 80 m.' },
  { id: 'sharp2', branch: 'pick', name: 'Whetstone', req: 'head1', costs: C('iron 6 copper 8', 'iron 10 silver 2', 'silver 6 iron 12', 'crystal 4 silver 8', 'crystal 8 silver 8'), desc: (l) => `+25% pick power per level (+${25 * l}% now)` },
  { id: 'opening', branch: 'pick', name: 'Opening strike', req: 'crit', costs: C('iron 8 copper 8', 'silver 6 iron 8', 'crystal 8 silver 4', 'ember 8 crystal 4'), desc: (l) => `The first hit on a block deals ×${Math.max(1, l) + 1}` },
  { id: 'splitter', branch: 'pick', name: 'Ore splitter', req: 'head2', costs: C('silver 6 iron 6', 'crystal 6 silver 6', 'ember 6 crystal 6'), desc: (l) => `Ore blocks are 20% softer per level (${20 * l}% now)` },
  { id: 'head3', branch: 'pick', name: 'Crystal pick head', req: 'head2', costs: C('crystal 20 silver 10'), desc: () => 'Power ×3 again. Breaks the crystal gate at 120 m.' },
  { id: 'sharp3', branch: 'pick', name: 'Diamond grit', req: 'head3', costs: C('crystal 8 silver 6', 'crystal 12 iron 10', 'crystal 10 ember 3', 'ember 8 crystal 10', 'ember 12 crystal 12'), desc: (l) => `+25% pick power per level (+${25 * l}% now)` },
  { id: 'swing2', branch: 'pick', name: 'Balanced pick', req: 'head3', costs: C('crystal 10 silver 4', 'crystal 8 ember 4', 'ember 10 crystal 6', 'ember 10 heart 2', 'heart 6 ember 8'), desc: (l) => `+12% swing speed per level (+${12 * l}% now)` },
  { id: 'weak', branch: 'pick', name: 'Weak spots', req: 'crit', reqLv: 2, costs: C('crystal 8 iron 10', 'ember 8 crystal 6', 'heart 6 ember 6'), desc: (l) => `Critical hits deal ×${3 + Math.max(1, l)}` },
  { id: 'head4', branch: 'pick', name: 'Ember pick head', req: 'head3', costs: C('ember 24 crystal 12'), desc: () => 'Power ×3 again. Breaks the magma gate at 160 m.' },
  { id: 'sharp4', branch: 'pick', name: 'Heart-forged edge', req: 'head4', costs: C('ember 10 crystal 10', 'ember 14 heart 2', 'heart 6 ember 10', 'heart 10 ember 12', 'heart 14 ember 14'), desc: (l) => `+25% pick power per level (+${25 * l}% now)` },
  { id: 'head5', branch: 'pick', name: 'Heart pick head', req: 'head4', after: 'heart', costs: C('heart 30 ember 20'), desc: () => 'Power ×3 again. Breaks the floor under the Heart.' },
  { id: 'head6', branch: 'pick', name: 'Glowroot pick head', req: 'head5', costs: C('root 60'), desc: () => 'Power ×3 again. Breaks the gate into the Dark.' },
  { id: 'sharp5', branch: 'pick', name: 'Root-bound grip', req: 'head5', costs: C('root 20', 'root 32', 'sun 12 root 20', 'sun 20 root 24'), desc: (l) => `+25% pick power per level (+${25 * l}% now)` },
  { id: 'heartbreaker', branch: 'pick', name: 'Heartbreaker', req: 'head4', costs: C('heart 16 ember 20'), desc: () => 'Deals ×3 damage to the Heart itself' },
  // ----- LAMP -----
  { id: 'tank', branch: 'lamp', name: 'Bigger oil tank', costs: C('coal 5', 'coal 8 copper 3', 'copper 8 coal 8', 'iron 6 copper 6', 'iron 10 silver 3', 'silver 8 crystal 3', 'crystal 10 silver 6', 'crystal 10 ember 4'), desc: (l) => `+8 s of light per level (+${8 * l} s now)` },
  { id: 'bright', branch: 'lamp', name: 'Polished reflector', req: 'tank', costs: C('coal 8 copper 4', 'iron 8 silver 2', 'crystal 8 silver 4'), desc: () => 'Your lamp lights a wider circle' },
  { id: 'eye', branch: 'lamp', name: "Prospector's eye", req: 'bright', costs: C('copper 10 iron 3'), desc: () => 'Ore glints in the dark, even outside your light' },
  { id: 'finder', branch: 'lamp', name: 'Oil finder', req: 'tank', costs: C('coal 10 copper 5', 'iron 8 copper 8', 'crystal 8 iron 8'), desc: (l) => `Oil pockets and lanterns give 30% more per level (+${30 * l}% now)` },
  { id: 'reserve', branch: 'lamp', name: 'Ember reserve', req: 'finder', costs: C('copper 12 iron 4', 'silver 8 iron 8', 'ember 8 crystal 6'), desc: (l) => `When the oil runs out, the wick glows ${5 * Math.max(1, l)} s more` },
  { id: 'wick', branch: 'lamp', name: 'Slow wick', req: 'reserve', costs: C('iron 10 silver 4', 'crystal 10 silver 6', 'ember 10 crystal 6', 'heart 6 ember 8'), desc: (l) => `The lamp burns 6% slower per level (${6 * l}% now)` },
  { id: 'cage', branch: 'lamp', name: 'Lamp cage', req: 'bright', costs: C('crystal 10 silver 8'), desc: () => 'Gas pockets hiss 1 s longer before they burn' },
  { id: 'shield', branch: 'lamp', name: 'Heat shield', req: 'tank', reqLv: 5, costs: C('ember 14 crystal 10'), desc: () => 'Lava heat no longer burns extra oil' },
  { id: 'trail', branch: 'lamp', name: 'Lantern trail', req: 'finder', costs: C('iron 8 copper 10', 'crystal 10 silver 6'), desc: () => '+3 lost lanterns in every mine per level' },
  { id: 'deeptank', branch: 'lamp', name: 'Deep cask', req: 'tank', reqLv: 6, costs: C('crystal 12 ember 4', 'ember 12 crystal 8', 'heart 6 ember 10', 'heart 12 ember 12'), desc: (l) => `+10 s of light per level (+${10 * l} s now)` },
  { id: 'lens', branch: 'lamp', name: 'Sun lens', req: 'deeptank', after: 'heart', costs: C('root 26', 'sun 16 root 16'), desc: (l) => `In the Dark, your lamp lights ${l} more tile${l > 1 ? 's' : ''}` },
  // ----- PACK -----
  { id: 'pockets', branch: 'pack', name: 'More pockets', costs: C('coal 6', 'coal 6 copper 4', 'copper 8 coal 8', 'iron 6 copper 8', 'silver 6 iron 8', 'crystal 8 silver 6'), desc: (l) => `Carry 4 more ore per level (+${4 * l} now)` },
  { id: 'lucky', branch: 'pack', name: 'Lucky strikes', req: 'pockets', costs: C('copper 8 coal 8', 'iron 8 silver 3', 'crystal 8 silver 4', 'ember 8 crystal 6'), desc: (l) => `${6 * Math.max(1, l)}% chance an ore block gives double` },
  { id: 'seams', branch: 'pack', name: 'Rich seams', req: 'pockets', costs: C('copper 10 coal 10', 'iron 12 silver 2', 'crystal 10 silver 6'), desc: (l) => `Every mine has 15% more ore per level (+${15 * l}% now)` },
  { id: 'sacks', branch: 'pack', name: 'Ore sacks', req: 'pockets', reqLv: 3, costs: C('iron 10 copper 10', 'silver 10 iron 10', 'crystal 12 silver 8', 'ember 12 crystal 8'), desc: (l) => `Carry 8 more ore per level (+${8 * l} now)` },
  { id: 'magnet', branch: 'pack', name: 'Ore magnet', req: 'lucky', costs: C('silver 6 iron 10', 'crystal 10 silver 6'), desc: (l) => `${20 * Math.max(1, l)}% chance that ore touching a block you break pops out too` },
  { id: 'smelter', branch: 'pack', name: 'Smelter', req: 'pockets', reqLv: 2, costs: C('iron 8 coal 15'), desc: () => `Smelt ${SMELT_RATE} of an ore into 1 of the next ore, here in the village` },
  { id: 'rig', branch: 'pack', name: 'Drill rig', req: 'sacks', costs: C('silver 10 iron 14', 'crystal 12 silver 8', 'crystal 10 ember 6', 'ember 14 crystal 10', 'heart 8 ember 12'), desc: (l) => `After every dive, the rig brings ${3 * Math.max(1, l)} ore from the deepest layer you've opened` },
  { id: 'bag', branch: 'pack', name: 'Bottomless bag', req: 'sacks', reqLv: 2, costs: C('crystal 12 ember 3', 'ember 12 crystal 10', 'heart 8 ember 10'), desc: (l) => `Carry 12 more ore per level (+${12 * l} now)` },
  // ----- GEAR -----
  { id: 'coat', branch: 'gear', name: 'Padded coat', costs: C('copper 10 coal 8', 'iron 12 silver 4', 'crystal 12 ember 4'), desc: (l) => `+1 heart per level (+${l} now)` },
  { id: 'boots', branch: 'gear', name: 'Sturdy boots', costs: C('coal 8 copper 3', 'iron 8 copper 6'), desc: (l) => `Falls must be ${Math.max(1, l)} m longer to hurt` },
  { id: 'helmet', branch: 'gear', name: 'Steel helmet', req: 'boots', costs: C('copper 6 iron 6'), desc: () => 'Falling rock hurts 1 heart less' },
  { id: 'beacon', branch: 'gear', name: 'Tuned beacon', costs: C('coal 6 copper 4', 'copper 8 iron 3', 'iron 8 silver 4', 'crystal 8 silver 6', 'ember 8 crystal 8'), desc: (l) => `The teleport home charges 15% faster per level (${15 * l}% now)` },
  { id: 'spikes', branch: 'gear', name: 'Climbing spikes', req: 'helmet', costs: C('iron 10 copper 10'), desc: () => 'Step up ledges 2 m high' },
  { id: 'kit', branch: 'gear', name: 'Field kit', req: 'coat', costs: C('silver 8 iron 10'), desc: () => 'Heal 1 heart every time you pick a boon' },
  { id: 'firewalk', branch: 'gear', name: 'Fireproof boots', req: 'boots', reqLv: 2, costs: C('ember 12 crystal 6'), desc: () => 'Lava burns you half as often' },
  { id: 'charm', branch: 'gear', name: 'Heartstone charm', req: 'coat', reqLv: 2, costs: C('heart 8 ember 8', 'heart 14 ember 10'), desc: (l) => `+1 heart per level (+${l} now)` },
  { id: 'sense', branch: 'gear', name: 'Tremor sense', req: 'helmet', costs: C('heart 6 ember 8'), desc: () => 'Tremors warn you 1 s earlier and shake loose fewer rocks' },
  { id: 'way1', branch: 'gear', name: 'Waystone: The Stone', req: 'head1', costs: C('iron 10 silver 3'), desc: () => 'You may start dives at 42 m, under the soil gate' },
  { id: 'way2', branch: 'gear', name: 'Waystone: Crystal Caves', req: 'way1', req2: 'head2', costs: C('crystal 12 silver 8'), desc: () => 'You may start dives at 82 m' },
  { id: 'way3', branch: 'gear', name: 'Waystone: The Magma', req: 'way2', req2: 'head3', costs: C('ember 12 crystal 10'), desc: () => 'You may start dives at 122 m' },
  { id: 'way4', branch: 'gear', name: 'Waystone: The Heart', req: 'way3', req2: 'head4', costs: C('heart 10 ember 12'), desc: () => 'You may start dives at 162 m' },
  { id: 'cloak', branch: 'gear', name: 'Root cloak', req: 'firewalk', after: 'heart', costs: C('root 30'), desc: () => 'Falls must be 2 m longer to hurt' },
  { id: 'way5', branch: 'gear', name: 'Waystone: The Hollow', req: 'way4', req2: 'head5', costs: C('root 30'), desc: () => 'You may start dives at 202 m' },
  { id: 'way6', branch: 'gear', name: 'Waystone: The Dark', req: 'way5', req2: 'head6', costs: C('sun 16 root 20'), desc: () => 'You may start dives at 242 m' },
  // ----- BOONS -----
  { id: 'reroll', branch: 'boons', name: 'Reroll stone', costs: C('coal 10 copper 6', 'iron 10 silver 3', 'crystal 10 silver 6'), desc: (l) => `Reroll the boon cards ${Math.max(1, l)} time${l > 1 ? 's' : ''} per dive` },
  { id: 'fire', branch: 'boons', name: 'Shrine of fire', costs: C('copper 10 coal 12'), desc: () => 'Adds 5 Blast boons to the pool (explosions!)' },
  { id: 'stone', branch: 'boons', name: 'Shrine of stone', costs: C('iron 8 copper 8'), desc: () => 'Adds 4 Rock boons to the pool' },
  { id: 'light', branch: 'boons', name: 'Shrine of light', costs: C('iron 8 silver 3'), desc: () => 'Adds 4 Light boons to the pool' },
  { id: 'plenty', branch: 'boons', name: 'Shrine of plenty', costs: C('silver 8 iron 8'), desc: () => 'Adds 4 Ore boons to the pool' },
  { id: 'wind', branch: 'boons', name: 'Shrine of wind', costs: C('crystal 10 silver 6'), desc: () => 'Adds 4 Speed boons to the pool' },
  { id: 'relic', branch: 'boons', name: 'Relic map', costs: C('copper 10 iron 5', 'crystal 8 silver 6'), desc: () => '+3 relic crates in every mine per level. Each holds a boon.' },
  { id: 'wide', branch: 'boons', name: 'Wider choice', req: 'reroll', costs: C('silver 10 iron 10'), desc: () => 'Boon offers show 4 cards instead of 3' },
  { id: 'blessed', branch: 'boons', name: 'Blessed start', req: 'reroll', costs: C('copper 14 iron 4'), desc: () => 'Pick a boon at the start of every dive' },
  { id: 'altar', branch: 'boons', name: 'Dark altar', req: 'plenty', costs: C('crystal 8 silver 8'), desc: () => 'Cursed boons can appear: big rewards, big costs' },
  { id: 'gateboon', branch: 'boons', name: 'Gate blessing', req: 'wide', costs: C('crystal 12 ember 6'), desc: () => 'Breaking through a gate gives an extra boon' },
];

// ---------- boons (inside a dive) ----------
// tag: Blast, Ore, Light, Rock, Speed. pool: tree node that unlocks it (none = always). stack: may be taken again.
export const TAGS = {
  Blast: '#ff8a4a', Ore: '#ffd24a', Light: '#ffe9a0', Rock: '#c8bca8', Speed: '#8ad8ff', Curse: '#ff5a7a',
};
export const BOONS = [
  { id: 'frenzy', name: 'Frenzy', tag: 'Speed', stack: 3, desc: 'Swing 25% faster' },
  { id: 'heavy', name: 'Heavy pick', tag: 'Rock', desc: 'Hit 40% harder, but swing 15% slower' },
  { id: 'keen', name: 'Keen eye', tag: 'Speed', stack: 2, desc: '+15% chance for a critical hit (×3)' },
  { id: 'pockets', name: 'Deep pockets', tag: 'Ore', stack: 3, desc: 'Carry 8 more ore' },
  { id: 'lucky', name: 'Lucky strike', tag: 'Ore', stack: 2, desc: '15% chance an ore block gives double' },
  { id: 'rich', name: 'Soft veins', tag: 'Ore', desc: 'Ore blocks need half the hits' },
  { id: 'breath', name: 'Deep breath', tag: 'Light', desc: '+20 s of light now, but the teleport charges 50% slower' },
  { id: 'beam', name: 'Wide beam', tag: 'Light', desc: 'Your lamp lights 2 tiles further' },
  { id: 'recall', name: 'Quick recall', tag: 'Speed', desc: 'The teleport home charges 40% faster' },
  { id: 'hardhat', name: 'Hard hat', tag: 'Rock', desc: 'The next 2 rocks that hit you do no harm' },
  { id: 'feather', name: 'Featherfall', tag: 'Speed', desc: 'Falls must be 2 m longer to hurt' },
  { id: 'skin', name: 'Stone skin', tag: 'Rock', stack: 2, desc: '+1 heart (and heal it)' },
  // Shrine of fire
  { id: 'blast', name: 'Blast pick', tag: 'Blast', pool: 'fire', desc: 'Every 8th hit explodes, cracking the 3×3 around it' },
  { id: 'fuse', name: 'Short fuse', tag: 'Blast', pool: 'fire', stack: 2, desc: 'Blasts come 2 hits sooner (every 8th hit blasts, even without Blast pick)' },
  { id: 'demo', name: 'Demolition', tag: 'Blast', pool: 'fire', desc: 'Blasts reach 2 tiles out (5×5)' },
  { id: 'keg', name: 'Powder keg', tag: 'Blast', pool: 'fire', desc: 'Oil pockets explode when broken (and still give oil)' },
  { id: 'fireworks', name: 'Fireworks', tag: 'Blast', pool: 'fire', desc: 'Each block a blast breaks gives +0.5 s light' },
  // Shrine of stone
  { id: 'eater', name: 'Rock eater', tag: 'Rock', pool: 'stone', desc: 'Rocks that hit you give 6 s of light instead of hurting' },
  { id: 'avalanche', name: 'Avalanche', tag: 'Rock', pool: 'stone', desc: 'Falling rock smashes the block it lands on (you keep the ore)' },
  { id: 'pound', name: 'Ground pound', tag: 'Rock', pool: 'stone', desc: 'Falls of 3 m+ blast the ground where you land and hurt 1 less' },
  { id: 'bedrock', name: 'Bedrock heart', tag: 'Rock', pool: 'stone', desc: '+1 heart, plus 1 more for every 2 other Rock boons you hold' },
  // Shrine of light
  { id: 'second', name: 'Second wind', tag: 'Light', pool: 'light', desc: 'The first time you would faint, get 12 s of light and 1 heart instead' },
  { id: 'oilsense', name: 'Oil sense', tag: 'Light', pool: 'light', desc: 'Oil pockets and lanterns give double' },
  { id: 'slowburn', name: 'Slow burn', tag: 'Light', pool: 'light', desc: 'The lamp burns 20% slower' },
  { id: 'lamplighter', name: 'Lamplighter', tag: 'Light', pool: 'light', desc: 'The lamp burns 6% slower for every Light boon you hold' },
  // Shrine of plenty
  { id: 'chain', name: 'Chain reaction', tag: 'Ore', pool: 'plenty', desc: 'Breaking an ore also breaks the touching ore of the same kind' },
  { id: 'magnet', name: 'Magnet', tag: 'Ore', pool: 'plenty', desc: 'Ore within 2 tiles of you cracks by itself' },
  { id: 'greed', name: 'Greed', tag: 'Ore', pool: 'plenty', desc: '+1 ore from every ore block, but carry 6 less' },
  { id: 'collector', name: 'Collector', tag: 'Ore', pool: 'plenty', desc: 'Carry 3 more ore for every Ore boon you hold' },
  // Shrine of wind
  { id: 'momentum', name: 'Momentum', tag: 'Speed', pool: 'wind', desc: 'Each block broken right after another: +6% speed, up to +60%' },
  { id: 'sprint', name: 'Sprinter', tag: 'Speed', pool: 'wind', desc: 'Walk and climb 40% faster' },
  { id: 'tunnel', name: 'Tunnel vision', tag: 'Speed', pool: 'wind', desc: 'Hit 12% harder for every Speed boon you hold' },
  { id: 'prospect', name: 'Prospector', tag: 'Ore', pool: 'wind', desc: 'Ore glints through rock up to 8 tiles away' },
  // Dark altar: cursed
  { id: 'foolsgold', name: "Fool's gold", tag: 'Curse', pool: 'altar', curse: true, desc: 'Every ore block gives double. Loose rock creaks for half as long.' },
  { id: 'oath', name: 'Blood oath', tag: 'Curse', pool: 'altar', curse: true, desc: "Hit 80% harder. You drop to 1 heart and can't heal." },
  { id: 'bargain', name: 'Dark bargain', tag: 'Curse', pool: 'altar', curse: true, desc: 'Carry 20 more ore. Lose 25 s of light now.' },
  { id: 'brittle', name: 'Brittle mine', tag: 'Curse', pool: 'altar', curse: true, desc: 'Every block is 40% softer. Falls hurt from 2 m.' },
  { id: 'thrifty', name: 'Thrifty', tag: 'Light', desc: 'The lamp does not burn while the teleport charges' },
  { id: 'diver', name: 'Deep diver', tag: 'Speed', desc: 'Hit 3% harder for every 10 m below your start' },
  { id: 'mender', name: 'Mender', tag: 'Rock', desc: 'Every 12 ore blocks heal 1 heart' },
  // Heat rewards: one per Heat beaten (pool: 'heat1'..'heat5')
  { id: 'firefly', name: 'Firefly', tag: 'Light', pool: 'heat1', desc: '+1 s of light for every ore block' },
  { id: 'mole', name: 'Mole', tag: 'Speed', pool: 'heat2', desc: 'Plain rock takes half the hits' },
  { id: 'quake', name: 'Earthshaker', tag: 'Blast', pool: 'heat3', desc: 'Every boon you pick sets off a big blast' },
  { id: 'rush', name: 'Gold rush', tag: 'Ore', pool: 'heat4', desc: 'The next 12 ore blocks give triple' },
  { id: 'catnap', name: "Biscuit's luck", tag: 'Rock', pool: 'heat5', desc: 'Falls never hurt you' },
];

// ---------- a little variety per dive ----------
// One rare room per dive (some dives have none) and sometimes a "today" event.
export const ROOMS = [
  { id: 'vault', w: 0.4 },   // a walled vault full of the layer's best ore, with a relic crate
  { id: 'camp', w: 0.35 },   // an old miners' camp: a lantern, oil, a crate
  { id: 'mole', w: 0.25 },   // a mole who trades a boon for 8 ore from your pack
];
export const ROOM_CHANCE = 0.65;
export const MOLE_PRICE = 8;
export const EVENTS = [
  { id: 'rich',  text: 'Today: rich seams' },          // ore ×1.4
  { id: 'calm',  text: 'Today: a quiet mine' },        // half the hazards
  { id: 'stale', text: 'Today: stale air. Less light, more ore.' },
  { id: 'cat',   text: 'Biscuit came along. +1 ♥' },
];
export const EVENT_CHANCE = 0.35;

// ---------- milestones + the journal ----------
// bonus: oil (s), power (+%), speed (+%), pack (+n). check(meta, dive) -> bool
export const MILESTONES = [
  { id: 'home',     name: 'Come home from a dive',          bonus: { oil: 5 },      check: (m, d) => d && d.kind !== 'faint' },
  { id: 'd25',      name: 'Reach 25 m',                      bonus: { power: 0.05 }, check: (m) => m.stats.deepest >= 25 },
  { id: 'copper50', name: 'Bring home 50 copper in total',   bonus: { pack: 2 },     check: (m) => (m.stats.got.copper | 0) >= 50 },
  { id: 'full',     name: 'Come home with a full pack',      bonus: { pack: 2 },     check: (m, d) => d && d.kind !== 'faint' && d.full },
  { id: 'gate1',    name: 'Break through the soil gate',     bonus: { speed: 0.05 }, check: (m) => m.stats.deepest >= 42 },
  { id: 'silver',   name: 'Bring home silver',               bonus: { power: 0.05 }, check: (m) => (m.stats.got.silver | 0) > 0 },
  { id: 'streak',   name: '5 dives home in a row',           bonus: { oil: 5 },      check: (m) => m.stats.streak >= 5 },
  { id: 'gate2',    name: 'Break through the stone gate',    bonus: { speed: 0.05 }, check: (m) => m.stats.deepest >= 82 },
  { id: 'crystal',  name: 'Bring home crystal',              bonus: { oil: 5 },      check: (m) => (m.stats.got.crystal | 0) > 0 },
  { id: 'haul60',   name: 'Bring home 60 ore in one dive',   bonus: { pack: 3 },     check: (m, d) => d && d.kind !== 'faint' && d.count >= 60 },
  { id: 'gate3',    name: 'Break through the crystal gate',  bonus: { power: 0.05 }, check: (m) => m.stats.deepest >= 122 },
  { id: 'ember',    name: 'Bring home emberstone',           bonus: { oil: 5 },      check: (m) => (m.stats.got.ember | 0) > 0 },
  { id: 'gate4',    name: 'Break through the magma gate',    bonus: { speed: 0.05 }, check: (m) => m.stats.deepest >= 162 },
  { id: 'hstone',   name: 'Bring home heartstone',           bonus: { power: 0.05 }, check: (m) => (m.stats.got.heart | 0) > 0 },
  { id: 'd190',     name: 'Reach 190 m',                     bonus: { oil: 5 },      check: (m) => m.stats.deepest >= 190 },
  { id: 'heart',    name: 'Break the Heart',                 bonus: {},              check: (m) => !!m.heartBroken },
  { id: 'hollow',   name: 'Break through the Heart floor',   bonus: { oil: 5 },      check: (m) => m.stats.deepest >= 203 },
  { id: 'dark',     name: 'Reach the Dark',                  bonus: { power: 0.05 }, check: (m) => m.stats.deepest >= 243 },
  { id: 'lamp',     name: 'Light the First Lamp',            bonus: {},              check: (m) => !!m.lampLit },
];

// One journal page per milestone, from the old lamplighter Mara Fenn.
export const JOURNAL = [
  'Day 1. The lamps of Deepward burn dimmer every winter. The old folk say the light came up from below, long ago. I am going down to look.',
  'The soil is kind. Coal near the top, copper deeper. Mind the gravel: it groans before it falls, like an old dog warning you off.',
  'Copper sings when you strike it. The smith says a copper head on my pick would cut through the hard band under the soil.',
  'A full pack and the teleport stone warm in my hand. I came home heavy and laughing. The children asked if I had found the light yet. Not yet.',
  "Through the gate! Below the soil the stone is grey and patient. The boulders down here are not. Two hearts' worth of not, I learned.",
  'Silver, cold as moonlight. There are marks on the walls down here: someone has dug these halls before me.',
  'Five times down and five times home. The trick is knowing when to turn back. The lamp is a clock, and it never lies.',
  'Crystal caves! The walls glow on their own. The air smells sweet and wrong. Gas, the old miners called it. Keep the flame away.',
  'The crystals hum, all on one note, as if something far below is breathing.',
  'Sixty pieces in one dive. The smelter ran all night. I have never seen the village so busy.',
  'Past the crystal gate the rock turns black and hot. The light here is red. Lava moves when you open its way, but it waits a heartbeat first.',
  'Emberstone. Warm to hold even up in the snow. The light the old folk spoke of, maybe. Or a piece of it.',
  'The magma gate is behind me. The walls pulse. Every so often the whole mine shudders, and loose rock rains down.',
  'Heartstone. It beats. Slowly, but it beats. I held it to my ear and heard the whole mountain.',
  'I can see it now, at the bottom of everything: a great red stone, glowing. Old tools lie around it. Someone stopped here, long ago, and could not finish.',
  'I broke the Heart, and the light came up the shaft like a sunrise. Every lamp in Deepward is lit. I think it will last a long, long time.',
  'Under the Heart there is more mine. Tobb says "told you". He did not tell me.',
  'The dark down here is hungry. It nibbles the edges of my light.',
  'The First Lamp is lit. Pip says even the moon looks jealous.',
];

// ---------- Heat (after the ending) ----------
// Each Heat level keeps the ones below and adds ONE clear rule. Rock is tougher and ore richer
// at every level. Beating a Heat (lighting the First Lamp at it) unlocks a Heat boon + a village flag.
export const HEAT_MAX = 5;
export const HEAT_RULES = [
  { name: 'Hard rock',     desc: 'Rock is tougher' },
  { name: 'Short wick',    desc: '15 s less light' },
  { name: 'Restless rock', desc: 'Loose rock falls twice as fast' },
  { name: 'No lanterns',   desc: 'No lost lanterns' },
  { name: 'Thin skin',     desc: 'One heart less' },
];
export const heatMods = (h) => ({
  hard: 1 + 0.3 * h,        // tougher rock (every level)
  hazards: 1 + 0.2 * h,     // a few more hazards (every level)
  ore: 1 + 0.15 * h,        // ...but more ore (every level)
  drain: 1,
  oil: h >= 2 ? -15 : 0,
  creak: h >= 3 ? 0.5 : 1,
  lanterns: h < 4,
  hearts: h >= 5 ? -1 : 0,
});

// ---------- story: villagers + Orla's lost pages ----------
// After every dive one villager says ONE short line. Lines follow how deep you've been
// (stage 0-4 = deepest layer, 5 = after the Heart, 6-7 = the deep layers). Keep them short and dry.
export const PEOPLE = [
  { id: 'tobb', name: 'Old Tobb', lines: [
    'Dig down. Come back up. Forty years, that is all mining is.',
    'The Stone. We called it the Ouch Layer.',
    "Crystal caves. Don't lick the walls. I won't say why.",
    'Magma. I went once. My eyebrows never came back.',
    'My sister Orla went for the Heart. Stubborn. Like you.',
    "Fine. You did it. I'm not crying. It's the light.",
    'Below the Heart? Orla always said there was more down.',
    'If you see her lamp down there... bring it home.',
    'Her lamp. On my windowsill. Don\'t tell anyone.',
  ], faint: ['Lost the pack? Happens. Mostly to you.', 'You look like a dropped pie.'] },
  { id: 'brann', name: 'Brann the smith', lines: [
    "Bring me ore, I'll make it sharp. More ore, sharper.",
    'Iron! Finally something worth hitting.',
    'Crystal edges. Pretty and mean. Like my sister.',
    'Emberstone keeps the forge warm all night. My feet thank you.',
    "A pick for the Heart. I've waited my whole life to make that one.",
    'Everyone wants lamps now. I miss when it was just picks.',
    'Ore that hums? Put it on the bench. Slowly.',
    'Whatever is down there, hit it twice.',
    'Sunstone. I don\'t even need the forge now. I\'m bored.',
  ], faint: ['A pick is only as good as the one who comes home with it.', 'Ore is not going to dig itself.'] },
  { id: 'pip', name: 'Pip', lines: [
    'Did you find the light yet?',
    'Is there a dragon down there? Can I have it?',
    'I found a crystal in my soup. Mum says it is salt.',
    'Can you bring me a lava? A small one.',
    'Is the Heart bigger than a house? Bigger than TWO houses?',
    'I can read under my blanket now! All night!',
    'Biscuit keeps going down the shaft. Is that allowed?',
    'Say hi to the bottom from me.',
    'Biscuit came home glowing. Mum says it is fine.',
  ], faint: ['You smell like smoke.', 'Did you fall over? I fall over too.'] },
  { id: 'cat', name: 'Biscuit', lines: ['Mrrp.', 'Mrrp.', 'Mrrp?', 'Mrrp. (She sits on your warm emberstone.)', 'Mrrp.', 'Purr.', 'Mrrp. (Her paws are dusty.)', 'Mrrp.', 'Mrrp. (She glows a little.)'],
    faint: ['Mrrp.'] },
];

// Orla's pages lie in the mine, one per dive at most, at about this depth (m).
export const PAGES = [
  { d: 22,  text: 'Coal, copper, mud in my boots. Tobb says I am mad. Tobb says that about soup.' },
  { d: 55,  text: 'The boulders down here are rude. One sat on my lunch.' },
  { d: 74,  text: 'If you are reading this, you dig like me. Mind your lamp.' },
  { d: 96,  text: 'The crystals all hum one note. Low. Like something asleep.' },
  { d: 114, text: 'Gas took my eyebrows. Tobb will laugh. Let him.' },
  { d: 136, text: 'Too hot for a coat. Too deep to go back for one.' },
  { d: 155, text: 'The rock beats down here. I am almost sure.' },
  { d: 176, text: 'I found it. A red stone as big as a cottage. It will not break.' },
  { d: 190, text: 'It is not the light. It is a lid. Something under it is still warm.' },
  { d: 215, text: 'Under the lid: roots. Old ones, and they glow. The mountain grew here, like a turnip.', after: 'heart' },
  { d: 252, text: 'Sunstone feeds a lamp. I tried eating one. Do not.', after: 'heart' },
  { d: 272, text: 'The First Lamp. Cold. It needs feeding, like a stove. Or a cat. I have nothing left to give it. I leave my lamp here so the next one finds the way. Tell Tobb his soup was always bad.', after: 'heart', camp: true },
];
