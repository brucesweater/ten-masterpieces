/* TEN — renderer. Raw WebGL2, no libraries: HDR multisampled scene, mirrored floor,
   motion trails, bloom, and the textures every dab reads its colour and depth from. */
(function () {
'use strict';
const TEN = window.TEN;
const G = TEN.gfx = {};
let gl, hdr = false, samples = 0, W = 1, H = 1;
const P = {};          // programs
const T = {};          // render targets
let vao, artTex, auxTex, oriTex;
G.artSize = 1024; G.auxSize = 256; G.n = 800000; G.prime = 3571;
G.maxPt = 64;

/* ---------- tiny mat4 ---------- */
const M = TEN.mat = {
  persp(fovy, asp, n, f, sx, sy) {
    const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16);
    o[0] = t / asp; o[5] = t; o[8] = -(sx || 0); o[9] = -(sy || 0); o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
    return o;
  },
  look(e, c, up) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    const o = new Float32Array(16);
    o[0] = xx; o[1] = yx; o[2] = zx; o[4] = xy; o[5] = yy; o[6] = zy; o[8] = xz; o[9] = yz; o[10] = zz;
    o[12] = -(xx * e[0] + xy * e[1] + xz * e[2]); o[13] = -(yx * e[0] + yy * e[1] + yz * e[2]); o[14] = -(zx * e[0] + zy * e[1] + zz * e[2]); o[15] = 1;
    return o;
  },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  inv(m) {
    const o = new Float32Array(16);
    const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7],
      a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11,
      b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30,
      b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let d = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06; d = 1 / (d || 1);
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * d; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * d;
    o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * d; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * d;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * d; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * d;
    o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * d; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * d;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * d; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * d;
    o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * d; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * d;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * d; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * d;
    o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * d; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * d;
    return o;
  },
  xf(m, x, y, z, w) {
    return [m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w,
      m[2] * x + m[6] * y + m[10] * z + m[14] * w, m[3] * x + m[7] * y + m[11] * z + m[15] * w];
  }
};

/* ---------- gl helpers ---------- */
function shader(type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s); console.error(log); throw new Error('shader: ' + log);
  }
  return s;
}
function program(vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
  const cache = {};
  return { p, u(n) { return n in cache ? cache[n] : (cache[n] = gl.getUniformLocation(p, n)); } };
}
function tex2D(w, h, internal, format, type, filter) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
function target(w, h) {
  const tex = hdr ? tex2D(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR) : tex2D(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
  const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fbo, w, h };
}
function freeTarget(t) { if (!t) return; gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); if (t.rb) gl.deleteRenderbuffer(t.rb); if (t.rbd) gl.deleteRenderbuffer(t.rbd); }
function bindTex(unit, kind, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, tex); }
function tri() { gl.drawArrays(gl.TRIANGLES, 0, 3); }

G.init = function (canvas, opts) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return false;
  G.gl = gl; G.canvas = canvas;
  hdr = !!gl.getExtension('EXT_color_buffer_float');
  G.hdr = hdr;
  samples = opts.msaa ? Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0) : 0;
  const rng = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
  G.maxPt = Math.min(rng ? rng[1] : 64, 256);
  G.artSize = opts.artSize; G.n = opts.n;
  const S = TEN.glsl;
  P.pts = program(S.ptsVS, S.ptsFS);
  P.dust = program(S.dustVS, S.dustFS);
  P.bg = program(S.fsVS, S.bgFS);
  P.trail = program(S.fsVS, S.trailFS);
  P.acc = program(S.fsVS, S.accFS);
  P.pre = program(S.fsVS, S.preFS);
  P.down = program(S.fsVS, S.downFS);
  P.up = program(S.fsVS, S.upFS);
  P.comp = program(S.fsVS, S.compFS);
  vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  const A = G.artSize, X = G.auxSize, layers = TEN.ART.length;
  artTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, artTex);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(A)) + 1, gl.RGBA8, A, A, layers);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  auxTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, auxTex);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(X)) + 1, gl.RGBA8, X, X, layers);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  oriTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, oriTex);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, X, X, layers);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  T.trail = [null, null].map(() => {
    const tex = hdr ? tex2D(128, 128, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR) : tex2D(128, 128, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo };
  });
  T.trailI = 0;
  G.setCount(G.n);
  return true;
};

