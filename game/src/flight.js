// Copper Canyon Air Run — flight model and game state.
// Arcade physics with real trade-offs: throttle feeds speed, speed feeds
// lift, bank turns the nose, fuel and damage turn a sortie into decisions.
import { COURSE, PLANE, SCORING, RINGS } from './config.js';
import { groundHeight, makeRings, nextRing, onStrip, ringDistance } from './world.js';
import { clamp } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_CRASH = 'crash';
export const SCREEN_LANDED = 'landed';

export function makeState() {
  return {
    screen: SCREEN_TITLE,
    time: 0,
    score: 0,
    rings: makeRings(),
    ringsDone: 0,
    // The plane starts parked on the home strip, nose down the valley.
    x: 0,
    y: 48.5,
    z: -COURSE.stripLength / 2 + 30,
    heading: 0, // rad, 0 = +z down the valley
    pitch: 0,
    bank: 0,
    speed: 0,
    throttle: 0,
    fuel: PLANE.fuelCapacity,
    damage: 0,
    verticalSpeed: 0,
    message: '',
    messageUntil: 0,
    crashReason: '',
    landedAt: 0,
    perfectLanding: false,
    camera: 'chase', // 'chase' | 'cockpit'
    propAngle: 0,
    elapsed: 0,
  };
}

export function resetState(state) {
  const fresh = makeState();
  fresh.camera = state.camera;
  Object.assign(state, fresh);
}

/** Show a short message above the HUD. */
export function say(state, text, seconds = 3) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

function steerToward(state, tx, ty, tz, dt) {
  // Autopilot used by the screenshot scenes: bank toward the target,
  // pitch to hold its height, throttle to hold a target speed. It never
  // flies below the ground ahead: the target height is at least 25 m
  // above the terrain 150 m in front of the nose.
  const aheadX = state.x + Math.sin(state.heading) * 150;
  const aheadZ = state.z + Math.cos(state.heading) * 150;
  const safeY = groundHeight(aheadX, aheadZ) + 25;
  const target = nextRing(state.rings);
  // Final approach: once the rings are done, step down toward the strip
  // in two stages (56 m, then just above the ground) instead of holding
  // the 25 m terrain clearance, or she would never touch down.
  let targetSpeed = target ? 62 : 32;
  let holdY = Math.max(ty, safeY);
  if (!target) {
    const distToStrip = Math.abs(state.z - COURSE.farStripZ);
    if (distToStrip < 400) {
      // Touch down: aim just below wheels-down height over the strip, so
      // the descent actually reaches the ground instead of levelling off
      // a metre above it; over rough ground stay above it instead.
      holdY = Math.max(47.2, Math.min(52, groundHeight(aheadX, aheadZ) + 1.5));
      targetSpeed = 28;
    } else if (distToStrip < 1200) {
      holdY = Math.max(56, safeY);
      targetSpeed = 30;
    }
  }
  const dx = tx - state.x;
  const dz = tz - state.z;
  const wantHeading = Math.atan2(dx, dz);
  let dh = wantHeading - state.heading;
  while (dh > Math.PI) dh -= 2 * Math.PI;
  while (dh < -Math.PI) dh += 2 * Math.PI;
  const wantBank = clamp(dh * 1.4, -PLANE.maxBank, PLANE.maxBank);
  state.bank += clamp(wantBank - state.bank, -1.6 * dt, 1.6 * dt);
  const wantPitch = clamp((holdY - state.y) * 0.012, -0.35, 0.35);
  state.pitch += clamp(wantPitch - state.pitch, -0.9 * dt, 0.9 * dt);
  state.throttle = clamp(state.throttle + (targetSpeed - state.speed) * 0.02, 0, 1);
}

/**
 * Advance the simulation by dt seconds.
 * input: { pitch: -1..1 (pull up positive), roll: -1..1, throttle: -1..1 delta,
 *          brake: bool, mouseX: -1..1, mouseY: -1..1 }
 * autopilot: when set, flies itself toward the next ring / strip.
 * Returns an event string ('ring', 'crash', 'landed', 'fuel') or ''.
 */
