'use strict';
// Terrarium: a small world seen from above. The ground and stones are painted once; every blade and
// leaf is a real curved strip, moved by the wind and pushed aside by the creature and the cursor.
// The plants are drawn over the creature, so it wades through them. Lengths are css pixels.
(() => {
const C = globalThis.__centipede, { SCALE, N } = C;
const { sin, cos, min, max, abs, hypot, floor, PI, exp, sqrt, pow, atan2 } = Math;
const LIFT = .55, SUN = [.42, .6];              // height moves things up the screen; shadows fall down and to the right
const CELL = 8, TRUNK = N + 1, HORN = 8, NEAR = TRUNK + 2 * HORN;   // size of a cell of trodden grass; points describing the creature: back and head, then each tail horn
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => max(a, min(b, v)), step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ---------- noise, the same for the painter and for the planter ----------
const GRAIN = 256, grain = (() => {
  const out = new Float32Array(GRAIN * GRAIN * 4), r = dice(5);
  for (let c = 0; c < 4; c++) for (let o = 0, size = 8, amp = .5; o < 5; o++, size *= 2, amp /= 2) {
    const g = Array.from({ length: size * size }, r), at = (i, j) => g[(j % size) * size + i % size];
    for (let y = 0; y < GRAIN; y++) for (let x = 0; x < GRAIN; x++) {
      const u = x / GRAIN * size, v = y / GRAIN * size, i = floor(u), j = floor(v), a = step(0, 1, u - i), b = step(0, 1, v - j);
      out[(y * GRAIN + x) * 4 + c] += amp * mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b);
    }
  }
  return out;
})();
const noise = (x, y, c = 0) => {                 // 0..1, gently rolling; one turn is 256 units
  const u = ((x % GRAIN) + GRAIN) % GRAIN, v = ((y % GRAIN) + GRAIN) % GRAIN, i = floor(u), j = floor(v), a = u - i, b = v - j, i1 = (i + 1) % GRAIN, j1 = (j + 1) % GRAIN;
  const q = (i, j) => grain[(j * GRAIN + i) * 4 + c];
  return clamp((mix(mix(q(i, j), q(i1, j), a), mix(q(i, j1), q(i1, j1), a), b) - .27) / .43);
};

// ---------- the plan of the place ----------
// Stones: middle, size (parts of the window; sizes in pixels), height.
const STONES = [[.17, .27, 214, 142, 26], [.275, .385, 92, 66, 15], [.8, .68, 232, 158, 28], [.69, .79, 104, 74, 16], [.905, .53, 70, 54, 12], [.6, .2, 128, 88, 19], [.36, .84, 118, 80, 17], [.435, .895, 58, 44, 10]];
let W, H, big, stones = [], raise, thick;

function plan() {
  W = innerWidth; H = innerHeight; big = clamp(sqrt(W * H / (1440 * 860)), .55, 1.35);
  stones = STONES.map(([x, y, w, h, up], i) => { w *= big; h *= big; return { x: x * W - w / 2, y: y * H - h / 2, w, h, up: up * big, r: min(w, h) * .46, i }; });
  // Height of stones and pebbles at every pixel, and which are which.
  raise = new Float32Array(W * H * 4);
  for (const s of stones) {
    const r = dice(s.i * 31 + 9), lip = s.up * LIFT, cx = s.x + s.w / 2, cy = s.y + (s.h + lip) / 2, hw = s.w / 2, hh = (s.h - lip) / 2, R = min(hw, hh) * .9;
    const cuts = Array.from({ length: 9 }, (_, k) => { const a = k / 9 * PI * 2 + r() * .7; return [cos(a), sin(a), .35 + r() * .75, .55 + r() * .5]; });
    for (let y = max(0, floor(cy - hh - 4)); y < min(H, cy + hh + 4); y++) for (let x = max(0, floor(s.x - 4)); x < min(W, s.x + s.w + 4); x++) {
      const qx = max(abs(x - cx) - hw + R, 0), qy = max(abs(y - cy) - hh + R, 0), d = R - hypot(qx, qy) + (noise(x * 1.1, y * 1.1, 1) - .5) * 7 - 2;
      if (d <= 0) continue;
      let h = s.up * pow(1 - pow(1 - clamp(d / (R * .8)), 2.4), .75);                        // a worn dome
      for (const [a, b, slope, far] of cuts) {                                             // with a few old breaks
        const p = s.up * (1.02 + slope * (far - ((x - cx) / hw * a + (y - cy) / hh * b)) * 1.1), k = clamp(.5 + (p - h) / 5); h = mix(p, h, k) - 2.5 * k * (1 - k);
      }
      h += (noise(x * 2.2, y * 2.2, 2) - .5) * s.up * .16;
      const o = (y * W + x) * 4; if (h > raise[o]) { raise[o] = h; raise[o + 1] = 1; raise[o + 2] = s.i / 8 + .06; }
    }
  }
  for (const s of stones) {                      // the outline as seen, for the creature and for the grass
    let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
    for (let y = max(0, floor(s.y - 6)); y < min(H, s.y + s.h + 6); y++) for (let x = max(0, floor(s.x - 6)); x < min(W, s.x + s.w + 6); x++) { const h = raise[(y * W + x) * 4]; if (h > 1.5) { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y - h * LIFT); y1 = max(y1, y); } }
    if (x1 > x0) Object.assign(s, { x: x0, y: y0, w: x1 - x0, h: y1 - y0, r: min(x1 - x0, y1 - y0) * .46 });
  }
  // Where things grow: bare in a winding glade, thick towards the walls.
  thick = (x, y) => {
    const u = x / W, v = y / H, bend = .52 + .2 * sin(u * 5.2 + .4) - .06 * sin(u * 11), wide = (.13 + .05 * sin(u * 7 + 2)) * (.75 + .5 * noise(x * .35, y * .35, 3));
    return clamp(step(wide * .55, wide * 1.7, abs(v - bend) + (noise(x * .8, y * .8, 1) - .5) * .09));
  };
  const r = dice(77);
  for (let n = 0; n < 420 * big * big; n++) {                                                // pebbles, in families
    const x = r() * W, y = r() * H; if (thick(x, y) > .5 || noise(x * .7, y * .7, 2) < .42) continue;
    const a = 1.8 + pow(r(), 4) * 9, b = a * (.65 + r() * .3), t = r() * PI, tone = r(), c = cos(t), s = sin(t);
    for (let j = floor(y - a - 1); j < y + a + 1; j++) for (let i = floor(x - a - 1); i < x + a + 1; i++) {
      if (i < 0 || j < 0 || i >= W || j >= H) continue;
      const u = ((i - x) * c + (j - y) * s) / a, v = (-(i - x) * s + (j - y) * c) / b, q = 1 - u * u - v * v, o = (j * W + i) * 4;
      if (q > 0 && !raise[o + 1] && sqrt(q) * b * .7 > raise[o]) { raise[o] = sqrt(q) * b * .7; raise[o + 2] = tone; raise[o + 3] = 1; }
    }
  }
}
const inside = (x, y, m = 0) => stones.find(s => { const qx = max(abs(x - s.x - s.w / 2) - s.w / 2 + s.r, 0), qy = max(abs(y - s.y - s.h / 2) - s.h / 2 + s.r, 0); return hypot(qx, qy) < s.r + m; });

