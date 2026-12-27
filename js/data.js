// Deepward — static game data. No logic, no DOM.

export const TS = 16;              // tile size in game pixels
export const W = 48;               // mine width in tiles
export const GROUND = 10;          // row index of the surface (grass) row; rows above are sky
export const MINE_DEPTH = 120;     // diggable rows (milestone 1: soil + stone)
export const H = GROUND + MINE_DEPTH + 4;
export const SHAFT_X = 24;         // the old shaft under the headframe
export const DIRT_DEPTH = 28;      // soil layer thickness; stone below

// Tile ids (stored in a Uint8Array, so keep < 256)
export const T = {
  AIR: 0, DIRT: 1, STONE: 2, EDGE: 3, HARD: 4,
  COAL: 5, COPPER: 6, IRON: 7, SILVER: 8, GOLD: 9, GRASS: 10,
};

export const ORES = {
  coal:   { name: 'Coal',   value: 3,  color: '#2a2a30', shine: '#5c5c6a', note: 0 },
  copper: { name: 'Copper', value: 6,  color: '#c8723a', shine: '#f0a868', note: 1 },
  iron:   { name: 'Iron',   value: 12, color: '#a9876f', shine: '#e2c7b0', note: 2 },
  silver: { name: 'Silver', value: 22, color: '#b9c6d2', shine: '#ffffff', note: 3 },
  gold:   { name: 'Gold',   value: 40, color: '#e2ad2e', shine: '#fff2a0', note: 4 },
};
export const ORE_KEYS = Object.keys(ORES);

// hard = seconds to dig with the starting pick
export const TILES = [];
TILES[T.AIR]    = { name: 'air',     solid: false };
TILES[T.DIRT]   = { name: 'dirt',    solid: true, hard: 0.22, mat: 'soft' };
TILES[T.GRASS]  = { name: 'grass',   solid: true, hard: 0.2,  mat: 'soft' };
TILES[T.STONE]  = { name: 'stone',   solid: true, hard: 0.55, mat: 'hard' };
TILES[T.EDGE]   = { name: 'bedrock', solid: true, dig: false };
TILES[T.HARD]   = { name: 'deeprock',solid: true, dig: false };
TILES[T.COAL]   = { name: 'coal',    solid: true, hard: 0.4,  mat: 'soft', ore: 'coal' };
TILES[T.COPPER] = { name: 'copper',  solid: true, hard: 0.55, mat: 'hard', ore: 'copper' };
TILES[T.IRON]   = { name: 'iron',    solid: true, hard: 0.7,  mat: 'hard', ore: 'iron' };
TILES[T.SILVER] = { name: 'silver',  solid: true, hard: 0.8,  mat: 'hard', ore: 'silver' };
TILES[T.GOLD]   = { name: 'gold',    solid: true, hard: 0.85, mat: 'hard', ore: 'gold' };

// Ore veins: depth band (in rows below the grass) and how many veins
export const VEINS = [
  { tile: T.COAL,   from: 2,  to: 70,  count: 95, len: [2, 6] },
  { tile: T.COPPER, from: 8,  to: 95,  count: 70, len: [2, 5] },
  { tile: T.IRON,   from: 26, to: 119, count: 55, len: [2, 5] },
  { tile: T.SILVER, from: 55, to: 119, count: 34, len: [1, 4] },
  { tile: T.GOLD,   from: 84, to: 119, count: 22, len: [1, 3] },
];

// Tuning
export const OIL_DRAIN = 100 / 150;   // oil per second underground (100 oil = 2.5 min)
export const OIL_BASE = 100;
export const OIL_PER_TANK = 40;
export const PACK_BASE = 5;
export const PACK_PER_UPGRADE = 2;
export const PACK_STACK = 5;          // ore per backpack slot
export const START_LADDERS = 12;
export const LADDER_PRICE = 2;
export const HEARTS = 3;
export const FALL_HURT = [4, 7, 10];  // fall of >= n tiles costs 1, 2, 3 hearts
export const GRAVITY = 34;            // tiles/s²
export const MAX_FALL = 16;           // tiles/s
export const WALK_TIME = 0.13;
export const CLIMB_TIME = 0.17;
export const UPGRADES = {
  pack: { name: 'Bigger backpack', costs: [30, 80, 180], desc: '+2 slots' },
  tank: { name: 'Larger oil tank', costs: [40, 100, 220], desc: '+1 min of light' },
};
