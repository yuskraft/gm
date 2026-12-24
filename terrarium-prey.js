'use strict';
// Prey: the small lives the creature hunts. Each one minds its own business, and knows nothing but
// what shakes the ground near it. The creature is never told where they are: it feels their steps
// through its feet, and touches them with its antennae. Lengths are world units, like the creature's.
(() => {
const C = globalThis.__centipede ||= {}, { SCALE, wrap, clamp } = C;
const { sin, cos, atan2, hypot, min, max, abs, PI, exp, random } = Math;
const LIFT = .55, BOX = 96;                      // css pixels of canvas around each animal
// size: how close is touching. step: how hard it treads. feeds: how much hunger it stills.
const KINDS = {
  louse: { size: 11, pace: 24, dash: 46, step: .8, feeds: .28, chew: 9, nerve: .55, bout: [2.5, 6], rest: [1, 3.5] },
  cricket: { size: 12, pace: 34, dash: 270, step: 1.1, feeds: .5, chew: 16, nerve: .8, bout: [1, 3], rest: [2, 7], hops: true },
  mite: { size: 5, pace: 30, dash: 190, step: .35, feeds: .07, chew: 1.4, nerve: .7, bout: [.8, 2], rest: [.6, 3], hops: true },
};
const ROLL = ['louse', 'louse', 'louse', 'cricket', 'cricket', 'mite', 'mite', 'mite'];
const some = ([a, b]) => a + random() * (b - a);

// ---------- pictures, facing right, lit by the time of day ----------
const tone = (c, up = 1) => { const s = C.sky; return 'rgb(' + c.map((v, i) => Math.round(clamp(v * up * (s ? clamp(.72 * s.warm[i] + .28 * s.cool[i], .38, 1.12) : 1), 0, 255))).join(' ') + ')'; };
const limb = (g, w, c, ...p) => { g.beginPath(); g.moveTo(p[0], p[1]); if (p.length > 4) g.quadraticCurveTo(p[2], p[3], p[4], p[5]); else g.lineTo(p[2], p[3]); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
const blob = (g, x, y, a, b, c) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 2 * PI); g.fillStyle = c; g.fill(); };
const PICTURE = {
  louse(g, q) {
    const dark = tone([58, 55, 56]), mid = tone([112, 107, 104]), pale = tone([164, 157, 148]), b = q.ball || 0, L = 11 - 3.4 * b, W = 6.6 + .8 * b;
    if (b < .6) {
      for (let i = 0; i < 7; i++) for (const d of [-1, 1]) { const x = 6.5 - i * 2.2, s = sin(q.walk * 1.3 + i * 1.1 + d) * 1.5; limb(g, .8, dark, x, d * 5, x + s, d * 8.8); }
      for (const d of [-1, 1]) { limb(g, .9, dark, 9.5, d * 2, 13, d * 5, 16 + sin(q.walk * .8 + d) * 1.2, d * 4); limb(g, 1.1, dark, -10, d * 1.5, -13, d * 2.4); }
    }
    blob(g, 0, 0, L + .7, W + .7, dark); blob(g, 0, 0, L, W, mid); g.save(); g.beginPath(); g.ellipse(0, 0, L, W, 0, 0, 2 * PI); g.clip();
    blob(g, 0, -1.4, L * .92, W * .5, pale); for (let i = 0; i < 9; i++) { const x = L * (.72 - i * .2); limb(g, .75, dark, x + 1, -W, x - 1.6, 0, x + 1, W); } g.restore();
  },
  cricket(g, q) {
    const dark = tone([48, 32, 20]), mid = tone([112, 74, 40]), pale = tone([170, 122, 72]), air = min(1, (q.z || 0) / 8);
    for (const d of [-1, 1]) {
      for (const [x, y] of [[5, 7], [1.5, 8]]) limb(g, .9, dark, x, d * 2.5, x + 2, d * (y - 2), x + 1 + sin(q.walk + x * d) * 1.6, d * y);
      const kx = -9 + air * 1, fx = -4 - air * 14; limb(g, 2.6, mid, -1, d * 3, kx, d * 8.2); limb(g, 1.1, dark, kx, d * 8.2, fx, d * (9.5 - air * 3));   // the jumping legs
      limb(g, .5, dark, 10.5, d * 1.4, 17, d * 5, 25, d * (5 + 3 * sin(q.walk * .25 + q.seed * 9 + d)));
      limb(g, .6, dark, -10, d * 1.2, -16, d * 3.4);
    }
    blob(g, -1.5, 0, 9.8, 4.4, dark); blob(g, -1.8, 0, 9, 3.7, mid); blob(g, -2.5, -.9, 6.8, 1.6, pale); for (let i = 0; i < 4; i++) limb(g, .5, dark, -3 - i * 1.7, -3.2, -3 - i * 1.7, 3.2);
    blob(g, 5.4, 0, 3, 4.2, dark); blob(g, 5.3, -.4, 2.3, 3.4, mid); blob(g, 9, 0, 2.8, 3.4, dark); blob(g, 8.8, -.6, 1.7, 1.8, mid);
  },
  mite(g, q) {
    const dark = tone([66, 58, 74]), pale = tone([150, 140, 160]);
    for (const d of [-1, 1]) { limb(g, .5, dark, 3, d * .8, 7, d * (2.4 + sin(q.walk + d))); for (const x of [1.8, .3, -1.2]) limb(g, .45, dark, x, d * 1.4, x + sin(q.walk + x) * .8, d * 3.3); }
    blob(g, -.6, 0, 4.6, 2.1, dark); blob(g, -.8, -.5, 3.2, .9, pale); blob(g, 3.4, 0, 1.7, 1.6, dark);
  },
};

class Prey {
  // solid(x, y, margin): is there a stone here? open(x, y): 1 on bare ground, 0 in the thick of the grass
  constructor(terrain, solid, open) {
    this.t = terrain; this.solid = solid; this.open = open; this.all = []; this.next = 4; this.caught = 0;
    this.host = document.createElement('div'); this.host.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2147483646'; this.root = this.host.attachShadow({ mode: 'closed' });
    for (let i = 0; i < 5; i++) this.add(false);
  }

  // A newcomer walks in from under the glass wall, or is there from the start.
  add(enter = true, kind = ROLL[random() * ROLL.length | 0]) {
    const { W, H } = this.t, c = document.createElement('canvas'), k = min(devicePixelRatio || 1, 2); let x, y, n = 0;
    do {
      x = 40 + random() * (W - 80); y = 40 + random() * (H - 80);
      if (enter) { const e = random() * 4 | 0; if (e < 2) x = e ? W + 14 : -14; else y = e > 2 ? H + 14 : -14; }
    } while (n++ < 60 && (this.solid(x, y, 14) || this.open(x, y) < .5));
    c.width = c.height = BOX * k; c.style.cssText = `position:absolute;left:0;top:0;width:${BOX}px;height:${BOX}px`; this.root.append(c);
    const q = { kind, ...KINDS[kind], x, y, a: enter ? atan2(H / 2 - y, W / 2 - x) : random() * 6.3, z: 0, vz: 0, v: 0, want: 0, left: 1, going: true, fear: 0, flee: 0, ball: 0, curled: 0, walk: random() * 9, seed: random(), veer: 0, canvas: c, k };
    this.all.push(q); return q;
  }
  remove(q) { q.canvas.remove(); this.all = this.all.filter(o => o !== q); }

  scare(q, a, k = 1) {
    if (q.flee > 0 || q.curled > 0) return;
    if (q.kind === 'louse' && random() < .45) { q.curled = 2.5 + random() * 3; q.going = false; q.left = .6; return; } // rolls up, and hopes
    q.flee = q.hops ? .3 : 1 + random() * k; q.a = a + (random() - .5) * 1.1; q.going = true; q.left = 1.2 + random() * 2; if (q.hops && q.z <= 0) q.vz = q.kind === 'mite' ? 70 : 95;
  }

  step(h, body, mouse) {
    const { W, H } = this.t, dark = C.sky ? C.sky.awake : .6;
    if ((this.next -= h) < 0) { this.next = 5 + random() * 9; if (this.all.length < 3 + Math.round(4 * dark)) this.add(); }   // more of them are about at night
    for (const q of this.all) {
      if (q.held) continue;
      // What it notices: heavy steps close by, or being touched.
      let near = 1e9, from = null; for (const p of body.seg) { const d = hypot(p.x - q.x, p.y - q.y); if (d < near) { near = d; from = p; } }
      if (body.held < 0 && near < 150) { const hurry = abs(body.speed) / 90; q.fear += h * (hurry * hurry * exp(-near / 60) * 3.2 * q.nerve + (near < 17 + q.size * .5 ? 1.6 : 0)); }
      if (mouse?.inside) { const d = hypot(mouse.x - q.x, mouse.y - q.y), v = hypot(mouse.vx, mouse.vy); if (d < 55 && v > 60) { q.fear += h * 5; if (q.fear > .5) from = mouse; } }
      q.fear = max(0, q.fear - h * .35);
      if (q.fear > .5) { q.fear = .15; this.scare(q, atan2(q.y - from.y, q.x - from.x)); }

      q.curled = max(0, q.curled - h); q.ball += ((q.curled > 0 ? 1 : 0) - q.ball) * min(1, h * 9); q.flee = max(0, q.flee - h);
      if ((q.left -= h) < 0) { q.going = !q.going; q.left = some(q.going ? q.bout : q.rest); }
      q.veer += -q.veer * h * 1.2 + (random() - .5) * 7 * Math.sqrt(h);
      let turn = q.flee > 0 ? 0 : q.veer;
      // Whiskers of its own: it turns away from stones, from walls, and from the thick of the grass.
      if (q.z <= 0 && q.going) {
        const look = (da, d) => { const x = q.x + cos(q.a + da) * d, y = q.y + sin(q.a + da) * d; return this.solid(x, y, 6) || x < 22 || y < 22 || x > W - 22 || y > H - 22 ? 1 : (1 - this.open(x, y)) * .3; };
        const l = look(-.7, 24), r = look(.7, 24); turn += (l - r) * 6 + (l > .9 && r > .9 ? 7 * (q.seed > .5 ? 1 : -1) : 0);
      }
      q.a += clamp(turn, -8, 8) * h;
      q.v += ((q.curled > 0 || !q.going && q.flee <= 0 ? 0 : q.flee > 0 ? q.dash : q.pace) - q.v) * min(1, h * (q.flee > 0 ? 30 : 7));
      const x = q.x + cos(q.a) * q.v * h, y = q.y + sin(q.a) * q.v * h, walled = x < 12 && x < q.x || y < 12 && y < q.y || x > W - 12 && x > q.x || y > H - 12 && y > q.y;
      if (walled || this.solid(x, y, 2) && !this.solid(q.x, q.y, 2)) q.a += (q.seed > .5 ? 1 : -1) * 9 * h; else { q.x = x; q.y = y; }
      q.walk += q.v * h * .42 + h * .4;
      if (q.vz || q.z > 0) { q.vz -= 620 * h; q.z = max(0, q.z + q.vz * h); if (q.z === 0) { q.vz = 0; q.v *= .3; } }
    }
  }

  // The faint tremble of small feet. Nothing that sits still can be felt, and the direction is only a guess.
  tremble(body) {
    const p = body.seg[0]; let best = null;
    for (const q of this.all) {
      if (q.held || q.v < 4 || q.z > 0) continue;
      const d = hypot(q.x - p.x, q.y - p.y), s = q.step * min(1, q.v / 26) * exp(-d / 125);
      if (!best || s > best.s) best = { s, q, d };
    }
    return best && { s: best.s, a: atan2(best.q.y - p.y, best.q.x - p.x) + (random() - .5) * min(1.2, best.d / 160) };
  }
  // What an antenna is lying on.
  under(w) { for (const q of this.all) if (!q.held && q.z < 7) for (let j = 3; j <= w.n; j++) if (hypot(w.pts[j].x - q.x, w.pts[j].y - q.y) < q.size + 3) return q; return null; }
  // The rush of a strike: some feel it coming, and are gone.
  alarm(p, a) { for (const q of this.all) if (!q.held && hypot(q.x - p.x, q.y - p.y) < 40 && random() < q.nerve * .75) this.scare(q, a); }
  // What the jaws close on.
  bite(x, y) { return this.all.find(q => !q.held && q.z < 9 && hypot(q.x - x, q.y - y) < q.size + 9) || null; }

  take(q) {
    q.held = true; q.canvas.style.display = 'none'; q.ball *= .5; this.caught++;
    return { prey: q, mark: { value: q.feeds }, left: 1, alive: 1, draw: g => { g.rotate(1.35); g.translate(0, 0); q.walk += .35 * q.gripped; const k = .35 + .65 * q.food.left; g.scale(k, k); PICTURE[q.kind](g, q); } };
  }
  // It got away, hurt or not.
  drop(q, p) { q.held = false; q.canvas.style.display = ''; q.x = p.x; q.y = p.y; if (q.food.alive > .2) this.scare(q, p.a + (random() - .5)); else this.remove(q); }

  draw() {
    for (const q of this.all) if (!q.held) {
      const g = q.canvas.getContext('2d'), k = q.k, up = q.z * LIFT * SCALE; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, BOX * k, BOX * k);
      q.canvas.style.transform = `translate(${q.x * SCALE - BOX / 2}px,${q.y * SCALE - BOX / 2}px)`; g.lineCap = 'round';
      const s = q.size * SCALE, pale = C.sky ? .34 * C.sky.shade : .34;
      g.setTransform(k, 0, 0, k, (BOX / 2 + 1.5 + q.z * .3) * k, (BOX / 2 + 2 + q.z * .35) * k); g.rotate(q.a); g.globalAlpha = pale / (1 + q.z * .05); blob(g, 0, 0, s * 1.05, s * .62, '#0d1208'); g.globalAlpha = 1;
      g.setTransform(k * SCALE, 0, 0, k * SCALE, BOX / 2 * k, (BOX / 2 - up) * k); g.rotate(q.a); PICTURE[q.kind](g, q);
    }
  }
}
C.Prey = Prey;
})();
