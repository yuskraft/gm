'use strict';
// Terrain: reads a web page as physical ground.
// Units are "world units"; one world unit is SCALE css pixels. Origin is the page's top-left corner.
(() => {
const C = globalThis.__centipede ||= {};
const SCALE = C.SCALE = 0.65;
const CELL = 120;

const PEBBLE = new Set(['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'PROGRESS', 'METER']);
const SLAB = new Set(['IMG', 'VIDEO', 'CANVAS', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'PICTURE']);
const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'TEMPLATE', 'BR', 'HEAD', 'TITLE', 'AUDIO']);

const alpha = c => {
  if (!c || c === 'transparent') return 0;
  const m = c.match(/rgba?\([^)]*?[,/]\s*([\d.]+)\s*\)$/);
  return c.startsWith('rgba') || c.includes('/') ? (m ? +m[1] : 1) : 1;
};

// Brightness 0..1 and opacity of any css colour, by letting the browser read it.
const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), shades = new Map();
const shade = c => {
  let v = shades.get(c);
  if (!v) {
    pen.clearRect(0, 0, 1, 1); pen.fillStyle = 'rgba(0,0,0,0)'; pen.fillStyle = c; pen.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
    v = { l: (.2126 * r + .7152 * g + .0722 * b) / 255, a: a / 255, c: [r, g, b].map(q => (q / 255) ** 2.2) };
    if (shades.size > 500) shades.clear();
    shades.set(c, v);
  }
  return v;
};
// A background: plain colour, gradient (the mean of its colours) or picture (taken as half dark).
const GREY = [.17, .17, .17], WHITE = [1, 1, 1], NIGHT = [.005, .005, .005];
const surface = st => {
  const c = shade(st.backgroundColor), img = st.backgroundImage;
  if (img === 'none') return c;
  if (img.includes('url(')) return { l: .45, a: 1, c: GREY };
  const parts = (img.match(/(?:rgba?|hsla?|color|oklch|oklab|lab|lch)\([^()]*\)/g) || []).map(shade).filter(p => p.a > .05);
  return parts.length ? { l: parts.reduce((n, p) => n + p.l, 0) / parts.length, a: Math.max(c.a, parts.reduce((n, p) => n + p.a, 0) / parts.length), c: [0, 1, 2].map(i => parts.reduce((n, p) => n + p.c[i], 0) / parts.length) } : c;
};

// The colour of the ground at a point, as light.
C.ground = (t, x, y) => {
  const q = [...(t.tone || WHITE)];
  for (const a of t.areas) if (x > a.x && x < a.r && y > a.y && y < a.b) for (let i = 0; i < 3; i++) q[i] = q[i] * (1 - a.a) + a.c[i] * a.a;
  return q;
};

class Terrain {
  constructor(host) {
    this.host = host;
    this.stones = []; this.texts = [];
    this.areas = []; this.ground = 1;            // patches of light and dark, bottom first
    this.known = new WeakMap();
    this.W = this.H = 0;
    this.job = null; this.dirty = true; this.lastScan = -1e9; this.lastRefresh = 0;
    this.grid = new Map(); this.fixed = [];
    this.measure();
    this.onChange = () => { this.dirty = true; };
    this.onScroll = () => { this.scrolled = true; };
    this.observer = new MutationObserver(this.onChange);
    this.observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open', 'src'] });
    addEventListener('resize', this.onChange);
    addEventListener('load', this.onChange, true);
    addEventListener('scroll', this.onScroll, { capture: true, passive: true });
  }

  destroy() {
    this.observer.disconnect();
    removeEventListener('resize', this.onChange);
    removeEventListener('load', this.onChange, true);
    removeEventListener('scroll', this.onScroll, true);
  }

  measure() {
    const d = document.documentElement, b = document.body, h = this.host;
    h.style.width = h.style.height = '0px';     // our own layer must not count as page
    const w = Math.max(d.clientWidth, d.scrollWidth), t = Math.max(d.clientHeight, d.scrollHeight, b ? b.offsetHeight : 0);
    h.style.width = w + 'px'; h.style.height = t + 'px';
    this.W = w / SCALE; this.H = t / SCALE;
  }

