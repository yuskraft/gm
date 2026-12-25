'use strict';
// Skin: the drawn creature, bone plates and black seams, as a solid thing standing in the page.
// Every frame its parts are built in three dimensions from the physical body, and the page lights them:
// bright ground shines up at it, dark ground dims it, colours rub off, and what it crawls under shades it.
(() => {
const C = globalThis.__centipede ||= {};
const { SCALE, N, loc, girth, clamp } = C;
const { sin, cos, min, max, abs, hypot, sqrt, pow, tan, atan2 } = Math;
const LIFT = .55;                               // how far height moves things up the screen
const ROW = 16, MOST = 14000;                   // numbers per point, points at most
const PLATE = 0, LEG = 1, FEELER = 2, HEAD = 3, CLAW = 4, MEMBRANE = 5, PRONG = 6;

const COMMON = `#version 300 es
precision highp float;
uniform vec4 box; uniform vec4 stone[8]; uniform float round_[8];
float edge(vec2 p, float mask) {                // how far from the nearest thing it is beneath
  float e = 1e3; int m = int(mask + .5);
  for (int i = 0; i < 8; i++) if ((m >> i & 1) == 1) {
    vec2 h = (stone[i].zw - stone[i].xy) * .5, q = abs(p - stone[i].xy - h) - h + round_[i];
    e = min(e, length(max(q, 0.)) + min(max(q.x, q.y), 0.) - round_[i]);
  }
  return e;
}
float cover(vec2 p, float mask) { return smoothstep(-.4, .4, edge(p, mask)); }`;
const VERT = `${COMMON}
layout(location=0) in vec3 pos; layout(location=1) in vec3 nor; layout(location=2) in vec2 uv; layout(location=3) in vec4 more; layout(location=4) in vec4 near;
uniform bool shadow; out vec3 P, Q; out vec2 T, G; flat out float M, K; out float A; out vec4 B;
void main() {
  B = near; P = pos; Q = nor; T = uv; M = more.x; K = more.y; A = more.w;
  G = shadow ? pos.xy + vec2(.42, .6) * max(0., pos.z - more.z) - vec2(0., more.z * ${LIFT}) : vec2(pos.x, pos.y - pos.z * ${LIFT});
  vec2 c = (G - box.xy) / box.zw * 2. - 1.;
  gl_Position = vec4(c.x, -c.y, -pos.z / 400., 1.);
}`;
const DARK = `${COMMON}
in vec2 G; flat in float K; out vec4 o; void main() { o = vec4(cover(G, K)); }`;
const FULL = `#version 300 es
out vec2 t; void main() { t = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(t * 2. - 1., 0., 1.); }`;
const BLUR = `#version 300 es
precision highp float; in vec2 t; uniform sampler2D a; uniform vec2 d; out vec4 o;
void main() { vec4 s = vec4(0.); float w = 0.; for (int i = -6; i <= 6; i++) { float k = exp(-float(i * i) / 12.); s += texture(a, t + d * float(i)) * k; w += k; } o = s / w; }`;
const CAST = `#version 300 es
precision highp float; in vec2 t; uniform sampler2D a, b; uniform vec2 k; out vec4 o;
void main() { o = vec4(.055, .04, .03, 1.) * (texture(a, t).r * k.x + texture(b, t).r * k.y); }`;

const FRAG = `${COMMON}
in vec3 P, Q; in vec2 T, G; flat in float M, K; in float A; in vec4 B; out vec4 o;
uniform sampler2D tag; uniform vec3 mood;       // the tattoo; its glow, its glitch, and time
uniform vec3 warm, cool;                        // colour of the lamp and of the sky; white unless the page says otherwise
uniform vec3 side;                              // which way the page is brighter, and how bright it is here
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 rgb(float r, float g, float b) { return pow(vec3(r, g, b) / 255., vec3(2.2)); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
// Distance to the outline of a plate or head, mirrored left and right; negative outside.
float rim(vec2 p, vec2 v[6]) {
  p.y = abs(p.y); float d = 1e3; bool in_ = false;
  for (int i = 0; i < 5; i++) {
    vec2 a = v[i], b = v[i + 1]; d = min(d, seg(p, a, b));
    if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) in_ = !in_;
  }
  return in_ ? d : -d;
}
vec3 carve(vec3 n, float h) {                   // raise or press the surface by a height that varies across it
  vec3 x = dFdx(P), y = dFdy(P), a = cross(y, n), b = cross(n, x); float d = dot(x, a);
  return normalize(abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b) + n * 1e-6);
}
void main() {
  float c = cover(G, K); if (c < .01) discard;
  int m = int(M); float seed = fract(M) * 97.; vec3 n = normalize(Q + vec3(0., 0., 1e-4)), v = normalize(vec3(0., ${LIFT}, 1.)), l = normalize(vec3(-.42, -.6, 1.));
  vec3 bone = rgb(217., 209., 191.), flank = rgb(176., 165., 142.), limb = rgb(152., 141., 119.), far = rgb(133., 123., 103.), ink = rgb(27., 25., 21.), red = rgb(184., 52., 47.);
  vec3 col, neon = vec3(0.); float glint = 0., h = 0., gloss = .5, thin = 0., ao = A;
  if (m == ${PLATE} || m == ${HEAD}) {
    float s = abs(T.y), q = B.w, px = fwidth(T.x) + fwidth(T.y), d;
    if (m == ${PLATE}) {
      d = rim(T, vec2[6](vec2(10., -.01), vec2(9., q * .62), vec2(3., q), vec2(-12., q * 1.12), vec2(-7., q * .55), vec2(-9., -.01)));
      float fold = s / q - (.62 + .04 * (9. - T.x) / 16.);
      col = mix(bone, flank, smoothstep(-.03, .03, fold));
      float groove = smoothstep(.4 + px * .6, .4 - px * .6, abs(s - q * (.3 + .06 * (7. - T.x) / 14.))) * smoothstep(8.5, 6., abs(T.x));
      col = mix(col, rgb(160., 150., 127.), groove);
      ao *= mix(.5, 1., smoothstep(11., 3.5, T.x + .12 * s));                                  // shade under the plate in front
    } else {
      d = rim(T, vec2[6](vec2(17., -.01), vec2(20., 5.), vec2(11., 12.5), vec2(-2., 16.), vec2(-12., 10.), vec2(-10., -.01)));
      col = bone; float groove = smoothstep(.4 + px * .6, .4 - px * .6, s) * smoothstep(-8.5, -7., T.x) * smoothstep(13.5, 12., T.x);
      col = mix(col, rgb(160., 150., 127.), groove);
      mat2 g2 = mat2(dFdx(T), dFdy(T)), s2 = mat2(dFdx(G), dFdy(G)), turn = s2 * inverse(g2);   // from head to page directions
      vec3 E[4] = vec3[4](vec3(11.5, 8.2, 1.35), vec3(8.2, 11.3, 1.35), vec3(7.4, 7.6, 1.25), vec3(4., 10.6, 1.6));
      for (int i = 0; i < 4; i++) {
        float e = length(vec2(T.x, s) - E[i].xy) / E[i].z, bead = smoothstep(1. + px * .4, 1. - px * .4, e);
        ao *= 1. - .35 * smoothstep(2., 1., e) * (1. - bead); col = mix(col, rgb(21., 19., 15.) * .5, bead); gloss *= 1. - bead;
        vec2 t = turn * (T - E[i].xy * vec2(1., sign(T.y))); glint += smoothstep(.36, .12, length(t / E[i].z + vec2(.32, .42)));   // a wet spark, always on the lamp's side
      }
    }
    float age = noise(T * vec2(.16, .24) + seed) * .6 + noise(T * vec2(.5, .8) + seed) * .4;
    col *= mix(vec3(.86, .83, .78), vec3(1.04), smoothstep(.15, .7, age)) * (.97 + .06 * noise(T * vec2(1.1, 3.4) + seed));
    col *= mix(.8, 1., smoothstep(0., 3.4, d));                                                // worn, and darker towards the seams
    gloss = .4 + .5 * age;                                          // bone is never one flat colour
    h -= .75 * (1. - smoothstep(0., 3., d));                                                  // the lip of the plate is rounded off
    if (m == ${PLATE}) {                                                                       // ink under the surface, worn where the bone is
      vec2 at = vec2((float(int(fract(M) * 32. + .5)) * 17. - 7. - T.x) / 340., .5 - T.y / q * .44);
      float slice = floor(at.y * 7.) + floor(mood.z * 14.) * 3.; at.x += (hash(vec2(slice, 3.)) - .5) * .05 * mood.y * step(.55, hash(vec2(slice, 9.)));   // fear tears it sideways
      vec4 t = texture(tag, at, -.6); vec3 raw = t.rgb / max(t.a, .01), ink = pow(raw, vec3(2.2)); float cover_ = t.a * (.8 + .2 * age);
      col = mix(col, ink * (.8 + .3 * age), cover_); neon = ink * cover_ * smoothstep(.25, .8, max(raw.r, max(raw.g, raw.b)) - min(raw.r, min(raw.g, raw.b)));
    }
    float line = smoothstep(px * .5, -px * .5, d - .15); neon *= 1. - line; col = mix(col, ink, line); gloss *= 1. - line;
  } else if (m == ${LEG}) { float t = T.x; col = mix(far, limb, smoothstep(.34, .4, t)); thin = .5; gloss = .45; ao *= 1. - .3 * smoothstep(.035, 0., min(abs(t - .37), abs(t - .7))); }
  else if (m == ${FEELER}) { col = limb; thin = .5; gloss = .4; }
  else if (m == ${PRONG}) { col = mix(bone, red, smoothstep(.89, .91, T.x)); thin = .35; gloss = .6; }
  else if (m == ${CLAW}) { col = mix(flank, red, smoothstep(.79, .82, T.x)); gloss = .9; }
  else { col = rgb(74., 66., 54.) * (.75 + .5 * noise(vec2(T.x * 40., T.y * 2.))); gloss = .7; }
  n = carve(n, h);
  if (m == ${CLAW}) col = mix(ink, col, smoothstep(.3, .52, dot(n, v)));                       // keeps its drawn outline

  // Light: a high soft lamp, open sky, and the page itself shining back from below.
  float day = side.z, d = dot(n, l), lit = max(d, 0.), soft = max((d + .5) / 1.5, 0.), up = n.z * .5 + .5;
  float roof = mix(.22, 1., smoothstep(-2., 34., edge(G + vec2(-4., -6.), K)));                // the shade of what it is about to go under
  vec3 page = B.rgb, lamp = vec3(1.03, 1., .95) * mix(.5, .74, day) * warm;
  vec3 light = lamp * 1.12 * mix(lit, soft, .15) * roof + vec3(.92, .97, 1.05) * cool * mix(.2, .3, day) * up * mix(.6, 1., roof)
    + page * (1. - up) * 1.15 * ao + page * max(dot(n.xy, side.xy), 0.) * .6 + vec3(.05) * cool;
  vec3 r = col * light * ao;
  r += col * mix(vec3(1.), page, .5) * thin * (1. - lit) * .28 * mix(.4, 1., day) * roof;       // thin limbs let light through
  vec3 w = reflect(-v, n); float s = max(dot(w, l), 0.), f = .04 + .5 * pow(1. - max(dot(n, v), 0.), 4.);
  r += warm * (vec3(1., .98, .94) * (pow(s, 26. + 50. * gloss) * gloss * .6 + pow(s, 7.) * .05) * mix(.75, 1., day)) * roof * ao;
  r += mix(page * .8, vec3(.6, .66, .74) * cool * mix(.55, 1., day), smoothstep(-.2, .7, w.z)) * f * gloss * ao * mix(.5, 1., roof);
  r += glint * .55 * roof * warm + neon * mood.x * mix(1.1, .12, day);                                // it glows where the page is dark
  o = vec4(pow(min(r, 1.), vec3(1. / 2.2)), 1.) * c;
}`;

class Skin {
  // Returns null where the graphics card cannot be used; then the flat drawing takes over.
  static make(host, size) {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;pointer-events:none;will-change:transform`;
    const g = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, depth: true });
    if (!g) return null;
    const s = new Skin(); s.canvas = canvas; s.g = g; s.size = size; s.px = 0;
    try { s.setup(); } catch (e) { console.warn('Centipede: flat drawing,', e.message); return null; }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); s.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { s.px = 0; s.tex = null; s.setup(); s.lost = false; });
    host.append(canvas);
    return s;
  }

  setup() {
    const g = this.g, make = (v, f) => {
      const p = g.createProgram();
      for (const [k, src] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const s = g.createShader(k); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(s)); g.attachShader(p, s); }
      g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw new Error(g.getProgramInfoLog(p));
      const at = {}; return { p, at: n => at[n] ??= g.getUniformLocation(p, n) };
    };
    this.solid = make(VERT, FRAG); this.dark = make(VERT, DARK); this.blur = make(FULL, BLUR); this.cast = make(FULL, CAST);
    this.tag = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.tag); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, C.ink()); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.generateMipmap(g.TEXTURE_2D);
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
    this.data ||= new Float32Array(MOST * ROW); this.count = 0; this.index = []; this.fixed = 0;
    this.vao = g.createVertexArray(); g.bindVertexArray(this.vao);
    this.vbo = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.vbo); g.bufferData(g.ARRAY_BUFFER, this.data.byteLength, g.DYNAMIC_DRAW);
    [[3, 0], [3, 3], [2, 6], [4, 8], [4, 12]].forEach(([n, at], i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, ROW * 4, at * 4); });
    this.ibo = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.ibo);
    this.none = g.createVertexArray();
  }

  destroy() { this.g.getExtension('WEBGL_lose_context')?.loseContext(); }

  resize(px) {
    const g = this.g; this.px = this.canvas.width = this.canvas.height = px; const half = this.half = px >> 1;
    for (const t of this.tex || []) { g.deleteTexture(t.t); g.deleteFramebuffer(t.f); }
    this.tex = [0, 1, 2, 3].map(() => {
      const t = g.createTexture(), f = g.createFramebuffer(); g.bindTexture(g.TEXTURE_2D, t);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, half, half, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
      g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
      return { t, f };
    });
  }

  // ---------- building the solid ----------
  point(x, y, z, a, b, c, u, v, mat, ao) {
    const d = this.data, t = this.tone; let o = this.count++ * ROW;
    d[o++] = x; d[o++] = y; d[o++] = z; d[o++] = a; d[o++] = b; d[o++] = c; d[o++] = u; d[o++] = v; d[o++] = mat; d[o++] = this.mask; d[o++] = this.floor; d[o++] = ao;
    d[o++] = t[0]; d[o++] = t[1]; d[o++] = t[2]; d[o] = this.wide;
  }
  // Rows and columns of points joined into a surface. The joining never changes, so it is done once.
  weave(from, rows, cols, loop) {
    if (this.fixed) return;
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < (loop ? cols : cols - 1); j++) {
      const a = from + i * cols + j, b = from + i * cols + (j + 1) % cols;
      this.index.push(a, b, a + cols, b, b + cols, a + cols);
    }
  }

  // A round limb through the given centres [x, y, z, across, upright, u].
  tube(pts, sides, mat, ao) {
    const from = this.count, n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[max(0, i - 1)], b = pts[min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      let sx = -ty, sy = tx; const q = hypot(sx, sy) || 1; sx /= q; sy /= q;
      const ux = -sy * tz, uy = sx * tz, uz = sy * tx - sx * ty, up = uz < 0 ? -1 : 1, slope = (a[3] - b[3]) / l;   // which way is up on a leaning limb
      for (let j = 0; j < sides; j++) {
        const t = j / sides * 6.28319, c = cos(t), s = sin(t) * up;
        this.point(p[0] + sx * c * p[3] + ux * s * p[4], p[1] + sy * c * p[3] + uy * s * p[4], p[2] + uz * s * p[4],
          sx * c + ux * s + tx * slope, sy * c + uy * s + ty * slope, uz * s + tz * slope, p[5], c, mat, ao ? ao(p[5]) : 1);
      }
    }
    this.weave(from, n, sides, true);
  }

  // A curved plate given by a function of (row, column); the slope of the surface is read off its neighbours.
  sheet(rows, cols, mat, f, uv) {
    const from = this.count, d = this.data;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const p = f(i, j), t = uv(i, j); this.point(p[0], p[1], p[2], 0, 0, 1, t[0], t[1], mat, t[2]); }
    const at = (i, j) => (from + i * cols + j) * ROW;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = at(max(0, i - 1), j), b = at(min(rows - 1, i + 1), j), c = at(i, max(0, j - 1)), e = at(i, min(cols - 1, j + 1)), o = at(i, j) + 3;
      const ux = d[b] - d[a], uy = d[b + 1] - d[a + 1], uz = d[b + 2] - d[a + 2], vx = d[e] - d[c], vy = d[e + 1] - d[c + 1], vz = d[e + 2] - d[c + 2];
      d[o] = vy * uz - vz * uy; d[o + 1] = vz * ux - vx * uz; d[o + 2] = vx * uy - vy * ux;
    }
    this.weave(from, rows, cols, false);
  }

  on(p) { this.mask = p.mask; this.floor = p.floor; this.tone = p.tone; this.wide = 0; }

  build(b, dt) {
    const s = b.seg; this.count = 0;
    // Breath: slow at rest, quick after a run, travelling from head to tail.
    this.effort = (this.effort || 0) + (min(1, abs(b.speed) / 260 + (b.held >= 0 ? .8 : 0)) - (this.effort || 0)) * min(1, dt * (abs(b.speed) > 150 ? .8 : .22));
    this.breath = (this.breath || 0) + dt * (1.5 + 8 * this.effort);
    // What the page looks like beneath it and around it.
    const glow = (x, y) => { const t = C.ground(b.t, x, y); return t[0] * .3 + t[1] * .6 + t[2] * .1; }, R = 170, m = s[N >> 1], k = min(1, dt * 5);
    const now = [glow(m.x + R, m.y) - glow(m.x - R, m.y), glow(m.x, m.y + R) - glow(m.x, m.y - R), glow(m.x, m.y) * .4 + (glow(m.x + R, m.y) + glow(m.x - R, m.y) + glow(m.x, m.y + R) + glow(m.x, m.y - R)) * .15];
    this.side = this.side ? this.side.map((q, i) => q + (now[i] - q) * k) : now;
    const stones = this.stones = [];
    for (const p of s) {
      p.mask = 0;
      for (const [st, way] of p.rel) if (way < 0) { let k = stones.indexOf(st); if (k < 0 && stones.length < 8) k = stones.push(st) - 1; if (k >= 0) p.mask |= 1 << k; }
      p.floor = p.floor === undefined ? p.ground : p.floor + (p.ground - p.floor) * min(1, dt * 12);
      // It carries itself on its legs: higher when walking, sunk to the ground at rest, dipping where a leg is in the air.
      let load = 0; if (p.i && p.i < N - 1) for (const k of [2, 1]) load += b.legs[p.i * 2 - k].swing ? -.35 : .2;
      const want = 1.6 + 2.4 * (b.stand ?? 1) + load * (b.stand ?? 1); p.rise = p.rise === undefined ? want : p.rise + (want - p.rise) * min(1, dt * 14);
      const lung = sin(this.breath - p.i * .32) * (.35 + .65 * this.effort); p.lung = lung;
      p.h = p.z + p.rise + lung * .45;
      const g = C.ground(b.t, p.x, p.y); p.tone = p.tone ? p.tone.map((q, i) => q + (g[i] - q) * min(1, dt * 9)) : g;
      // Weight: it leans into a curve, and tips a little towards the side whose foot is in the air.
      const f = s[max(0, p.i - 2)], e = s[min(N - 1, p.i + 2)], curve = p.i > 1 && p.i < N - 2 ? C.wrap(atan2(f.y - p.y, f.x - p.x) - atan2(p.y - e.y, p.x - e.x)) : 0;
      let tip = curve * (.25 + min(.5, abs(b.speed) / 500)); if (p.i && p.i < N - 1) tip += ((b.legs[p.i * 2 - 2].swing ? 1 : 0) - (b.legs[p.i * 2 - 1].swing ? 1 : 0)) * -.07 * (b.stand ?? 1);
      p.roll = (p.roll || 0) + (clamp(tip, -.35, .35) - (p.roll || 0)) * min(1, dt * 10);
    }
    // Soft body, seen between the plates.
    for (let i = 0; i < N - 1; i++) {
      const p = s[i], q = s[i + 1]; this.on(p); const pts = [];
      for (let k = 0; k <= 4; k++) { const t = k / 4, g = (girth(i) * p.w * (1 - t) + girth(i + 1) * q.w * t) * .75; pts.push([p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.h + (q.h - p.h) * t + 3.2, g, 3.4, i + t]); }
      this.tube(pts, 10, MEMBRANE + .5, () => .75);
    }
    for (const l of b.legs) this.leg(b, l);
    for (let i = 1; i < N; i++) this.plate(b, s[i]);
    b.prongs.forEach(w => this.prong(s[N - 1], w));
    b.antennae.forEach(w => this.feeler(s[0], w));
    this.claws(b, s[0]); this.head(s[0]);
  }

  // Three straight parts and two joints. Parts keep their length: a foot close to the body pushes the knee out and up.
  leg(b, l) {
    const p = b.seg[l.i], hip = loc(p, 0, l.side * girth(l.i) * p.w * .7); this.on(p);
    const hz = p.h + 3 + l.side * p.roll * 9, dx = l.x - hip.x, dy = l.y - hip.y, d = hypot(dx, dy), len = 41 - abs(l.i - 9) * .7, bow = sqrt(max(16, (len * len - d * d) / 4)), fx = cos(p.a) * bow, fy = sin(p.a) * bow;
    const J = [[hip.x, hip.y, hz, 2.5], [hip.x + dx * .36 + fx * .8, hip.y + dy * .36 + fy * .8, max(p.h, l.z) + 6 + bow * .18, 1.9], [hip.x + dx * .7 + fx * .62, hip.y + dy * .7 + fy * .62, (p.h + l.z) / 2 + 4, 1.3], [l.x, l.y, l.z + .3, .2]];
    if (l.hold > .01) {                         // bent around the claws, elbow out, foot at the mouth
      const q = b.seg[0], k = l.hold, E = loc(q, 1, l.side * 24), W = loc(q, 16, l.side * 19);
      for (const [j, g, z] of [[1, E, 13], [2, W, 13]]) { J[j][0] += (g.x - J[j][0]) * k; J[j][1] += (g.y - J[j][1]) * k; J[j][2] += (q.h + z - J[j][2]) * k; }
      J[3][3] += .5 * k;
    }
    const pts = [], at = [0, .37, .7, 1];
    for (let j = 0; j < 3; j++) for (const u of j < 2 ? [0, .06, .5, .94] : [0, .06, .5, 1]) {
      const a = J[j], c = J[j + 1], r = (a[3] + (c[3] - a[3]) * u) * (u < .1 && j ? 1.06 : 1);
      pts.push([a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, a[2] + (c[2] - a[2]) * u, r, r, at[j] + (at[j + 1] - at[j]) * u]);
    }
    this.tube(pts, 7, LEG + .5, t => .45 + .55 * min(1, t * 3.5));
  }

  // A plate is hard: it tilts, slides and turns with its joints, and its hind edge rides over the next one.
  plate(b, p) {
    const s = b.seg, f = s[p.i - 1], n = s[min(N - 1, p.i + 1)], q = girth(p.i) * (.12 + .88 * p.w) * (1 + .022 * p.lung); this.on(p); this.wide = q;
    const turn = (u, v) => atan2(sin(u) + sin(v), cos(u) + cos(v)), da = C.wrap(turn(p.a, turn(p.a, f.a)) - p.a), db = C.wrap(turn(p.a, turn(p.a, n.a)) - p.a);
    const tilt = tan(clamp(p.pitch, -.9, .9)), c = .35 + .65 * cos(p.pitch), high = 4.8 * (.6 + .4 * p.w), o = { x: p.x, y: p.y, a: 0 };
    const V = [0, .15, .3, .45, .56, .62, .68, .78, .9, 1], cols = V.length * 2 - 1, U = [0, .06, .16, .35, .55, .75, .9, 1];
    const side = j => { const k = j - V.length + 1; return (k < 0 ? -1 : 1) * V[abs(k)]; }, line = (x, a, b, c) => x < .62 ? a + (b - a) * x / .62 : b + (c - b) * (x - .62) / .38;
    const here = (i, j) => { const v = side(j), x = abs(v), front = line(x, 10, 9, 3) + 1.3, back = line(x, -9, -7.4, -12) - 1.3, u = U[i]; return [front + (back - front) * u, v * (q + 1.3) * (1 + .12 * u), x, u]; };
    this.sheet(U.length, cols, PLATE + p.i / 32, (i, j) => {
      const [d, m, x, u] = here(i, j); o.a = p.a + (d > 0 ? da : db) * min(1, abs(d) / 9); const g = loc(o, d * c, m);
      const arch = x < .6 ? 1 - .3 * (x / .6) * (x / .6) : .7 - .66 * pow((x - .6) / .4, 1.25);
      return [g.x, g.y, p.h + 4 + high * arch + (u - .5) * 2.6 + d * tilt * .8 + m * p.roll];
    }, (i, j) => { const [d, m] = here(i, j); return [d, m, 1]; });
  }

  head(p) {
    this.on(p); const w = .15 + .85 * p.w, c = cos(p.pitch), tilt = tan(clamp(p.pitch, -.9, .9)); this.wide = 16;
    const V = [0, .15, .31, .42, .55, .66, .78, .88, .95, 1], cols = V.length * 2 - 1, U = [0, .06, .16, .34, .55, .76, .92, 1];
    const run = (x, P) => { for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const [a, b] = [P[i - 1], P[i]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return P[P.length - 1][1]; };
    const here = (i, j) => { const k = j - V.length + 1, x = V[abs(k)] * 17.4, a = run(x, [[0, 18.4], [5, 21.6], [13.4, 12], [17.4, -1]]), b = run(x, [[0, -11.4], [10.5, -13.6], [17.4, -3.2]]); return [a + (b - a) * U[i], (k < 0 ? -1 : 1) * x, x / 17.4]; };
    this.sheet(U.length, cols, HEAD + .5, (i, j) => {
      const [f, n, x] = here(i, j), q = loc(p, f * c, n * w);
      return [q.x, q.y, p.h + 5.4 + 6 * (1 - pow(x, 2.6)) * (1 - .4 * pow(clamp((f - 4) / 18, 0, 1), 2)) + f * tilt * .8];
    }, (i, j) => { const [f, n] = here(i, j); return [f, n, 1]; });
  }

  // Venom claws: a thick curved base narrowing to a black needle.
  claws(b, p) {
    this.on(p); const j = b.gape ?? .3, w = .05 + .95 * p.w;
    for (const d of [-1, 1]) {
      const [a, e, f, g] = [loc(p, -4, d * 10 * w), loc(p, 8, d * (28 + j * 7) * w), loc(p, 27, d * (25 + j * 11) * w), loc(p, 36, d * (1.5 + j * 13) * w)], pts = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18, u = 1 - t, m = k => u * u * u * a[k] + 3 * u * u * t * e[k] + 3 * u * t * t * f[k] + t * t * t * g[k], r = 5.6 * (1 - t) + .4;
        pts.push([m('x'), m('y'), p.h + 4.4 - 2 * t, r, r * .85, t]);
      }
      this.tube(pts, 9, CLAW + .5, t => .5 + .5 * min(1, t * 4));
    }
  }

  // Positions between the points of a whisker, without corners.
  static along(p, n, t) {
    const x = clamp(t * n, 0, n - .0001), i = Math.floor(x), f = x - i, a = p[max(0, i - 1)], b = p[i], c = p[i + 1], d = p[min(n, i + 2)];
    const m = k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f);
    return [m('x'), m('y')];
  }

  feeler(p, w) {
    this.on(p); const pts = [], tip = p.z + 1.2 + 9 * (w.lift ?? .4);
    for (let i = 0; i <= 36; i++) { const t = i / 36, q = Skin.along(w.pts, w.n, t), r = 1.75 - 1.4 * t; pts.push([q[0], q[1], (p.h + 6) * (1 - t) + tip * t + 7 * sin(t * 3.14), r, r, t]); }
    this.tube(pts, 6, FEELER + .5, t => .5 + .5 * min(1, t * 8));
  }

  prong(p, w) {
    this.on(p); const pts = [], z = p.h + 4, up = 5 * (w.up || 0);
    const place = t => { const q = Skin.along(w.pts, w.n, t); return [q[0], q[1], z * (1 - t * .8) + sin(t * 3.14) * (4 + up)]; };
    for (let i = 0; i <= 25; i++) { const t = i / 25, r = 4 - 3.7 * t; pts.push([...place(t), r, r, t]); }
    this.tube(pts, 8, PRONG + .3, t => .5 + .5 * min(1, t * 5));
    for (const i of [3, 5, 7]) {                                                               // the same three hooks on the outside
      const t = i / 10, a = place(t), b = place(t + .05), l = hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
      const at = (f, m) => [a[0] + ux * f + uy * w.side * m, a[1] + uy * f - ux * w.side * m, a[2] + .4];
      this.tube([[...at(0, 0), 2.6, 1.8, .5], [...at(3.4, 4), 1.3, 1, .5], [...at(7, 9), .15, .15, .5]], 6, PRONG + .6);
    }
  }

  // ---------- painting ----------
  draw(body, ox, oy, dt) {
    if (this.lost) return;
    const g = this.g, px = Math.round(this.size * clamp(devicePixelRatio || 1, 2, 3)); if (px !== this.px) this.resize(px);
    this.canvas.style.transform = `translate(${ox}px,${oy}px)`;
    this.build(body, dt);
    g.bindVertexArray(this.vao); g.bindBuffer(g.ARRAY_BUFFER, this.vbo); g.bufferSubData(g.ARRAY_BUFFER, 0, this.data, 0, this.count * ROW);
    if (!this.fixed) { g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(this.index), g.STATIC_DRAW); this.fixed = this.index.length; this.index = []; }

    const rects = new Float32Array(32), radii = new Float32Array(8);
    this.stones.forEach((s, i) => { const o = min(C.overlap || 0, (s.r - s.x) * .3, (s.b - s.y) * .3); rects.set([s.x + o, s.y + o, s.r - o, s.b - o], i * 4); radii[i] = max(0, min(s.radius || 0, (s.r - s.x) / 2, (s.b - s.y) / 2) - o); });
    const solid = (prog, shadow) => {
      g.useProgram(prog.p); g.uniform4f(prog.at('box'), ox / SCALE, oy / SCALE, this.size / SCALE, this.size / SCALE);
      g.uniform4fv(prog.at('stone'), rects); g.uniform1fv(prog.at('round_'), radii); g.uniform1i(prog.at('shadow'), shadow); 
      if (!shadow) {
        g.uniform3fv(prog.at('side'), this.side); g.uniform3fv(prog.at('warm'), C.sky?.warm || [1, 1, 1]); g.uniform3fv(prog.at('cool'), C.sky?.cool || [1, 1, 1]); g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, this.tag); g.uniform1i(prog.at('tag'), 2);
        g.uniform3f(prog.at('mood'), (.75 + .25 * sin(this.breath)) * (C.sky?.glow ?? 1), max(0, (body.raise || 0) - .15) * (sin(body.time * 5) + sin(body.time * 13.7) > .3 ? 1 : 0), body.time % 100);
      }
      g.bindVertexArray(this.vao); g.drawElements(g.TRIANGLES, this.fixed, g.UNSIGNED_SHORT, 0);
    };
    const T = this.tex, into = t => { g.bindFramebuffer(g.FRAMEBUFFER, t ? t.f : null); g.viewport(0, 0, t ? this.half : px, t ? this.half : px); };
    const wipe = (from, to, x, y) => {
      into(to); g.useProgram(this.blur.p); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, from.t); g.uniform1i(this.blur.at('a'), 0);
      g.uniform2f(this.blur.at('d'), x / this.size, y / this.size); g.bindVertexArray(this.none); g.drawArrays(g.TRIANGLES, 0, 3);
    };
    g.clearColor(0, 0, 0, 0); g.disable(g.DEPTH_TEST); g.disable(g.BLEND);
    into(T[0]); g.clear(g.COLOR_BUFFER_BIT); solid(this.dark, true);
    let high = 0; for (const p of body.seg) high += max(0, p.z - p.floor) / N;                  // the higher it hangs, the softer its shadow
    const a = .28 + high * .05, b = 1.5 + high * .06;
    wipe(T[0], T[1], a, 0); wipe(T[1], T[0], 0, a); wipe(T[0], T[2], b, 0); wipe(T[2], T[3], 0, b);

    into(null); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    g.useProgram(this.cast.p); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, T[0].t); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, T[3].t);
    g.uniform1i(this.cast.at('a'), 0); g.uniform1i(this.cast.at('b'), 1); g.uniform2f(this.cast.at('k'), .36 * (C.sky?.shade ?? 1), .34 * (C.sky?.shade ?? 1)); g.bindVertexArray(this.none); g.drawArrays(g.TRIANGLES, 0, 3);
    g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL); solid(this.solid, false);
  }
}
C.Skin = Skin;
})();
