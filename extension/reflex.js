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
    this.gut = 0; this.homeward = 0; this.seek = 0; this.awake = .7; this.drowsy = 0;   // a full belly, and the hour, send it home
    this.dirty = .4; this.groom = null; this.quarry = null; this.wound = 0; this.sting = 0; this.doing = '';
    this.morsel = null; this.felt = 0; this.tension = 0; this.lunge = 0; this.meal = null; this.meals = 0;
  }

  // Smell, touch and appetite. Returns the pull it feels, or null.
  forage(h, body, scent) {
    const head = body.seg[0], [L, R] = body.antennae;
    this.hunger = min(1, this.hunger + h / (C.prey ? 380 : 240) * (1 - .7 * min(1, this.gut)));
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
      if (this.fright > .75) { this.spit(body, scent); return null; }
      if (m.prey) return this.devour(h, body, m);
      m.left -= h / (.7 + m.mark.value * .75);
      if (m.left <= 0) {
        this.hunger = max(0, this.hunger - m.mark.value * .055); this.meals++;
        scent.swallow(m.mark); this.meal = body.food = null; this.linger = 7; this.gut = min(1.2, this.gut + m.mark.value * .035); this.dirty += m.mark.value * .04;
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

  // Lets go of whatever it holds.
  spit(body, scent) {
    const m = this.meal; if (!m) return;
    if (m.prey) C.prey?.drop(m.prey, C.loc(body.seg[0], 34, 0)); else scent.drop(m.mark);
    this.meal = body.food = null;
  }

  // Live prey: held in claws and front legs until the venom works, carried home if it is big, then eaten slowly.
  devour(h, body, m) {
    const q = m.prey, head = body.seg[0]; m.t = (m.t || 0) + h; q.gripped = m.alive;
    if (m.alive > 0) {                          // it kicks, and shakes the head that holds it
      m.alive = max(0, m.alive - h / (.8 + q.feeds * 4)); this.doing = 'holds its prey';
      if (m.t > .4 && random() < h * .05) { this.spit(body); this.linger = 3; return null; }   // now and then one tears loose
      return { turn: sin(body.time * 23) * 5 * m.alive, speed: -14 * m.alive, hold: true };
    }
    // Big prey is taken under cover first, unless it finds none.
    if (q.feeds > .4 && !m.settled) {
      m.walk = (m.walk || 0) + h; m.settled = m.walk > 45 || this.fold >= 7 || !(this.mind?.den?.far < 1100);
      this.doing = 'carries it home'; return { turn: 0, pull: 0, search: 0, carry: true };
    }
    this.doing = 'eats'; m.left -= h / q.chew;
    if (m.left <= 0) {
      this.hunger = max(0, this.hunger - q.feeds); this.gut = min(1.2, this.gut + q.feeds * 1.3); this.meals++; this.dirty += .25 + q.feeds * 2;
      C.prey?.remove(q); this.meal = body.food = null; this.linger = 2;
    }
    return { turn: sin(body.time * 1.3) * .25, speed: 0, hold: true };
  }

  // Hunting: feel small steps, stop and listen, creep closer, touch, strike.
  hunt(h, body, prey) {
    const head = body.seg[0], appetite = this.hunger - .55 * this.gut - .5 * this.homeward;
    if (this.fright > .45 || appetite < .12 || [...head.rel.values()].includes(-1) && appetite < .5) { this.quarry = null; return null; }
    const jaw = C.loc(head, 30, 0); let q = this.quarry;
    if (q && q.lunge > 0) {
      q.lunge -= h; const got = prey.bite(jaw.x, jaw.y);
      if (got) {
        const food = got.food = prey.take(got); this.meal = body.food = food; this.quarry = null; body.snap = false; this.groom = null;
        return { turn: 0, speed: 0, hold: true };
      }
      if (q.lunge <= 0) { this.quarry = null; this.linger = 4; this.deaf = 1.2; this.missed = (this.missed || 0) + 1; }
      return { turn: max(-14, min(14, C.wrap(Math.atan2(q.y - head.y, q.x - head.x) - head.a) * 12)), speed: 500, snap: true };
    }
    this.deaf = max(0, (this.deaf || 0) - h);
    const felt = this.deaf > 0 ? null : prey.under(body.antennae[0]) || prey.under(body.antennae[1]), hum = this.deaf > 0 ? null : prey.tremble(body);
    if (!q) {
      if (!felt && !(hum && hum.s > .2 - .13 * appetite)) return null;
      q = this.quarry = { listen: felt ? .12 : .5 + random() * .5, t: 0, tight: 0, x: 0, y: 0 }; q.x = head.x + cos(hum?.a ?? head.a) * 110; q.y = head.y + sin(hum?.a ?? head.a) * 110;
    }
    q.t += h;
    if (felt) { q.x = felt.x; q.y = felt.y; q.t = 0; q.sure = true; }
    else if (hum && hum.s > .06) { const d = max(50, min(230, -125 * Math.log(min(.95, hum.s)))), k = min(1, h * 5); q.x += (head.x + cos(hum.a) * d - q.x) * k; q.y += (head.y + sin(hum.a) * d - q.y) * k; q.t = max(0, q.t - h * 1.7); q.sure = false; }
    if (q.t > 3.5) { this.quarry = null; this.linger = 3; this.deaf = 3; return null; }   // it sat still too long: lost
    const d = hypot(q.x - head.x, q.y - head.y), da = C.wrap(Math.atan2(q.y - head.y, q.x - head.x) - head.a), turn = max(-4, min(4, da * 5));
    this.doing = 'hunts';
    if (q.listen > 0) { q.listen -= h; return { turn: turn * .25, speed: 0, tense: .2 }; }
    q.tight = q.sure && d < 120 && abs(da) < .5 ? q.tight + h : max(0, q.tight - h);
    if (q.tight > .22) { q.lunge = .1 + d / 520; prey.alarm(q, head.a); return { turn, speed: 430, snap: true }; }
    return { turn, speed: d < 34 && abs(da) > 1 ? -45 : q.sure ? 24 : 34 + 34 * max(0, min(1, (d - 90) / 90)), tense: q.tight * 4 };
  }

  // Cleaning: each antenna is drawn slowly through the mouth, then a few legs.
  clean(h, body) {
    const g = this.groom ||= { t: 0, part: 0, first: random() < .5 ? -1 : 1 }; g.t += h; this.doing = 'cleans itself';
    const long = g.part < 2 ? 3.6 : 1.1; if (g.t > long) { g.t = 0; if (++g.part > 5) { this.groom = body.groom = null; this.dirty = 0; return null; } }
    const side = g.part % 2 ? -g.first : g.first, k = g.t / long;
    body.groom = g.part < 2 ? { side, k } : { side, k, leg: g.part < 4 ? 2 : 4 };
    body.jaw = .16 + .14 * abs(sin(body.time * 7)); body.alert = .25; body.snap = false; this.mt = 0;
    return { turn: side * .22 * sin(k * 3.14), speed: 0 };
  }

  // Touched by your hand. Where it is touched decides what it does.
  poke(body, i, side, v) {
    const trust = this.mind?.d.trust ?? 0; if (this.sting > 0 || body.held >= 0 || trust > .35 && v < 450) return;
    this.sting = .9; const k = min(1.3, .45 + v / 900) * min(1.2, this.mind?.nerve ?? 1), p = body.seg[i]; this.poked = i < 5 ? 'head' : i < 14 ? 'middle' : 'tail';
    if (i >= 14 || this.meal || this.groom) { body.jab = { t: 0, side, k }; this.startle(this.meal ? .1 : .3 * k); }          // the tail legs stab, also while the head is busy
    else if (i < 5) { this.back = .4 + .2 * k; this.recoil = 190 * k; body.speed = -this.recoil; this.whim = side > 0 ? -1 : 1; this.gape = .8; this.startle(.3 * k); }
    else {                                      // the middle whips away
      for (let j = max(1, i - 4); j <= min(C.N - 1, i + 4); j++) { const s = body.seg[j], f = 300 * k * (1 - abs(j - i) / 5) * -side; s.slip = .16; s.vx += -sin(p.a) * f; s.vy += cos(p.a) * f; }
      this.startle(.45 * k);
    }
    this.groom = body.groom = null;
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
    const aversion = max(.08, min(1.3, .5 + .5 * thirst + .6 * this.fright - .8 * max(0, this.hunger - .35) + .45 * this.homeward));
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

    // Dark and damp all along the body is home, and so is something solid to lie against.
    const against = body.seg.reduce((n, p) => n + (p.touch.length || [...p.rel.values()].includes(-1) ? 1 : 0), 0) / C.N;
    const calm = .6 * (1 - skin) + .4 * wet + .2 * against;
    this.seek = this.homeward > .35 && against < .3 ? this.seek + h : max(0, this.seek - h * 4);   // it looks for a wall or a roof first
    const settled = calm > .72 && (!C.sky || this.homeward > .35 && (against > .3 || this.seek > 40)) && this.hunger < .75 && thirst < .6 && this.fright < .15;
    const e = this.env = { turn, here, skin, wet, thirst, aversion, settled, frozen: this.still > 0 && this.fright < .35,
      pace: (.7 + .45 * skin + .35 * thirst * (1 - wet)) * (1 - .3 * this.drowsy) + (C.sky ? .3 * this.awake : 0) };
    return e;
  }

  step(h, body, scent, climate, hand) {
    const head = body.seg[0], [L, R] = body.antennae;
    const wish = this.mind ? this.mind.step(h, body, this, hand) : null;
    this.fright *= exp(-h * .55);
    if (body.held >= 0) {
      this.energy = max(.1, this.energy - h * .06); const nerve = this.mind?.nerve ?? 1; body.struggle = (.25 + this.energy) * min(1.3, nerve * nerve); body.alert = 1; this.fright = max(this.fright, .8 * min(1, nerve));
      this.spit(body, scent); this.quarry = this.groom = body.groom = null; body.curl = 0; this.dirty = min(1.3, this.dirty + h * .3);
      if (body.held >= 14 && nerve > .6 && !body.jab && random() < h * 1.5) body.jab = { t: 0, side: random() < .5 ? -1 : 1, k: nerve };   // held by the tail, it stabs
      this.morsel = null; this.tension = this.lunge = 0; body.jaw = null;
      return { turn: 0, speed: 0 };
    }

    // The hour, where there is one: it follows the light only slowly. A full belly says the same as noon: go home.
    if (C.sky) { this.awake += (C.sky.awake - this.awake) * min(1, h * .12); this.drowsy = 1 - this.awake; }
    this.gut = max(0, this.gut - h / 170); this.sting -= h; this.doing = '';
    this.fold = body.seg.reduce((n, p) => n + ([...p.rel.values()].includes(-1) ? 1 : 0), 0);     // how much of it is under cover
    this.homeward = this.fright > .5 ? 0 : max(this.meal?.prey && this.meal.alive <= 0 ? 1 : 0, this.gut > .4 ? min(1, this.gut) : 0, this.drowsy > .5 && this.hunger < .85 ? this.drowsy : 0);

    const env = climate ? this.feel(h, body, climate) : null;
    const ease = !env ? 1 : env.settled ? 3 : 1.15 - .5 * env.skin * env.aversion; // at home it soon lies down
    body.raise = (body.raise || 0) + (max(0, min(1, (this.fright - .3) * 1.5)) - (body.raise || 0)) * min(1, h * 6);

    // Energy: spend it walking, gather it standing still.
    if (this.moving) { this.energy -= h * ease * (.085 + .05 * this.fright); if (this.energy < .12 && this.fright < .3) this.moving = false; }
    else { this.energy += h * (env?.settled ? .015 * (this.homeward > .35 ? .1 : 1) : .34); if (!env?.settled && this.energy > .55 + random() * 25) this.moving = true; if (this.energy > 1) { this.energy = 1; this.moving = true; } }

    // Home: it lies down curled, and stays.
    if (env?.settled && this.homeward > .35 && !this.meal && !this.morsel && (this.fold > 12 || this.fold === 0 || (this.lain = (this.lain || 0) + h) > 9)) { this.moving = false; this.energy = min(this.energy, .5); }
    else if (!env?.settled) this.lain = 0;
    const curl = env?.settled && !this.moving && this.fright < .1 && !this.groom ? .22 * this.whimsy : 0; if (!curl) this.whimsy = this.whim;
    body.curl = (body.curl || 0) + (curl - (body.curl || 0)) * min(1, h * (curl ? .25 : 3));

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
    let want = scent ? this.forage(h, body, scent) : null;
    if (C.prey && !this.meal && !env?.frozen) want = this.hunt(h, body, C.prey) || want;
    if (this.groom && (want?.speed !== undefined || this.fright > .2)) { this.groom = body.groom = null; this.dirty = .7; }   // interrupted
    if (want?.carry) { speed = max(speed, 78); this.moving = true; }
    if (env?.frozen && !this.meal && this.lunge <= 0) { body.alert = 1; body.jaw = null; body.snap = false; this.mt = 0; return { turn: 0, speed: 0 }; }
    const busy = want && want.speed !== undefined;
    if (this.moving) this.dirty += h / 320;
    if (this.fright <= .2 && !this.meal && !busy && this.back <= 0 && (this.groom || this.dirty > 1)) { const q = this.clean(h, body); if (q) return q; }
    if (want && !busy) {                        // the smell of food gets it going and draws it on
      turn += want.turn * (1 - .8 * min(1, this.fright)) * (1 - .8 * max(0, (env ? env.thirst : 0) - .4) / .6); // parched, it forgets food
      if (!this.moving && want.pull * this.hunger > .45 && this.energy > .3) this.moving = true;
      speed *= 1 - .45 * want.search; turn += this.drift * 1.5 * want.search; // near a meal there may be more
    }

    if (this.homeward > .35 && !this.fold) this.used = max(this.used, .75);   // looking for a home, it is drawn to what it touches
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
        const st = hard.st, under = st.fixed || (!st.pebble && this.pitch - this.fright * .6 - this.homeward * 1.5 + (want?.pull || 0) * 1.6 - (env ? env.aversion * max(0, env.here - .3) * .9 : 0) < .1); // food smells from above, light presses the head down
        body.enter(st, under ? -1 : 1); if (under && this.fright < .25) this.peep = .75;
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
    body.jaw = this.meal ? .12 : this.back > 0 && this.gape ? this.gape : null; body.snap = false;

    // At the edge of the dark it stops, feels inside with its antennae, and then squeezes in slowly.
    if (this.peep > 0) { this.peep -= h; this.mt = 0; body.alert = 1; if (this.peep > 0 && this.fright < .25 && this.back <= 0) return { turn: turn * .1, speed: 0 }; }
    if (this.fold > 0 && this.fold < 6 && this.fright < .25 && [...head.rel.values()].includes(-1)) speed = min(speed, 46);

    // Wanting to move but not moving is frustrating: back out and try elsewhere.
    this.mt += h;
    if (this.mt > .5) {
      const gone = hypot(head.x - this.mx, head.y - this.my);
      this.stuck = this.moving && this.back <= 0 && gone < 9 ? this.stuck + this.mt : max(0, this.stuck - this.mt);
      this.mx = head.x; this.my = head.y; this.mt = 0;
      if (this.stuck > 1.4) { this.back = .7 + random() * .6; this.stuck = 0; this.whim = -this.whim; this.hugT = 0; this.sour = 5; }
    }
    if (this.back > 0) { this.back -= h; speed = -(this.recoil || 60); if (this.back <= 0) this.recoil = this.gape = 0; turn = this.whim * 2.2; }

    body.alert = this.moving ? .5 + .5 * min(1, this.fright) : 1;
    return { turn: max(-4.5, min(4.5, turn)), speed };
  }
}
C.Reflex = Reflex;
})();