  // ---------- reading the page, a few milliseconds at a time ----------
  update(now) {
    if (!this.job && ((this.dirty && now - this.lastScan > 700) || now - this.lastScan > 5000)) {
      this.dirty = false; this.lastScan = now; this.measure();
      this.next = { stones: [], texts: [], areas: [] };
      this.ground = matchMedia('(prefers-color-scheme: dark)').matches && getComputedStyle(document.documentElement).colorScheme.includes('dark') ? .08 : 1;
      this.tone = this.ground < .5 ? NIGHT : WHITE;
      for (const e of [document.documentElement, document.body]) if (e) { const q = surface(getComputedStyle(e)); if (q.a > .5) { this.ground = q.l; this.tone = q.c; break; } }
      const vw = innerWidth, vh = innerHeight;
      this.job = document.body ? this.walk(document.body, '', null, null, false, vw * vh * .45, 0) : null;
    }
    if (this.job) {
      const until = performance.now() + (this.stones.length ? 2 : 40);
      let r;
      do r = this.job.next(); while (!r.done && performance.now() < until);
      if (r.done) {
        this.stones = this.next.stones; this.texts = this.next.texts; this.areas = this.next.areas;
        const alive = new Set(this.stones);
        this.stones.forEach(s => { s.gone = false; });
        if (this.old) for (const s of this.old) if (!alive.has(s)) s.gone = true;
        this.old = this.stones;
        this.job = null; this.index();
      }
    }
    if (this.scrolled) {
      this.scrolled = false;
      let moved = false;
      for (const s of this.fixed) moved = this.locate(s) || moved;
      if (moved) this.index();
    }
  }

