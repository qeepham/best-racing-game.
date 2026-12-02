// game.js — the race itself: menu, countdown, racing, results.
// Owns the cars, the clock, lap counting and positions; rendering and sound
// live in their own modules.

import { CARS, RIVALS, TRACKS, LAP_COUNT, WORLD } from './config.js';
import { Track } from './track.js';
import { Car } from './physics.js';
import { AiDriver, autopilotDrive } from './ai.js';
import { Particles } from './particles.js';
import { Renderer } from './render.js';
import { AudioEngine } from './audio.js';
import { Input } from './input.js';
import { clamp } from './track.js';

export const PHASE = {
  MENU: 'menu',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  FINISHED: 'finished',
};

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas);
    this.audio = new AudioEngine();
    this.particles = new Particles();
    this.phase = PHASE.MENU;
    this.trackIndex = 0;
    this.carIndex = 0;
    this.track = new Track(TRACKS[0]);
    this.renderer.buildWorld(this.track, 1234);
    this.cars = [];
    this.player = null;
    this.drivers = [];
    this.time = 0;
    this.raceTime = 0;
    this.countdown = 0;
    this.countdownStep = -1;
    this.message = null;
    this.messageColor = '#fff';
    this.subMessage = null;
    this.messageUntil = 0;
    this.paused = false;
    this.camera = { x: 0, y: 0, scale: 1 };
    this.results = [];
    this.autopilot = false; // true while staging screenshots
    this.attractTime = 0;
    this.menuRects = { trackRects: [], carRects: [], startRect: null };
    this.selectTrack(0);
    this.buildGrid();
  }

  selectTrack(index) {
    this.trackIndex = index;
    this.track = new Track(TRACKS[index]);
    this.renderer.buildWorld(this.track, 1234 + index * 777);
    this.buildGrid();
  }

  buildGrid() {
    const carDef = CARS[this.carIndex];
    this.cars = [];
    this.drivers = [];
    // Player starts last on the grid; the rivals start ahead of them.
    const entrants = [
      { def: { ...RIVALS[0], topSpeed: 545, acceleration: 0.97, grip: 1.0 }, slot: 0 },
      { def: { ...RIVALS[1], topSpeed: 540, acceleration: 0.96, grip: 1.0 }, slot: 1 },
      { def: { ...RIVALS[2], topSpeed: 535, acceleration: 0.95, grip: 1.0 }, slot: 2 },
      { def: carDef, slot: 3 },
    ];
    entrants.forEach((entry, i) => {
      const car = new Car(entry.def, this.track);
      car.resetToGrid(entry.slot, entry.slot % 2 === 0 ? -34 : 34);
      car.raceDistance = car.progress - this.track.length;
      car.lapStartTime = 0;
      this.cars.push(car);
      if (i === entrants.length - 1) this.player = car;
      else this.drivers.push(new AiDriver(car, this.track, entry.def.skill));
    });
    for (const driver of this.drivers) driver.traffic = this.cars;
    this.results = [];
  }

  startRace() {
    this.buildGrid();
    this.phase = PHASE.COUNTDOWN;
    this.countdown = 3.6;
    this.countdownStep = 4;
    this.raceTime = 0;
    this.message = '3';
    this.subMessage = 'Get ready…';
    this.messageUntil = 0;
    this.audio.unlock();
  }

  showMessage(text, sub, color, seconds) {
    this.message = text;
    this.subMessage = sub || null;
    this.messageColor = color || '#fff';
    this.messageUntil = this.time + (seconds ?? 2.2);
  }

  // Current lap (1-based) and position for the HUD.
  get lap() {
    if (!this.player) return 1;
    return Math.min(LAP_COUNT, Math.max(0, Math.floor(this.player.raceDistance / this.track.length)) + 1);
  }

  get position() {
    const order = this.raceOrder();
    return order.indexOf(this.player) + 1;
  }

  get currentLapTime() {
    if (!this.player) return 0;
    if (this.phase === PHASE.COUNTDOWN) return 0;
    // After the finish the running lap timer reads zero; show the last lap.
    if (this.phase === PHASE.FINISHED) return this.player.lastLapTime ?? 0;
    return this.raceTime - this.player.lapStartTime;
  }

  get bestLap() {
    return this.player ? this.player.bestLapTime : null;
  }

  raceOrder() {
    const finished = this.cars.filter((c) => c.finished);
    finished.sort((a, b) => a.finishTime - b.finishTime);
    const racing = this.cars.filter((c) => !c.finished);
    racing.sort((a, b) => b.raceDistance - a.raceDistance);
    return [...finished, ...racing];
  }

  playerDrive() {
    const input = this.input;
    const steer =
      (input.down('arrowleft', 'a') ? -1 : 0) + (input.down('arrowright', 'd') ? 1 : 0);
    return {
      steer,
      throttle: input.down('arrowup', 'w') ? 1 : 0,
      brake: input.down('arrowdown', 's') ? 1 : 0,
      handbrake: input.down(' '),
    };
  }

  update(dt) {
    this.time += dt;
    if (this.message && this.time > this.messageUntil && this.phase !== PHASE.COUNTDOWN) {
      this.message = null;
      this.subMessage = null;
    }

    if (this.phase === PHASE.MENU) {
      this.updateMenu();
      this.attractTime += dt;
      // The menu camera drifts slowly across the whole track.
      const t = this.attractTime * 0.03;
      const p = this.track.pointAt(t * this.track.length);
      this.camera.x = p.x;
      this.camera.y = p.y;
      this.camera.scale = Math.min(
        this.canvas.width / 2400,
        this.canvas.height / 1700,
      );
      this.clampCamera();
      return;
    }

    if (this.input.wasPressed('p', 'escape') && this.phase === PHASE.RACING) {
      this.paused = !this.paused;
      this.audio.idle();
    }
    if (this.phase !== PHASE.FINISHED && this.input.wasPressed('m')) {
      this.audio.setMuted(!this.audio.muted);
    }
    if (this.paused) return;

    if (this.phase === PHASE.COUNTDOWN) {
      this.countdown -= dt;
      const step = Math.ceil(this.countdown);
      if (step !== this.countdownStep && step >= 0) {
        this.countdownStep = step;
        if (step === 0) {
          this.message = 'GO!';
          this.messageColor = '#7dff5e';
          this.messageUntil = this.time + 0.9;
          this.audio.countdownBeep(true);
          this.phase = PHASE.RACING;
          this.raceTime = 0;
          for (const car of this.cars) {
            car.lapStartTime = 0;
            car.raceDistance = car.progress - this.track.length;
          }
        } else {
          this.message = String(step);
          this.messageColor = '#ffd23e';
          this.audio.countdownBeep(false);
        }
      }
      this.followCamera(dt);
      return;
    }

    if (this.phase === PHASE.RACING || this.phase === PHASE.FINISHED) {
      this.raceTime += dt;
      const leader = this.raceOrder()[0];
      // Player input, or the autopilot while staging screenshots.
      const drive = this.autopilot
        ? autopilotDrive(this.player, this.track, dt, this.time, this.cars)
        : this.playerDrive();
      if (this.phase === PHASE.RACING && !this.player.finished) {
        this.player.update(drive, dt);
      } else if (this.player.finished) {
        this.player.update({ steer: 0, throttle: 0.4, brake: 0, handbrake: false }, dt);
      }
      this.drivers.forEach((driver, i) => {
        const car = this.cars[i];
        if (car.finished) {
          car.update({ steer: 0, throttle: 0.35, brake: 0, handbrake: false }, dt);
          return;
        }
        car.update(driver.drive(dt, this.time, leader.raceDistance), dt);
      });

      // Car-to-car contact.
      for (let i = 0; i < this.cars.length; i++) {
        for (let j = i + 1; j < this.cars.length; j++) {
          if (this.cars[i].collideWith(this.cars[j])) {
            if (this.cars[i] === this.player || this.cars[j] === this.player) {
              this.audio.thud();
              const other = this.cars[i] === this.player ? this.cars[j] : this.cars[i];
              this.particles.sparks((this.player.x + other.x) / 2, (this.player.y + other.y) / 2);
            }
          }
        }
      }

      // Lap crossings and finishes. lapsDone counts completed laps:
      // raceDistance starts just behind the line, so the first crossing
      // (raceDistance 0) is not a lap, and lapsDone 1 means lap 1 is done.
      for (const car of this.cars) {
        const lapsDone = Math.floor(car.raceDistance / this.track.length);
        if (lapsDone > car.lap) {
          car.noteLap(this.raceTime);
          car.lap = lapsDone;
          if (car === this.player && lapsDone === LAP_COUNT - 1) {
            this.showMessage('FINAL LAP', null, '#ffd23e', 2);
          }
        }
        if (!car.finished && lapsDone >= LAP_COUNT) {
          car.finished = true;
          car.finishTime = this.raceTime;
          if (car === this.player) {
            this.audio.fanfare();
            this.showMessage(
              this.position === 1 ? 'YOU WIN!' : 'FINISH!',
              `Total ${formatRaceTime(this.raceTime)} · best lap ${this.player.bestLapTime ? formatRaceTime(this.player.bestLapTime) : '—'}`,
              this.position === 1 ? '#ffd23e' : '#fff',
              3,
            );
          }
        }
      }

      // Smoke, dust and skid marks.
      for (const car of this.cars) {
        if (car.drifting) {
          const backX = car.x - Math.cos(car.heading) * 16;
          const backY = car.y - Math.sin(car.heading) * 16;
          this.particles.smoke(backX, backY, -car.forwardSpeed * 0.2, 0, car.driftAmount);
          this.particles.skidMark(car);
        }
        if (car.offTrack && Math.abs(car.forwardSpeed) > 120) {
          this.particles.dust(car.x, car.y, 0, 0);
        }
      }
      this.particles.update(dt);

      // Engine and skid audio from the player's car.
      const speedRatio = Math.min(1, Math.abs(this.player.forwardSpeed) / this.player.topSpeed);
      this.audio.update(
        speedRatio,
        this.autopilot ? 0.8 : (this.input.down('arrowup', 'w') ? 1 : 0.25),
        this.player.drifting ? this.player.driftAmount : 0,
        this.player.offTrack,
      );

      // The race closes once the last car crosses the line.
      if (this.phase === PHASE.RACING && this.cars.every((c) => c.finished)) {
        this.finishRace();
      }

      if (this.input.wasPressed('r') && this.phase !== PHASE.COUNTDOWN) {
        this.startRace();
        return;
      }
      if (this.input.wasPressed('m') && this.phase === PHASE.FINISHED) {
        this.phase = PHASE.MENU;
        this.buildGrid();
      }

      this.followCamera(dt);
    }
  }

  finishRace() {
    this.phase = PHASE.FINISHED;
    this.audio.idle();
    const order = this.raceOrder();
    this.results = order.map((car) => ({
      car,
      totalTime: car.finishTime,
    }));
  }

  updateMenu() {
    const input = this.input;
    if (input.wasPressed('enter')) {
      this.startRace();
      return;
    }
    if (input.wasPressed('arrowleft', 'a')) {
      this.selectTrack((this.trackIndex + TRACKS.length - 1) % TRACKS.length);
    }
    if (input.wasPressed('arrowright', 'd')) {
      this.selectTrack((this.trackIndex + 1) % TRACKS.length);
    }
    if (input.wasPressed('arrowup', 'w')) {
      this.carIndex = (this.carIndex + CARS.length - 1) % CARS.length;
      this.buildGrid();
    }
    if (input.wasPressed('arrowdown', 's')) {
      this.carIndex = (this.carIndex + 1) % CARS.length;
      this.buildGrid();
    }
    // Mouse picks.
    const rects = this.menuRects;
    rects.trackRects.forEach((rect, i) => {
      if (input.clickedIn(rect) && i !== this.trackIndex) this.selectTrack(i);
    });
    rects.carRects.forEach((rect, i) => {
      if (input.clickedIn(rect) && i !== this.carIndex) {
        this.carIndex = i;
        this.buildGrid();
      }
    });
    if (rects.startRect && input.clickedIn(rects.startRect)) this.startRace();
  }

  followCamera(dt) {
    const targetScale = Math.min(this.canvas.width / 1150, this.canvas.height / 800);
    const tx = this.player.x;
    const ty = this.player.y;
    const k = 1 - Math.exp(-5 * dt);
    this.camera.x += (tx - this.camera.x) * k;
    this.camera.y += (ty - this.camera.y) * k;
    this.camera.scale += (targetScale - this.camera.scale) * k;
    this.clampCamera();
  }

  // Keep the view inside the world so no dark void shows past its edge.
  clampCamera() {
    const halfW = this.canvas.width / 2 / this.camera.scale;
    const halfH = this.canvas.height / 2 / this.camera.scale;
    this.camera.x = clampToRange(this.camera.x, halfW, WORLD.width - halfW, WORLD.width / 2);
    this.camera.y = clampToRange(this.camera.y, halfH, WORLD.height - halfH, WORLD.height / 2);
  }

  render() {
    const renderer = this.renderer;
    const camera = this.camera;
    renderer.drawWorld(camera);
    this.particles.draw(renderer.worldCtx);
    for (const car of this.cars) {
      renderer.drawCar(car, car === this.player);
    }
    renderer.endWorld();

    if (this.phase === PHASE.MENU) {
      renderer.drawMenu(this.menuRects, {
        trackIndex: this.trackIndex,
        carIndex: this.carIndex,
      });
    } else if (this.phase === PHASE.FINISHED) {
      // The results panel speaks for itself; hide the finish banner behind it.
      renderer.drawHud({ ...this.hudState(), message: null, subMessage: null });
      renderer.drawResults({ ...this.hudState(), results: this.results });
    } else {
      renderer.drawHud(this.hudState());
    }
    if (this.paused) renderer.drawPaused();
  }

  hudState() {
    return {
      lap: this.lap,
      position: this.position,
      cars: this.cars,
      player: this.player,
      track: this.track,
      message: this.message,
      subMessage: this.subMessage,
      messageColor: this.messageColor,
      currentLapTime: this.currentLapTime,
      bestLap: this.bestLap,
    };
  }
}

export function formatRaceTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

// Clamp value into [min, max]; when the range is inverted (the view is wider
// than the world) return the centre instead.
function clampToRange(value, min, max, centre) {
  if (min > max) return centre;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}
