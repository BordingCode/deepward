// Deepward — static game data. No logic, no DOM.

export const TS = 16;              // tile size in game pixels
export const W = 48;               // mine width in tiles
export const GROUND = 10;          // row index of the surface (grass) row; rows above are sky
export const MINE_DEPTH = 120;     // diggable rows (milestone 1: soil + stone)
export const H = GROUND + MINE_DEPTH + 4;
export const SHAFT_X = 24;         // the old shaft under the headframe
export const DIRT_DEPTH = 28;      // soil layer thickness; stone below
export const DEEP_DEPTH = 62;      // deeprock below this: needs the Tempered pick

// Tile ids (stored in a Uint8Array, so keep < 256)
export const T = {
  AIR: 0, DIRT: 1, STONE: 2, EDGE: 3, HARD: 4,
  COAL: 5, COPPER: 6, IRON: 7, SILVER: 8, GOLD: 9, GRASS: 10, DEEP: 11,
  GRAVEL: 12, BOULDER: 13, OIL: 14, LANTERN: 15,
};

export const ORES = {
  coal:   { name: 'Coal',   value: 3,  color: '#2a2a30', shine: '#9a9aac', note: 0 },
  copper: { name: 'Copper', value: 6,  color: '#c8723a', shine: '#f0a868', note: 1 },
  iron:   { name: 'Iron',   value: 12, color: '#a9876f', shine: '#e2c7b0', note: 2 },
  silver: { name: 'Silver', value: 24, color: '#b9c6d2', shine: '#ffffff', note: 3 },
  gold:   { name: 'Gold',   value: 45, color: '#e2ad2e', shine: '#fff2a0', note: 4 },
};
export const ORE_KEYS = Object.keys(ORES);

// hard = seconds to dig with the starting pick; pick = pick tier needed
export const TILES = [];
TILES[T.AIR]    = { name: 'air',      solid: false };
TILES[T.DIRT]   = { name: 'dirt',     solid: true, hard: 0.31, mat: 'soft' };
TILES[T.GRASS]  = { name: 'grass',    solid: true, hard: 0.28,  mat: 'soft' };
TILES[T.STONE]  = { name: 'stone',    solid: true, hard: 0.77, mat: 'hard' };
TILES[T.DEEP]   = { name: 'deeprock', solid: true, hard: 1.26,  mat: 'hard', pick: 1 };
TILES[T.GRAVEL] = { name: 'gravel',   solid: true, hard: 0.3,  mat: 'soft', loose: true };
TILES[T.BOULDER]= { name: 'boulder',  solid: true, hard: 0.95, mat: 'hard', loose: true };
TILES[T.OIL]    = { name: 'oil pocket', solid: true, hard: 0.45, mat: 'soft', oil: 25 };
TILES[T.LANTERN]= { name: 'lost lantern', solid: false, oil: 15 };
TILES[T.EDGE]   = { name: 'bedrock',  solid: true, dig: false };
TILES[T.HARD]   = { name: 'the deep', solid: true, dig: false };
TILES[T.COAL]   = { name: 'coal',     solid: true, hard: 0.56,  mat: 'soft', ore: 'coal' };
TILES[T.COPPER] = { name: 'copper',   solid: true, hard: 0.77, mat: 'hard', ore: 'copper' };
TILES[T.IRON]   = { name: 'iron',     solid: true, hard: 0.98,  mat: 'hard', ore: 'iron' };
TILES[T.SILVER] = { name: 'silver',   solid: true, hard: 1.19, mat: 'hard', ore: 'silver' };
TILES[T.GOLD]   = { name: 'gold',     solid: true, hard: 1.33, mat: 'hard', ore: 'gold' };

// Ore veins: depth band (in rows below the grass) and how many veins.
// Ore inside deeprock is itself as hard as deeprock (see world.digInfo).
export const VEINS = [
  { tile: T.COAL,   from: 2,  to: 60,  count: 80, len: [2, 6] },
  { tile: T.COPPER, from: 7,  to: 80,  count: 65, len: [2, 5] },
  { tile: T.IRON,   from: 24, to: 119, count: 55, len: [2, 5] },
  { tile: T.SILVER, from: 50, to: 119, count: 40, len: [1, 4] },
  { tile: T.GOLD,   from: 66, to: 119, count: 34, len: [1, 3] },
];

