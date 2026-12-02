// ai.js — drives a car around the racing line: a target speed from the
// corner ahead, steering toward a look-ahead point, and a gentle rubber band
// so the field stays close for the whole race instead of spreading out.

import { clamp, shortestTurn } from './track.js';

const LATERAL_ACCEL = 900; // px/s^2 the tyres can hold through a corner: the hairpin
// (radius ~110 px) then demands about 315 px/s, so the field brakes for it.

export class AiDriver {
  constructor(car, track, skill) {
    this.car = car;
    this.track = track;
    this.skill = skill;
    this.lookAhead = 150;
    this.jitter = 0;
    this.traffic = []; // the other cars on track, for overtaking
  }

  // referenceDistance: the race leader's distance, for the rubber band.
  drive(dt, time, referenceDistance) {
    const car = this.car;
    const track = this.track;

    // Target speed: the slowest corner within the braking distance ahead.
    const speedNow = Math.max(0, car.forwardSpeed);
    const scanAhead = 120 + speedNow * 0.85;
    let target = car.topSpeed * this.skill;
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const d = car.progress + (scanAhead * i) / steps;
      const corner = track.cornerSpeedAt(d, LATERAL_ACCEL * car.gripFactor);
      target = Math.min(target, corner * this.skill);
    }
    // Rubber band: reel a straggler in, hold a runaway leader back.
    const gap = referenceDistance - car.raceDistance;
    const band = clamp(gap / 900, -0.07, 0.07);
    target *= 1 + band;

    // Steering: aim at the racing line a little ahead of the car.
    const look = this.lookAhead + speedNow * 0.35;
    const aim = track.racingPointAt(car.progress, look);
    // Overtaking: when a car sits right ahead on the line, aim to its side.
    let overtakeShift = 0;
    for (const other of this.traffic) {
      if (other === car || other.finished) continue;
      const gapAhead = other.raceDistance - car.raceDistance;
      if (gapAhead > -20 && gapAhead < 190) {
        const otherLateral = track.nearest(other.x, other.y).lateral;
        const myLateral = track.nearest(car.x, car.y).lateral;
        if (Math.abs(otherLateral - myLateral) < 58) {
          overtakeShift = otherLateral - myLateral >= 0 ? -48 : 48;
          break;
        }
      }
    }
    aim.x += -Math.sin(aim.angle) * overtakeShift;
    aim.y += Math.cos(aim.angle) * overtakeShift;
    const desired = Math.atan2(aim.y - car.y, aim.x - car.x);
    const error = shortestTurn(car.heading, desired);
    let steer = clamp(error * 2.4, -1, 1);
    // Ease off the lock when the car is already sliding.
    if (Math.abs(car.lateralSpeed) > 170) steer *= 0.55;

    // Throttle and brake from the speed error.
    const speedError = target - speedNow;
    let throttle = 0;
    let brake = 0;
    if (speedError > 12) throttle = 1;
    else if (speedError < -25) brake = 1;
    else if (speedError < -6) brake = 0.45;

    // A touch of handbrake on the tightest corners to rotate the car: the
    // tail steps out, the slide reads on screen, and the tyres smoke.
    const ahead = track.pointAt(car.progress + 90);
    const tight = Math.abs(track.curvature[ahead.index]) > 0.0016;
    const handbrake = tight && speedNow > 280;

    return { steer, throttle, brake, handbrake };
  }
}

// The same driver, used for the player car in screenshot staging and in the
// attract mode, so a staged race looks like a driven one.
export function autopilotDrive(car, track, dt, time, traffic = []) {
  const driver = car._autopilot ?? (car._autopilot = new AiDriver(car, track, 0.97));
  driver.traffic = traffic;
  return driver.drive(dt, time, car.raceDistance);
}
