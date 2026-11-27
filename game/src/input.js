// Copper Canyon Air Run — keyboard and mouse input.
// Arrow keys / WASD pitch and bank, W/S throttle, Space airbrake,
// C toggles the camera, P pauses, R restarts, Enter starts.
// The mouse steers too: hold the pointer off-centre to bank and pitch.
export function makeInput() {
  const input = {
    pitch: 0, // -1..1, positive pulls the nose up
    roll: 0, // -1..1, positive banks right
    throttle: 0, // -1..1 delta per second
    brake: false,
    mouseX: 0, // -1..1 from screen centre
    mouseY: 0,
    mouseActive: false,
  };
  const keys = new Set();

  function recompute() {
    // W is throttle, so pitch uses arrows only; mouse adds gentle steering.
    input.pitch = (keys.has('ArrowDown') ? -1 : 0) + (keys.has('ArrowUp') ? 1 : 0);
    input.roll = (keys.has('ArrowRight') ? 1 : 0) + (keys.has('ArrowLeft') ? -1 : 0);
    input.throttle = (keys.has('KeyW') ? 1 : 0) + (keys.has('KeyS') ? -1 : 0);
    input.brake = keys.has('Space');
    // W is throttle, so pitch uses arrows only; mouse adds gentle steering.
    if (input.mouseActive) {
      input.pitch += -input.mouseY * 0.7;
      input.roll += input.mouseX * 0.7;
    }
    input.pitch = Math.max(-1, Math.min(1, input.pitch));
    input.roll = Math.max(-1, Math.min(1, input.roll));
  }

  return {
    input,
    attach(canvas, hooks) {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
        if (e.repeat) return;
        keys.add(e.code);
        if (e.code === 'Enter' && hooks.onStart) hooks.onStart();
        if (e.code === 'KeyC' && hooks.onCamera) hooks.onCamera();
        if (e.code === 'KeyP' && hooks.onPause) hooks.onPause();
        if (e.code === 'KeyR' && hooks.onRestart) hooks.onRestart();
        recompute();
      });
      window.addEventListener('keyup', (e) => {
        keys.delete(e.code);
        recompute();
      });
      canvas.addEventListener('mousemove', (e) => {
        const r = canvas.getBoundingClientRect();
        input.mouseX = ((e.clientX - r.left) / r.width) * 2 - 1;
        input.mouseY = ((e.clientY - r.top) / r.height) * 2 - 1;
        input.mouseActive = true;
        recompute();
      });
      canvas.addEventListener('mouseleave', () => {
        input.mouseActive = false;
        input.mouseX = 0;
        input.mouseY = 0;
        recompute();
      });
      canvas.addEventListener('click', () => {
        if (hooks.onStart) hooks.onStart();
      });
    },
  };
}
