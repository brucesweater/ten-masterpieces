/* TEN — the room itself: modes (ring of ten, one painting, film), camera, pointer, labels. */
(function () {
'use strict';
const TEN = window.TEN, G = TEN.gfx, M = TEN.mat, AU = TEN.audio, F = TEN.F, ART = TEN.ART;
const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mod = (a, n) => ((a % n) + n) % n;
const eio = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
const eo = u => 1 - Math.pow(1 - u, 3);
const lin = u => u;
const FOV = 35 * Math.PI / 180, TANH = Math.tan(FOV / 2), FLOOR = -1.75, RAD = 3.8, MINI = 0.8;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NEUTRAL = [0.9, 0.78, 0.62];

const rig = TEN.rig = {
  a: 0, b: 0, T: 0, hold: 0, focus: 0, ring: 0, wall: 0, galaxy: 1, burst: 0, implode: 0, vis: 1,
  relief: 1, life: 1, energy: 1.15, shade: 0.6, trail: 0, bloom: 0.2, thr: 0.88, flash: 0, fade: 0,
  glow: 1, dust: 0.5, ca: 0.02, vig: 0.55, grain: 0.03, mirrorShare: 0.34, tintK: -1,
  cam: { az: -0.6, el: 0.85, dist: 15, tx: 0, ty: 0, tz: 0, roll: 0, sx: 0, sy: 0 },
  light: [0, 0.6, 1.7], pulse: [0, 0, 99, 0], fog: [60, 67], tint: NEUTRAL.slice()
};
const st = TEN.st = {
  mode: 'boot', cur: 0, front: -1, ringGoal: 0, holdGoal: 0, queue: null, busy: false, spot: -1,
  user: { az: 0, el: 0, zoom: 1, px: 0, py: 0 }, reliefUser: 1, reliefIn: 1, pulseT0: -99, pulseS: 0,
  film: { on: false, t: 0, paused: false }, camRate: 0.9, time: 0, scale: 1, flashT0: -99, flashAmt: 0,
  ptr: { x: 0.5, y: 0.5, inside: false, down: false, moved: 0, hit: null, last: null, speed: 0 }
};

/* ---------- tweens ---------- */
const tweens = [];
function tween(o, k, to, dur, ease, done) {
  for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].o === o && tweens[i].k === k) tweens.splice(i, 1);
  tweens.push({ o, k, from: o[k], to, dur: Math.max(0.001, dur), t: 0, ease: ease || eio, done });
}
function runTweens(dt) {
  const fin = [];
  for (let i = tweens.length - 1; i >= 0; i--) {
    const w = tweens[i]; w.t += dt; const u = Math.min(1, w.t / w.dur);
    w.o[w.k] = w.from + (w.to - w.from) * w.ease(u);
    if (u >= 1) { tweens.splice(i, 1); if (w.done) fin.push(w.done); }
  }
  fin.forEach(f => f());
}

/* ---------- where the painting sits on screen ---------- */
function narrow() { return innerWidth < 760 || innerWidth / innerHeight < 0.9; }
function barFrac() { return clamp((innerHeight - innerWidth / 2.2) / 2 / innerHeight, 0, 0.13); }
function stage() {
  if (narrow()) return { cx: 0, cy: 0.4, sw: 0.9, sh: 0.4 };
  return { cx: 0.34, cy: 0.05, sw: 0.58, sh: 0.72 };
}
function fit(k, sg) {
  const a = ART[k], asp = innerWidth / innerHeight;
  return Math.max(a.hh / (TANH * sg.sh), a.hw / (TANH * asp * sg.sw)) * 1.05;
}
function dOverview() { return clamp(Math.max(10.4, RAD + 1.5 / (TANH * innerWidth / innerHeight)), 10.4, 19); }
function filmEnv() {
  const asp = innerWidth / innerHeight, bf = barFrac(), sg = { sw: 0.84, sh: (1 - 2 * bf) * 0.8 };
  return {
    key: innerWidth + 'x' + innerHeight, dOv: dOverview(),
    dWall: Math.max(6.4 / (TANH * asp * 0.92), 2.0 / (TANH * (1 - 2 * bf) * 0.85)),
    dFig: Math.max(1.75 / (TANH * (1 - 2 * bf) * 0.9), 1.75 / (TANH * asp * 0.8)),
    fit: k => fit(k, sg)
  };
}

