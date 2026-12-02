// main.js — boots the game: a fixed-step loop, or one staged frame when the
// page is opened with ?shot= for a screenshot.

import { Game } from './game.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

if (shot) {
  const seed = Number(params.get('seed') || '1');
  stageShot(game, shot, seed);
  game.render();
  document.title = 'shot-ready';
} else {
  let last = performance.now();
  let accumulator = 0;
  const STEP = 1 / 60;
  function frame(now) {
    const elapsed = Math.min(0.25, (now - last) / 1000);
    last = now;
    accumulator += elapsed;
    while (accumulator >= STEP) {
      game.update(STEP);
      accumulator -= STEP;
    }
    game.render();
    game.input.endFrame();
    requestAnimationFrame(frame);
  }
  // Any click or key press unlocks the synthesised audio.
  const unlock = () => game.audio.unlock();
  window.addEventListener('pointerdown', unlock, { once: false });
  window.addEventListener('keydown', unlock, { once: false });
  requestAnimationFrame(frame);
}
