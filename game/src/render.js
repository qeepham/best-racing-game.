// render.js — everything the eye sees. The static world (grass, trees, the
// track itself) is painted once to an offscreen canvas per track; each frame
// blits the visible part, then draws skid marks, particles, cars and the HUD.

import { WORLD, TRACK_WIDTH, SPEED_SCALE, CARS, TRACKS, LAP_COUNT, GAME_TITLE } from './config.js';
import { makeRng, range } from './random.js';

const CAR_LENGTH = 46;
const CAR_WIDTH = 24;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.worldCanvas = null;
    this.worldSeed = 0;
  }

  // Paint the static world for a track: grass, tree clusters, asphalt,
  // kerbs on the corners and the chequered start line.
  buildWorld(track, seed) {
    const world = document.createElement('canvas');
    world.width = WORLD.width;
    world.height = WORLD.height;
    const ctx = world.getContext('2d');
    const rng = makeRng(seed);
    this.worldSeed = seed;

    // Grass with mown patches.
    const grass = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
    grass.addColorStop(0, '#4d8a3f');
    grass.addColorStop(0.5, '#43803a');
    grass.addColorStop(1, '#3d7a36');
    ctx.fillStyle = grass;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)';
      ctx.beginPath();
      ctx.ellipse(
        rng() * WORLD.width, rng() * WORLD.height,
        40 + rng() * 130, 25 + rng() * 80, rng() * Math.PI, 0, Math.PI * 2,
      );
      ctx.fill();
    }

    // Trees, kept clear of the asphalt.
    for (let i = 0; i < 150; i++) {
      const x = rng() * WORLD.width;
      const y = rng() * WORLD.height;
      if (track.nearest(x, y).gap < TRACK_WIDTH / 2 + 70) continue;
      const r = 16 + rng() * 22;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(x + 8, y + 10, r, r * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rng() > 0.5 ? '#2c6b2f' : '#357a33';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath();
      ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // Asphalt: the loop as a filled ribbon between its two edges.
    const left = [];
    const right = [];
    for (const p of track.points) {
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      left.push([p.x + nx * track.halfWidth, p.y + ny * track.halfWidth]);
      right.push([p.x - nx * track.halfWidth, p.y - ny * track.halfWidth]);
    }
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (const [x, y] of left) ctx.lineTo(x, y);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fillStyle = '#3a3d42';
    ctx.fill();

    // Centre dashes.
    ctx.strokeStyle = 'rgba(240, 240, 235, 0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([34, 44]);
    ctx.beginPath();
    ctx.moveTo(track.points[0].x, track.points[0].y);
    for (const p of track.points) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    // Edge lines.
    for (const edge of [left, right]) {
      ctx.strokeStyle = 'rgba(245, 245, 240, 0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(edge[0][0], edge[0][1]);
      for (const [x, y] of edge) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.stroke();
    }

    // Red/white kerbs on the outside of the corners, laid along the track.
    for (let i = 0; i < track.count; i += 2) {
      const k = Math.abs(track.curvature[i]);
      if (k < 0.00055) continue;
      const p = track.points[i];
      const side = track.curvature[i] > 0 ? 1 : -1;
      const nx = -Math.sin(p.angle) * side;
      const ny = Math.cos(p.angle) * side;
      const red = (Math.floor(i / 2) % 2) === 0;
      ctx.fillStyle = red ? '#d33' : '#f2f2ee';
      ctx.save();
      ctx.translate(p.x + nx * track.halfWidth, p.y + ny * track.halfWidth);
      ctx.rotate(p.angle);
      ctx.fillRect(-7, -5, 14, 10);
      ctx.restore();
    }

    // Chequered start/finish line across the asphalt.
    const s = track.pointAt(0);
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const fx = Math.cos(s.angle);
    const fy = Math.sin(s.angle);
    const cell = TRACK_WIDTH / 8;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 8; col++) {
        const dark = (row + col) % 2 === 0;
        ctx.fillStyle = dark ? '#161616' : '#f5f5f0';
        const lx = s.x + nx * (-track.halfWidth + col * cell) + fx * (row * 12 - 12);
        const ly = s.y + ny * (-track.halfWidth + col * cell) + fy * (row * 12 - 12);
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(s.angle);
        ctx.fillRect(0, 0, cell, 12);
        ctx.restore();
      }
    }

    this.worldCanvas = world;
  }

  // Frame: blit the world under the camera, then the dynamic layer.
  drawWorld(camera) {
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(camera.scale, camera.scale);
    ctx.translate(-camera.x, -camera.y);
    ctx.drawImage(this.worldCanvas, 0, 0);
    this.worldCtx = ctx;
  }

  endWorld() {
    this.ctx.restore();
    this.worldCtx = null;
  }

  drawCar(car, isPlayer) {
    const ctx = this.worldCtx;
    if (!ctx) return;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    roundRect(ctx, -CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 4, CAR_LENGTH, CAR_WIDTH, 7);
    ctx.fill();
    // Body.
    ctx.fillStyle = car.color;
    roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 7);
    ctx.fill();
    // Nose stripe and cockpit.
    ctx.fillStyle = car.accent;
    ctx.fillRect(-CAR_LENGTH / 2 + 4, -3, CAR_LENGTH - 10, 6);
    ctx.fillStyle = '#20242c';
    roundRect(ctx, -6, -8, 16, 16, 4);
    ctx.fill();
    // Rear wing.
    ctx.fillStyle = '#1d2026';
    ctx.fillRect(-CAR_LENGTH / 2 - 1, -CAR_WIDTH / 2 - 2, 5, CAR_WIDTH + 4);
    // Headlights.
    ctx.fillStyle = '#fff8c9';
    ctx.fillRect(CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 + 2, 3, 5);
    ctx.fillRect(CAR_LENGTH / 2 - 3, CAR_WIDTH / 2 - 7, 3, 5);
    // Player marker: a small chevron above the car.
    if (isPlayer) {
      ctx.rotate(-car.heading);
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(0, -CAR_WIDTH / 2 - 16);
      ctx.lineTo(-7, -CAR_WIDTH / 2 - 26);
      ctx.lineTo(7, -CAR_WIDTH / 2 - 26);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- HUD ----

  drawHud(state) {
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    ctx.save();
    ctx.textBaseline = 'alphabetic';

    // Top-left: lap, position, lap times.
    panel(ctx, 16, 14, 250, 132, 0.82);
    ctx.fillStyle = '#fff';
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(state.lap, LAP_COUNT)}/${LAP_COUNT}`, 32, 50);
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillStyle = state.position === 1 ? '#ffd23e' : '#fff';
    ctx.fillText(`${ordinal(state.position)}  ·  ${state.cars.length} cars`, 32, 82);
    ctx.font = '400 15px system-ui, sans-serif';
    ctx.fillStyle = '#d8d8d8';
    ctx.fillText(`Lap  ${formatTime(state.currentLapTime)}`, 32, 108);
    ctx.fillText(`Best  ${state.bestLap ? formatTime(state.bestLap) : '--:--.---'}`, 32, 130);

    // Top-right: minimap.
    const mapW = 218;
    const mapH = 148;
    panel(ctx, width - mapW - 16, 14, mapW, mapH, 0.82);
    this.drawMinimap(state, width - mapW - 16 + 8, 14 + 8, mapW - 16, mapH - 16);

    // Bottom-right: speedometer.
    const kmh = Math.round(Math.abs(state.player.forwardSpeed) * SPEED_SCALE);
    panel(ctx, width - 216, height - 108, 200, 92, 0.82);
    ctx.fillStyle = '#fff';
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(kmh), width - 58, height - 44);
    ctx.font = '400 15px system-ui, sans-serif';
    ctx.fillStyle = '#d8d8d8';
    ctx.fillText('km/h', width - 30, height - 44);
    ctx.textAlign = 'left';
    // Speed bar.
    const ratio = Math.min(1, Math.abs(state.player.forwardSpeed) / state.player.topSpeed);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(width - 200, height - 34, 168, 8);
    ctx.fillStyle = ratio > 0.92 ? '#ff5a4e' : '#ffd23e';
    ctx.fillRect(width - 200, height - 34, 168 * ratio, 8);

    // Bottom-left: hints.
    ctx.font = '400 13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('Arrows / WASD drive · Space handbrake · P pause · M sound', 18, height - 18);

    // Centre messages.
    if (state.message) {
      ctx.font = '700 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = state.messageColor || '#fff';
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 18;
      ctx.fillText(state.message, width / 2, height / 2 - 60);
      ctx.shadowBlur = 0;
      ctx.textAlign = 'left';
    }
    if (state.subMessage) {
      ctx.font = '500 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText(state.subMessage, width / 2, height / 2 - 24);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  drawMinimap(state, x, y, w, h) {
    const ctx = this.ctx;
    const track = state.track;
    const scale = Math.min(w / WORLD.width, h / WORLD.height);
    const ox = x + (w - WORLD.width * scale) / 2;
    const oy = y + (h - WORLD.height * scale) / 2;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.points.forEach((p, i) => {
      const px = ox + p.x * scale;
      const py = oy + p.y * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * scale, oy + car.y * scale, car === state.player ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (car === state.player) {
        ctx.strokeStyle = '#ffd23e';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ---- Menu ----

  drawMenu(state, selection) {
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    ctx.save();
    ctx.fillStyle = 'rgba(12, 18, 12, 0.55)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '800 58px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 16;
    ctx.fillText(GAME_TITLE, width / 2, 108);
    ctx.shadowBlur = 0;
    ctx.font = '400 19px system-ui, sans-serif';
    ctx.fillStyle = '#e8e8e8';
    ctx.fillText('Three laps. Three rivals. Brake late, drift the hairpins, mind the grass.', width / 2, 142);

    // Track cards.
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('CHOOSE A TRACK', width / 2, 188);
    state.trackRects = [];
    TRACKS.forEach((track, i) => {
      const cardW = 330;
      const cardH = 108;
      const cx = width / 2 - cardW - 14 + i * (cardW + 28);
      const cy = 204;
      const selected = selection.trackIndex === i;
      panel(ctx, cx, cy, cardW, cardH, selected ? 0.96 : 0.72);
      if (selected) {
        ctx.strokeStyle = '#ffd23e';
        ctx.lineWidth = 3;
        ctx.strokeRect(cx + 1, cy + 1, cardW - 2, cardH - 2);
      }
      ctx.fillStyle = '#fff';
      ctx.font = '700 24px system-ui, sans-serif';
      ctx.fillText(track.name, cx + cardW / 2, cy + 38);
      ctx.font = '400 15px system-ui, sans-serif';
      ctx.fillStyle = '#d8d8d8';
      ctx.fillText(track.tag, cx + cardW / 2, cy + 66);
      ctx.fillText(track.description.split('.')[0] + '.', cx + cardW / 2, cy + 88);
      state.trackRects.push({ x: cx, y: cy, width: cardW, height: cardH });
    });

    // Car cards.
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('CHOOSE YOUR CAR', width / 2, 352);
    state.carRects = [];
    CARS.forEach((car, i) => {
      const cardW = 212;
      const cardH = 128;
      const cx = width / 2 - cardW * 1.5 - 28 + i * (cardW + 14);
      const cy = 368;
      const selected = selection.carIndex === i;
      panel(ctx, cx, cy, cardW, cardH, selected ? 0.96 : 0.72);
      if (selected) {
        ctx.strokeStyle = '#ffd23e';
        ctx.lineWidth = 3;
        ctx.strokeRect(cx + 1, cy + 1, cardW - 2, cardH - 2);
      }
      // Car swatch drawn top-down.
      ctx.save();
      ctx.translate(cx + cardW / 2, cy + 42);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = car.color;
      roundRect(ctx, -23, -12, 46, 24, 7);
      ctx.fill();
      ctx.fillStyle = car.accent;
      ctx.fillRect(-19, -3, 36, 6);
      ctx.fillStyle = '#20242c';
      roundRect(ctx, -3, -8, 16, 16, 4);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#fff';
      ctx.font = '700 19px system-ui, sans-serif';
      ctx.fillText(car.name, cx + cardW / 2, cy + 84);
      ctx.font = '400 14px system-ui, sans-serif';
      ctx.fillStyle = '#d8d8d8';
      ctx.fillText(`${car.tag} · ${Math.round(car.topSpeed * SPEED_SCALE)} km/h`, cx + cardW / 2, cy + 106);
      state.carRects.push({ x: cx, y: cy, width: cardW, height: cardH });
    });

    // Start button.
    const bw = 260;
    const bh = 54;
    const bx = width / 2 - bw / 2;
    const by = 524;
    ctx.fillStyle = '#ffd23e';
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    ctx.fillStyle = '#1c1c1c';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText('START RACE', width / 2, by + 36);
    state.startRect = { x: bx, y: by, width: bw, height: bh };
    ctx.font = '400 14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText('or press Enter — arrows / WASD to drive, Space to handbrake', width / 2, by + 82);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  // ---- Results ----

  drawResults(state) {
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 10, 0.62)';
    ctx.fillRect(0, 0, width, height);
    const pw = 640;
    const ph = 420;
    const px = width / 2 - pw / 2;
    const py = height / 2 - ph / 2;
    panel(ctx, px, py, pw, ph, 0.95);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '800 40px system-ui, sans-serif';
    const playerPos = state.results.findIndex((r) => r.car === state.player) + 1;
    ctx.fillText(playerPos === 1 ? 'YOU WIN!' : `FINISH — ${ordinal(playerPos)} PLACE`, width / 2, py + 62);
    ctx.font = '400 17px system-ui, sans-serif';
    ctx.fillStyle = '#d8d8d8';
    ctx.fillText(`${state.track.name} · ${LAP_COUNT} laps · best lap ${formatTime(state.player.bestLapTime)}`, width / 2, py + 92);
    // Table.
    ctx.textAlign = 'left';
    ctx.font = '500 18px system-ui, sans-serif';
    const rows = state.results;
    rows.forEach((row, i) => {
      const ry = py + 132 + i * 44;
      const isPlayer = row.car === state.player;
      if (isPlayer) {
        ctx.fillStyle = 'rgba(255, 210, 62, 0.16)';
        ctx.fillRect(px + 24, ry - 24, pw - 48, 36);
      }
      ctx.fillStyle = isPlayer ? '#ffd23e' : '#fff';
      ctx.fillText(`${i + 1}`, px + 44, ry);
      ctx.fillStyle = row.car.color;
      ctx.beginPath();
      ctx.arc(px + 84, ry - 6, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isPlayer ? '#ffd23e' : '#fff';
      ctx.fillText(row.car.name, px + 104, ry);
      ctx.fillStyle = '#d8d8d8';
      ctx.textAlign = 'right';
      ctx.fillText(row.totalTime ? formatTime(row.totalTime) : '—', px + pw - 140, ry);
      ctx.fillText(row.car.bestLapTime ? formatTime(row.car.bestLapTime) : '—', px + pw - 44, ry);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.font = '400 15px system-ui, sans-serif';
    ctx.fillStyle = '#d8d8d8';
    ctx.fillText('R — race again      M — back to menu', width / 2, py + ph - 22);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  drawPaused() {
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 10, 0.55)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillText('PAUSED', width / 2, height / 2);
    ctx.font = '400 18px system-ui, sans-serif';
    ctx.fillStyle = '#d8d8d8';
    ctx.fillText('Press P to keep racing', width / 2, height / 2 + 36);
    ctx.textAlign = 'left';
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(16, 20, 16, ${alpha})`;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  const whole = Math.floor(s);
  const ms = Math.floor((s - whole) * 1000);
  return `${String(m).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}
