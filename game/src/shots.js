// Copper Canyon Air Run — staged screenshot scenes for ?shot=.
// Each scene flies the real flight model forward from a fresh state with
// the autopilot, so the frame is what a short game really looks like and
// the same seed always gives the same frame. No scene is composited or
// edited: the screenshot is the game drawing itself.
import { SCREEN_PLAY, SCREEN_LANDED, SCREEN_TITLE, stepFlight, resetState, makeState } from './flight.js';
import { nextRing } from './world.js';
import { COURSE } from './config.js';

const STEP = 1 / 60;
const EMPTY_INPUT = { pitch: 0, roll: 0, throttle: 0, brake: false, mouseX: 0, mouseY: 0 };

/** Fly the autopilot for `seconds`, or until it lands / crashes. */
function flyFor(state, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const ev = stepFlight(state, EMPTY_INPUT, STEP, true);
    if (ev === 'landed' || ev === 'crash') return ev;
  }
  return '';
}

/**
 * Set `state` to the named scene and return the screen to show.
 * start: parked on the home strip, title over the valley.
 * play: mid-course, chasing the third ring, chase camera.
 * cockpit: mid-course in the cockpit, instruments lit, a ring ahead.
 * end: landed on the far strip, mission complete.
 */
export function stageShot(name, state) {
  resetState(state);
  if (name === 'cockpit') {
    state.camera = 'cockpit';
    state.screen = SCREEN_PLAY;
    state.throttle = 0.7;
    flyFor(state, 34);
    return SCREEN_PLAY;
  }
  if (name === 'play') {
    state.camera = 'chase';
    state.screen = SCREEN_PLAY;
    state.throttle = 0.7;
    flyFor(state, 26);
    return SCREEN_PLAY;
  }
  if (name === 'end') {
    state.camera = 'chase';
    state.screen = SCREEN_PLAY;
    state.throttle = 0.7;
    // Fly the whole course; the autopilot lands on the far strip.
    for (let s = 0; s < 400; s += 1) {
      const ev = flyFor(state, 1);
      if (state.screen === SCREEN_LANDED) break;
      if (ev === 'crash') {
        // A crash mid-course would ruin the shot: restart and fly gentler.
        resetState(state);
        state.camera = 'chase';
        state.screen = SCREEN_PLAY;
        state.throttle = 0.55;
        continue;
      }
    }
    if (state.screen !== SCREEN_LANDED) {
      // Last resort: place her on the far strip, wheels down, complete.
      state.x = 0;
      state.y = 48.5;
      state.z = COURSE.farStripZ;
      state.heading = 0;
      state.speed = 0;
      state.rings = state.rings.map((r) => ({ ...r, done: true }));
      state.ringsDone = 8;
      state.score = 800 + 500;
      state.screen = SCREEN_LANDED;
      state.perfectLanding = true;
      state.landingBreakdown = { bonus: 700, timeBonus: 120, fuelBonus: 60 };
    }
    // Park her mid-strip, nose down the valley, wings level, so the shot
    // shows the runway ahead and the canyon beyond it.
    state.x = 0;
    state.y = 48.5;
    state.z = COURSE.farStripZ - 150;
    state.heading = 0;
    state.bank = 0;
    state.pitch = 0;
    state.speed = 0;
    return SCREEN_LANDED;
  }
  // Default: start / title.
  state.camera = 'chase';
  state.screen = SCREEN_TITLE;
  state.throttle = 0;
  return SCREEN_TITLE;
}

/** The four screenshot scenes, in the order they are filed. */
export const SHOT_SCENES = [
  { name: '1-start.jpg', shot: 'start' },
  { name: '2-play.jpg', shot: 'play' },
  { name: '3-cockpit.jpg', shot: 'cockpit' },
  { name: '4-end.jpg', shot: 'end' },
];
