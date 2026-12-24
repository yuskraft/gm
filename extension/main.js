'use strict';
// Puts the creature on the page, keeps time, and lets the cursor act as a hand.
(() => {
const C = globalThis.__centipede ||= {};
const { SCALE, N } = C;
const STEP = 1 / 120;

// saved: the mind of an earlier visit; without it a new animal is born. here: put it back where it was.
function release(saved, { keep = false, here = false } = {}) {
  if (C.live) return C.live;
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:absolute;left:0;top:0;width:0;height:0;overflow:hidden;pointer-events:none;z-index:2147483647;contain:strict;';
  const root = host.attachShadow({ mode: 'closed' });
  const pad = document.createElement('div');    // the only part that can be clicked; it sits under the cursor on the body
  pad.style.cssText = 'position:absolute;left:-20px;top:-20px;width:40px;height:40px;pointer-events:auto;touch-action:none;cursor:grab;display:none;';
  document.documentElement.append(host);

  const terrain = new C.Terrain(host), artist = new C.Artist(root), reflex = new C.Reflex(), scent = new C.Scent(terrain), climate = new C.Climate(terrain, scent);
  const map = document.createElement('canvas'); // the scent, made visible on request
  map.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;display:none;';
  root.prepend(map);
  root.append(pad);

  const side = Math.random() < .5 ? 1 : -1;
  const x = side > 0 ? (terrain.ox() - 30) / SCALE : (terrain.ox() + document.documentElement.clientWidth + 30) / SCALE;
  const y = (terrain.oy() + innerHeight * (.35 + Math.random() * .3)) / SCALE;
  const body = new C.Body(terrain, x, y, side > 0 ? 0 : Math.PI);
  const mind = reflex.mind = new C.Mind(saved), token = Math.random().toString(36).slice(2);
  reflex.hunger = mind.d.hunger; reflex.water = mind.d.water; reflex.numb = mind.d.numb;
  reflex.startle(.3 * (1 - mind.familiar));     // calmer where it has been before
  const was = saved?.last;
  if (here && was && was.at === mind.at && Date.now() - saved.seen < 18e5) {
    const n = new C.Body(terrain, was.x * terrain.W, Math.min(was.y, terrain.H - 40), was.a);
    for (const p of n.seg) p.inside = p.x > 15 && p.y > 15 && p.x < terrain.W - 15 && p.y < terrain.H - 15;
    Object.assign(body, n);
  }
  const save = () => { if (keep && !dead) C.store.save(mind.save(token)); };
  const unwatch = keep ? C.store.watch(d => { if (!d || d.owner !== token) live.remove(false); }) : () => {}; // it is somewhere else now
  const timer = setInterval(save, 4000);
  const hide = () => { if (document.visibilityState === 'hidden') save(); };
  const back = async e => { if (e.persisted && keep && (await C.store.load())?.owner !== token) live?.remove(false); };
  document.addEventListener('visibilitychange', hide); addEventListener('pagehide', save); addEventListener('pageshow', back);

  const mouse = { cx: -1e4, cy: -1e4, x: 0, y: 0, vx: 0, vy: 0, at: 0, inside: false };
  let last = performance.now(), left = 0, frame = 0, dead = false;

  const page = () => { mouse.x = (mouse.cx + terrain.ox()) / SCALE; mouse.y = (mouse.cy + terrain.oy()) / SCALE; };
  const move = e => {
    const x0 = mouse.x, y0 = mouse.y, dt = Math.max(.008, (e.timeStamp - mouse.at) / 1000);
    mouse.cx = e.clientX; mouse.cy = e.clientY; page();
    if (mouse.inside && dt < .1) { mouse.vx = (mouse.x - x0) / dt; mouse.vy = (mouse.y - y0) / dt; }
    mouse.at = e.timeStamp; mouse.inside = true;
  };
  const leave = () => { mouse.inside = false; mouse.cx = mouse.cy = -1e4; page(); };
  const closest = () => {
    let best = -1, d = 24;
    for (const p of body.seg) {
      if ([...p.rel.values()].includes(-1)) continue;       // cannot reach what is under something
      const q = Math.hypot(p.x - mouse.x, p.y - p.z * .55 - mouse.y);
      if (q < d) { d = q; best = p.i; }
    }
    return best;
  };

  addEventListener('pointermove', move, { capture: true, passive: true });
  document.addEventListener('mouseleave', leave);
  pad.addEventListener('pointerdown', e => {
    if (e.button) return;
    const i = closest(); if (i < 0) return;
    e.preventDefault(); e.stopPropagation();
    pad.setPointerCapture(e.pointerId); pad.style.cursor = 'grabbing';
    body.grab(i); mind.grabbed(); reflex.startle(.9); reflex.energy = 1;
  });
  const drop = () => {
    if (body.held < 0) return;
    const p = body.seg[body.held], v = Math.hypot(p.vx, p.vy);
    body.release(); pad.style.cursor = 'grab'; mind.letGo(v); mind.byHand = true; reflex.startle(v > 420 ? .8 : .35);
  };
  pad.addEventListener('pointerup', drop); pad.addEventListener('pointercancel', drop); pad.addEventListener('lostpointercapture', drop);

  function advance(dt, now) {
    page();
    body.hand.x = mouse.x; body.hand.y = mouse.y + 34 * .55;
    if (mouse.inside) { const v = Math.hypot(mouse.vx, mouse.vy); if (v > 700) scent.stir(mouse.x, mouse.y, Math.min(.5, v / 6000)); }
    // A moving hand drags what it brushes against.
    if (body.held < 0 && mouse.inside) {
      const v = Math.hypot(mouse.vx, mouse.vy);
      if (v > 60) {                             // where it is touched matters
        let near = 22, at = null; for (const p of body.seg) { const d = Math.hypot(p.x - mouse.x, p.y - mouse.y); if (d < near && !p.air && ![...p.rel.values()].includes(-1)) { near = d; at = p; } }
        if (at) reflex.poke(body, at.i, -Math.sin(at.a) * (mouse.x - at.x) + Math.cos(at.a) * (mouse.y - at.y) > 0 ? 1 : -1, v);
      }
      if (v > 120) for (const p of body.seg) {
        const d = Math.hypot(p.x - mouse.x, p.y - mouse.y);
        if (d < 26 && !p.air) { const k = Math.min(1, 500 / v) * .16 * (1 - d / 34); p.vx += mouse.vx * k; p.vy += mouse.vy * k; reflex.startle(dt * (v > 900 ? 6 : 1.5)); mind.byHand = true; if (v > 900) mind.struck(1); }
      }
    }
    mouse.vx *= Math.exp(-dt * 12); mouse.vy *= Math.exp(-dt * 12);
    left += dt;
    const n = Math.max(1, Math.round(left / STEP)), h = left / n; left = 0;
    scent.step(dt, body.seg[0].x, body.seg[0].y);
    climate.step(dt, body); climate.update(now); C.prey?.step(dt, body, mouse);
    const v = Math.hypot(mouse.vx, mouse.vy); mouse.still = v > 20 ? 0 : (mouse.still || 0) + dt;
    const hand = { x: mouse.x, y: mouse.y, v, still: mouse.still, inside: mouse.inside };
    for (let i = 0; i < n; i++) body.step(h, reflex.step(h, body, scent, climate, hand), now);
    if (mind.bite) { mind.bite = false; drop(); reflex.startle(.6); }  // bitten: you let go
  }

  const visible = () => {
    const m = body.seg[N >> 1], cx = m.x * SCALE - terrain.ox(), cy = m.y * SCALE - terrain.oy(), r = C.VIEW / 2;
    return cx > -r && cy > -r && cx < innerWidth + r && cy < innerHeight + r;
  };

  function tick(now) {
    if (dead) return;
    frame = requestAnimationFrame(tick);
    if (!host.isConnected) document.documentElement.append(host);   // some sites rebuild the whole page
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (dt <= 0) return;
    terrain.update(now);
    const m = body.seg[N >> 1]; terrain.refreshNear(m.x, m.y, now); scent.update(now, body.seg[0].x, body.seg[0].y);
    if (!live.paused) advance(dt, now);
    if (visible()) { artist.draw(body, dt); if (live.senses) artist.senses(body, reflex, live.senses, climate); }
    if (live.senses) scent.paint(map, live.senses, climate, mind);
    const over = body.held >= 0 || (mouse.inside && closest() >= 0);
    pad.style.display = over ? 'block' : 'none';
    if (over) pad.style.transform = `translate(${mouse.x * SCALE}px,${mouse.y * SCALE}px)`;
  }

  const live = C.live = {
    body, terrain, reflex, artist, scent, climate, mind, save, senses: null,
    show(view) { live.senses = view; map.style.display = view ? 'block' : 'none'; },
    mouse, paused: false, advance, visible,
    find() { climate.deafUntil = performance.now() + 1500; const p = body.seg[0]; scrollTo({ left: Math.max(0, p.x * SCALE - innerWidth / 2), top: Math.max(0, p.y * SCALE - innerHeight / 2), behavior: 'smooth' }); },
    remove(last = true) {
      if (last) save();
      dead = true; clearInterval(timer); unwatch();
      document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', save); removeEventListener('pageshow', back); cancelAnimationFrame(frame); artist.skin?.destroy(); terrain.destroy(); scent.destroy(); climate.destroy(); host.remove();
      removeEventListener('pointermove', move, true); document.removeEventListener('mouseleave', leave);
      C.live = null;
    },
  };
  terrain.update(performance.now()); save();
  frame = requestAnimationFrame(tick);
  return live;
}

// Toolbar button: release it; if it wandered out of view, go to it; otherwise take it away.
const said = state => ({ state, about: C.live ? C.live.mind.summary : '' });
let coming = null;
// Brings the one animal here, with everything it remembers.
C.arrive = here => coming ||= (async () => {
  try { const saved = await C.store.load(); if (!C.live) release(saved, { keep: true, here }); return said('on'); }
  finally { coming = null; }
})();
C.click = async () => {
  if (!C.live) return C.arrive(false);
  if (!C.live.visible()) { C.live.find(); return said('on'); }
  C.live.remove(); return said('off');
};
// Shows 'smell', 'light', 'damp' or 'memory'; null hides.
C.senses = async view => { await C.arrive(false); C.live.show(view || null); return said('on'); };
// Ends this life; the next release is a new animal.
C.forget = async () => { C.live?.remove(false); await C.store.save(null); return said('off'); };
C.release = release;
})();