G.setCount = function (n) {
  n = Math.min(1000000, Math.max(60000, Math.floor(n / 10) * 10));
  G.n = n;
  G.prime = [3571, 3559, 3557, 3547, 3541].find(p => n % p !== 0) || 3539;
};

/* upload one painting: colour layer + the hand-drawn depth, slope, life-mask and stroke direction */
G.loadArt = function (i, img) {
  const art = TEN.ART[i], A = G.artSize, X = G.auxSize;
  const c = art.crop || [0, 0, 1, 1];
  const sx = c[0] * img.naturalWidth, sy = c[1] * img.naturalHeight, sw = c[2] * img.naturalWidth, sh = c[3] * img.naturalHeight;
  art.aspect = sw / sh;
  art.hw = Math.sqrt(art.aspect); art.hh = 1 / Math.sqrt(art.aspect);
  art.piv = [(art.pivot[0] - 0.5) * 2 * art.hw, (0.5 - art.pivot[1]) * 2 * art.hh];
  const cv = document.createElement('canvas'); cv.width = cv.height = A;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(img, sx, sy, sw, sh, 0, 0, A, A);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, artTex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  try {
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, A, A, 1, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  } catch (e) {
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, A, A, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(cx.getImageData(0, 0, A, A).data.buffer));
  }
  const sm = document.createElement('canvas'); sm.width = sm.height = X;
  const sc = sm.getContext('2d', { willReadFrequently: true });
  sc.imageSmoothingQuality = 'high';
  sc.drawImage(cv, 0, 0, X, X);
  const px = sc.getImageData(0, 0, X, X).data;
  const out = buildAux(art, px, X);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, auxTex);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, X, X, 1, gl.RGBA, gl.UNSIGNED_BYTE, out.aux);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, oriTex);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, X, X, 1, gl.RGBA, gl.UNSIGNED_BYTE, out.ori);
  art.tint = out.tint;
  art.depthAt = function (u, v) {
    const x = Math.min(X - 1, Math.max(0, Math.round(u * X - 0.5))), y = Math.min(X - 1, Math.max(0, Math.round(v * X - 0.5)));
    return out.aux[(y * X + x) * 4] / 255;
  };
};
G.finishArt = function () {
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, artTex); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, auxTex); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
};

function boxBlur(src, X, rad, passes) {
  let a = src, b = new Float32Array(src.length);
  rad = Math.max(1, Math.round(rad));
  const win = rad * 2 + 1;
  for (let p = 0; p < (passes || 2); p++) {
    for (let y = 0; y < X; y++) {                       // horizontal
      let s = 0; const row = y * X;
      for (let x = -rad; x <= rad; x++) s += a[row + Math.min(X - 1, Math.max(0, x))];
      for (let x = 0; x < X; x++) {
        b[row + x] = s / win;
        s += a[row + Math.min(X - 1, x + rad + 1)] - a[row + Math.max(0, x - rad)];
      }
    }
    for (let x = 0; x < X; x++) {                       // vertical
      let s = 0;
      for (let y = -rad; y <= rad; y++) s += b[Math.min(X - 1, Math.max(0, y)) * X + x];
      for (let y = 0; y < X; y++) {
        a[y * X + x] = s / win;
        s += b[Math.min(X - 1, y + rad + 1) * X + x] - b[Math.max(0, y - rad) * X + x];
      }
    }
  }
  return a;
}

