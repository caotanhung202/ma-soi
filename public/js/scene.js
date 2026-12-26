// Cảnh nền pixel động: trời đêm, trăng máu, lâu đài, rừng thông, làng mạc, sương mù, dơi, mưa, sấm sét.
// Vẽ ở độ phân giải thấp 320x180 rồi phóng to bằng CSS (image-rendering: pixelated).

const W = 320, H = 180, PAD = 16;

const MOODS = {
  lobby:   { top: '#0a0820', bot: '#2b1a52', moon: '#e6e0ff', moonOn: 1, sun: 0, far: '#1a1238', mid: '#100a28', town: '#0b0720', near: '#05030c', fog: '#3a2a70', cloud: '#2a2058', stars: 1, win: 0.85, bats: 1, rain: 0 },
  night:   { top: '#04040f', bot: '#14123a', moon: '#dfe6ff', moonOn: 1, sun: 0, far: '#0d0b26', mid: '#080618', town: '#06040f', near: '#030208', fog: '#242058', cloud: '#1c1a48', stars: 1, win: 0.55, bats: 1, rain: 0 },
  day:     { top: '#3a3448', bot: '#c08a60', moon: '#e6e0ff', moonOn: 0, sun: 1, far: '#4a3a4a', mid: '#2e2434', town: '#1f1824', near: '#120d16', fog: '#c2a090', cloud: '#8a7480', stars: 0, win: 0.18, bats: 0, rain: 0 },
  dawn:    { top: '#2a2040', bot: '#d8785a', moon: '#e6e0ff', moonOn: 0, sun: 1, far: '#3e2c46', mid: '#2a1e34', town: '#1c1424', near: '#100a14', fog: '#d89a80', cloud: '#a8606a', stars: 0.2, win: 0.35, bats: 0, rain: 0 },
  vote:    { top: '#1c0408', bot: '#7a1a1c', moon: '#e02a2a', moonOn: 1, sun: 0, far: '#2a0c14', mid: '#1c0810', town: '#12060c', near: '#080206', fog: '#6a1a22', cloud: '#521418', stars: 0.4, win: 0.7, bats: 1, rain: 0 },
  village: { top: '#3a2c6e', bot: '#f2a860', moon: '#fff2c0', moonOn: 0, sun: 1, far: '#5a4468', mid: '#3c2c50', town: '#2a1e3c', near: '#16101e', fog: '#f4c898', cloud: '#e69a74', stars: 0, win: 0.3, bats: 0, rain: 0 },
  wolf:    { top: '#14020a', bot: '#5c0a18', moon: '#ff3030', moonOn: 1, sun: 0, far: '#240812', mid: '#18040c', town: '#10030a', near: '#060104', fog: '#6a0e20', cloud: '#40101c', stars: 0.3, win: 0.2, bats: 1, rain: 0 },
};

function rngf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rand = rngf(1313);

const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const toHex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const lerp = (a, b, t) => a + (b - a) * t;

let cv, ctx, cur, tgt, mood = 'lobby', rainOn = false, rainAmt = 0;
let layers = {}, windows = [], stars = [], clouds = [], bats = [], embers = [], flies = [], drops = [];
let flashT = 0, bolt = null, mx = 0, my = 0, smx = 0, howlT = 0;
let tmp, tctx;

// ------------------------------------------------------------ dựng các lớp bóng đen (một lần)
function mask(drawFn) {
  const c = document.createElement('canvas');
  c.width = W + PAD * 2; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#000';
  drawFn(x);
  return c;
}
const R = (x, a, b, w, h) => x.fillRect(a, b, w, h);

function tri(x, cx, top, base, halfW) {
  for (let y = top; y <= base; y++) {
    const w = Math.round(((y - top) / (base - top)) * halfW);
    x.fillRect(cx - w, y, w * 2 + 1, 1);
  }
}

