/* TEN — the film. A pure function of time: give it a second count and it returns the whole
   state of the room (camera, which painting, how dissolved, light, flashes, captions).
   Twenty-six bars at 100 bpm; every cut lands on a bar line. */
(function () {
'use strict';
const TEN = window.TEN;
const BAR = 2.4;
const F = TEN.F = { BAR, tBurst: BAR, tRing: BAR * 2, t0: BAR * 3, per: BAR * 2 };
F.tWall = F.t0 + F.per * 10;      // 55.2
F.tImp = F.tWall + 3.6;           // 58.8
F.tFlash = F.tWall + BAR * 2;     // 60.0
F.tEnd = F.tFlash + 3.9;          // 63.9

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sm5 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/* camera: a list of moves; neighbours cross-fade so velocity never jumps */
let segs = null, segKey = '';
function buildSegs(env) {
  const A = TEN.ART, list = [];
  const pose = (az, el, dist, tx, ty, tz, roll) => ({ az, el, dist, tx: tx || 0, ty: ty || 0, tz: tz || 0, roll: roll || 0 });
  list.push({ t0: 0, t1: F.tRing, a: pose(-0.75, 1.02, 16.5), b: pose(-0.22, 0.6, 11.5) });
  list.push({ t0: F.tRing, t1: F.t0 - 0.1, a: pose(-0.36, 0.46, 12.6), b: pose(0.0, 0.12, env.dOv, 0, 0, 0) });
  A.forEach((art, k) => {
    const fit = env.fit(k), s = art.shot;
    const mk = q => pose(q[0], q[1], fit * q[2], (q[3] - 0.5) * 2 * art.hw, (0.5 - q[4]) * 2 * art.hh, 0, q[5]);
    list.push({ t0: F.t0 + k * F.per - 0.1, t1: F.t0 + (k + 1) * F.per - 0.1, a: mk(s.a), b: mk(s.b) });
  });
  list.push({ t0: F.tWall - 0.1, t1: F.tEnd + 1, a: pose(0.24, 0.07, env.dWall * 0.9), b: pose(-0.16, 0.0, env.dWall * 1.2) });
  return list;
}
function segPose(s, t) {
  const u = clamp((t - s.t0) / (s.t1 - s.t0), -0.3, 1.3), o = {};
  for (const k in s.a) o[k] = lerp(s.a[k], s.b[k], u);
  return o;
}
function camAt(t) {
  const HB = 0.85;
  let i = 0;
  while (i < segs.length - 1 && t >= segs[i].t1) i++;
  let p = segPose(segs[i], t);
  const mix = (a, b, w) => { const o = {}; for (const k in a) o[k] = lerp(a[k], b[k], w); return o; };
  if (i > 0 && t < segs[i].t0 + HB) p = mix(segPose(segs[i - 1], t), p, sm5(0, 1, (t - segs[i].t0 + HB) / (2 * HB)));
  else if (i < segs.length - 1 && t > segs[i].t1 - HB) p = mix(p, segPose(segs[i + 1], t), sm5(0, 1, (t - (segs[i].t1 - HB)) / (2 * HB)));
  return p;
}

/* fill `rig` for film time t */
TEN.filmRig = function (t, rig, env) {
  const key = env.key;
  if (!segs || key !== segKey) { segs = buildSegs(env); segKey = key; }
  const A = TEN.ART;
  const k = clamp(Math.floor((t - F.t0 + 1.0) / F.per), 0, 9), tk = F.t0 + k * F.per;
  let a = k, b = k, T = 0;
  if (k >= 1) { const u = (t - (tk - 1.0)) / 2.2; if (u < 1) { a = k - 1; b = k; T = clamp(u, 0, 1); } }
  rig.a = a; rig.b = b; rig.T = T;
  rig.galaxy = 1 - sm5(F.tRing - 0.2, F.tRing + 2.0, t);
  const bu = clamp((t - F.tBurst) / 2.8, 0, 1); rig.burst = 1 - Math.pow(1 - bu, 3);
  rig.focus = sm5(F.t0 - 1.0, F.t0 + 0.9, t) * (1 - sm5(F.tWall - 0.8, F.tWall + 1.3, t));
  rig.wall = t > F.t0 + 3 ? 1 : 0;
  rig.ring = -2.2 * (1 - sm5(F.tRing - 0.5, F.t0 + 0.2, t));
  rig.implode = sm5(F.tImp, F.tFlash, t);
  rig.vis = t < F.tFlash + 0.05 ? 1 : 0;
  rig.hold = 0;
  rig.relief = t < F.t0 || t > F.tWall - 0.5 ? 1 : lerp(0.3, A[k].rf, sm(tk + 0.5, tk + 3.9, t));
  rig.life = 1.7;
  const e = Math.sin(Math.PI * T), fm = Math.sin(Math.PI * rig.focus);
  rig.energy = 1.05;
  rig.trail = Math.max(e * 0.86, fm * 0.8, rig.galaxy * 0.35, t < F.tFlash ? rig.implode * 0.9 : 0.5);
  rig.bloom = 0.2 + 0.3 * e + rig.galaxy * 0.22 + fm * 0.3 + rig.implode * 1.2;
  rig.thr = 0.9 - 0.25 * rig.implode;
  // flashes on the beats
  const fl = (t0, amt, k2) => (t >= t0 ? amt * Math.exp(-(t - t0) * (k2 || 5)) : 0);
  let flash = fl(F.tBurst, 0.55, 3.5) + fl(F.tWall, 0.12) + fl(F.tFlash, 1.7, 1.7) + fl(F.t0 + 5 * F.per + 2.4, 0.16, 6);
  for (let i = 0; i < 10; i++) flash += fl(F.t0 + i * F.per, 0.06, 6);
  rig.flash = flash;
  rig.fade = sm(0, 0.5, t) * (1 - sm(F.tEnd - 0.6, F.tEnd, t));
  // a ripple when each painting lands, and the spark between the fingers
  let pt = -99, pk = 0, ps = 0;
  for (let i = 0; i < 10; i++) { const tl = F.t0 + i * F.per + 1.1; if (t >= tl) { pt = tl; pk = i; ps = 0.7; } }
  const tSpark = F.t0 + 5 * F.per + 2.4;
  if (t >= tSpark && t < F.t0 + 6 * F.per - 0.8) { pt = tSpark; pk = 5; ps = 1.7; }
  rig.pulse[0] = A[pk].piv[0]; rig.pulse[1] = A[pk].piv[1]; rig.pulse[2] = Math.max(0, t - pt); rig.pulse[3] = t - pt < 4 ? ps : 0;
  // camera and light
  const c = camAt(t);
  if (T > 0) {                         // between paintings the camera breathes out to take in the whole figure
    const pull = sm(0, 1, e) * 0.92, wide = Math.max(lerp(env.fit(a), env.fit(b), T), env.dFig * (A[b].midAmt > 0.5 ? 1 : 0.6));
    c.dist = lerp(c.dist, Math.max(c.dist, wide), pull); c.tx = lerp(c.tx, 0, pull); c.ty = lerp(c.ty, 0, pull);
    c.roll *= 1 - pull * 0.6; c.el = lerp(c.el, 0.04, pull * 0.6);
  }
  Object.assign(rig.cam, c);
  rig.cam.sx = 0; rig.cam.sy = 0;
  rig.light[0] = c.tx + Math.sin(t * 0.8) * 1.3; rig.light[1] = c.ty + 0.45 + Math.cos(t * 0.6) * 0.5; rig.light[2] = 1.6;
  rig.fog[0] = rig.wall > 0.5 ? 60 : lerp(60, env.dOv - 2, sm(F.tRing, F.tRing + 2.2, t)); rig.fog[1] = rig.fog[0] + 7;
  const tk2 = clamp(Math.floor((t - F.t0 + 0.2) / F.per), 0, 9);
  rig.tintK = t < F.t0 ? -1 : (t > F.tWall ? -1 : tk2);
  rig.shade = 0.75; rig.glow = 1; rig.dust = 0.5; rig.ca = 0.012 + 0.05 * Math.max(e, rig.implode); rig.vig = 0.6; rig.grain = 0.035;
  rig.mirrorShare = 0.34;
};

/* captions for film time t: returns what should be on screen */
TEN.filmText = function (t) {
  const A = TEN.ART, o = { center: null, card: null };
  const win = (a, b) => sm(a, a + 0.55, t) * (1 - sm(b - 0.5, b, t));
  if (t < 2.3) o.center = { big: false, a: 'Five centuries of looking.', w: win(0.35, 2.25) };
  else if (t < F.tRing) o.center = { big: false, a: 'Ten paintings.', w: win(2.75, 4.7) };
  else if (t < F.t0 - 0.2) o.center = { big: true, a: 'TEN', b: 'one room, made of light', w: win(F.tRing + 0.2, F.t0 - 0.35) };
  else if (t > F.tFlash + 0.25) o.center = { big: true, a: 'TEN', b: 'every dab of paint, a point of light', w: win(F.tFlash + 0.3, F.tEnd - 0.2) };
  const k = clamp(Math.floor((t - F.t0) / F.per), 0, 9), tk = F.t0 + k * F.per;
  if (t >= F.t0 && t < F.tWall) {
    const w = sm(tk + 1.05, tk + 1.7, t) * (1 - sm(tk + 3.3, tk + 3.7, t));
    o.card = { k, no: ROMAN[k], title: A[k].title, by: A[k].artist + ' · ' + A[k].year, w, wipe: sm(tk + 1.05, tk + 2.0, t) };
  }
  return o;
};
})();
