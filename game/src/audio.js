// Copper Canyon Air Run — tiny synthesised sound: no audio files, no
// network. A WebAudio engine hum, a ring chime and a landing thud, all
// generated from oscillators. Silent until the first user gesture.
export function makeAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch (e) {
      return false;
    }
  }

  function blip(freq, dur, type, vol, when = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    engine(throttle, speed) {
      if (!ctx || !engineGain) return;
      engineGain.gain.value = 0.015 + throttle * 0.03 + Math.min(0.02, speed * 0.0002);
      engineOsc.frequency.value = 48 + throttle * 55 + speed * 0.25;
    },
    ring() {
      blip(880, 0.35, 'sine', 0.22);
      blip(1318, 0.45, 'sine', 0.18, 0.09);
    },
    crash() {
      blip(70, 0.7, 'sawtooth', 0.3);
      blip(45, 0.9, 'square', 0.2, 0.05);
    },
    land() {
      blip(523, 0.3, 'sine', 0.2);
      blip(659, 0.3, 'sine', 0.2, 0.12);
      blip(784, 0.5, 'sine', 0.22, 0.24);
    },
  };
}