function buildLayers() {
  layers.far = mask(x => {
    for (let i = 0; i < W + PAD * 2; i++) {
      const h = 112 + 20 * Math.sin(i * 0.027 + 1) + 11 * Math.sin(i * 0.083 + 2) + 5 * Math.sin(i * 0.21);
      R(x, i, Math.round(h), 1, H);
    }
  });

  windows = [];
  let curPar = 6;
  const win = (a, b, w = 2, h = 3) => windows.push({ x: a, y: b, w, h, par: curPar, ph: rand() * 9, sp: 2 + rand() * 3 });

  layers.mid = mask(x => {
    const o = PAD;
    // đồi
    for (let i = 0; i < W + PAD * 2; i++) {
      const hill = 128 - 36 * Math.exp(-Math.pow((i - o - 96) / 52, 2)) + 5 * Math.sin(i * 0.05);
      R(x, i, Math.round(hill), 1, H);
    }
    // lâu đài
    R(x, o + 66, 80, 62, 40);                   // thân
    for (let k = 0; k < 8; k++) R(x, o + 66 + k * 8, 76, 5, 4);   // lô cốt
    R(x, o + 56, 62, 14, 66);                   // tháp trái
    tri(x, o + 63, 50, 62, 10);
    R(x, o + 120, 66, 14, 62);                  // tháp phải
    tri(x, o + 127, 54, 66, 10);
    R(x, o + 88, 46, 18, 82);                   // tháp giữa
    tri(x, o + 97, 24, 46, 14);
    R(x, o + 97, 14, 1, 12);                    // cột cờ
    R(x, o + 98, 14, 7, 4);                     // cờ
    for (let k = 0; k < 3; k++) R(x, o + 88 + k * 7, 43, 4, 3);
    // cổng + cầu
    x.globalCompositeOperation = 'source-over';
    win(o + 95, 56, 2, 4); win(o + 95, 70, 2, 4); win(o + 60, 76, 2, 4); win(o + 124, 80, 2, 4);
    win(o + 72, 96, 2, 3); win(o + 84, 96, 2, 3); win(o + 108, 96, 2, 3); win(o + 100, 90, 2, 3);
    // rừng thông
    const r = rngf(77);
    for (let px = -4; px < W + PAD * 2; px += 6 + Math.floor(r() * 7)) {
      if (px > o + 40 && px < o + 150) continue;
      const base = 130 + Math.floor(r() * 6), hgt = 18 + Math.floor(r() * 26);
      for (let k = 0; k < 3; k++) tri(x, px, base - hgt + k * Math.floor(hgt / 3.4), base - hgt * 0.4 + k * Math.floor(hgt / 3.4), 3 + Math.floor((hgt / 8) * (0.5 + k * 0.45)));
      R(x, px, base - 3, 1, 8);
    }
    R(x, 0, 128, W + PAD * 2, H);
  });

  layers.town = mask(x => {
    curPar = 9;
    const r = rngf(404);
    let px = 150 + PAD;
    while (px < W + PAD * 2 - 12) {
      const w = 16 + Math.floor(r() * 12), h = 14 + Math.floor(r() * 12), base = 148;
      R(x, px, base - h, w, h + 30);
      // mái
      for (let k = 0; k < 7; k++) R(x, px - 2 + k, base - h - 7 + k, w + 4 - k * 2, 1);
      R(x, px + w - 6, base - h - 11, 3, 6);                     // ống khói
      win(px + 4, base - h + 5, 3, 3);
      if (w > 20) win(px + w - 8, base - h + 5, 3, 3);
      px += w + 5 + Math.floor(r() * 9);
    }
    // nhà thờ nhỏ phía xa trái
    R(x, 4 + PAD, 128, 20, 26); tri(x, 14 + PAD, 112, 128, 12); R(x, 13 + PAD, 100, 2, 14); R(x, 11 + PAD, 103, 6, 2);
    win(10 + PAD, 134, 2, 5);
    R(x, 0, 148, W + PAD * 2, H);
  });

  layers.near = mask(x => {
    const o = PAD;
    for (let i = 0; i < W + PAD * 2; i++) {
      const top = 162 + 3 * Math.sin(i * 0.07) + 2 * Math.sin(i * 0.31);
      R(x, i, Math.round(top), 1, H);
    }
    // cây chết bên trái
    R(x, o + 18, 100, 4, 66); R(x, o + 16, 130, 8, 36);
    const br = [[22, 112, 14, -10], [22, 102, 18, -16], [18, 118, -12, -8], [18, 106, -16, -14], [21, 92, 6, -14], [19, 96, -6, -12], [22, 124, 20, -6]];
    br.forEach(([bx, by, dx, dy]) => {
      const n = Math.max(Math.abs(dx), Math.abs(dy));
      for (let k = 0; k <= n; k++) R(x, o + bx + Math.round(dx * k / n), by + Math.round(dy * k / n), 2, 2);
    });
    // bia mộ
    [[56, 154], [74, 158], [248, 156], [270, 152], [292, 158]].forEach(([gx, gy]) => {
      R(x, o + gx, gy, 8, 12); R(x, o + gx + 1, gy - 2, 6, 2); R(x, o + gx + 2, gy - 3, 4, 1);
    });
    R(x, o + 90, 150, 2, 20); R(x, o + 86, 154, 10, 2);   // cây thánh giá
    // hàng rào
    for (let i = 0; i < 9; i++) { R(x, o + 200 + i * 5, 150, 2, 14); R(x, o + 200 + i * 5, 148, 1, 2); }
    R(x, o + 200, 154, 44, 1);
    // cây chết bên phải
    R(x, o + 305, 112, 3, 54); R(x, o + 296, 124, 12, 2); R(x, o + 292, 116, 2, 10); R(x, o + 310, 120, 8, 2); R(x, o + 316, 112, 2, 9);
  });
}

