'use strict';
// Reflexes: the smallest nervous system that can move through a world it has never seen.
// It never knows the page, only what its antennae and head are touching right now.
(() => {
const C = globalThis.__centipede ||= {};
const { sin, cos, min, max, abs, random, exp, hypot, sign, sqrt } = Math;

class Reflex {
  constructor() {
    this.energy = 1; this.moving = true;        // walks in bouts, as its energy allows
    this.fright = 0;                            // fades by itself
    this.drift = 0; this.pitch = 0;             // slow random wandering of head, sideways and up/down
    this.hug = 0; this.hugT = 0;                // the side that last touched something
    this.used = 0;                              // habituation: a touch that never hurts stops repelling
    this.press = 0; this.limit = .4;            // pushing against an obstacle
    this.stuck = 0; this.back = 0; this.whim = 1;
    this.mx = 0; this.my = 0; this.mt = 0;
  }

  startle(k) { this.fright = min(1.4, this.fright + k); this.energy = max(this.energy, .5); this.moving = true; }

  step(h, body) {
    const head = body.seg[0], [L, R] = body.antennae;
    this.fright *= exp(-h * .55);
    if (body.held >= 0) {
      this.energy = max(.1, this.energy - h * .06); body.struggle = .25 + this.energy; body.alert = 1; this.fright = max(this.fright, .8);
      return { turn: 0, speed: 0 };
    }

    // Energy: spend it walking, gather it standing still.
    if (this.moving) { this.energy -= h * (.085 + .05 * this.fright); if (this.energy < .12 && this.fright < .3) this.moving = false; }
    else { this.energy += h * .34; if (this.energy > .55 + random() * 25) this.moving = true; if (this.energy > 1) { this.energy = 1; this.moving = true; } }

    const n = () => (random() - .5) * 3.46 * sqrt(h);
    this.drift += -this.drift * h * .7 + n() * 1.05;
    this.pitch += -this.pitch * h * .9 + n() * 1.3;
    if (random() < h * .15) this.whim = -this.whim;

    let speed = this.moving ? 46 + 52 * this.energy + 210 * min(1, this.fright) : 0;
    let turn = this.moving ? this.drift : this.drift * .35;

    // Touch: bend away from what an antenna presses on, lean back towards it once lost.
    const tl = min(1, L.touch), tr = min(1, R.touch);
    const felt = tl + tr > .02;
    this.used = felt && this.moving ? min(1.3, this.used + h * (.22 + .3 * max(0, this.pitch)) * (1 - min(1, this.fright))) : max(0, this.used - h * .12);
    turn += (tl - tr) * 5.2 * (1 - 1.7 * this.used);   // first shy, then used to it, then curious
    turn += (min(1, L.edge) - min(1, R.edge)) * 6;
    if (felt) {
      if (abs(tl - tr) > .02) { this.hug = tl > tr ? -1 : 1; this.hugT = 1; }
      speed *= 1 - .4 * min(1, tl + tr);
    } else { this.hugT = max(0, this.hugT - h * .55); turn += this.hug * this.hugT * 1.5 * (1 - min(1, this.fright)); }

    // A crevice is the best thing an antenna can find.
    const gaps = [L.gap, R.gap].filter(q => q && body.time - q.t < .9);
    const gap = gaps.sort((a, b) => hypot(a.x - head.x, a.y - head.y) - hypot(b.x - head.x, b.y - head.y))[0];
    this.sour = max(0, (this.sour || 0) - h);   // a gap that did not work loses its charm for a while
    const drawn = gap && this.moving && !this.sour;
    if (drawn) {
      const da = C.wrap(Math.atan2(gap.y - head.y, gap.x - head.x) - head.a);
      turn = turn * .25 + max(-4, min(4, da * 6)); speed *= 1 - .5 * min(1, abs(da)); this.press = 0;
    }

    // The head itself meets an edge.
    let hard = null;
    for (const c of head.touch) {
      const into = -(cos(head.a) * c.nx + sin(head.a) * c.ny);
      if (c.d < 15 * head.w + 2 && into > .2 && (!hard || into > hard.into)) hard = { ...c, into };
    }
    if (hard && this.moving) {
      const lat = -sin(head.a) * hard.nx + cos(head.a) * hard.ny;
      turn += (abs(lat) > .12 ? sign(lat) : this.whim) * 3.2 * hard.into * (hard.st ? max(0, 1 - this.used) : 1) * (drawn ? .15 : 1);
      this.press += h * hard.into * (1 + this.fright + this.used);
      if (hard.st && this.press > this.limit) {
        // It pushes on. Whether its head is raised or lowered just now decides: over, or under.
        const st = hard.st, under = st.fixed || (!st.pebble && this.pitch - this.fright * .6 < .1);
        body.enter(st, under ? -1 : 1);
        this.used = 0; this.press = 0; this.limit = .12 + random() * .5;
      }
    } else this.press = max(0, this.press - h * .5);

    // Wanting to move but not moving is frustrating: back out and try elsewhere.
    this.mt += h;
    if (this.mt > .5) {
      const gone = hypot(head.x - this.mx, head.y - this.my);
      this.stuck = this.moving && this.back <= 0 && gone < 9 ? this.stuck + this.mt : max(0, this.stuck - this.mt);
      this.mx = head.x; this.my = head.y; this.mt = 0;
      if (this.stuck > 1.4) { this.back = .7 + random() * .6; this.stuck = 0; this.whim = -this.whim; this.hugT = 0; this.sour = 5; }
    }
    if (this.back > 0) { this.back -= h; speed = -60; turn = this.whim * 2.2; }

    body.alert = this.moving ? .5 + .5 * min(1, this.fright) : 1;
    return { turn: max(-4.5, min(4.5, turn)), speed };
  }
}
C.Reflex = Reflex;
})();
