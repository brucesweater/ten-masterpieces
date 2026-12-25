/* TEN — sound. Everything is synthesised in the browser: a one-minute score for the film
   (D minor, 100 bpm, one chord per painting) and a soft chord when you walk between paintings. */
(function () {
'use strict';
const TEN = window.TEN;
const AU = TEN.audio = { on: true };
let ac = null, bus = null, filmBus = null;

const hz = m => 440 * Math.pow(2, (m - 69) / 12);
/* one chord per painting: bass, pad voicing, arpeggio notes (MIDI) */
const CH = {
  Dm: { bass: 38, pad: [50, 57, 64, 65], arp: [62, 65, 69, 74, 76] },
  Bb: { bass: 46, pad: [58, 62, 65, 69], arp: [58, 62, 65, 69, 74] },
  F:  { bass: 41, pad: [53, 60, 65, 69], arp: [60, 65, 69, 72, 77] },
  C:  { bass: 36, pad: [48, 55, 62, 64], arp: [60, 64, 67, 72, 74] },
  Gm: { bass: 43, pad: [55, 58, 62, 69], arp: [58, 62, 67, 70, 74] },
  A:  { bass: 45, pad: [57, 61, 64, 69], arp: [61, 64, 69, 73, 76] },
  D:  { bass: 38, pad: [50, 57, 62, 66, 69], arp: [62, 66, 69, 74, 78] }
};
const SEQ = ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A', 'Bb', 'C'];
AU.SEQ = SEQ;

function impulse(ctx, secs, decay) {
  const len = Math.floor(ctx.sampleRate * secs), buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c); let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len, n = Math.random() * 2 - 1;
      lp += (n - lp) * (0.55 - 0.4 * t);                       // the tail gets darker
      d[i] = lp * Math.pow(1 - t, decay) * (i < 400 ? i / 400 : 1);
    }
  }
  return buf;
}
let noiseBuf = null;
function noise(ctx) {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return (noiseBuf = b);
}

/* dry + reverb + delay into a compressor */
function makeBus(ctx, dest, level) {
  const out = ctx.createGain(); out.gain.value = level;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 14; comp.ratio.value = 4; comp.attack.value = 0.006; comp.release.value = 0.3;
  const dry = ctx.createGain();
  const rev = ctx.createConvolver(); rev.buffer = impulse(ctx, 3.2, 2.4);
  const revG = ctx.createGain(); revG.gain.value = 0.5;
  const dly = ctx.createDelay(1.5); dly.delayTime.value = 0.45;
  const fb = ctx.createGain(); fb.gain.value = 0.36;
  const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2400;
  const dIn = ctx.createGain(); dIn.gain.value = 0.5;
  dIn.connect(dly); dly.connect(dlp); dlp.connect(fb); fb.connect(dly); dlp.connect(dry); dlp.connect(rev);
  dry.connect(comp); rev.connect(revG); revG.connect(comp); comp.connect(out); out.connect(dest);
  return { ctx, out, dry, rev, dly: dIn };
}

function env(g, t, a, peak, d, sus, hold, rel) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.linearRampToValueAtTime(sus, t + a + d);
  g.gain.setValueAtTime(sus, t + a + d + hold);
  g.gain.linearRampToValueAtTime(0.0001, t + a + d + hold + rel);
  return t + a + d + hold + rel;
}