function initParticles() {
  stars = Array.from({ length: 110 }, () => ({ x: Math.floor(rand() * W), y: Math.floor(rand() * 100), ph: rand() * 6, sp: 0.8 + rand() * 2.5, big: rand() < 0.1 }));
  clouds = Array.from({ length: 6 }, (_, i) => ({ x: rand() * (W + 120) - 60, y: 18 + rand() * 62, w: 40 + rand() * 60, h: 4 + rand() * 5, sp: 2 + rand() * 4 + i }));
  bats = Array.from({ length: 5 }, () => resetBat({}, true));
  embers = Array.from({ length: 36 }, () => ({ x: rand() * W, y: rand() * H, vy: 4 + rand() * 9, ph: rand() * 6, t: rand() }));
  flies = Array.from({ length: 16 }, () => ({ x: rand() * W, y: 120 + rand() * 40, ph: rand() * 9, r: 4 + rand() * 10 }));
  drops = Array.from({ length: 150 }, () => ({ x: rand() * (W + 40), y: rand() * H, v: 120 + rand() * 80 }));
}
function resetBat(b, init) {
  const dir = rand() < 0.5 ? 1 : -1;
  b.dir = dir; b.x = init ? rand() * W : (dir > 0 ? -10 : W + 10);
  b.y = 20 + rand() * 80; b.sp = 16 + rand() * 22; b.ph = rand() * 6; b.amp = 3 + rand() * 8;
  return b;
}

// ------------------------------------------------------------ vẽ
function circle(cx, cy, r, fill, alpha = 1) {
  ctx.fillStyle = fill; ctx.globalAlpha = alpha;
  for (let dy = -r; dy <= r; dy++) {
    const dx = Math.floor(Math.sqrt(r * r - dy * dy + 0.5));
    ctx.fillRect(cx - dx, cy + dy, dx * 2 + 1, 1);
  }
  ctx.globalAlpha = 1;
}

function blendMood(dt) {
  const k = Math.min(1, dt * 1.6);
  for (const key of Object.keys(tgt)) {
    if (Array.isArray(tgt[key])) cur[key] =cur[key].map((v, i) => lerp(v, tgt[key][i], k));
    else cur[key] = lerp(cur[key], tgt[key], k);
  }
}
function setTarget(name) {
  const m = MOODS[name] || MOODS.lobby;
  tgt = {};
  for (const [k, v] of Object.entries(m)) tgt[k] = (typeof v === 'string') ? hex(v) : v;
}
function initCur(name) {
  setTarget(name);
  cur = {};
  for (const [k, v] of Object.entries(tgt)) cur[k] = Array.isArray(v) ? v.slice() : v;
}
const css = c => toHex(c);

