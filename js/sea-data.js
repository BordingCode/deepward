// Deepward Chapter 2 — The Black Sea. All numbers + words in one place.
// One currency: Light (✹). Islands make it, the boat carries it home, the dock spends it.

export const SEA_W = 480, SEA_H = 1100;
export const DOCK = { x: 240, y: 1040, r: 84 };        // the First Lamp's shore: home, bank, repairs
export const ISLE_R = 64;                               // light radius of a lit island
export const START_LIGHT = 30;                          // Orla left a little in the boat

// prod = base × PROD[level] per second; cap = CAP_S seconds of production
export const PROD = [0, 1, 2.2, 3.6, 5.4, 7.6, 10.5, 14, 18.5];
export const CAP_S = 75;
export const PROD_MUL = 0.7;                           // global pace knob
export const UP_GROWTH = 1.8;                           // machine upgrade price × per level

export const ISLANDS = [
  { id: 'moss', name: 'Moss Isle', x: 150, y: 900, land: 16, cost: 25, base: 0.5, up: 30, machine: 'Moss bed', col: '#6ad08a' },
  { id: 'kiln', name: 'Kiln Rock', x: 352, y: 836, land: 16, cost: 220, base: 1.8, up: 180, machine: 'Kiln', col: '#ff9a4a' },
  { id: 'reef', name: 'Eel Reef', x: 88, y: 700, land: 18, cost: 900, base: 5, up: 600, machine: 'Eel net', col: '#4ad0d8' },
  { id: 'pier', name: 'Old Pier', x: 302, y: 636, land: 15, cost: 2600, base: 10, up: 1800, machine: 'Lamp works', col: '#e8c07a', gift: 'lines' },
  { id: 'spire', name: 'Crystal Spire', x: 410, y: 470, land: 15, cost: 7000, base: 18, up: 4500, machine: 'Prism', col: '#a8d8ff', gift: 'prism' },
  { id: 'fog', name: 'Fog Bank', x: 92, y: 420, land: 20, cost: 16000, base: 30, up: 9000, machine: 'Bellows', col: '#c8c0d8', gift: 'fog' },
  { id: 'sun', name: 'Sun Isle', x: 250, y: 150, land: 24, final: true, col: '#ffe070' },
];
export const isle = (id) => ISLANDS.find((i) => i.id === id);
export const MAX_LV = PROD.length - 1;
export const PRISM_MUL = 1.5;
export const SUN_NEED = 30000;                          // light you must carry to the Sun Isle in one trip

// Light lines (from the Old Pier): send an island's light straight home
export const LINE_FRAC = [0, 0.5, 1];
export const lineCost = (i, l) => Math.round(i.cost * (l === 0 ? 0.6 : 1.8));

// the dock: one row per upgrade, value per level
export const DOCK_UP = [
  { id: 'speed', name: 'Oars', vals: [30, 38, 46, 54, 62, 70], costs: [40, 220, 900, 3200, 9000], unit: '' },
  { id: 'hold', name: 'Hold', vals: [40, 90, 200, 450, 1000, 2400, 6000, 15000, 36000], costs: [30, 120, 450, 1500, 4500, 12000, 30000, 70000] },
  { id: 'lantern', name: 'Lantern', vals: [10, 15, 20, 26, 32], costs: [60, 400, 2000, 8000], unit: ' s' },
  { id: 'hull', name: 'Hull', vals: [3, 4, 5, 6], costs: [300, 2500, 12000], unit: '♥' },
];
export const dockUp = (id) => DOCK_UP.find((u) => u.id === id);

// the dark water
export const EEL_WARN = 1.1;      // ripple before the bite
export const EEL_HIT = 13;        // bite radius
export const BITE_LOSS = 0.25;    // share of the hold an eel takes
export const EEL_EVERY = [6, 1.5];// seconds between eels: near the dock → far north
export const FOG_DRAIN = 2;       // lantern burns ×2 in fog (until the Fog Bank is lit)
export const DEEP_Y = 330;        // north of this: the deep water, eels never rest
export const BOTTLES = [
  { x: 232, y: 770, page: 'Day 3 on the water. The eels can\'t see light. Neither can I, mostly.' },
  { x: 446, y: 650, page: 'Built a lamp on a rock. The rock seems pleased.' },
  { x: 36, y: 560, page: 'If Tobb asks: I\'m fine. If Tobb doesn\'t ask: typical.' },
  { x: 250, y: 340, page: 'Saw an island burning bright up north. Too far for one boat. Maybe for one stubborn one.' },
];

export const SEA_INTRO = 'Boat leaks only a bit. Bail if wet. —O.';

// who looks down the shaft when an island is lit (shown over the growing village)
export const TOWN_LINES = {
  moss: ['pip', 'There\'s a glow in the well! I\'m not drinking it.'],
  kiln: ['brann', 'Warm coals from below. My forge has never been so smug.'],
  reef: ['tobb', 'Light down there means someone\'s still going. Stubborn. Runs in the family.'],
  pier: ['pip', 'Someone built a pier down there. Who builds a pier in a hole?'],
  spire: ['brann', 'The windows sparkle now. The windows have never sparkled.'],
  fog: ['cat', 'Biscuit stares down the shaft. Biscuit approves.'],
};
export const GIFT_TEXT = { lines: 'Light lines unlocked', prism: 'All islands ×1.5', fog: 'Fog cleared' };
export const ORLA_END = ['You took your time.', 'I sent bottles.'];

// glow fish: drift in dark water; sail through to scoop light into the hold (active farming)
export const FISH_MAX = 14;       // alive at once
export const FISH_EVERY = 1.6;    // seconds between new ones
export const FISH_SECS = 4;       // worth = this many seconds of your total ✹/s (min FISH_MIN), ×(1 + 2·danger)
export const FISH_MIN = 4;