const behind = (x, y) => { x = floor(x); if (x < 0 || x >= W) return false; for (let k = 0; k < 40; k += 2) { const j = floor(y + k * LIFT); if (j >= 0 && j < H && raise[(j * W + x) * 4 + 1] && raise[(j * W + x) * 4] >= k) return true; } return false; };
// ---------- planting ----------
// Everything that grows is one kind of thing: a strip that leaves its root in a direction, rises, and droops.
const GRASS = 0, LEAF = 1, FROND = 2, PETAL = 3, CLOVER = 4, FAT = 5, DRY = 6, ROW = 16;
const hue = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
function plant() {
  const r = dice(41), grass = [], leaves = [], hearts = [], between = (a, b) => a + (b - a) * r();
  const add = (list, x, y, z, yaw, len, wide, rise, droop, roll, kind, col, deep) => list.push(x, y, z, r(), yaw, len, wide, rise, droop || .01, roll, kind, 0, ...col, deep);
  const GREEN = [hue('#4f7f35'), hue('#7ba545'), hue('#a3b957'), hue('#3f7550')];
  const grassland = () => { const gap = 3.7;
  for (let y = -6; y < H + 26; y += gap) for (let x = -10; x < W + 10; x += gap) {
    const px = x + r() * gap, py = y + r() * gap, room = hearts.reduce((q, [a, b, R]) => min(q, hypot(px - a, (py - b) * 1.2) / R), 9); if (room < 1 && r() > room * room * .8) continue;
    const d = thick(px, py) * min(1, .35 + room * .5), tuft = noise(px * 2.6, py * 2.6, 2);
    if (r() > step(.02, .5, d) * mix(.45, 1.15, tuft) || behind(px, py)) { r(); continue; }
    const lush = noise(px * .55, py * .55, 3), long = mix(11, 34, d * d) * mix(.65, 1.25, tuft) * mix(.75, 1.15, lush) * between(.7, 1.15), way = noise(px * .9, py * .9, 0) * 9 + between(-.9, .9);
    const col = blend(blend(GREEN[0], GREEN[1], clamp(lush * 1.3 + between(-.25, .25))), r() < .14 ? GREEN[2] : GREEN[3], between(0, .55) * (1 - lush * .5));
    if (r() < .045) hue(r() < .5 ? '#b9a46a' : '#8f7a48').forEach((v, i) => { col[i] = v; });               // some are always dying
    add(grass, px, py, 0, way, long, between(1.25, 2.1), between(1.1, 1.5), between(.5, 1.5), 0, GRASS, col, mix(9, 25, d * d));
  }
  // Shuffled, so that a slower computer can draw fewer of them and still have an even meadow.
  for (let i = grass.length / ROW - 1; i > 0; i--) { const j = floor(r() * (i + 1)); for (let k = 0; k < ROW; k++) { const a = i * ROW + k, b = j * ROW + k, t = grass[a]; grass[a] = grass[b]; grass[b] = t; } }
  };

  const along = (rise, droop, len, t) => [len / droop * (sin(rise) - sin(rise - droop * t)), len / droop * (cos(rise - droop * t) - cos(rise))];
  const fern = (x, y, size, n) => {
    const turn = r() * 6; hearts.push([x, y, size * .3]);
    for (let k = 0; k < n; k++) {
      const yaw = turn + k / n * PI * 2 + between(-.22, .22), len = size * between(.75, 1.1), rise = between(.85, 1.15), droop = between(1.25, 1.65), col = blend(hue('#3f7d38'), hue('#86b04a'), r());
      add(leaves, x, y, 1, yaw, len, 1.1, rise, droop, 0, GRASS, hue('#7b8a45'), 14);
      const pairs = 24;
      for (let i = 2; i <= pairs; i++) for (const side of [-1, 1]) {
        const t = i / (pairs + .5), [h, z] = along(rise, droop, len, t), l = len * .25 * pow(sin(PI * pow(t * .97, .62)), .9) + 1.5;
        add(leaves, x + cos(yaw) * h, y + sin(yaw) * h, 1 + z, yaw + side * mix(1.35, .75, t), l, l * .075 + .55, rise - droop * t + .12, .5, side * .15, FROND, blend(col, hue('#b9cf6a'), t * .45), 16);
      }
    }
  };
  const hosta = (x, y, size, n, a, b) => {
    hearts.push([x, y, size * .62]);
    for (let k = 0; k < n; k++) { const t = k / n, yaw = k * 2.4 + between(-.15, .15); add(leaves, x, y, 5 + t * 9, yaw, size * mix(1, .5, t) * between(.9, 1.08), size * mix(.25, .15, t), mix(.55, 1.2, t), mix(1.0, .8, t), between(-.15, .15), LEAF, blend(a, b, t * .7 + r() * .3), 13); }
  };
  const fat = (x, y, size) => {
    hearts.push([x, y, size * 1.15]);
    for (let k = 0; k < 34; k++) { const t = k / 34; add(leaves, x, y, 3 + t * size * .4, k * 2.39996, size * mix(1, .2, pow(t, .8)), size * mix(.2, .09, t), mix(.12, 1.25, t), -.35, 0, FAT, blend(hue('#6f9d8b'), hue('#b7cfae'), t), 8); }
  };
  const flower = (x, y, tall, size, n, col, heart) => {
    const yaw = r() * 6, lean = .25; add(leaves, x, y, 0, yaw, tall, .8, PI / 2 - lean, .1, 0, GRASS, hue('#6d9440'), 14);
    const [h, z] = along(PI / 2 - lean, .1, tall, 1), fx = x + cos(yaw) * h, fy = y + sin(yaw) * h, t0 = r() * 6;
    for (let k = 0; k < n; k++) add(leaves, fx, fy, z, t0 + k / n * PI * 2 + between(-.08, .08), size * between(.9, 1.08), size * 1.35 / n * 1.7, .38, .75, 0, PETAL, col, 4);
    for (let k = 0; k < 8; k++) add(leaves, fx, fy, z + 1.1, k * 2.4, size * .27, size * .16, .8, 1.2, 0, PETAL, heart, 3);
  };
  const clover = (x, y, wide, n) => {
    for (let k = 0; k < n; k++) {
      const a = r() * 6.3, q = sqrt(r()) * wide, cx = x + cos(a) * q * 1.4, cy = y + sin(a) * q, z = between(3, 9), t0 = r() * 6, s = between(3.6, 6.2); if (inside(cx, cy, 2)) continue;
      add(leaves, cx, cy, 0, t0, z * 1.05, .5, 1.45, .2, 0, GRASS, hue('#7c9a4c'), 8);
      for (let j = 0; j < 3; j++) add(leaves, cx, cy, z, t0 + j * 2.094, s, s * .56, .3, .5, 0, CLOVER, blend(hue('#4c8a40'), hue('#82b356'), r()), 6);
    }
  };
  const reed = (x, y, n, size) => { for (let k = 0; k < n; k++) add(leaves, x + between(-7, 7), y + between(-5, 5), 0, r() * 6.3, size * between(.6, 1.1), between(1.3, 2.1), between(1.15, 1.5), between(1, 1.9), 0, GRASS, blend(hue('#7f9f4c'), hue('#c9c67c'), r() * .8), 30); };

  const by = (i, u, v) => { const s = stones[i]; return [s.x + s.w * u, s.y + s.h * v]; }, b = big;
  fern(...by(0, -.04, .9), 92 * b, 11); fern(...by(2, .93, 1.05), 100 * b, 12); fern(...by(5, 1.06, .1), 74 * b, 9); fern(W * .035, H * .06, 96 * b, 10); fern(W * .97, H * .1, 104 * b, 11); fern(W * .1, H * .95, 88 * b, 10);
  hosta(...by(2, -.03, .02), 62 * b, 15, hue('#4a8450'), hue('#9cc06a')); hosta(W * .5, H * .06, 54 * b, 13, hue('#5b8d4a'), hue('#b4c873')); hosta(...by(6, -.12, .3), 48 * b, 13, hue('#417a55'), hue('#86b37a')); hosta(W * .045, H * .56, 58 * b, 14, hue('#4f8a48'), hue('#a9c66c'));
  fat(...by(1, 1.14, .72), 25 * b); fat(...by(1, 1.3, 1.02), 16 * b); fat(...by(3, -.13, .62), 22 * b); fat(...by(5, -.1, .85), 19 * b); fat(...by(7, 1.25, .4), 17 * b);
  reed(...by(0, 1.02, .02), 46, 84 * b); reed(...by(3, .5, 1.12), 38, 70 * b); reed(W * .72, H * .05, 48, 88 * b); reed(W * .24, H * .97, 40, 80 * b); reed(W * .975, H * .9, 50, 92 * b);
  for (const [u, v, w, n] of [[.33, .56, 34, 90], [.55, .42, 30, 70], [.47, .66, 38, 100], [.72, .47, 26, 60], [.14, .62, 30, 70], [.87, .36, 34, 80], [.6, .9, 32, 70]]) clover(u * W, v * H, w * b, n);
  const WHITE = hue('#fbf7ea'), BLUE = hue('#8fb2ee'), SUNNY = hue('#f1c546');
  for (const [u, v, n, col, petals, size] of [[.4, .22, 11, WHITE, 9, 7.5], [.44, .3, 5, WHITE, 9, 7], [.08, .42, 6, BLUE, 5, 7.5], [.62, .62, 9, BLUE, 5, 7], [.92, .8, 7, WHITE, 9, 7.5], [.26, .72, 8, hue('#f3cf63'), 6, 6], [.77, .3, 7, hue('#f0b9c4'), 6, 6.5], [.52, .8, 5, BLUE, 5, 6.5]])
    for (let k = 0; k < n; k++) { const x = u * W + between(-46, 46) * b, y = v * H + between(-32, 32) * b; if (!inside(x, y, 4)) flower(x, y, between(17, 32), size * between(.85, 1.15), petals, col, SUNNY); }
  for (let k = 0; k < 70 * b * b; k++) { const x = r() * W, y = r() * H; if (inside(x, y, 3) || thick(x, y) > .6) continue; add(leaves, x, y, .6, r() * 6.3, between(7, 15), between(2, 3.8), .22, between(.3, .9), between(-.4, .4), DRY, blend(hue('#8a5f35'), hue('#c79a57'), r()), 2); }
  grassland();
  const front = [], close = (x, y, yaw, n, size) => { for (let k = 0; k < n; k++) add(front, x + between(-30, 30), y + between(-30, 30), 62, yaw + (k / (n - 1) - .5) * 1.5, size * between(.75, 1.1), size * .085, between(.15, .4), between(.4, .8), between(-.3, .3), LEAF, blend(hue('#3c6b2c'), hue('#86a848'), r()), 1); };
  close(-45, H + 45, -.75, 5, 250 * b); close(W + 50, H * .02, 2.6, 4, 230 * b); close(-60, H * .1, .2, 3, 170 * b);
  return [new Float32Array(grass), new Float32Array(leaves), new Float32Array(front)];
}

