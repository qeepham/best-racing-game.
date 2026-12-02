// physics.js — one arcade car model shared by the player and the AI.
// Forward speed plus a lateral slide that decays with grip: steering hard at
// speed, or pulling the handbrake, lets the tail step out into a visible drift.

import { PHYSICS } from './config.js';
import { clamp } from './track.js';

export class Car {
  constructor(definition, track) {
    this.name = definition.name;
    this.color = definition.color;
    this.accent = definition.accent;
    this.topSpeed = definition.topSpeed;
    this.acceleration = definition.acceleration ?? 1;
    this.gripFactor = definition.grip ?? 1;
    this.skill = definition.skill ?? 1;
    this.track = track;
    this.resetToGrid(0, 0);
    this.offTrack = false;
    this.drifting = false;
    this.driftAmount = 0;
    this.lap = 0;
    this.progress = 0;
    this.prevProgress = 0;
    this.raceDistance = 0;
    this.finished = false;
    this.finishTime = null;
    this.lapStartTime = 0;
    this.lastLapTime = null;
    this.bestLapTime = null;
    this.lapTimes = [];
  }

  resetToGrid(slot, lateral) {
    const start = this.track.pointAt(-(slot + 1) * 95);
    const nx = -Math.sin(start.angle);
    const ny = Math.cos(start.angle);
    this.x = start.x + nx * lateral;
    this.y = start.y + ny * lateral;
    this.heading = start.angle;
    this.forwardSpeed = 0;
    this.lateralSpeed = 0;
    this.steerVisual = 0;
    // Seed the progress here: the lap bookkeeping reads it before the first
    // update runs, and a stale 0 would cost the car a whole lap of distance.
    this.progress = this.track.nearest(this.x, this.y).progress;
    this.prevProgress = this.progress;
  }

  get speed() {
    return Math.hypot(this.forwardSpeed, this.lateralSpeed);
  }

  // drive: { steer -1..1, throttle 0..1, brake 0..1, handbrake bool }
  update(drive, dt) {
    const trackInfo = this.track.nearest(this.x, this.y);
    this.offTrack = trackInfo.gap > this.track.halfWidth - 6;

    // Longitudinal: engine, brakes, drag.
    const top = this.offTrack
      ? Math.min(this.topSpeed, PHYSICS.offTrackTopSpeed)
      : this.topSpeed;
    if (drive.throttle > 0) {
      const pull = PHYSICS.engineForce * this.acceleration * drive.throttle;
      this.forwardSpeed += pull * dt * Math.max(0, 1 - this.forwardSpeed / (top * 1.06));
    }
    if (drive.brake > 0) {
      const braking = PHYSICS.brakeForce * drive.brake;
      if (this.forwardSpeed > 8) this.forwardSpeed -= braking * dt;
      else this.forwardSpeed -= PHYSICS.reverseForce * drive.brake * dt;
    }
    this.forwardSpeed -= this.forwardSpeed * PHYSICS.drag * 0.12 * dt;
    this.forwardSpeed -= Math.sign(this.forwardSpeed) * PHYSICS.rollingDrag * dt;
    if (Math.abs(this.forwardSpeed) < 4 && drive.throttle === 0 && drive.brake === 0) {
      this.forwardSpeed = 0;
    }
    this.forwardSpeed = clamp(this.forwardSpeed, -PHYSICS.maxReverseSpeed, top * 1.05);

    // Steering: authority grows with speed, falls off in reverse.
    const speedFactor = clamp(this.forwardSpeed / PHYSICS.steerSpeedBlend, -1, 1);
    const gripNow = this.offTrack ? PHYSICS.gripOffTrack : PHYSICS.gripAsphalt;
    const steerAuthority = PHYSICS.steerRate * speedFactor * (0.72 + 0.28 * this.gripFactor);
    this.heading += drive.steer * steerAuthority * dt;
    this.steerVisual += (drive.steer - this.steerVisual) * Math.min(1, dt * 10);

    // Lateral slide: steering at speed feeds it, grip bleeds it away.
    const slideFeed = drive.steer * this.forwardSpeed * 0.9;
    const grip = drive.handbrake
      ? PHYSICS.gripHandbrake
      : gripNow * this.gripFactor;
    this.lateralSpeed += slideFeed * dt * (drive.handbrake ? 1.6 : 0.55);
    this.lateralSpeed *= Math.exp(-grip * dt);
    // The slide drags the nose around a little: the drift reads on screen.
    this.heading += (this.lateralSpeed / Math.max(140, Math.abs(this.forwardSpeed))) * 0.35 * dt;

    // Drifting hard scrubs forward speed and makes smoke.
    const slideRatio = Math.abs(this.lateralSpeed) / Math.max(1, Math.abs(this.forwardSpeed));
    this.drifting = Math.abs(this.forwardSpeed) > 240 && slideRatio > 0.28;
    this.driftAmount = clamp(slideRatio, 0, 1);
    if (this.drifting) {
      this.forwardSpeed *= 1 - PHYSICS.driftScrub * 0.35 * dt;
    }

    // Integrate velocity: forward plus the slide, in world space.
    const fx = Math.cos(this.heading);
    const fy = Math.sin(this.heading);
    const px = -fy;
    const py = fx;
    this.x += (fx * this.forwardSpeed + px * this.lateralSpeed) * dt;
    this.y += (fy * this.forwardSpeed + py * this.lateralSpeed) * dt;

    // Lap bookkeeping from centreline progress.
    this.prevProgress = this.progress;
    this.progress = trackInfo.progress;
    let delta = this.progress - this.prevProgress;
    const half = this.track.length / 2;
    if (delta < -half) delta += this.track.length;
    if (delta > half) delta -= this.track.length;
    this.raceDistance += delta;
  }

  // Simple circle push-apart so cars can rub without passing through.
  // Positions are separated and the closing car scrubs a little speed;
  // neither car is braked outright, so a bump never stalls the field.
  collideWith(other) {
    const dx = other.x - this.x;
    const dy = other.y - this.y;
    const dist = Math.hypot(dx, dy);
    const min = PHYSICS.carRadius * 2 - 4;
    if (dist === 0 || dist >= min) return false;
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = (min - dist) / 2;
    this.x -= nx * overlap;
    this.y -= ny * overlap;
    other.x += nx * overlap;
    other.y += ny * overlap;
    const vThis = this.forwardSpeed * (Math.cos(this.heading) * nx + Math.sin(this.heading) * ny);
    const vOther = other.forwardSpeed * (Math.cos(other.heading) * nx + Math.sin(other.heading) * ny);
    if (vThis > vOther) this.forwardSpeed *= 0.97;
    else if (vOther > vThis) other.forwardSpeed *= 0.97;
    return true;
  }

  // Called by the race when this car crosses the line after a full lap.
  noteLap(now) {
    const lapTime = now - this.lapStartTime;
    this.lapTimes.push(lapTime);
    this.lastLapTime = lapTime;
    if (this.bestLapTime === null || lapTime < this.bestLapTime) {
      this.bestLapTime = lapTime;
    }
    this.lapStartTime = now;
  }
}