/* ---------- camera ---------- */
let cm = null;
function matrices(c) {
  const ce = Math.cos(c.el);
  const eye = [c.tx + c.dist * Math.sin(c.az) * ce, Math.max(FLOOR + 0.2, c.ty + c.dist * Math.sin(c.el)), c.tz + c.dist * Math.cos(c.az) * ce];
  const view = M.look(eye, [c.tx, c.ty, c.tz], [Math.sin(c.roll), Math.cos(c.roll), 0]);
  const proj = M.persp(FOV, G.w / G.h, 0.05, 120, c.sx, c.sy);
  const vp = M.mul(proj, view);
  return { eye, vp, inv: M.inv(vp) };
}
function project(x, y, z) {
  const p = M.xf(cm.vp, x, y, z, 1);
  if (p[3] <= 0.01) return null;
  return [(p[0] / p[3] * 0.5 + 0.5) * innerWidth, (0.5 - p[1] / p[3] * 0.5) * innerHeight, p[3]];
}
function hitPlane(nx, ny) {
  const a = M.xf(cm.inv, nx, ny, -1, 1), b = M.xf(cm.inv, nx, ny, 1, 1);
  const o = [a[0] / a[3], a[1] / a[3], a[2] / a[3]], d = [b[0] / b[3] - o[0], b[1] / b[3] - o[1], b[2] / b[3] - o[2]];
  if (Math.abs(d[2]) < 1e-6) return null;
  const t = -o[2] / d[2]; if (t < 0) return null;
  return [o[0] + d[0] * t, o[1] + d[1] * t];
}
function ringCentre(k) {
  let s = k - rig.ring; s -= 10 * Math.floor(s / 10 + 0.5);
  const th = s * Math.PI * 2 / 10;
  return { s, p: [Math.sin(th) * RAD, 0, Math.cos(th) * RAD] };
}

/* ---------- labels ---------- */
function scaleSVG(cm2) {
  const Wd = 150, Ht = 62, person = 170, centre = Math.max(150, cm2[1] / 2 + 12), top = Math.max(person, centre + cm2[1] / 2);
  const s = Math.min((Ht - 6) / top, (Wd - 6) / (cm2[0] + 26 + 50));
  const base = Ht - 3, pw = 46 * s, ph = person * s, px = 3, hr = 11.5 * s;
  const x = px + pw + 26 * s, w = cm2[0] * s, h = cm2[1] * s, y = base - (centre * s) - h / 2;
  return '<svg viewBox="0 0 ' + Wd + ' ' + Ht + '" width="' + Wd + '" height="' + Ht + '" aria-hidden="true">' +
    '<line x1="0" y1="' + base + '" x2="' + Wd + '" y2="' + base + '" stroke="currentColor" stroke-opacity=".3" stroke-width="1"/>' +
    '<circle cx="' + (px + pw / 2) + '" cy="' + (base - ph + hr) + '" r="' + hr + '" fill="currentColor" fill-opacity=".55"/>' +
    '<rect x="' + (px + pw * 0.16) + '" y="' + (base - ph + hr * 2.25) + '" width="' + pw * 0.68 + '" height="' + (ph - hr * 2.25) + '" rx="' + pw * 0.3 + '" fill="currentColor" fill-opacity=".55"/>' +
    '<rect x="' + x + '" y="' + y + '" width="' + Math.max(1.5, w) + '" height="' + Math.max(1.5, h) + '" fill="var(--accent)" fill-opacity=".85"/></svg>';
}
const two = n => (n < 10 ? '0' : '') + n;
const fmt = v => String(v);
let labelK = -1, shownK = 0;
function setLabel(k, animate) {
  const a = ART[k];
  document.documentElement.style.setProperty('--accent', a.accent);
  $('lNo').textContent = two(k + 1);
  $('lTitle').textContent = a.title;
  $('lBy').textContent = a.artist + ', ' + a.year;
  $('lMeta').textContent = a.medium + ' · ' + fmt(a.cm[1]) + ' × ' + fmt(a.cm[0]) + ' cm · ' + a.where;
  $('lScale').innerHTML = scaleSVG(a.cm) + '<span>True size, beside a 1.7 m visitor</span>';
  $('bHold').textContent = 'Hold: ' + a.dissolve;
  shownK = k; setBlurb();
  document.querySelectorAll('.tick').forEach((t, i) => t.setAttribute('aria-current', i === k ? 'true' : 'false'));
  if (animate && labelK !== k && $('label').animate && !reduce)
    $('label').animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.2,.7,.2,1)' });
  labelK = k;
}
function setBlurb() {
  const a = ART[shownK];
  const sp = st.spot >= 0 ? a.spots[st.spot] : null;
  $('lEyebrow').textContent = sp ? 'Detail · ' + sp.name : '';
  $('lEyebrow').hidden = !sp;
  $('lBlurb').textContent = sp ? sp.text : a.blurb;
}
function buildSpots(k) {
  const box = $('spots'); box.innerHTML = '';
  ART[k].spots.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'spot'; b.type = 'button'; b.setAttribute('aria-label', 'Detail: ' + s.name);
    b.innerHTML = '<i></i><span>' + s.name + '</span>';
    b.addEventListener('click', e => { e.stopPropagation(); toggleSpot(i); });
    box.appendChild(b);
  });
  box.dataset.k = k;
}
function toggleSpot(i) {
  if (st.mode !== 'single' || st.busy) return;
  st.spot = st.spot === i ? -1 : i;
  setBlurb();
  document.querySelectorAll('.spot').forEach((b, j) => b.classList.toggle('on', j === st.spot));
  if (st.spot >= 0) {
    const a = ART[st.cur], s = a.spots[i];
    AU.tick(81 + i * 2);
    if (a.id === 'adam' && i === 0) setTimeout(() => { pulse((s.uv[0] - 0.5) * 2 * a.hw, (0.5 - s.uv[1]) * 2 * a.hh, 1.7); st.flashT0 = st.time; st.flashAmt = 0.16; AU.tick(93); }, 900);
  }
}
function pulse(x, y, s) { rig.pulse[0] = x; rig.pulse[1] = y; st.pulseT0 = st.time; st.pulseS = s; }

