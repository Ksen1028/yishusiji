'use strict';
(()=>{
const media=[["art/spring.webp","art/spring-photo.webp"],["art/summer.webp","art/summer-photo.webp"],["art/autumn.webp","art/autumn-photo.webp"],["art/winter.webp","art/winter-photo.webp"]], skyArt="art/sky.webp";
// All drawings share 2:1 coordinates. Keep the fork and the lamp anchored at resize.
const $ = (id) => document.getElementById(id);
const work = $('work'),
  land = $('land'),
  air = $('air');
const main = land.getContext('2d', { alpha: false });
const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const blend = (a, b, n) => a + (b - a) * n;
const smooth = (n) => ((n = clamp(n)), n * n * (3 - 2 * n));
const tau = Math.PI * 2;
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function wash(context, y0, y1, stops, width) {
  const gradient = context.createLinearGradient(0, y0, 0, y1);
  for (const [place, c] of stops) gradient.addColorStop(place, c);
  context.fillStyle = gradient;
  context.fillRect(0, y0, width, y1 - y0);
}
const size = { w: 0, h: 0, x: 0, y: 0, iw: 0, ih: 0, d: 1, portrait: false };
const images = media.map((pair, season) =>
  pair.map((src, photo) => {
    const img = new Image();
    img.fetchPriority = season === 0 ? 'high' : photo ? 'low' : 'auto';
    img.src = src;
    return img;
  }),
);
const silk = new Image();
silk.fetchPriority = 'high';
silk.src = skyArt;
const artwork = new Map();
const surface = canvas(1, 1),
  before = canvas(1, 1),
  stencil = canvas(1, 1);
const front = surface.getContext('2d'),
  maskContext = stencil.getContext('2d');
let maskPixels, thresholds;
// Reuse a small, multi-scale value-noise field for feathered edges and ink absorption.
const hash = rng(10904),
  values = Float32Array.from({ length: 65536 }, hash);
function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    fx = smooth(x - i),
    fy = smooth(y - j);
  const at = (a, b) => values[(a & 255) + ((b & 255) << 8)];
  return blend(blend(at(i, j), at(i + 1, j), fx), blend(at(i, j + 1), at(i + 1, j + 1), fx), fy);
}
function fibers(x, y) {
  let sum = 0;
  for (let f = 1, a = 0.5; f < 65; f *= 2, a *= 0.5) sum += a * (noise(x * f, y * f) - 0.5);
  return sum;
}
function paper() {
  const c = canvas(200, 200),
    g = c.getContext('2d'),
    p = g.createImageData(200, 200);
  for (let i = 0; i < 40000; i++) {
    const n = hash() * 42 + Math.cos((i % 200) * Math.PI) * 8;
    p.data.set([244 - n, 243 - n, 239 - n, 132], 4 * i);
  }
  g.putImageData(p, 0, 0);
  document.querySelector('.paper').style.backgroundImage = 'url(' + c.toDataURL() + ')';
}
function setupMasks() {
  const { w, h, iw, ih, x, y } = size;
  const k = 460 / Math.max(w, h),
    a = (stencil.width = Math.ceil(w * k)),
    b = (stencil.height = Math.ceil(h * k));
  maskPixels = maskContext.createImageData(a, b);
  thresholds = new Float32Array(a * b);
  for (let j = 0; j < b; j++)
    for (let i = 0; i < a; i++) {
      const u = ((i + 0.5) * w) / a,
        v = ((j + 0.5) * h) / b;
      const rx = (u - x - iw * 0.694) / ih,
        ry = (v - y) / ih - 0.48;
      const n = fibers((8 * u) / ih, (8 * v) / ih);
      const d = Math.hypot(rx * 0.85, ry);
      thresholds[i + j * a] = clamp(0.11 + Math.min(0.8, d * 0.72) + 0.52 * n + 0.045 * (hash() - 0.5), 0, 1);
    }
}
function layout() {
  const w = work.clientWidth,
    h = work.clientHeight;
  if (!w || !h) return;
  const r = w / h,
    portrait = r < 1.23;
  const safe = parseFloat(getComputedStyle($('transport')).bottom) || 0;
  const bottom = Math.max(h * (h <= 540 ? 0.166 : 0.123), safe + (w < 700 ? 52 : 60));
  const ground = h - bottom * 0.84;
  let ih, iw, x, y, tx, ty, fs;
  if (portrait) {
    ih = Math.min(w * 1.07, h * 0.654, ground - h * 0.228);
    iw = Math.max(w, Math.min(ih * 2, w * 1.908));
    x = Math.max(w - iw, w * 0.503 - iw * 0.683);
    y = ground - ih;
    fs = Math.max(33, Math.min(0.138 * w, 0.077 * h, (y + ih * 0.09) / 4.8));
    tx = Math.max(w * 0.19, fs * 1.14);
    ty = Math.max(0.042 * h, (y + ih * 0.05 - fs * 4) * 0.44);
  } else {
    ih = ground;
    iw = Math.max(ih * 2, w);
    x = -(iw - w) * 0.69;
    y = 0;
    if (r < 1.5) x = -Math.max(0, iw * 0.935 - w * 0.985);
    tx = Math.max(w * 0.138, x + iw * 0.218);
    ty = ih * 0.078;
    fs = Math.min(ih * 0.108, w * 0.078);
  }
  const d = Math.min(window.devicePixelRatio || 1.5, 2, Math.sqrt(3200000 / (w * h)));
  Object.assign(size, { w, h, x, y, iw, ih, d, portrait });
  for (const [key, v] of Object.entries({ tx, ty, size: fs })) work.style.setProperty('--' + key, v + 'px');
  for (const c of [land, surface, before]) {
    c.width = Math.round(w * d);
    c.height = Math.round(h * d);
  }
  const effectsScale = Math.min(1.75, d, Math.sqrt(1650000 / (w * h)));
  air.width = Math.round(w * effectsScale);
  air.height = Math.round(h * effectsScale);
  air.getContext('2d').setTransform(air.width / w, 0, 0, air.height / h, 0, 0);
  artwork.clear();
  setupMasks();
}
function frame(index) {
  if (artwork.has(index)) return artwork.get(index);
  const { w, h, x, y, iw, ih, portrait } = size;
  const c = canvas(land.width, land.height),
    g = c.getContext('2d', { alpha: false });
  g.scale(c.width / w, c.height / h);
  const img = images[Math.max(0, index)][0];
  const sheet = index === 3 ? '236,235,226' : '249,239,215';
  g.fillStyle = 'rgb(' + sheet + ')';
  g.fillRect(0, 0, w, h);
  if (portrait || index === -1) {
    const top = portrait ? y + ih * 0.19 : ih;
    g.drawImage(silk, 0, 0, w, top);
    if (portrait && index === -1) {
      g.save();
      g.translate(0, top - 0.5);
      g.scale(1, -1);
      g.drawImage(silk, 0, -h, w, h);
      g.restore();
    }
    if (index === 3) {
      g.globalCompositeOperation = 'color';
      g.fillStyle = '#a7acb5';
      g.fillRect(0, 0, w, top);
      g.globalCompositeOperation = 'source-over';
      wash(
        g,
        0,
        top,
        [
          [0, '#ede6dc65'],
          [1, '#abb1c77d'],
        ],
        w,
      );
    } else if (index === 1 || index === 2) {
      const blue = index === 1 ? '#329cd1a8' : '#66abd986';
      wash(
        g,
        0,
        top,
        [
          [0, '#d1e7f000'],
          [0.42, '#8abbce33'],
          [1, blue],
        ],
        w,
      );
    }
    const layer = canvas(c.width, c.height),
      l = layer.getContext('2d');
    l.scale(c.width / w, c.height / h);
    if (index === -1) {
      // A moon gate outlines the photograph, framed by the unoccupied stretch of valley.
      const sw = img.width * 0.396,
        dw = portrait ? w : (sw / img.height) * ih * 1.16;
      l.drawImage(img, 0, 0, sw, img.height, 0, y, dw, ih);
      if (!portrait) {
        const edge = l.createLinearGradient(0, 0, dw, 0);
        edge.addColorStop(0, '#fff');
        edge.addColorStop(0.68, '#fff');
        edge.addColorStop(1, 'transparent');
        l.globalCompositeOperation = 'destination-in';
        l.fillStyle = edge;
        l.fillRect(0, y, dw, ih);
      }
      l.globalCompositeOperation = 'destination-in';
      wash(
        l,
        y,
        y + ih,
        [
          [0, 'transparent'],
          [0.39, 'transparent'],
          [0.56, '#ffffffb5'],
          [1, '#ffffffcd'],
        ],
        w,
      );
    } else {
      l.drawImage(img, x, y, iw, ih + 0.5);
      l.globalCompositeOperation = 'destination-in';
      wash(
        l,
        y,
        y + ih,
        [
          [0, 'transparent'],
          [0.063, '#fff'],
          [1, '#fff'],
        ],
        w,
      );
    }
    g.drawImage(layer, 0, 0, w, h);
  } else g.drawImage(img, x, y, iw, ih + 0.5);
  if (index === -1) {
    const cx = x + iw * 0.694,
      cy = y + ih * (portrait ? 0.466 : 0.5);
    const r = ih * (portrait ? 0.398 : 0.406);
    const circle = (radius) => {
      g.beginPath();
      g.arc(cx, cy, radius, 0, tau);
    };
    g.save();
    circle(r * 1.034);
    g.fillStyle = '#f8edcf';
    g.shadowColor = '#583f2059';
    g.shadowBlur = r * 0.06;
    g.shadowOffsetY = r * 0.015;
    g.fill();
    g.shadowColor = 'transparent';
    for (const [scale, line] of [
      [1.035, 0.004],
      [1.017, 0.0025],
      [1, 0.005],
    ]) {
      circle(r * scale);
      g.strokeStyle = '#896536b0';
      g.lineWidth = Math.max(0.6, line * r);
      g.stroke();
    }
    circle(r);
    g.clip();
    g.drawImage(images[0][1], cx - r - 1, cy - r * 1.254, r * 2 + 2, r * 2.67 + 2);
    const rim = g.createRadialGradient(cx, cy, r * 0.78, cx, cy, r);
    rim.addColorStop(0, '#ecb55808');
    rim.addColorStop(0.93, '#c391460f');
    rim.addColorStop(1, '#4c361c42');
    g.fillStyle = rim;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
    g.restore();
  }
  // Allow the path to run down into the unpainted lower margin.
  wash(
    g,
    y + ih * 0.903,
    y + ih,
    [
      [0, 'rgba(' + sheet + ',0)'],
      [0.38, 'rgba(' + sheet + ',.28)'],
      [0.73, 'rgba(' + sheet + ',.83)'],
      [1, 'rgb(' + sheet + ')'],
    ],
    w,
  );
  wash(
    g,
    y + ih - 1,
    h,
    [
      [0, 'rgb(' + sheet + ')'],
      [1, index === 3 ? '#f5f1e6' : '#f8f0de'],
    ],
    w,
  );
  if (artwork.size >= 3) artwork.delete(artwork.keys().next().value);
  artwork.set(index, c);
  return c;
}
function saveView() {
  before.getContext('2d').drawImage(land, 0, 0);
}
function paint(index, from = null, amount = 1) {
  const target = frame(index);
  if (from === null || amount >= 1) {
    main.drawImage(target, 0, 0);
    return;
  }
  // Fade locally over several seconds. The soft edge advances from the rim inwards
  // on the photo, then out from the canopy as each new season takes hold.
  const spread = 4 * amount * (1 - amount) * (from === -1 ? -1 : 1);
  const washBase = smooth(amount) * 0.16;
  for (let i = 0; i < thresholds.length; i++) {
    const local = amount + (0.45 - thresholds[i]) * spread;
    maskPixels.data[i * 4 + 3] = 255 * (washBase + 0.84 * smooth(local));
  }
  maskContext.putImageData(maskPixels, 0, 0);
  front.globalCompositeOperation = 'copy';
  front.drawImage(target, 0, 0);
  front.globalCompositeOperation = 'destination-in';
  front.drawImage(stencil, 0, 0, land.width, land.height);
  main.drawImage(from === 'snapshot' ? before : frame(from), 0, 0);
  main.drawImage(surface, 0, 0);
}

// Atmospheric layers live on a separate transparent canvas. The painting stays still.
const sky = air.getContext('2d'),
  rand = rng(5508);
const specks = Array.from({ length: 190 }, () => ({
  x: rand(),
  y: rand(),
  k: rand(),
  f: rand(),
  r: rand(),
  s: rand(),
}));
const canopy = [[], [], []];
function findLeaves(index) {
  if (index > 2 || canopy[index].length) return;
  const c = canvas(900, 450),
    g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(images[index][0], 0, 0, 900, 450);
  let pixels;
  try {
    pixels = g.getImageData(0, 0, 900, 450).data;
  } catch {
    return;
  }
  const sample = rng(411);
  for (let i = 0; i < 35000 && canopy[index].length < 226; i++) {
    const u = 400 + Math.floor(sample() * 425),
      v = 36 + Math.floor(sample() * 235);
    const off = (v * 900 + u) * 4;
    const [r, b, c] = [pixels[off], pixels[off + 1], pixels[off + 2]];
    if (Math.hypot((u - 620) / 224, (v - 164) / 153) > 1) continue;
    if (index === 0 && (b - c < 41 || r - b > 28 || b < 95 || b > 189)) continue;
    if (index === 1 && (b - c < 36 || b < 112 || b - r < 3)) continue;
    if (index === 2 && (r < 210 || b < 107 || c > 85)) continue;
    canopy[index].push([u / 900, v / 450, sample(), sample()]);
  }
}
const mist = canvas(400, 80);
{
  const g = mist.getContext('2d'),
    p = g.createImageData(400, 80);
  for (let y = 0; y < 80; y++)
    for (let x = 0; x < 400; x++) {
      const f = fibers(x * 0.018, y * 0.049);
      const a = clamp(1 - Math.hypot(x / 200 - 1, y / 40 - 1));
      p.data.set([255, 252, 239, Math.round(210 * a * smooth(0.66 + f * 2.3))], (y * 400 + x) * 4);
    }
  g.putImageData(p, 0, 0);
}
function leaf(x, y, angle, len, thickness, color) {
  sky.save();
  sky.translate(x, y);
  sky.rotate(angle);
  sky.scale(len, thickness);
  sky.beginPath();
  sky.moveTo(-0.53, 0);
  sky.bezierCurveTo(-0.2, -0.5, 0.3, -0.4, 0.57, 0);
  sky.quadraticCurveTo(-0.03, 0.62, -0.53, 0);
  sky.fillStyle = color;
  sky.fill();
  if (len > 7) {
    sky.strokeStyle = '#784819a0';
    sky.lineWidth = 0.05;
    sky.beginPath();
    sky.moveTo(-0.71, -0.02);
    sky.quadraticCurveTo(-0.28, 0.08, 0.36, 0);
    sky.stroke();
  }
  sky.restore();
}
function bird(t) {
  const { x, y, iw, ih, portrait, w } = size;
  const u = clamp((t - 1.6) / 8.6);
  const bx = portrait ? w * (0.04 + u * 0.94) : x + iw * (0.39 + 0.59 * u);
  const by =
    y +
    ih * ((portrait ? -0.148 : 0.12) + 0.035 * Math.cos(8 * u) - 0.036 * Math.sin(4 * u)) +
    0.005 * ih * Math.cos(t * 3.7);
  const len = ih * (0.028 + 0.012 * Math.sin(u * Math.PI));
  sky.save();
  sky.globalAlpha *= smooth(u * 8) * smooth((1 - u) * 8);
  sky.translate(bx, by);
  sky.scale(len, len);
  sky.rotate(-0.1 - 0.17 * Math.sin(6 * u));
  const beat = 0.53 + 0.55 * Math.cos(t * 17.5) * smooth(0.62 + Math.cos(t * 2.6));
  sky.fillStyle = '#373b3b';
  sky.beginPath();
  sky.moveTo(-0.17, -0.04);
  sky.quadraticCurveTo(-0.37, -beat * 0.85, -0.84, -beat * 0.98);
  sky.quadraticCurveTo(-0.31, -beat * 0.86, 0.14, 0.012);
  sky.fill();
  sky.fillStyle = '#202629';
  sky.beginPath();
  sky.moveTo(-0.16, 0);
  sky.quadraticCurveTo(0.31, -0.27, 0.41, -0.08);
  sky.lineTo(0.62, -0.02);
  sky.lineTo(0.38, 0.01);
  sky.quadraticCurveTo(0.16, 0.25, -0.2, 0.07);
  sky.lineTo(-0.67, 0.23);
  sky.lineTo(-0.46, 0.035);
  sky.lineTo(-0.65, -0.09);
  sky.closePath();
  sky.fill();
  sky.fillStyle = '#fdf4dc';
  sky.beginPath();
  sky.ellipse(0.085, 0.055, 0.218, 0.063, 0.03, 0, tau);
  sky.fill();
  sky.fillStyle = '#252b2d';
  sky.beginPath();
  sky.moveTo(-0.13, 0);
  sky.quadraticCurveTo(0.2, -beat * 0.7, 0.9, -beat * 1.12);
  sky.quadraticCurveTo(0.44, -beat * 0.54, 0.14, 0.01);
  sky.fill();
  sky.restore();
}
function atmosphere(index, seconds, age, opacity) {
  const { w, h, x, y, iw, ih, portrait } = size;
  const t = seconds * 0.78;
  if (!opacity) return;
  sky.save();
  const bottom = y + ih * 0.965;
  sky.beginPath();
  sky.rect(0, 0, w, bottom);
  sky.clip();
  for (let i = 0; i < 5; i++) {
    const a = specks[i],
      v = (a.f + t * 0.018) % 1;
    sky.globalAlpha = opacity * (index === 0 ? 0.74 : 0.46) * Math.sin(Math.PI * v);
    const yy =
      i < 3
        ? y + ih * (0.46 + i * 0.071)
        : portrait
          ? h * (i === 3 ? 0.14 : 0.3)
          : ih * (i === 3 ? 0.16 : 0.36);
    sky.drawImage(
      mist,
      (w + ih * 0.85) * v - ih * 0.85,
      yy + ih * 0.016 * Math.sin(t * 0.48 + i),
      ih * 0.85,
      ih * (i < 3 ? 0.119 : 0.1),
    );
  }
  if (index === 0 || index === 1) {
    const summer = index === 1;
    const len = ih * (summer ? 0.014 : 0.009);
    const colors = summer
      ? ['#eaf377', '#739331', '#fdf59a', '#94c443']
      : ['#7f9a3e', '#8d9a29', '#a9b53b', '#809d35'];
    findLeaves(index);
    for (const [u, v, k, f] of canopy[index]) {
      const gust = Math.sin(u * 15 + v * 8 + t * 1.95);
      const born = summer ? 1 : smooth((age - 1 - f * 3.1) / 1.3);
      if (born <= 0) continue;
      const flicker = Math.sin(t * (1.7 + f) + k * tau + gust);
      sky.globalAlpha = opacity * (0.5 + flicker * 0.33) * born;
      const lx = x + u * iw,
        ly = y + v * ih;
      leaf(
        lx,
        ly,
        (k - 0.5) * 3 + gust * 0.32 + flicker * 0.27,
        len * (0.7 + 0.6 * f) * born,
        len * (summer ? 0.5 : 0.67),
        colors[Math.floor(k * 4)],
      );
      if (summer && k > 0.88) {
        sky.globalAlpha = opacity * 0.24 * smooth(flicker);
        sky.drawImage(mist, lx - ih * 0.045, ly - ih * 0.017, ih * 0.09, ih * 0.034);
      }
    }
    for (const p of specks.slice(0, summer ? 28 : 42)) {
      const a = (p.x + t * (0.017 + 0.021 * p.f)) % 1;
      const b = (p.y - t * 0.011 + 2) % 1;
      sky.globalAlpha =
        opacity * (0.53 + 0.35 * Math.sin(1.45 * t + p.y * 27)) * smooth(a * 9) * smooth((1 - a) * 8);
      sky.fillStyle = p.s > 0.23 ? '#fffce2' : '#fdd581';
      sky.beginPath();
      sky.arc(
        w * a,
        b * bottom + 12 * Math.sin(5 * a + t * 0.45),
        (0.6 + p.r * 1.7) * Math.min(1, ih / 600),
        0,
        tau,
      );
      sky.fill();
    }
  } else if (index === 2) {
    findLeaves(2);
    const colors = ['#ba6422', '#da8d21', '#ebb33e', '#aa491c', '#e9a219'];
    for (const [i, p] of specks.slice(0, 22).entries()) {
      const [u, v] = canopy[2][i * 7] || [0.56 + p.k * 0.28, 0.17 + p.y * 0.35];
      const a = (p.x + t * (0.1 + p.f * 0.082)) % 1;
      const by = y + ih * (v + a * (0.97 - v));
      const bx = x + iw * u - ih * (a * (0.13 + p.f * 0.33)) + 0.045 * ih * Math.sin(a * 12 + i);
      const len = ih * (0.008 + p.s * 0.013),
        turn = a * 14 + 20 * p.y;
      sky.globalAlpha = opacity * 0.9 * smooth(a * 7) * smooth((1 - a) * 7);
      leaf(bx, by, Math.sin(turn) * 1.5 - 0.3, len, len * 0.67 * Math.cos(turn * 1.5), colors[i % 5]);
    }
    sky.globalAlpha = opacity;
    bird(age);
  } else {
    for (const p of specks) {
      const close = p.f > 0.83;
      const a = (p.y + t * (close ? 0.1 + p.k * 0.03 : 0.033 + p.k * 0.045)) % 1;
      const bx = (w * (p.x + 0.12 + Math.sin(a * 7 + p.r * 9) * 0.027 - a * 0.104)) % w;
      const by = a * bottom;
      const r = (0.8 + p.s * 1.55) * (close ? 2.0 : 0.83) * clamp(ih / 730, 0.72, 1.5);
      sky.globalAlpha = opacity * (0.6 + p.k * 0.39) * smooth(a * 9) * smooth((1 - a) * 10);
      if (close) {
        const fade = sky.createRadialGradient(bx, by, 0, bx, by, 1.35 * r);
        fade.addColorStop(0, 'white');
        fade.addColorStop(0.42, '#fffffff0');
        fade.addColorStop(1, '#ffffff00');
        sky.fillStyle = fade;
      } else sky.fillStyle = '#fff';
      sky.beginPath();
      sky.arc(bx, by, close ? r * 1.35 : r, 0, tau);
      sky.fill();
    }
  }
  sky.restore();
}

// Web Audio: overlapping filtered gusts and short, paired, pitched bird calls.
const ambience = (() => {
  let ctx,
    bus,
    wind,
    enabled = false,
    timer,
    season = 0;
  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    bus = ctx.createGain();
    bus.gain.value = 0;
    bus.connect(ctx.destination);
    wind = ctx.createGain();
    wind.gain.value = 0.28;
    wind.connect(bus);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 7, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    for (const [hz, speed, depth] of [
      [430, 0.13, 140],
      [1020, 0.085, 460],
      [2300, 0.21, 560],
    ]) {
      const sound = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter();
      const lfo = ctx.createOscillator(),
        amount = ctx.createGain();
      filter.type = 'bandpass';
      filter.frequency.value = hz;
      filter.Q.value = 1.9;
      amount.gain.value = depth;
      lfo.frequency.value = speed;
      lfo.connect(amount);
      amount.connect(filter.frequency);
      lfo.start();
      sound.buffer = buf;
      sound.loop = true;
      sound.playbackRate.value = 0.66 + Math.random() * 0.6;
      const volume = ctx.createGain();
      volume.gain.value = hz > 1600 ? 0.13 : 0.59;
      sound.connect(filter);
      filter.connect(volume);
      volume.connect(wind);
      sound.start();
    }
  }
  function call() {
    if (!enabled || document.hidden || season === 3 || !ctx) return;
    const f = 1730 + Math.random() * 710;
    const count = season === 0 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const start = ctx.currentTime + 0.1 + i * 0.236;
      const osc = ctx.createOscillator(),
        level = ctx.createGain();
      const a = f * (1 - 0.055 * i);
      osc.frequency.setValueAtTime(a, start);
      osc.frequency.exponentialRampToValueAtTime(a * (i === 0 ? 1.37 : 1.18), start + 0.069);
      osc.frequency.exponentialRampToValueAtTime(a * 0.88, start + 0.165);
      level.gain.setValueAtTime(0, start);
      level.gain.linearRampToValueAtTime(0.012 / (i + 1), start + 0.032);
      level.gain.exponentialRampToValueAtTime(0.00001, start + 0.199);
      osc.connect(level);
      level.connect(bus);
      osc.start(start);
      osc.stop(start + 0.205);
    }
    timer = setTimeout(call, (season === 0 ? 4400 : 6700) + Math.random() * 3200);
  }
  function update(index = season) {
    season = index;
    clearTimeout(timer);
    if (!ctx) return;
    wind.gain.setTargetAtTime([0.24, 0.32, 0.38, 0.25][index], ctx.currentTime, 0.6);
    const awake = enabled && !document.hidden;
    bus.gain.setTargetAtTime(awake ? 0.63 : 0, ctx.currentTime, 0.13);
    if (awake) timer = setTimeout(call, 680 + Math.random() * 1000);
  }
  $('sound').onclick = async () => {
    try {
      if (!ctx) init();
      if (ctx.state !== 'running') await ctx.resume();
      enabled = !enabled;
      $('sound').setAttribute('aria-pressed', String(enabled));
      label($('sound'), enabled ? '关闭自然声' : '开启自然声');
      update();
    } catch {
      $('status').textContent = '当前浏览器无法播放自然声';
    }
  };
  return { update };
})();

