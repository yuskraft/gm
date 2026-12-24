'use strict';
// Scent: every punctuation mark gives off smell that spreads, mixes and fades.
// The creature is never told where a mark is. It can only smell the air at its antennae.
(() => {
const C = globalThis.__centipede ||= {};
const { SCALE } = C;
const { min, max, floor, hypot, log10, random } = Math;
const CELL = 20 / SCALE, SIZE = 72;             // a 1440px square of air that travels with the creature
const RATE = 15, SPREAD = .2, FADE = .0125;     // spreads about four cells before it thins out

// How strongly each mark smells; also how long it takes to eat.
const SMELL = {};
const smell = (chars, v) => { for (const c of chars) SMELL[c] = v; };
smell('.。', .6); smell(',،、，', 1); smell('"“”„«»()[]‘’\'', 1.1); smell(';:؛；：', 1.9); smell('…', 2.2); smell('!?¡¿؟！？', 3.2);
const MARK = /[.。,،、，"“”„«»()[\]‘’';:؛；：…!?¡¿؟！？]/g;

class Scent {
  constructor(terrain) {
    this.t = terrain;
    this.air = new Float32Array(SIZE * SIZE); this.next = new Float32Array(SIZE * SIZE);
    this.gx = this.gy = NaN; this.clock = 0;
    this.marks = []; this.cache = new WeakMap(); this.job = null; this.last = -1e9;
    this.eaten = new Set(); this.roots = new Set();
    this.sheet = null; this.words = []; this.lines = [];   // words: where text lies, and how densely
    if (globalThis.Highlight && CSS.highlights) {
      this.gone = new Highlight(); this.bitten = new Highlight();
      CSS.highlights.set('centipede-eaten', this.gone); CSS.highlights.set('centipede-bitten', this.bitten);
      this.sheet = new CSSStyleSheet();
      this.sheet.replaceSync('::highlight(centipede-eaten){color:transparent;-webkit-text-fill-color:transparent;text-shadow:none}' +
        '::highlight(centipede-bitten){color:color-mix(in srgb,currentColor 35%,transparent)}');
    }
  }

  destroy() {
    if (!this.sheet) return;
    CSS.highlights.delete('centipede-eaten'); CSS.highlights.delete('centipede-bitten');
    for (const r of this.roots) r.adoptedStyleSheets = [...r.adoptedStyleSheets].filter(s => s !== this.sheet);
  }

  // ---------- finding the marks, a little each frame ----------
  update(now, x, y) {
    if (!this.job && now - this.last > 900) { this.last = now; this.found = []; this.lines = []; this.job = this.search(x, y); }
    if (!this.job) return;
    const until = performance.now() + (this.marks.length ? 2 : 25);
    let r;
    do r = this.job.next(); while (!r.done && performance.now() < until);
    if (r.done) { this.marks = this.found; this.words = this.lines; this.job = null; }
  }

  * search(x, y) {
    const reach = SIZE / 2 * CELL, t = this.t;
    for (const T of t.texts) {
      yield;
      if (T.fixed || !T.el.isConnected || T.el.isContentEditable) continue;
      const b = T.el.getBoundingClientRect(), ox = t.ox(), oy = t.oy();
      if (!b.width || (b.right + ox) / SCALE < x - reach || (b.left + ox) / SCALE > x + reach || (b.bottom + oy) / SCALE < y - reach || (b.top + oy) / SCALE > y + reach) continue;
      let chars = 0;
      for (let n = T.el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3) chars += n.data.trim().length;
      this.lines.push({ x: (b.left + ox) / SCALE, y: (b.top + oy) / SCALE, r: (b.right + ox) / SCALE, b: (b.bottom + oy) / SCALE, d: min(1, chars * 190 / (b.width * b.height + 1)) });
      for (let n = T.el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType !== 3) continue;
        let c = this.cache.get(n);
        if (!c || c.data !== n.data || Math.abs(c.w - b.width) > .5 || Math.abs(c.h - b.height) > .5) {
          const old = c && c.data === n.data ? new Map(c.items.map(m => [m.at, m])) : null;
          if (c && !old) for (const m of c.items) if (m.eaten) this.regrow(m);
          c = { data: n.data, w: b.width, h: b.height, items: [] };
          const range = document.createRange();
          for (const hit of n.data.matchAll(MARK)) {
            range.setStart(n, hit.index); range.setEnd(n, hit.index + 1);
            const q = range.getClientRects()[0];
            if (!q || q.width < .5) continue;
            const m = old?.get(hit.index) || { node: n, at: hit.index, ch: hit[0], value: SMELL[hit[0]], eaten: 0 };
            m.dx = q.left + q.width / 2 - b.left; m.size = q.height;
            m.dy = q.top + q.height * ('.,;:…。،、，'.includes(hit[0]) ? .72 : '"“”‘’\''.includes(hit[0]) ? .36 : .52) - b.top;
            c.items.push(m);
            if (c.items.length % 20 === 0) yield;
          }
          this.cache.set(n, c);
        }
        for (const m of c.items) {
          const px = b.left + m.dx, py = b.top + m.dy;
          let hidden = false;
          for (let q = T.clip; q && !hidden; q = q.up) { const r = q.el.getBoundingClientRect(); hidden = px < r.left || px > r.right || py < r.top || py > r.bottom; }
          if (hidden) continue;
          m.x = (px + ox) / SCALE; m.y = (py + oy) / SCALE; m.el = T.el; m.stone = T.stone;
          this.found.push(m);
        }
      }
    }
  }

  // ---------- the air ----------
  step(h, x, y) {
    const cx = floor(x / CELL) - SIZE / 2, cy = floor(y / CELL) - SIZE / 2;
    if (!(Math.abs(cx - this.gx) < 10 && Math.abs(cy - this.gy) < 10)) this.move(cx, cy);
    this.clock += h;
    if (this.clock < 1 / RATE) return;
    this.clock = min(this.clock - 1 / RATE, 1 / RATE);
    if (this.fresh > 0 && this.marks.length) { for (let i = 0; i < 90; i++) this.diffuse(); this.fresh = 0; } // air that was here before we came
    this.diffuse();
    for (const m of this.eaten) if (performance.now() > m.eaten && !m.held) this.regrow(m);
  }

  move(gx, gy) {
    const a = this.air, b = this.next.fill(0), dx = gx - this.gx, dy = gy - this.gy;
    if (Math.abs(dx) < SIZE && Math.abs(dy) < SIZE)
      for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
        const u = i + dx, v = j + dy;
        if (u >= 0 && v >= 0 && u < SIZE && v < SIZE) b[j * SIZE + i] = a[v * SIZE + u];
      }
    this.air = b; this.next = a; this.gx = gx; this.gy = gy; this.fresh = 1;
  }

  diffuse() {
    const a = this.air, b = this.next, n = SIZE;
    for (const m of this.marks) if (!m.eaten) {
      const i = floor(m.x / CELL) - this.gx, j = floor(m.y / CELL) - this.gy;
      if (i > 0 && j > 0 && i < n - 1 && j < n - 1) a[j * n + i] += m.value * .1;
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, c = a[k];
      const l = i ? a[k - 1] : c, r = i < n - 1 ? a[k + 1] : c, u = j ? a[k - n] : c, d = j < n - 1 ? a[k + n] : c;
      b[k] = (c + SPREAD * (l + r + u + d - 4 * c)) * (1 - FADE);
    }
    this.air = b; this.next = a;
  }

  // Smell at one point, between cells.
  at(x, y) {
    return Scent.sample(this.air, x / CELL - this.gx - .5, y / CELL - this.gy - .5, 0);
  }
  static sample(a, u, v, none) {
    const i = floor(u), j = floor(v), f = u - i, g = v - j, n = SIZE, k = j * n + i;
    if (!(i >= 0 && j >= 0 && i < n - 1 && j < n - 1)) return none;
    return (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + n] * (1 - f) + a[k + n + 1] * f) * g;
  }

  // A fast hand tears the scent apart.
  stir(x, y, k) {
    const ci = floor(x / CELL) - this.gx, cj = floor(y / CELL) - this.gy, n = SIZE;
    for (let j = max(0, cj - 3); j <= min(n - 1, cj + 3); j++) for (let i = max(0, ci - 3); i <= min(n - 1, ci + 3); i++) this.air[j * n + i] *= 1 - k * random();
  }

  // ---------- eating ----------
  // Only something on the same ground can be touched: not a mark on a card it stands beside or beneath.
  reachable(m, rel) {
    for (let s = m.stone; s; s = s.parent) if (rel.get(s) !== 1) return false;
    for (const way of rel.values()) if (way < 0) return false;
    return true;
  }

  near(x, y, r, rel) { return this.marks.filter(m => !m.eaten && hypot(m.x - x, m.y - y) < r && this.reachable(m, rel)); }

  range(m) {
    if (!m.node.isConnected || m.node.data[m.at] !== m.ch) return null;
    const r = document.createRange(); r.setStart(m.node, m.at); r.setEnd(m.node, m.at + 1); return r;
  }

  take(m) {
    const r = this.range(m); if (!r) return null;
    const root = m.node.getRootNode();
    if (this.sheet && !this.roots.has(root) && root.adoptedStyleSheets) { root.adoptedStyleSheets = [...root.adoptedStyleSheets, this.sheet]; this.roots.add(root); }
    const st = getComputedStyle(m.el);
    m.held = true; m.eaten = Infinity; m.mark = r;
    this.gone?.add(r); this.eaten.add(m);
    return { mark: m, ch: m.ch, font: `${st.fontStyle} ${st.fontWeight} ${parseFloat(st.fontSize) / SCALE}px ${st.fontFamily}`, color: st.color, left: 1 };
  }
  swallow(m) { m.held = false; m.eaten = performance.now() + (70 + random() * 80) * 1000; }
  // Dropped half eaten: it lies there, pale, still edible.
  drop(m) { this.regrow(m); if (m.mark) { this.bitten?.add(m.mark); m.pale = m.mark; } }
  regrow(m) {
    m.held = false; m.eaten = 0; this.eaten.delete(m);
    if (m.mark) this.gone?.delete(m.mark);
    if (m.pale) { this.bitten?.delete(m.pale); m.pale = null; }
  }

  // ---------- the picture of it ----------
  // view: smell, light, damp or memory
  paint(canvas, view, climate, mind) {
    if (canvas.width !== SIZE) { canvas.width = canvas.height = SIZE; canvas.style.width = canvas.style.height = SIZE * 20 + 'px'; }
    canvas.style.transform = `translate(${this.gx * 20}px,${this.gy * 20}px)`;
    if (view === 'memory') {                    // blurred, because that is how it remembers
      const g = canvas.getContext('2d'), tone = { food: '214,130,20', home: '30,140,110', roof: '30,90,140', danger: '190,40,40' }; g.clearRect(0, 0, SIZE, SIZE);
      for (const s of mind.place.spots) {
        const x = s.x * this.t.W / CELL - this.gx, y = s.y / CELL - this.gy, f = g.createRadialGradient(x, y, 0, x, y, 6);
        f.addColorStop(0, `rgba(${tone[s.kind]},${.2 + .6 * s.k})`); f.addColorStop(1, `rgba(${tone[s.kind]},0)`);
        g.fillStyle = f; g.fillRect(x - 6, y - 6, 12, 12);
      }
      return;
    }
    const g = canvas.getContext('2d'), img = g.createImageData(SIZE, SIZE), d = img.data;
    for (let k = 0; k < this.air.length; k++) {
      const e = min(1, min(k % SIZE, SIZE - 1 - k % SIZE, floor(k / SIZE), SIZE - 1 - floor(k / SIZE)) / 9);  // no hard border
      if (view === 'light' || view === 'damp') {
        const v = (view === 'light' ? climate.bright : climate.wet)[k];
        d.set(view === 'light' ? [24, 18, 70, (1 - v) * 210 * e] : [30, 110, 190, max(0, v - .12) * 300 * e], k * 4); continue; // dark is violet, damp is blue
      }
      const v = max(0, min(1, (log10(this.air[k] + 1e-6) + 2.6) / 3)); // faint to strong, on the scale it smells
      d[k * 4] = 235 - 50 * v; d[k * 4 + 1] = 150 - 120 * v; d[k * 4 + 2] = 40; d[k * 4 + 3] = v * v * 150 * e;
    }
    g.putImageData(img, 0, 0);
  }
}
C.Scent = Scent;
})();
