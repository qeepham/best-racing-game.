// particles.js — tyre smoke, grass dust and collision sparks, plus the skid
// marks a drifting car leaves on the asphalt. Everything fades on its own.

export class Particles {
  constructor() {
    this.list = [];
    this.skids = [];
  }

  smoke(x, y, vx, vy, strength) {
    if (this.list.length > 420) return;
    this.list.push({
      kind: 'smoke',
      x, y,
      vx: vx * 0.25 + (Math.random() - 0.5) * 26,
      vy: vy * 0.25 + (Math.random() - 0.5) * 26,
      life: 0,
      maxLife: 0.7 + Math.random() * 0.5,
      size: 7 + Math.random() * 7 * strength,
    });
  }

  dust(x, y, vx, vy) {
    if (this.list.length > 420) return;
    this.list.push({
      kind: 'dust',
      x, y,
      vx: vx * 0.3 + (Math.random() - 0.5) * 40,
      vy: vy * 0.3 + (Math.random() - 0.5) * 40,
      life: 0,
      maxLife: 0.5 + Math.random() * 0.4,
      size: 5 + Math.random() * 6,
    });
  }

  sparks(x, y) {
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 120 + Math.random() * 260;
      this.list.push({
        kind: 'spark',
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0,
        maxLife: 0.25 + Math.random() * 0.2,
        size: 2 + Math.random() * 2,
      });
    }
  }

  // A skid mark segment between the car's two rear wheels, this frame.
  skidMark(car) {
    if (this.skids.length > 900) this.skids.shift();
    const back = 15;
    const side = 10;
    const fx = Math.cos(car.heading);
    const fy = Math.sin(car.heading);
    const px = -fy;
    const py = fx;
    const cx = car.x - fx * back;
    const cy = car.y - fy * back;
    this.skids.push({
      x1: cx + px * side, y1: cy + py * side,
      x2: cx - px * side, y2: cy - py * side,
      life: 0,
    });
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.list.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 1.6 * dt;
      p.vy *= 1 - 1.6 * dt;
      if (p.kind === 'smoke') p.size += 26 * dt;
    }
    for (let i = this.skids.length - 1; i >= 0; i--) {
      this.skids[i].life += dt;
      if (this.skids[i].life > 7) this.skids.splice(i, 1);
    }
  }

  draw(ctx) {
    // Skid marks first: they lie on the road, under the smoke.
    ctx.lineCap = 'round';
    for (const s of this.skids) {
      const fade = 1 - s.life / 7;
      ctx.strokeStyle = `rgba(20, 20, 22, ${0.5 * fade})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    for (const p of this.list) {
      const t = p.life / p.maxLife;
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(225, 225, 228, ${0.42 * (1 - t)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(190, 168, 120, ${0.5 * (1 - t)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(255, 210, 80, ${1 - t})`;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
  }
}
