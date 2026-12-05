// VELA REACH — tuning, palette and the star system, all in one place.
// The playfield is a 3200x2000 star map; the renderer shows a 1280x720
// window of it through a camera that follows the ship.

export const FIELD = { width: 3200, height: 2000 };
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  accel: 260,
  maxSpeed: 330,
  drag: 0.4,
  brake: 420,
  fuelBurn: 0.42, // fuel per second at full thrust
  turnRate: 5.2,
};

export const RES = {
  fuelMax: 100,
  hullMax: 100,
  he3Goal: 150, // Helium-3 to bring home for the win
  surveyData: 25,
  surveySeconds: 3,
  dockRange: 110,
  refuelRate: 16,
  repairRate: 6,
  repairTitaniumPerHull: 0.2,
};

export const FLARE = { every: 110, warn: 8, duration: 6, radius: 520, dps: 2 };

/** Ship refits bought at the Anchorage while docked. Costs are paid in
 *  harvested resources; each level is a permanent improvement for the run. */
export const UPGRADES = {
  engine: { name: 'Ion Engine Mk II', cost: { titanium: 20 }, max: 2, desc: '+45 top speed' },
  hull: { name: 'Ablative Plating', cost: { titanium: 15, data: 10 }, max: 2, desc: '+25 max hull, repairs 25' },
  tank: { name: 'Aux Fuel Tank', cost: { titanium: 20 }, max: 2, desc: '+25 max fuel, refuels 25' },
};

/** Distress beacons: drifting finds worth a detour. Fly within range to
 *  recover one; each pays data and writes its story into the ship's log. */
export const BEACON = { count: 2, rewardData: 15, range: 90 };

/** A site worth reaching. orbit: distance from the sun; angle0: starting
 *  angle; period: seconds per orbit (0 = fixed in place); ySquash keeps
 *  tall orbits inside the map. yield: what harvesting here gives per second. */
export const BODIES = [
  {
    id: 'sun', kind: 'sun', name: 'Vela Prime', orbit: 0, angle0: 0, period: 0,
    ySquash: 1, radius: 150, color: '#ffb347', color2: '#ff5e3a',
    blurb: 'A young G-type star, restless with flares.',
  },
  {
    id: 'anchorage', kind: 'station', name: 'Kestrel Anchorage', orbit: 0, angle0: 0, period: 0,
    ySquash: 1, radius: 26, fixed: [1050, 480], color: '#7dd3fc', color2: '#38bdf8',
    blurb: 'Home station. Dock here to refuel and repair.',
  },
  {
    id: 'cinder', kind: 'planet', name: 'Cinder', orbit: 400, angle0: 0.6, period: 300,
    ySquash: 0.62, radius: 46, color: '#f97316', color2: '#7c2d12', detail: 'craters',
    yield: { titanium: 6 }, survey: 'Lava rivers braid the night side; the crust is rich in titanium.',
  },
  {
    id: 'thalassa', kind: 'planet', name: 'Thalassa', orbit: 580, angle0: 2.4, period: 360,
    ySquash: 0.62, radius: 58, color: '#38bdf8', color2: '#0c4a6e', detail: 'clouds',
    yield: { xenocrystal: 3, data: 2 }, survey: 'A world ocean under thin ice. Something glints in the deep trenches.',
  },
  {
    id: 'ferrum', kind: 'planet', name: 'Ferrum', orbit: 780, angle0: 4.4, period: 420,
    ySquash: 0.62, radius: 52, color: '#d97706', color2: '#451a03', detail: 'craters',
    yield: { titanium: 6 }, survey: 'Rust-red dunes hide iron canyons and the bones of old dunes.',
  },
  {
    id: 'zephyria', kind: 'planet', name: 'Zephyria', orbit: 980, angle0: 1.2, period: 480,
    ySquash: 0.62, radius: 84, color: '#c084fc', color2: '#4c1d95', ring: true, detail: 'bands',
    yield: { he3: 6 }, survey: 'A ringed giant. Its upper clouds are thick with helium-3.',
  },
  {
    id: 'myrrh', kind: 'planet', name: 'Myrrh', orbit: 1180, angle0: 3.5, period: 540,
    ySquash: 0.62, radius: 62, color: '#4ade80', color2: '#14532d', detail: 'clouds',
    yield: { xenocrystal: 3, data: 2 }, survey: 'Jungle continents breathe spores that crystallise into xenocrystals.',
  },
  {
    id: 'glacies', kind: 'planet', name: 'Glacies', orbit: 1380, angle0: 5.3, period: 620,
    ySquash: 0.62, radius: 56, color: '#e0f2fe', color2: '#0369a1', detail: 'cracks',
    yield: { he3: 5 }, survey: 'An ice giant moon system; frozen helium-3 vents from the cracks.',
  },
  {
    id: 'aurelia', kind: 'planet', name: 'Aurelia', orbit: 1560, angle0: 2.0, period: 700,
    ySquash: 0.62, radius: 70, color: '#fbbf24', color2: '#92400e', detail: 'bands',
    yield: { he3: 4, data: 2 }, survey: 'Golden dunes under a thin sky; helium-3 seeps from the deep erg.',
  },
  {
    id: 'meridian', kind: 'derelict', name: 'SS Meridian', orbit: 0, angle0: 0, period: 0,
    ySquash: 1, radius: 30, fixed: [560, 1560], color: '#fbbf24', color2: '#92400e',
    yield: { data: 6, titanium: 2 }, survey: 'A century-old colony ship, dark and drifting. Its logs are intact.',
  },
  {
    id: 'halcyon', kind: 'derelict', name: 'SS Halcyon', orbit: 0, angle0: 0, period: 0,
    ySquash: 1, radius: 28, fixed: [2950, 1620], color: '#a5b4fc', color2: '#3730a3',
    yield: { data: 6, xeno: 2 }, survey: 'A lost science vessel, its crew logs still warm in the databanks.',
  },
  {
    id: 'whisper', kind: 'anomaly', name: 'The Whisper', orbit: 0, angle0: 0, period: 0,
    ySquash: 1, radius: 34, fixed: [2720, 420], color: '#f0abfc', color2: '#701a75',
    yield: { data: 8 }, survey: 'A signal that answers in your own voice, a half-second late.',
  },
];

/** Sites that must be surveyed for the expedition to count as complete. */
export const SURVEY_SITES = ['cinder', 'thalassa', 'ferrum', 'zephyria', 'myrrh', 'glacies', 'aurelia', 'meridian', 'halcyon', 'whisper'];

export const BELT = { orbit: 880, count: 30, ySquash: 0.62, minR: 7, maxR: 16, titanium: 4 };

export const PALETTE = {
  backdrop: '#05070f',
  panel: 'rgba(10, 16, 32, 0.82)',
  panelEdge: 'rgba(125, 211, 252, 0.35)',
  text: '#e8f1ff',
  muted: '#93a7c4',
  accent: '#7dd3fc',
  gold: '#fbbf24',
  green: '#4ade80',
  red: '#f87171',
  he3: '#c084fc',
  titanium: '#fb923c',
  xeno: '#4ade80',
  data: '#7dd3fc',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BEST_KEY = 'vela-reach.best';