function ui() {
  const b = document.body;
  b.classList.toggle('m-overview', st.mode === 'overview' || st.mode === 'boot');
  b.classList.toggle('m-single', st.mode === 'single');
  $('bGallery').hidden = st.mode !== 'single';
  $('hint').textContent = st.mode === 'single'
    ? (matchMedia('(pointer: coarse)').matches ? 'Drag to orbit · pinch to zoom · tap the paint' : 'Drag to orbit · scroll to zoom · click the paint · hold Space to dissolve')
    : 'Drag to turn the ring · click a painting to step closer';
}

/* ---------- moving between paintings ---------- */
function resetUser() { const u = st.user; tween(u, 'az', 0, 1.2); tween(u, 'el', 0, 1.2); tween(u, 'zoom', 1, 1.2); tween(u, 'px', 0, 1.2); tween(u, 'py', 0, 1.2); }
function enter(k) {
  if (st.mode !== 'overview' || st.busy) return;
  st.busy = true; st.cur = k; rig.a = rig.b = k; rig.T = 0; st.mode = 'single'; st.spot = -1;
  resetUser(); st.reliefIn = 0.25; tween(st, 'reliefIn', 1, 3.2, eo);
  buildSpots(k); setLabel(k, true); ui(); AU.visit(k);
  tween(rig, 'focus', 1, reduce ? 0.01 : 2.3, eio, () => { st.busy = false; });
}
function leave() {
  if (st.mode !== 'single' || st.busy) return;
  st.busy = true; st.spot = -1; st.holdGoal = 0; st.mode = 'overview';
  rig.ring = st.ringGoal = st.cur; st.front = st.cur;
  setLabel(st.cur, false); ui(); AU.whoosh();
  tween(rig, 'focus', 0, reduce ? 0.01 : 2.0, eio, () => { st.busy = false; });
}
function go(k) {
  if (st.mode === 'overview') { st.ringGoal = Math.round(st.ringGoal) + (k > 0 ? 1 : -1); return; }
  if (st.mode !== 'single') return;
  k = mod(k, 10);
  if (st.busy) { if (rig.T > 0) st.queue = k; return; }
  if (k === st.cur) return;
  st.busy = true; st.spot = -1; st.holdGoal = 0; rig.b = k; rig.T = 0;
  buildSpots(k); setLabel(k, true); resetUser(); AU.visit(k);
  tween(st, 'reliefIn', 0.4, 1.3);
  tween(rig, 'T', 1, reduce ? 0.01 : 2.5, lin, () => {
    rig.a = k; rig.T = 0; st.cur = k; st.busy = false;
    tween(st, 'reliefIn', 1, 2.4, eo);
    pulse(ART[k].piv[0], ART[k].piv[1], 0.6);
    if (st.queue != null) { const q = st.queue; st.queue = null; go(q); }
  });
}
const step = d => (st.mode === 'overview' ? go(d) : go(st.cur + d));