  * walk(el, bg, parent, clip, fixed, big, depth) {
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
      if (c === this.host || SKIP.has(c.tagName.toUpperCase())) continue;
      const st = getComputedStyle(c);
      if (st.display === 'none') continue;
      yield;
      const tag = c.tagName.toUpperCase();
      const isFixed = fixed || st.position === 'fixed' || st.position === 'sticky';
      const shown = st.visibility !== 'hidden' && +st.opacity > .05;
      if (+st.opacity <= .05) continue;
      const r = c.getBoundingClientRect(), area = r.width * r.height;
      let own = parent, nextBg = bg;
      const hasBg = alpha(st.backgroundColor) > .08 || st.backgroundImage !== 'none';
      if (hasBg) nextBg = st.backgroundColor + st.backgroundImage;
      if (shown && !isFixed && (hasBg || SLAB.has(tag)) && area > 300) {
        const q = SLAB.has(tag) && !hasBg ? { l: .42, a: 1, c: GREY } : surface(st), ox = this.ox(), oy = this.oy();
        if (q.a > .08) this.next.areas.push({ x: (r.left + ox) / SCALE, y: (r.top + oy) / SCALE, r: (r.right + ox) / SCALE, b: (r.bottom + oy) / SCALE, l: q.l, a: q.a, c: q.c });
      }
      const bordered = ['Top', 'Right', 'Bottom', 'Left'].filter(s => parseFloat(st['border' + s + 'Width']) > 0 && alpha(st['border' + s + 'Color']) > .08).length >= 3;
      const pebble = PEBBLE.has(tag) || c.getAttribute('role') === 'button', slab = SLAB.has(tag);
      const solid = pebble || slab || bordered || (hasBg && nextBg !== bg) || st.boxShadow !== 'none';
      if (shown && solid && r.width >= 14 && r.height >= 10 && area < big && r.width > 0) {
        const s = this.known.get(c) || { el: c, id: Math.random() };
        this.known.set(c, s);
        s.parent = parent; s.fixed = isFixed; s.clip = clip; s.pebble = pebble || Math.min(r.width, r.height) < 34;
        s.radius = Math.min(parseFloat(st.borderTopLeftRadius) || 0, r.width / 2, r.height / 2) / SCALE;
        s.h = s.pebble ? 6 : 10;
        this.locate(s);
        const p = parent, same = p && Math.abs(p.x - s.x) + Math.abs(p.y - s.y) + Math.abs(p.r - s.r) + Math.abs(p.b - s.b) < 14;
        if (!same && s.r - s.x > 8 && s.b - s.y > 8) { this.next.stones.push(s); own = s; }
      }
      if (shown && !slab && !pebble) {
        for (let n = c.firstChild; n; n = n.nextSibling)
          if (n.nodeType === 3 && n.data.trim().length > 1) { this.next.texts.push({ el: c, stone: own, clip, fixed: isFixed }); break; }
      }
      if (slab || pebble || depth > 60) continue;
      let clipNext = clip;
      if (st.overflowX !== 'visible' || st.overflowY !== 'visible') clipNext = { el: c, up: clip };
      yield* this.walk(c, nextBg, own, clipNext, isFixed, big, depth + 1);
      if (c.shadowRoot) yield* this.walk(c.shadowRoot, nextBg, own, clipNext, isFixed, big, depth + 1);
    }
  }

  // Measures one stone; true if it moved.
  locate(s) {
    const r = s.el.getBoundingClientRect(), ox = this.ox(), oy = this.oy();
    let x = r.left, y = r.top, R = r.right, b = r.bottom;
    for (let c = s.clip; c; c = c.up) {
      const q = c.el.getBoundingClientRect();
      x = Math.max(x, q.left); y = Math.max(y, q.top); R = Math.min(R, q.right); b = Math.min(b, q.bottom);
    }
    if (R < x) R = x; if (b < y) b = y;
    x = (x + ox) / SCALE; y = (y + oy) / SCALE; R = (R + ox) / SCALE; b = (b + oy) / SCALE;
    const moved = Math.abs(x - s.x) + Math.abs(y - s.y) + Math.abs(R - s.r) + Math.abs(b - s.b) > .5 || s.x === undefined;
    s.x = x; s.y = y; s.r = R; s.b = b;
    return moved;
  }

  // Page offset of the viewport, measured from our layer so odd root styles don't matter.
  ox() { return -this.host.getBoundingClientRect().left; }
  oy() { return -this.host.getBoundingClientRect().top; }

  // Things near the creature can move (menus, carousels, late images): look again often.
  refreshNear(x, y, now) {
    if (now - this.lastRefresh < 120) return;
    this.lastRefresh = now;
    let moved = false;
    for (const s of this.near(x, y, 260)) {
      if (!s.el.isConnected) { s.gone = true; this.stones.splice(this.stones.indexOf(s), 1); moved = true; }
      else moved = this.locate(s) || moved;
    }
    if (moved) this.index();
  }

  index() {
    this.grid.clear(); this.fixed = [];
    for (const s of this.stones) {
      if (s.fixed) this.fixed.push(s);
      if (s.r - s.x < 4 || s.b - s.y < 4) continue;
      for (let i = Math.floor(s.x / CELL); i <= Math.floor(s.r / CELL); i++)
        for (let j = Math.floor(s.y / CELL); j <= Math.floor(s.b / CELL); j++) {
          const k = i * 65536 + j; let a = this.grid.get(k);
          if (!a) this.grid.set(k, a = []); a.push(s);
        }
    }
  }

  near(x, y, r) {
    const out = [], x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
      const a = this.grid.get(i * 65536 + j);
      if (a) for (const s of a) if (x + r > s.x && x - r < s.r && y + r > s.y && y - r < s.b && !out.includes(s)) out.push(s);
    }
    return out;
  }

  // Is this point inside something the segment is neither on top of nor below?
  blocked(x, y, rel, list) {
    for (const s of list) if (x > s.x && x < s.r && y > s.y && y < s.b && !rel.has(s) && !Terrain.covered(rel, s)) return s;
    return null;
  }

  // Lines of text are leaf litter: a low ripple under the feet.
  litter(x, y, now) {
    if (!this.lines || now - this.linesAt > 500) {
      this.linesAt = now; this.lines = [];
      const vx = this.ox(), vy = this.oy(), R = 330 * SCALE, cx = x * SCALE - vx, cy = y * SCALE - vy;
      const range = document.createRange();
      let budget = 60;
      for (const t of this.texts) {
        if (budget <= 0) break;
        if (!t.el.isConnected) continue;
        const b = t.el.getBoundingClientRect();
        if (b.right < cx - R || b.left > cx + R || b.bottom < cy - R || b.top > cy + R) continue;
        budget--;
        for (let n = t.el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.data.trim()) {
          range.selectNodeContents(n);
          for (const q of range.getClientRects()) {
            const trim = q.height * .22;
            this.lines.push([(q.left + vx) / SCALE, (q.top + trim + vy) / SCALE, (q.right + vx) / SCALE, (q.bottom - trim + vy) / SCALE]);
          }
        }
      }
    }
    return this.lines;
  }

  // Below a stone, everything lying on that stone is out of reach.
  static covered(rel, s) {
    for (let p = s.parent; p; p = p.parent) if (rel.get(p) === -1) return true;
    return false;
  }
}
C.Terrain = Terrain;
})();
