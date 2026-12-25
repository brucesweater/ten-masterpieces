/* TEN — GLSL. One vertex shader places every brush-dab: it knows the ten paintings,
   ten ways to dissolve, the ring, the wall, the galaxy and the implosion. */
(function () {
'use strict';
const TEN = window.TEN;
const S = TEN.glsl = {};

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
`;

const HASH = `
uint pcg(uint v){ uint s = v*747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s)*277803737u; return (w >> 22u) ^ w; }
`;

/* ------------------------------------------------------------------ particles */
S.ptsVS = HEAD + HASH + `
uniform sampler2DArray uArt;
uniform sampler2DArray uAux;   // r depth, g/b slope, a life-mask
uniform sampler2DArray uOri;   // r stroke angle, g coherence
uniform sampler2D uTrail;
uniform mat4 uVP;
uniform vec3 uCam;
uniform float uPx, uMaxPt, uTime, uN, uMirror, uFloor, uArtSize;
uniform uint uPrime;
uniform vec4 uA, uB;     // layer, style, half-width, half-height
uniform vec4 uGA, uGB;   // grid w, grid h, pivot x, pivot y
uniform float uT, uHold, uFocus, uRing, uWall, uGalaxy, uBurst, uImplode, uVis;
uniform float uAsp[10];
uniform float uRelief, uLife, uEnergy, uShade, uTrailOn;
uniform vec3 uLight;
uniform vec4 uPulse;     // x, y, age, strength
uniform vec2 uMouse;
uniform vec2 uFog;
uniform vec2 uMid;      // which figure, how strongly

out vec3 vCol;
out vec4 vDab;

const float PI = 3.14159265;
const float TAU = 6.2831853;
const float MINI = 0.8;
const float RAD = 3.8;

mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

struct Pt { vec3 p; vec3 col; vec2 uv; float ok; float cell; float lum; vec4 aux; vec2 ori; };

vec2 flowField(int st, vec2 uv){
  if (st == 1) {
    vec2 d1 = uv - vec2(0.518, 0.339), d2 = uv - vec2(0.696, 0.485);
    vec2 f = vec2(-d1.y, d1.x)*exp(-dot(d1, d1)*18.)*5.0
           + vec2(d2.y, -d2.x)*exp(-dot(d2, d2)*40.)*6.0
           + vec2(0.35, 0.05*sin(uv.x*9.));
    return f*0.05;
  }
  if (st == 3) return vec2(sin(uv.y*24. + uv.x*3.)*0.8 + 0.3, cos(uv.x*7. + uv.y*5.)*0.25)*0.035;
  if (st == 0) return vec2(0.6, 0.15*sin(uv.x*8.))*0.012;
  return vec2(0.);
}

Pt slot(uint idx, vec3 r, vec4 S, vec4 G, float lifeAmt){
  Pt o;
  uint W = uint(G.x), H = uint(G.y);
  uint iy = idx / W; uint ix = idx - iy*W;
  o.ok = iy < H ? 1. : 0.;
  vec2 uv = (vec2(float(ix), float(iy)) + 0.5 + (r.xy - 0.5)*0.72) / G.xy;
  o.uv = uv;
  float layer = S.x; int st = int(S.y + 0.5);
  o.aux = textureLod(uAux, vec3(uv, layer), 0.);
  o.ori = textureLod(uOri, vec3(uv, layer), 0.).rg;
  float lod = max(0., log2(uArtSize / G.x) - 0.3);
  vec2 fl = flowField(st, uv) * o.aux.a * lifeAmt;
  if (dot(fl, fl) > 1e-9) {
    float ph = uTime*0.15 + sin(uv.x*5. + uv.y*4.)*0.15;
    float p0 = fract(ph), p1 = fract(ph + 0.5);
    vec3 c0 = textureLod(uArt, vec3(uv - fl*(p0 - 0.5), layer), lod).rgb;
    vec3 c1 = textureLod(uArt, vec3(uv - fl*(p1 - 0.5), layer), lod).rgb;
    o.col = mix(c0, c1, abs(1. - 2.*p0));
  } else {
    o.col = textureLod(uArt, vec3(uv, layer), lod).rgb;
  }
  o.lum = dot(o.col, vec3(0.299, 0.587, 0.114));
  o.cell = 2.*S.z / G.x;
  o.p = vec3((uv.x - 0.5)*2.*S.z, (0.5 - uv.y)*2.*S.w, (o.aux.r - 0.33)*0.24*uRelief);
  return o;
}

/* each painting keeps moving a little while it hangs */
void alive(inout Pt o, int st, vec2 piv, vec3 r, float amt){
  if (amt <= 0.001) return;
  float m = o.aux.a; vec2 uv = o.uv; float t = uTime;
  if (st == 0) {
    o.p.z += sin(t*0.9)*0.008*o.aux.r*amt;
  } else if (st == 1) {
    o.p.z += m*0.02*sin(t*1.3 + uv.x*14. + uv.y*11.)*amt;
    float star = smoothstep(0.55, 0.9, o.col.r)*smoothstep(0.02, 0.2, o.col.r - o.col.b)*m;
    o.col += o.col*star*(0.25 + 0.25*sin(t*2.2 + uv.x*40. + uv.y*31.))*amt;
  } else if (st == 3) {
    o.p.x += sin(t*1.2 + uv.y*5.)*0.007*o.aux.r*amt;
    o.p.z += m*sin(uv.y*46. - t*2.4 + uv.x*6.)*0.015*amt;
  } else if (st == 4) {
    vec2 d = o.p.xy - piv; float g = exp(-dot(d, d)*1800.);
    o.col += vec3(1., 0.97, 0.9)*g*(0.5 + 0.4*sin(t*1.9))*amt;
  } else if (st == 5) {
    vec2 d = o.p.xy - piv; float g = exp(-dot(d, d)*260.);
    o.col += vec3(1., 0.82, 0.55)*g*(0.2 + 0.18*sin(t*2.6))*amt;
  } else if (st == 6) {
    float ph = t*1.15 - uv.x*5.5 + uv.y*3.;
    o.p.z += m*sin(ph)*0.04*amt; o.p.y += m*cos(ph)*0.012*amt;
    float foam = smoothstep(0.72, 0.95, o.lum)*m;
    o.p.z += foam*r.z*0.035*(0.5 + 0.5*sin(t*3. + r.x*40.))*amt;
  } else if (st == 7) {
    float ph = t*1.9 - uv.x*10. + uv.y*4.;
    o.p.x += m*sin(ph)*0.008*amt; o.p.z += m*cos(ph)*0.024*amt;
  } else if (st == 8) {
    float gold = smoothstep(0.04, 0.22, o.col.r - o.col.b)*smoothstep(0.35, 0.6, o.col.r);
    vec3 vd = normalize(uCam - o.p);
    float tw = pow(max(0., sin(r.x*TAU + t*(1.2 + r.y*2.6) + dot(vd.xy, vec2(23., 17.)))), 18.);
    o.col += o.col*tw*gold*1.7*amt;
  } else if (st == 9) {
    o.col *= 1. + o.lum*0.16*sin(t*0.8 + uv.x*3.)*amt;
  }
}

/* ripple from a click, and the wake the pointer leaves in the paint */
void touch(inout Pt o, vec3 r, float amt, float trail){
  if (uPulse.w > 0.001) {
    float dd = length(o.p.xy - uPulse.xy);
    float w = dd - uPulse.z*2.3;
    float ring = min(1.6, exp(-w*w*26.)*exp(-uPulse.z*1.15)*uPulse.w)*amt;
    o.p.z += ring*0.28;
    o.col += o.col*ring*0.5 + ring*0.03;
  }
  if (trail > 0.5) {
    float tr = textureLod(uTrail, o.uv, 0.).r*amt;
    if (tr > 0.002) {
      vec2 away = o.p.xy - uMouse;
      away /= (length(away) + 0.05);
      o.p.z += tr*(0.1 + 0.8*r.z*r.z);
      o.p.xy += away*tr*0.1*(0.3 + r.x) + (r.xy - 0.5)*tr*0.14;
      o.col += o.col*tr*0.45;
    }
  }
}

/* a lamp follows the pointer and rakes across the relief */
void shade(inout Pt o, vec2 hs, float amt){
  vec2 g = (o.aux.gb - 0.5)*2.*26.;
  float kz = 0.24*uRelief;
  vec3 nn = normalize(vec3(-g.x*kz/(2.*hs.x), g.y*kz/(2.*hs.y), 1.));
  vec3 L = normalize(uLight - o.p);
  vec3 V = normalize(uCam - o.p);
  vec3 Hh = normalize(L + V);
  float sh = 1. + (dot(nn, L) - L.z)*uShade;
  float sp = max(0., pow(max(dot(nn, Hh), 0.), 50.) - pow(max(Hh.z, 0.), 50.));
  vec2 dl = o.p.xy - uLight.xy;
  float pool = mix(0.84, 1.04, exp(-dot(dl, dl)*0.32));
  vec3 lit = o.col*clamp(sh, 0.35, 1.6)*pool + sp*(0.15 + o.lum)*vec3(1., 0.95, 0.86)*0.3;
  o.col = mix(o.col, lit, amt);
}

/* between two paintings the canvas itself bends into a spinning figure:
   wrapped round a globe, rolled into a ring, twisted like a ribbon, spun into a whirlpool */
vec3 midShape(int sh, vec2 uv, vec3 r){
  float t = uTime, j = r.z - 0.5; vec3 c;
  if (sh == 0) {
    float lon = uv.x*TAU + t*1.5; float cz = 1. - 2.*uv.y; float sz = sqrt(max(0., 1. - cz*cz));
    c = vec3(sin(lon)*sz, cz, cos(lon)*sz)*(1.12 + j*0.03);
  } else if (sh == 1) {
    float a = uv.x*TAU + t*1.1; float b = uv.y*TAU + t*0.9; float rr = 0.42 + j*0.02;
    c = vec3((1.2 + rr*cos(b))*cos(a), rr*sin(b), (1.2 + rr*cos(b))*sin(a));
    c.yz = rot(1.0)*c.yz;
  } else if (sh == 2) {
    float y = (0.5 - uv.y)*3.0; float a = y*2.3 + t*2.0; float w = (uv.x - 0.5)*1.7;
    c = vec3(cos(a)*w, y, sin(a)*w + j*0.02);
  } else {
    float rad = 0.12 + uv.y*1.55; float a = uv.x*TAU + rad*1.9 - t*1.5;
    c = vec3(cos(a)*rad, sin(a)*rad, (0.6 - rad)*0.5 + j*0.02);
  }
  c.z += 0.3;
  return c;
}

/* ten ways to come apart */
vec3 scatter(int st, vec3 p, vec2 uv, float t, vec3 r, vec2 piv, float lum){
  if (t <= 0.0001) return p;
  vec2 d = p.xy - piv; float dist = length(d) + 1e-4;
  float delay;
  if (st == 0) delay = uv.y*0.5 + r.x*0.3;
  else if (st == 1) delay = clamp(dist/1.6, 0., 1.)*0.5 + r.x*0.25;
  else if (st == 2) delay = (1. - clamp(dist/1.6, 0., 1.))*0.45 + r.x*0.3;
  else if (st == 3) delay = uv.y*0.45 + r.x*0.3;
  else if (st == 4) delay = clamp(dist/2.2, 0., 1.)*0.55 + r.x*0.15;
  else if (st == 5) delay = clamp(dist/2.4, 0., 1.)*0.8 + r.x*0.06;
  else if (st == 6) delay = uv.x*0.62 + r.x*0.14;
  else if (st == 7) delay = uv.x*0.55 + r.x*0.2;
  else if (st == 8) delay = (1. - uv.y)*0.35 + r.x*0.4;
  else delay = (1. - lum)*0.55 + r.x*0.2;
  const float SG = 1.15;
  float tl = clamp(t*(1. + SG) - delay*SG, 0., 1.);
  float e = tl*tl*(3. - 2.*tl);
  vec3 q = p;
  if (st == 0) {                       // smoke
    float rise = e*(0.5 + 1.5*r.y*e);
    q.y += rise;
    q.x += sin(q.y*2.1 + r.x*TAU + uTime*0.6)*e*(0.25 + 0.45*r.z)*(0.6 + rise) + (r.z - 0.5)*e*0.7;
    q.z += cos(q.y*1.6 + r.y*TAU + uTime*0.4)*e*0.7 + e*0.4;
  } else if (st == 1) {                // vortex
    float a = atan(d.y, d.x) + e*(2.5 + 3.5*r.y)/(0.35 + dist*0.8);
    float rad = dist*(1. + e*(0.45 + 0.9*r.x)) + e*0.25;
    q.xy = piv + rad*vec2(cos(a), sin(a));
    q.z += sin(a*2. + r.z*TAU)*e*0.6 + e*(r.z - 0.3)*1.2;
  } else if (st == 2) {                // out along the perspective lines
    q.xy = piv + d*(1. + e*e*(0.9 + 2.0*r.x));
    q.z += e*e*(1.6 + 2.6*r.y);
  } else if (st == 3) {                // melting waves
    q.x += sin(q.y*5. + e*9. + uTime)*e*(0.5 + 0.6*r.x);
    q.y -= e*e*(0.5 + 1.1*r.y) - e*0.3*sin(q.x*3. + uTime*0.7);
    q.z += sin(q.x*4. + e*6.)*e*0.6 + (r.z - 0.4)*e*1.1;
  } else if (st == 4) {                // into the pearl, then out
    float e1 = smoothstep(0., 0.55, tl), e2 = smoothstep(0.5, 1., tl);
    vec2 dd = rot(e1*(1. - e1)*9.)*d;
    q.xy = piv + dd;
    q = mix(q, vec3(piv, 0.12) + (r - 0.5)*0.035, e1);
    float cz = r.z*2. - 1.; float sz = sqrt(max(0., 1. - cz*cz)); float az = r.y*TAU + uTime*0.3;
    q += vec3(cos(az)*sz, sin(az)*sz, cz)*e2*(0.8 + 1.5*r.x);
  } else if (st == 5) {                // shockwave from the gap
    vec2 dir = d/dist;
    q.xy += dir*e*(0.6 + 1.4*r.x)*(1. + 0.3/(0.3 + dist)) + (r.yz - 0.5)*e*0.5;
    q.z += e*(sin(dist*6. - e*8.)*0.4 + r.z*1.7*(1. - min(dist, 2.)*0.3));
  } else if (st == 6) {                // breaking surf
    float th = e*PI*0.92;
    q.y += sin(th)*(0.7 + r.y*1.0) - e*e*0.9*(0.3 + r.x);
    q.z += (1. - cos(th))*(0.45 + r.z*0.9);
    q.x += e*(0.4 + 1.1*r.x) + (r.z - 0.5)*e*0.8;
  } else if (st == 7) {                // west wind
    q.x += e*e*(0.9 + 2.5*r.x*r.x);
    q.y += sin(e*7. + r.y*TAU + uTime)*0.3*e + e*(r.z - 0.35)*1.1;
    q.z += cos(e*6. + r.x*TAU)*0.6*e + e*0.4;
  } else if (st == 8) {                // gold dust
    q.y -= e*e*(0.25 + 3.6*r.y*r.y);
    q.x += sin(e*10. + r.x*TAU)*0.15*e + (r.x - 0.5)*e*1.5;
    q.z += (r.z - 0.5)*e*2.0 + e*0.7;
  } else {                             // light first
    q.z += e*(lum*2.6 + r.x*0.7) - e*0.3;
    q.xy *= 1. + e*(0.15 + lum*0.7);
    q.xy += (r.yz - 0.5)*e*0.7;
  }
  q.y = max(q.y, uFloor + 0.015 + r.z*0.05);
  return q;
}

void main(){
  uint n = uint(uN);
  uint idx = (uint(gl_VertexID)*uPrime) % n;
  uint h0 = pcg(idx + 7u); uint h1 = pcg(h0); uint h2 = pcg(h1);
  vec3 r = vec3(float(h0), float(h1), float(h2))/4294967295.0;
  float r4 = float(pcg(h2))/4294967295.0;

  vec3 pos = vec3(0.), col = vec3(0.);
  float cell = 0.01, ok = 1., scat = 0., ang = r.x*PI, coh = 0., vis = 1.;
  vec3 faceN = vec3(0., 0., 1.);

  if (uFocus > 0.0005) {
    Pt a = slot(idx, r, uA, uGA, uLife);
    int sa = int(uA.y + 0.5);
    float tOut = max(uHold, clamp(uT/0.62, 0., 1.));
    float liveA = 1. - tOut;
    alive(a, sa, uGA.zw, r, uLife*liveA);
    touch(a, r, liveA, uTrailOn);
    shade(a, uA.zw, liveA);
    vec3 pa = scatter(sa, a.p, a.uv, tOut, r, uGA.zw, a.lum);
    float sA = clamp(length(pa - a.p)*1.6, 0., 1.);
    pos = pa; col = a.col; cell = a.cell; ok = a.ok; scat = sA; ang = a.ori.x*PI; coh = a.ori.y;
    if (uT > 0.0005) {
      Pt b = slot(idx, r, uB, uGB, uLife);
      int sb = int(uB.y + 0.5);
      float tIn = 1. - clamp((uT - 0.38)/0.62, 0., 1.);
      float liveB = 1. - tIn;
      alive(b, sb, uGB.zw, r, uLife*liveB);
      touch(b, r, liveB, 0.);
      shade(b, uB.zw, liveB);
      vec3 pb = scatter(sb, b.p, b.uv, tIn, r, uGB.zw, b.lum);
      float sB = clamp(length(pb - b.p)*1.6, 0., 1.);
      float m = smoothstep(0.3, 0.7, uT + (r.y - 0.5)*0.14);
      pos = mix(pa, pb, m); col = mix(a.col, b.col, m); cell = mix(a.cell, b.cell, m);
      ok = mix(a.ok, b.ok, m); scat = max(mix(sA, sB, m), sin(PI*uT)*0.5);
      ang = mix(ang, b.ori.x*PI, step(0.5, m)); coh = mix(coh, b.ori.y, m);
      if (uMid.y > 0.001) {
        float cA = smoothstep(0.16, 0.42, uT + (r.x - 0.5)*0.1)*(1. - smoothstep(0.56, 0.84, uT + (r.z - 0.5)*0.1));
        pos = mix(pos, midShape(int(uMid.x + 0.5), mix(a.uv, b.uv, m), r), cA*uMid.y);
        scat = max(scat, cA*0.8); cell *= 1. + cA*0.45;
      }
    }
  }

  if (uFocus < 0.9995) {               // the ring of ten, or the wall of ten
    uint k = idx % 10u; uint j = idx / 10u;
    float n10 = floor(uN/10.);
    float asp = uAsp[k];
    float w = floor(sqrt(n10*asp) + 0.5); float h = floor(n10/w);
    uint wi = uint(w); uint jy = j / wi; uint jx = j - jy*wi;
    float okv = float(jy) < h ? 1. : 0.;
    vec2 uv = (vec2(float(jx), float(jy)) + 0.5 + (r.xy - 0.5)*0.72)/vec2(w, h);
    float layer = float(k);
    float lod = max(0., log2(uArtSize/w) - 0.3);
    vec3 c = textureLod(uArt, vec3(uv, layer), lod).rgb;
    float dep = textureLod(uAux, vec3(uv, layer), 1.).r;
    float hw = sqrt(asp)*MINI, hh = MINI/sqrt(asp);
    float s = float(k) - uRing; s = s - 10.*floor(s/10. + 0.5);
    float th = s*TAU/10.;
    vec3 cr = vec3(sin(th)*RAD, 0., cos(th)*RAD);
    float ci = mod(float(k), 5.), ri = floor(float(k)/5.);
    vec3 cw = vec3((ci - 2.)*2.5, ri < 0.5 ? 1.02 : -1.02, 0.);
    vec3 cen = mix(cr, cw, uWall);
    float tha = th*(1. - uWall);
    cen.y += sin(uTime*0.6 + float(k)*1.7)*0.035*(1. - uWall);
    vec3 nrm = vec3(sin(tha), 0., cos(tha));
    vec3 lx = vec3(cos(tha), 0., -sin(tha));
    float facing = dot(nrm, uCam - cen) >= 0. ? 1. : -1.;
    vec3 lp = vec3((uv.x - 0.5)*2.*hw, (0.5 - uv.y)*2.*hh, (dep - 0.33)*0.15*uRelief*MINI);
    vec3 po = cen + lx*lp.x*facing + vec3(0., 1., 0.)*lp.y + nrm*lp.z*facing;
    float front = mix(smoothstep(-0.2, 1., cos(th)), 1., uWall);
    c *= mix(0.5, 1.0, front);
    float cellO = 2.*hw/w;
    if (uFocus > 0.0005) {
      float Fl = clamp(uFocus*1.6 - r.y*0.6, 0., 1.); Fl = Fl*Fl*(3. - 2.*Fl);
      float arc = sin(PI*Fl);
      vec3 sw = vec3(sin(r.x*TAU + uTime*0.7), cos(r.z*TAU + uTime*0.5), sin(r.y*TAU))*0.7*arc;
      pos = mix(po, pos, Fl) + sw;
      col = mix(c, col, smoothstep(0.25, 0.75, Fl));
      cell = mix(cellO, cell, Fl); ok = mix(okv, ok, Fl); faceN = normalize(mix(nrm, faceN, Fl));
      scat = max(scat*Fl, arc*0.85);
      coh *= Fl;
    } else {
      pos = po; col = c; cell = cellO; ok = okv; scat = 0.; coh = 0.; faceN = nrm;
    }
  }

  float gal = 0.;
  if (uGalaxy > 0.001) {               // the opening: ten paintings wound into one spiral
    float Gl = clamp(uGalaxy*1.5 - r.z*0.5, 0., 1.); Gl = Gl*Gl*(3. - 2.*Gl);
    uint k = idx % 10u; uint j = idx / 10u;
    float n10 = floor(uN/10.);
    float asp = uAsp[k];
    float w = floor(sqrt(n10*asp) + 0.5); float h = floor(n10/w);
    uint wi = uint(w); uint jy = j / wi; uint jx = j - jy*wi;
    vec2 guv = (vec2(float(jx), float(jy)) + 0.5)/vec2(w, h);
    float along = guv.x, across = guv.y - 0.5;
    float core = step(0.93, r.y);
    float rad = 0.7 + 6.6*pow(along, 0.85) + across*(0.9 + 1.7*along) + (r.x - 0.5)*(0.25 + 0.7*r.z*r.z);
    rad = mix(rad, pow(r4, 0.8)*0.8, core);
    float a = float(k)*TAU/10. + rad*0.78 + (r.y - 0.5)*0.16 + core*r.x*TAU + uTime*0.42/(0.8 + rad*0.45);
    float thick = (r.z - 0.5)*mix(0.32*exp(-rad*0.22), 1.7*sqrt(max(0., 1. - rad*rad/0.66)), core);
    vec3 g = vec3(cos(a)*rad, thick, sin(a)*rad);
    float b = clamp(uBurst*1.4 - along*0.4, 0., 1.); b = 1. - pow(1. - b, 3.);
    g *= b;
    if (uFocus < 0.0005) col = mix(col, mix(textureLod(uArt, vec3(guv, float(k)), 2.5).rgb*0.95, vec3(1.25, 1.0, 0.68), core*0.7), Gl);
    pos = mix(pos, g, Gl); scat = max(scat, Gl*0.85);
    vis *= mix(1., smoothstep(0., 0.03, uBurst), Gl);
    gal = Gl;
  }

  if (uImplode > 0.001) {              // the ending: everything falls into one point
    float I = clamp(uImplode*1.5 - r.x*0.5, 0., 1.); I = I*I*(3. - 2.*I);
    vec3 q = pos; float a = I*(1. - I)*7.;
    q += (r - 0.5)*sin(PI*I)*vec3(2.6, 2.0, 2.6);
    q.xz = rot(a)*q.xz; q.xy = rot(a*0.6)*q.xy;
    pos = mix(q, (r - 0.5)*0.03, I*I);
    scat = max(scat, I);
  }

  float fade = ok*uVis*vis;
  float mir = step(0.5, uMirror);
  if (mir > 0.5) {
    fade *= mix(clamp(abs(dot(normalize(uCam - pos), faceN)), 0.02, 1.), 0.3, scat);
    pos.y = 2.*uFloor - pos.y;
    float dpt = uFloor - pos.y;
    fade *= 0.17*exp(-max(dpt, 0.)*0.8)*step(0., dpt);
  }

  vec4 clip = uVP*vec4(pos, 1.);
  float sizeW = cell*mix(2.8, 2.1, scat);
  sizeW = mix(sizeW, 0.009 + 0.016*r.z*r.z, gal);
  float px = sizeW*uPx/max(clip.w, 0.05);
  px *= mix(1., 1.7, mir);
  float aS = 1.;
  if (px < 1.7) { aS = px/1.7; aS *= aS; px = 1.7; }
  px = min(px, mix(uMaxPt, 26., scat));

  float dist = length(uCam - pos);
  float fog = mix(1., 0.2, smoothstep(uFog.x, uFog.y, dist));
  float glow = scat*uEnergy;
  float lumc = dot(col, vec3(0.299, 0.587, 0.114));
  float tw = pow(0.5 + 0.5*sin(uTime*(2. + 4.*r.y) + r.x*TAU), 5.);     // loose dabs glint as they turn
  col = col*(1. + glow*(0.08 + 2.4*r4*r4*r4*tw)*(1. - 0.92*gal)*clamp(1.15 - lumc, 0.05, 1.)) + glow*0.02*vec3(1., 0.88, 0.7)*(1. - gal);
  col = mix(col, col*0.82, scat*smoothstep(0.6, 0.95, lumc)*(1. - gal));

  if (fade < 0.004) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vCol = vec3(0.); vDab = vec4(1., 0., 1., 0.); return; }
  gl_Position = clip;
  gl_PointSize = px;
  vCol = col*fade*fog;
  float ratio = mix(1., 0.56, coh*(1. - scat));
  vDab = vec4(cos(ang), sin(ang), ratio, aS);
}
`;

S.ptsFS = HEAD + `
uniform float uA2C;
in vec3 vCol;
in vec4 vDab;
out vec4 o;
void main(){
  vec2 q = gl_PointCoord*2. - 1.;
  vec2 r = vec2(vDab.x*q.x + vDab.y*q.y, -vDab.y*q.x + vDab.x*q.y);
  r.y /= vDab.z;
  float d = dot(r, r);
  float a = smoothstep(1., 0.6, d)*vDab.w;
  vec3 c = vCol*(0.93 + 0.14*(1. - d));
  if (uA2C > 1.5) {                    // reflection: soft and additive
    if (a < 0.02) discard;
    o = vec4(c*a, 1.); return;
  }
  if (a < mix(0.5, 0.03, uA2C)) discard;
  o = vec4(c, mix(1., a, uA2C));
}
`;

/* ------------------------------------------------------------------ dust in the air */
S.dustVS = HEAD + HASH + `
uniform mat4 uVP;
uniform float uTime, uPx;
out float vA;
void main(){
  uint i = uint(gl_VertexID);
  uint h0 = pcg(i*3u + 1u); uint h1 = pcg(h0); uint h2 = pcg(h1); uint h3 = pcg(h2);
  vec3 r = vec3(float(h0), float(h1), float(h2))/4294967295.0; float r4 = float(h3)/4294967295.0;
  vec3 p = (r - 0.5)*vec3(24., 8., 24.); p.y += 2.2;
  p += vec3(sin(uTime*0.11 + r4*40.), sin(uTime*0.07 + r.x*30.)*0.6, cos(uTime*0.09 + r.z*50.))*0.7;
  vec4 c = uVP*vec4(p, 1.);
  gl_Position = c;
  float px = (0.01 + 0.028*r4*r4)*uPx/max(c.w, 0.1);
  float near = smoothstep(2.6, 0.5, c.w);
  px = mix(px, px*5., near);
  gl_PointSize = clamp(px, 1.2, 80.);
  vA = (0.2 + 0.8*r4)*mix(1., 0.1, near)*smoothstep(26., 8., c.w)*min(1., px*px*0.5);
}
`;
S.dustFS = HEAD + `
uniform vec3 uTint;
in float vA;
out vec4 o;
void main(){
  vec2 q = gl_PointCoord*2. - 1.;
  float a = smoothstep(1., 0.1, dot(q, q))*vA;
  o = vec4(uTint*a, 1.);
}
`;

/* ------------------------------------------------------------------ full-screen passes */
S.fsVS = HEAD + `
out vec2 vUv;
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p*2. - 1., 0., 1.);
}
`;

S.bgFS = HEAD + `
uniform mat4 uInvVP;
uniform vec3 uTint;
uniform float uFloor, uTime, uGlow;
in vec2 vUv;
out vec4 o;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
void main(){
  vec2 nd = vUv*2. - 1.;
  vec4 a = uInvVP*vec4(nd, -1., 1.), b = uInvVP*vec4(nd, 1., 1.);
  vec3 ro = a.xyz/a.w; vec3 rd = normalize(b.xyz/b.w - ro);
  vec3 col = vec3(0.011, 0.011, 0.015);
  if (rd.z < -0.02) {                  // a halo on the far wall
    float tw = (-5.0 - ro.z)/rd.z;
    vec3 pw = ro + rd*tw;
    vec2 q = pw.xy/vec2(6.5, 4.2);
    col += uTint*0.11*uGlow*exp(-dot(q, q))*smoothstep(-2.2, 0.5, pw.y);
  }
  if (rd.y < -0.0005) {                // the polished floor
    float t = (uFloor - ro.y)/rd.y;
    vec3 pf = ro + rd*t;
    vec2 q = pf.xz - vec2(0., 0.5);
    float pool = exp(-dot(q, q)*0.085);
    float fres = pow(1. - abs(rd.y), 6.);
    vec3 fl = uTint*pool*0.17*uGlow + vec3(0.55, 0.6, 0.7)*fres*0.03;
    col = mix(col*0.7, col*0.7 + fl, exp(-t*0.035));
  }
  col += uTint*0.022*exp(-abs(rd.y + 0.02)*14.)*uGlow;
  col += (hash(gl_FragCoord.xy + fract(uTime)*37.) - 0.5)/255.;
  o = vec4(col, 1.);
}
`;

S.trailFS = HEAD + `
uniform sampler2D uPrev;
uniform vec4 uSplat;     // uv, radius (world), strength
uniform vec2 uHalf;
uniform float uDecay;
in vec2 vUv;
out vec4 o;
void main(){
  float p = texture(uPrev, vUv).r;
  vec2 d = (vUv - uSplat.xy)*2.*uHalf;
  float s = uSplat.w*exp(-dot(d, d)/(uSplat.z*uSplat.z));
  o = vec4(max(max(p*uDecay - 0.004, 0.), s), 0., 0., 1.);
}
`;

S.accFS = HEAD + `
uniform sampler2D uScene, uPrev;
uniform float uDecay;
in vec2 vUv;
out vec4 o;
void main(){
  vec3 s = texture(uScene, vUv).rgb;
  vec3 p = texture(uPrev, vUv).rgb;
  vec3 blur = mix(s, p, uDecay*0.9);            // a long exposure keeps colour true
  vec3 streak = max(s, p*uDecay);               // a little of the brightest, for sparkle
  o = vec4(mix(blur, streak, 0.22), 1.);
}
`;

S.preFS = HEAD + `
uniform sampler2D uSrc;
uniform float uThr;
in vec2 vUv;
out vec4 o;
void main(){
  vec3 c = texture(uSrc, vUv).rgb;
  float br = max(c.r, max(c.g, c.b));
  o = vec4(min(c, vec3(2.5))*smoothstep(uThr, uThr + 0.35, br), 1.);
}
`;

S.downFS = HEAD + `
uniform sampler2D uSrc;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 o;
void main(){
  vec3 c = texture(uSrc, vUv).rgb*4.;
  c += texture(uSrc, vUv + uTexel).rgb;
  c += texture(uSrc, vUv - uTexel).rgb;
  c += texture(uSrc, vUv + vec2(uTexel.x, -uTexel.y)).rgb;
  c += texture(uSrc, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
  o = vec4(c/8., 1.);
}
`;

S.upFS = HEAD + `
uniform sampler2D uSrc, uAdd;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 o;
void main(){
  vec3 c = texture(uSrc, vUv + vec2(-uTexel.x*2., 0.)).rgb + texture(uSrc, vUv + vec2(uTexel.x*2., 0.)).rgb
         + texture(uSrc, vUv + vec2(0., -uTexel.y*2.)).rgb + texture(uSrc, vUv + vec2(0., uTexel.y*2.)).rgb;
  c += (texture(uSrc, vUv + uTexel).rgb + texture(uSrc, vUv - uTexel).rgb
      + texture(uSrc, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture(uSrc, vUv + vec2(-uTexel.x, uTexel.y)).rgb)*2.;
  o = vec4(c/12. + texture(uAdd, vUv).rgb, 1.);
}
`;

S.compFS = HEAD + `
uniform sampler2D uScene, uBloom;
uniform float uBloomAmt, uVig, uGrain, uTime, uFlash, uFade, uCA;
in vec2 vUv;
out vec4 o;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
vec3 shoulder(vec3 x){ vec3 t = max(x - 0.82, 0.); return min(x, vec3(0.82)) + 0.18*(1. - exp(-t/0.18)); }
void main(){
  vec2 c = vUv - 0.5;
  float r2 = dot(c, c);
  vec2 off = c*r2*uCA;
  vec3 col = vec3(texture(uScene, vUv + off).r, texture(uScene, vUv).g, texture(uScene, vUv - off).b);
  col += texture(uBloom, vUv).rgb*uBloomAmt;
  col *= 1. - uVig*smoothstep(0.12, 0.62, r2);
  col += uFlash*vec3(1., 0.97, 0.92);
  col = shoulder(col)*uFade;
  col += (hash(gl_FragCoord.xy + fract(uTime*1.37)*91.) - 0.5)*uGrain;
  o = vec4(col, 1.);
}
`;
})();