/* ---------- film ---------- */
function filmStart() {
  if (st.film.on || st.mode === 'boot') return;
  AU.unlock();
  tweens.length = 0;
  st.film = { on: true, t: 0, paused: false };
  st.mode = 'film'; st.busy = false; st.queue = null; st.spot = -1; st.holdGoal = 0; rig.hold = 0;
  document.body.classList.add('cine'); $('cine').hidden = false; ui();
  document.documentElement.style.setProperty('--bar', (barFrac() * 100).toFixed(2) + 'vh');
  AU.filmStart(F, 0);
}
function filmStop() {
  if (!st.film.on) return;
  st.film.on = false; AU.filmStop(0.25); AU.pause(false);
  document.body.classList.remove('cine'); $('cine').hidden = true;
  st.mode = 'overview'; st.cur = 0; st.front = -1;
  Object.assign(rig, { a: 0, b: 0, T: 0, focus: 0, wall: 0, galaxy: 0, burst: 1, hold: 0, vis: 1, flash: 0, implode: 1, fade: 0, life: 1, energy: 1.15, shade: 0.6, mirrorShare: 0.34, tintK: -1 });
  rig.ring = st.ringGoal = 0; rig.pulse[3] = 0; st.pulseS = 0; st.reliefIn = 1;
  Object.assign(rig.cam, { az: 0.3, el: 0.3, dist: dOverview() + 4, tx: 0, ty: 0, tz: 0, roll: 0 });
  st.camRate = 1.2; tween(st, 'camRate', 3.2, 3);
  tween(rig, 'implode', 0, reduce ? 0.01 : 2.2, eo); tween(rig, 'fade', 1, 0.9);
  ui();
}
function filmFrame(dt) {
  const f = st.film;
  if (!f.paused) f.t += dt;
  if (f.t >= F.tEnd) { filmStop(); return false; }
  TEN.filmRig(f.t, rig, filmEnv());
  const tx = TEN.filmText(f.t), cc = $('cCenter'), cd = $('cCard');
  if (tx.center && tx.center.w > 0.002) {
    if (cc.dataset.k !== tx.center.a + (tx.center.b || '')) {
      cc.dataset.k = tx.center.a + (tx.center.b || '');
      cc.className = 'c-center' + (tx.center.big ? ' big' : '');
      cc.innerHTML = '<b></b>' + (tx.center.b ? '<small></small>' : '');
      cc.firstChild.textContent = tx.center.a; if (tx.center.b) cc.lastChild.textContent = tx.center.b;
    }
    cc.style.opacity = tx.center.w.toFixed(3);
    cc.style.transform = 'translate(-50%,-50%) scale(' + (0.94 + 0.06 * tx.center.w + 0.02 * (f.t % 10) / 10).toFixed(4) + ')';
  } else cc.style.opacity = 0;
  if (tx.card && tx.card.w > 0.002) {
    if (cd.dataset.k !== String(tx.card.k)) {
      cd.dataset.k = String(tx.card.k);
      $('cNo').textContent = tx.card.no; $('cTitle').textContent = tx.card.title; $('cBy').textContent = tx.card.by;
      cd.style.setProperty('--accent', ART[tx.card.k].accent);
    }
    cd.style.opacity = tx.card.w.toFixed(3);
    $('cTitle').style.clipPath = 'inset(0 ' + ((1 - tx.card.wipe) * 100).toFixed(1) + '% 0 0)';
    cd.style.transform = 'translateY(' + ((1 - tx.card.w) * 10).toFixed(2) + 'px)';
  } else cd.style.opacity = 0;
  $('cProg').style.transform = 'scaleX(' + (f.t / F.tEnd).toFixed(4) + ')';
  return true;
}

