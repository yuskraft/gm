'use strict';
// Drawing: skin.js paints the lit solid; here are the things laid over it, and a flat version
// for computers whose graphics card cannot be used.
// The canvas is only as big as the creature and is pinned to the page, so it scrolls with the ground.
(() => {
const C = globalThis.__centipede ||= {};
const { SCALE, N, loc, girth, clamp } = C;
const { sin, cos, min, max, abs, hypot, sqrt, PI } = Math;
const SIZE = 520;                               // css pixels
const COLOR = { plate: '#d9d1bf', flank: '#b0a58e', leg: '#988d77', legFar: '#857b67', seam: '#1b1915', groove: '#a0967f',
                skin: '#4a4236', tip: '#b8342f', eye: '#15130f' };
const LIFT = .55;                               // how far height moves things up the screen

class Artist {
  constructor(host) {
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;will-change:transform';
    this.shade = document.createElement('canvas');
    this.skin = C.Skin.make(host, SIZE);
    host.append(this.canvas);
    this.main = this.canvas.getContext('2d'); this.dark = this.shade.getContext('2d');
  }

  draw(body, dt = 1 / 60) {
    const rest = .3 + .16 * sin(body.time * 2.5), want = (body.jaw ?? rest) + (body.held >= 0 ? .45 + .3 * sin(body.time * 15) : 0);
    body.gape = body.gape === undefined ? want : body.gape + (want - body.gape) * min(1, dt * 24);
    const dpr = min(devicePixelRatio || 1, 2), px = Math.round(SIZE * dpr);
    if (this.canvas.width !== px) { for (const c of [this.canvas, this.shade]) { c.width = c.height = px; c.style.width = c.style.height = SIZE + 'px'; } }
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of body.seg) { x0 = min(x0, p.x); y0 = min(y0, p.y); x1 = max(x1, p.x); y1 = max(y1, p.y); }
    const ox = Math.round((x0 + x1) / 2 * SCALE - SIZE / 2), oy = Math.round((y0 + y1) / 2 * SCALE - SIZE / 2);
    this.canvas.style.transform = `translate(${ox}px,${oy}px)`;
    this.b = body;
    for (const g of [this.dark, this.main]) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px);
      g.setTransform(dpr * SCALE, 0, 0, dpr * SCALE, -ox * dpr, -oy * dpr);
      g.lineJoin = 'round';
    }

    if (this.skin && !this.skin.lost) {
      this.g = this.main; this.sh = null; this.skin.draw(body, ox, oy, dt);
      if (body.food) this.under(body.seg[0], () => this.morsel(body.seg[0], body.food));
      return;
    }
    this.g = this.dark; this.sh = '#000'; this.creature();
    this.g = this.main; this.sh = null;
    this.main.save(); this.main.setTransform(1, 0, 0, 1, 0, 0); this.main.globalAlpha = .34; this.main.drawImage(this.shade, 0, 0); this.main.restore();
    this.creature();
  }

  // Whatever lies on top of a segment hides it.
  under(p, f) {
    const g = this.g, st = [];
    for (const [s, way] of p.rel) if (way < 0) st.push(s);
    if (!st.length) return f();
    g.save();
    for (const s of st) {
      g.beginPath(); g.rect(p.x - 900, p.y - 900, 1800, 1800);
      g.roundRect(s.x, s.y, s.r - s.x, s.b - s.y, s.radius || 0);
      g.clip('evenodd');
    }
    f(); g.restore();
  }

  // Ground position to picture position; for the shadow, height pushes the other way.
  at(q, z) { return this.sh ? [q.x + 2 + z * .35, q.y + 3 + z * .55] : [q.x, q.y - z * LIFT]; }

  creature() {
    const s = this.b.seg;
    for (let i = N - 2; i > 0; i--) this.under(s[i], () => { this.leg(this.b.legs[i * 2 - 2]); this.leg(this.b.legs[i * 2 - 1]); });
    this.under(s[N - 1], () => this.b.prongs.forEach(w => this.prong(w)));
    this.under(s[0], () => this.b.antennae.forEach(w => this.taper(w.pts.map((q, j) => this.at(q, s[0].z + 4 + j * .3)), 3.4, .6, COLOR.leg)));
    for (let i = N - 1; i > 0; i--) this.under(s[i], () => this.plate(s[i]));
    if (this.b.food) this.under(s[0], () => this.morsel(s[0], this.b.food));
    this.under(s[0], () => { this.claws(s[0]); this.head(s[0]); });
  }

  poly(v, col) { const g = this.g; g.beginPath(); v.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = this.sh || col; g.fill(); }
  line(a, b, w, col) { const g = this.g; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineWidth = w; g.strokeStyle = this.sh || col; g.stroke(); }
  taper(pts, w0, w1, col) {
    const L = [], R = [], n = pts.length;
    pts.forEach((p, i) => {
      const a = pts[max(0, i - 1)], b = pts[min(n - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const w = (w0 + (w1 - w0) * i / (n - 1)) / 2, nx = -(b[1] - a[1]) / l * w, ny = (b[0] - a[0]) / l * w;
      L.push([p[0] + nx, p[1] + ny]); R.unshift([p[0] - nx, p[1] - ny]);
    });
    this.poly(L.concat(R), col);
  }

  // Leg parts keep their length: a foot close to the body pushes the knee out and up.
  leg(l) {
    const p = this.b.seg[l.i], hip = loc(p, 0, l.side * girth(l.i) * p.w * .7), dx = l.x - hip.x, dy = l.y - hip.y;
    const d = hypot(dx, dy), len = 41 - abs(l.i - 9) * .7, bow = sqrt(max(16, (len * len - d * d) / 4)), fx = cos(p.a), fy = sin(p.a);
    const knee = { x: hip.x + dx * .36 + fx * bow * .8, y: hip.y + dy * .36 + fy * bow * .8 };
    const ankle = { x: hip.x + dx * .7 + fx * bow * .62, y: hip.y + dy * .7 + fy * bow * .62 };
    if (l.hold > .01) for (const [j, f, n] of [[knee, 1, 24], [ankle, 16, 19]]) { const g = loc(this.b.seg[0], f, l.side * n); j.x += (g.x - j.x) * l.hold; j.y += (g.y - j.y) * l.hold; }
    const a = this.at(hip, p.z + 3), k = this.at(knee, max(p.z, l.z) + 7), n = this.at(ankle, (p.z + l.z) / 2 + 4), f = this.at(l, l.z);
    this.taper([a, k], 5, 3.7, COLOR.legFar); this.taper([k, n], 3.9, 2.5, COLOR.leg); this.taper([n, f], 2.7, .4, COLOR.leg);
  }

  prong(w) {
    const z = this.b.seg[N - 1].z + 3, b = w.pts.map(q => this.at(q, z));
    for (const i of [3, 5, 7]) {
      const p = b[i], q = b[i + 1], l = hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / l, uy = (q[1] - p[1]) / l;
      this.poly([[p[0] - ux * 3, p[1] - uy * 3], [p[0] + ux * 3, p[1] + uy * 3], [p[0] + ux * 7 + uy * w.side * 8, p[1] + uy * 7 - ux * w.side * 8]], COLOR.plate);
    }
    this.taper(b, 8, .6, COLOR.plate);
    this.taper(b.slice(-2), 1.6, .4, COLOR.tip);
  }

  // A plate is hard: it tilts, slides and skews with its joints, but only the skin between stretches.
  plate(p) {
    const s = this.b.seg, f = s[p.i - 1], b = s[min(N - 1, p.i + 1)], q = girth(p.i) * (.12 + .88 * p.w);
    const turn = (u, v) => Math.atan2(sin(u) + sin(v), cos(u) + cos(v));
    const F = { x: p.x, y: p.y, a: turn(p.a, turn(p.a, f.a)) }, B = { x: p.x, y: p.y, a: turn(p.a, turn(p.a, b.a)) };
    const tilt = Math.tan(clamp(p.pitch, -.9, .9)), c = .35 + .65 * cos(p.pitch), z = p.z + 5 - (1 - p.w) * 2;
    const at = (d, n) => { const o = d > 0 ? F : B, up = 1 + d * tilt * .012; return this.at(loc(o, d * c, n * up), z + d * tilt * .8); };
    if (!this.sh) this.taper([this.at(f, f.z + 4), this.at(p, p.z + 4)], girth(f.i) * f.w * 1.5, q * 1.5, COLOR.skin);
    const shape = [at(9, -q * .62), at(10, 0), at(9, q * .62), at(3, q), at(-12, q * 1.12), at(-7, q * .55), at(-9, 0), at(-7, -q * .55), at(-12, -q * 1.12), at(3, -q)];
    if (this.sh) return this.poly(shape);
    const g = this.g;
    g.beginPath(); shape.forEach((v, i) => i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1])); g.closePath();
    g.lineWidth = 3; g.strokeStyle = COLOR.seam; g.stroke(); g.fillStyle = COLOR.plate; g.fill();
    for (const d of [-1, 1]) {
      this.poly([at(9, d * q * .62), at(3, d * q), at(-12, d * q * 1.12), at(-7, d * q * .66)], COLOR.flank);
      this.line(at(7, d * q * .3), at(-7, d * q * .36), .8, COLOR.groove);
    }
    const light = clamp(sin(p.pitch) * sin(p.a) * -1.1, -.4, .4);           // slopes facing up the page catch light
    if (abs(light) > .03) this.poly(shape, light > 0 ? `rgba(255,250,235,${light})` : `rgba(20,16,10,${-light})`);
  }

  // The very character it picked up, turning in its claws and getting smaller.
  morsel(p, food) {
    const g = this.g;
    if (food.draw) { const q = this.at(loc(p, 27 + sin(this.b.time * 4.2) * 1.2, 0), p.z + 6); g.save(); g.lineCap = 'round'; g.translate(q[0], q[1]); g.rotate(p.a + (food.alive || 0) * .25 * sin(this.b.time * 27)); food.draw(g); g.restore(); return; }
    const q = this.at(loc(p, 31 + sin(this.b.time * 8) * 1.5, 0), p.z + 5), k = .5 + 1.1 * food.left;
    g.save(); g.translate(q[0], q[1]); g.rotate(p.a + PI / 2 + sin(this.b.time * 5) * .3); g.scale(k, k);
    g.font = food.font; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = this.sh || food.color;
    const m = g.measureText(food.ch); g.fillText(food.ch, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    g.restore();
  }

  // What it senses, drawn for us.
  senses(body, reflex, view, climate) {
    const g = this.main, h = body.seg[0];
    g.save(); g.lineWidth = 1.5;
    for (const w of climate.waves) if (!w.all) {
      const t = climate.time - w.t; g.beginPath(); g.arc(w.x, w.y, t * 1500 + 4, 0, 2 * PI); g.lineWidth = 3; g.strokeStyle = `rgba(20,99,196,${.6 * w.k * max(0, 1 - t * 2.5)})`; g.stroke();
    }
    g.lineWidth = 1.5;
    if (view === 'smell') body.antennae.forEach((w, i) => {
      const q = w.pts[w.n], r = clamp((Math.log10(reflex.nose[i] + 1e-6) + 3.2) * 5, 1.5, 22), strong = reflex.nose[i] >= reflex.nose[1 - i];
      g.beginPath(); g.arc(q.x, q.y, r, 0, 2 * PI); g.fillStyle = strong ? 'rgba(184,52,47,.55)' : 'rgba(184,52,47,.2)'; g.fill(); g.strokeStyle = '#8a211d'; g.stroke();
    });
    if (reflex.morsel) { g.beginPath(); g.arc(reflex.morsel.x, reflex.morsel.y, 14, 0, 2 * PI); g.strokeStyle = '#1463c4'; g.lineWidth = 2; g.stroke(); }
    const text = `hunger ${Math.round(reflex.hunger * 100)}  thirst ${Math.round(100 - reflex.water * 100)}  fear ${Math.round(min(1, reflex.fright) * 100)}  trust ${Math.round(reflex.mind.d.trust * 100)}${reflex.doing ? '  ' + reflex.doing : reflex.env?.settled ? '  at rest' : reflex.env?.frozen ? '  listening' : reflex.mind.mood ? '  ' + reflex.mind.mood : ''}`, x = h.x - sin(h.a) * 0, y = h.y - 62;
    g.font = '19px ui-sans-serif, system-ui, sans-serif'; const wide = g.measureText(text).width + 16;
    g.fillStyle = 'rgba(27,25,21,.88)'; g.beginPath(); g.roundRect(x - wide / 2, y - 15, wide, 28, 6); g.fill();
    g.fillStyle = '#efe8d8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y);
    g.restore();
  }

  claws(p) {
    const j = this.b.gape, z = p.z + 4, w = .05 + .95 * p.w;
    for (const d of [-1, 1]) {
      const [a, b, c, e] = [loc(p, -3, d * 12 * w), loc(p, 9, d * (29 + j * 7) * w), loc(p, 28, d * (24 + j * 11) * w), loc(p, 36, d * (1.5 + j * 13) * w)], r = [];
      for (let i = 0; i <= 14; i++) { const t = i / 14, u = 1 - t, m = k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * e[k]; r.push(this.at({ x: m('x'), y: m('y') }, z)); }
      if (!this.sh) this.taper(r, 12, 1.6, COLOR.seam);
      this.taper(r, 10, .5, COLOR.flank); this.taper(r.slice(11), 2.8, .4, COLOR.tip);
    }
  }

  head(p) {
    const w = .15 + .85 * p.w, c = cos(p.pitch), tilt = Math.tan(clamp(p.pitch, -.9, .9)), at = (f, n) => this.at(loc(p, f * c, n * w), p.z + 6 + f * tilt * .8);
    const v = [at(20, -5), at(17, 0), at(20, 5), at(11, 12.5), at(-2, 16), at(-12, 10), at(-10, 0), at(-12, -10), at(-2, -16), at(11, -12.5)];
    if (this.sh) return this.poly(v);
    const g = this.g;
    g.beginPath(); v.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath();
    g.lineWidth = 3; g.strokeStyle = COLOR.seam; g.stroke(); g.fillStyle = COLOR.plate; g.fill();
    this.line(at(13, 0), at(-8, 0), .8, COLOR.groove);
    for (const d of [-1, 1]) for (const [f, n, r] of [[11.5, 8.2, 1.35], [8.2, 11.3, 1.35], [7.4, 7.6, 1.25], [4, 10.6, 1.6]]) {
      const q = at(f, d * n);
      g.fillStyle = COLOR.eye; g.beginPath(); g.arc(q[0], q[1], r, 0, 2 * PI); g.fill();
    }
  }
}
C.Artist = Artist;
C.VIEW = SIZE;
})();