// Tuning
export const OIL_DRAIN = 100 / 90;    // oil per second underground (100 oil = 90 s)
export const OIL_BASE = 100;
export const PACK_BASE = 20;          // pieces of ore the pack holds
export const HEARTS = 3;
export const FALL_HURT = [3, 5, 7];    // fall of >= n tiles costs 1, 2, 3 hearts (boots add to these)
export const GRAVITY = 34;            // tiles/s²
export const MAX_FALL = 16;           // tiles/s
export const WALK_TIME = 0.13;
export const CLIMB_DOWN_TIME = 0.17;
export const HOP_TIME = 0.22;         // stepping up onto a 1-tile ledge
export const RECALL_BASE = 1.5;        // seconds the teleport home charges, plus...
export const RECALL_PER_M = 0.06;      // ...this much per metre of depth (60 m = 5.1 s)
export const CREAK_TIME = 1.0;        // loose rock warns this long before it drops
export const CHAIN_CREAK = 0.12;      // rock resting on a falling rock follows almost at once
export const ROCK_HURT = [1, 2];      // hearts: a short drop / a drop of 3+ tiles

// ---------- skill tree ----------
// Bought with coins between runs. req = another node that must have at least one level.
export const BRANCHES = [
  { id: 'lamp', name: 'Lamp', icon: '✹' },
  { id: 'pick', name: 'Pick', icon: '⛏' },
  { id: 'pack', name: 'Pack', icon: '▣' },
  { id: 'gear', name: 'Gear', icon: '⛑' },
];
// Upgrades are paid in ORE from the village store (whatever you brought home). One recipe per level.
export const TREE = [
  { id: 'tank',     branch: 'lamp', name: 'Bigger oil tank',    costs: [{ coal: 6, copper: 2 }, { copper: 6, iron: 3 }, { iron: 6, silver: 3 }, { silver: 5, gold: 4 }], desc: (l) => `+18 seconds of light (${90 + 18 * l}s now)` },
  { id: 'bright',   branch: 'lamp', name: 'Polished reflector', costs: [{ coal: 8, copper: 4 }, { iron: 5, silver: 3 }], req: 'tank', desc: () => 'Your lamp lights a wider circle' },
  { id: 'ember',    branch: 'lamp', name: 'Ember reserve',      costs: [{ coal: 15, iron: 4 }, { silver: 4, gold: 4 }], req: 'bright', desc: (l) => `When the oil runs out, the wick glows ${6 * Math.max(1, l)} more seconds` },
  { id: 'sharp',    branch: 'pick', name: 'Sharper pick',       costs: [{ coal: 5 }, { coal: 4, copper: 6 }, { copper: 4, iron: 6 }, { silver: 4, gold: 3 }], desc: () => 'Dig 15% faster per level' },
  { id: 'eye',      branch: 'pick', name: "Prospector's eye",   costs: [{ copper: 8, iron: 2 }], req: 'sharp', desc: () => 'Ore glints in the dark, even outside your light' },
  { id: 'tempered', branch: 'pick', name: 'Tempered pick',      costs: [{ iron: 10, silver: 3 }], req: 'sharp', reqLevel: 2, desc: () => `Breaks deeprock (below ${62} m), where the gold sits` },
  { id: 'slots',    branch: 'pack', name: 'More pockets',       costs: [{ coal: 8, copper: 3 }, { copper: 6, iron: 4 }, { iron: 6, silver: 4 }], desc: (l) => `Carry 5 more ore (${PACK_BASE + 5 * l} now)` },
  { id: 'stack',    branch: 'pack', name: 'Ore sacks',          costs: [{ copper: 6, iron: 6 }, { silver: 5, gold: 3 }], req: 'slots', desc: () => 'Carry 10 more ore per level' },
  { id: 'double',   branch: 'pack', name: 'Lucky strikes',      costs: [{ iron: 6, silver: 4 }, { silver: 4, gold: 6 }], req: 'stack', desc: () => '15% chance per level to get double ore' },
  { id: 'beacon',   branch: 'gear', name: 'Tuned beacon',       costs: [{ coal: 4, copper: 5 }, { copper: 4, iron: 5 }, { silver: 4, gold: 2 }], desc: () => 'The teleport home charges 25% faster per level' },
  { id: 'boots',    branch: 'gear', name: 'Sturdy boots',       costs: [{ coal: 6, copper: 3 }, { iron: 5 }], desc: () => 'Falls must be 1 m longer to hurt' },
  { id: 'helmet',   branch: 'gear', name: 'Steel helmet',       costs: [{ copper: 4, iron: 6 }], req: 'boots', desc: () => 'Falling rocks hurt 1 heart less' },
];