function pad(B, t, dur, notes, level, bright) {
  const ctx = B.ctx, f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.6;
  f.frequency.setValueAtTime(420, t);
  f.frequency.linearRampToValueAtTime(bright, t + dur * 0.55);
  f.frequency.linearRampToValueAtTime(bright * 0.6, t + dur + 1.2);
  const g = ctx.createGain(); const end = env(g, t, 1.0, level, 0.2, level * 0.9, Math.max(0.1, dur - 1.2), 1.7);
  f.connect(g); g.connect(B.dry);
  const s = ctx.createGain(); s.gain.value = 0.55; g.connect(s); s.connect(B.rev);
  notes.forEach((m, i) => {
    [-7, 7].forEach(c => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = c + i * 1.3;
      const og = ctx.createGain(); og.gain.value = 0.2;
      o.connect(og); og.connect(f); o.start(t); o.stop(end + 0.05);
    });
  });
}
function bass(B, t, dur, m, level) {
  const ctx = B.ctx, g = ctx.createGain(); const end = env(g, t, 0.06, level, 0.3, level * 0.8, Math.max(0.05, dur - 0.5), 0.5);
  g.connect(B.dry);
  [[m, 'sine', 1], [m + 12, 'triangle', 0.3]].forEach(v => {
    const o = ctx.createOscillator(); o.type = v[1]; o.frequency.value = hz(v[0]);
    const og = ctx.createGain(); og.gain.value = v[2]; o.connect(og); og.connect(g); o.start(t); o.stop(end + 0.05);
  });
}
function pluck(B, t, m, level, send) {
  const ctx = B.ctx, g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.55);
  g.connect(B.dry);
  const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(B.dly);
  [[m, 'triangle', 1], [m + 12, 'sine', 0.25]].forEach(v => {
    const o = ctx.createOscillator(); o.type = v[1]; o.frequency.value = hz(v[0]);
    const og = ctx.createGain(); og.gain.value = v[2]; o.connect(og); og.connect(g); o.start(t); o.stop(t + 0.6);
  });
}
function bell(B, t, m, level, len) {
  const ctx = B.ctx, g = ctx.createGain(); len = len || 2.6;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0004, t + len);
  g.connect(B.rev); const d = ctx.createGain(); d.gain.value = 0.45; g.connect(d); d.connect(B.dry);
  [[1, 1], [2.76, 0.22], [5.4, 0.08]].forEach(v => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(m) * v[0];
    const og = ctx.createGain(); og.gain.value = v[1]; o.connect(og); og.connect(g); o.start(t); o.stop(t + len + 0.05);
  });
}
function impact(B, t, level) {
  const ctx = B.ctx, o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.5);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 1.7);
  o.connect(g); g.connect(B.dry); o.start(t); o.stop(t + 1.8);
  const n = ctx.createBufferSource(); n.buffer = noise(ctx);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(120, t + 0.6);
  const ng = ctx.createGain(); ng.gain.setValueAtTime(level * 0.5, t); ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.8);
  n.connect(f); f.connect(ng); ng.connect(B.dry); const s = ctx.createGain(); s.gain.value = 0.6; ng.connect(s); s.connect(B.rev);
  n.start(t); n.stop(t + 0.9);
}
function riser(B, tEnd, dur, level) {
  const ctx = B.ctx, t = tEnd - dur, n = ctx.createBufferSource(); n.buffer = noise(ctx); n.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
  f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(5200, tEnd);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, tEnd - 0.02);
  g.gain.linearRampToValueAtTime(0.0001, tEnd + 0.04);
  n.connect(f); f.connect(g); g.connect(B.dry); const s = ctx.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(B.rev);
  n.start(t); n.stop(tEnd + 0.1);
}
function glide(B, t, dur, m0, m1, level) {
  const ctx = B.ctx, o = ctx.createOscillator(); o.type = 'triangle';
  o.frequency.setValueAtTime(hz(m0), t); o.frequency.exponentialRampToValueAtTime(hz(m1), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + dur * 0.9);
  g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.03);
  o.connect(g); g.connect(B.dry); g.connect(B.rev); o.start(t); o.stop(t + dur + 0.1);
}

/* the whole film score, scheduled against `at(filmTime) -> context time` */
AU.schedule = function (B, at, F) {
  const beat = 0.6, per = F.per;
  // opening: a drone in the dark, three bells
  pad(B, at(0.1), F.t0 - 0.6, [38, 45, 50], 0.1, 500);
  bell(B, at(0.4), 74, 0.12); bell(B, at(1.5), 81, 0.1); bell(B, at(2.05), 77, 0.07);
  riser(B, at(F.tBurst), 1.3, 0.1); impact(B, at(F.tBurst), 0.7);
  bell(B, at(F.tBurst + 0.02), 86, 0.12, 3.5); bell(B, at(F.tBurst + 0.6), 81, 0.08); bell(B, at(F.tRing), 89, 0.09, 3.2);
  for (let i = 0; i < 4; i++) pluck(B, at(F.tRing + i * beat), [62, 69, 74, 81][i], 0.07, 0.8);
  riser(B, at(F.t0), 1.6, 0.13);
  for (let k = 0; k < 10; k++) {
    const c = CH[SEQ[k]], t = F.t0 + k * per, lift = k / 9;
    impact(B, at(t), 0.55 + 0.25 * lift);
    pad(B, at(t - 0.35), per + 0.2, c.pad, 0.085 + 0.035 * lift, 800 + 1100 * lift);
    if (k < 4) bass(B, at(t), per, c.bass, 0.2);
    else for (let i = 0; i < 8; i++) bass(B, at(t + i * beat), beat * 0.92, c.bass, i % 4 === 0 ? 0.24 : 0.17);
    const step = k >= 6 ? beat / 4 : beat / 2, count = Math.round(per / step);
    const pat = k >= 6 ? [0, 2, 4, 2, 1, 3, 4, 3] : [0, 2, 1, 3, 2, 4, 3, 1];
    for (let i = 0; i < count; i++) {
      if (k === 0 && i % 2 === 1) continue;
      const m = c.arp[pat[i % pat.length]] + (k >= 8 && i % 8 === 7 ? 12 : 0);
      const acc = i % (k >= 6 ? 4 : 2) === 0 ? 1 : 0.6;
      pluck(B, at(t + i * step), m, (0.045 + 0.04 * lift) * acc, 0.7);
    }
    bell(B, at(t + 1.1), c.arp[2] + 12, 0.075 + 0.03 * lift, 3);
    if (k === 5) { impact(B, at(t + 2.4), 0.5); bell(B, at(t + 2.4), 93, 0.14, 3); bell(B, at(t + 2.43), 86, 0.1, 3); }
    riser(B, at(t + per), 0.9, 0.07 + 0.05 * lift);
  }
  // finale: the wall of ten in D major, then everything falls into one note
  const d = CH.D;
  impact(B, at(F.tWall), 0.95);
  pad(B, at(F.tWall - 0.35), F.tFlash - F.tWall + 0.4, d.pad, 0.14, 2400);
  bass(B, at(F.tWall), F.tFlash - F.tWall, d.bass, 0.24);
  for (let i = 0; i < 16; i++) pluck(B, at(F.tWall + i * 0.15), d.arp[[0, 1, 2, 3, 4, 3, 2, 1][i % 8]] + (i >= 8 ? 12 : 0), 0.08, 0.7);
  for (let i = 0; i < 8; i++) pluck(B, at(F.tWall + 2.4 + i * 0.15), d.arp[[4, 3, 2, 1, 0, 1, 2, 3][i % 8]] + 12, 0.07, 0.7);
  riser(B, at(F.tFlash), F.tFlash - F.tImp, 0.2);
  glide(B, at(F.tImp), F.tFlash - F.tImp, 50, 86, 0.07);
  impact(B, at(F.tFlash), 1.0);
  [62, 69, 74, 78, 81, 86].forEach((m, i) => bell(B, at(F.tFlash + i * 0.035), m, 0.13, 4.2));
  pad(B, at(F.tFlash), 1.6, [38, 50, 57, 62], 0.1, 700);
};

