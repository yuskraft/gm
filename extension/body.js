'use strict';
// Body: 21 linked segments and 38 independent legs. Nothing here is an animation:
// planted feet pull the segments along, and the ground pushes back.
(() => {
const C = globalThis.__centipede ||= {};
const { sin, cos, atan2, hypot, min, max, abs, PI, exp, random, pow } = Math;
const TAU = PI * 2;
const N = C.N = 21, GAP = 17;
const LEAD = 14, DUTY = .6, STRIDE = 2 * LEAD / DUTY;
const MIN_W = .4;                               // how flat a segment can press itself
const MAX_BEND = .45;                            // radians per joint

const clamp = (v, a, b) => max(a, min(b, v));
const wrap = a => atan2(sin(a), cos(a));
// Living things never repeat exactly: a smooth random line from -1 to 1.
const chance = n => { const s = sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const waver = (t, seed) => { const i = Math.floor(t), f = t - i, a = chance(i + seed * 57), b = chance(i + 1 + seed * 57); return (a + (b - a) * f * f * (3 - 2 * f)) * 2 - 1; };
const smooth = t => t * t * (3 - 2 * t);
const girth = i => i === 0 ? 15 : (12.5 - max(0, i - 11) * .55) * (i % 2 ? 1 : .92);
const loc = (p, f, n) => ({ x: p.x + cos(p.a) * f - sin(p.a) * n, y: p.y + sin(p.a) * f + cos(p.a) * n });
Object.assign(C, { waver, clamp, wrap, smooth, girth, loc });

// Do two things lie on the same spot, like a picture and its caption?
const stacked = (a, b) => {
  const w = min(a.r, b.r) - max(a.x, b.x), h = min(a.b, b.b) - max(a.y, b.y);
  return w > 0 && h > 0 && w * h > .5 * min((a.r - a.x) * (a.b - a.y), (b.r - b.x) * (b.b - b.y));
};

const top = st => { let h = 0; for (let q = st; q; q = q.parent) h += q.h; return h; };

class Body {
  constructor(terrain, x, y, a) {
    this.t = terrain;
    this.time = 0; this.speed = 0; this.held = -1; this.hand = { x: 0, y: 0 };
    this.seg = [];
    for (let i = 0; i < N; i++) this.seg.push({
      i, x: x - cos(a) * GAP * i, y: y - sin(a) * GAP * i, ox: 0, oy: 0, vx: 0, vy: 0, a,
      z: 0, vz: 0, ground: 0, air: false, w: 1, pitch: 0, inside: false,
      rel: new Map(), near: [], touch: [], up: null, down: null,
    });
    this.legs = [];
    for (let i = 1; i < N - 1; i++) for (const side of [-1, 1]) {
      const p = this.seg[i], h = this.home(p, side, 1, 0);
      this.legs.push({ i, side, x: h.x, y: h.y, z: 0, lx: h.x, ly: h.y, swing: false, phase: (i * .13 + (side > 0 ? .5 : 0)) % 1 });
    }
    // Whiskers: antennae in front, the long last pair of legs behind.
    this.antennae = [-1, 1].map(side => ({ side, n: 12, touch: 0, edge: 0, pts: [] }));
    this.prongs = [-1, 1].map(side => ({ side, n: 10, pts: [] }));
    for (const w of this.antennae) this.whisker(w, 1, this.antennaShape(w));
    for (const w of this.prongs) this.whisker(w, 1, this.prongShape(w));
  }

  home(p, side, fold, lead) {
    const reach = (43 - abs(p.i - 9) * .9) * fold * (1 - .42 * (p.tuck || 0));   // legs are drawn in under a low roof
    return loc(p, 15 - p.i * 2.1 + lead, side * max(reach, girth(p.i) * p.w + 2));
  }

  get airborne() { return this.held >= 0 || this.seg.some(p => p.air); }

  enter(stone, way) { this.seg[0].rel.set(stone, this.sideOf(stone) || way); }

  // One body, one side: if any part is already above or below this thing, or something
  // stacked with it, the rest goes the same way. 0 means nothing has decided yet.
  sideOf(stone) {
    if (stone.fixed) return -1;
    for (const p of this.seg) for (const [q, way] of p.rel)
      if (q === stone || (!q.fixed && stacked(q, stone))) return way;
    return 0;
  }

  grab(i) { this.held = i; }
  release() { this.held = -1; for (const p of this.seg) p.air = true; }

  // ---------- one small slice of time ----------
  // will = { turn (radians/s), speed (units/s, negative backs up) }
  step(h, will, now) {
    this.time += h;
    const s = this.seg, head = s[0];
    this.speed += (will.speed - this.speed) * min(1, h * (this.snap ? 45 : this.food ? 25 : 9));

    for (const p of s) { p.ox0 = p.x; p.oy0 = p.y; p.near = this.t.near(p.x, p.y, 58); this.relate(p); this.unsnag(p, h); }
    this.stand = (this.stand ?? 1) + ((abs(this.speed) > 5 || this.alert > .8 ? 1 : 0) - (this.stand ?? 1)) * min(1, h * 3); // lies down to rest
    if (!head.air && this.held < 0) {
      // In a hurry the legs of one side gather in waves and the body snakes; walking slowly it stays nearly straight.
      const v = max(0, this.speed), sway = .04 + .12 * clamp((v - 70) / 150, 0, 1) * clamp(1.4 - abs(will.turn) * .4, 0, 1), was = this.snake || 0;
      this.beat = ((this.beat || 0) + v * h / (190 + v * .35)) % 1; this.snake = v > 6 ? sway * sin(this.beat * TAU) : was;
      head.a += will.turn * h + clamp(this.snake - was, -.03, .03);
      const neck = atan2(head.y - s[1].y, head.x - s[1].x);
      head.a = neck + clamp(wrap(head.a - neck), -.5, .5);
    }

    if (this.jab && (this.jab.t += h / .34) > 1) this.jab = null;
    this.walk(h);
    this.push(h);
    for (const p of s) { p.ox = p.x; p.oy = p.y; p.x += p.vx * h; p.y += p.vy * h; }
    for (let k = 0; k < 6; k++) this.constrain(k);
    for (const p of s) {
      let vx = (p.x - p.ox) / h, vy = (p.y - p.oy) / h; const v = hypot(vx, vy), m = this.held >= 0 ? 1600 : 520;
      if (v > m) { vx *= m / v; vy *= m / v; }
      p.vx = vx; p.vy = vy;
    }
    this.shape(h, now);
    for (const w of this.antennae) this.whisker(w, h, this.antennaShape(w));
    for (const w of this.prongs) this.whisker(w, h, this.prongShape(w));
  }

  // Which things is this segment on top of (+1) or beneath (-1), and which stop it?
  relate(p) {
    const g = girth(p.i);
    p.touch.length = 0;
    for (const [st] of p.rel) {
      const dx = max(st.x - p.x, 0, p.x - st.r), dy = max(st.y - p.y, 0, p.y - st.b);
      if (st.gone || hypot(dx, dy) > g + 6) p.rel.delete(st);
    }
    if (this.held >= 0 || p.air) { if (this.held >= 0) p.rel.clear(); return; }
    const a = this.seg[p.i - 1], b = this.seg[p.i + 1];
    for (const st of p.near) {
      if (p.rel.has(st) || C.Terrain.covered(p.rel, st)) continue;
      const cx = clamp(p.x, st.x, st.r), cy = clamp(p.y, st.y, st.b);
      let dx = p.x - cx, dy = p.y - cy, d = hypot(dx, dy);
      if (d >= g + 4) continue;                 // felt just before it is met
      const way = (a && a.rel.get(st)) || (b && b.rel.get(st));  // the body goes where its neighbours went
      if (way) { p.rel.set(st, way); continue; }
      if (p.ground > 5 && p.ground >= top(st) - 1 && this.sideOf(st) >= 0) { p.rel.set(st, 1); continue; } // same height: just step across
      if (d === 0) {
        const e = [p.x - st.x, st.r - p.x, p.y - st.y, st.b - p.y], m = min(...e);
        if (m > 9) { p.rel.set(st, this.sideOf(st) || 1); continue; } // something appeared around it
        const k = e.indexOf(m); dx = [-1, 1, 0, 0][k]; dy = [0, 0, -1, 1][k];
        p.touch.push({ st, nx: dx, ny: dy, d: -m });
      } else p.touch.push({ st, nx: dx / d, ny: dy / d, d });
    }
    const { W, H } = this.t;
    if (p.x > g && p.y > g && p.x < W - g && p.y < H - g) p.inside = true;
    if (p.inside) {
      if (p.x < g) p.touch.push({ nx: 1, ny: 0, d: p.x }); if (p.x > W - g) p.touch.push({ nx: -1, ny: 0, d: W - p.x });
      if (p.y < g) p.touch.push({ nx: 0, ny: 1, d: p.y }); if (p.y > H - g) p.touch.push({ nx: 0, ny: -1, d: H - p.y });
    }
  }

  // Pulled hard around a corner, a segment rides up over it instead of folding.
  unsnag(p, h) {
    const a = this.seg[p.i - 1], b = this.seg[p.i + 1];
    if (!a || !b) return;
    const bend = abs(wrap(atan2(a.y - p.y, a.x - p.x) - atan2(p.y - b.y, p.x - b.x)));
    const c = bend > .46 && p.touch.find(c => c.st && c.d < girth(p.i) * p.w + 1);
    p.snag = c ? (p.snag || 0) + h : 0;
    if (p.snag > .1) { p.rel.set(c.st, this.sideOf(c.st) || 1); p.snag = 0; }
  }

  // Legs only know their own foot and their neighbours' rhythm.
  walk(h) {
    const dir = this.speed < -2 ? -1 : 1, pace = abs(this.speed) / STRIDE, L = this.legs;
    for (let j = 0; j < L.length; j++) {
      const l = L[j], p = this.seg[l.i];
      if (p.air || this.held >= 0) {            // no ground: the leg gropes in the air
        const o = this.home(p, l.side, .8 + .15 * sin(this.time * 13 + l.i * .9), 13 * sin(this.time * 17 - l.i * .8 + l.side));
        const k = min(1, h * 20); l.x += (o.x - l.x) * k; l.y += (o.y - l.y) * k; l.z += (p.z - 3 - l.z) * k;
        l.hold = 0; l.swing = true; l.lx = l.x; l.ly = l.y; l.phase = DUTY + .3;
        continue;
      }
      // Front legs close around prey, or are lifted to the mouth to be cleaned.
      const grip = l.i === 1 && this.food?.prey && this.food.mark.value > .1, wash = l.i === 1 && this.groom?.leg && this.groom.side === l.side;   // only the first pair can reach that far
      l.hold = (l.hold || 0) + ((grip || wash ? 1 : 0) - (l.hold || 0)) * min(1, h * 12);
      if (grip || wash) {
        // Holding: a foot on each side of the food, pushing it to the mouth in turn. Washing: the foot is drawn through the mouth.
        const f = this.food, turn = sin(this.time * (f?.alive > 0 ? 17 : 4.2) + (l.side > 0 ? 2.2 : 0)), o = wash ? loc(this.seg[0], 22 + 3 * sin(this.time * 6), l.side * (2 + 2 * sin(this.time * 3))) : loc(this.seg[0], 26 + 2.5 * turn, l.side * (3 + 6 * f.left + max(0, turn))), k = min(1, h * 14);
        l.x += (o.x - l.x) * k; l.y += (o.y - l.y) * k; l.z += (this.seg[0].z + 8 - l.z) * k; l.swing = true; l.lx = l.x; l.ly = l.y; l.phase = DUTY + .05; continue;
      }
      const home = this.home(p, l.side, 1, 0), far = hypot(l.x - home.x, l.y - home.y);
      let rate = pace;
      const other = L[j ^ 1], ahead = L[j - 2];
      if (pace > .05) {
        rate += .5 * pace * sin(TAU * (other.phase + .5 - l.phase));
        if (ahead) rate += .9 * pace * sin(TAU * (ahead.phase + .13 - l.phase));
      }
      if (!l.swing && far > 36 && !other.swing) l.phase = DUTY; // overstretched: let go
      if (!l.swing && far > 50) l.phase = DUTY;
      if (l.phase >= DUTY) rate = max(rate, 2.2);
      l.phase += max(0, rate) * h;
      if (l.phase >= 1) {
        l.phase %= 1; l.stray = (random() - .5) * 7; // no two steps land alike
        if (l.swing) { l.swing = false; l.z = p.ground; }
      }
      if (l.phase >= DUTY) {
        if (!l.swing) { l.swing = true; l.lx = l.x; l.ly = l.y; }
        const u = clamp((l.phase - DUTY) / (1 - DUTY), 0, 1), to = this.foothold(l, p, abs(this.speed) > 6 ? LEAD * dir : 0);
        to.x += cos(p.a) * (l.stray || 0); to.y += sin(p.a) * (l.stray || 0);
        const e = smooth(min(1, u * 1.12));          // reaches out fast, then feels for the ground
        l.x = l.lx + (to.x - l.lx) * e; l.y = l.ly + (to.y - l.ly) * e; l.z = p.ground + sin(pow(u, .8) * PI) * (7 + min(6, abs(this.speed) * .035));
      } else l.z += (p.ground - l.z) * min(1, h * 12);
    }
  }

  // Reach out; if something is in the way, fold the leg until it finds room.
  foothold(l, p, lead) {
    let q;
    for (const f of [1, .84, .68, .54, .42, .32]) {
      q = this.home(p, l.side, f, lead * (.5 + f / 2));
      if (!this.t.blocked(q.x, q.y, p.rel, p.near)) {
        const m = l.i > 1 && this.legs[(l.i - 2) * 2 + (l.side > 0 ? 1 : 0)];   // step where the leg in front stood
        if (m && !m.swing && f === 1) { const d = hypot(m.x - q.x, m.y - q.y); if (d < 18) { q.x += (m.x - q.x) * .45; q.y += (m.y - q.y) * .45; } }
        return q;
      }
    }
    return q;
  }

  push(h) {
    const v = this.speed, dir = v < -2 ? -1 : 1, drag = exp(-h * 1.6);
    for (const p of this.seg) {
      if (this.held >= 0 || p.air) {
        const t = this.time, f = this.held >= 0 ? 1500 * this.struggle : 0, k = f * sin(t * 8.5 - p.i * .55);
        p.vx = p.vx * drag - sin(p.a) * k * h; p.vy = p.vy * drag + cos(p.a) * k * h;
        if (this.held >= 0 && p.i < 3) {        // it curls round to reach what holds it
          const o = this.seg[this.held], d = hypot(o.x - p.x, o.y - p.y) || 1;
          p.vx += (o.x - p.x) / d * 900 * this.struggle * h; p.vy += (o.y - p.y) / d * 900 * this.struggle * h;
        }
        continue;
      }
      let tx = cos(p.a) * v, ty = sin(p.a) * v;
      if (p.i > 0 && p.i < N - 1) {
        let ex = 0, ey = 0, n = 0;
        for (const l of [this.legs[p.i * 2 - 2], this.legs[p.i * 2 - 1]]) if (!l.swing) {
          const u = l.phase / DUTY, lead = abs(v) > 6 ? LEAD * dir * (1 - 2 * u) : 0;
          const f = loc(p, 15 - p.i * 2.1 + lead, 0), dx = l.x - f.x, dy = l.y - f.y;
          const along = clamp(dx * cos(p.a) + dy * sin(p.a), -16, 16);
          ex += cos(p.a) * along; ey += sin(p.a) * along; n++;
        }
        const k = abs(v) > 6 ? 3 : 1;
        if (n) { tx += ex / n * k; ty += ey / n * k; }
      }
      const grip = min(1, h * 20);
      // Planted feet hold sideways much harder than lengthways, so in a fast curve each part follows the one ahead.
      const ca = cos(p.a), sa = sin(p.a), dx = tx - p.vx, dy = ty - p.vy, on = (dx * ca + dy * sa) * grip, off = (dy * ca - dx * sa) * min(1, h * ((p.slip = max(0, (p.slip || 0) - h)) ? 5 : 80));   // unless it leaps aside
      p.vx += ca * on - sa * off; p.vy += sa * on + ca * off;
    }
  }

  constrain(k) {
    const s = this.seg;
    for (let i = 0; i < N - 1; i++) {
      const a = s[i], b = s[i + 1], w = (a.w + b.w) / 2, L = GAP * (1 + .42 * (1 - w)); // pressed flat = longer
      let dx = b.x - a.x, dy = b.y - a.y; const d = hypot(dx, dy) || .01, e = (d - L) / d * .5;
      dx *= e; dy *= e;
      a.x += dx; a.y += dy; b.x -= dx; b.y -= dy;
    }
    for (let i = 1; i < N - 1; i++) {
      const a = s[i - 1], b = s[i + 1], m = s[i];
      const dx = b.x - a.x, dy = b.y - a.y, d = hypot(dx, dy) || .01;
      const full = hypot(m.x - a.x, m.y - a.y) + hypot(b.x - m.x, b.y - m.y), least = full * cos(MAX_BEND / 2);
      // Straighten: stiffly beyond the joint's limit, softly within it. Equal and opposite,
      // so bending never pushes the animal anywhere.
      const c = d < least ? 0 : (this.curl || 0) * GAP * .5 / d, k = d < least ? .5 : c ? .02 + 2 * abs(this.curl) : .02;   // at rest it curls up
      const ux = ((a.x + b.x) / 2 - dy * c - m.x) * k, uy = ((a.y + b.y) / 2 + dx * c - m.y) * k;
      m.x += ux * .5; m.y += uy * .5; a.x -= ux * .25; a.y -= uy * .25; b.x -= ux * .25; b.y -= uy * .25;
    }
    for (const p of s) for (const c of p.touch) {
      const r = girth(p.i) * p.w, d = c.d + (p.x - p.ox0) * c.nx + (p.y - p.oy0) * c.ny;
      if (d < r) { const e = min(r - d, 3); p.x += c.nx * e; p.y += c.ny * e; }
    }
    if (this.held >= 0) { const p = s[this.held]; p.x += (this.hand.x - p.x) * .5; p.y += (this.hand.y - p.y) * .5; }
  }

  // Width, height and direction of every segment follow from what touches it.
  shape(h, now) {
    const s = this.seg, lines = this.t.litter(s[10].x, s[10].y, now);
    for (const p of s) {
      const g = girth(p.i), f = s[max(0, p.i - 1)], b = s[min(N - 1, p.i + 1)];
      if (p.i) p.a = atan2(f.y - b.y, f.x - b.x);
      else if (this.held >= 0 || p.air) p.a += wrap(atan2(p.y - b.y, p.x - b.x) - p.a) * min(1, h * 14);

      let left = g, right = g;                  // room on each side
      for (const c of p.touch) {
        const lat = -sin(p.a) * c.nx + cos(p.a) * c.ny, room = max(0, c.d) * abs(lat);
        if (lat > .25) left = min(left, room); else if (lat < -.25) right = min(right, room);
      }
      const low = [p, f, b].some(q => { for (const way of q.rel.values()) if (way < 0) return true; return false; }) ? 1 : 0; p.tuck = (p.tuck || 0) + (low - (p.tuck || 0)) * min(1, h * 7);
      const want = left < g && right < g ? clamp((left + right) / 2 / g - .04, MIN_W, 1) : 1 - .18 * p.tuck;
      p.w += (want - p.w) * min(1, h * (want < p.w ? 26 : 6));

      p.ground = 0;
      for (const [st, way] of p.rel) if (way > 0 && p.x > st.x - 4 && p.x < st.r + 4 && p.y > st.y - 4 && p.y < st.b + 4) p.ground += st.h;
      if (![...p.rel.values()].includes(-1)) for (const q of lines) if (p.x > q[0] && p.x < q[2] && p.y > q[1] && p.y < q[3]) { p.ground += 2; break; }
    }
    for (const p of s) {
      if (this.held >= 0) { p.z += (34 - abs(p.i - this.held) * 1.1 - p.z) * min(1, h * 10); p.vz = 0; p.air = true; }
      else if (p.air) { p.vz -= 520 * h; p.z += p.vz * h; if (p.z <= p.ground) { p.z = p.ground; p.vz = 0; p.air = false; p.vx *= .4; p.vy *= .4; } }
      else p.z += (p.ground - p.z) * min(1, h * 11);
    }
    for (const p of s) {
      const f = s[max(0, p.i - 1)], b = s[min(N - 1, p.i + 1)];
      p.pitch += (atan2(f.z - b.z, hypot(f.x - b.x, f.y - b.y) || 1) - p.pitch) * min(1, h * 14);
    }
  }

  // ---------- whiskers ----------
  antennaShape(w) {
    const p = this.seg[0], t = this.time, z = w.side, live = .35 + .65 * (this.alert ?? .5);
    const s = (24 * waver(t * 1.7, z + 3) + 13 * waver(t * 4.6, z + 8)) * live;   // each searches by itself
    const g = this.groom; w.path = null;
    if (g && !g.leg && g.side === z) {          // a loop from the brow to the mouth grows as the antenna is drawn through
      const L = 104, s = .12 + .88 * g.k, r = max(3, L * s / 6.3), n = w.n; w.lift = .3;
      w.path = Array.from({ length: n + 1 }, (_, j) => { const u = j / n; if (u < s) { const b = u / s * TAU; return loc(p, 20 + r * sin(b) * .95 + 6 * u / s, z * (7 + r * (1 - cos(b)) - 5 * u / s)); } const o = (u - s) * L; return loc(p, 26 + o * .8, z * (2 - o * .5)); });
      return [loc(p, 14, z * 6), loc(p, 42, z * 13), loc(p, 68, z * 36), loc(p, 84, z * 56)];
    }
    w.lift = clamp(.5 + .9 * waver(t * 3.4, z + 13), 0, 1) * live;                // and taps the ground
    return [loc(p, 14, z * 6), loc(p, 42, z * 13), loc(p, 68, z * (36 + s * .7)), loc(p, 84 + s * .4, z * (56 + s * 1.6))];
  }
  prongShape(w) {
    const p = this.seg[N - 1], z = w.side, up = w.up = this.raise || 0, o = 6 * waver(this.time * .8, z + 21) + up * 17 + (up > .5 ? sin(this.time * 48) * 1.6 : 0); // a warning when frightened
    const J = this.jab;
    if (J) { const e = sin(min(1, J.t) * PI), d = J.side; w.up = max(w.up, e); return [loc(p, -2, z * 5), loc(p, -24 + 8 * e, z * 25 * (1 - .5 * e) + d * 26 * e), loc(p, -58 + 52 * e, z * 28 * (1 - .6 * e) + d * 62 * e), loc(p, -92 + 100 * e, z * 12 + d * 66 * e)]; }
    return [loc(p, -2, z * 5 * p.w), loc(p, -26, z * (25 + o) * p.w), loc(p, -60, z * (30 + o) * p.w), loc(p, -92, z * (11 + o * 1.6))];
  }

  // Each point chases its place, the tip slowest, and bends away from whatever it touches.
  whisker(w, h, [a, b, c, d]) {
    const p = w.pts, base = this.antennae.includes(w) ? this.seg[0] : this.seg[N - 1];
    const near = this.t ? this.t.near(base.x, base.y, 105) : [];
    let touch = 0, edge = 0;
    for (let j = 0; j <= w.n; j++) {
      const t = j / w.n, u = 1 - t, A = u * u * u, B = 3 * u * u * t, D = 3 * u * t * t, E = t * t * t;
      const o = w.path?.[j], x = o ? o.x : A * a.x + B * b.x + D * c.x + E * d.x, y = o ? o.y : A * a.y + B * b.y + D * c.y + E * d.y;
      if (!p[j]) { p[j] = { x, y }; continue; }
      const k = h >= 1 ? 1 : min(1, h * (o ? 14 : 90 - (this.jab && w.touch === undefined ? 40 : 72) * t));
      p[j].x += (x - p[j].x) * k; p[j].y += (y - p[j].y) * k;
      if (j < 2 || base.air || this.held >= 0) continue;
      const st = this.t.blocked(p[j].x, p[j].y, base.rel, near);
      let hit = false;
      if (st) {
        const e = [p[j].x - st.x, st.r - p[j].x, p[j].y - st.y, st.b - p[j].y], m = min(...e), q = e.indexOf(m);
        if (m < 30) { if (q === 0) p[j].x = st.x; if (q === 1) p[j].x = st.r; if (q === 2) p[j].y = st.y; if (q === 3) p[j].y = st.b; }
        hit = true;
      }
      if (base.inside) {
        const X = clamp(p[j].x, 2, this.t.W - 2), Y = clamp(p[j].y, 2, this.t.H - 2);
        if (X !== p[j].x || Y !== p[j].y) { p[j].x = X; p[j].y = Y; edge += 1.6 - t; }
      }
      if (hit) touch += 1.6 - t;
      else if (j > 5 && w.touch !== undefined) { // open here, walls close on both sides: a crevice
        const { x: X, y: Y } = p[j], no = (u, v) => this.t.blocked(X + u, Y + v, base.rel, near);
        if ((no(-13, 0) && no(13, 0) && !no(-3, 0) && !no(3, 0)) || (no(0, -13) && no(0, 13) && !no(0, -3) && !no(0, 3))) w.gap = { x: X, y: Y, t: this.time };
      }
    }
    // A whisker cannot stretch.
    const len = [0, 1, 2].reduce((n, q) => n + hypot([a, b, c, d][q].x - [a, b, c, d][q + 1].x, [a, b, c, d][q].y - [a, b, c, d][q + 1].y), 0) / w.n * 1.03;
    for (let j = 1; j <= w.n; j++) {
      const dx = p[j].x - p[j - 1].x, dy = p[j].y - p[j - 1].y, q = hypot(dx, dy);
      if (q > len) { p[j].x = p[j - 1].x + dx / q * len; p[j].y = p[j - 1].y + dy / q * len; }
    }
    w.touch = touch / w.n; w.edge = edge / w.n;   // edge: where the world ends
  }
}
Body.prototype.struggle = 1;
C.Body = Body;
})();