/* ---------- pointer ---------- */
const pts = new Map();
let drag = null, pinch0 = 0, zoom0 = 1, wheelAcc = 0;
function setPtr(e) { st.ptr.x = e.clientX / innerWidth; st.ptr.y = e.clientY / innerHeight; st.ptr.inside = true; }
function bindInput(cv) {
  cv.addEventListener('pointerdown', e => {
    AU.unlock(); setPtr(e);
    if (st.film.on) return;
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const p = [...pts.values()]; pinch0 = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); zoom0 = st.user.zoom; drag = null; return; }
    drag = { x: e.clientX, y: e.clientY, ring: rig.ring, az: st.user.az, el: st.user.el, moved: 0, lx: e.clientX, lt: performance.now(), vx: 0 };
    ['az', 'el'].forEach(k => { for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].o === st.user && tweens[i].k === k) tweens.splice(i, 1); });
  });
  cv.addEventListener('pointermove', e => {
    setPtr(e);
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (st.film.on) return;
    if (pts.size === 2 && pinch0 > 0) {
      const p = [...pts.values()], d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      if (st.mode === 'single') st.user.zoom = clamp(zoom0 * pinch0 / Math.max(20, d), 0.2, 1.5);
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
    const now = performance.now();
    if (now > drag.lt) { drag.vx = lerp(drag.vx, (e.clientX - drag.lx) / (now - drag.lt), 0.5); drag.lx = e.clientX; drag.lt = now; }
    if (drag.moved < 5) return;
    if (st.mode === 'overview') { rig.ring = st.ringGoal = drag.ring - dx / innerWidth * (narrow() ? 2.2 : 3.4); }
    else if (st.mode === 'single') {
      st.user.az = clamp(drag.az - dx * 0.0052, -1.1, 1.1);
      st.user.el = clamp(drag.el + dy * 0.004, -0.3, 0.6);
    }
  });
  const up = e => {
    pts.delete(e.pointerId); pinch0 = 0;
    if (!drag || st.film.on) { drag = null; return; }
    const d = drag; drag = null;
    if (d.moved < 5) click(e);
    else if (st.mode === 'overview') st.ringGoal = Math.round(rig.ring - clamp(d.vx, -3, 3) * 0.35);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { st.ptr.inside = false; });
  cv.addEventListener('dblclick', () => { if (st.mode === 'single') resetUser(); });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    if (st.film.on) return;
    if (st.mode === 'overview') {
      wheelAcc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(wheelAcc) > 70) { st.ringGoal = Math.round(st.ringGoal) + Math.sign(wheelAcc); wheelAcc = 0; }
    } else if (st.mode === 'single' && !st.busy) {
      const u = st.user, z0 = u.zoom, z1 = clamp(z0 * Math.exp(e.deltaY * 0.0014), 0.2, 1.5);
      const h = st.ptr.hit;
      if (h && z1 < z0) { const k = z1 / z0; u.px = h[0] + (u.px - h[0]) * k; u.py = h[1] + (u.py - h[1]) * k; }
      else if (z1 > z0) { const k = sm(0.45, 1.0, z1); u.px *= 1 - k * 0.25; u.py *= 1 - k * 0.25; if (z1 >= 0.999) { u.px = 0; u.py = 0; } }
      const a = ART[st.cur]; u.px = clamp(u.px, -a.hw, a.hw); u.py = clamp(u.py, -a.hh, a.hh);
      u.zoom = z1;
      if (st.spot >= 0) { st.spot = -1; setBlurb(); document.querySelectorAll('.spot').forEach(b => b.classList.remove('on')); }
    }
  }, { passive: false });
}
function click(e) {
  if (st.mode === 'overview') {
    let best = -1, bd = 1e9, bs = 0;
    for (let k = 0; k < 10; k++) {
      const c = ringCentre(k); if (Math.abs(c.s) > 2.6) continue;
      const p = project(c.p[0], c.p[1], c.p[2]), q = project(c.p[0], c.p[1] + MINI * ART[k].hh, c.p[2]); if (!p || !q) continue;
      const r = Math.abs(p[1] - q[1]) * 1.25, d = Math.hypot(p[0] - e.clientX, p[1] - e.clientY);
      if (d < r && p[2] < bd) { bd = p[2]; best = k; bs = c.s; }
    }
    if (best < 0) return;
    if (Math.abs(bs) < 0.5) enter(best); else st.ringGoal = Math.round(rig.ring + bs);
  } else if (st.mode === 'single' && !st.busy) {
    const h = st.ptr.hit, a = ART[st.cur];
    if (st.spot >= 0) { st.spot = -1; setBlurb(); document.querySelectorAll('.spot').forEach(b => b.classList.remove('on')); return; }
    if (h && Math.abs(h[0]) < a.hw && Math.abs(h[1]) < a.hh) { pulse(h[0], h[1], 1); AU.tick(74 + Math.round((h[1] / a.hh + 1) * 6)); }
  }
}
function bindKeys() {
  addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName) && e.key !== 'Escape') return;
    AU.unlock();
    if (st.film.on) {
      if (e.key === 'Escape') filmStop();
      else if (e.key === ' ') { e.preventDefault(); st.film.paused = !st.film.paused; AU.pause(st.film.paused); document.body.classList.toggle('paused', st.film.paused); }
      return;
    }
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'Enter' && st.mode === 'overview') { if (document.activeElement && document.activeElement.tagName === 'BUTTON') return; enter(mod(Math.round(rig.ring), 10)); }
    else if (e.key === 'Escape') { if (st.spot >= 0) toggleSpot(st.spot); else leave(); }
    else if (e.key === ' ' && st.mode === 'single') { e.preventDefault(); if (!e.repeat && !st.busy) { st.holdGoal = 1; AU.whoosh(); } }
    else if (e.key === 'f' || e.key === 'F') filmStart();
    else if (e.key === 'm' || e.key === 'M') $('bSound').click();
  });
  addEventListener('keyup', e => { if (e.key === ' ') st.holdGoal = 0; });
}
function bindUI() {
  const ticks = $('ticks');
  ART.forEach((a, i) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.className = 'tick'; b.type = 'button'; b.title = a.title; b.setAttribute('aria-label', (i + 1) + '. ' + a.title);
    b.addEventListener('click', () => {
      AU.unlock();
      if (st.mode === 'single') go(i);
      else if (st.mode === 'overview') { let d = i - mod(Math.round(st.ringGoal), 10); if (d > 5) d -= 10; if (d < -5) d += 10; st.ringGoal = Math.round(st.ringGoal) + d; }
    });
    li.appendChild(b); ticks.appendChild(li);
  });
  $('bPrev').addEventListener('click', () => { AU.unlock(); step(-1); });
  $('bNext').addEventListener('click', () => { AU.unlock(); step(1); });
  $('bEnter').addEventListener('click', () => { AU.unlock(); enter(mod(Math.round(rig.ring), 10)); });
  $('bGallery').addEventListener('click', () => { AU.unlock(); leave(); });
  $('bFilm').addEventListener('click', filmStart);
  $('cExit').addEventListener('click', filmStop);
  $('bSound').addEventListener('click', () => {
    AU.unlock(); AU.setOn(!AU.on);
    $('bSound').setAttribute('aria-pressed', AU.on ? 'true' : 'false'); $('bSound').textContent = AU.on ? 'Sound on' : 'Sound off';
  });
  $('rRelief').addEventListener('input', e => { st.reliefUser = +e.target.value; });
  const hb = $('bHold');
  const on = e => { e.preventDefault(); AU.unlock(); if (st.mode === 'single' && !st.busy) { st.holdGoal = 1; AU.whoosh(); try { hb.setPointerCapture(e.pointerId); } catch (err) {} } };
  const off = () => { st.holdGoal = 0; };
  hb.addEventListener('pointerdown', on); hb.addEventListener('pointerup', off); hb.addEventListener('pointercancel', off); hb.addEventListener('lostpointercapture', off);
  hb.addEventListener('keydown', e => { if ((e.key === 'Enter') && !e.repeat) { st.holdGoal = 1; } });
  hb.addEventListener('keyup', e => { if (e.key === 'Enter') st.holdGoal = 0; });
}

