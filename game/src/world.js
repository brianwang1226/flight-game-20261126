// Copper Canyon Air Run — the canyon: terrain height, river, forest,
// clouds, both airstrips and the ring course. Pure functions of (x, z)
// plus pre-rolled decoration, so the renderer and the flight model agree.
import { COURSE, RINGS, COLOURS } from './config.js';
import { makeNoise, mulberry32, clamp } from './random.js';

const noise = makeNoise(COURSE.seed);
const noiseFar = makeNoise(COURSE.seed + 77);

/** The river meanders down the valley floor: its centreline x at height z. */
export function riverX(z) {
  return 55 * Math.sin(z * 0.00042) + 28 * Math.sin(z * 0.0011 + 1.7);
}

/** Ground height in metres at world (x, z). Valley floor ~40, walls rise. */
export function groundHeight(x, z) {
  const dist = Math.abs(x - riverX(z));
  // Canyon walls: gentle near the river, steep beyond 260 m out.
  const wall = Math.pow(clamp((dist - 180) / 420, 0, 1), 1.7) * 320;
  const rolling =
    (noise(x * 0.004, z * 0.004) - 0.5) * 46 +
    (noiseFar(x * 0.0016 + 9, z * 0.0016) - 0.5) * 150;
  const floor = 42 + (noise(x * 0.01, z * 0.01) - 0.5) * 10;
  let h = floor + wall + rolling * clamp(dist / 260, 0.25, 1);
  // Flatten the two airstrips so a landing is possible.
  for (const cz of [COURSE.homeStripZ, COURSE.farStripZ]) {
    const dz = Math.abs(z - cz);
    if (dz < COURSE.stripLength / 2 + 60 && Math.abs(x) < 90) {
      const t = clamp(1 - dz / (COURSE.stripLength / 2 + 60), 0, 1);
      h = h * (1 - t) + 46 * t;
    }
  }
  return h;
}

/** Is (x, z) on a runway strip (for landing checks and drawing)? */
export function onStrip(x, z) {
  for (const cz of [COURSE.homeStripZ, COURSE.farStripZ]) {
    if (
      Math.abs(z - cz) < COURSE.stripLength / 2 &&
      Math.abs(x) < COURSE.stripWidth / 2
    ) {
      return cz;
    }
  }
  return null;
}

/** Terrain colour at a ground point: grass, rock, snow, sand by the river. */
export function groundColour(x, z, h) {
  const dist = Math.abs(x - riverX(z));
  if (dist < 18 && h < 62) return COLOURS.sand; // riverbank
  if (h > 300) return COLOURS.snow;
  if (h > 185) return COLOURS.rock;
  const n = noise(x * 0.02 + 3, z * 0.02);
  return n > 0.5 ? COLOURS.grassHigh : COLOURS.grassLow;
}

/** Is (x, z) in the river (water, not land)? */
export function inRiver(x, z) {
  return Math.abs(x - riverX(z)) < 16 && groundHeight(x, z) < 62;
}

// --- Decoration, rolled once from the seed ---------------------------------
function scatter(count, minZ, maxZ, minAbsX, maxAbsX, minH, maxH) {
  const rnd = mulberry32(COURSE.seed + count);
  const out = [];
  let guard = 0;
  while (out.length < count && guard < count * 40) {
    guard += 1;
    const x = (rnd() * 2 - 1) * maxAbsX;
    const z = minZ + rnd() * (maxZ - minZ);
    if (Math.abs(x) < minAbsX) continue;
    const h = groundHeight(x, z);
    if (h < minH || h > maxH) continue;
    if (onStrip(x, z) !== null) continue;
    out.push({ x, z, h, s: 0.7 + rnd() * 0.9, v: rnd() });
  }
  return out;
}

/** Pine trees on the valley slopes. */
export const TREES = scatter(240, -300, 6600, 60, 560, 48, 210);
/** Boulders on the high ground. */
export const ROCKS = scatter(90, -300, 6600, 120, 700, 150, 380);

/** Drifting clouds: flat-shaded puffs the plane can fly under. */
export const CLOUDS = (() => {
  const rnd = mulberry32(COURSE.seed + 999);
  const out = [];
  for (let i = 0; i < 26; i += 1) {
    out.push({
      x: (rnd() * 2 - 1) * 900,
      y: 260 + rnd() * 160,
      z: -200 + rnd() * 6800,
      r: 60 + rnd() * 110,
      v: rnd(),
    });
  }
  return out;
})();

/** Ring course state: which rings are collected, in order. */
export function makeRings() {
  return RINGS.map((r) => ({ ...r, done: false }));
}

/** The next ring the pilot must fly through, or null when all are done. */
export function nextRing(rings) {
  for (const ring of rings) if (!ring.done) return ring;
  return null;
}

/** Distance from a point to a ring centre (metres). */
export function ringDistance(ring, px, py, pz) {
  const dx = px - ring.x;
  const dy = py - ring.y;
  const dz = pz - ring.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