let maskCv = null, maskCx = null;
function shapeMask(s, X) {
  if (!maskCv) { maskCv = document.createElement('canvas'); maskCx = maskCv.getContext('2d', { willReadFrequently: true }); }
  if (maskCv.width !== X) { maskCv.width = maskCv.height = X; }
  const c = maskCx;
  c.clearRect(0, 0, X, X); c.fillStyle = '#fff'; c.beginPath();
  if (s.e) c.ellipse(s.e[0] * X, s.e[1] * X, s.e[2] * X, s.e[3] * X, 0, 0, Math.PI * 2);
  else { s.p.forEach((q, i) => i ? c.lineTo(q[0] * X, q[1] * X) : c.moveTo(q[0] * X, q[1] * X)); c.closePath(); }
  c.fill();
  const d = c.getImageData(0, 0, X, X).data, m = new Float32Array(X * X);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] / 255;
  return boxBlur(m, X, s.f * X, 2);
}
function paint(dst, shapes, X) {
  shapes.forEach(s => {
    const m = shapeMask(s, X);
    if (s.g) {
      const x0 = s.g[0], y0 = s.g[1], dx = s.g[2] - x0, dy = s.g[3] - y0, l2 = dx * dx + dy * dy || 1;
      for (let y = 0; y < X; y++) for (let x = 0; x < X; x++) {
        const i = y * X + x; if (m[i] <= 0) continue;
        const t = Math.min(1, Math.max(0, (((x + 0.5) / X - x0) * dx + ((y + 0.5) / X - y0) * dy) / l2));
        const v = s.v[0] + (s.v[1] - s.v[0]) * t;
        dst[i] += (v - dst[i]) * m[i];
      }
    } else if (s.add) {
      for (let i = 0; i < dst.length; i++) dst[i] += s.v * m[i];
    } else {
      for (let i = 0; i < dst.length; i++) dst[i] += (s.v - dst[i]) * m[i];
    }
  });
}

function buildAux(art, px, X) {
  const N = X * X, lum = new Float32Array(N);
  let tr = 0, tg = 0, tb = 0, tw = 0;
  for (let i = 0; i < N; i++) {
    const r = px[i * 4] / 255, g = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255;
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), w = 0.05 + (mx - mn) * (mx - mn) * (0.3 + mx);
    tr += r * w; tg += g * w; tb += b * w; tw += w;
  }
  let tint = [tr / tw, tg / tw, tb / tw];
  const tm = Math.max(tint[0], tint[1], tint[2]) || 1;
  tint = tint.map(v => Math.pow(v / tm, 1.25));       // normalised, slightly saturated
  // depth: hand-drawn macro shapes + the paint's own brightness as micro relief
  const macro = new Float32Array(N);
  paint(macro, art.depth, X);
  const soft = boxBlur(Float32Array.from(lum), X, 5, 2);
  const D = new Float32Array(N);
  for (let i = 0; i < N; i++) D[i] = Math.min(1, Math.max(0, macro[i] * 0.86 + 0.06 + (lum[i] - soft[i]) * art.micro));
  const mask = new Float32Array(N);
  if (art.mask.length) paint(mask, art.mask, X);
  // stroke direction from the structure tensor of the image
  const jxx = new Float32Array(N), jyy = new Float32Array(N), jxy = new Float32Array(N);
  const at = (a, x, y) => a[Math.min(X - 1, Math.max(0, y)) * X + Math.min(X - 1, Math.max(0, x))];
  for (let y = 0; y < X; y++) for (let x = 0; x < X; x++) {
    const gx = at(lum, x + 1, y - 1) + 2 * at(lum, x + 1, y) + at(lum, x + 1, y + 1) - at(lum, x - 1, y - 1) - 2 * at(lum, x - 1, y) - at(lum, x - 1, y + 1);
    const gy = at(lum, x - 1, y + 1) + 2 * at(lum, x, y + 1) + at(lum, x + 1, y + 1) - at(lum, x - 1, y - 1) - 2 * at(lum, x, y - 1) - at(lum, x + 1, y - 1);
    const i = y * X + x; jxx[i] = gx * gx; jyy[i] = gy * gy; jxy[i] = gx * gy;
  }
  boxBlur(jxx, X, 2, 2); boxBlur(jyy, X, 2, 2); boxBlur(jxy, X, 2, 2);
  const aux = new Uint8Array(N * 4), ori = new Uint8Array(N * 4);
  const b8 = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  // light rakes the paint texture, not the big shapes: slopes come mostly from the micro relief
  const Dn = new Float32Array(N);
  for (let i = 0; i < N; i++) Dn[i] = macro[i] * 0.16 + (lum[i] - soft[i]) * Math.max(0.25, art.micro);
  boxBlur(Dn, X, 1, 1);
  for (let y = 0; y < X; y++) for (let x = 0; x < X; x++) {
    const i = y * X + x;
    const gx = (at(Dn, x + 1, y) - at(Dn, x - 1, y)) * 0.5 * X, gy = (at(Dn, x, y + 1) - at(Dn, x, y - 1)) * 0.5 * X;
    aux[i * 4] = b8(D[i]);
    aux[i * 4 + 1] = b8(0.5 + 0.5 * Math.max(-1, Math.min(1, gx / 26)));
    aux[i * 4 + 2] = b8(0.5 + 0.5 * Math.max(-1, Math.min(1, gy / 26)));
    aux[i * 4 + 3] = b8(mask[i]);
    const dxy = jxx[i] - jyy[i], s = jxx[i] + jyy[i];
    let ang = 0.5 * Math.atan2(2 * jxy[i], dxy) + Math.PI / 2;        // along the edge, across the gradient
    ang = ((ang % Math.PI) + Math.PI) % Math.PI;
    const coh = Math.sqrt(dxy * dxy + 4 * jxy[i] * jxy[i]) / (s + 1e-4);
    ori[i * 4] = b8(ang / Math.PI); ori[i * 4 + 1] = b8(Math.min(1, coh * Math.min(1, s * 40))); ori[i * 4 + 3] = 255;
  }
  return { aux, ori, tint };
}