/* ---------- frame ---------- */
function resize() {
  let dpr = Math.min(window.devicePixelRatio || 1, 2) * st.scale;
  let w = innerWidth * dpr, h = innerHeight * dpr;
  const cap = 3.7e6; if (w * h > cap) { const k = Math.sqrt(cap / (w * h)); w *= k; h *= k; }
  G.resize(Math.round(w), Math.round(h));
  document.documentElement.style.setProperty('--bar', (barFrac() * 100).toFixed(2) + 'vh');
}
function interactive(dt) {
  const k = 1 - Math.exp(-dt * 5.5);
  if (!drag || st.mode !== 'overview') rig.ring += (st.ringGoal - rig.ring) * k;
  const front = mod(Math.round(rig.ring), 10);
  if (st.mode === 'overview' && front !== st.front) { st.front = front; setLabel(front, true); if (st.front >= 0 && st.time > 5) AU.tick(62 + [0, 3, 7, 10, 12, 15, 19, 22, 24, 27][front]); }
  const h0 = rig.hold;
  rig.hold += (st.holdGoal * 0.92 - rig.hold) * (1 - Math.exp(-dt * (st.holdGoal ? 1.5 : 2.6)));
  if (rig.hold < 0.0008 && !st.holdGoal) rig.hold = 0;
  const hv = Math.min(1, Math.abs(rig.hold - h0) / Math.max(dt, 0.001) * 1.6);
  rig.relief = st.reliefUser * st.reliefIn;
  const e = Math.sin(Math.PI * rig.T), fm = Math.sin(Math.PI * rig.focus);
  rig.trail = Math.max(e * 0.84, fm * 0.78, hv * 0.8, rig.galaxy * 0.35, Math.sin(Math.PI * rig.implode) * 0.85);
  rig.bloom = 0.16 + 0.32 * e + 0.3 * fm + rig.hold * 0.25 + rig.galaxy * 0.2 + rig.implode * 0.9;
  rig.thr = 0.9 - 0.25 * rig.implode;
  rig.ca = 0.008 + 0.045 * Math.max(e, fm * 0.6);
  rig.flash = st.flashAmt * Math.exp(-(st.time - st.flashT0) * 5);
  rig.pulse[2] = st.time - st.pulseT0; rig.pulse[3] = rig.pulse[2] < 4 ? st.pulseS : 0;
  const dOv = dOverview();
  rig.fog[0] = lerp(dOv - 2, 60, Math.max(sm(0, 1, rig.focus), rig.galaxy, rig.implode)); rig.fog[1] = rig.fog[0] + 7;
  rig.tintK = st.mode === 'single' ? (rig.T > 0.5 ? rig.b : rig.a) : (rig.galaxy > 0.5 ? -1 : front);

  // camera
  const c = rig.cam, sg = stage(), u = st.user, p = st.ptr, t = st.time;
  let g;
  if (st.mode !== 'single') {
    g = { az: (p.x - 0.5) * 0.24, el: 0.2 + (0.5 - p.y) * 0.05, dist: dOv, tx: 0, ty: 0, tz: 0, roll: 0, sx: 0, sy: narrow() ? 0.4 : 0.36 };
  } else {
    let fd = lerp(fit(rig.a, sg), fit(rig.b, sg), sm(0, 1, rig.T));
    if (rig.T > 0) fd = lerp(fd, Math.max(fd, 1.75 / (TANH * Math.min(sg.sh, sg.sw * innerWidth / innerHeight) * 0.95)), sm(0, 1, e));
    const a = ART[st.cur], sp = st.spot >= 0 ? a.spots[st.spot] : null;
    const sway = reduce ? 0 : 1, par = p.inside && !drag ? 1 : 0;
    g = {
      az: u.az + Math.sin(t * 0.23) * 0.05 * sway + (p.x - 0.5) * 0.1 * par, el: u.el + Math.sin(t * 0.17 + 1) * 0.02 * sway + (0.5 - p.y) * 0.04 * par,
      dist: fd * (sp ? 0.4 : u.zoom), tx: sp ? (sp.uv[0] - 0.5) * 2 * a.hw : u.px, ty: sp ? (0.5 - sp.uv[1]) * 2 * a.hh : u.py, tz: 0, roll: 0,
      sx: sg.cx * (sp ? 0.6 : 1), sy: sg.cy
    };
  }
  const rate = 1 - Math.exp(-dt * st.camRate), fast = 1 - Math.exp(-dt * 9);
  for (const key in g) c[key] += (g[key] - c[key]) * (drag && (key === 'az' || key === 'el') ? fast : rate);

  // lamp follows the pointer
  const hit = p.hit;
  const lg = st.mode === 'single' && hit && p.inside
    ? [clamp(hit[0], -2.2, 2.2), clamp(hit[1] + 0.25, -1.6, 1.9), 1.5]
    : [Math.sin(t * 0.45) * 1.25, 0.45 + Math.cos(t * 0.31) * 0.55, 1.75];
  const lk = 1 - Math.exp(-dt * 4);
  for (let i = 0; i < 3; i++) rig.light[i] += (lg[i] - rig.light[i]) * lk;
}

