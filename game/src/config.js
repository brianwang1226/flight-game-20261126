// Copper Canyon Air Run — tuning constants and the race course.
// One file, one job: every number the flight model, world and renderer share.
export const VIEW_W = 1280;
export const VIEW_H = 800;

// The course runs down a canyon valley from the home strip (z = 0) to the
// far strip (z = 6200). Eight gold rings hang over the river between them.
export const COURSE = {
  seed: 20261126,
  homeStripZ: 0,
  farStripZ: 6200,
  stripLength: 420,
  stripWidth: 34,
  ringRadius: 17,
  ringCount: 8,
};

// Ring centres: x wanders across the valley, height rides above the river.
export const RINGS = [
  { x: -40, y: 96, z: 750 },
  { x: 120, y: 130, z: 1450 },
  { x: -150, y: 110, z: 2150 },
  { x: 60, y: 165, z: 2850 },
  { x: -110, y: 145, z: 3550 },
  { x: 140, y: 190, z: 4250 },
  { x: -60, y: 170, z: 4950 },
  { x: 30, y: 150, z: 5600 },
];

export const PLANE = {
  maxSpeed: 96, // m/s at full throttle, level flight
  minFlySpeed: 26, // below this the wing stops lifting and she sinks
  cruiseThrottle: 0.62,
  climbRate: 9.5, // m/s at full power, nose up
  turnRate: 0.62, // rad/s at full bank
  maxBank: 1.05, // rad
  maxPitch: 0.5, // rad
  fuelCapacity: 100,
  fuelBurn: 0.42, // units/s at full throttle
  damageOnScrape: 34,
};

export const SCORING = {
  ringPoints: 100,
  ringTimeBonus: 12, // per second under par, at the finish
  parSeconds: 150,
  landingPoints: 500,
  perfectLandingBonus: 200, // touchdown under 42 m/s on the strip
  fuelBonusPerUnit: 2,
};

export const COLOURS = {
  skyTop: '#1d4e89',
  skyMid: '#7fb2dd',
  skyLow: '#f6cf8e',
  sun: '#fff3c4',
  haze: '#cfe0ee',
  grassLow: '#5d8a3c',
  grassHigh: '#7fae56',
  rock: '#8a7a68',
  snow: '#eef3f6',
  river: '#3f8fd2',
  sand: '#d9c08a',
  pine: '#2e5d33',
  pineTrunk: '#6b4a2f',
  strip: '#3a3f46',
  stripLine: '#f2f2e8',
  ringGold: '#ffc93c',
  ringDone: '#7ee081',
  panel: '#20242c',
  panelGlow: '#ffb347',
  hud: '#eaf6ff',
  hudWarn: '#ff5d47',
};
