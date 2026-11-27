// Copper Canyon Air Run — everything the eye sees.
// A hand-rolled pinhole projector draws the canyon (heightfield quads),
// the river, forest, rings, strips and clouds, then the aircraft, the
// lit cockpit instruments and the HUD. No images, no libraries: all canvas.
import { VIEW_W, VIEW_H, COURSE, COLOURS } from './config.js';
import {
  groundHeight,
  groundColour,
  riverX,
  onStrip,
  TREES,
  ROCKS,
  CLOUDS,
  nextRing,
} from './world.js';
import { headingDeg, toFeet, toKnots, SCREEN_TITLE, SCREEN_CRASH, SCREEN_LANDED, SCREEN_PAUSE } from './flight.js';
import { clamp, lerp } from './random.js';

const FOCAL = (VIEW_H / 2) / Math.tan((62 * Math.PI) / 360);

/** Camera basis: eye, forward, right, up. */
function makeCamera(eye, target) {
  const fwd = norm3([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
  let right = norm3(cross3(fwd, [0, 1, 0]));
  if (right[0] === 0 && right[1] === 0 && right[2] === 0) right = [1, 0, 0];
  const up = cross3(right, fwd);
  return { eye, fwd, right, up };
}

function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/** Project a world point to screen space; null when behind the camera. */
function project(cam, p) {
  const dx = p[0] - cam.eye[0];
  const dy = p[1] - cam.eye[1];
  const dz = p[2] - cam.eye[2];
  const cx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
  const cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
  const czRaw = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
  // Points just behind the camera plane (the ground right below the nose)
  // clamp to the near plane instead of vanishing: otherwise the nearest
  // ground quads drop out and the sky shows through at the frame bottom.
  if (czRaw < 1.5) {
    if (czRaw < -200) return null;
    return {
      x: VIEW_W / 2 + (cx / 1.5) * FOCAL,
      y: VIEW_H / 2 - (cy / 1.5) * FOCAL,
      d: 1.5,
    };
  }
  return {
    x: VIEW_W / 2 + (cx / czRaw) * FOCAL,
    y: VIEW_H / 2 - (cy / czRaw) * FOCAL,
    d: czRaw,
  };
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return `rgb(${r},${g},${b})`;
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawSky(ctx, state, cam) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, COLOURS.skyTop);
  g.addColorStop(0.55, COLOURS.skyMid);
  g.addColorStop(0.8, COLOURS.skyLow);
  g.addColorStop(1, COLOURS.haze);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun, high and to the left of the valley.
  const sun = project(cam, [-900, 620, state.z + 2600]);
  if (sun) {
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 34, 0, Math.PI * 2);
    ctx.fillStyle = COLOURS.sun;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 52, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,243,196,0.35)';
    ctx.fill();
  }
}