// ---------- shaders ----------
const HEAD = `#version 300 es
precision highp float; precision highp sampler2DShadow;
uniform vec2 size; uniform float time; uniform sampler2D grain, soil, press, mitt; uniform sampler2DShadow veil;
uniform vec3 sunC, skyC; uniform float night, dew, above;
float n4(vec2 p, int c) { return clamp((texture(grain, p / 256.)[c] - .27) / .43, 0., 1.); }
float h2(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 film(vec3 c) { c *= 1.08; return pow(clamp(c * (1. + c * .18) / (1. + c * .42), 0., 1.), vec3(1. / 2.2)); }
float palmShade(vec2 G) { if (above < 0.) return 0.; vec2 q = (G - vec2(${SUN}) * (7. + above)) / size; float l = 4.2 + above * .035, e = 6. + above * .2, s = 0.; for (int i = 0; i < 4; i++) s += textureLod(mitt, vec2(q.x, 1. - q.y) + vec2(i & 1, i >> 1) * e / size - e * .5 / size, l).a; return s * .25 * (1. - above * .006); }
float lit(vec3 p, float bias) { return texture(veil, vec3((p.xy + p.z * vec2(${SUN})) / size, 1. - (p.z + bias) / 200.)); }`;
const GROW = `${HEAD}
layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; layout(location=3) in vec4 d;
uniform float rows, wind; uniform bool casting; uniform sampler2D comb; uniform vec3 combAt; uniform vec4 beast[${NEAR}];
out vec3 P, Nn, col; out vec2 uv; out float sun, deep, gust; out float dusk; flat out float kind, close, seed;
void main() {
  float t = float(gl_VertexID / 2) / (rows - 1.), u = float(gl_VertexID & 1) * 2. - 1., e = b.w - c.x * t, cy = cos(b.x), sy = sin(b.x); kind = c.z; seed = a.w;
  vec3 p = vec3(a.xy + b.y / c.x * (sin(b.w) - sin(e)) * vec2(cy, sy), a.z + b.y / c.x * (cos(e) - cos(b.w)));
  vec3 T = vec3(vec2(cy, sy) * cos(e), sin(e)), S = vec3(-sy, cy, 0.), n = cross(T, S); float w;
  S = S * cos(c.y) + n * sin(c.y); n = cross(T, S);
  if (kind == 0.) { vec2 q = vec2(T.x, T.y - ${LIFT} * T.z); S = vec3(normalize(vec2(-q.y, q.x) + 1e-4), 0.); w = (1. - pow(t, 1.7)) * (.75 + .5 * t); n = normalize(vec3(T.xy * -T.z, 1.2) + S * u * .5); }
  else if (kind == 1.) w = pow(sin(3.1416 * pow(clamp(t * .985 + .012, 0., 1.), .68)), .8) * (1. - .1 * t);
  else if (kind == 3.) w = pow(sin(3.1416 * clamp(.08 + t * .9, 0., 1.)), .55) * (.55 + .5 * t);
  else if (kind == 4.) w = pow(sin(3.1416 * clamp(.02 + t * .93, 0., 1.)), .6) * (.35 + .8 * t);
  else if (kind == 5.) w = pow(sin(3.1416 * clamp(.1 + t * .88, 0., 1.)), .6) * (.6 + .5 * t);
  else w = pow(sin(3.1416 * clamp(.04 + t * .955, 0., 1.)), .7);
  p += S * u * w * b.z; if (kind == 1. || kind == 5.) p.z += u * u * w * b.z * .28;
  // Wind and passing bodies move whatever is at a place, more the higher it stands.
  float high = max(p.z, 0.), k = pow(high / 26., 1.35); gust = 0.;
  close = 0.;
  {
    vec2 way = normalize(vec2(1., .32)); float g = n4(p.xy * .2 - way * time * 13., 0), f = n4(p.xy * .75 - way * time * 34. + a.w * 9., 1);
    gust = smoothstep(.4, .95, g); vec2 m = (way * (g * 9. - 2.5 + (f - .5) * 6.) + vec2(-way.y, way.x) * (n4(p.yx * .5 + time * 11., 2) - .5) * 6.) * wind * min(k, 2.6) * (kind == 5. ? .15 : kind == 1. ? .45 : 1.);
    vec4 q = texture(press, a.xy / size); p.xy += m + q.xy * min(high, 34.) * (kind == 5. ? .3 : 1.);
    vec2 at = (a.xy - combAt.xy) / combAt.z; if (at.x > 0. && at.y > 0. && at.x < 1. && at.y < 1.) { vec2 f = texture(comb, at).xy * min(high, 24.) * (kind == 5. ? .1 : kind == 1. ? .4 : 1.); p.xy += f; p.z -= dot(f, f) * .02; } p.z = max(p.z - dot(m, m) * .012, .3) * (1. - .86 * q.z * (kind == 5. ? .4 : 1.));
    close = q.w;
  }
  sun = casting ? 1. : (lit(p, 3.) + lit(p + vec3(2.5, 1., 1.), 3.5) + lit(p + vec3(-2., 2., 1.), 3.5)) / 3.;
  if (!casting) sun *= texture(soil, vec2(a.x, a.y) / size).a;
  if (close > .02) for (int i = 0; i < ${TRUNK}; i++) { vec4 s = beast[i]; if (s.w > 0.) sun *= mix(.45, 1., smoothstep(s.w * .5, s.w * 1.7, length(p.xy - s.xy - (s.z - p.z) * vec2(${SUN})))); }   // it throws its shadow on the grass
  dusk = casting ? 1. : 1. - .62 * palmShade(vec2(p.x, p.y - p.z * ${LIFT}));                    // the shadow of the hand
  P = p; Nn = n; uv = vec2(t, u); col = d.rgb; deep = clamp(p.z / d.w, 0., 1.);
  if (casting) { vec2 s = (p.xy + p.z * vec2(${SUN})) / size * 2. - 1.; gl_Position = vec4(s, 1. - p.z / 100., 1.); }
  else { vec2 s = vec2(p.x, p.y - p.z * ${LIFT}) / size * 2. - 1.; gl_Position = vec4(s.x, -s.y, 1. - p.z / 100., 1.); }
}`;
const SHADE = `${HEAD}
in vec3 P, Nn, col; in vec2 uv; in float sun, deep, gust; flat in float kind, close, seed; out vec4 o;
uniform bool casting; uniform vec4 beast[${NEAR}]; in float dusk;
void main() {
  if (kind == 1. && seed > .55) { float worn = vn(uv * vec2(7., 2.2) + seed * 40.) * .65 + vn(uv * vec2(17., 5.) + seed * 90.) * .35; if (worn + abs(uv.y) * .16 > .9 - (seed - .55) * .28) discard; }   // something has been eating these
  if (casting) { o = vec4(1.); return; }
  if (close > .02) { vec2 G = vec2(P.x, P.y - P.z * ${LIFT}); for (int i = 0; i < ${NEAR}; i++) { vec4 s = beast[i]; if (P.z < s.z + 5. && length(G - s.xy + vec2(0., s.z * ${LIFT})) < s.w) discard; } }   // the creature is in front of this
  float t = uv.x, u = abs(uv.y); vec3 n = normalize(Nn), l = normalize(vec3(-.42, -.6, 1.)), v = normalize(vec3(0., ${LIFT}, 1.)); if (n.z < 0.) n = -n;
  vec3 c = lin(col), ground = texture(soil, P.xy / size).rgb; float gloss = .12, thin = .5, ao = mix(.3, 1., pow(deep, .8));
  if (kind == 0.) { n = normalize(mix(n, vec3(0., 0., 1.), .45)); c = mix(mix(ground * vec3(.6, .72, .4), c * .5, .6), c, smoothstep(0., .55, t)); c = mix(c, c * vec3(1.45, 1.28, .95) + vec3(.03, .035, .0), t * t); c *= .88 + .24 * seed; gloss = .1; thin = .75; }
  else if (kind == 1.) {
    float vein = abs(fract(t * 7.5 - u * 1.5) - .5) * 2.; n = normalize(n + vec3(dFdx(vein), -dFdy(vein), 0.) * .35);
    c *= mix(.82, 1.08, smoothstep(0., .5, vein)); c = mix(c, lin(vec3(.78, .85, .56)), smoothstep(.07, .02, u) * .55 + smoothstep(.86, 1., u) * .38); gloss = .42; thin = .4;
    if (seed > .55) { float worn = vn(uv * vec2(7., 2.2) + seed * 40.) * .65 + vn(uv * vec2(17., 5.) + seed * 90.) * .35 + u * .16 + (seed - .55) * .28; c = mix(c, lin(vec3(.72, .62, .28)), smoothstep(.62, .84, worn) * .75); c = mix(c, lin(vec3(.36, .22, .1)), smoothstep(.83, .9, worn) * .9); }
  }
  else if (kind == 2.) { c *= .82 + .3 * t; c = mix(c, c * 1.35, smoothstep(.2, 0., u)); thin = .6; }
  else if (kind == 3.) { c *= mix(.72, 1.04, smoothstep(0., .6, t)) * (1. - .1 * smoothstep(.25, 0., abs(u - .4))); thin = .55; ao = max(ao, .75); }
  else if (kind == 4.) { float m = smoothstep(.1, 0., abs(t - .46 - .2 * u)); c = mix(c * (.8 + .3 * t), lin(vec3(.74, .85, .66)), m * .5); c = mix(c, c * 1.3, smoothstep(.08, 0., u)); }
  else if (kind == 5.) { c = mix(c * .7, c, smoothstep(0., .5, t)); c = mix(c, lin(vec3(.86, .55, .55)), smoothstep(.8, 1., t + u * u * .12) * .7); gloss = .35; thin = .25; ao = mix(.5, 1., smoothstep(0., .6, t)); }
  else { c *= .75 + .5 * vn(P.xy * .6); c = mix(c, c * .55, smoothstep(.12, .02, u)); thin = .1; }
  float w = dot(n, l), s = pow(max(dot(reflect(-l, n), v), 0.), 18.);
  float drop = 0.;                                                                             // dew
  if (dew > .02 && (kind == 1. || kind == 4. || kind == 5.)) { vec2 q = uv * (kind == 1. ? vec2(9., 2.6) : vec2(2.4, 1.2)) + seed * 17., i = floor(q); float h = h2(i + seed), R = .13 + .2 * h2(i + 5.); vec2 e = fract(q) - .5 - (vec2(h2(i + 2.), h2(i + 3.)) - .5) * .4; float d = length(e) / R; if (h < dew * .42) { drop = smoothstep(1., .8, d); c = mix(c, c * mix(.7, 1.6, clamp(.5 + (e.x + e.y) / R * .5, 0., 1.)), drop); s = max(s * (1. - drop), drop * smoothstep(.42, .2, length(e / R + vec2(.35, .35))) * 3.); gloss = mix(gloss, .8, drop); } }
  if (kind == 0. && seed > .9) { drop = dew * smoothstep(.09, .03, abs(t - .74)); s = max(s, drop * 1.7); gloss = mix(gloss, .8, drop); }
  vec3 light = sunC * max((w + .35) / 1.35, 0.) * sun + skyC * (n.z * .4 + .6);
  vec3 r = c * light * ao + c * sunC * vec3(.63, .67, .35) * thin * (.25 + .5 * t) * sun * ao;            // light coming through
  r += sunC * .58 * s * gloss * sun * ao; if (kind == 0.) r += sunC * vec3(.085, .1, .058) * gust * t * t * (.35 + .65 * sun);  // the sheen that runs over a meadow
  float over = 0.; if (above >= 0.) { vec2 G = vec2(P.x, P.y - P.z * ${LIFT}); over = textureLod(mitt, vec2(G.x, size.y - G.y) / size, 0.).a; r *= dusk; }   // a hand lies here
  if (over > .99) discard; o = vec4(film(r), 1.) * (1. - over);
}`;
const FULL = `#version 300 es
out vec2 uv; void main() { uv = vec2(gl_VertexID << 1 & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;
const EARTH = `${HEAD}
in vec2 uv; layout(location=0) out vec4 o; layout(location=1) out vec4 o1; uniform sampler2D raise, life; uniform bool flat_;
float up(vec2 p) { return texture(raise, p / size).r; }
float bump(vec2 p, vec4 k) { return k.r + (k.g > .5 ? n4(p * 1.9, 1) * 2. + vn(p * .33) * 1. + vn(p * .8) * .6 : k.a > .5 ? .0 : n4(p * 1.6, 1) * 2.2 + vn(p * .22) * 1.1 + vn(p * .6) * .8 + vn(p * 1.4) * .35); }
void main() {
  vec2 G = vec2(uv.x, flat_ ? uv.y : 1. - uv.y) * size, p = G; float z = 0.;
  if (!flat_) { for (int i = 40; i > 0; i--) { float q = float(i); vec2 s = G + vec2(0., q * ${LIFT}); if (up(s) >= q) { float a = q, b = q + 1.; for (int j = 0; j < 5; j++) { float m = (a + b) * .5; if (up(G + vec2(0., m * ${LIFT})) >= m) a = m; else b = m; } z = a; break; } } p = G + vec2(0., z * ${LIFT}); }
  vec4 k = texture(raise, p / size), g = texture(life, p / size); float e = .75;
  float h = bump(p, k); vec2 X = vec2(e, 0.); vec4 kx = texture(raise, (p + X) / size), ky = texture(raise, (p + X.yx) / size); kx.gba = k.gba; ky.gba = k.gba;
  vec3 n = normalize(vec3((h - bump(p + X, kx)) / e, (h - bump(p + X.yx, ky)) / e, 1.)), l = normalize(vec3(-.42, -.6, 1.));
  float big = n4(p * .5, 0), mid = n4(p * 1.7, 1), fine = vn(p * .19) * .6 + vn(p * .47 + 7.) * .4, dust = vn(p * .9) * .6 + vn(p * 1.9) * .4; vec3 c; float ao = 1.;
  if (k.g > .5) {                                                                             // stone, with lichen, and moss where dew collects
    c = mix(lin(vec3(.46, .45, .41)), lin(vec3(.72, .7, .62)), clamp(mid * .7 + fine * .45, 0., 1.)); c = mix(c, lin(vec3(.62, .56, .46)), smoothstep(.5, .9, n4(p * 1.1 + 70., 3)) * .5);
    c *= .86 + .28 * dust; c = mix(c, c * .45, smoothstep(.06, .0, abs(n4(p * 1.5 + 30., 2) - .52)) * .45);
    c = mix(c, lin(vec3(.78, .79, .62)), smoothstep(.62, .72, vn(p * .1) * .65 + vn(p * .31) * .35) * smoothstep(.45, .7, big) * .65);
    float moss = smoothstep(.5, .72, mid * .55 + big * .35 + n.z * .28 + fine * .16 - smoothstep(3., 20., z) * .16); vec3 green = mix(lin(vec3(.27, .38, .16)), lin(vec3(.56, .66, .29)), clamp(fine * .7 + dust * .5 - .1, 0., 1.));
    c = mix(c, green, moss * .92); n = normalize(n + vec3(dFdx(dust), -dFdy(dust), 0.) * moss * .7); ao = mix(.45, 1., smoothstep(0., 9., z));
  } else {
    vec3 earth = mix(lin(vec3(.36, .29, .2)), lin(vec3(.66, .58, .43)), clamp(big * .5 + mid * .35 + fine * .3 - .1, 0., 1.)) * (.82 + .36 * dust);
    vec3 moss = mix(lin(vec3(.23, .33, .14)), lin(vec3(.5, .6, .26)), clamp(fine * .75 + dust * .4 - .05, 0., 1.));
    c = mix(earth, moss, smoothstep(.3, .62, g.r * .9 + mid * .5 + big * .22 + fine * .2 - .16)); c *= mix(1., .5, smoothstep(.35, 1., g.r));
    if (k.a > .5 && k.r > .3) { c = mix(lin(vec3(.5, .45, .39)), lin(vec3(.83, .79, .7)), k.b) * (.85 + .3 * fine); }
    for (int i = 0; i < 8; i++) { float a = float(i) * .785; ao -= .075 * smoothstep(1., 12., up(p + vec2(cos(a), sin(a)) * 7.) - k.r); ao -= .035 * smoothstep(1., 5., up(p + vec2(cos(a), sin(a)) * 2.5) - k.r); }
  }
  float s = 1., top = k.r; for (int i = 1; i <= 26; i++) { float q = float(i) * 1.7; s = min(s, 1. - smoothstep(-.8 - q * .08, 1.4 + q * .05, up(p - vec2(${SUN}) * q) - top - q)); }
  o = flat_ ? vec4(c, mix(.32, 1., s)) : vec4(sqrt(c * ao), k.g > .5 ? (floor(k.b * 8.) + 1.) / 16. : 0.);   // and which stone this is
  o1 = vec4(n.xy * .5 + .5, s, z / 40.);
}`;
// The ground as it looks this instant: moving shadows, tracks, and the hand if one lies there.
// With a mask, only the stones the creature is beneath, drawn over it.
const LIE = `${HEAD}
in vec2 uv; out vec4 o; uniform sampler2D stuff, shape, tracks, gleam; uniform int mask; uniform vec4 mouth[4]; uniform vec4 lips[4]; uniform float dpr;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); if (mask >= 0) at.y = max(0, at.y - int(lips[0].w * dpr + .5)); vec4 q = texelFetch(stuff, at, 0), g = texelFetch(shape, at, 0); int id = int(q.a * 16. + .5);
  // Where the body goes in, the stone has a dark hollow beneath its edge. mouth: place and way in; lips: half width, depth, how open.
  vec2 M = vec2(uv.x, 1. - uv.y) * size; float hole = 0., depth = 0., brow = 0.;
  for (int i = 0; i < 4; i++) { if (lips[i].z < .02) continue; vec2 e = M - mouth[i].xy, d = mouth[i].zw; float a = dot(e, d), rough = (vn(M * .22) - .5) * 7., b = max(0., abs(d.x * e.y - d.y * e.x) + rough), w = lips[i].x * lips[i].z, D = lips[i].y * lips[i].z;
    float k = smoothstep(1.12, .72, pow(pow(b / w, 2.6) + pow(max(a, 0.) / D, 2.6), 1. / 2.6)) * step(-D * 1.6, a); if (k > hole) { hole = k; depth = clamp((a + 4.) / D, 0., 1.); }
    brow = max(brow, lips[i].z * smoothstep(1.5, .5, b / w) * smoothstep(-19., -1., a) * smoothstep(D, 0., a)); }
  bool rock = id > 0 && (mask < 0 || (mask >> id & 1) == 1);
  if (mask >= 0) { float dark = rock ? mix(.3, .93, smoothstep(0., .8, depth)) : .5 * brow; if (!rock) { if (dark < .01) discard; o = vec4(0., 0., 0., dark); return; } if (hole > .98) { o = vec4(0., 0., 0., dark); return; } }
  vec4 h = above >= 0. ? texelFetch(mitt, at, 0) : vec4(0.); if (h.a > .995) { o = h; return; }
  vec2 G = vec2(uv.x, 1. - uv.y) * size, p = G + vec2(0., g.a * 40. * ${LIFT}); vec3 c = q.rgb * q.rgb, n = vec3(g.xy * 2. - 1., 0.); 
  if (id == 0) { vec2 e = vec2(1., 0.) / size, t = p / size; float k = texture(tracks, t).r; if (k > .003) { n.xy += vec2(texture(tracks, t + e.xy * vec2(1., 0.)).r - texture(tracks, t - e.xy * vec2(1., 0.)).r, texture(tracks, t + vec2(0., 1. / size.y)).r - texture(tracks, t - vec2(0., 1. / size.y)).r) * 1.5; c *= 1. - .3 * k; } }
  n = normalize(vec3(n.xy, sqrt(max(.05, 1. - dot(n.xy, n.xy))))); vec2 far = texture(gleam, uv).rg; float open = far.r, hush = 1. - .75 * far.g;
  vec3 r = c * (sunC * max(dot(n, normalize(vec3(-.42, -.6, 1.))), 0.) * g.b * mix(.12, 1., open) * hush + skyC * (n.z * .5 + .5) * mix(.55, 1., open) * (.4 + .6 * hush) + sunC * vec3(.04, .055, .03) * (1. - n.z));
  if (rock) r *= mix(1., .05, hole); else r *= 1. - .62 * brow;
  if (mask >= 0) { float dark = mix(.3, .93, smoothstep(0., .8, depth)), k = 1. - hole; o = vec4(film(r) * k, mix(dark, 1., k)); return; }
  o = vec4(film(r) * (1. - h.a) + h.rgb, 1.);
}`;
// How much sun reaches the ground, and how much the hand keeps from it. Soft, so a quarter of the points will do.
const REACH = `${HEAD}
in vec2 uv; out vec4 o; uniform sampler2D shape;
void main() {
  vec2 G = vec2(uv.x, 1. - uv.y) * size; float z = texture(shape, uv).a * 40., open = 0.; vec2 p = G + vec2(0., z * ${LIFT});
  for (int i = 0; i < 8; i++) { float a = float(i) * 2.4, r = sqrt(float(i) + .5) * 1.9; open += lit(vec3(p + vec2(cos(a), sin(a)) * r, z), 2.); } o = vec4(open / 8., palmShade(G), 0., 1.);
}`;
// The hand: the photograph on a net whose fingers can bend.
const MITT = `${HEAD}
uniform vec4 grip, flex, spread; uniform vec2 thumb; out vec2 uv; out float curl;
void main() {
  int q = gl_VertexID / 6, c = gl_VertexID % 6; vec2 I = (vec2(q % 48, q / 48) + vec2(c == 1 || c == 2 || c == 4, c == 2 || c == 4 || c == 5)) / vec2(48., 90.); uv = I; I *= vec2(626., 1194.); vec2 m = I; curl = 0.;
  float b[5] = float[5](246., 356., 447., 520., 616.), base[4] = float[4](392., 396., 402., 452.), tip[4] = float[4](75., 8., 65., 178.);
  for (int i = 0; i < 4; i++) { float f = clamp((base[i] - I.y) / (base[i] - tip[i]), 0., 1.05), w = smoothstep(b[i] - 7., b[i] + 7., I.x) * (1. - smoothstep(b[i + 1] - 7., b[i + 1] + 7., I.x)); m += w * vec2(spread[i] * f * 24., flex[i] * f * f * 40.); curl += w * flex[i] * f; }
  float t = clamp((240. - I.x) / 230., 0., 1.) * smoothstep(760., 600., I.y); m += vec2(thumb.y * 20., -thumb.x * 26.) * t * t; curl += thumb.x * t * .5;
  m = (m - vec2(411., 8.)) * grip.w; float s = sin(grip.z), k = cos(grip.z); vec2 p = (grip.xy + vec2(m.x * k - m.y * s, m.x * s + m.y * k)) / size * 2. - 1.; gl_Position = vec4(p.x, -p.y, 0., 1.);
}`;
const SKINNED = `${HEAD}
in vec2 uv; in float curl; out vec4 o; uniform sampler2D palm; uniform vec4 beast[${NEAR}]; uniform float dpr;
void main() {
  vec4 q = texture(palm, uv); vec3 c = lin(q.rgb); vec2 G = vec2(gl_FragCoord.x, size.y * dpr - gl_FragCoord.y) / dpr; float dent = 0., lip = 0., near = 1e3;
  for (int i = 0; i < ${N}; i++) { vec4 s = beast[i]; if (s.w <= 0.) continue; vec2 e = G - s.xy; float d = length(e) - s.w; near = min(near, d); lip = max(lip, exp(-pow((d - 6.) / 3.6, 2.)) * clamp(dot(normalize(e + 1e-3), normalize(vec2(-.42, -.6))) * .7 + .1, -.3, 1.)); }
  dent = exp(-max(near, 0.) * .22);                                                            // flesh gives way under the weight, and swells beside it
  c *= 1. - vec3(.5, .62, .62) * dent; c *= 1. + .16 * lip; c *= 1. - clamp(curl, -.5, 1.) * .3;
  c = mix(c, c * vec3(1.05, .9, .88), smoothstep(26., 4., near) * .5);
  o = vec4(pow(clamp(c * (sunC * .44 + skyC * .52), 0., 1.), vec3(1. / 2.2)), 1.) * q.a;
}`;
// Small round things: shade under a foot, a print, a loose pebble.
const DAB = `${HEAD}
layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform float dpr; uniform bool flip; out vec4 B; out float k; out vec2 at;
void main() { B = b; k = a.w; at = a.xy; vec2 p = a.xy / size * 2. - 1.; gl_Position = vec4(p.x, flip ? -p.y : p.y, 0., 1.); gl_PointSize = max(1., a.z * 2. * dpr); }`;
const DOT = `${HEAD}
in vec4 B; in float k; in vec2 at; out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.; float d = length(q); if (d > 1.) discard; int m = int(B.a + .5);
  if (m == 0) o = vec4(vec3(.02, .015, .01), 1.) * k * pow(1. - d * d, 1.6);
  else if (m == 1) { if (above >= 0. && textureLod(mitt, vec2(at.x, size.y - at.y) / size, 0.).a > .5) discard; vec2 e = q / .86; float z = sqrt(max(0., 1. - dot(e, e))); vec3 n = normalize(vec3(e, z + .15)), c = lin(B.rgb) * (.8 + .4 * vn(q * 3. + k * 50.)); float s = lit(vec3(at, 2.), 2.); o = vec4(film(c * (sunC * max(dot(n, normalize(vec3(-.42, -.6, 1.))), 0.) * s + skyC * (n.z * .4 + .6))), 1.) * smoothstep(.88, .78, d); }
  else o = vec4(k * smoothstep(1., .3, d));
}`;
const FADE = `#version 300 es
precision highp float; out vec4 o; void main() { o = vec4(1. / 255.); }`;
// Leaves so close to the eye that they are only a blur.
const BLUR = `${HEAD}
in vec2 uv; out vec4 o; uniform sampler2D front; void main() { vec4 s = vec4(0.); for (int i = 0; i < 20; i++) { float a = float(i) * 2.4, r = sqrt(float(i) + .5) * 2.6; s += texture(front, uv + vec2(cos(a), sin(a)) * r * 5. / size); } o = s / 20. * .96; }`;
const LAST = `${HEAD}
in vec2 uv; out vec4 o; uniform sampler2D haze, soft; void main() { vec4 a = texture(haze, uv), b = texture(soft, uv); o = a + b * (1. - a.a); }`;
// Sun through leaves far above, swaying; it falls on everything, the creature too.
const AIR = `${HEAD}
in vec2 uv; out vec4 o; uniform vec4 beast[${NEAR}];
void main() {
  vec2 p = vec2(uv.x, 1. - uv.y) * size; float a = n4(p * .23 + vec2(sin(time * .31) * 5., time * .9), 0), b = n4(p * .41 + vec2(-time * .7, cos(time * .27) * 6.), 1);
  float leaf = smoothstep(.36, .66, a * .62 + b * .38), rim = length((uv - .5) * vec2(1., .9)); float dark = (1. - leaf) * .3 + smoothstep(.35, .75, rim) * .25;
  dark *= 1. - .6 * night;
  if (texture(press, p / size).w > .1) {                                                       // leaf shade lies along the curve of its back
    float z = -1., in_ = 0.; for (int i = 0; i < ${TRUNK}; i++) { vec4 s = beast[i]; if (s.w <= 0.) continue; float d = length(p - s.xy + vec2(0., s.z * ${LIFT})) / s.w; if (d < 1.15) { z = max(z, s.z + 2.5 * sqrt(max(0., 1. - d * d))); in_ = max(in_, smoothstep(1.15, .9, d)); } }
    if (z > 0.) { vec3 q = vec3(p.x, p.y + z * ${LIFT}, z); float l = 0.; for (int i = 0; i < 6; i++) { float e = float(i) * 2.4; l += lit(q + vec3(cos(e), sin(e), 0.) * (1. + float(i) * .4), 3.); } dark = dark + (1. - dark) * (1. - l / 6.) * .42 * in_ * (1. - .7 * night); }
  }
  o = vec4(vec3(.015, .05, .06) * dark + sunC * vec3(.55, .52, .4) * leaf * .055 * (1. - night) * smoothstep(.9, .1, length(uv - vec2(.25, .9))), dark);
}`;
const MOTE = `${HEAD}
out float glow; flat out float fly; uniform float dpr;
float h(float n) { return fract(sin(n * 91.7) * 43758.5); }
void main() { float i = float(gl_VertexID), s = h(i + 9.); vec2 p = fract(vec2(h(i), h(i + 3.)) + vec2(time * (.004 + .006 * s), sin(time * .17 + i) * .02 - time * .002)); fly = i < 17. ? night : 0.; if (fly > .01) p = fract(vec2(h(i), h(i + 3.)) + vec2(sin(time * .13 + i * 7.) * .09 + sin(time * .37 + i) * .02, cos(time * .11 + i * 5.) * .08 + sin(time * .5 + i * 2.) * .015)); glow = (.35 + .65 * h(i + 5.)) * (.5 + .5 * sin(time * (.4 + s) + i * 4.)); gl_Position = vec4(p * 2. - 1., 0., 1.); gl_PointSize = (3. + 5. * s + fly * 26.) * dpr; if (fly > .01) glow = fly * pow(max(0., sin(time * (.5 + s * .5) + i * 9.)), 3.); else glow *= 1. - night * .8; }`;
const GLOW = `#version 300 es
precision highp float; in float glow; flat in float fly; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.; if (fly > .01) { o = vec4((vec3(.62, 1., .22) * pow(max(0., 1. - d), 3.) * .3 + vec3(1., 1., .7) * smoothstep(.13, .05, d)) * glow, 0.); return; } o = vec4(vec3(1., .95, .72) * pow(max(0., 1. - d), 2.2) * glow * .7, 0.); }`;

// ---------- the day ----------
// hour (0..1), light of the sun or moon, light of the sky, night, dew
const DAY = [
  [0, [1.45, .98, .66], [.33, .37, .5], .15, 1], [.15, [1.83, 1.65, 1.29], [.347, .446, .508], 0, .85], [.4, [1.98, 1.86, 1.58], [.38, .47, .53], 0, 0], [.6, [2.05, 1.3, .66], [.32, .33, .42], 0, 0],
  [.72, [.95, .46, .4], [.24, .25, .43], .5, 0], [.8, [.15, .23, .43], [.07, .115, .23], 1, .2], [.93, [.15, .23, .43], [.07, .115, .23], 1, .7], [1, [1.45, .98, .66], [.33, .37, .5], .15, 1],
];
const LENGTH = 480;                             // seconds from one dawn to the next; the bright hours pass quicker, because it sleeps through them
const sky = { hour: .57, hurry: null, sun: [], air: [], night: 0, dew: 0, told: '', at: -1e9 };
function pass(dt, now) {
  if (sky.hurry !== null) { const left = ((sky.hurry - sky.hour) % 1 + 1) % 1; if (left < .003 || left > .9) sky.hurry = null; else sky.hour += min(left, dt * .075); }
  sky.hour = (sky.hour + dt / LENGTH * (sky.hour > .1 && sky.hour < .6 ? 1.6 : .727)) % 1; const i = DAY.findIndex(d => d[0] > sky.hour), a = DAY[i - 1], b = DAY[i], t = step(a[0], b[0], sky.hour);
  sky.sun = blend(a[1], b[1], t); sky.air = blend(a[2], b[2], t); sky.night = mix(a[3], b[3], t); sky.dew = mix(a[4], b[4], t);
  C.sky = { warm: sky.sun.map((v, i) => v / [1.83, 1.65, 1.29][i]), cool: sky.air.map((v, i) => v / [.347, .446, .508][i]), shade: 1 - .35 * sky.night, glow: 0,   // here the tattoo is only ink: it is lit, and gives no light
    awake: max(1 - step(.93, 1.08, sky.hour < .5 ? sky.hour + 1 : sky.hour), step(.56, .7, sky.hour)) * .92 + .08 };   // when small things are about, and so is the creature
  if (now - sky.at > 900) {                     // the creature reads the light off the page itself
    sky.at = now; const f = c => 'rgb(' + c.map((v, i) => Math.round(255 * pow(clamp(pow(v, 2.2) * (sky.sun[i] * .75 + sky.air[i]) / [1.72, 1.68, 1.48][i]), 1 / 2.2))).join(' ') + ')', page = f(hue('#97a56c'));
    if (page !== sky.told) { sky.told = page; document.body.style.background = page; document.body.style.setProperty('--crumb', f(hue('#f3e7c0'))); }
  }
}

// ---------- the living part ----------
const floorCanvas = document.createElement('canvas'), canvas = document.createElement('canvas'), glass = document.createElement('div'), things = document.createElement('div'), stage = new OffscreenCanvas(1, 1);   // one painter, whose pictures are handed to the canvas below the creature and to the one above it
const below = floorCanvas.getContext('bitmaprenderer', { alpha: false }), upper = canvas.getContext('bitmaprenderer');
glass.className = 'glass'; canvas.style.zIndex = 2147483647; document.body.append(things, floorCanvas);
const calm = matchMedia('(prefers-reduced-motion: reduce)'), COMB = 128, TOOTH = 3.5, beast = new Float32Array(NEAR * 4);
let g, pro, buf, tex, field, fw, fh, dpr, share = 1, samples = 4, slow = 0, crumbs = [], loose = [], mouse = { x: -1e4, y: -1e4, vx: 0, vy: 0, t: 0 };
let comb = new Float32Array(COMB * COMB * 4), combX = 0, combY = 0, shades = [], prints = [], hidden = 0;

function furnish() {                             // what the creature feels: stones to climb or hide under, crumbs to find
  const r = dice(19); things.replaceChildren(); crumbs.forEach(e => e.remove()); crumbs = []; loose = []; place(0, 0);
  for (const s of stones) { const e = document.createElement('div'), m = min(s.w, s.h) * .09; e.className = 'rock'; e.dataset.i = s.i; e.style.cssText = `left:${s.x + m}px;top:${s.y + m}px;width:${s.w - 2 * m}px;height:${s.h - 2 * m}px;border-radius:${s.r - m}px`; things.append(e); }
  for (let k = 0; k < 1500 && crumbs.length < 6; k++) {
    const x = 40 + r() * (W - 80), y = 40 + r() * (H - 80), [u, v] = within(x, y); if (thick(x, y) > .25 || inside(x, y, 14) || v > -70 && abs(u - 330) < 340) continue;
    const e = document.createElement('div'); e.className = 'crumb'; e.textContent = [', .', '; ,', '. !', ': .', '? ,'][floor(r() * 5)]; e.style.cssText = `left:${x}px;top:${y}px;transform:rotate(${r() * 360}deg);z-index:1`; document.body.append(e); crumbs.push(e);
  }
  for (let k = 0; k < 3000 && loose.length < 90; k++) { const x = r() * W, y = r() * H; if (thick(x, y) > .3 || inside(x, y, 6)) continue; loose.push({ x, y, vx: 0, vy: 0, r: 1.7 + pow(r(), 3) * 3, tone: blend(hue('#8b7d6b'), hue('#d8cfba'), r()), seed: r() }); }
}

const TEXTURES = ['grain', 'soil', 'press', 'veil', 'raise', 'life', 'mitt', 'comb', 'stuff', 'shape', 'tracks', 'palm', 'front', 'gleam'];
function start() {
  dpr = min(devicePixelRatio || 1, 1.75); samples = dpr > 1.5 ? 2 : 4;
  g ||= stage.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
  plan(); furnish();
  if (!g) return;
  const make = (v, f) => {
    const p = g.createProgram(); for (const [k, src] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const s = g.createShader(k); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(s)); g.attachShader(p, s); }
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw new Error(g.getProgramInfoLog(p)); const at = {}; return { p, at: n => at[n] ??= g.getUniformLocation(p, n) };
  };
  if (!pro) {
    pro = { grow: make(GROW, SHADE), earth: make(FULL, EARTH), air: make(FULL, AIR), lie: make(FULL, LIE), mote: make(MOTE, GLOW), mitt: make(MITT, SKINNED), dab: make(DAB, DOT), fade: make(FULL, FADE), blur: make(FULL, BLUR), reach: make(FULL, REACH), last: make(FULL, LAST), none: g.createVertexArray(), dots: g.createVertexArray(), dotData: g.createBuffer(), into: g.createFramebuffer(), depth: g.createRenderbuffer(), fine: g.createFramebuffer(), edge: g.createRenderbuffer(), deep: g.createRenderbuffer() };
    g.bindVertexArray(pro.dots); g.bindBuffer(g.ARRAY_BUFFER, pro.dotData); for (const k of [0, 1]) { g.enableVertexAttribArray(k); g.vertexAttribPointer(k, 4, g.FLOAT, false, 32, k * 16); }
  }
  if (tex) { for (const t of Object.values(tex)) g.deleteTexture(t); for (const b of buf) { g.deleteBuffer(b.b); g.deleteVertexArray(b.v); } }
  const cw = stage.width = Math.round(W * dpr), ch = stage.height = Math.round(H * dpr);
  const image = (w, h, inner, format, type, data, wrap = g.CLAMP_TO_EDGE, filter = g.LINEAR) => {
    const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, inner, w, h, 0, format, type, data);
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, filter], [g.TEXTURE_MAG_FILTER, filter], [g.TEXTURE_WRAP_S, wrap], [g.TEXTURE_WRAP_T, wrap]]) g.texParameteri(g.TEXTURE_2D, k, v); return t;
  }, plain = (w, h, filter, data = null) => image(w, h, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, data, g.CLAMP_TO_EDGE, filter);
  g.activeTexture(g.TEXTURE15);                 // a spare place, so that nothing in use is disturbed
  fw = Math.ceil(W / CELL); fh = Math.ceil(H / CELL); field = new Float32Array(fw * fh * 4);
  const lw = W >> 2, lh = H >> 2, life = new Uint8Array(lw * lh * 4); for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) life[(y * lw + x) * 4] = 255 * thick((x + .5) * W / lw, (y + .5) * H / lh);
  tex = {
    grain: image(GRAIN, GRAIN, g.RGBA16F, g.RGBA, g.FLOAT, grain, g.REPEAT), press: image(fw, fh, g.RGBA16F, g.RGBA, g.FLOAT, field), comb: image(COMB, COMB, g.RGBA16F, g.RGBA, g.FLOAT, comb), raise: image(W, H, g.RGBA16F, g.RGBA, g.FLOAT, raise),
    life: plain(lw, lh, g.LINEAR, life), soil: plain(W >> 1, H >> 1), stuff: plain(cw, ch, g.NEAREST), shape: plain(cw, ch, g.NEAREST), tracks: plain(W, H), mitt: plain(cw, ch), front: plain(W >> 3, H >> 3), soft: plain(W >> 3, H >> 3), haze: plain(W, H), gleam: plain(W, H), palm: plain(1, 1, g.LINEAR, new Uint8Array(4)),
    veil: image(W, H, g.DEPTH_COMPONENT24, g.DEPTH_COMPONENT, g.UNSIGNED_INT, null),
  };
  g.bindTexture(g.TEXTURE_2D, tex.mitt); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); if (hand.ready) feel();
  g.bindTexture(g.TEXTURE_2D, tex.veil); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_FUNC, g.LEQUAL);
  g.bindRenderbuffer(g.RENDERBUFFER, pro.depth); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT16, W >> 3, H >> 3);
  smooth();
  buf = plant().map((d, i) => {
    const v = g.createVertexArray(), b = g.createBuffer(); g.bindVertexArray(v); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, d, g.STATIC_DRAW);
    for (let k = 0; k < 4; k++) { g.enableVertexAttribArray(k); g.vertexAttribPointer(k, 4, g.FLOAT, false, ROW * 4, k * 16); g.vertexAttribDivisor(k, 1); }
    return { v, b, n: d.length / ROW, rows: i ? 9 : 6 };
  });
  pass(0, performance.now());
  // What the ground is made of: once small, for the plants to stand on, once in full, to be lit in every frame.
  g.disable(g.DEPTH_TEST); g.disable(g.BLEND); onto_([tex.soil], W >> 1, H >> 1); full(pro.earth, 0, ['soil'], q => g.uniform1i(q.at('flat_'), 1));
  onto_([tex.stuff, tex.shape], cw, ch); full(pro.earth, 0, ['stuff', 'shape'], q => g.uniform1i(q.at('flat_'), 0));
  onto_([tex.tracks], W, H); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); onto_(null);
}

// Plants are drawn with several samples per point, for clean blades; nothing else needs it.
function smooth() {
  const w = stage.width, h = stage.height; g.bindFramebuffer(g.FRAMEBUFFER, pro.fine);
  for (const [rb, kind, at] of [[pro.edge, g.RGBA8, g.COLOR_ATTACHMENT0], [pro.deep, g.DEPTH_COMPONENT24, g.DEPTH_ATTACHMENT]]) { g.bindRenderbuffer(g.RENDERBUFFER, rb); g.renderbufferStorageMultisample(g.RENDERBUFFER, samples, kind, w, h); g.framebufferRenderbuffer(g.FRAMEBUFFER, at, g.RENDERBUFFER, rb); }
  g.bindFramebuffer(g.FRAMEBUFFER, null);
}
// Paint into textures, or with null onto the canvas.
function onto_(list, w = stage.width, h = stage.height, depth = null) {
  g.bindFramebuffer(g.FRAMEBUFFER, list ? pro.into : null); g.viewport(0, 0, w, h); if (!list) return;
  for (const i of [0, 1]) g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, list[i] || null, 0);
  g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, depth === 'own' ? pro.depth : null); if (depth !== 'own') g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, depth, 0);
  g.drawBuffers(list.length ? list.map((_, i) => g.COLOR_ATTACHMENT0 + i) : [g.NONE]);
}
function use(q, time, skip = []) {
  g.useProgram(q.p); g.uniform2f(q.at('size'), W, H); g.uniform1f(q.at('time'), time); g.uniform3fv(q.at('sunC'), sky.sun); g.uniform3fv(q.at('skyC'), sky.air); g.uniform1f(q.at('night'), sky.night); g.uniform1f(q.at('dew'), sky.dew);
  g.uniform1f(q.at('above'), hand.out && hand.ready ? hand.z : -1); g.uniform1f(q.at('dpr'), dpr); g.uniform4fv(q.at('beast'), beast);
  if (q === pro.last) { ['haze', 'soft'].forEach((k, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, tex[k]); g.uniform1i(q.at(k), i); }); return; }
  TEXTURES.forEach((k, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, skip.includes(k) ? null : tex[k]); const at = q.at(k); if (at) g.uniform1i(at, i); });
}
function full(q, time, skip, more) { use(q, time, skip); more?.(q); g.bindVertexArray(pro.none); g.drawArrays(g.TRIANGLES, 0, 3); }
function grow(time, cast, front) {
  const q = pro.grow; use(q, time, cast ? ['veil'] : front ? ['front'] : []); g.uniform1i(q.at('casting'), cast ? 1 : 0); g.uniform1f(q.at('wind'), calm.matches ? .25 : 1); g.uniform3f(q.at('combAt'), combX * TOOTH, combY * TOOTH, COMB * TOOTH);
  buf.forEach((b, i) => { if ((i === 2) !== !!front) return; g.uniform1f(q.at('rows'), b.rows); g.bindVertexArray(b.v); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, b.rows * 2, i ? b.n : floor(b.n * share)); });
}
function dots(list, flip, time, skip) {          // each: x, y, radius, strength, r, g, b, kind
  if (!list.length) return; const d = new Float32Array(list.flat()); use(pro.dab, time, skip); g.uniform1i(pro.dab.at('flip'), flip ? 1 : 0); if (!flip) g.uniform1f(pro.dab.at('dpr'), 1);
  g.bindVertexArray(pro.dots); g.bindBuffer(g.ARRAY_BUFFER, pro.dotData); g.bufferData(g.ARRAY_BUFFER, d, g.DYNAMIC_DRAW); g.drawArrays(g.POINTS, 0, list.length);
}

// ---------- the hand that brings it ----------
// It slides in with the creature on its palm, rests on the ground, waits until the last leg has stepped off, or until you take the creature from it, and leaves.
const TIP = [411, 8], LANES = [246, 356, 447, 520, 616];   // the tip of the middle finger in the picture; where fingers begin and end
const hand = { x: 0, y: 0, a: -.1, s: .5, z: 0, out: false, ready: false, at: 0, state: '', bend: [.4, .34, .38, .5], pull: [0, 0, 0, 0], side: [0, 0, 0, 0], drift: [0, 0, 0, 0], thumb: [.5, 0], load: 0 }, arm = new Image();
let flesh = null;                               // where the picture has skin, a quarter of its size
const onto = (u, v) => { const c = cos(hand.a), q = sin(hand.a), x = (u - TIP[0]) * hand.s, y = (v - TIP[1]) * hand.s; return [hand.x + x * c - y * q, hand.y + x * q + y * c]; };
const within = (x, y) => { const c = cos(hand.a), q = sin(hand.a), dx = (x - hand.x) / hand.s, dy = (y - hand.y) / hand.s; return [dx * c + dy * q + TIP[0], dy * c - dx * q + TIP[1]]; };
const skinAt = (x, y) => { const [u, v] = within(x, y), i = floor(u / 4), j = floor(v / 4); return flesh && i >= 0 && j >= 0 && i < 156 && j < 298 ? flesh[(j * 156 + i) * 4 + 3] > 120 : false; };
const onHand = p => { const [u, v] = within(p.x * SCALE, p.y * SCALE); return v > -10 && abs(u - TIP[0]) < 230; };
function feel() {
  if (!flesh) { const c = document.createElement('canvas'); c.width = 156; c.height = 298; const p = c.getContext('2d', { willReadFrequently: true }); p.drawImage(arm, 0, 0, 156, 298); flesh = p.getImageData(0, 0, 156, 298).data; }
  g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, tex.palm); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, arm); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
}
function place(out, now) {                      // out: 0 lying in the glade, 1 gone below the window
  const breath = sin(now / 1150); hand.s = .5 * clamp(big, .7, 1.2) * (1 + .035 * min(1, out * 2) + .0035 * breath - .004 * hand.load); const long = (1194 - TIP[1]) * hand.s, y = max(H * .53, H - long * .96), away = (H - y + 90) * out, sway = sin(now / 900) * 1.6 * min(1, out * 6) + sin(now / 2300) * .5;
  hand.x = W * .56 - sin(hand.a) * away + sway; hand.y = y + cos(hand.a) * away + breath * .35; hand.z = 46 * min(1, out * 1.6);
}
// Fingers are springs: they open as the hand comes to rest, give under weight, and jump when feet tickle them.
function flex(dt, now) {
  const rest = hand.state === 'coming' ? min(1, hand.z / 30) * .5 : hand.state === 'leaving' ? .55 : .04, t = now / 1000, on = [0, 0, 0, 0]; let load = 0;
  for (const p of C.live?.body.seg || []) { const [u, v] = within(p.x * SCALE, p.y * SCALE); if (v < 0 || v > 1194) continue; load += 1 / N; for (let i = 0; i < 4; i++) if (v < 400 && u > LANES[i] && u < LANES[i + 1]) on[i] += .02; }
  hand.load += (load - hand.load) * min(1, dt * 4);
  for (let i = 0; i < 4; i++) {
    const want = rest * [.9, .75, .85, 1.1][i] + on[i] + .025 * sin(t * .9 + i * 1.3);
    hand.pull[i] += ((want - hand.bend[i]) * 60 - hand.pull[i] * 7) * dt; hand.bend[i] += hand.pull[i] * dt; hand.drift[i] += (([-.12, 0, .06, .16][i] * (1 - rest) - hand.side[i]) * 50 - hand.drift[i] * 7) * dt; hand.side[i] += hand.drift[i] * dt;
  }
  hand.thumb[1] += ((rest * .8 + .05 * sin(t * .7) - hand.thumb[0]) * 40 - hand.thumb[1] * 7) * dt; hand.thumb[0] += hand.thumb[1] * dt;
}
function tickle(x, y) { const [u, v] = within(x, y); for (let i = 0; i < 4; i++) if (v < 395 && u > LANES[i] && u < LANES[i + 1] && Math.random() < .22) { hand.pull[i] += .35 + Math.random() * .8; hand.drift[i] += Math.random() * .8 - .4; } if (v > 520 && Math.random() < .01) hand.thumb[1] += 1; }
function bring(live) {
  const { body, reflex, terrain } = live, update = terrain.update, near = terrain.near; let lifted = false, gone = false;   // you hold it, or it is in the air; it is no longer the hand's
  hand.out = true; hand.state = 'coming'; hand.at = 0; place(1, 0);
  const [hx, hy] = onto(414, 330), n = new C.Body(terrain, hx / SCALE, hy / SCALE, hand.a - PI / 2); Object.assign(body, n);
  reflex.fright = 0; reflex.energy = 1; terrain.near = () => [];                              // on a hand there are no stones to feel
  reflex.step = (...now) => {
    if (body.held >= 0) return C.Reflex.prototype.step.apply(reflex, now);                     // between your fingers it struggles as ever
    const h = body.seg[0]; if (hand.state !== 'walking') return { turn: 0, speed: 0 };
    const [, v] = within(h.x * SCALE, h.y * SCALE), [x, y] = onto(TIP[0], v - 150), free = v < 0;
    const want = free ? -.55 : atan2(y / SCALE - h.y, x / SCALE - h.x);
    return { turn: clamp(C.wrap(want - h.a) * 3.5, free ? -.55 : -1.6, free ? .55 : 1.6), speed: 78 };
  };
  const ACROSS = new Set(['x', 'ox', 'lx', 'ox0']), DOWN = new Set(['y', 'oy', 'ly', 'oy0']);
  const carry = (dx, dy) => { dx /= SCALE; dy /= SCALE; for (const p of [...body.seg, ...body.legs, ...body.antennae.flatMap(w => w.pts), ...body.prongs.flatMap(w => w.pts)]) for (const k in p) if (typeof p[k] === 'number') { if (ACROSS.has(k)) p[k] += dx; else if (DOWN.has(k)) p[k] += dy; } };
  const free = () => { gone = true; delete reflex.step; terrain.near = near; for (const p of body.seg) p.rel.clear(); };
  // Run before each step of the creature, so that hand and passenger move as one.
  terrain.update = now => {
    hand.at ||= now; const t = (now - hand.at) / 1000, x = hand.x, y = hand.y;
    // Taken off the palm: carried or thrown clear of the hand it is free. Put back, it walks on.
    if (body.held >= 0 && !gone) lifted = true;
    if (lifted && !gone) {
      const on = body.seg.filter(onHand).length;
      if (!on || !body.airborne && on < N / 2) free(); else if (!body.airborne) { lifted = false; if (hand.state === 'walking') hand.at = now; }
    }
    if (hand.state === 'coming') {
      const k = clamp(t / 2.4); place(pow(1 - k, 3), now); if (!lifted) carry(hand.x - x, hand.y - y);
      if (t > (gone ? 2.4 : 3.1)) { hand.state = 'walking'; hand.at = now; }
    } else if (hand.state === 'walking') {
      place(0, now);
      if (gone) { hand.state = 'leaving'; hand.at = now; }
      else if (!lifted && (body.seg.every(p => !onHand(p)) && within(body.seg[N - 1].x * SCALE, body.seg[N - 1].y * SCALE)[1] < -80 || t > 14)) { free(); hand.state = 'leaving'; hand.at = now; }
    } else {
      const k = clamp((t - .35) / 1.7); place(k * k * (2 - k), now);
      if (k >= 1) { hand.out = false; hand.state = 'gone'; terrain.update = update; }
    }
    update.call(terrain, now);
  };
}

// ---------- under stones ----------
// Where along its length does the body pass beneath the edge of a stone? There the stone is hollow, and rides up a little.
const mouths = [], gape = new Float32Array(16), brim = new Float32Array(16); let heave = 0;
function burrow(dt, now) {
  const b = C.live?.body, found = [];
  if (b && b.held < 0 && !hand.out) {
    const s = b.seg, way = p => [...p.rel].find(([st, w]) => w < 0 && st.el?.dataset.i)?.[0], h = s[0], e = s[N - 1];
    const line = [[C.loc(h, 62, 0), h], [C.loc(h, 34, 0), h], ...s.map(p => [p, p]), [C.loc(e, -45, 0), e], [C.loc(e, -85, 0), e]].map(([q, p]) => ({ x: q.x * SCALE, y: (q.y - (p.h ?? 0) * LIFT) * SCALE, r: C.girth(p.i) * SCALE, st: way(p) }));
    for (let i = 0; i < line.length - 1 && found.length < 4; i++) {
      const p = line[i], q = line[i + 1], st = p.st || q.st; if (!st) continue; const n = Math.ceil(hypot(q.x - p.x, q.y - p.y) / 1.5); let was = behind(p.x, p.y);
      for (let k = 1; k <= n; k++) { const x = mix(p.x, q.x, k / n), y = mix(p.y, q.y, k / n), is = behind(x, y); if (is !== was) { const l = hypot(q.x - p.x, q.y - p.y) || 1, d = is ? 1 : -1; found.push({ x, y, dx: (q.x - p.x) / l * d, dy: (q.y - p.y) / l * d, r: max(9, (p.r + q.r) / 2), st, front: i }); was = is; } }
    }
  }
  for (const m of mouths) m.on = false;
  for (const f of found) {                       // an opening stays itself while the body slides through it
    const m = mouths.find(m => !m.on && m.st === f.st && hypot(m.x - f.x, m.y - f.y) < 40), k = min(1, dt * 14); if (!m) { if (mouths.length < 4) mouths.push({ ...f, on: true, k: 0 }); continue; }
    m.on = true; m.x = mix(m.x, f.x, k); m.y = mix(m.y, f.y, k); const dx = mix(m.dx, f.dx, k), dy = mix(m.dy, f.dy, k), l = hypot(dx, dy) || 1; m.dx = dx / l; m.dy = dy / l; m.r = mix(m.r, f.r, k);
  }
  for (const m of [...mouths]) { m.k += ((m.on ? 1 : 0) - m.k) * min(1, dt * (m.on ? 9 : 6)); if (!m.on && m.k < .03) mouths.splice(mouths.indexOf(m), 1); }
  const want = mouths.some(m => m.on) ? 1.6 + .7 * min(1, abs(b.speed) / 70) * sin(now / 95) : b?.seg.some(p => p.under) ? .8 : 0; heave += (want - heave) * min(1, dt * 7);
  gape.fill(0); brim.fill(0); mouths.forEach((m, i) => { gape.set([m.x, m.y, m.dx, m.dy], i * 4); brim.set([m.r + 11, 13, m.k, 0], i * 4); }); brim[3] = heave;
}

// ---------- touch ----------
// Bodies push the grass aside; it stands up again slowly.
function tread(dt) {
  const up = exp(-dt * .42), quick = exp(-dt * 5); for (let i = 0; i < field.length; i += 4) { field[i] *= up; field[i + 1] *= up; field[i + 2] *= up; field[i + 3] *= quick; }
  const push = (x, y, R, flat, k, ax = 0, ay = 0) => {
    for (let j = max(0, floor((y - R) / CELL)); j <= min(fh - 1, floor((y + R) / CELL)); j++) for (let i = max(0, floor((x - R) / CELL)); i <= min(fw - 1, floor((x + R) / CELL)); i++) {
      const dx = (i + .5) * CELL - x, dy = (j + .5) * CELL - y, d = hypot(dx, dy); if (d > R) continue;
      const o = (j * fw + i) * 4, w = pow(1 - d / R, .7), t = min(1, k * dt * w * 2), s = w * 1.05 / (d + 3);
      field[o] = mix(field[o], dx * s + ax * w, t); field[o + 1] = mix(field[o + 1], dy * s + ay * w, t); field[o + 2] = max(field[o + 2], flat * step(0, .75, w) * min(1, k * dt + field[o + 2]));
    }
  };
  const near = (x, y) => { for (let j = max(0, floor((y - 70) / CELL)); j <= min(fh - 1, floor((y + 90) / CELL)); j++) for (let i = max(0, floor((x - 70) / CELL)); i <= min(fw - 1, floor((x + 70) / CELL)); i++) field[(j * fw + i) * 4 + 3] = 1; };
  beast.fill(0); hidden = 0; const live = C.live;
  if (live) {
    const s = live.body.seg, tell = (k, x, y, z, r) => beast.set([x * SCALE, y * SCALE, z * SCALE, r * SCALE], k * 4);
    for (const p of s) {
      let under = false; for (const [st, way] of p.rel) if (way < 0) { under = true; if (st.el?.dataset.i) hidden |= 2 << +st.el.dataset.i; }
      p.under = under; if (under && !mouths.some(m => hypot(m.x - p.x * SCALE, m.y - p.y * SCALE) < 17)) continue;
      tell(p.i, p.x, p.y, (p.h ?? p.z) + 9, C.girth(p.i) * p.w + (p.i ? 1.5 : 3)); if (p.i % 2 === 0) near(p.x * SCALE, p.y * SCALE);
      if (p.z < 7 && !(hand.out && onHand(p))) push(p.x * SCALE, p.y * SCALE, 27, .9, 9);
      if (!p.i) { const q = C.loc(p, 24, 0); tell(N, q.x, q.y, (p.h ?? 0) + 7, 19); }
      if (p.i === N - 1) live.body.prongs.forEach((w, k) => { for (let j = 0; j < HORN; j++) { const q = w.pts[j + 1], t = (j + 1) / w.n; tell(TRUNK + k * HORN + j, q.x, q.y, ((p.h ?? 0) + 4) * (1 - t * .8) + sin(t * PI) * (4 + 5 * (w.up || 0)), 5.5 - 3 * t); } });   // only the horns part the grass, not the gap between them
    }
  }
  if (hand.out && hand.z < 30) {                 // the hand lies on the grass, and presses it outwards
    const k = 1 - hand.z / 30, j0 = max(0, floor((hand.y - 10) / CELL)), i0 = max(0, floor((hand.x - 260) / CELL)), i1 = min(fw - 1, floor((hand.x + 260) / CELL));
    for (let j = j0; j < fh; j++) for (let i = i0; i <= i1; i++) { const x = (i + .5) * CELL, y = (j + .5) * CELL; if (!skinAt(x, y)) continue; const o = (j * fw + i) * 4, u = (within(x, y)[0] - 430) / 200; field[o] = mix(field[o], clamp(u, -1, 1) * .8, k * .2); field[o + 1] = mix(field[o + 1], -.25, k * .2); field[o + 2] = max(field[o + 2], .95 * k); }
  }
  const v = hypot(mouse.vx, mouse.vy); if (v > 15) push(mouse.x, mouse.y, 40, min(.4, v / 1500), 7, mouse.vx / v * .7, mouse.vy / v * .7);
  g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, tex.press); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, fw, fh, g.RGBA, g.FLOAT, field);
}
// Every leg combs the grass. Blades it has dragged along slip off, and spring back past upright before they are still.
function stroke(dt) {
  const b = C.live?.body; if (!b) return; const n = COMB, m = b.seg[10], cx = floor(m.x * SCALE / TOOTH) - n / 2, cy = floor(m.y * SCALE / TOOTH) - n / 2;
  if (abs(cx - combX) > 9 || abs(cy - combY) > 9) {
    const dx = cx - combX, dy = cy - combY, next = new Float32Array(n * n * 4); if (abs(dx) < n && abs(dy) < n) for (let j = max(0, -dy); j < min(n, n - dy); j++) { const i0 = max(0, -dx), i1 = min(n, n - dx); next.set(comb.subarray(((j + dy) * n + i0 + dx) * 4, ((j + dy) * n + i1 + dx) * 4), (j * n + i0) * 4); }
    comb = next; combX = cx; combY = cy;
  }
  const h = min(dt, .034); for (let o = 0; o < comb.length; o += 4) { const x = comb[o], y = comb[o + 1], u = comb[o + 2], v = comb[o + 3]; if (abs(x) + abs(y) + abs(u) + abs(v) < .004) { comb[o] = comb[o + 1] = comb[o + 2] = comb[o + 3] = 0; continue; } const a = u + (-300 * x - 6.5 * u) * h, c = v + (-300 * y - 6.5 * v) * h; comb[o + 2] = a; comb[o + 3] = c; comb[o] = x + a * h; comb[o + 1] = y + c * h; }
  shades = []; const live = C.live, pace = min(1, abs(b.speed) / 160);
  for (const [k, l] of b.legs.entries()) {
    const p = b.seg[l.i], x = l.x * SCALE, y = l.y * SCALE, vx = (x - (l.px ?? x)) / dt, vy = (y - (l.py ?? y)) / dt, v = hypot(vx, vy), low = l.z - (p.floor ?? 0), down = l.was && !l.swing; l.px = x; l.py = y; l.was = l.swing;
    if (p.under || b.held >= 0) continue; const palm = hand.out && onHand(p) && skinAt(x, y), high = (p.floor ?? 0) * SCALE;
    if (low < 5) shades.push([x + .5, y - high * LIFT + .6, 2.5, .34 * (1 - max(0, low) / 5), 0, 0, 0, 0]);
    if (down) {
      const rock = high > 3 || inside(x, y, -3), d = thick(x, y); if (palm) tickle(x, y); else if (!rock && d < .75) prints.push([x, y, 1.9, .22 + Math.random() * .22, 0, 0, 0, 3]);
      C.sound?.step(palm ? 'skin' : rock ? 'stone' : d > .4 ? 'grass' : 'earth', x / W * 2 - 1, pace);
    }
    if (v > 25 && !palm && high < 3) {
      const ux = vx / v, uy = vy / v, hx = p.x * SCALE, hy = p.y * SCALE, amp = min(1.1, v / 260);
      for (let q = 0; q <= 4; q++) { const t = q * .15, i = floor((x + (hx - x) * t) / TOOTH - combX), j = floor((y + (hy - y) * t) / TOOTH - combY); for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) { const c = i + e, r = j + f; if (c < 0 || r < 0 || c >= n || r >= n) continue; const o = (r * n + c) * 4, w = e || f ? .3 : .6; comb[o] = mix(comb[o], ux * amp, w); comb[o + 1] = mix(comb[o + 1], uy * amp, w); comb[o + 2] *= .5; comb[o + 3] *= .5; } }
    }
  }
  for (const p of b.seg) {
    if (p.under || b.held >= 0) continue; const x = p.x * SCALE, y = (p.y - (p.floor ?? 0) * LIFT) * SCALE, r = C.girth(p.i) * SCALE; shades.push([x + 1, y + 2, r * 1.7, .3, 0, 0, 0, 0]);
  }
  // Loose stones roll away from whatever touches them.
  for (const q of loose) {
    if (b.held < 0) for (const p of b.seg) { if (p.under || p.z > 6) continue; const dx = q.x - p.x * SCALE, dy = q.y - p.y * SCALE, d = hypot(dx, dy) || 1, R = C.girth(p.i) * SCALE + q.r; if (d < R) { q.x += dx / d * (R - d) * .5; q.y += dy / d * (R - d) * .5; q.vx += dx / d * (R - d) * 9 + p.vx * SCALE * .04; q.vy += dy / d * (R - d) * 9 + p.vy * SCALE * .04; } }
    const v = hypot(q.vx, q.vy); if (v < .5) continue; const f = exp(-dt * (5 + 3 * q.r)), x = q.x + q.vx * dt, y = q.y + q.vy * dt; if (inside(x, y, q.r) || x < 14 || y < 14 || x > W - 14 || y > H - 14) { q.vx *= -.3; q.vy *= -.3; } else { q.x = x; q.y = y; } q.vx *= f; q.vy *= f;
  }
  g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, tex.comb); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, n, n, g.RGBA, g.FLOAT, comb);
}

let last = 0, lost = false, wait = 0, count = 0, wear = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = min(.05, (now - last) / 1000); last = now; if (!g || lost || dt <= 0) return;
  slow += ((dt > .021 ? 1 : 0) - slow) * .015; if (slow > .6 && (samples > 2 || share > .4)) { if (samples > 2) { samples = 2; smooth(); } else share *= .8; slow = 0; }   // rougher edges, then thinner grass, rather than a stutter
  const t = now / 1000; count++; pass(dt, now); if (hand.out) flex(dt, now); burrow(dt, now); tread(dt); stroke(dt); mouse.vx *= exp(-dt * 9); mouse.vy *= exp(-dt * 9);
  C.prey?.draw(); C.sound?.air(noise(W * .1 - t * 12.4, H * .1 - t * 4, 0), sky.night);
  g.disable(g.BLEND); g.disable(g.DEPTH_TEST); g.clearColor(0, 0, 0, 0);
  if (hand.out && hand.ready) {
    onto_([tex.mitt]); g.clear(g.COLOR_BUFFER_BIT); use(pro.mitt, t, ['mitt']); const q = pro.mitt;
    g.uniform4f(q.at('grip'), hand.x, hand.y, hand.a, hand.s); g.uniform4fv(q.at('flex'), hand.bend); g.uniform4fv(q.at('spread'), hand.side); g.uniform2fv(q.at('thumb'), hand.thumb); g.bindVertexArray(pro.none); g.drawArrays(g.TRIANGLES, 0, 48 * 90 * 6);
    g.activeTexture(g.TEXTURE15); g.bindTexture(g.TEXTURE_2D, tex.mitt); g.generateMipmap(g.TEXTURE_2D);
  }
  if (count % 2) { onto_([], W, H, tex.veil); g.enable(g.DEPTH_TEST); g.clear(g.DEPTH_BUFFER_BIT); grow(t, true); g.disable(g.DEPTH_TEST); }
  // Footprints, which the ground slowly forgets.
  g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); wear += dt;
  if (prints.length || wear > .35) { onto_([tex.tracks], W, H); if (wear > .35) { wear = 0; g.blendEquation(g.FUNC_REVERSE_SUBTRACT); full(pro.fade, t, ['tracks']); g.blendEquation(g.FUNC_ADD); } dots(prints, false, t, ['tracks']); prints = []; }
  // The ground, with all that lies on it, goes to the canvas beneath the creature.
  g.disable(g.BLEND); onto_([tex.gleam], W, H); full(pro.reach, t, ['gleam']); onto_(null); full(pro.lie, t, [], q => { g.uniform1i(q.at('mask'), -1); g.uniform4fv(q.at('mouth'), gape); g.uniform4fv(q.at('lips'), brim); }); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  dots(loose.flatMap(q => [[q.x + q.r * .5, q.y + q.r * .7, q.r * 1.5, .5, 0, 0, 0, 0], [q.x, q.y - q.r * .3, q.r * 1.15, q.seed, ...q.tone, 1]]), true, t); dots(shades, true, t); below.transferFromImageBitmap(stage.transferToImageBitmap());
  onto_([tex.front], W >> 3, H >> 3, 'own'); g.disable(g.BLEND); g.enable(g.DEPTH_TEST); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); grow(t, false, true);
  g.disable(g.DEPTH_TEST); onto_([tex.soft], W >> 3, H >> 3); full(pro.blur, t); onto_([tex.haze], W, H); full(pro.air, t);
  onto_(null); g.bindFramebuffer(g.FRAMEBUFFER, pro.fine); g.disable(g.DEPTH_TEST); g.disable(g.BLEND); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); if (hidden) full(pro.lie, t, [], q => { g.uniform1i(q.at('mask'), hidden); g.uniform4fv(q.at('mouth'), gape); g.uniform4fv(q.at('lips'), brim); }); g.enable(g.DEPTH_TEST); grow(t, false);
  g.invalidateFramebuffer(g.FRAMEBUFFER, [g.DEPTH_ATTACHMENT]); g.bindFramebuffer(g.READ_FRAMEBUFFER, pro.fine); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, null); g.blitFramebuffer(0, 0, stage.width, stage.height, 0, 0, stage.width, stage.height, g.COLOR_BUFFER_BIT, g.NEAREST); g.invalidateFramebuffer(g.READ_FRAMEBUFFER, [g.COLOR_ATTACHMENT0]); onto_(null);
  g.disable(g.DEPTH_TEST); g.enable(g.BLEND); full(pro.last, t); use(pro.mote, t); g.bindVertexArray(pro.none); g.drawArrays(g.POINTS, 0, 46); upper.transferFromImageBitmap(stage.transferToImageBitmap());
}
stage.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
stage.addEventListener('webglcontextrestored', () => { pro = tex = buf = null; start(); lost = false; });
addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(start, 180); });
addEventListener('pointermove', e => { const d = (e.timeStamp - mouse.t) / 1000; if (d > 0 && d < .1) { mouse.vx = (e.clientX - mouse.x) / max(d, .008); mouse.vy = (e.clientY - mouse.y) / max(d, .008); } mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = e.timeStamp; }, { passive: true });

// Two small switches on the glass: the next part of the day, and sound.
const panel = document.createElement('div'); panel.className = 'panel';
const button = (label, icon, act) => { const b = document.createElement('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>`; b.onclick = () => act(b); panel.append(b); return b; };
button('Next part of the day', '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>', () => { const from = (sky.hurry ?? sky.hour) + .02; sky.hurry = [.15, .4, .61, .72, .84].find(h => h > from) ?? .15; });
button('Sound', '<path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.500z"/><path class="waves" d="M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>', b => b.setAttribute('aria-pressed', C.sound.toggle())).setAttribute('aria-pressed', false);

