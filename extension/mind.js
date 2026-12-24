'use strict';
// Mind: what outlives a visit. One individual, with vague places it remembers and an opinion of your hand.
// Everything stays in this browser. Pages are stored only as scrambled numbers, never as addresses.
(() => {
const C = globalThis.__centipede ||= {};
const { min, max, abs, hypot, atan2, random, sqrt, log, cos, PI } = Math;
const DAY = 864e5, KEEP_PAGES = 60, KEEP_SPOTS = 24;
const clamp = (v, a, b) => max(a, min(b, v));
const gauss = () => sqrt(-2 * log(1 - random())) * cos(2 * PI * random());

function birth() {
  return { v: 1, born: Date.now(), salt: Math.floor(random() * 2 ** 31), lived: 0, meals: 0, trust: 0,
    bold: .8 + random() * .4,                   // no two are quite alike
    hunger: .75, water: .8, numb: 0, places: {}, last: null, seen: Date.now() };
}

class Mind {
  constructor(saved) {
    const d = this.d = saved && saved.v === 1 ? structuredClone(saved) : birth();
    // Time passed without us: it got hungrier, forgot a little, and old grudges and friendships cooled.
    const days = max(0, Date.now() - d.seen) / DAY;
    d.hunger = clamp(d.hunger + days * 2, 0, .95); d.water += (.85 - d.water) * min(1, days * 24); d.numb *= .5 ** (days * 24);
    d.trust *= .5 ** (days / 14);
    for (const k in d.places) this.fade(d.places[k], .5 ** (days / 7));
    this.fog = { x: 0, y: 0 };                  // how wrong it is about where it stands
    this.bored = 0; this.fear = 0; this.ate = 0; this.look = 0; this.heldFor = 0; this.rough = 0; this.bite = false;
    this.open();
  }

  // ---------- pages ----------
  key() {
    let h = this.d.salt | 0;
    for (const c of location.host + location.pathname) { h = Math.imul(h ^ c.charCodeAt(0), 0x5bd1e995); h ^= h >>> 15; }
    return (h >>> 0).toString(36);
  }
  open() {
    this.at = this.key(); this.href = location.href;
    const P = this.d.places; this.place = P[this.at] ||= { visits: 0, seen: 0, spots: [] };
    this.place.visits++; this.place.seen = Date.now();
    const old = Object.keys(P).sort((a, b) => P[b].seen - P[a].seen).slice(KEEP_PAGES);
    for (const k of old) delete P[k];
  }
  get familiar() { return 1 - 1 / (1 + (this.place.visits - 1) * .5); }

  fade(place, k) { for (const s of place.spots) s.k *= k; place.spots = place.spots.filter(s => s.k > .06); }

  // Remembers roughly where, not exactly. Repeated experience in one place grows into a single stronger memory.
  remember(kind, x, y, k) {
    const { W } = this.t, S = this.place.spots;
    x += this.fog.x + gauss() * 22; y += this.fog.y + gauss() * 22;
    let s = S.find(s => s.kind === kind && hypot(s.x * W - x, s.y - y) < 170);
    if (s) { const a = k / (s.k + k); s.x += (x / W - s.x) * a; s.y += (y - s.y) * a; s.k = min(1, s.k + k * (1 - s.k)); }
    else S.push(s = { kind, x: x / W, y, k: min(1, k) });
    if (S.length > KEEP_SPOTS) S.splice(S.indexOf(S.reduce((a, b) => a.k < b.k ? a : b)), 1);
  }

  // ---------- your hand ----------
  // Trust runs from -1 (enemy) to 1 (friend). It is lost faster than it is won.
  feelHand(v) { const d = this.d; d.trust = clamp(d.trust + (v > 0 ? v * (1 - max(0, d.trust)) : v), -1, 1); }
  get nerve() { const t = this.d.trust; return (t > 0 ? 1 - .7 * t : 1 - .5 * t) * (2 - this.d.bold); }

  grabbed() { this.heldFor = 0; this.rough = 0; this.bite = false; }
  // It is judged by how it was held and how it was put down.
  letGo(speed) {
    if (speed > 420) this.feelHand(-.14); else if (this.rough < .25 && this.heldFor > .8) this.feelHand(.035);
  }
  struck(k) { if ((this.sore || 0) <= 0) { this.feelHand(-.05 * k); this.sore = .8; } }

  // ---------- each moment ----------
  step(h, body, reflex, hand) {
    const d = this.d, head = body.seg[0], T = this.t = body.t;
    d.lived += h; this.sore = max(0, (this.sore || 0) - h);
    d.hunger = reflex.hunger; d.water = reflex.water; d.numb = reflex.numb; d.last = { at: this.at, x: head.x / T.W, y: head.y, a: head.a };
    if ((this.look -= h) < 0) { this.look = 2; if (location.href !== this.href) { this.href = location.href; if (this.key() !== this.at) this.open(); } this.fade(this.place, .5 ** (2 / 1800)); }

    if (body.held >= 0) {
      const v = hand ? hand.v : 0; this.heldFor += h;
      this.rough = clamp(this.rough + h * (v > 700 ? 1.6 : -.3), 0, 2);
      if (v > 700) this.feelHand(-.07 * h); else if (this.rough < .1) this.feelHand(.012 * h);
      if (d.trust < -.3 && this.heldFor > 1.1) this.bite = true;   // enough
      this.fear = reflex.fright; this.hands = null;
      return null;
    }

    // Its own sense of place drifts as it walks, and a touch of something solid sets it right again.
    const walked = hypot(head.vx, head.vy) * h, off = sqrt(walked) * .9, sure = head.touch.length ? h * 1.5 : 0;
    this.fog.x = (this.fog.x + gauss() * off) * (1 - min(1, sure)); this.fog.y = (this.fog.y + gauss() * off) * (1 - min(1, sure));

    // What just happened here is worth remembering.
    if (reflex.meals > this.ate) { this.ate = reflex.meals; d.meals++; this.remember('food', head.x, head.y, .3); if (hand && this.close < 260) this.feelHand(.02); }
    if (reflex.env?.settled && !reflex.moving) { this.nap = (this.nap || 0) + h; if (this.nap > 4) { this.nap = 0; const m = body.seg[10]; this.remember(reflex.fold > 6 ? 'roof' : 'home', m.x, m.y, .22); } }
    // A stone big enough to hide beneath is worth knowing, long before it is needed.
    this.eyed = max(0, (this.eyed || 0) - h);
    const roof = this.eyed <= 0 && head.touch.find(c => c.st && !c.st.pebble && !c.st.fixed && min(c.st.r - c.st.x, c.st.b - c.st.y) > 90)?.st;
    if (roof) { this.eyed = 12; this.remember('roof', (roof.x + roof.r) / 2, (roof.y + roof.b) / 2, .16); }
    if (reflex.fright - this.fear > .22 && d.lived > 3 && !this.byHand) this.remember('danger', head.x, head.y, min(.7, reflex.fright * .6));
    this.byHand = false; this.fear = reflex.fright;

    return this.wish(h, body, reflex, hand);
  }

  // A direction it would rather go, from memory and from how it feels about you.
  wish(h, body, reflex, hand) {
    const d = this.d, head = body.seg[0], W = this.t.W, env = reflex.env, sheltered = [...head.rel.values()].includes(-1);
    const me = { x: head.x + this.fog.x, y: head.y + this.fog.y }, to = (x, y) => C.wrap(atan2(y - me.y, x - me.x) - head.a);
    let turn = 0, slow = 1; this.goal = null; this.mood = '';

    const smell = reflex.pull || 0, thirst = env ? env.thirst : 0;
    const need = { food: max(0, reflex.hunger - .35) * 1.5 * (1 - smell), home: env && !sheltered ? max(0, env.aversion - .5) + .7 * max(0, thirst - .25) + max(0, .45 - reflex.hunger) * 1.5 : 0 };
    need.roof = reflex.homeward > .35 ? 1 + reflex.homeward : 0;
    const den = this.place.spots.reduce((a, s) => s.kind === 'roof' && s.k > (a?.k || 0) ? s : a, null);   // of all shelters it has one it likes best
    if (den) den.far = hypot(den.x * W - me.x, den.y - me.y); this.den = den;
    let best = .06, goal = null;
    for (const s of this.place.spots) {
      const dx = s.x * W - me.x, dy = s.y - me.y, q = hypot(dx, dy);
      if (s.kind === 'danger') { if (q < 260) turn -= clamp(to(s.x * W, s.y) * 2 || .5, -1.6, 1.6) * s.k * (1 - q / 260); continue; }
      const v = s.k * need[s.kind] * (s.kind === 'roof' && s !== den ? .5 : 1) / (1 + q / 1800);
      if (v > best) { best = v; goal = s; goal.q = q; }
    }
    if (goal) {
      this.goal = goal; this.mood = goal.kind === 'food' ? 'recalls food' : 'heads home';
      if (goal.q > (goal.kind === 'roof' ? 25 : 90)) turn += clamp(to(goal.x * W, goal.y) * 1.8, -1.9, 1.9) * min(1, best * 5);
      else if (goal.kind === 'food' ? smell < .3 : !sheltered) goal.k -= h * (goal.kind === 'roof' ? .03 : .16);  // nothing here any more: disappointed
      delete goal.q;
    }

    // The hand. It is noticed when it moves, or when an antenna could reach it.
    this.close = 1e9;
    if (hand && hand.inside) {
      const q = this.close = hypot(hand.x - head.x, hand.y - head.y), da = C.wrap(atan2(hand.y - head.y, hand.x - head.x) - head.a), t = d.trust;
      this.bored = clamp(this.bored + (q < 150 ? h * .09 : -h * .05) - (hand.v > 30 && hand.v < 500 ? h * .2 : 0), 0, 1);
      if (q < 380 && hand.v < 350 && q < 150 + 230 * (hand.still < 3)) {
        this.feelHand(h * .0045 * (1 - q / 420));   // a quiet hand nearby is slowly forgiven
        const like = clamp(t * 1.5 + .22 * d.bold, -1, 1) * (1 - this.bored);
        if (like > 0 && !sheltered && reflex.fright < .4) {
          turn += clamp(da * 2.2, -2.4, 2.4) * like; this.mood = q < 120 ? 'touches you' : 'curious';
          if (q < 150) slow = clamp((q - 78) / 70, 0, 1) + (1 - like) * .5;     // stops within a feeler's length
        } else if (like < -.05 && q < 300) {
          turn -= clamp((da || .3) * 2.6, -3, 3) * -like * (1 - q / 330); slow = 1.3; this.mood = 'avoids you';
          reflex.fright = max(reflex.fright, -like * .7 * (1 - q / 300));       // wary: the tail prongs go up
        }
      }
    }
    return { turn, slow: min(1.4, slow) };
  }

  save(owner) { this.d.seen = Date.now(); const d = structuredClone(this.d); d.owner = owner; for (const k in d.places) for (const s of d.places[k].spots) { delete s.far; delete s.q; s.x = +s.x.toFixed(4); s.y = Math.round(s.y); s.k = +s.k.toFixed(3); } return d; }
  get summary() {
    const days = Math.floor((Date.now() - this.d.born) / DAY), t = this.d.trust;
    return `${days < 1 ? 'Born today' : days === 1 ? '1 day old' : days + ' days old'}, ${this.d.meals} eaten, ${t < -.3 ? 'afraid of you' : t < -.05 ? 'wary of you' : t < .15 ? 'unsure of you' : t < .5 ? 'getting used to you' : 'trusts you'}`;
  }
}

// Where the mind is kept: the extension's own storage, or this page's when run without the extension.
const KEY = 'centipede', ext = () => { try { return globalThis.chrome?.runtime?.id && chrome.storage?.local; } catch { return null; } };
C.store = {
  async load() { try { return ext() ? (await chrome.storage.local.get(KEY))[KEY] : JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } },
  async save(d) { try { if (ext()) await chrome.storage.local.set({ [KEY]: d }); else localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage full or extension reloaded */ } },
  watch(f) { try { if (!ext()) return () => {}; const g = (c, area) => { if (area === 'local' && c[KEY]) f(c[KEY].newValue); }; chrome.storage.onChanged.addListener(g); return () => { try { chrome.storage.onChanged.removeListener(g); } catch {} }; } catch { return () => {}; } },
};
C.Mind = Mind;
})();
