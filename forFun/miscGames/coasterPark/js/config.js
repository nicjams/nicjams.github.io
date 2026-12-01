// Game catalogue and tuning constants.

export const GRID = 52;                       // world is GRID × GRID tiles
export const PARK = { x0: 3, z0: 3, x1: 49, z1: 46 };   // owned land [x0, x1) × [z0, z1)
export const GATE = { x: 25, z: 46 };         // the park gate's centre tile (just outside the owned land)
export const MONTH_SECONDS = 120;             // real seconds per in-game month at 1×
export const MONTHS = ['March', 'April', 'May', 'June', 'July', 'August', 'September', 'October'];
export const YEAR_MONTHS = MONTHS.length;

export const START = { cash: 12000, loan: 10000, maxLoan: 40000, interest: 0.08 };

export const OBJECTIVE = { guests: 500, rating: 600, year: 3,
  text: 'Have at least 500 guests in the park and a park rating of 600 or more at the end of October, Year 3.' };

export const PRICES = { path: 12, queue: 15 };

// Flat rides. footprint [w, d]; front (+z) is where the entrance and exit huts go.
export const FLAT_RIDES = {
  carousel:  { name: 'Carousel',      cost: 2200, upkeep: 25, cap: 12, dur: 22, E: 1.6, I: 0.7, N: 0.4, price: 2, color: 0xe2544b },
  ferris:    { name: 'Ferris Wheel',  cost: 3600, upkeep: 30, cap: 20, dur: 36, E: 2.4, I: 0.9, N: 0.4, price: 2.5,   color: 0x2f6fde },
  teacups:   { name: 'Teacups',       cost: 2600, upkeep: 25, cap: 12, dur: 24, E: 2.6, I: 3.0, N: 4.2, price: 2.5,   color: 0xec6aa0 },
  swings:    { name: 'Swing Ride',    cost: 3200, upkeep: 30, cap: 12, dur: 26, E: 3.1, I: 3.6, N: 2.9, price: 3, color: 0x14a3a8 },
  pirateShip:{ name: 'Pirate Ship',   cost: 4200, upkeep: 35, cap: 20, dur: 28, E: 3.9, I: 4.8, N: 3.6, price: 3.5,   color: 0xb07a4a },
  dropTower: { name: 'Drop Tower',    cost: 6500, upkeep: 50, cap: 12, dur: 30, E: 5.2, I: 7.0, N: 3.1, price: 5,   color: 0x8e6bd8 },
};

export const SHOPS = {
  burger:   { name: 'Burger Bar',    cost: 500, upkeep: 25, price: 3,   good: 1.1, item: 'burger',   color: 0xe2544b },
  drinks:   { name: 'Drinks Stall',  cost: 450, upkeep: 20, price: 1.5, good: 0.4, item: 'drink',    color: 0x2f6fde },
  icecream: { name: 'Ice Cream',     cost: 500, upkeep: 25, price: 2,   good: 0.6, item: 'icecream', color: 0xec6aa0 },
  balloons: { name: 'Balloon Stall', cost: 350, upkeep: 15, price: 2.5, good: 0.5, item: 'balloon',  color: 0xf4c542 },
  toilets:  { name: 'Toilets',       cost: 400, upkeep: 30, price: 0,   good: 0,   item: 'toilet',   color: 0x8fc7e8 },
};

export const SCENERY = {
  treeOak:   { name: 'Oak',        cost: 30, beauty: 3 },
  treePine:  { name: 'Pine',       cost: 30, beauty: 3 },
  treeBirch: { name: 'Birch',      cost: 35, beauty: 3 },
  treePalm:  { name: 'Palm',       cost: 45, beauty: 4 },
  bush:      { name: 'Bush',       cost: 15, beauty: 1.5 },
  flowers:   { name: 'Flower Bed', cost: 25, beauty: 4 },
  hedge:     { name: 'Hedge',      cost: 12, beauty: 1 },
  fountain:  { name: 'Fountain',   cost: 400, beauty: 14 },
  statue:    { name: 'Statue',     cost: 250, beauty: 8 },
};

export const ADDITIONS = {
  bench: { name: 'Bench',       cost: 40 },
  bin:   { name: 'Litter Bin',  cost: 30 },
  lamp:  { name: 'Lamp',        cost: 30 },
};

export const STAFF = {
  handyman:    { name: 'Handyman',    wage: 50, shirt: 0x3f9a4a, does: 'Sweeps litter and cleans up sick' },
  mechanic:    { name: 'Mechanic',    wage: 70, shirt: 0xf28c38, does: 'Fixes rides that break down' },
  entertainer: { name: 'Entertainer', wage: 55, shirt: 0x8e6bd8, does: 'Cheers up guests nearby' },
};

// Coaster types: costs are per piece; `allows` lists the pieces it can use.
export const COASTERS = {
  steel:  { name: 'Steel Coaster',  station: 1600, cars: 5, carColor: 0xe2544b, rail: 0xe2544b, spine: 0xf6f4ef, support: 0xd9dde3,
            upkeep: 60, price: 5, allowSteep: true, allowInversions: true, allowBooster: true,
            blurb: 'Fast and smooth. Loops, rolls and launches.' },
  wooden: { name: 'Wooden Coaster', station: 1300, cars: 5, carColor: 0x2f6fde, rail: 0x8a5a36, spine: 0x8a5a36, support: 0xd8c3a0,
            upkeep: 55, price: 4.5, allowSteep: true, allowInversions: false, allowBooster: false,
            blurb: 'Rattly, wild and full of airtime. No inversions.' },
  junior: { name: 'Junior Coaster', station: 1000, cars: 4, carColor: 0xf4c542, rail: 0x14a3a8, spine: 0x14a3a8, support: 0xe7e9ec,
            upkeep: 35, price: 2.5, allowSteep: false, allowInversions: false, allowBooster: false, maxHeight: 4,
            blurb: 'Small and gentle — perfect for families.' },
};

export const PIECE_COST = {
  station: 0, straight: 45, slope: 80, turn: { S: 70, M: 110, L: 170 }, loop: 1100, roll: 850,
  brakes: 140, booster: 600, chain: 35,
};

export const COASTER_COLORS = [0xe2544b, 0x2f6fde, 0x14a3a8, 0xf4c542, 0xf28c38, 0x8e6bd8, 0xec6aa0, 0xf6f4ef, 0x3a3f4b, 0x4f9d4a];

export const FIRST_NAMES = ['Ava','Ben','Cleo','Dev','Ezra','Fay','Gus','Hana','Ivo','Jade','Kai','Lena','Milo','Nia','Otto','Pia','Quin','Rosa','Sami','Tess','Uma','Vic','Wren','Xavi','Yara','Zane','Ada','Bo','Cyd','Dot','Eli','Fern','Gio','Hal','Iris','Jon','Kit','Lux','Mae','Ned','Opal','Pip','Rex','Sol','Tam','Vera','Wes','Zoe'];
