// Hiệu ứng toàn màn hình: mưa máu, pháo giấy, tia sáng, rung màn hình, chớp sáng.
let cv, ctx, flashEl, appEl, parts = [], running = false, last = 0;
const PX = 4;

export function initFx(canvas, flash, app) {
  cv = canvas; ctx = cv.getContext('2d'); flashEl = flash; appEl = app;
  const size = () => { cv.width = innerWidth; cv.height = innerHeight; };
  size(); addEventListener('resize', size);
}

function reduced() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }

function start() {
  if (running) return;
  running = true; last = performance.now();
  requestAnimationFrame(loop);
}

function loop(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000); last = ts;
  ctx.clearRect(0, 0, cv.width, cv.height);
  parts = parts.filter(p => p.life > 0 && p.y < cv.height + 20);
  for (const p of parts) {
    p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    ctx.globalAlpha = Math.min(1, p.life * 2);
    ctx.fillStyle = p.c;
    ctx.fillRect(Math.round(p.x / PX) * PX, Math.round(p.y / PX) * PX, p.s, p.s);
  }
  ctx.globalAlpha = 1;
  if (parts.length) requestAnimationFrame(loop); else { running = false; ctx.clearRect(0, 0, cv.width, cv.height); }
}

function add(p) { parts.push(p); }

export function bloodRain() {
  if (reduced()) return;
  const cols = ['#a3202c', '#c8283a', '#7a1420', '#e04558'];
  for (let i = 0; i < 110; i++) {
    add({ x: Math.random() * cv.width, y: -Math.random() * 200, vx: (Math.random() - 0.5) * 30, vy: 120 + Math.random() * 260, g: 900, life: 2.4, s: PX * (Math.random() < 0.3 ? 2 : 1), c: cols[i % cols.length] });
  }
  start();
}

export function confetti(colors) {
  if (reduced()) return;
  for (let i = 0; i < 200; i++) {
    const fromSide = i % 4 === 0;
    add({
      x: fromSide ? (i % 8 === 0 ? 0 : cv.width) : Math.random() * cv.width, y: fromSide ? cv.height * 0.6 : -20 - Math.random() * 200,
      vx: fromSide ? (i % 8 === 0 ? 1 : -1) * (200 + Math.random() * 400) : (Math.random() - 0.5) * 120,
      vy: fromSide ? -300 - Math.random() * 400 : 40 + Math.random() * 120, g: 260, life: 5 + Math.random() * 2.5,
      s: PX * (Math.random() < 0.3 ? 2 : 1), c: colors[i % colors.length],
    });
  }
  start();
}

export function sparkle() {
  if (reduced()) return;
  const cols = ['#fff2c0', '#ffd24a', '#ffffff', '#9fe8ff'];
  for (let i = 0; i < 60; i++) {
    add({ x: cv.width / 2 + (Math.random() - 0.5) * 360, y: cv.height * 0.5 + (Math.random() - 0.5) * 120, vx: (Math.random() - 0.5) * 80, vy: -40 - Math.random() * 140, g: 30, life: 1.4 + Math.random(), s: PX, c: cols[i % cols.length] });
  }
  start();
}

export function shake() {
  if (reduced() || !appEl) return;
  appEl.classList.remove('shake'); void appEl.offsetWidth; appEl.classList.add('shake');
  setTimeout(() => appEl.classList.remove('shake'), 560);
}

export function flash(kind = '') {
  if (reduced() || !flashEl) return;
  flashEl.className = kind === 'red' ? 'red' : '';
  void flashEl.offsetWidth;
  flashEl.classList.add('go');
}
