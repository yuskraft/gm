'use strict';
// Sound of the terrarium, made on the spot from filtered noise: wind, grass, many small feet, crickets at night.
(() => {
const C = globalThis.__centipede ||= {}, { random, min, max } = Math;
let a, out, wind, windTone, leaves, night, hiss, last = 0, chirp = 0;
const S = C.sound = {
  on: false,
  toggle() {
    if (!a) {
      a = new AudioContext(); out = a.createGain(); out.gain.value = 0; out.connect(a.destination);
      hiss = a.createBuffer(1, a.sampleRate * 4, a.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
      const bed = (type, f, q) => { const s = a.createBufferSource(), t = a.createBiquadFilter(), v = a.createGain(); s.buffer = hiss; s.loop = true; t.type = type; t.frequency.value = f; t.Q.value = q; v.gain.value = 0; s.connect(t).connect(v).connect(out); s.start(0, random() * 3); return [t, v.gain]; };
      [windTone, wind] = bed('lowpass', 380, .4); [, leaves] = bed('bandpass', 4200, .5);
    }
    S.on = !S.on; a.resume(); out.gain.setTargetAtTime(S.on ? 1 : 0, a.currentTime, .4); return S.on;
  },
  // gust 0..1, dark 0..1
  air(gust, dark) {
    if (!S.on) return; const t = a.currentTime;
    wind.setTargetAtTime(.035 + .1 * gust, t, .5); windTone.frequency.setTargetAtTime(260 + 420 * gust, t, .6); leaves.setTargetAtTime(.002 + .013 * gust * gust, t, .35);
    if (dark > .5 && t > chirp) {                // one cricket at a time, never quite regular
      chirp = t + .8 + random() * 2.2; const f = 4100 + random() * 500, p = a.createStereoPanner(), v = a.createGain(), o = a.createOscillator(); p.pan.value = random() * 1.6 - .8; o.frequency.value = f; v.gain.value = 0; o.connect(v).connect(p).connect(out);
      const n = 3 + (random() * 3 | 0), loud = .006 + random() * .008; for (let i = 0; i < n; i++) { const s = t + i * .055; v.gain.setValueAtTime(0, s); v.gain.linearRampToValueAtTime(loud * dark, s + .012); v.gain.linearRampToValueAtTime(0, s + .04); }
      o.start(t); o.stop(t + n * .055 + .05);
    }
  },
  // A foot comes down: on stone a tick, in grass a brush, on earth almost nothing.
  step(ground, pan, pace) {
    if (!S.on) return; const t = a.currentTime; if (t - last < .035 + random() * .03) return; last = t;
    const [f, q, len, loud] = { stone: [3600, 5, .018, .11], grass: [2300, .8, .07, .028], earth: [900, 1.2, .03, .05], skin: [600, 1, .03, .018] }[ground];
    const s = a.createBufferSource(), b = a.createBiquadFilter(), v = a.createGain(), p = a.createStereoPanner(); s.buffer = hiss; b.type = 'bandpass'; b.frequency.value = f * (.8 + random() * .45); b.Q.value = q; p.pan.value = max(-1, min(1, pan)) * .7;
    const k = loud * (.35 + random() * .65) * (.5 + .5 * pace); v.gain.setValueAtTime(k, t); v.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(b).connect(v).connect(p).connect(out); s.start(t, random() * 3.8, len + .02);
  },
};
})();