const names = ['春', '夏', '秋', '冬'];
const lines = ['枝头一点青', '绿荫满小径', '一鸟过晴空', '雪中留几叶'];
const descriptions = [
  '树梢新绿，远山浮在薄雾里',
  '一树绿荫，双球路灯隐在枝叶下',
  '一只鸟从金黄色的树梢掠过',
  '雪落在枝头，树上还留着几片黄叶',
];
const keys = Array.from($('seasons').querySelectorAll('button'));
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const viewer = $('viewer');
// Seconds. Give each fully painted season a still interval as well as a long dissolve.
const starts = [0, 13, 23, 33];
const photoHold = 2.4,
  entrance = 4.9,
  springReady = photoHold + entrance;
const change = 4.4,
  manualChange = 2,
  finish = 43.5;
function seasonAt(t) {
  return t >= starts[3] ? 3 : t >= starts[2] ? 2 : t >= starts[1] ? 1 : 0;
}
let time = reduce.matches ? springReady : 0,
  active = 0,
  playing = !reduce.matches,
  ended = false,
  ready = false;
let last = 0,
  tick = 0,
  hand = null,
  drawn = '',
  handle = 0,
  photoAt = 0,
  skyTime = 0;
const loaded = images.map(() => [false, false]);
function label(button, t) {
  button.title = t;
  button.setAttribute('aria-label', t);
}
function current(i) {
  if (i !== active) {
    active = i;
    $('scenery').setAttribute('aria-label', names[i] + '，' + descriptions[i]);
    ambience.update(i);
  }
  keys.forEach((button, j) => button.setAttribute('aria-pressed', String(j === i)));
}
function sync() {
  work.classList.toggle('still', !playing);
  label($('toggle'), playing ? '暂停' : '继续播放');
  work.classList.toggle('ended', ended);
  $('ending').hidden = !ended;
  $('inscription').setAttribute('aria-hidden', String(ended));
  $('photos').inert = $('transport').inert = ended;
}
function redraw() {
  if (!ready || ended) return;
  const target = seasonAt(time);
  let base = target,
    from = null,
    p = 1;
  if (hand) {
    from = 'snapshot';
    p = hand.p;
  } else if (time < springReady && !reduce.matches) {
    if (time < photoHold) base = -1;
    else {
      from = -1;
      p = (time - photoHold) / entrance;
    }
  } else if (target && time < starts[target] + change && !reduce.matches) {
    from = target - 1;
    p = (time - starts[target]) / change;
  }
  if (!loaded[Math.max(0, base)][0]) return;
  const token = [base, from, p].join('/');
  if (drawn !== token) {
    paint(base, from, p);
    drawn = token;
  }
  const incoming = smooth((p - 0.1) / 0.8);
  const previous = hand ? hand.previous : from;
  const between = previous !== null && previous >= 0 && previous !== target;
  const caption = between && p < 0.5 ? previous : target;
  const line = $('line');
  if (line.textContent !== lines[caption]) line.textContent = lines[caption];
  // Tie both sides of the fade to the playback clock so a pause freezes the ink too.
  line.style.opacity = between ? smooth(Math.abs(p - 0.5) / 0.32) : 1;
  if (!hand && active !== caption) current(caption);
  $('elapsed').style.strokeDashoffset = 100 - (100 * time) / finish;
  sky.clearRect(0, 0, size.w, size.h);
  if (reduce.matches || base < 0) return;
  const fadeOut = smooth((finish - time) / 1.55);
  if (between) {
    const age = hand ? hand.age + p * manualChange : time - starts[previous];
    atmosphere(previous, skyTime, age, 1 - incoming);
  }
  const age = time - starts[target] - (hand ? (1 - p) * manualChange : 0);
  atmosphere(target, skyTime, age, incoming * fadeOut);
}
function advance(ts) {
  handle = 0;
  if (!ready || ended || document.hidden || viewer.open) return;
  if (ts - tick < 30 && last) {
    handle = requestAnimationFrame(advance);
    return;
  }
  tick = ts;
  const dt = last ? Math.min(0.25, (ts - last) / 1000) : 0;
  last = ts;
  if (hand && !hand.paused) {
    hand.p = clamp(hand.p + dt / manualChange);
    if (hand.p >= 1) hand = null;
    skyTime += dt;
  } else if (playing) {
    const next = time + dt;
    const i = seasonAt(next);
    if (loaded[i][0]) {
      time = next;
      skyTime += dt;
    }
    if (time >= finish) {
      time = finish;
      redraw();
      playing = false;
      ended = true;
      const focus = document.activeElement.closest('#transport');
      sync();
      $('status').textContent = '派出所门口一棵树的春夏秋冬';
      if (focus) $('again').focus({ preventScroll: true });
      return;
    }
  }
  redraw();
  if (playing || (hand && !hand.paused)) handle = requestAnimationFrame(advance);
}
function refresh() {
  cancelAnimationFrame(handle);
  last = 0;
  redraw();
  if (ready && !viewer.open && !ended && (playing || (hand && !hand.paused)) && !document.hidden)
    handle = requestAnimationFrame(advance);
}
function replay() {
  if (!ready) return;
  ended = false;
  hand = null;
  time = reduce.matches ? springReady : 0;
  skyTime = 0;
  playing = true;
  current(0);
  sync();
  refresh();
}
function select(i) {
  i = (i + 4) % 4;
  if (!ready || !loaded[i][0]) return;
  const previous = time < photoHold ? -1 : lines.indexOf($('line').textContent);
  const animate =
    !reduce.matches && !ended && (i !== active || time < springReady || hand || time < starts[i] + change);
  if (animate) saveView();
  hand = animate ? { p: 0, previous, age: time - (starts[previous] || 0), paused: false } : null;
  ended = false;
  time = i === 0 ? springReady : starts[i] + change;
  current(i);
  sync();
  drawn = '';
  refresh();
}
function toggle() {
  if (ended) {
    replay();
    return;
  }
  if (!ready) return;
  playing = !playing;
  if (hand) hand.paused = !playing;
  sync();
  refresh();
}
function showPhoto(i) {
  photoAt = (i + 4) % 4;
  $('large').src = images[photoAt][1].src;
  $('large').alt = names[photoAt] + '天的原照，派出所门口的树';
  Array.from($('picks').children).forEach((b, j) => b.setAttribute('aria-pressed', String(j === photoAt)));
  if (!viewer.open) viewer.showModal();
  cancelAnimationFrame(handle);
  last = 0;
}
function listenGestures(target, fn) {
  let start = null;
  target.addEventListener(
    'touchstart',
    (e) => {
      start = e.touches.length === 1 && !e.target.closest('button') ? e.touches[0] : null;
    },
    { passive: true },
  );
  target.addEventListener('touchcancel', () => {
    start = null;
  });
  target.addEventListener(
    'touchend',
    (e) => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.clientX;
      const dy = e.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.55) fn(dx < 0 ? 1 : -1);
    },
    { passive: true },
  );
}
keys.forEach((b, i) => {
  b.onclick = () => select(i);
  const pick = document.createElement('button');
  pick.textContent = names[i];
  pick.onclick = () => showPhoto(i);
  pick.setAttribute('aria-label', names[i] + '天原照');
  $('picks').append(pick);
  const print = document.createElement('button'),
    caption = document.createElement('span');
  caption.textContent = names[i];
  print.style.setProperty('--i', i);
  print.setAttribute('aria-label', '放大' + names[i] + '天原照');
  print.append(images[i][1], caption);
  print.onclick = () => showPhoto(i);
  $('prints').append(print);
});
$('again').onclick = $('replay').onclick = replay;
$('toggle').onclick = toggle;
$('photos').onclick = () => showPhoto(active);
$('dismiss').onclick = () => viewer.close();
$('prev').onclick = () => showPhoto(photoAt - 1);
$('next').onclick = () => showPhoto(photoAt + 1);
viewer.addEventListener('close', refresh);
viewer.onclick = (e) => {
  if (e.target.classList.contains('lightbox')) viewer.close();
};
listenGestures(viewer, (dir) => showPhoto(photoAt + dir));
listenGestures(work, (dir) => {
  if (!ended) select(active + dir);
});
document.addEventListener('keydown', (e) => {
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
  if (dir) {
    if (viewer.open) showPhoto(photoAt + dir);
    else if (!ended) select(active + dir);
    e.preventDefault();
  } else if (e.code === 'Space' && !viewer.open && !e.target.closest('button')) {
    e.preventDefault();
    toggle();
  }
});
document.addEventListener('visibilitychange', () => {
  ambience.update();
  refresh();
});
reduce.addEventListener('change', () => {
  if (reduce.matches && !ended) {
    playing = false;
    select(active);
  } else refresh();
});
function resize() {
  if (!work.clientWidth || !work.clientHeight) return;
  layout();
  hand = null;
  drawn = '';
  refresh();
}
new ResizeObserver(() => {
  if (size.w !== work.clientWidth || size.h !== work.clientHeight) resize();
}).observe(work);
async function waitForImage(image) {
  const url = image.src;
  const attempts = /^https?:/.test(url) ? 3 : 1;
  for (let i = 0; i < attempts; i++) {
    if (i) {
      await new Promise((done) => setTimeout(done, i * 900));
      image.src = url + '?retry=' + i;
    }
    if (!image.complete) {
      await new Promise((done) => {
        image.onload = image.onerror = () => {
          image.onload = image.onerror = null;
          done();
        };
      });
    }
    if (image.naturalWidth) return;
  }
  throw new Error('图片未能加载');
}
$('retry').onclick = () => location.reload();
paper();
layout();
sync();
const tasks = images.map((pair, i) =>
  pair.map((image, j) =>
    waitForImage(image)
      .then(() => {
        loaded[i][j] = true;
        if (i > 0 && j === 0) keys[i].disabled = false;
      })
      .catch(() => {
        $('retry').hidden = false;
      }),
  ),
);
keys.slice(1).forEach((k) => (k.disabled = true));
Promise.all([...tasks[0], waitForImage(silk)])
  .then(() => {
    if (loaded[0].every(Boolean)) {
      ready = true;
      work.classList.add('ready');
      refresh();
    }
  })
  .catch(() => {
    $('retry').hidden = false;
  });

})();