function drawSky(t) {
  const hor = 140, N = 26;
  const top = cur.top, bot = cur.bot;
  for (let b = 0; b < N; b++) {
    const y0 = Math.floor(b * hor / N), y1 = Math.floor((b + 1) * hor / N);
    const f = b / (N - 1);
    const col = top.map((v, i) => lerp(v, bot[i], f * f * 0.6 + f * 0.4));
    ctx.fillStyle = css(col);
    ctx.fillRect(0, y0, W, y1 - y0);
    if (b < N - 1) {
      const nxt = top.map((v, i) => lerp(v, bot[i], ((b + 1) / (N - 1)) ** 2 * 0.6 + ((b + 1) / (N - 1)) * 0.4));
      ctx.fillStyle = css(nxt);
      for (let x = (y1 & 1); x < W; x += 2) ctx.fillRect(x, y1 - 1, 1, 1);
    }
  }
  ctx.fillStyle = css(bot); ctx.fillRect(0, hor, W, H - hor);
}

function drawStars(t) {
  if (cur.stars < 0.02) return;
  ctx.fillStyle = '#fff';
  for (const s of stars) {
    const a = cur.stars * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph)));
    ctx.globalAlpha = Math.max(0, a);
    ctx.fillRect(s.x, s.y, 1, 1);
    if (s.big && a > 0.6) { ctx.fillRect(s.x - 1, s.y, 3, 1); ctx.fillRect(s.x, s.y - 1, 1, 3); }
  }
  ctx.globalAlpha = 1;
}

function drawMoon(t) {
  const on = cur.moonOn;
  if (on > 0.02) {
    const cx = 246 + Math.round(smx * -2), cy = 46 + Math.round(Math.sin(t * 0.25) * 1.5), r = 17 + (howlT > 0 ? 1 : 0);
    const col = css(cur.moon);
    for (let g = 5; g >= 1; g--) circle(cx, cy, r + g * 4, col, 0.035 * on * (1 + howlT * 1.5));
    circle(cx, cy, r, col, on);
    // miệng hố
    ctx.fillStyle = css(cur.moon.map(v => v * 0.82)); ctx.globalAlpha = on;
    [[-6, -5, 4], [4, -2, 5], [-3, 6, 3], [7, 7, 2], [-10, 1, 2]].forEach(([dx, dy, rr]) => {
      for (let j = -rr; j <= rr; j++) { const w = Math.floor(Math.sqrt(rr * rr - j * j + 0.5)); ctx.fillRect(cx + dx - w, cy + dy + j, w * 2 + 1, 1); }
    });
    ctx.globalAlpha = 1;
  }
  if (cur.sun > 0.02) {
    const cx = 84 + Math.round(smx * -2), cy = 100, r = 15;
    const col = css(cur.moon.map((v, i) => i === 2 ? v * 0.6 : v));
    const c2 = mood === 'village' ? '#ffe9a0' : '#e8c890';
    for (let g = 6; g >= 1; g--) circle(cx, cy, r + g * 5, c2, 0.045 * cur.sun);
    circle(cx, cy, r, c2, cur.sun * 0.9);
  }
}

function drawClouds(t, dt) {
  const col = css(cur.cloud);
  ctx.fillStyle = col;
  for (const c of clouds) {
    c.x += c.sp * dt; if (c.x - c.w > W) c.x = -c.w - 10;
    const rows = Math.round(c.h);
    for (let j = 0; j < rows; j++) {
      const k = j / rows, wj = c.w * (0.55 + 0.45 * Math.sin(Math.PI * (j + 0.5) / rows));
      ctx.globalAlpha = 0.5 + 0.22 * Math.sin(t * 0.3 + c.y);
      ctx.fillRect(Math.round(c.x + (c.w - wj) / 2), Math.round(c.y + j), Math.round(wj), 1);
    }
  }
  ctx.globalAlpha = 1;
}

