// Copper Canyon Air Run — boot and game loop.
// Opens the canvas, wires input and sound, runs the flight model at a
// fixed step and draws every frame. With ?shot=<scene> it stages one
// deterministic scene and draws it once, for screenshots.
import { VIEW_W, VIEW_H } from './config.js';
import { makeState, resetState, stepFlight, say, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSE, SCREEN_CRASH, SCREEN_LANDED } from './flight.js';
import { drawFrame } from './render.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const state = makeState();
const audio = makeAudio();
const { input, attach } = makeInput();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const shotMode = shotName !== null;

if (shotMode) {
  // Screenshot mode: stage the scene and draw one frame immediately.
  stageShot(shotName, state);
  drawFrame(ctx, state);
  document.title = `Copper Canyon Air Run — ${shotName}`;
  window.__shotReady = true;
} else {
  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 60;

  attach(canvas, {
    onStart() {
      audio.unlock();
      if (state.screen === SCREEN_TITLE) {
        state.screen = SCREEN_PLAY;
        state.throttle = 0.55;
        say(state, 'Throttle up with W — fly through the gold rings!', 4);
      }
    },
    onCamera() {
      state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
      say(state, state.camera === 'cockpit' ? 'Cockpit view' : 'Chase view', 1.5);
    },
    onPause() {
      if (state.screen === SCREEN_PLAY) state.screen = SCREEN_PAUSE;
      else if (state.screen === SCREEN_PAUSE) state.screen = SCREEN_PLAY;
    },
    onRestart() {
      resetState(state);
      state.screen = SCREEN_PLAY;
      state.throttle = 0.55;
      audio.unlock();
    },
  });

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (state.screen === SCREEN_PLAY) {
      acc += dt;
      while (acc >= STEP) {
        const ev = stepFlight(state, input, STEP, false);
        if (ev === 'ring') audio.ring();
        if (ev === 'crash') audio.crash();
        if (ev === 'landed') audio.land();
        acc -= STEP;
      }
      audio.engine(state.throttle, state.speed);
    }
    drawFrame(ctx, state);
    requestAnimationFrame(frame);
  }
  drawFrame(ctx, state);
  requestAnimationFrame(frame);
}