let last = 0, slow = 0, frames = 0, tier = 0;
let frozen = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
  if (!frozen) tick(dt);
}
function tick(dt) {
  st.time += dt; frames++;
  runTweens(dt);
  if (st.film.on) filmFrame(dt);
  if (!st.film.on) interactive(dt);
  cm = matrices(rig.cam);
  const p = st.ptr;
  p.hit = hitPlane(p.x * 2 - 1, 1 - p.y * 2);

  // the wake the pointer leaves
  const single = st.mode === 'single' && rig.focus > 0.98 && rig.T === 0;
  let splat = 0, uv = [0.5, 0.5]; const a = ART[rig.a];
  if (single && p.hit && p.inside) {
    uv = [p.hit[0] / (2 * a.hw) + 0.5, 0.5 - p.hit[1] / (2 * a.hh)];
    if (p.last) { const sp = Math.hypot(p.hit[0] - p.last[0], p.hit[1] - p.last[1]) / dt; p.speed = lerp(p.speed, sp, 0.3); }
    splat = clamp(p.speed * 0.22, 0, 0.9) * (drag ? 0.3 : 1);
  } else p.speed = 0;
  p.last = p.hit;
  G.trailStep(uv, splat, a.hw, a.hh, Math.pow(0.9, dt * 60));

  const tt = rig.tintK < 0 ? NEUTRAL : ART[rig.tintK].tint, tk = 1 - Math.exp(-dt * 2.2);
  for (let i = 0; i < 3; i++) rig.tint[i] += (tt[i] - rig.tint[i]) * tk;

  G.render({
    a: rig.a, b: rig.b, T: rig.T, hold: rig.hold, focus: rig.focus, ring: rig.ring, wall: rig.wall, galaxy: rig.galaxy,
    burst: rig.burst, implode: rig.implode, vis: rig.vis, relief: rig.relief, life: rig.life, energy: rig.energy, shade: rig.shade,
    trail: Math.pow(clamp(rig.trail, 0, 0.93), dt * 60), bloom: rig.bloom, thr: rig.thr, flash: rig.flash, fade: rig.fade,
    glow: rig.glow, dust: rig.dust, ca: rig.ca, vig: rig.vig, grain: rig.grain, mirrorShare: rig.mirrorShare,
    vp: cm.vp, invVP: cm.inv, eye: cm.eye, px: G.h / (2 * TANH), time: st.time, floor: FLOOR,
    light: rig.light, pulse: rig.pulse, mouse: p.hit || [9, 9], fog: rig.fog, tint: rig.tint, trailOn: single
  });

  // detail markers ride on the paint
  const box = $('spots'), show = single && rig.hold < 0.06 && !st.film.on;
  box.style.opacity = show ? 1 : 0; box.style.pointerEvents = show ? '' : 'none';
  if (show && +box.dataset.k === st.cur) {
    const kids = box.children;
    for (let i = 0; i < kids.length; i++) {
      const s = a.spots[i], z = (a.depthAt(s.uv[0], s.uv[1]) - 0.33) * 0.24 * rig.relief + 0.02;
      const q = project((s.uv[0] - 0.5) * 2 * a.hw, (0.5 - s.uv[1]) * 2 * a.hh, z);
      if (q) kids[i].style.transform = 'translate(' + q[0].toFixed(1) + 'px,' + q[1].toFixed(1) + 'px)';
    }
  }

  // keep it smooth: drop resolution, then dab count, if frames run long
  if (st.time > 4 && !document.hidden && !frozen) {
    slow = lerp(slow, dt, 0.04);
    if (frames % 90 === 0 && slow > 1 / 38 && tier < 5) {
      tier++; slow = 1 / 60;
      if (tier % 2 === 1 && st.scale > 0.62) { st.scale *= 0.82; resize(); }
      else if (G.n > 240000) G.setCount(G.n * 0.62);
    }
  } else slow = 1 / 60;
}

