// Deepward Chapter 3 — The Valley. A small town-builder through the seasons. All numbers + words here.
// Three goods (food, wood, stone) + people. Where you build matters (neighbours), winter bites.

export const VW = 12, VH = 22;                 // map in tiles
export const SEASON_LEN = 40;                  // seconds per season
export const SEASONS = [
  { id: 'spring', name: 'Spring', field: 1.0 },
  { id: 'summer', name: 'Summer', field: 1.4 },
  { id: 'autumn', name: 'Autumn', field: 1.1 },
  { id: 'winter', name: 'Winter', field: 0 },
];
export const EAT = 0.05;          // food per person per second
export const HEAT = 0.07;         // wood per house per second, winter only
export const GROW_EVERY = 7;      // a newcomer every N s when there's food + room
export const LEAVE_EVERY = 5;     // someone leaves every N s when hungry or cold
export const STORE_BASE = 120;    // max of each good
export const START = { food: 30, wood: 45, stone: 0, people: 4 };
export const IDLE_WOOD = 0.015;  // idle people gather sticks: never stuck without wood
export const CHOP = { forest: ['wood', 3], rock: ['stone', 2] };   // tap by hand
export const PRICE_GROWTH = 1.22; // each copy of a building costs more

// terrain
export const TER = {
  grass: { name: 'Meadow' }, forest: { name: 'Forest' }, rock: { name: 'Rocks' }, water: { name: 'River' },
  hill: { name: 'Sun Hill' }, ruin: { name: 'Old ruin' }, home: { name: 'The village' },
};

// buildings: where they go, what they need, what they make (per second, before season/neighbours)
export const BUILD = [
  { id: 'house', name: 'House', on: ['grass'], cost: { wood: 12 }, room: 4, desc: '+4 people. Burns wood in winter.' },
  { id: 'field', name: 'Field', on: ['grass'], cost: { wood: 6 }, work: 1, make: 'food', rate: 0.32, desc: 'Food. ×1.5 next to the river. Nothing in winter.' },
  { id: 'fisher', name: 'Fisher', on: ['grass'], near: 'water', cost: { wood: 14 }, work: 1, make: 'food', rate: 0.09, per: 'water', desc: 'Food all year. More per river tile around.' },
  { id: 'cutter', name: 'Woodcutter', on: ['grass'], near: 'forest', cost: { wood: 8 }, work: 1, make: 'wood', rate: 0.07, per: 'forest', desc: 'Wood. More per forest around.' },
  { id: 'quarry', name: 'Quarry', on: ['grass', 'rock'], near: 'rock', cost: { wood: 18 }, work: 2, make: 'stone', rate: 0.06, per: 'rock', desc: 'Stone. More per rock around.' },
  { id: 'mill', name: 'Mill', on: ['grass'], cost: { wood: 30, stone: 15 }, work: 1, desc: 'Fields around it ×1.3.' },
  { id: 'store', name: 'Storehouse', on: ['grass'], cost: { wood: 25, stone: 12 }, desc: '+100 of every good.' },
  { id: 'lamp', name: 'Lamp post', on: ['grass', 'rock', 'forest'], cost: { wood: 10, stone: 8 }, desc: 'Clears the frost around it.' },
  { id: 'bell', name: 'The Sun Bell', on: ['hill'], cost: { wood: 500, stone: 600 }, needPeople: 60, desc: 'Ring it for midsummer.' },
];
export const bdef = (id) => BUILD.find((b) => b.id === id);
export const LAMP_R = 3.6;           // frost cleared around a lamp (tiles, round)
export const MILL_BOOST = 0.3, RIVER_BOOST = 0.5;

// helpers: one per building, each better at one thing
export const HELPERS = [
  { id: 'pip', name: 'Pip', on: ['field', 'fisher'], desc: 'Food ×2 here.', from: 'start' },
  { id: 'brann', name: 'Brann', on: ['cutter', 'quarry'], desc: 'Wood or stone ×2 here.', from: 'start' },
  { id: 'tobb', name: 'Old Tobb', on: ['house'], desc: '+4 people here. Tells stories.', from: 'start' },
  { id: 'orla', name: 'Orla', on: ['lamp'], desc: 'Clears 2 more tiles of frost.', from: 'lamp' },
  { id: 'cat', name: 'Biscuit', on: ['store'], desc: 'No rats. +100 storage here.', from: 'ruin' },
];

// ruins: pick one of two finds (a trade-off)
export const RELICS = [
  { id: 'plough', name: 'Old plough', desc: 'Fields ×1.25' },
  { id: 'saw', name: 'Rusty saw', desc: 'Woodcutters ×1.25' },
  { id: 'pick', name: 'Your old pick', desc: 'Quarries ×1.4' },
  { id: 'stove', name: 'Iron stove', desc: 'Houses burn half the wood' },
  { id: 'net', name: 'Orla\'s net', desc: 'Fishers ×1.5' },
  { id: 'crate', name: 'Supply crate', desc: '+60 wood, +40 stone', once: { wood: 60, stone: 40 } },
  { id: 'seed', name: 'Winter seeds', desc: 'Fields make a little in winter' },
  { id: 'horn', name: 'Brass horn', desc: 'Newcomers come twice as fast' },
];

// at the start of a season, sometimes one thing happens
export const EVENT_CHANCE = 0.55;
export const EVENTS = [
  { id: 'flood', when: 'spring', text: 'The river floods. Fields by the water rest.' },
  { id: 'sunny', when: ['spring', 'summer'], text: 'Long sunny days. Fields ×1.5.' },
  { id: 'rats', when: 'autumn', text: 'Rats in the stores! −30% food.', unless: 'cat', unlessText: 'Biscuit handled the rats.' },
  { id: 'wolves', when: 'winter', text: 'Wolves in the frost! −25% food.', unless: 'lamps3', unlessText: 'The lamps kept the wolves away.' },
  { id: 'travelers', when: ['spring', 'summer', 'autumn'], text: 'Travelers arrive. +3 people if there\'s room.' },
  { id: 'merchant', when: ['summer', 'autumn'], text: 'A merchant offers a trade.', trade: true },
  { id: 'cold', when: 'winter', text: 'A hard frost. Houses burn double.' },
];
export const TRADES = [{ give: { wood: 30 }, get: { stone: 20 } }, { give: { food: 40 }, get: { wood: 35 } }, { give: { stone: 25 }, get: { food: 50 } }];

// people say one line now and then (season start)
export const VALLEY_LINES = [
  ['tobb', 'Sun on my face. I\'d forgotten. Don\'t tell anyone I cried.'],
  ['pip', 'There\'s grass! Real grass! It\'s itchy!'],
  ['brann', 'Stone up here is softer than the Heart. Almost insulting.'],
  ['orla', 'Thirty years in the dark and you lot still can\'t stack wood.'],
  ['cat', 'Biscuit has found the one sunny spot. It is now Biscuit\'s.'],
  ['tobb', 'Winter\'s coming. It always is. Chop wood.'],
  ['pip', 'I named a cow. Then I named all the cows. They\'re all called Biscuit.'],
  ['orla', 'Ring that bell and I\'m taking a nap. A long one.'],
];
export const VALLEY_INTRO = 'The frost is melting. Build the valley, get through the winters, ring the Sun Bell.';
export const BELL_END = ['The bell rang over the valley.', 'Nobody went to bed.'];