export function stepFlight(state, input, dt, autopilot = false) {
  if (state.screen !== SCREEN_PLAY) return '';
  state.time += dt;
  state.elapsed += dt;

  if (autopilot) {
    const target = nextRing(state.rings);
    if (target) steerToward(state, target.x, target.y, target.z, dt);
    else steerToward(state, 0, 60, COURSE.farStripZ, dt);
  } else {
    // Keyboard: arrows pitch and bank; W/S (throttle delta) sets power.
    state.throttle = clamp(state.throttle + (input.throttle || 0) * dt * 0.7, 0, 1);
    if (input.brake) state.throttle = Math.max(0, state.throttle - dt * 1.5);
    const mousePitch = (input.mouseY || 0) * 0.35;
    const mouseRoll = (input.mouseX || 0) * 0.6;
    const wantPitch = clamp((input.pitch || 0) * PLANE.maxPitch + mousePitch, -PLANE.maxPitch, PLANE.maxPitch);
    const wantBank = clamp((input.roll || 0) * PLANE.maxBank + mouseRoll, -PLANE.maxBank, PLANE.maxBank);
    state.pitch += clamp(wantPitch - state.pitch, -2.2 * dt, 2.2 * dt);
    state.bank += clamp(wantBank - state.bank, -2.6 * dt, 2.6 * dt);
  }

  // Speed chases the throttle setting; drag grows with the square of speed.
  const targetSpeed = state.throttle * PLANE.maxSpeed;
  const drag = 0.25 + 0.35 * (state.speed / PLANE.maxSpeed);
  state.speed += (targetSpeed - state.speed) * Math.min(1, drag * dt);
  if (state.fuel <= 0) state.speed = Math.max(0, state.speed - 14 * dt);
  // A stalling wing only sinks her when she is airborne: on the strip the
  // wheels hold her up while the speed builds for take-off.
  const groundNow = groundHeight(state.x, state.z);
  const airborne = state.y > groundNow + 3;
  if (airborne && state.speed < PLANE.minFlySpeed) {
    state.speed = Math.max(0, state.speed - 6 * dt); // stalling wing sinks
  }

  // Heading follows the bank: bank right (positive) turns right, toward
  // +x, which is increasing heading measured from +z by atan2(x, z).
  state.heading += Math.sin(state.bank) * PLANE.turnRate * (state.speed / PLANE.maxSpeed) * dt * 1.6;
  const climb = Math.sin(state.pitch) * state.speed;
  const liftShortfall = airborne && state.speed < PLANE.minFlySpeed ? (PLANE.minFlySpeed - state.speed) * 0.35 : 0;
  state.verticalSpeed = climb - liftShortfall;
  state.y += state.verticalSpeed * dt;
  state.x += Math.sin(state.heading) * Math.cos(state.pitch) * state.speed * dt;
  state.z += Math.cos(state.heading) * Math.cos(state.pitch) * state.speed * dt;
  state.propAngle += (4 + state.throttle * 40) * dt;

  // Fuel: full power drinks it; gliding sips it.
  if (state.throttle > 0.05 && state.fuel > 0) {
    state.fuel = Math.max(0, state.fuel - PLANE.fuelBurn * state.throttle * dt);
    if (state.fuel === 0) {
      say(state, 'FUEL EMPTY — glide her home!', 4);
      return 'fuel';
    }
  }

  // Rings: fly through the hoop (inside the radius while crossing its plane).
  const ring = nextRing(state.rings);
  if (ring) {
    const before = state.z - Math.cos(state.heading) * state.speed * dt;
    const crossed = (before - ring.z) * (state.z - ring.z) <= 0 && state.speed > 5;
    if (crossed && ringDistance(ring, state.x, state.y, state.z) < COURSE.ringRadius) {
      ring.done = true;
      state.ringsDone += 1;
      state.score += SCORING.ringPoints;
      say(state, `RING ${state.ringsDone} / ${COURSE.ringCount} — +${SCORING.ringPoints}`, 2.5);
      if (state.ringsDone === COURSE.ringCount) {
        say(state, 'ALL RINGS — bring her home to the far strip!', 5);
      }
      return 'ring';
    }
  }

  // Ground contact.
  const ground = groundHeight(state.x, state.z);
  const strip = onStrip(state.x, state.z);
  if (state.y <= ground + 2.2) {
    const sink = -state.verticalSpeed;
    const onRunway = strip !== null && Math.abs(state.x) < COURSE.stripWidth / 2;
    if (onRunway && state.speed < 46 && sink < 4.5 && state.ringsDone === COURSE.ringCount) {
      return finishLanding(state);
    }
    if (onRunway && sink < 4.5) {
      // Rolling on the strip: rest on the wheels until the wing can lift
      // her (speed above the stall speed and the nose up). No crash.
      state.y = ground + 2.2;
      if (state.speed >= PLANE.minFlySpeed && state.pitch > 0.04) {
        state.verticalSpeed = Math.sin(state.pitch) * state.speed;
        state.y += state.verticalSpeed * dt;
      } else {
        state.verticalSpeed = 0;
      }
      return '';
    }
    state.crashReason =
      state.fuel <= 0
        ? 'Out of fuel — she came down in the canyon.'
        : sink > 9
          ? 'You flew her into the ground.'
          : 'Terrain strike — the canyon wins this round.';
    state.damage = 100;
    state.screen = SCREEN_CRASH;
    return 'crash';
  }

  // Lost in the hills: too far from the valley, turn back.
  if (Math.abs(state.x) > 900 || state.z < -400 || state.z > 7000) {
    state.crashReason = 'Lost — you flew out of the valley.';
    state.damage = 100;
    state.screen = SCREEN_CRASH;
    return 'crash';
  }
  return '';
}

function finishLanding(state) {
  state.screen = SCREEN_LANDED;
  state.landedAt = state.time;
  state.perfectLanding = state.speed < 42;
  let bonus = SCORING.landingPoints;
  if (state.perfectLanding) bonus += SCORING.perfectLandingBonus;
  const timeBonus = Math.max(0, Math.round((SCORING.parSeconds - state.elapsed) * SCORING.ringTimeBonus));
  const fuelBonus = Math.round(state.fuel * SCORING.fuelBonusPerUnit);
  state.score += bonus + timeBonus + fuelBonus;
  state.landingBreakdown = { bonus, timeBonus, fuelBonus };
  return 'landed';
}

/** Knots from m/s, feet from metres — the HUD's units. */
export const toKnots = (ms) => Math.round(ms * 1.94384);
export const toFeet = (m) => Math.round(m * 3.28084);
export const headingDeg = (rad) => {
  const d = Math.round(((rad * 180) / Math.PI) % 360);
  return d < 0 ? d + 360 : d;
};