pass(0, performance.now()); start();
arm.src = C.palm;
(async () => {
  await arm.decode().then(() => { hand.ready = !!g; if (g) feel(); }, () => {});              // without the picture it walks in by itself
  await C.arrive(false); document.documentElement.append(canvas, glass, panel);               // plants and glass lie above the creature
  // Among tall grass it is dim and damp.
  const air = C.live.climate, light = air.light, damp = air.damp, grass = (x, y) => x > 0 && y > 0 && x * SCALE < W && y * SCALE < H ? thick(x * SCALE, y * SCALE) : 0;
  air.light = (x, y, rel) => light.call(air, x, y, rel) * (1 - .6 * grass(x, y)); air.damp = (x, y, rel) => min(1, damp.call(air, x, y, rel) + .35 * grass(x, y));
  if (g) C.overlap = 18 / SCALE;                                                               // the stones hide it themselves: see LIE
  C.prey = new C.Prey(C.live.terrain, (x, y, m) => inside(x * SCALE, y * SCALE, m * SCALE), (x, y) => x < 0 || y < 0 || x * SCALE > W || y * SCALE > H ? 1 : 1 - thick(x * SCALE, y * SCALE));
  document.documentElement.append(C.prey.host);
  if (hand.ready) bring(C.live);
  requestAnimationFrame(frame);                                                               // after the creature's own clock, so nothing lags behind it
})();
C.garden = { hand, sky, pass, get share() { return share; }, get samples() { return samples; }, get gl() { return g; }, get count() { return buf.map(b => b.n); }, inside, thick };
})();