function tint(layer, color, ox) {
  tctx.clearRect(0, 0, W + PAD * 2, H);
  tctx.globalCompositeOperation = 'source-over';
  tctx.drawImage(layer, 0, 0);
  tctx.globalCompositeOperation = 'source-in';
  tctx.fillStyle = css(color);
  tctx.fillRect(0, 0, W + PAD * 2, H);
  ctx.drawImage(tmp, Math.round(-PAD + ox), 0);
}

function drawFog(t, y, a, sp) {
  ctx.fillStyle = css(cur.fog);
  for (let row = 0; row < 8; row++) {
    ctx.globalAlpha = a * (1 - row / 9);
    const yy = y + row * 2;
    for (let x = 0; x < W; x += 4) {
      const wob = Math.sin(x * 0.04 + t * sp + row) * 0.5 + 0.5;
      if (wob > 0.35) ctx.fillRect(x, yy, 4, 2);
    }
  }
  ctx.globalAlpha = 1;
}

function drawWindows(t, par) {
  if (cur.win < 0.03) return;
  for (const w of windows) {
    if (w.par !== par) continue;
    const fl = 0.65 + 0.35 * Math.sin(t * w.sp + w.ph) * Math.sin(t * 1.7 + w.ph * 2);
    const a = cur.win * Math.max(0.25, fl);
    const x = w.x - PAD + Math.round(smx * par);
    ctx.fillStyle = '#ffc860'; ctx.globalAlpha = a;
    ctx.fillRect(x, w.y, w.w, w.h);
    ctx.globalAlpha = a * 0.18;
    ctx.fillRect(x - 1, w.y - 1, w.w + 2, w.h + 2);
  }
  ctx.globalAlpha = 1;
}

function drawBats(t, dt) {
  if (cur.bats < 0.05) return;
  ctx.fillStyle = '#05030a'; ctx.globalAlpha = Math.min(1, cur.bats);
  for (const b of bats) {
    b.x += b.dir * b.sp * dt;
    if ((b.dir > 0 && b.x > W + 12) || (b.dir < 0 && b.x < -12)) resetBat(b);
    const y = b.y + Math.sin(t * 2 + b.ph) * b.amp;
    const flap = Math.sin(t * 14 + b.ph) > 0;
    const x = Math.round(b.x), yy = Math.round(y);
    ctx.fillRect(x, yy, 3, 2);
    ctx.fillRect(x + 1, yy - 1, 1, 1);
    if (flap) { ctx.fillRect(x - 3, yy - 1, 3, 1); ctx.fillRect(x + 3, yy - 1, 3, 1); ctx.fillRect(x - 4, yy, 1, 1); ctx.fillRect(x + 6, yy, 1, 1); }
    else { ctx.fillRect(x - 3, yy + 1, 3, 1); ctx.fillRect(x + 3, yy + 1, 3, 1); ctx.fillRect(x - 4, yy + 2, 1, 1); ctx.fillRect(x + 6, yy + 2, 1, 1); }
  }
  ctx.globalAlpha = 1;
}

function drawParticles(t, dt) {
  // đom đóm (đêm) / tàn lửa
  const night = cur.stars > 0.3;
  for (const f of flies) {
    const x = f.x + Math.sin(t * 0.6 + f.ph) * f.r, y = f.y + Math.cos(t * 0.5 + f.ph * 1.3) * f.r * 0.6;
    const a = (0.4 + 0.6 * Math.max(0, Math.sin(t * 2 + f.ph))) * (night ? 1 : 0.15);
    ctx.fillStyle = '#d6ff7a'; ctx.globalAlpha = a * 0.9; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    ctx.globalAlpha = a * 0.25; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
  }
  for (const e of embers) {
    e.y -= e.vy * dt; e.t += dt;
    if (e.y < -4) { e.y = H + 4; e.x = rand() * W; }
    const x = Math.round(e.x + Math.sin(t * 0.9 + e.ph) * 6);
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 5 + e.ph);
    ctx.fillStyle = e.ph > 3 ? '#ffb040' : '#ff6a30';
    ctx.fillRect(x, Math.round(e.y), 1, 1);
  }
  ctx.globalAlpha = 1;
}