function drawClouds(ctx, cam) {
  for (const c of CLOUDS) {
    const p = project(cam, [c.x, c.y, c.z]);
    if (!p || p.x < -200 || p.x > VIEW_W + 200 || p.y < -80 || p.y > VIEW_H) continue;
    const s = (c.r / p.d) * FOCAL;
    if (s < 4) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, s, s * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x - s * 0.5, p.y + s * 0.08, s * 0.6, s * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x + s * 0.55, p.y + s * 0.06, s * 0.55, s * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTerrain(ctx, state, cam) {
  // Grid of ground quads around the camera, far to near.
  const cell = 90;
  const x0 = Math.floor((state.x - 800) / cell) * cell;
  const x1 = Math.floor((state.x + 800) / cell) * cell;
  const z0 = Math.floor((state.z - 260) / cell) * cell;
  const z1 = Math.floor((state.z + 2500) / cell) * cell;
  for (let gz = z1; gz >= z0; gz -= cell) {
    for (let gx = x0; gx <= x1; gx += cell) {
      const corners = [
        [gx, groundHeight(gx, gz), gz],
        [gx + cell, groundHeight(gx + cell, gz), gz],
        [gx + cell, groundHeight(gx + cell, gz + cell), gz + cell],
        [gx, groundHeight(gx, gz + cell), gz + cell],
      ];
      const pts = corners.map((p) => project(cam, p));
      if (pts.some((p) => p === null)) continue;
      const cx = gx + cell / 2;
      const cz = gz + cell / 2;
      const h = groundHeight(cx, cz);
      // The river is drawn as its own ribbon below; the ground stays grass
      // and sand here so the water reads as a narrow stream, not a lake.
      const fill0 = groundColour(cx, cz, h);
      // Shade gently by slope facing: higher ground catches more light.
      const slope = (groundHeight(cx + cell, cz) - groundHeight(cx - cell, cz)) / (2 * cell);
      const fill = shade(fill0, clamp(1 - slope * 0.45, 0.88, 1.06));
      poly(ctx, pts, fill);
    }
  }
}

/** The river as a narrow ribbon down the valley floor, after the terrain. */
function drawRiver(ctx, state, cam) {
  const z0 = Math.floor((state.z - 260) / 60) * 60;
  const z1 = state.z + 2500;
  for (let z = z0; z < z1; z += 60) {
    const rx = riverX(z);
    const rx2 = riverX(z + 60);
    const pts = [
      [rx - 11, groundHeight(rx, z) + 0.8, z],
      [rx + 11, groundHeight(rx, z) + 0.8, z],
      [rx2 + 11, groundHeight(rx2, z + 60) + 0.8, z + 60],
      [rx2 - 11, groundHeight(rx2, z + 60) + 0.8, z + 60],
    ].map((p) => project(cam, p));
    if (pts.some((p) => p === null)) continue;
    poly(ctx, pts, COLOURS.river);
  }
}

function drawTreesAndRocks(ctx, cam) {
  for (const t of TREES) {
    const p = project(cam, [t.x, t.h, t.z]);
    if (!p || p.x < -40 || p.x > VIEW_W + 40 || p.y < -40 || p.y > VIEW_H + 40) continue;
    const s = (14 * t.s / p.d) * FOCAL;
    if (s < 2) continue;
    ctx.fillStyle = COLOURS.pine;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - s * 1.6);
    ctx.lineTo(p.x - s * 0.55, p.y);
    ctx.lineTo(p.x + s * 0.55, p.y);
    ctx.closePath();
    ctx.fill();
  }
  for (const r of ROCKS) {
    const p = project(cam, [r.x, r.h + 3, r.z]);
    if (!p || p.x < -40 || p.x > VIEW_W + 40 || p.y < -40 || p.y > VIEW_H + 40) continue;
    const s = (9 * r.s / p.d) * FOCAL;
    if (s < 2) continue;
    ctx.fillStyle = shade(COLOURS.rock, 0.85);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, s, s * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStrip(ctx, cam, cz) {
  const half = COURSE.stripWidth / 2;
  const len = COURSE.stripLength / 2;
  const pts = [
    [-half, 46.4, cz - len],
    [half, 46.4, cz - len],
    [half, 46.4, cz + len],
    [-half, 46.4, cz + len],
  ].map((p) => project(cam, p));
  if (pts.some((p) => p === null)) return;
  poly(ctx, pts, '#2f333a');
  // White edge lines so the strip reads against sand and grass.
  ctx.strokeStyle = COLOURS.stripLine;
  ctx.lineWidth = 2;
  for (const sx of [-half, half]) {
    const a = project(cam, [sx, 46.6, cz - len]);
    const b = project(cam, [sx, 46.6, cz + len]);
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Centreline dashes.
  ctx.strokeStyle = COLOURS.stripLine;
  ctx.lineWidth = 2;
  for (let dz = -len + 20; dz < len - 10; dz += 40) {
    const a = project(cam, [0, 46.6, cz + dz]);
    const b = project(cam, [0, 46.6, cz + dz + 20]);
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function drawRing(ctx, cam, ring, isNext) {
  const pts = [];
  for (let i = 0; i <= 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;
    const p = project(cam, [
      ring.x + Math.cos(a) * COURSE.ringRadius,
      ring.y + Math.sin(a) * COURSE.ringRadius,
      ring.z,
    ]);
    if (!p) return;
    pts.push(p);
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.strokeStyle = ring.done ? COLOURS.ringDone : COLOURS.ringGold;
  ctx.lineWidth = isNext ? 7 : 4;
  ctx.globalAlpha = isNext ? 1 : 0.85;
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (isNext) {
    // Beacon: a vertical light pillar so the next ring reads from afar.
    const top = project(cam, [ring.x, ring.y + 90, ring.z]);
    const bot = project(cam, [ring.x, ring.y - 40, ring.z]);
    if (top && bot) {
      const g = ctx.createLinearGradient(bot.x, bot.y, top.x, top.y);
      g.addColorStop(0, 'rgba(255,201,60,0)');
      g.addColorStop(1, 'rgba(255,201,60,0.55)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bot.x, bot.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();
    }
  }
}

function drawChasePlane(ctx, state) {
  // The aircraft sits low-centre, banked with the turn, prop spinning.
  const cx = VIEW_W / 2;
  const cy = VIEW_H * 0.56;
  const s = 1.15;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.bank * 0.9);
  ctx.scale(s, s);
  // Shadow on the ground far below is drawn by the world; here: the plane.
  // Tailplane.
  ctx.fillStyle = '#b3372a';
  ctx.beginPath();
  ctx.moveTo(-58, 26);
  ctx.lineTo(58, 26);
  ctx.lineTo(44, 34);
  ctx.lineTo(-44, 34);
  ctx.closePath();
  ctx.fill();
  // Vertical tail fin, rising from the tail.
  ctx.beginPath();
  ctx.moveTo(-8, 30);
  ctx.lineTo(8, 30);
  ctx.lineTo(5, 52);
  ctx.lineTo(-5, 52);
  ctx.closePath();
  ctx.fill();
  // Main wings: cream with red tips.
  ctx.fillStyle = '#f4e8c8';
  ctx.beginPath();
  ctx.moveTo(-150, -6);
  ctx.lineTo(150, -6);
  ctx.lineTo(132, 12);
  ctx.lineTo(-132, 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b3372a';
  ctx.fillRect(-150, -6, 16, 18);
  ctx.fillRect(134, -6, 16, 18);
  // Fuselage: red nose, cream body, dark canopy — long and narrow.
  ctx.fillStyle = '#c8442f';
  ctx.beginPath();
  ctx.ellipse(0, 6, 19, 54, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4e8c8';
  ctx.beginPath();
  ctx.ellipse(0, 2, 17, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d2f45';
  ctx.beginPath();
  ctx.ellipse(0, -16, 11, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(-4, -20, 4, 8, -0.3, 0, Math.PI * 2);
  ctx.fill();
  // Spinning prop disc at the nose.
  ctx.save();
  ctx.translate(0, -52);
  ctx.rotate(state.propAngle);
  ctx.fillStyle = 'rgba(40,40,40,0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 5, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#2b2b2b';
  ctx.beginPath();
  ctx.arc(0, -52, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPanel(ctx, state) {
  // Lit cockpit panel across the bottom: warm backlight, live needles.
  const pw = VIEW_W;
  const ph = 168;
  const py = VIEW_H - ph;
  const g = ctx.createLinearGradient(0, py, 0, VIEW_H);
  g.addColorStop(0, '#2a2f3a');
  g.addColorStop(1, '#14161c');
  ctx.fillStyle = g;
  ctx.fillRect(0, py, pw, ph);
  ctx.fillStyle = 'rgba(255,179,71,0.16)';
  ctx.fillRect(0, py, pw, 5);
  ctx.strokeStyle = 'rgba(255,179,71,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(1, py + 0.5, pw - 2, ph - 1);

  // Artificial horizon (left).
  const hx = 150;
  const hy = py + 84;
  const hr = 62;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-state.bank);
  const pitchPx = clamp(state.pitch, -0.5, 0.5) * 90;
  ctx.fillStyle = '#2f6fb2';
  ctx.fillRect(-hr, -hr - pitchPx, hr * 2, hr + pitchPx);
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(-hr, -pitchPx, hr * 2, hr + pitchPx);
  ctx.fillStyle = '#eaf6ff';
  ctx.fillRect(-hr, -pitchPx - 1, hr * 2, 2);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.strokeStyle = COLOURS.panelGlow;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = COLOURS.panelGlow;
  ctx.beginPath();
  ctx.moveTo(hx - 26, hy);
  ctx.lineTo(hx - 8, hy);
  ctx.lineTo(hx, hy - 6);
  ctx.lineTo(hx + 8, hy);
  ctx.lineTo(hx + 26, hy);
  ctx.closePath();
  ctx.fill();
  label(ctx, 'ATTITUDE', hx, py + 156);

  // Altimeter dial (centre-left).
  dial(ctx, 330, hy, 56, 'ALT', `${toFeet(state.y)}`, 'FT', state.y, 0, 900, COLOURS.panelGlow);
  // Airspeed dial (centre).
  dial(ctx, 480, hy, 56, 'AIRSPEED', `${toKnots(state.speed)}`, 'KT', state.speed, 0, 200, COLOURS.panelGlow);
  // Compass tape (centre-right).
  ctx.save();
  ctx.beginPath();
  ctx.rect(590, py + 34, 260, 52);
  ctx.clip();
  const hdg = headingDeg(state.heading);
  for (let d = Math.floor((hdg - 60) / 10) * 10; d <= hdg + 60; d += 10) {
    const dd = ((d % 360) + 360) % 360;
    const dx = 720 + (d - hdg) * 4;
    ctx.strokeStyle = 'rgba(234,246,255,0.7)';
    ctx.beginPath();
    ctx.moveTo(dx, py + 44);
    ctx.lineTo(dx, py + 58);
    ctx.stroke();
    ctx.fillStyle = COLOURS.hud;
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(dd).padStart(3, '0'), dx, py + 76);
  }
  ctx.restore();
  ctx.strokeStyle = COLOURS.panelGlow;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(720, py + 34);
  ctx.lineTo(720, py + 58);
  ctx.stroke();
  label(ctx, 'HEADING', 720, py + 156);
  ctx.fillStyle = COLOURS.hud;
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${String(hdg).padStart(3, '0')}°`, 720, py + 108);

  // Fuel + throttle (right).
  bar(ctx, 900, py + 44, 180, 16, state.fuel / 100, state.fuel < 25 ? COLOURS.hudWarn : '#7ee081', 'FUEL');
  bar(ctx, 900, py + 92, 180, 16, state.throttle, COLOURS.panelGlow, 'THROTTLE');
  ctx.fillStyle = COLOURS.hud;
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${Math.round(state.fuel)}%`, 1090, py + 60);
  ctx.fillText(`${Math.round(state.throttle * 100)}%`, 1090, py + 108);
  // Damage lamp.
  ctx.fillStyle = state.damage > 0 ? COLOURS.hudWarn : '#3a4a3a';
  ctx.beginPath();
  ctx.arc(1150, py + 52, 9, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, 'DMG', 1150, py + 76);
}

function label(ctx, text, x, y) {
  ctx.fillStyle = 'rgba(234,246,255,0.65)';
  ctx.font = '11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y);
}

function dial(ctx, x, y, r, name, value, unit, v, lo, hi, accent) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#10131a';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  for (let i = 0; i <= 10; i += 1) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(234,246,255,0.6)';
    ctx.lineWidth = i % 5 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 6), y + Math.sin(a) * (r - 6));
    ctx.lineTo(x + Math.cos(a) * (r - 14), y + Math.sin(a) * (r - 14));
    ctx.stroke();
  }
  const frac = clamp((v - lo) / (hi - lo), 0, 1);
  const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * (r - 16), y + Math.sin(a) * (r - 16));
  ctx.stroke();
  ctx.fillStyle = COLOURS.hud;
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(value, x, y + 8);
  ctx.fillStyle = 'rgba(234,246,255,0.65)';
  ctx.font = '11px monospace';
  ctx.fillText(unit, x, y + 26);
  label(ctx, name, x, y + r + 16);
}

function bar(ctx, x, y, w, h, frac, colour, name) {
  ctx.fillStyle = '#10131a';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.strokeStyle = 'rgba(234,246,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  label(ctx, name, x + w / 2, y + h + 16);
}

function drawHud(ctx, state) {
  ctx.textAlign = 'left';
  const box = (x, y, w, h) => {
    ctx.fillStyle = 'rgba(10,16,26,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(234,246,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  };
  const big = (x, y, text) => {
    ctx.fillStyle = COLOURS.hud;
    ctx.font = 'bold 30px monospace';
    ctx.fillText(text, x, y);
  };
  const small = (x, y, text) => {
    ctx.fillStyle = 'rgba(234,246,255,0.75)';
    ctx.font = '13px monospace';
    ctx.fillText(text, x, y);
  };
  // ALT / SPD / HDG — the three numbers the bounty asks the HUD to show.
  box(18, 16, 150, 74);
  small(30, 36, 'ALTITUDE');
  big(30, 70, `${toFeet(state.y)} FT`);
  box(180, 16, 150, 74);
  small(192, 36, 'AIRSPEED');
  big(192, 70, `${toKnots(state.speed)} KT`);
  box(342, 16, 150, 74);
  small(354, 36, 'HEADING');
  big(354, 70, `${String(headingDeg(state.heading)).padStart(3, '0')}°`);
  // Rings / score / time, top right.
  const next = nextRing(state.rings);
  box(VIEW_W - 378, 16, 360, 74);
  small(VIEW_W - 366, 36, next ? `NEXT RING — ${state.ringsDone + 1} / ${COURSE.ringCount}` : 'ALL RINGS — LAND!');
  big(VIEW_W - 366, 70, `RINGS ${state.ringsDone}/${COURSE.ringCount}  ${state.score} PTS`);
  ctx.fillStyle = 'rgba(234,246,255,0.75)';
  ctx.font = '13px monospace';
  ctx.fillText(`TIME ${Math.floor(state.elapsed)}s   FUEL ${Math.round(state.fuel)}%`, VIEW_W - 366, 84);
  // Centre message.
  if (state.message && state.time < state.messageUntil) {
    ctx.font = 'bold 24px monospace';
    const mw = ctx.measureText(state.message).width + 36;
    ctx.fillStyle = 'rgba(10,16,26,0.6)';
    ctx.fillRect(VIEW_W / 2 - mw / 2, 116, mw, 44);
    ctx.fillStyle = '#ffd970';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, VIEW_W / 2, 146);
    ctx.textAlign = 'left';
  }
  // Flight-path reticle.
  ctx.strokeStyle = 'rgba(234,246,255,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(VIEW_W / 2, VIEW_H * 0.44, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2 - 22, VIEW_H * 0.44);
  ctx.lineTo(VIEW_W / 2 - 14, VIEW_H * 0.44);
  ctx.moveTo(VIEW_W / 2 + 14, VIEW_H * 0.44);
  ctx.lineTo(VIEW_W / 2 + 22, VIEW_H * 0.44);
  ctx.moveTo(VIEW_W / 2, VIEW_H * 0.44 - 22);
  ctx.lineTo(VIEW_W / 2, VIEW_H * 0.44 - 14);
  ctx.stroke();
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(8,14,24,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd970';
  ctx.font = 'bold 64px monospace';
  ctx.fillText('COPPER CANYON', VIEW_W / 2, 210);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px monospace';
  ctx.fillText('AIR RUN', VIEW_W / 2, 280);
  ctx.fillStyle = COLOURS.hud;
  ctx.font = '22px monospace';
  ctx.fillText('Thread 8 gold rings down the canyon, then land on the far strip.', VIEW_W / 2, 340);
  ctx.font = '18px monospace';
  ctx.fillText('↑ ↓ pitch      ← → bank & turn      W / S throttle      mouse steers too', VIEW_W / 2, 400);
  ctx.fillText('SPACE airbrake      C camera (chase / cockpit)      P pause      R restart', VIEW_W / 2, 432);
  ctx.fillStyle = '#7ee081';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('Press ENTER or click to fly — watch your fuel!', VIEW_W / 2, 500);
  ctx.fillStyle = 'rgba(234,246,255,0.8)';
  ctx.font = '15px monospace';
  ctx.fillText('An original game. No network, no downloads — everything you see is drawn in code.', VIEW_W / 2, 560);
  ctx.textAlign = 'left';
}

function drawEnd(ctx, state) {
  ctx.fillStyle = 'rgba(8,14,24,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  if (state.screen === SCREEN_LANDED) {
    ctx.fillStyle = '#7ee081';
    ctx.font = 'bold 56px monospace';
    ctx.fillText('LANDED — MISSION COMPLETE', VIEW_W / 2, 240);
    const b = state.landingBreakdown || { bonus: 0, timeBonus: 0, fuelBonus: 0 };
    ctx.fillStyle = COLOURS.hud;
    ctx.font = '22px monospace';
    ctx.fillText(`Landing ${b.bonus}  +  time bonus ${b.timeBonus}  +  fuel bonus ${b.fuelBonus}`, VIEW_W / 2, 310);
    if (state.perfectLanding) {
      ctx.fillStyle = '#ffd970';
      ctx.fillText('Perfect landing — under 42 m/s on the centreline!', VIEW_W / 2, 348);
    }
  } else {
    ctx.fillStyle = COLOURS.hudWarn;
    ctx.font = 'bold 56px monospace';
    ctx.fillText('CRASHED', VIEW_W / 2, 240);
    ctx.fillStyle = COLOURS.hud;
    ctx.font = '22px monospace';
    ctx.fillText(state.crashReason, VIEW_W / 2, 310);
  }
  ctx.fillStyle = '#ffd970';
  ctx.font = 'bold 34px monospace';
  ctx.fillText(`SCORE ${state.score}   •   RINGS ${state.ringsDone}/${COURSE.ringCount}`, VIEW_W / 2, 400);
  ctx.fillStyle = COLOURS.hud;
  ctx.font = '20px monospace';
  ctx.fillText('Press R to fly again', VIEW_W / 2, 460);
  ctx.textAlign = 'left';
}

/** Draw one frame of the game for `state` onto `ctx`. */
export function drawFrame(ctx, state) {
  const fwd = [Math.sin(state.heading), 0, Math.cos(state.heading)];
  const pitch = state.pitch;
  let eye;
  let target;
  if (state.camera === 'cockpit') {
    eye = [state.x, state.y + 1.6, state.z];
    target = [
      state.x + Math.sin(state.heading) * Math.cos(pitch) * 60,
      state.y + Math.sin(pitch) * 60 + 1.6,
      state.z + Math.cos(state.heading) * Math.cos(pitch) * 60,
    ];
  } else {
    const back = 15;
    const up = 4.6;
    eye = [state.x - fwd[0] * back, state.y + up, state.z - fwd[2] * back];
    target = [state.x + fwd[0] * 40, state.y - 1, state.z + fwd[2] * 40];
  }
  const cam = makeCamera(eye, target);
  drawSky(ctx, state, cam);
  drawClouds(ctx, cam);
  drawTerrain(ctx, state, cam);
  drawRiver(ctx, state, cam);
  drawStrip(ctx, cam, COURSE.homeStripZ);
  drawStrip(ctx, cam, COURSE.farStripZ);
  drawTreesAndRocks(ctx, cam);
  const nxt = nextRing(state.rings);
  for (const ring of state.rings) {
    if (Math.abs(ring.z - state.z) > 2600) continue;
    drawRing(ctx, cam, ring, ring === nxt);
  }
  if (state.camera === 'chase') drawChasePlane(ctx, state);
  if (state.camera === 'cockpit') {
    // Canopy frame + nose cowling above the panel so the cockpit reads.
    ctx.fillStyle = '#14161c';
    ctx.fillRect(0, 0, VIEW_W, 26);
    ctx.fillRect(0, 0, 22, VIEW_H);
    ctx.fillRect(VIEW_W - 22, 0, 22, VIEW_H);
    ctx.beginPath();
    ctx.moveTo(VIEW_W / 2 - 300, VIEW_H - 168);
    ctx.lineTo(VIEW_W / 2 + 300, VIEW_H - 168);
    ctx.lineTo(VIEW_W / 2 + 130, VIEW_H - 258);
    ctx.lineTo(VIEW_W / 2 - 130, VIEW_H - 258);
    ctx.closePath();
    ctx.fillStyle = '#8c2f22';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.ellipse(VIEW_W / 2, VIEW_H - 200, 90, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (state.camera === 'cockpit') drawPanel(ctx, state);
  drawHud(ctx, state);
  if (state.screen === SCREEN_TITLE) drawTitle(ctx, state);
  if (state.screen === SCREEN_PAUSE) {
    ctx.fillStyle = 'rgba(8,14,24,0.5)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = COLOURS.hud;
    ctx.font = 'bold 48px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P to resume', VIEW_W / 2, VIEW_H / 2);
    ctx.textAlign = 'left';
  }
  if (state.screen === SCREEN_CRASH || state.screen === SCREEN_LANDED) drawEnd(ctx, state);
}