/* ---------- targets ---------- */
G.resize = function (w, h) {
  w = Math.max(2, w | 0); h = Math.max(2, h | 0);
  if (w === W && h === H && T.scene) return;
  W = w; H = h; G.w = w; G.h = h;
  G.canvas.width = w; G.canvas.height = h;
  freeTarget(T.ms); freeTarget(T.scene); (T.acc || []).forEach(freeTarget); (T.bloom || []).forEach(freeTarget); (T.bloomUp || []).forEach(freeTarget);
  T.scene = target(w, h);
  T.ms = null;
  if (samples > 1) {
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, hdr ? gl.RGBA16F : gl.RGBA8, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
    const rbd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rbd);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbd);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) T.ms = { fbo, rb, rbd };
    else { gl.deleteFramebuffer(fbo); gl.deleteRenderbuffer(rb); gl.deleteRenderbuffer(rbd); samples = 0; }
  }
  if (!T.ms) {                                           // no multisampling: depth goes straight on the scene target
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.scene.fbo);
    const rbd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rbd);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbd);
    T.scene.rbd = rbd;
  }
  T.acc = [target(w, h), target(w, h)]; T.accI = 0;
  T.acc.forEach(t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); });
  T.bloom = []; let bw = w, bh = h;
  for (let i = 0; i < 5; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); T.bloom.push(target(bw, bh)); }
  T.bloomUp = T.bloom.slice(0, 4).map(t => target(t.w, t.h));
  G.msaa = samples;
};

G.trailStep = function (uv, strength, hw, hh, decay) {
  const src = T.trail[T.trailI], dst = T.trail[1 - T.trailI];
  gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo); gl.viewport(0, 0, 128, 128);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  gl.useProgram(P.trail.p);
  bindTex(0, gl.TEXTURE_2D, src.tex); gl.uniform1i(P.trail.u('uPrev'), 0);
  gl.uniform4f(P.trail.u('uSplat'), uv[0], uv[1], 0.16, strength);
  gl.uniform2f(P.trail.u('uHalf'), hw, hh); gl.uniform1f(P.trail.u('uDecay'), decay);
  tri();
  T.trailI = 1 - T.trailI;
};