function ensure() {
  if (ac) return ac;
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  try { ac = new C(); bus = makeBus(ac, ac.destination, 0.75); } catch (e) { ac = null; }
  return ac;
}
AU.unlock = function () { const c = ensure(); if (c && c.state === 'suspended') c.resume().catch(() => {}); };
AU.setOn = function (v) {
  AU.on = v;
  if (bus) bus.out.gain.setTargetAtTime(v ? 0.75 : 0, ac.currentTime, 0.05);
  if (filmBus) filmBus.out.gain.setTargetAtTime(v ? 0.8 : 0, ac.currentTime, 0.05);
};

/* walking between paintings: its chord, quietly */
AU.visit = function (k) {
  if (!AU.on || !ensure() || ac.state !== 'running') return;
  const c = CH[SEQ[k]], t = ac.currentTime + 0.03;
  pad(bus, t, 1.6, c.pad, 0.05, 1100);
  c.arp.slice(0, 4).forEach((m, i) => pluck(bus, t + 0.25 + i * 0.13, m, 0.05, 0.8));
  bell(bus, t + 0.9, c.arp[2] + 12, 0.05, 2.5);
};
AU.whoosh = function () {
  if (!AU.on || !ensure() || ac.state !== 'running') return;
  riser(bus, ac.currentTime + 0.75, 0.7, 0.05);
};
AU.tick = function (m) {
  if (!AU.on || !ensure() || ac.state !== 'running') return;
  bell(bus, ac.currentTime + 0.01, m || 86, 0.06, 1.8);
};

AU.filmStart = function (F, fromT) {
  if (!ensure()) return;
  AU.unlock(); AU.filmStop(0.02);
  filmBus = makeBus(ac, ac.destination, AU.on ? 0.8 : 0);
  const t0 = ac.currentTime + 0.12 - (fromT || 0);
  try { AU.schedule(filmBus, ft => Math.max(ac.currentTime + 0.01, t0 + ft), F); } catch (e) { console.warn('score', e); }
};
AU.filmStop = function (fade) {
  if (!filmBus || !ac) return;
  const b = filmBus; filmBus = null;
  b.out.gain.cancelScheduledValues(ac.currentTime);
  b.out.gain.setTargetAtTime(0, ac.currentTime, fade || 0.15);
  setTimeout(() => { try { b.out.disconnect(); } catch (e) {} }, 1500);
};
AU.pause = function (p) { if (!ac) return; (p ? ac.suspend() : ac.resume()).catch(() => {}); };

/* render the score offline and report its loudness — used to check for clipping or silence */
AU.measure = async function (F) {
  const sr = 22050, ctx = new OfflineAudioContext(2, Math.ceil(sr * (F.tEnd + 1)), sr);
  const B = makeBus(ctx, ctx.destination, 0.8);
  AU.schedule(B, ft => Math.max(0.01, 0.05 + ft), F);
  const buf = await ctx.startRendering(), d = buf.getChannelData(0);
  let peak = 0; const win = Math.floor(sr * 2.4), rms = [];
  for (let i = 0; i < d.length; i += win) {
    let s = 0; const e = Math.min(d.length, i + win);
    for (let j = i; j < e; j++) { const v = Math.abs(d[j]); if (v > peak) peak = v; s += d[j] * d[j]; }
    rms.push(+Math.sqrt(s / (e - i)).toFixed(3));
  }
  return { peak: +peak.toFixed(3), rms };
};
})();
