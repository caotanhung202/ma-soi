// Âm thanh tổng hợp bằng WebAudio: gió, nhạc nền chiptune u ám, tiếng hú, chuông nhà thờ, tiếng chết...
// Không cần tệp âm thanh nào.

let ac = null, master, sfxBus, musBus, windGain, noiseBuf;
let muted = false, vol = 0.7;
let mood = 'lobby', nextT = 0, step = 0, timer = null;

try { muted = localStorage.getItem('ms_muted') === '1'; } catch (e) {}

const midi = n => 440 * Math.pow(2, (n - 69) / 12);

export function unlock() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain(); master.gain.value = muted ? 0 : vol; master.connect(ac.destination);
  const comp = ac.createDynamicsCompressor(); comp.connect(master);
  sfxBus = ac.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(comp);
  musBus = ac.createGain(); musBus.gain.value = 0.32; musBus.connect(comp);
  // tiếng ồn trắng
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  buildWind();
  buildDrone();
  nextT = ac.currentTime + 0.2;
  timer = setInterval(scheduler, 100);
}

function buildWind() {
  const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.7;
  windGain = ac.createGain(); windGain.gain.value = 0.05;
  const lfo = ac.createOscillator(); lfo.frequency.value = 0.11;
  const lg = ac.createGain(); lg.gain.value = 260;
  lfo.connect(lg); lg.connect(f.frequency); lfo.start();
  const lfo2 = ac.createOscillator(); lfo2.frequency.value = 0.07;
  const lg2 = ac.createGain(); lg2.gain.value = 0.03;
  lfo2.connect(lg2); lg2.connect(windGain.gain); lfo2.start();
  src.connect(f); f.connect(windGain); windGain.connect(musBus); src.start();
}

function buildDrone() {
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
  const g = ac.createGain(); g.gain.value = 0.16;
  [55, 55.4, 82.5].forEach((fr, i) => {
    const o = ac.createOscillator(); o.type = i === 2 ? 'triangle' : 'sawtooth'; o.frequency.value = fr;
    const og = ac.createGain(); og.gain.value = i === 2 ? 0.5 : 1;
    o.connect(og); og.connect(lp); o.start();
  });
  lp.connect(g); g.connect(musBus);
}

