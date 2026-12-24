'use strict';
// Terrarium: a small world seen from above. The ground and stones are painted once; every blade and
// leaf is a real curved strip, moved by the wind and pushed aside by the creature and the cursor.
// The plants are drawn over the creature, so it wades through them. Lengths are css pixels.
(() => {
const C = globalThis.__centipede, { SCALE, N } = C;
const { sin, cos, min, max, abs, hypot, floor, PI, exp, sqrt, pow, atan2 } = Math;
const LIFT = .55, SUN = [.42, .6];              // height moves things up the screen; shadows fall down and to the right
const CELL = 8, NEAR = 24;                      // size of a cell of trodden grass; points describing the creature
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
  return [new Float32Array(grass), new Float32Array(leaves)];
}

// ---------- shaders ----------
const HEAD = `#version 300 es
precision highp float; precision highp sampler2DShadow;
uniform vec2 size; uniform float time; uniform sampler2D grain, soil, press; uniform sampler2DShadow veil;
float n4(vec2 p, int c) { return clamp((texture(grain, p / 256.)[c] - .27) / .43, 0., 1.); }
float h2(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 film(vec3 c) { c *= 1.08; return pow(clamp(c * (1. + c * .18) / (1. + c * .42), 0., 1.), vec3(1. / 2.2)); }
float lit(vec3 p, float bias) { return texture(veil, vec3((p.xy + p.z * vec2(${SUN})) / size, 1. - (p.z + bias) / 200.)); }`;
const GROW = `${HEAD}
layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; layout(location=3) in vec4 d;
uniform float rows, wind; uniform bool casting; uniform vec4 beast[${NEAR}];
out vec3 P, Nn, col; out vec2 uv; out float sun, deep, gust; flat out float kind, close, seed;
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
  if (!casting) {
    vec2 way = normalize(vec2(1., .32)); float g = n4(p.xy * .2 - way * time * 13., 0), f = n4(p.xy * .75 - way * time * 34. + a.w * 9., 1);
    gust = smoothstep(.4, .95, g); vec2 m = (way * (g * 9. - 2.5 + (f - .5) * 6.) + vec2(-way.y, way.x) * (n4(p.yx * .5 + time * 11., 2) - .5) * 6.) * wind * min(k, 2.6) * (kind == 5. ? .15 : kind == 1. ? .45 : 1.);
    vec4 q = texture(press, a.xy / size); p.xy += m + q.xy * min(high, 34.) * (kind == 5. ? .3 : 1.); p.z = max(p.z - dot(m, m) * .012, .3) * (1. - .86 * q.z * (kind == 5. ? .4 : 1.));
    close = q.w;
  }
  sun = casting ? 1. : (lit(p, 3.) + lit(p + vec3(2.5, 1., 1.), 3.5) + lit(p + vec3(-2., 2., 1.), 3.5)) / 3.;
  if (!casting) sun *= texture(soil, vec2(a.x, a.y) / size).a;
  if (close > .02) for (int i = 0; i < ${NEAR}; i++) { vec4 s = beast[i]; if (s.w > 0.) sun *= mix(.45, 1., smoothstep(s.w * .5, s.w * 1.7, length(p.xy - s.xy - (s.z - p.z) * vec2(${SUN})))); }   // it throws its shadow on the grass
  P = p; Nn = n; uv = vec2(t, u); col = d.rgb; deep = clamp(p.z / d.w, 0., 1.);
  if (casting) { vec2 s = (p.xy + p.z * vec2(${SUN})) / size * 2. - 1.; gl_Position = vec4(s, 1. - p.z / 100., 1.); }
  else { vec2 s = vec2(p.x, p.y - p.z * ${LIFT}) / size * 2. - 1.; gl_Position = vec4(s.x, -s.y, 1. - p.z / 100., 1.); }
}`;
const SHADE = `${HEAD}
in vec3 P, Nn, col; in vec2 uv; in float sun, deep, gust; flat in float kind, close, seed; out vec4 o;
uniform bool casting; uniform vec4 beast[${NEAR}], grip, palmed; uniform sampler2D palm;
float skin(vec2 p, float blur) { p -= grip.xy; p = vec2(p.x * grip.z + p.y * grip.w, p.y * grip.z - p.x * grip.w) + palmed.xy; p /= vec2(626., 1194.); return p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1. ? 0. : textureLod(palm, p, blur).a; }
void main() {
  if (casting) { o = vec4(1.); return; }
  if (close > .02) { vec2 G = vec2(P.x, P.y - P.z * ${LIFT}); for (int i = 0; i < ${NEAR}; i++) { vec4 s = beast[i]; if (P.z < s.z + 5. && length(G - s.xy + vec2(0., s.z * ${LIFT})) < s.w) discard; } }   // the creature is in front of this
  float t = uv.x, u = abs(uv.y); vec3 n = normalize(Nn), l = normalize(vec3(-.42, -.6, 1.)), v = normalize(vec3(0., ${LIFT}, 1.)); if (n.z < 0.) n = -n;
  vec3 c = lin(col), ground = texture(soil, P.xy / size).rgb; float gloss = .12, thin = .5, ao = mix(.3, 1., pow(deep, .8));
  if (kind == 0.) { n = normalize(mix(n, vec3(0., 0., 1.), .45)); c = mix(mix(ground * vec3(.6, .72, .4), c * .5, .6), c, smoothstep(0., .55, t)); c = mix(c, c * vec3(1.45, 1.28, .95) + vec3(.03, .035, .0), t * t); c *= .88 + .24 * seed; gloss = .1; thin = .75; }
  else if (kind == 1.) {
    float vein = abs(fract(t * 7.5 - u * 1.5) - .5) * 2.; n = normalize(n + vec3(dFdx(vein), -dFdy(vein), 0.) * .35);
    c *= mix(.82, 1.08, smoothstep(0., .5, vein)); c = mix(c, lin(vec3(.78, .85, .56)), smoothstep(.07, .02, u) * .55 + smoothstep(.86, 1., u) * .38); gloss = .42; thin = .4;
  }
  else if (kind == 2.) { c *= .82 + .3 * t; c = mix(c, c * 1.35, smoothstep(.2, 0., u)); thin = .6; }
  else if (kind == 3.) { c *= mix(.72, 1.04, smoothstep(0., .6, t)) * (1. - .1 * smoothstep(.25, 0., abs(u - .4))); thin = .55; ao = max(ao, .75); }
  else if (kind == 4.) { float m = smoothstep(.1, 0., abs(t - .46 - .2 * u)); c = mix(c * (.8 + .3 * t), lin(vec3(.74, .85, .66)), m * .5); c = mix(c, c * 1.3, smoothstep(.08, 0., u)); }
  else if (kind == 5.) { c = mix(c * .7, c, smoothstep(0., .5, t)); c = mix(c, lin(vec3(.86, .55, .55)), smoothstep(.8, 1., t + u * u * .12) * .7); gloss = .35; thin = .25; ao = mix(.5, 1., smoothstep(0., .6, t)); }
  else { c *= .75 + .5 * vn(P.xy * .6); c = mix(c, c * .55, smoothstep(.12, .02, u)); thin = .1; }
  float w = dot(n, l), s = pow(max(dot(reflect(-l, n), v), 0.), 18.);
  vec3 light = vec3(1.22, 1.1, .86) * 1.5 * max((w + .35) / 1.35, 0.) * sun + vec3(.56, .72, .82) * .62 * (n.z * .4 + .6);
  vec3 r = c * light * ao + c * vec3(1.15, 1.1, .45) * thin * (.25 + .5 * t) * sun * ao;            // light coming through
  r += vec3(1., .97, .85) * s * gloss * sun * ao; if (kind == 0.) r += vec3(.15, .165, .075) * gust * t * t * (.35 + .65 * sun);  // the sheen that runs over a meadow
  float over = 0.;
  if (palmed.z > 0.) { vec2 G = vec2(P.x, P.y - P.z * ${LIFT}); over = skin(G, 0.); float q = palmed.w; r *= 1. - .62 * skin(G - vec2(${SUN}) * (8. + q), 3.4 + q * .02) * (1. - q * .006); }   // a hand lies here, or its shadow
  if (over > .99) discard; o = vec4(film(r), 1.) * (1. - over);
}`;
const FULL = `#version 300 es
out vec2 uv; void main() { uv = vec2(gl_VertexID << 1 & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;
const EARTH = `${HEAD}
in vec2 uv; out vec4 o; uniform sampler2D raise, life; uniform bool flat_;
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
  float open = 0.; for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, r = sqrt(float(i) + .5) * 1.9; open += lit(vec3(p + vec2(cos(a), sin(a)) * r, k.r), 2.); } open /= 12.;
  vec3 light = vec3(1.22, 1.1, .86) * 1.5 * max(dot(n, l), 0.) * s * mix(.12, 1., open) + vec3(.56, .72, .82) * .62 * (n.z * .5 + .5) * mix(.55, 1., open) + vec3(.3, .36, .16) * .25 * (1. - n.z);
  o = flat_ ? vec4(c, mix(.32, 1., s)) : vec4(film(c * light * ao), k.g > .5 ? (floor(k.b * 8.) + 1.) / 16. : 0.);   // and which stone this is
}`;
// The stones once more, over the creature while it is beneath them.
const ROOF = `${HEAD}
in vec2 uv; out vec4 o; uniform sampler2D scene; uniform int mask;
void main() { vec4 q = texelFetch(scene, ivec2(gl_FragCoord.xy), 0); int i = int(q.a * 16. + .5); if (mask >= 0 && (i == 0 || (mask >> i & 1) == 0)) discard; o = vec4(q.rgb, 1.); }`;
// Sun through leaves far above, swaying; it falls on everything, the creature too.
const AIR = `${HEAD}
in vec2 uv; out vec4 o;
void main() {
  vec2 p = vec2(uv.x, 1. - uv.y) * size; float a = n4(p * .23 + vec2(sin(time * .31) * 5., time * .9), 0), b = n4(p * .41 + vec2(-time * .7, cos(time * .27) * 6.), 1);
  float leaf = smoothstep(.36, .66, a * .62 + b * .38), rim = length((uv - .5) * vec2(1., .9)); float dark = (1. - leaf) * .3 + smoothstep(.35, .75, rim) * .25;
  o = vec4(vec3(.015, .05, .06) * dark + vec3(1., .86, .52) * leaf * .055 * smoothstep(.9, .1, length(uv - vec2(.25, .9))), dark);
}`;
const MOTE = `${HEAD}
out float glow; uniform float dpr;
float h(float n) { return fract(sin(n * 91.7) * 43758.5); }
void main() { float i = float(gl_VertexID), s = h(i + 9.); vec2 p = fract(vec2(h(i), h(i + 3.)) + vec2(time * (.004 + .006 * s), sin(time * .17 + i) * .02 - time * .002)); glow = (.35 + .65 * h(i + 5.)) * (.5 + .5 * sin(time * (.4 + s) + i * 4.)); gl_Position = vec4(p * 2. - 1., 0., 1.); gl_PointSize = (3. + 5. * s) * dpr; }`;
const GLOW = `#version 300 es
precision highp float; in float glow; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.; o = vec4(vec3(1., .95, .72) * pow(max(0., 1. - d), 2.2) * glow * .7, 0.); }`;

// ---------- the living part ----------
const floorCanvas = document.createElement('canvas'), canvas = document.createElement('canvas'), glass = document.createElement('div'), things = document.createElement('div');
glass.className = 'glass'; canvas.style.zIndex = 2147483647; document.body.append(things, floorCanvas);
let g, pro, buf, tex, field, fw, fh, dpr, share = 1, slow = 0, mouse = { x: -1e4, y: -1e4, vx: 0, vy: 0, t: 0 };

function furnish() {                             // what the creature feels: stones to climb or hide under, crumbs to find
  const r = dice(19); things.replaceChildren(); let left = 13;
  for (const s of stones) { const e = document.createElement('div'); const m = min(s.w, s.h) * .09; e.className = 'rock'; e.dataset.i = s.i; e.style.cssText = `left:${s.x + m}px;top:${s.y + m}px;width:${s.w - 2 * m}px;height:${s.h - 2 * m}px;border-radius:${s.r - m}px`; things.append(e); }
  for (let k = 0; k < 900 && left; k++) {
    const x = 40 + r() * (W - 80), y = 40 + r() * (H - 80); if (thick(x, y) > .25 || inside(x, y, 14)) continue;
    const e = document.createElement('div'); e.className = 'crumb'; e.textContent = [', .', '; ,', '. !', ': .', '? ,'][floor(r() * 5)]; e.style.cssText = `left:${x}px;top:${y}px;transform:rotate(${r() * 360}deg)`; e.style.zIndex = 1; things.after(floorCanvas); document.body.append(e); crumbs.push(e); left--;
  }
}
let crumbs = [];

function start() {
  dpr = min(devicePixelRatio || 1, 2);
  g ||= canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  crumbs.forEach(e => e.remove()); crumbs = []; plan(); furnish();
  if (!g) return;
  const make = (v, f) => {
    const p = g.createProgram(); for (const [k, src] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const s = g.createShader(k); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(s)); g.attachShader(p, s); }
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw new Error(g.getProgramInfoLog(p)); const at = {}; return { p, at: n => at[n] ??= g.getUniformLocation(p, n) };
  };
  pro ||= { grow: make(GROW, SHADE), earth: make(FULL, EARTH), air: make(FULL, AIR), roof: make(FULL, ROOF), mote: make(MOTE, GLOW), none: g.createVertexArray() };
  if (tex) { for (const t of Object.values(tex)) g.deleteTexture(t); for (const b of buf) { g.deleteBuffer(b.b); g.deleteVertexArray(b.v); } }
  canvas.width = floorCanvas.width = Math.round(W * dpr); canvas.height = floorCanvas.height = Math.round(H * dpr);
  const image = (w, h, inner, format, type, data, wrap = g.CLAMP_TO_EDGE, filter = g.LINEAR) => {
    const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, inner, w, h, 0, format, type, data);
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, filter], [g.TEXTURE_MAG_FILTER, filter], [g.TEXTURE_WRAP_S, wrap], [g.TEXTURE_WRAP_T, wrap]]) g.texParameteri(g.TEXTURE_2D, k, v); return t;
  };
  fw = Math.ceil(W / CELL); fh = Math.ceil(H / CELL); field = new Float32Array(fw * fh * 4);
  const lw = W >> 2, lh = H >> 2, life = new Uint8Array(lw * lh * 4); for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) life[(y * lw + x) * 4] = 255 * thick((x + .5) * W / lw, (y + .5) * H / lh);
  tex = {
    grain: image(GRAIN, GRAIN, g.RGBA16F, g.RGBA, g.FLOAT, grain, g.REPEAT), press: image(fw, fh, g.RGBA16F, g.RGBA, g.FLOAT, field), raise: image(W, H, g.RGBA16F, g.RGBA, g.FLOAT, raise),
    life: image(lw, lh, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, life), soil: image(W >> 1, H >> 1, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, null), veil: image(W, H, g.DEPTH_COMPONENT24, g.DEPTH_COMPONENT, g.UNSIGNED_INT, null),
  };
  tex.palm = image(1, 1, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); if (hand.ready) feel();
  g.bindTexture(g.TEXTURE_2D, tex.veil); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_FUNC, g.LEQUAL);
  buf = plant().map((d, i) => {
    const v = g.createVertexArray(), b = g.createBuffer(); g.bindVertexArray(v); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, d, g.STATIC_DRAW);
    for (let k = 0; k < 4; k++) { g.enableVertexAttribArray(k); g.vertexAttribPointer(k, 4, g.FLOAT, false, ROW * 4, k * 16); g.vertexAttribDivisor(k, 1); }
    return { v, b, n: d.length / ROW, rows: i ? 9 : 6 };
  });
  // Shadows of all that grows, then the ground: once small and unlit for the plants to stand on, once in full.
  const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, tex.veil, 0); g.drawBuffers([g.NONE]);
  g.viewport(0, 0, W, H); g.enable(g.DEPTH_TEST); g.disable(g.BLEND); g.clearDepth(1); g.clear(g.DEPTH_BUFFER_BIT); grow(0, true);
  g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, null, 0); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex.soil, 0); g.drawBuffers([g.COLOR_ATTACHMENT0]);
  g.disable(g.DEPTH_TEST); g.viewport(0, 0, W >> 1, H >> 1); full(pro.earth, 0, true);
  tex.scene = image(canvas.width, canvas.height, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, null, g.CLAMP_TO_EDGE, g.NEAREST);
  g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex.scene, 0); g.viewport(0, 0, canvas.width, canvas.height); full(pro.earth, 0, false);
  g.bindFramebuffer(g.FRAMEBUFFER, null); g.deleteFramebuffer(f); roof(-1);
  floorCanvas.getContext('2d').drawImage(canvas, 0, 0);
}

function use(q, time, skip) {
  g.useProgram(q.p); g.uniform2f(q.at('size'), W, H); g.uniform1f(q.at('time'), time);
  ['grain', 'soil', 'press', 'veil', 'raise', 'life'].forEach((k, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, k === skip ? null : tex[k]); if (q.at(k)) g.uniform1i(q.at(k), i); });
}
function full(q, time, flat) { use(q, time, flat ? 'soil' : ''); if (q.at('flat_')) g.uniform1i(q.at('flat_'), flat ? 1 : 0); g.bindVertexArray(pro.none); g.drawArrays(g.TRIANGLES, 0, 3); }
function roof(mask) { use(pro.roof, 0); g.activeTexture(g.TEXTURE7); g.bindTexture(g.TEXTURE_2D, tex.scene); g.uniform1i(pro.roof.at('scene'), 7); g.uniform1i(pro.roof.at('mask'), mask); g.bindVertexArray(pro.none); g.drawArrays(g.TRIANGLES, 0, 3); }
const beast = new Float32Array(NEAR * 4), calm = matchMedia('(prefers-reduced-motion: reduce)');
function grow(time, cast) {
  const q = pro.grow; use(q, time, cast ? 'veil' : ''); g.uniform1i(q.at('casting'), cast ? 1 : 0); g.uniform1f(q.at('wind'), calm.matches ? .25 : 1); g.uniform4fv(q.at('beast'), beast);
  const k = 1 / hand.s; g.uniform4f(q.at('grip'), hand.x, hand.y, cos(hand.a) * k, sin(hand.a) * k); g.uniform4f(q.at('palmed'), TIP[0], TIP[1], hand.out && hand.ready ? 1 : 0, hand.z);
  g.activeTexture(g.TEXTURE6); g.bindTexture(g.TEXTURE_2D, tex.palm); g.uniform1i(q.at('palm'), 6);
  buf.forEach((b, i) => { g.uniform1f(q.at('rows'), b.rows); g.bindVertexArray(b.v); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, b.rows * 2, i ? b.n : floor(b.n * share)); });
}

// ---------- the hand that brings it ----------
// It slides in with the creature on its palm, rests on the ground, waits until the last leg has stepped off, and leaves.
const TIP = [411, 8];                           // the tip of the middle finger in the picture
const hand = { x: 0, y: 0, a: -.1, s: .5, z: 0, out: false, ready: false, at: 0, state: '' }, sleeve = document.createElement('div'), arm = new Image();
sleeve.className = 'hand'; sleeve.append(arm); document.documentElement.append(sleeve);   // outside the body, so it is not taken for a stone
const onto = (u, v) => { const c = cos(hand.a), q = sin(hand.a), x = (u - TIP[0]) * hand.s, y = (v - TIP[1]) * hand.s; return [hand.x + x * c - y * q, hand.y + x * q + y * c]; };
const within = (x, y) => { const c = cos(hand.a), q = sin(hand.a), dx = (x - hand.x) / hand.s, dy = (y - hand.y) / hand.s; return [dx * c + dy * q + TIP[0], dy * c - dx * q + TIP[1]]; };
const onHand = p => { const [u, v] = within(p.x * SCALE, p.y * SCALE); return v > -10 && abs(u - TIP[0]) < 230; };
function feel() { g.activeTexture(g.TEXTURE6); g.bindTexture(g.TEXTURE_2D, tex.palm); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, arm); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.activeTexture(g.TEXTURE0); }
function place(out, now) {                      // out: 0 lying in the glade, 1 gone below the window
  hand.s = .5 * clamp(big, .7, 1.2); const long = (1194 - TIP[1]) * hand.s, y = max(H * .53, H - long * .96), away = (H - y + 90) * out, sway = sin(now / 900) * 1.2 * min(1, out * 6);
  hand.x = W * .56 - sin(hand.a) * away + sway; hand.y = y + cos(hand.a) * away; hand.z = 46 * min(1, out * 1.6);
  const [x0, y0] = onto(0, 0); arm.style.transform = `translate(${x0}px,${y0}px) rotate(${hand.a}rad) scale(${hand.s})`;
  sleeve.style.filter = `drop-shadow(${SUN[0] * (8 + hand.z)}px ${SUN[1] * (8 + hand.z)}px ${5 + hand.z * .3}px rgb(24 20 8 / .5))`;
}
function bring(live) {
  const { body, reflex, terrain } = live, update = terrain.update, near = terrain.near;
  hand.out = true; hand.state = 'coming'; hand.at = 0; place(1, 0); sleeve.style.visibility = 'visible';
  const [hx, hy] = onto(414, 330), n = new C.Body(terrain, hx / SCALE, hy / SCALE, hand.a - PI / 2); Object.assign(body, n);
  reflex.fright = 0; reflex.energy = 1; terrain.near = () => [];                              // on a hand there are no stones to feel
  reflex.step = () => {
    const h = body.seg[0]; if (hand.state !== 'walking') return { turn: 0, speed: 0 };
    const [u, v] = within(h.x * SCALE, h.y * SCALE), [x, y] = onto(TIP[0], v - 150), free = v < 0;
    const want = free ? -.55 : atan2(y / SCALE - h.y, x / SCALE - h.x);
    return { turn: clamp(C.wrap(want - h.a) * 3.5, free ? -.55 : -1.6, free ? .55 : 1.6), speed: 78 };
  };
  const carry = (dx, dy) => { dx /= SCALE; dy /= SCALE; for (const p of [...body.seg, ...body.legs, ...body.antennae.flatMap(w => w.pts), ...body.prongs.flatMap(w => w.pts)]) for (const k in p) if (typeof p[k] === 'number') { if (k === 'x' || k === 'ox' || k === 'lx' || k === 'ox0') p[k] += dx; else if (k === 'y' || k === 'oy' || k === 'ly' || k === 'oy0') p[k] += dy; } };
  const free = () => { delete reflex.step; terrain.near = near; for (const p of body.seg) p.rel.clear(); };
  // Run before each step of the creature, so that hand and passenger move as one.
  terrain.update = now => {
    hand.at ||= now; const t = (now - hand.at) / 1000, x = hand.x, y = hand.y;
    if (hand.state === 'coming') {
      const k = clamp(t / 2.4); place(pow(1 - k, 3), now); carry(hand.x - x, hand.y - y);
      if (t > 3.1) { hand.state = 'walking'; hand.at = now; }
    } else if (hand.state === 'walking') {
      if (body.seg.every(p => !onHand(p)) && within(body.seg[N - 1].x * SCALE, body.seg[N - 1].y * SCALE)[1] < -80 || t > 14) { free(); hand.state = 'leaving'; hand.at = now; }
    } else {
      const k = clamp((t - .35) / 1.7); place(k * k * (2 - k), now);
      if (k >= 1) { hand.out = false; hand.state = 'gone'; sleeve.remove(); terrain.update = update; }
    }
    update.call(terrain, now);
  };
}

let hidden = 0;                                 // stones it is beneath, as bits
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
      if (under) continue;
      tell(p.i, p.x, p.y, (p.h ?? p.z) + 9, C.girth(p.i) * p.w + (p.i ? 1.5 : 3)); if (p.i % 2 === 0) near(p.x * SCALE, p.y * SCALE);
      if (p.z < 7 && !(hand.out && onHand(p))) push(p.x * SCALE, p.y * SCALE, 27, .9, 9);
      if (!p.i) { const q = C.loc(p, 24, 0); tell(N, q.x, q.y, (p.h ?? 0) + 7, 19); }
      if (p.i === N - 1) for (const k of [1, 2]) { const q = C.loc(p, -16 * k, 0); tell(N + k, q.x, q.y, (p.h ?? 0) + 5, 9 + k * 4); }
    }
  }
  const v = hypot(mouse.vx, mouse.vy); if (v > 15) push(mouse.x, mouse.y, 40, min(.4, v / 1500), 7, mouse.vx / v * .7, mouse.vy / v * .7);
  mouse.vx *= exp(-dt * 9); mouse.vy *= exp(-dt * 9);
  g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tex.press); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, fw, fh, g.RGBA, g.FLOAT, field);
}

let last = 0, lost = false, wait = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = min(.05, (now - last) / 1000); last = now; if (!g || lost || dt <= 0) return;
  slow += ((dt > .021 ? 1 : 0) - slow) * .015; if (slow > .6 && share > .4) { share *= .8; slow = 0; }          // thinner grass rather than a stutter
  tread(dt); const t = now / 1000;
  g.viewport(0, 0, canvas.width, canvas.height); g.clearColor(0, 0, 0, 0); g.disable(g.BLEND); g.disable(g.DEPTH_TEST); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); if (hidden) roof(hidden); g.enable(g.DEPTH_TEST); grow(t, false);
  g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); full(pro.air, t);
  use(pro.mote, t); g.uniform1f(pro.mote.at('dpr'), dpr); g.bindVertexArray(pro.none); g.drawArrays(g.POINTS, 0, 46);
}
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
canvas.addEventListener('webglcontextrestored', () => { pro = tex = buf = null; start(); lost = false; });
addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(start, 180); });
addEventListener('pointermove', e => { const d = (e.timeStamp - mouse.t) / 1000; if (d > 0 && d < .1) { mouse.vx = (e.clientX - mouse.x) / max(d, .008); mouse.vy = (e.clientY - mouse.y) / max(d, .008); } mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = e.timeStamp; }, { passive: true });

start();
arm.src = C.palm;
(async () => {
  await arm.decode().then(() => { hand.ready = true; if (g) feel(); }, () => {});              // without the picture it walks in by itself
  await C.arrive(false); document.documentElement.append(canvas, glass);                      // plants and glass lie above the creature
  // Among tall grass it is dim and damp.
  const air = C.live.climate, light = air.light, damp = air.damp, grass = (x, y) => x > 0 && y > 0 && x * SCALE < W && y * SCALE < H ? thick(x * SCALE, y * SCALE) : 0;
  air.light = (x, y, rel) => light.call(air, x, y, rel) * (1 - .6 * grass(x, y)); air.damp = (x, y, rel) => min(1, damp.call(air, x, y, rel) + .35 * grass(x, y));
  if (hand.ready) bring(C.live);
  requestAnimationFrame(frame);                                                               // after the creature's own clock, so nothing lags behind it
})();
C.garden = { hand, get share() { return share; }, get gl() { return g; }, get count() { return buf.map(b => b.n); }, inside, thick };
})();
