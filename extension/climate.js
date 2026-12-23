'use strict';
// Climate: how bright, how damp and how shaken the ground is at any point.
(() => {
const C = globalThis.__centipede ||= {};
const { SCALE } = C;
const { min, max, floor, hypot, exp, abs, random } = Math;
const CELL = 20 / SCALE, SIZE = 72;             // same square of ground as the scent
const WAVE = 1500;                              // how fast a shake travels, units per second

class Climate {
  constructor(terrain, scent) {
    this.t = terrain; this.s = scent;
    this.bright = new Float32Array(SIZE * SIZE).fill(1); this.wet = new Float32Array(SIZE * SIZE).fill(.3);
    this.last = -1e9; this.gx = this.gy = 0; this.time = 0;
    this.waves = []; this.rolled = 0; this.deafUntil = 0; this.hum = 0;
    // Only that something shook, and where. Never which key, or what was clicked.
    this.on = {
      pointerdown: e => { if (e.target !== terrain.host) this.shake(...this.page(e.clientX, e.clientY), 1); },
      keydown: () => {
        const el = document.activeElement; if (!el || el === document.body) return;
        const r = el.getBoundingClientRect(); this.shake(...this.page(r.left + r.width / 2, r.top + r.height / 2), .3);
      },
      scroll: e => {
        if (e.target !== document) return;
        const y = scrollY + scrollX, d = abs(y - (this.y ?? y)); this.y = y;
        if (performance.now() > this.deafUntil) this.rolled += d;
      },
    };
    for (const k in this.on) addEventListener(k, this.on[k], { capture: true, passive: true });
  }

  destroy() { for (const k in this.on) removeEventListener(k, this.on[k], true); }
  page(x, y) { return [(x + this.t.ox()) / SCALE, (y + this.t.oy()) / SCALE]; }
  shake(x, y, k) { this.waves.push({ x, y, k, t: this.time, felt: false }); if (this.waves.length > 24) this.waves.shift(); }

  step(h, body) {
    this.time += h;
    this.waves = this.waves.filter(w => this.time - w.t < 1.6);
    if ((this.hum += h) > .3) {
      const v = this.rolled / this.hum; this.hum = 0; this.rolled = 0;
      if (v > 250) this.waves.push({ all: true, k: min(.8, v / 9000), t: this.time, felt: false }); // the whole ground rolls
      const m = body.seg[10];
      for (const s of this.t.near(m.x, m.y, 420)) if (s.el.tagName === 'VIDEO' && !s.el.paused) this.shake((s.x + s.r) / 2, (s.y + s.b) / 2, .16);
    }
  }

  // What the feet feel this instant: how strong, and from which side.
  tremor(body) {
    let s = 0, dx = 0, dy = 0;
    const mid = body.seg[10], feet = [0, 5, 14, 23, 32, 37].map(i => body.legs[i]);
    for (const w of this.waves) {
      if (w.felt) continue;
      if (w.all) { w.felt = true; s = max(s, w.k); continue; }
      if (hypot(w.x - mid.x, w.y - mid.y) > (this.time - w.t) * WAVE) continue; // has not arrived yet
      w.felt = true;
      const at = feet.map(f => w.k * exp(-hypot(w.x - f.x, w.y - f.y) / 260)), mean = at.reduce((a, b) => a + b) / at.length;
      s = max(s, mean);
      feet.forEach((f, i) => { dx += (f.x - mid.x) * (at[i] - mean); dy += (f.y - mid.y) * (at[i] - mean); });
    }
    return s ? { s, a: dx || dy ? Math.atan2(dy, dx) : null } : null;
  }

  // Is this point beneath something the creature has crawled under?
  sheltered(x, y, rel) {
    for (const [s, way] of rel) if (way < 0 && x > s.x && x < s.r && y > s.y && y < s.b) return true;
    return false;
  }

  light(x, y, rel) {
    if (rel && this.sheltered(x, y, rel)) return .05;
    let l = this.t.ground;
    for (const a of this.t.areas) if (x > a.x && x < a.r && y > a.y && y < a.b) l = l * (1 - a.a) + a.l * a.a;
    return l;
  }

  damp(x, y, rel) { return rel && this.sheltered(x, y, rel) ? .95 : C.Scent.sample(this.wet, x / CELL - this.gx - .5, y / CELL - this.gy - .5, .2); }

  // Words hold water like leaf litter; bright empty space dries out.
  update(now) {
    if (now - this.last < 1200 || !(this.s.gx > -1e9)) return;
    this.last = now;
    const n = SIZE, gx = this.gx = this.s.gx, gy = this.gy = this.s.gy, L = this.bright.fill(this.t.ground), W = new Float32Array(n * n);
    const fill = (x, y, r, b, f) => {
      for (let j = max(0, Math.round(y / CELL) - gy); j < min(n, Math.round(b / CELL) - gy); j++)
        for (let i = max(0, Math.round(x / CELL) - gx); i < min(n, Math.round(r / CELL) - gx); i++) f(j * n + i);
    };
    for (const a of this.t.areas) fill(a.x, a.y, a.r, a.b, k => { L[k] = L[k] * (1 - a.a) + a.l * a.a; });
    for (const w of this.s.words) fill(w.x, w.y, max(w.r, w.x + CELL), max(w.b, w.y + CELL), k => { W[k] = max(W[k], w.d); });
    const ground = W.map((w, k) => min(1, .1 + .55 * w + .38 * (1 - L[k])));
    let a = ground.slice(), b = new Float32Array(n * n);
    for (let p = 0; p < 70; p++) {               // damp air drifts far, and hangs thinly over dry ground
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const k = j * n + i, c = a[k];
        b[k] = (c * 2 + (i ? a[k - 1] : c) + (i < n - 1 ? a[k + 1] : c) + (j ? a[k - n] : c) + (j < n - 1 ? a[k + n] : c)) / 6;
      }
      [a, b] = [b, a];
    }
    this.wet = a.map((v, k) => .55 * ground[k] + .45 * v);
  }
}
C.Climate = Climate;
})();