// ------------------------------------------------------------ công cụ
function tone(freq, t0, dur, type = 'square', v = 0.1, slideTo = null, dest = sfxBus) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
  return o;
}
function noise(t0, dur, v, freq, type = 'lowpass', dest = sfxBus) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = ac.createGain(); g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t0, Math.random()); s.stop(t0 + dur + 0.05);
}
function bell(freq, t0, v = 0.12, dur = 3) {
  const c = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
  c.frequency.value = freq; m.frequency.value = freq * 3.51; mg.gain.setValueAtTime(freq * 2.2, t0); mg.gain.exponentialRampToValueAtTime(1, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  m.connect(mg); mg.connect(c.frequency); c.connect(g); g.connect(sfxBus);
  c.start(t0); m.start(t0); c.stop(t0 + dur + 0.1); m.stop(t0 + dur + 0.1);
}
function howlSound(t0, base = 330, dur = 2.6) {
  const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
  const vib = ac.createOscillator(), vg = ac.createGain();
  o.type = 'sawtooth'; o2.type = 'triangle';
  [o, o2].forEach((x, i) => {
    x.frequency.setValueAtTime(base * (i ? 2 : 1) * 0.8, t0);
    x.frequency.exponentialRampToValueAtTime(base * (i ? 2 : 1) * 1.7, t0 + dur * 0.35);
    x.frequency.exponentialRampToValueAtTime(base * (i ? 2 : 1) * 1.55, t0 + dur * 0.7);
    x.frequency.exponentialRampToValueAtTime(base * (i ? 2 : 1) * 0.9, t0 + dur);
  });
  vib.frequency.value = 5.5; vg.gain.value = 14; vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
  lp.type = 'lowpass'; lp.frequency.value = 1300; lp.Q.value = 3;
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.5); g.gain.setValueAtTime(0.16, t0 + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(sfxBus);
  [o, o2, vib].forEach(x => { x.start(t0); x.stop(t0 + dur + 0.1); });
}

// ------------------------------------------------------------ hiệu ứng
const SFX = {
  click(t) { tone(660, t, 0.06, 'square', 0.07); },
  select(t) { tone(520, t, 0.05, 'square', 0.06); tone(780, t + 0.05, 0.07, 'square', 0.06); },
  confirm(t) { tone(392, t, 0.08, 'square', 0.08); tone(587, t + 0.08, 0.08, 'square', 0.08); tone(784, t + 0.16, 0.14, 'square', 0.08); },
  error(t) { tone(150, t, 0.18, 'sawtooth', 0.09, 90); },
  msg(t) { tone(880, t, 0.04, 'triangle', 0.05); },
  tick(t) { tone(1200, t, 0.03, 'square', 0.05); },
  flip(t) { noise(t, 0.18, 0.12, 2500, 'highpass'); tone(300, t, 0.25, 'triangle', 0.06, 700); },
  reveal(t) { [57, 60, 64, 69, 72].forEach((n, i) => tone(midi(n), t + i * 0.09, 0.3, 'square', 0.07)); bell(midi(81), t + 0.4, 0.07, 2); },
  howl(t) { howlSound(t); },
  howl2(t) { howlSound(t, 280, 3.2); howlSound(t + 0.7, 380, 2.4); },
  bell(t) { bell(midi(57), t, 0.16, 4); bell(midi(57), t + 1.4, 0.12, 4); bell(midi(52), t + 2.8, 0.1, 4); },
  night(t) { bell(midi(45), t, 0.12, 4); noise(t, 1.5, 0.05, 500); },
  death(t) { noise(t, 0.5, 0.28, 900); tone(110, t, 0.7, 'sine', 0.3, 38); tone(220, t, 0.25, 'sawtooth', 0.08, 60); },
  thud(t) { tone(90, t, 0.25, 'sine', 0.35, 40); noise(t, 0.12, 0.2, 400); },
  shoot(t) { noise(t, 0.2, 0.25, 4000, 'highpass'); tone(900, t, 0.2, 'sawtooth', 0.1, 120); },
  vote(t) { tone(196, t, 0.1, 'square', 0.09); tone(147, t + 0.1, 0.2, 'square', 0.09); },
  gavel(t) { noise(t, 0.08, 0.35, 1800); tone(120, t, 0.2, 'sine', 0.35, 60); },
  heal(t) { [72, 76, 79, 84].forEach((n, i) => tone(midi(n), t + i * 0.07, 0.25, 'triangle', 0.08)); },
  poison(t) { tone(300, t, 0.5, 'sawtooth', 0.07, 80); noise(t, 0.4, 0.1, 1500, 'bandpass'); },
  win(t) { [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(midi(n), t + i * 0.11, 0.35, 'square', 0.08)); bell(midi(72), t + 0.8, 0.12, 3); },
  lose(t) { [69, 66, 62, 57, 50].forEach((n, i) => tone(midi(n), t + i * 0.2, 0.5, 'sawtooth', 0.08)); howlSound(t + 0.8, 260, 3); },
  love(t) { [76, 79, 83, 88].forEach((n, i) => tone(midi(n), t + i * 0.12, 0.4, 'triangle', 0.09)); },
  thunder(t) { noise(t, 2.2, 0.32, 380); noise(t + 0.15, 1.4, 0.22, 200); },
  heartbeat(t) { tone(60, t, 0.12, 'sine', 0.4, 40); tone(60, t + 0.2, 0.14, 'sine', 0.32, 40); },
};

export function sfx(name) {
  if (!ac || muted || !SFX[name]) return;
  if (ac.state === 'suspended') ac.resume();
  try { SFX[name](ac.currentTime + 0.01); } catch (e) { /* bỏ qua */ }
}

// ------------------------------------------------------------ nhạc nền
const SCALE_A = [45, 48, 52, 57, 60, 64, 69, 72]; // La thứ
const PATTERNS = {
  lobby: { bpm: 70, seq: [0, 3, 5, 3, 1, 4, 6, 4, 0, 3, 5, 7, 6, 4, 2, 1], vol: 0.05, type: 'triangle', beat: null },
  night: { bpm: 54, seq: [0, 2, 4, 2, 0, 2, 5, 3], vol: 0.04, type: 'triangle', beat: null },
  day:   { bpm: 78, seq: [3, 5, 4, 2, 3, 6, 5, 4, 3, 1, 2, 4, 5, 3, 2, 0], vol: 0.05, type: 'square', beat: null },
  vote:  { bpm: 96, seq: [0, 0, 1, 0, 0, 0, 2, 1], vol: 0.06, type: 'sawtooth', beat: 'heart' },
  win:   { bpm: 92, seq: [3, 5, 7, 5, 3, 5, 6, 4], vol: 0.06, type: 'square', beat: null },
  lose:  { bpm: 50, seq: [0, 1, 0, 2, 0, 1, 0, 3], vol: 0.05, type: 'sawtooth', beat: 'heart' },
};

function scheduler() {
  if (!ac || muted) { if (ac) nextT = Math.max(nextT, ac.currentTime); return; }
  const pat = PATTERNS[mood] || PATTERNS.lobby;
  const dur = 60 / pat.bpm / 2;
  while (nextT < ac.currentTime + 0.4) {
    const note = pat.seq[step % pat.seq.length];
    const n = SCALE_A[note] + (mood === 'night' || mood === 'lose' ? -12 + 12 : 0) + (mood === 'vote' && step % 8 === 6 ? 1 : 0);
    if (!(mood === 'night' && step % 2)) tone(midi(n + (mood === 'day' ? 12 : 0)), nextT, dur * 1.8, pat.type, pat.vol, null, musBus);
    if (pat.beat === 'heart' && step % 4 === 0) { tone(55, nextT, 0.14, 'sine', 0.22, 38, musBus); tone(55, nextT + dur * 0.8, 0.14, 'sine', 0.16, 38, musBus); }
    if (mood === 'day' && step % 16 === 0) bell(midi(81), nextT, 0.04, 3);
    if (mood === 'night' && step % 16 === 8) bell(midi(76), nextT, 0.03, 4);
    nextT += dur; step++;
  }
}

export function setMusic(m) {
  if (m === mood) return;
  mood = m; step = 0;
  if (windGain && ac) windGain.gain.setTargetAtTime(m === 'vote' || m === 'lose' ? 0.09 : m === 'day' ? 0.03 : 0.05, ac.currentTime, 1);
}

export function isMuted() { return muted; }
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('ms_muted', muted ? '1' : '0'); } catch (e) {}
  if (master && ac) master.gain.setTargetAtTime(muted ? 0 : vol, ac.currentTime, 0.1);
  return muted;
}