function drawRain(t, dt) {
  rainAmt = lerp(rainAmt, rainOn ? 1 : 0, Math.min(1, dt * 1.5));
  if (rainAmt < 0.03) return;
  ctx.fillStyle = '#a8b4ff'; ctx.globalAlpha = 0.32 * rainAmt;
  const n = Math.floor(drops.length * rainAmt);
  for (let i = 0; i < n; i++) {
    const d = drops[i];
    d.y += d.v * dt; d.x -= d.v * 0.25 * dt;
    if (d.y > H) { d.y = -4; d.x = rand() * (W + 40); }
    ctx.fillRect(Math.round(d.x), Math.round(d.y), 1, 3);
  }
  ctx.globalAlpha = 1;
}

function drawLightning(dt) {
  if (flashT <= 0) return;
  if (bolt) {
    ctx.fillStyle = '#f4f0ff'; ctx.globalAlpha = Math.min(1, flashT * 2.2);
    for (const [x, y] of bolt) ctx.fillRect(x, y, 2, 1);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#cfd4ff'; ctx.globalAlpha = Math.min(0.55, flashT * 0.7);
  ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  flashT -= dt * 2.2;
  if (flashT <= 0) { flashT = 0; bolt = null; }
}

let last = 0, running = false, acc = 0;
function frame(ts) {
  if (!running) return;
  requestAnimationFrame(frame);
  if (document.hidden) { last = ts; return; }
  const dtRaw = Math.min(0.1, (ts - last) / 1000 || 0.016);
  last = ts;
  acc += dtRaw;
  if (acc < 1 / 30) return;     // 30 khung hình/giây là đủ cho pixel art
  const dt = acc; acc = 0;
  const t = ts / 1000;
  smx = lerp(smx, mx, Math.min(1, dt * 3));
  if (howlT > 0) howlT = Math.max(0, howlT - dt * 0.7);
  blendMood(dt);
  drawSky(t);
  drawStars(t);
  drawMoon(t);
  drawClouds(t, dt);
  drawBats(t, dt);
  tint(layers.far, cur.far, smx * 3);
  drawFog(t, 112, 0.28, 0.35);
  tint(layers.mid, cur.mid, smx * 6);
  drawWindows(t, 6);
  tint(layers.town, cur.town, smx * 9);
  drawWindows(t, 9);
  drawFog(t, 138, 0.34, 0.55);
  tint(layers.near, cur.near, smx * 14);
  drawParticles(t, dt);
  drawRain(t, dt);
  drawLightning(dt);
}

// ------------------------------------------------------------ API
export function startScene(canvas) {
  cv = canvas; cv.width = W; cv.height = H;
  ctx = cv.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;
  tmp = document.createElement('canvas'); tmp.width = W + PAD * 2; tmp.height = H;
  tctx = tmp.getContext('2d');
  buildLayers(); initParticles(); initCur('lobby');
  addEventListener('pointermove', e => { mx = (e.clientX / innerWidth - 0.5) * 2; my = (e.clientY / innerHeight - 0.5) * 2; });
  running = true; requestAnimationFrame(frame);
}
export function setMood(name) { if (name !== mood && MOODS[name]) { mood = name; setTarget(name); } }
export function setRain(on) { rainOn = !!on; }
export function lightning(withBolt = true) {
  flashT = 1;
  if (withBolt) {
    let x = 40 + Math.floor(rand() * (W - 80)), y = 0; bolt = [];
    while (y < 128) { bolt.push([x, y]); y += 1; x += Math.floor(rand() * 5) - 2; if (rand() < 0.04) x += rand() < 0.5 ? -4 : 4; }
  }
}
export function howl() { howlT = 1; }
