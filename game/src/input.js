// input.js — keyboard state plus mouse clicks on the canvas.
// The game reads plain booleans from here; menus read clicks through a queue.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.clicks = [];
    this.pressed = new Set(); // edge-triggered keys, consumed by the game
    this.canvas = canvas;
    this.onKeyDown = (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressed.add(event.key.toLowerCase());
      this.keys.add(event.key.toLowerCase());
    };
    this.onKeyUp = (event) => {
      this.keys.delete(event.key.toLowerCase());
    };
    this.onClick = (event) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      this.clicks.push({
        x: (event.clientX - rect.left) * scaleX,
        y: (event.clientY - rect.top) * scaleY,
      });
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    canvas.addEventListener('click', this.onClick);
  }

  down(...names) {
    return names.some((name) => this.keys.has(name));
  }

  // True once for a key press; the game calls this every frame.
  wasPressed(...names) {
    for (const name of names) {
      if (this.pressed.has(name)) {
        this.pressed.delete(name);
        return true;
      }
    }
    return false;
  }

  // Drain queued clicks; returns true when one lands inside the rect.
  clickedIn(rect) {
    let hit = false;
    const rest = [];
    for (const click of this.clicks) {
      if (!hit && click.x >= rect.x && click.x <= rect.x + rect.width &&
          click.y >= rect.y && click.y <= rect.y + rect.height) {
        hit = true;
      } else {
        rest.push(click);
      }
    }
    this.clicks = rest;
    return hit;
  }

  endFrame() {
    this.pressed.clear();
    this.clicks.length = 0;
  }
}