/* ---------- start ---------- */
function fallback(msg) {
  $('hud').hidden = true; $('gl').hidden = true; $('loader').hidden = true;
  const f = $('fallback'); f.hidden = false;
  $('fbNote').textContent = msg || 'This browser cannot start WebGL 2, so here are the ten paintings as flat pictures.';
  const g = $('fbGrid');
  ART.forEach((a, i) => {
    const fig = document.createElement('figure');
    const im = document.createElement('img'); im.src = window.TEN_IMG[a.file]; im.alt = a.title + ' by ' + a.artist; im.loading = 'lazy';
    const cap = document.createElement('figcaption'); cap.innerHTML = '<b></b><span></span>';
    cap.firstChild.textContent = two(i + 1) + ' · ' + a.title; cap.lastChild.textContent = a.artist + ', ' + a.year;
    fig.appendChild(im); fig.appendChild(cap); g.appendChild(fig);
  });
}
async function boot() {
  const cv = $('gl');
  const coarse = matchMedia('(pointer: coarse)').matches, small = Math.min(screen.width, screen.height) < 820;
  const mobile = coarse && small, cores = navigator.hardwareConcurrency || 4;
  let ok = false;
  try { ok = G.init(cv, { msaa: !mobile, artSize: mobile ? 512 : 1024, n: mobile ? 340000 : (cores >= 8 ? 1000000 : 640000) }); }
  catch (e) { console.error(e); return fallback('The 3D room could not start on this device (' + e.message.slice(0, 80) + '). Here are the ten paintings as flat pictures.'); }
  if (!ok) return fallback();
  resize();
  try {
    for (let i = 0; i < ART.length; i++) {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('image ' + ART[i].file)); img.src = window.TEN_IMG[ART[i].file]; });
      G.loadArt(i, img);
      $('loadN').textContent = two(i + 1);
      if (i % 3 === 2) await new Promise(r => setTimeout(r, 0));
    }
    G.finishArt();
  } catch (e) { console.error(e); return fallback('The paintings could not be loaded into the 3D room. Here they are as flat pictures.'); }
  bindInput(cv); bindKeys(); bindUI();
  addEventListener('resize', resize);
  st.mode = 'overview'; st.front = 0; setLabel(0, false); ui();
  $('loader').classList.add('gone'); setTimeout(() => { $('loader').hidden = true; }, 900);
  document.body.classList.add('ready');
  if (reduce) { rig.galaxy = 0; rig.burst = 1; rig.fade = 1; st.camRate = 3.2; Object.assign(rig.cam, { az: 0, el: 0.115, dist: dOverview() }); }
  else {
    tween(rig, 'fade', 1, 0.7); tween(rig, 'burst', 1, 2.6, eo);
    setTimeout(() => tween(rig, 'galaxy', 0, 2.8, eio), 1500);
    st.camRate = 0.25; tween(st, 'camRate', 3.2, 6.5, u => u * u * u);
  }
  last = performance.now();
  requestAnimationFrame(frame);
}

/* hooks for testing from the console */
TEN.dbg = {
  enter, leave, go, filmStart, filmStop, pulse,
  step(sec, fps) { frozen = true; fps = fps || 30; const n = Math.max(1, Math.round(sec * fps)); for (let i = 0; i < n; i++) tick(1 / fps); TEN.dbg.shot(); return st.time; },
  shot(crop) {
    let im = $('dbgShot'); if (!im) { im = document.createElement('img'); im.id = 'dbgShot'; document.body.appendChild(im); }
    im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;object-fit:contain;background:#000;z-index:' + (crop ? 50 : 3);
    const cv = $('gl');
    if (!crop) { im.src = cv.toDataURL('image/jpeg', 0.9); return; }
    tick(0.0001);
    const c2 = document.createElement('canvas'), x = crop[0] * cv.width, y = crop[1] * cv.height, w = (crop[2] - crop[0]) * cv.width, h = (crop[3] - crop[1]) * cv.height;
    c2.width = w; c2.height = h; c2.getContext('2d').drawImage(cv, x, y, w, h, 0, 0, w, h); im.src = c2.toDataURL('image/png');
  },
  skip() { tweens.length = 0; rig.galaxy = 0; rig.burst = 1; rig.fade = 1; st.camRate = 3.2; frozen = true; },
  thaw() { frozen = false; last = performance.now(); const im = $('dbgShot'); if (im) im.remove(); },
  bench(n) { frozen = true; const gl = G.gl, px = new Uint8Array(4); tick(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t0 = performance.now(); for (let i = 0; i < n; i++) tick(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return +((performance.now() - t0) / n).toFixed(2); },
  film(t) { if (!st.film.on) { tweens.length = 0; st.film = { on: true, t, paused: true }; st.mode = 'film'; document.body.classList.add('cine'); $('cine').hidden = false; } st.film.t = t; st.film.paused = true; },
  fps() { return new Promise(res => { const f0 = frames, t0 = performance.now(); setTimeout(() => res(+((frames - f0) / ((performance.now() - t0) / 1000)).toFixed(1)), 2000); }); },
  info() { return { n: G.n, msaa: G.msaa, hdr: G.hdr, w: G.w, h: G.h, scale: st.scale, tier, mode: st.mode, cur: st.cur, focus: rig.focus, T: rig.T }; }
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
