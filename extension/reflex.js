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
    this.hunger = .75;                          // 0 full, 1 starving
    this.nose = [0, 0]; this.trail = 0; this.lost = 0; this.linger = 0;
    this.water = .8; this.numb = 0; this.still = 0; this.flee = null; this.env = null;
    this.morsel = null; this.felt = 0; this.tension = 0; this.lunge = 0; this.meal = null; this.meals = 0;
  }

  // Smell, touch and appetite. Returns the pull it feels, or null.
  forage(h, body, scent) {
    const head = body.seg[0], [L, R] = body.antennae;
    this.hunger = min(1, this.hunger + h / 240);
    const covered = [...head.rel.values()].includes(-1);  // no wind reaches it under a stone
    [L, R].forEach((w, i) => {
      const a = w.pts[w.n], b = w.pts[w.n - 3], c = covered ? 0 : (scent.at(a.x, a.y) + scent.at(b.x, b.y)) / 2;
      this.nose[i] += (c * (1 + (random() - .5) * .08) - this.nose[i]) * min(1, h * 9);
    });
    const [l, r] = this.nose, s = (l + r) / 2;
    // The hungrier it is, the fainter the smell that moves it.
    const faint = .00025 * 10 ** (3.2 * (1 - this.hunger)), pull = max(0, min(1, Math.log10(s / faint + 1e-9) / 1.2));
    this.pull = pull;

    // Holding food: the claws keep hold for as long as there is taste.
    if (this.meal) {
      const m = this.meal;
      if (this.fright > .75) { scent.drop(m.mark); this.meal = body.food = null; return null; }
      m.left -= h / (.7 + m.mark.value * .75);
      if (m.left <= 0) {
        this.hunger = max(0, this.hunger - m.mark.value * .055); this.meals++;
        scent.swallow(m.mark); this.meal = body.food = null; this.linger = 7;
      }
      return { turn: 0, speed: 0, hold: true };
    }

    // The antennae tap along the ground. A mark feels different from a letter.
    if ((this.look = (this.look || 0) - h) < 0) { this.look = .08; this.close = scent.near(head.x, head.y, 135, head.rel); }
    for (const w of [L, R]) for (let j = 4; j <= w.n; j += 2) for (const m of this.close) {
      if (m.eaten || hypot(m.x - w.pts[j].x, m.y - w.pts[j].y) > 10) continue;
      if (!this.morsel || this.morsel.eaten || (this.lunge <= 0 && m.value * this.keen(m, head) > this.morsel.value * this.keen(this.morsel, head) * 1.3)) { if (m !== this.morsel) this.tension *= .5; this.morsel = m; }
      if (m === this.morsel) this.felt = 1.1;
    }
    this.felt -= h; this.linger -= h;
    const m = this.morsel;
    if (m && (m.eaten || this.felt < 0 || !scent.reachable(m, head.rel))) { this.morsel = null; this.tension = this.lunge = 0; }
    if (this.morsel && this.fright < .5) {
      const d = hypot(m.x - head.x, m.y - head.y), da = C.wrap(Math.atan2(m.y - head.y, m.x - head.x) - head.a);
      const jaw = C.loc(head, 26, 0), near = hypot(m.x - jaw.x, m.y - jaw.y);
      const want = max(0, m.value * this.hunger * 1.5 - .3 * (1 - this.hunger)); // a full animal lets a full stop lie
      if (d < 95 && abs(da) < .6) this.tension = max(0, this.tension + h * (want * 2.2 - .25));
      if (want > .12) {
        if (this.lunge > 0) {
          this.lunge -= h; this.felt = max(this.felt, .1);
          if (near < 11) {
            const food = scent.take(m);
            this.morsel = null; this.tension = this.lunge = 0;
            if (food) { this.meal = body.food = food; return { turn: 0, speed: 0, hold: true }; }
          }
          if (this.lunge <= 0) this.tension = 0;   // missed
          return { turn: da * 14, speed: 430, snap: true };
        }
        if (this.tension > 1) { this.lunge = .3; this.felt = 1; }
        const passed = d < 34 && abs(da) > 1;      // under its chin: step back to reach it
        return { turn: max(-4, min(4, da * 6)), speed: passed ? -45 : 14 + 40 * max(0, min(1, (d - 45) / 50)), tense: this.tension };
      }
    }

    // Smell alone: turn towards the stronger side; when it thins out, cast about in widening sweeps.
    let turn = pull * 9 * (r - l) / (l + r + 1e-6);
    this.trail += (s - this.trail) * min(1, h * .8);
    this.lost = pull > .05 && s < this.trail * .985 ? min(2.5, this.lost + h) : max(0, this.lost - h * 1.5);
    turn += sin(body.time * 2.6) * this.lost * 1.3;
    return { turn, pull, search: max(0, this.linger) / 7 };
  }

  // How handy a mark lies: in front and close is best.
  keen(m, head) {
    const d = hypot(m.x - head.x, m.y - head.y), da = abs(C.wrap(Math.atan2(m.y - head.y, m.x - head.x) - head.a));
    return 1 / (1 + d / 60 + da * 1.5);
  }

  startle(k) { k *= this.mind?.nerve ?? 1; this.fright = min(1.4, this.fright + k); this.energy = max(this.energy, .5); this.moving = true; }

  // Light on the skin, water in the air, shaking under the feet.
  feel(h, body, climate) {
    const head = body.seg[0], rel = head.rel, [L, R] = body.antennae, eye = (f, n) => { const q = C.loc(head, f, n); return climate.light(q.x, q.y, rel); };
    const l = eye(16, -18), r = eye(16, 18), ahead = eye(48, 0), here = eye(0, 0);
    let skin = 0; for (const i of [2, 7, 12, 17]) { const p = body.seg[i]; skin += climate.light(p.x, p.y, p.rel) / 4; }
    const tip = w => climate.damp(w.pts[w.n].x, w.pts[w.n].y, rel), dl = tip(L), dr = tip(R), wet = climate.damp(head.x, head.y, rel);
    // Its thin shell leaks: dry air takes water, damp ground gives it back.
    this.water = max(0, min(1, this.water + h * (wet > .42 ? (wet - .42) * .08 : (wet - .42) * (this.moving ? .021 : .014))));
    const thirst = 1 - this.water;

    // How badly it wants out of the light: thirst and fear say hide, hunger says go on.
    const aversion = max(.08, min(1.3, .5 + .5 * thirst + .6 * this.fright - .8 * max(0, this.hunger - .35)));
    const side = abs(l - r) > .04 ? sign(l - r) : this.whim;
    let turn = aversion * ((l - r) * 3.4 + side * max(0, ahead - here) * 3.2) + 16 * thirst * (.3 + thirst) * (dr - dl) / (dr + dl + .1);

    // A shake: a faint one makes it freeze, a strong one makes it run from where it came. It gets used to harmless ones.
    this.numb *= exp(-h * .03);
    const q = climate.tremor(body);
    if (q) {
      const s = q.s * (1 - this.numb * (q.s > .5 ? .3 : 1));
      if (s > .4) this.startle(s * 1.1); else if (s > .05) this.still = max(this.still, .4 + s * 4);
      if (s > .05 && q.a !== null) this.flee = { a: q.a + Math.PI, t: 1 + s * 2, k: min(1, s * 2.5) };
      this.numb = min(.95, this.numb + q.s * .3);
    }
    this.still = max(0, this.still - h);
    if (this.flee && this.still <= 0) {
      turn += C.wrap(this.flee.a - head.a) * 3.5 * this.flee.k;
      if ((this.flee.t -= h) < 0) this.flee = null;
    }

    const calm = .6 * (1 - skin) + .4 * wet;    // dark and damp all along the body is home
    const settled = calm > .72 && this.hunger < .75 && thirst < .6 && this.fright < .15;
    const e = this.env = { turn, here, skin, wet, thirst, aversion, settled, frozen: this.still > 0 && this.fright < .35,
      pace: .7 + .45 * skin + .35 * thirst * (1 - wet) };
    return e;
  }

  step(h, body, scent, climate, hand) {
    const head = body.seg[0], [L, R] = body.antennae;
    const wish = this.mind ? this.mind.step(h, body, this, hand) : null;
    this.fright *= exp(-h * .55);
    if (body.held >= 0) {
      this.energy = max(.1, this.energy - h * .06); const nerve = this.mind?.nerve ?? 1; body.struggle = (.25 + this.energy) * min(1.3, nerve * nerve); body.alert = 1; this.fright = max(this.fright, .8 * min(1, nerve));
      if (this.meal) { scent.drop(this.meal.mark); this.meal = body.food = null; }
      this.morsel = null; this.tension = this.lunge = 0; body.jaw = null;
      return { turn: 0, speed: 0 };
    }

    const env = climate ? this.feel(h, body, climate) : null;
    const ease = !env ? 1 : env.settled ? 3 : 1.15 - .5 * env.skin * env.aversion; // at home it soon lies down
    body.raise = (body.raise || 0) + (max(0, min(1, (this.fright - .3) * 1.5)) - (body.raise || 0)) * min(1, h * 6);

    // Energy: spend it walking, gather it standing still.
    if (this.moving) { this.energy -= h * ease * (.085 + .05 * this.fright); if (this.energy < .12 && this.fright < .3) this.moving = false; }
    else { this.energy += h * (env?.settled ? .015 : .34); if (!env?.settled && this.energy > .55 + random() * 25) this.moving = true; if (this.energy > 1) { this.energy = 1; this.moving = true; } }

    const n = () => (random() - .5) * 3.46 * sqrt(h);
    this.drift += -this.drift * h * .7 + n() * 1.05;
    this.pitch += -this.pitch * h * .9 + n() * 1.3;
    if (random() < h * .15) this.whim = -this.whim;

    let speed = this.moving ? 46 + 52 * this.energy + 210 * min(1, this.fright) : 0;
    // In need, with nothing around to follow, it stops meandering and walks straight on until something changes.
    const need = env ? (1 - (this.pull || 0)) * max(this.hunger - .3, env.thirst, env.skin * env.aversion) : 0;
    this.range = (this.range || 0) + (min(1, need * 1.6) - (this.range || 0)) * min(1, h * .8);
    let turn = this.moving ? this.drift * (1 - .75 * this.range) : this.drift * .35;

    if (env) { speed *= env.pace; turn += env.turn; }
    const want = scent ? this.forage(h, body, scent) : null;
    if (env?.frozen && !this.meal && this.lunge <= 0) { body.alert = 1; body.jaw = null; body.snap = false; this.mt = 0; return { turn: 0, speed: 0 }; }
    const busy = want && want.speed !== undefined;
    if (want && !busy) {                        // the smell of food gets it going and draws it on
      turn += want.turn * (1 - .8 * min(1, this.fright)) * (1 - .8 * max(0, (env ? env.thirst : 0) - .4) / .6); // parched, it forgets food
      if (!this.moving && want.pull * this.hunger > .45 && this.energy > .3) this.moving = true;
      speed *= 1 - .45 * want.search; turn += this.drift * 1.5 * want.search; // near a meal there may be more
    }

    if (wish && !busy) { turn += wish.turn; speed *= wish.slow; }   // memory and trust only lean on it

    // Touch: bend away from what an antenna presses on, lean back towards it once lost.
    const tl = min(1, L.touch), tr = min(1, R.touch);
    const felt = tl + tr > .02;
    this.used = felt && this.moving ? min(1.3, this.used + h * (.22 + .3 * max(0, this.pitch)) * (1 - min(1, this.fright)) + h * (want?.pull || 0) * .5 + h * (env ? env.aversion * env.skin * .15 : 0)) : max(0, this.used - h * .12);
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
        const st = hard.st, under = st.fixed || (!st.pebble && this.pitch - this.fright * .6 + (want?.pull || 0) * 1.6 - (env ? env.aversion * max(0, env.here - .3) * .9 : 0) < .1); // food smells from above, light presses the head down
        body.enter(st, under ? -1 : 1);
        this.used = 0; this.press = 0; this.limit = .12 + random() * .5;
      }
    } else this.press = max(0, this.press - h * .5);

    if (busy && this.back <= 0) {
      if (hard && !want.hold && hard.st && this.press < this.limit) this.press += h * .6;
      body.alert = want.hold ? .25 : 1; body.snap = want.snap;
      body.jaw = want.hold ? .1 + .16 * abs(sin(body.time * 8)) : want.snap ? .05 : .3 + .7 * min(1, want.tense || 0);
      this.stuck = 0; this.mt = 0; this.mx = head.x; this.my = head.y;
      return { turn: max(-9, min(9, want.turn)), speed: want.speed };
    }
    body.jaw = null; body.snap = false;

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
