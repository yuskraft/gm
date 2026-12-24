'use strict';
// Ink: the tattoos along its back, sprayed in a jagged hand of their own.
// Drawn once, flat, as if the back were unrolled: head on the left, tail on the right.
(() => {
const C = globalThis.__centipede ||= {};
const W = 2720, H = 224, U = 8;                 // 20 plates of 17 units, 28 units across, 8 dots a unit
const INK = '#0d0b14', PINK = '#ff2bb0', YELLOW = '#f7e018', CYAN = '#00dcea', VIOLET = '#7a3bff', ORANGE = '#ff9a1f';

// Each letter is a few knife strokes in a box from 0 to 1; ends that leave the box are meant to.
const HAND = {
  C: [[[1.02, .16], [.4, -.04], [0, .38], [.1, .84], [.5, 1.04], [1.12, .76]]],
  A: [[[-.06, 1.08], [.46, -.1], [.62, -.04], [1.02, 1]], [[.12, .66], [1.02, .6]]],
  T: [[[-.12, .1], [1.14, -.04]], [[.54, .04], [.46, .6], [.54, 1.12]]],
  E: [[[1.06, -.04], [.14, .06], [.04, .95], [1.08, .94]], [[.1, .5], [.86, .44]]],
  R: [[[.06, 1.12], [.12, .02], [.86, .08], [.94, .4], [.16, .58]], [[.42, .54], [1.08, 1.1]]],
  P: [[[.1, 1.14], [.08, 0], [.9, .06], [.96, .44], [.14, .62]]],
  I: [[[.56, -.1], [.44, .5], [.52, 1.06]]],
  L: [[[.2, -.12], [.06, .92], [1.02, 1]]],
};
// letter, left, width, height, nudge. The line climbs from the legs of one side to the legs of the other.
const WORD = [
  ['C', 0, 13.5, 16, 0], ['A', 15, 12.5, 14, .6], ['T', 28.5, 12.5, 15.5, -.6], ['E', 43, 10.5, 13.5, .5], ['R', 56, 12, 15, -.3], ['P', 71, 11, 14, .6],
  ['I', 83.5, 6, 15, -.3], ['L', 92, 10, 14, .4], ['L', 104.5, 10, 15, -.4], ['A', 116.5, 12.5, 14, .5], ['R', 131, 13, 16, 0],
];
const FROM = 164, LONG = 145, LOW = 19.5, HIGH = 9, SLANT = .42, STEP = .2;   // slant: the letters lean as if seen from the side

// Flames routed like a circuit: x and y of each bend, and how thick the tongue starts.
const FLAMES = [
  [5.6, [-2, 5], [26, 5], [33, 2.8], [62, 2.8], [68, 6], [96, 6]],
  [7, [-2, 13.5], [38, 13.5], [46, 9.5], [78, 9.5], [86, 13], [122, 13], [128, 10], [150, 10]],
  [5.8, [-2, 22.5], [22, 22.5], [29, 25], [56, 25], [63, 20.5], [94, 20.5], [100, 23.5], [120, 23.5]],
  [3.6, [48, 16.8], [68, 16.8], [73, 18.2], [104, 18.2], [109, 16.8], [126, 16.8]],
];
const WIRES = [[[84, 2.4], [96, 2.4], [101, 7], [121, 7]], [[66, 26.4], [84, 26.4], [87, 25.4], [98, 25.4]], [[112, 20.4], [130, 20.4], [135, 23.5], [152, 23.5]]];

C.ink = () => {
  if (C.inked) return C.inked;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  let n = 7; const dice = () => (n = n * 16807 % 2147483647) / 2147483647;
  const trace = pts => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); };
  const line = (pts, style, w) => { trace(pts); g.lineWidth = w; g.strokeStyle = style; g.stroke(); };
  const poly = (pts, fill, edge, w) => { trace(pts); g.closePath(); if (edge) { g.lineWidth = w; g.strokeStyle = edge; g.stroke(); } if (fill) { g.fillStyle = fill; g.fill(); } };
  const blend = (x0, x1, ...stops) => { const q = g.createLinearGradient(x0, 0, x1, 0); stops.forEach((s, i) => q.addColorStop(i / (stops.length - 1), s)); return q; };
  g.lineJoin = 'miter'; g.miterLimit = 5; g.scale(U, U);

  // Tongues of fire, thinning to a point.
  const tongue = ([w, ...p], dx = 0, dy = 0, grow = 0) => {
    const x0 = p[0][0], x1 = p[p.length - 1][0], half = x => w / 2 * (1 - (x - x0) / (x1 - x0)) ** .8 + grow;
    return [...p.map(([x, y]) => [x + dx, y + dy - half(x)]), ...p.map(([x, y]) => [x + dx, y + dy + half(x)]).reverse()];
  };
  for (const f of FLAMES) poly(tongue(f, .9, 1.2, .2), VIOLET);
  for (const f of FLAMES) poly(tongue(f), INK, INK, 1.5);
  for (const f of FLAMES) poly(tongue(f), blend(0, 146, YELLOW, ORANGE, ORANGE, PINK, PINK, VIOLET));
  g.globalCompositeOperation = 'destination-out';                                // sliced, closer together towards the tips
  for (let x = 27, k = 0; x < 152; x += 15 - k * .75, k++) line([[x + 5, -1], [x - 5, 29]], '#000', 1.3);
  g.globalCompositeOperation = 'source-over';
  for (const w of WIRES) { line(w, '#0798a8', .8); const e = w[w.length - 1]; g.beginPath(); g.arc(e[0] + 1, e[1], 1, 0, 7); g.lineWidth = .7; g.stroke(); }

  // The word, with the depth of its letters showing on one side.
  const spot = ([, x, w, h, off], [a, b]) => [FROM + x + a * w - (b - .5) * h * SLANT, LOW + (HIGH - LOW) * (x + w / 2) / LONG + off + (b - .5) * h - (a - .5) * w * STEP];
  const all = (w, style, d) => { for (const l of WORD) for (const s of HAND[l[0]]) line(s.map(q => { const p = spot(l, q); return [p[0] + d, p[1] + d * .8]; }), style, w); };
  all(4.6, INK, 2.2); for (let d = 2.2; d > 0; d -= .2) all(3, d > 1.5 ? VIOLET : PINK, d);
  all(4.2, INK, 0); all(2.6, blend(FROM, FROM + LONG, CYAN, CYAN, '#2f8dff', VIOLET), 0);
  for (const i of [0, 2, 4, 8, 10]) { const l = WORD[i], [a, b] = HAND[l[0]][0], at = t => spot(l, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); line([at(.25), at(.75)], '#fff', .55); }

  for (let i = 0; i < 46; i++) { g.fillStyle = [INK, '#e2149a', '#00a9ba'][i % 3]; g.beginPath(); g.arc(20 + dice() * 295, dice() * 28, .2 + dice() ** 4 * .9, 0, 7); g.fill(); }
  return C.inked = c;
};
})();
