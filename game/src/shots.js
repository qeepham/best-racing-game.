// shots.js — deterministic staging for screenshots.
// ?shot=start shows the grid at the countdown, ?shot=play a mid-race drift,
// ?shot=end the results table, ?shot=menu the title screen. The game is
// simulated forward with a fixed step, so every run stages the same frame.

import { PHASE } from './game.js';

const STEP = 1 / 60;

function simulate(game, seconds, stopWhen) {
  const steps = Math.ceil(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    game.update(STEP);
    if (stopWhen && stopWhen(game)) break;
  }
}

function jumpToRace(game) {
  game.startRace();
  game.phase = PHASE.RACING;
  game.raceTime = 0;
  game.countdownStep = 0;
  game.message = null;
  game.subMessage = null;
  for (const car of game.cars) {
    car.lapStartTime = 0;
    car.raceDistance = car.progress - game.track.length;
  }
}

export function stageShot(game, shot, seed) {
  game.autopilot = true;
  if (shot === 'start') {
    game.selectTrack(0);
    game.startRace();
    game.phase = PHASE.COUNTDOWN;
    game.countdown = 2.4;
    game.countdownStep = 2;
    game.message = '2';
    game.messageColor = '#ffd23e';
    game.subMessage = 'Get ready…';
    game.camera.x = game.player.x;
    game.camera.y = game.player.y;
    game.camera.scale = Math.min(game.canvas.width / 1150, game.canvas.height / 800);
    game.clampCamera();
    return;
  }

  if (shot === 'play') {
    game.selectTrack(0);
    game.carIndex = 1; // Falcon GT: fastest, most likely to be seen drifting
    jumpToRace(game);
    // Drive until the player is visibly drifting, or 18 s in at the latest.
    simulate(game, 40, (g) => g.raceTime > 6 && g.player.drifting && g.player.forwardSpeed > 300);
    game.paused = false;
    return;
  }

  if (shot === 'end') {
    game.selectTrack(0);
    game.carIndex = 1;
    jumpToRace(game);
    simulate(game, 240, (g) => g.phase === PHASE.FINISHED);
    if (game.phase !== PHASE.FINISHED) game.finishRace();
    return;
  }

  // menu (default): the title screen over a slow pan of the track.
  game.phase = PHASE.MENU;
  game.attractTime = 26;
  game.update(STEP);
}