/* ---------- one frame ---------- */
G.render = function (R) {
  const A = TEN.ART, a = A[R.a], b = A[R.b];
  gl.bindVertexArray(vao);
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms ? T.ms.fbo : T.scene.fbo);
  gl.viewport(0, 0, W, H);
  gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

  gl.useProgram(P.bg.p);
  gl.uniformMatrix4fv(P.bg.u('uInvVP'), false, R.invVP);
  gl.uniform3fv(P.bg.u('uTint'), R.tint); gl.uniform1f(P.bg.u('uFloor'), R.floor);
  gl.uniform1f(P.bg.u('uTime'), R.time); gl.uniform1f(P.bg.u('uGlow'), R.glow);
  tri();

  const p = P.pts;
  gl.useProgram(p.p);
  bindTex(0, gl.TEXTURE_2D_ARRAY, artTex); gl.uniform1i(p.u('uArt'), 0);
  bindTex(1, gl.TEXTURE_2D_ARRAY, auxTex); gl.uniform1i(p.u('uAux'), 1);
  bindTex(2, gl.TEXTURE_2D_ARRAY, oriTex); gl.uniform1i(p.u('uOri'), 2);
  bindTex(3, gl.TEXTURE_2D, T.trail[T.trailI].tex); gl.uniform1i(p.u('uTrail'), 3);
  gl.uniformMatrix4fv(p.u('uVP'), false, R.vp);
  gl.uniform3fv(p.u('uCam'), R.eye);
  gl.uniform1f(p.u('uPx'), R.px); gl.uniform1f(p.u('uMaxPt'), G.maxPt);
  gl.uniform1f(p.u('uTime'), R.time); gl.uniform1f(p.u('uN'), G.n); gl.uniform1ui(p.u('uPrime'), G.prime);
  gl.uniform1f(p.u('uFloor'), R.floor); gl.uniform1f(p.u('uArtSize'), G.artSize);
  const grid = art => { const w = Math.round(Math.sqrt(G.n * art.aspect)); return [w, Math.floor(G.n / w)]; };
  const ga = grid(a), gb = grid(b);
  gl.uniform4f(p.u('uA'), R.a, a.style, a.hw, a.hh); gl.uniform4f(p.u('uB'), R.b, b.style, b.hw, b.hh);
  gl.uniform4f(p.u('uGA'), ga[0], ga[1], a.piv[0], a.piv[1]); gl.uniform4f(p.u('uGB'), gb[0], gb[1], b.piv[0], b.piv[1]);
  gl.uniform1f(p.u('uT'), R.T); gl.uniform1f(p.u('uHold'), R.hold); gl.uniform1f(p.u('uFocus'), R.focus);
  gl.uniform1f(p.u('uRing'), R.ring); gl.uniform1f(p.u('uWall'), R.wall); gl.uniform1f(p.u('uGalaxy'), R.galaxy);
  gl.uniform1f(p.u('uBurst'), R.burst); gl.uniform1f(p.u('uImplode'), R.implode); gl.uniform1f(p.u('uVis'), R.vis);
  gl.uniform1fv(p.u('uAsp[0]'), A.map(x => x.aspect));
  gl.uniform1f(p.u('uRelief'), R.relief); gl.uniform1f(p.u('uLife'), R.life); gl.uniform1f(p.u('uEnergy'), R.energy);
  gl.uniform1f(p.u('uShade'), R.shade); gl.uniform1f(p.u('uTrailOn'), R.trailOn ? 1 : 0);
  gl.uniform3fv(p.u('uLight'), R.light); gl.uniform4fv(p.u('uPulse'), R.pulse); gl.uniform2fv(p.u('uMouse'), R.mouse);
  gl.uniform2fv(p.u('uFog'), R.fog);
  gl.uniform2f(p.u('uMid'), b.midShape, b.midAmt);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
  if (R.vis > 0.003) {
    // the floor's reflection: a third of the dabs, mirrored, soft and additive
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    gl.uniform1f(p.u('uA2C'), 2); gl.uniform1f(p.u('uMirror'), 1);
    gl.drawArrays(gl.POINTS, 0, Math.floor(G.n * R.mirrorShare));
    gl.disable(gl.BLEND); gl.depthMask(true);
    if (T.ms) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.uniform1f(p.u('uA2C'), T.ms ? 1 : 0); gl.uniform1f(p.u('uMirror'), 0);
    gl.drawArrays(gl.POINTS, 0, G.n);
    if (T.ms) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }

  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
  gl.useProgram(P.dust.p);
  gl.uniformMatrix4fv(P.dust.u('uVP'), false, R.vp);
  gl.uniform1f(P.dust.u('uTime'), R.time); gl.uniform1f(P.dust.u('uPx'), R.px);
  gl.uniform3f(P.dust.u('uTint'), (0.5 + R.tint[0] * 0.5) * R.dust, (0.48 + R.tint[1] * 0.5) * R.dust, (0.44 + R.tint[2] * 0.5) * R.dust);
  gl.drawArrays(gl.POINTS, 0, 2600);
  gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);

  if (T.ms) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.scene.fbo);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }

  // motion trails: keep the brightest of this frame and a fading copy of the last
  const prev = T.acc[T.accI], cur = T.acc[1 - T.accI];
  gl.bindFramebuffer(gl.FRAMEBUFFER, cur.fbo); gl.viewport(0, 0, W, H);
  gl.useProgram(P.acc.p);
  bindTex(0, gl.TEXTURE_2D, T.scene.tex); gl.uniform1i(P.acc.u('uScene'), 0);
  bindTex(1, gl.TEXTURE_2D, prev.tex); gl.uniform1i(P.acc.u('uPrev'), 1);
  gl.uniform1f(P.acc.u('uDecay'), R.trail);
  tri();
  T.accI = 1 - T.accI;

  // bloom
  gl.useProgram(P.pre.p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.bloom[0].fbo); gl.viewport(0, 0, T.bloom[0].w, T.bloom[0].h);
  bindTex(0, gl.TEXTURE_2D, cur.tex); gl.uniform1i(P.pre.u('uSrc'), 0); gl.uniform1f(P.pre.u('uThr'), R.thr);
  tri();
  gl.useProgram(P.down.p);
  for (let i = 1; i < T.bloom.length; i++) {
    const s = T.bloom[i - 1], d = T.bloom[i];
    gl.bindFramebuffer(gl.FRAMEBUFFER, d.fbo); gl.viewport(0, 0, d.w, d.h);
    bindTex(0, gl.TEXTURE_2D, s.tex); gl.uniform1i(P.down.u('uSrc'), 0); gl.uniform2f(P.down.u('uTexel'), 1 / s.w, 1 / s.h);
    tri();
  }
  gl.useProgram(P.up.p);
  let src = T.bloom[T.bloom.length - 1];
  for (let i = T.bloomUp.length - 1; i >= 0; i--) {
    const d = T.bloomUp[i];
    gl.bindFramebuffer(gl.FRAMEBUFFER, d.fbo); gl.viewport(0, 0, d.w, d.h);
    bindTex(0, gl.TEXTURE_2D, src.tex); gl.uniform1i(P.up.u('uSrc'), 0);
    bindTex(1, gl.TEXTURE_2D, T.bloom[i].tex); gl.uniform1i(P.up.u('uAdd'), 1);
    gl.uniform2f(P.up.u('uTexel'), 0.5 / src.w, 0.5 / src.h);
    tri();
    src = d;
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
  gl.useProgram(P.comp.p);
  bindTex(0, gl.TEXTURE_2D, cur.tex); gl.uniform1i(P.comp.u('uScene'), 0);
  bindTex(1, gl.TEXTURE_2D, src.tex); gl.uniform1i(P.comp.u('uBloom'), 1);
  gl.uniform1f(P.comp.u('uBloomAmt'), R.bloom); gl.uniform1f(P.comp.u('uVig'), R.vig); gl.uniform1f(P.comp.u('uGrain'), R.grain);
  gl.uniform1f(P.comp.u('uTime'), R.time); gl.uniform1f(P.comp.u('uFlash'), R.flash); gl.uniform1f(P.comp.u('uFade'), R.fade);
  gl.uniform1f(P.comp.u('uCA'), R.ca);
  tri();
};
})();
