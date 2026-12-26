// Làng 3D: nhân vật chibi sinh hoạt quanh đống lửa, mỗi người một chiếc giường.
// Ban đêm người còn sống đi ngủ: màn hình tối đen, chỉ thấy giường của mình.
// Dùng Three.js (tải từ CDN, biến toàn cục THREE). Không có WebGL thì trả về null để giao diện bỏ qua.

export const BED_NAMES = ['Ổ rơm', 'Giường gỗ', 'Giường hoàng gia', 'Võng'];
const HAIRS = ['#6a4428', '#c9822e', '#2e2a3a', '#a85a32', '#e0b04a', '#4a3a5a'];
const hueOf = id => parseInt(String(id).slice(0, 4), 16) % 360;

export function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(window.THREE && (c.getContext('webgl') || c.getContext('experimental-webgl')));
  } catch (e) { return false; }
}

function rng(seed) { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function createVillage(host) {
  if (!webglOk()) return null;
  const THREE = window.THREE;
  const matCache = new Map();
  const mat = (c, o = {}) => {
    const k = c + JSON.stringify(o);
    if (!matCache.has(k)) matCache.set(k, new THREE.MeshLambertMaterial(Object.assign({ color: c, flatShading: true }, o)));
    return matCache.get(k);
  };
  const glow = c => new THREE.MeshBasicMaterial({ color: c });
  const box = (g, w, h, d, c, x = 0, y = 0, z = 0, m) => {
    const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m || mat(c));
    me.position.set(x, y + h / 2, z); g.add(me); return me;
  };

  // ---------- khung hình
  const canvas = document.createElement('canvas');
  canvas.className = 'v3d-canvas';
  const ov = document.createElement('div'); ov.className = 'v3d-ov';
  host.append(canvas, ov);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5) * 0.5);   // độ phân giải thấp cho đúng chất pixel
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 120);
  const bgCol = new THREE.Color('#8fa6c9');
  scene.background = bgCol;
  scene.fog = new THREE.Fog(bgCol, 30, 80);
  const amb = new THREE.AmbientLight('#ffffff', 0.7); scene.add(amb);
  const hemi = new THREE.HemisphereLight('#bcd0ff', '#4a3a30', 0.35); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0d8', 0.9); sun.position.set(-8, 14, 6); scene.add(sun);
  const fireLight = new THREE.PointLight('#ff9a3c', 1.2, 16, 1.6); fireLight.position.set(0, 1.2, 0); scene.add(fireLight);
  const lamp = new THREE.PointLight('#ffd9a0', 0, 7, 1.8); scene.add(lamp);

  // ---------- thế giới cố định: đất tuyết, lửa trại, nhà, cây
  const world = new THREE.Group(); scene.add(world);
  let fireFlame, fireFlame2;
  function buildStatic() {
    const ground = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 0.4, 28), mat('#c9d6e4'));
    ground.position.y = -0.2; world.add(ground);
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.06, 20), mat('#6b5a4a'));
    plaza.position.y = 0.02; world.add(plaza);
    // đống lửa
    const fire = new THREE.Group(); world.add(fire);
    for (let i = 0; i < 6; i++) {
      const lg = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.16), mat('#5a3a1e'));
      lg.position.y = 0.16; lg.rotation.y = i * Math.PI / 3; lg.rotation.z = 0.25; fire.add(lg);
    }
    for (let i = 0; i < 8; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.22), mat('#8a8e98'));
      const a = i / 8 * Math.PI * 2; st.position.set(Math.cos(a) * 0.85, 0.1, Math.sin(a) * 0.85); st.rotation.y = a; fire.add(st);
    }
    fireFlame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 5), glow('#ff8a1e')); fireFlame.position.y = 0.75; fire.add(fireFlame);
    fireFlame2 = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.8, 5), glow('#ffe27a')); fireFlame2.position.y = 0.62; fire.add(fireFlame2);
    // trăng treo xa
    const moon = new THREE.Mesh(new THREE.SphereGeometry(3, 10, 8), glow('#f1ecd0')); moon.position.set(-30, 34, -40); world.add(moon);
  }
  const decor = new THREE.Group(); scene.add(decor);
  function buildDecor(R) {
    decor.clear();
    const rnd = rng(7);
    const near = R + 4.5;
    for (let i = 0; i < 6; i++) {            // nhà
      const a = i / 6 * Math.PI * 2 + 0.3, r = near + 3 + rnd() * 3;
      const hs = new THREE.Group(); hs.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); hs.rotation.y = a + Math.PI;
      box(hs, 3.2, 2.2, 2.8, '#b8946a'); box(hs, 0.7, 1.4, 0.1, '#5a3a22', 0, 0, 1.4);
      const win = box(hs, 0.6, 0.6, 0.1, '#ffd27a', 1.0, 1.0, 1.4, glow('#ffd27a'));
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.6, 4), mat('#7a3b2e')); roof.position.y = 3.0; roof.rotation.y = Math.PI / 4; hs.add(roof);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.0, 0.5, 4), mat('#f4f8ff')); cap.position.y = 3.55; cap.rotation.y = Math.PI / 4; hs.add(cap);
      decor.add(hs);
    }
    for (let i = 0; i < 40; i++) {           // cây thông phủ tuyết
      const a = rnd() * Math.PI * 2, r = near + 1 + rnd() * 16;
      const s = 0.8 + rnd() * 0.9, t = new THREE.Group(); t.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); t.scale.setScalar(s);
      box(t, 0.4, 1.0, 0.4, '#4b3322');
      [[1.5, 1.7, 0.9], [1.2, 1.5, 1.8], [0.85, 1.3, 2.6]].forEach(([rad, hgt, y], k) => {
        const c = new THREE.Mesh(new THREE.ConeGeometry(rad, hgt, 6), mat(k === 2 ? '#e8f0f8' : '#1f4a38')); c.position.y = y + 0.4; t.add(c);
      });
      decor.add(t);
    }
  }

  // ---------- giường
  const BEDS = [
    g => { // ổ rơm
      box(g, 1.2, 0.3, 2.3, '#d9b84e', 0, 0, 0);
      for (let i = 0; i < 6; i++) box(g, 0.3, 0.18, 0.5, i % 2 ? '#c9a63c' : '#e8cc66', (i % 3 - 1) * 0.42, 0.3, -0.9 + i * 0.35);
      box(g, 0.7, 0.2, 0.4, '#f1ecd8', 0, 0.3, -0.85);
      return 0.45;
    },
    g => { // giường gỗ
      box(g, 1.3, 0.25, 2.4, '#7a5230', 0, 0.2);
      [[-0.6, -1.1], [0.6, -1.1], [-0.6, 1.1], [0.6, 1.1]].forEach(([x, z]) => box(g, 0.14, 0.2, 0.14, '#5a3a1e', x, 0, z));
      box(g, 1.15, 0.2, 2.2, '#f1ecd8', 0, 0.45);
      box(g, 1.15, 0.12, 1.2, '#4a78c8', 0, 0.65, 0.5);
      box(g, 0.8, 0.15, 0.4, '#ffffff', 0, 0.65, -0.85);
      box(g, 1.3, 0.8, 0.12, '#5a3a1e', 0, 0.2, -1.2);
      return 0.65;
    },
    g => { // giường hoàng gia có màn
      box(g, 1.5, 0.3, 2.6, '#4a2a18', 0, 0.2);
      box(g, 1.35, 0.25, 2.4, '#b3262f', 0, 0.5);
      box(g, 1.35, 0.14, 1.3, '#ffd24a', 0, 0.75, 0.55);
      box(g, 0.9, 0.18, 0.5, '#ffffff', 0, 0.75, -0.95);
      [[-0.7, -1.2], [0.7, -1.2], [-0.7, 1.2], [0.7, 1.2]].forEach(([x, z]) => { box(g, 0.1, 2.1, 0.1, '#8a5a24', x, 0, z); box(g, 0.2, 0.2, 0.2, '#ffd24a', x, 2.1, z); });
      const can = box(g, 1.6, 0.1, 2.7, '#8e1f3c', 0, 2.1);
      box(g, 1.55, 0.7, 0.05, '#a82a48', 0, 1.4, -1.25, new THREE.MeshLambertMaterial({ color: '#a82a48', transparent: true, opacity: 0.55 }));
      return 0.8;
    },
    g => { // võng
      box(g, 0.14, 1.6, 0.14, '#5a3a1e', 0, 0, -1.3); box(g, 0.14, 1.6, 0.14, '#5a3a1e', 0, 0, 1.3);
      const hm = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), mat('#3aa89a')); hm.scale.set(0.62, 0.28, 1.35); hm.position.y = 0.72; g.add(hm);
      box(g, 0.6, 0.14, 0.36, '#f4e6c8', 0, 0.82, -0.85);
      return 0.88;
    },
  ];

  // ---------- nhân vật chibi
  function makeChar(p, ghost) {
    const hue = hueOf(p.id), style = Math.floor(hue / 7) % 3;
    const hair = HAIRS[Math.floor(hue / 11) % HAIRS.length];
    const mk = (c, o) => ghost ? mat('#cfd6ee', { transparent: true, opacity: 0.62 }) : mat(c, o);
    const cloth = new THREE.Color().setHSL(hue / 360, 0.48, 0.52).getStyle();
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const skin = ghost ? '#e6ecff' : '#f6d2ac';
    const part = (w, h, d, c, x, y, z) => { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mk(c)); me.position.set(x, y, z); body.add(me); return me; };
    // chân, thân, tay
    const legL = part(0.2, 0.4, 0.22, '#4a3a2a', -0.14, 0.2, 0), legR = part(0.2, 0.4, 0.22, '#4a3a2a', 0.14, 0.2, 0);
    part(0.62, 0.5, 0.4, cloth, 0, 0.65, 0);
    part(0.3, 0.1, 0.3, '#f4ecd8', 0, 0.92, 0.05);
    const armL = part(0.16, 0.42, 0.18, cloth, -0.4, 0.68, 0), armR = part(0.16, 0.42, 0.18, cloth, 0.4, 0.68, 0);
    part(0.15, 0.15, 0.17, skin, -0.4, 0.4, 0); part(0.15, 0.15, 0.17, skin, 0.4, 0.4, 0);
    // đầu to
    const head = new THREE.Group(); head.position.y = 1.2; body.add(head);
    const hp = (w, h, d, c, x, y, z) => { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mk(c)); me.position.set(x, y, z); head.add(me); return me; };
    hp(0.78, 0.7, 0.7, skin, 0, 0, 0);
    hp(0.84, 0.28, 0.76, hair, 0, 0.36, -0.02);                   // tóc trên
    hp(0.84, 0.5, 0.2, hair, 0, 0.1, -0.3);                       // tóc sau
    hp(0.76, 0.16, 0.14, hair, 0, 0.26, 0.34);                    // mái
    hp(0.1, 0.4, 0.66, hair, -0.4, 0.05, 0); hp(0.1, 0.4, 0.66, hair, 0.4, 0.05, 0);
    if (style === 1) { [-1, 1].forEach(s => { hp(0.2, 0.6, 0.2, hair, s * 0.5, -0.3, -0.05); hp(0.16, 0.12, 0.2, '#ff8fb0', s * 0.48, 0.0, 0.0); }); }
    else if (style === 2) { hp(0.34, 0.3, 0.34, hair, 0, 0.62, -0.05); hp(0.3, 0.1, 0.1, '#ff8fb0', 0.28, 0.5, 0.2); }
    else { hp(0.2, 0.18, 0.2, hair, -0.18, 0.58, 0); hp(0.2, 0.18, 0.2, hair, 0.18, 0.55, 0.05); }
    // mắt to, má hồng, miệng cười
    const eyes = [];
    [-0.2, 0.2].forEach(x => {
      const e = hp(0.14, 0.2, 0.05, ghost ? '#3a4a78' : '#150d12', x, 0.02, 0.36); eyes.push(e);
      hp(0.05, 0.06, 0.06, '#ffffff', x - 0.03, 0.08, 0.39);
      hp(0.14, 0.08, 0.05, '#ff9aa8', x * 1.55, -0.14, 0.36);
    });
    hp(0.14, 0.04, 0.05, '#c25a5a', 0, -0.17, 0.36);
    if (ghost) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 6, 14), glow('#ffe58a')); ring.rotation.x = Math.PI / 2; ring.position.y = 0.72; head.add(ring); }
    root.userData = { body, head, legL, legR, armL, armR, eyes };
    return root;
  }

  function label(text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const x = c.getContext('2d'); x.font = 'bold 34px "VT323", monospace'; x.textAlign = 'center';
    x.lineWidth = 7; x.strokeStyle = '#0b0710'; x.strokeText(text, 128, 44); x.fillStyle = '#f1e7cf'; x.fillText(text, 128, 44);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
    sp.scale.set(2.2, 0.55, 1); return sp;
  }
  function zzz() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const x = c.getContext('2d'); x.font = 'bold 40px "VT323", monospace'; x.fillStyle = '#cfe0ff'; x.strokeStyle = '#0b0710'; x.lineWidth = 6;
    x.strokeText('z Z', 20, 44); x.fillText('z Z', 20, 44);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
    sp.scale.set(1, 0.5, 1); return sp;
  }

  // ---------- trạng thái
  const actors = new Map();    // id -> {root, bed, label, ...}
  const bedGroup = new THREE.Group(); scene.add(bedGroup);
  let sig = '', R = 4.5, ring = [], st = null, me = null, mode = 'day';
  const tgt = { bg: new THREE.Color('#8fa6c9'), amb: 0.7, sun: 0.9, fireI: 1.2, fogN: 30, fogF: 80, lamp: 0 };
  const cam = { pos: new THREE.Vector3(0, 8, 12), look: new THREE.Vector3(0, 0.8, 0) };
  const camT = { pos: new THREE.Vector3(0, 8, 12), look: new THREE.Vector3(0, 0.8, 0) };
  let built = false;

  function rebuild(players) {
    bedGroup.clear();
    for (const a of actors.values()) scene.remove(a.root);
    actors.clear();
    const n = Math.max(1, players.length);
    R = Math.max(5.2, n * 0.4);
    buildDecor(R);
    players.forEach((p, i) => {
      const th = i / n * Math.PI * 2 + Math.PI / n;
      const bg = new THREE.Group();
      const top = BEDS[Math.max(0, Math.min(3, p.bed | 0))](bg);
      bg.position.set(Math.sin(th) * R, 0, Math.cos(th) * R); bg.rotation.y = th + Math.PI;
      bedGroup.add(bg);
      const ghost = !p.alive;
      const root = makeChar(p, ghost);
      const jx = (i % 2 ? 0.5 : -0.5);
      const inx = -Math.sin(th), inz = -Math.cos(th);
      const stand = new THREE.Vector3(bg.position.x + inx * 1.7 + (-inz) * jx, 0, bg.position.z + inz * 1.7 + inx * jx);
      root.position.copy(stand); root.rotation.y = th + Math.PI;
      const lb = label(p.name.slice(0, 12)); lb.position.y = 2.15; root.add(lb);
      const z = zzz(); z.position.set(0, 1.5, 0); z.visible = false; root.add(z);
      scene.add(root);
      actors.set(p.id, { id: p.id, root, bed: bg, bedTop: top, stand, bedPos: bg.position.clone(), th, lie: 0, ghost, label: lb, z, ph: Math.random() * 6, moving: 0, alive: p.alive });
    });
    built = true;
  }

  function update(state) {
    st = state; me = state.me;
    const players = state.players;
    const s = players.map(p => p.id + ':' + p.bed + ':' + (p.alive ? 1 : 0)).join('|');
    if (s !== sig) { sig = s; rebuild(players); }
    const night = state.phase === 'night';
    const sleeper = night && me && me.alive && !me.gm;
    mode = sleeper ? 'sleep' : night ? 'nightview' : 'day';
    if (mode === 'sleep') {
      tgt.bg.set('#010103'); tgt.amb = 0.06; tgt.sun = 0; tgt.fireI = 0; tgt.fogN = 0.5; tgt.fogF = 5.8; tgt.lamp = 0.9;
    } else if (mode === 'nightview') {
      tgt.bg.set('#0a1030'); tgt.amb = 0.3; tgt.sun = 0.4; tgt.fireI = 1.0; tgt.fogN = 20; tgt.fogF = 70; tgt.lamp = 0;
    } else {
      tgt.bg.set(state.phase === 'dawn' ? '#d9a3a0' : '#8fa6c9'); tgt.amb = 0.7; tgt.sun = 0.9; tgt.fireI = 1.2; tgt.fogN = 30; tgt.fogF = 80; tgt.lamp = 0;
    }
    ov.className = 'v3d-ov' + (mode === 'sleep' ? ' sleep' : '');
    ov.textContent = mode === 'sleep' ? 'Bạn đang ngủ... zZz' : '';
    host.classList.toggle('is-night', mode !== 'day');
  }

  // ---------- vòng lặp
  let raf = 0, last = performance.now(), t = 0, alive = true;
  const tmp = new THREE.Vector3();
  function size() {
    const w = host.clientWidth || 300, h = host.clientHeight || 240;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  size();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(size) : null; ro && ro.observe(host);
  buildStatic();

  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (!host.isConnected) { dispose(); return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    if (!built || !st) { renderer.render(scene, camera); return; }
    const k = 1 - Math.pow(0.001, dt);
    bgCol.lerp(tgt.bg, k);
    amb.intensity += (tgt.amb - amb.intensity) * k; sun.intensity += (tgt.sun - sun.intensity) * k;
    scene.fog.near += (tgt.fogN - scene.fog.near) * k; scene.fog.far += (tgt.fogF - scene.fog.far) * k;
    lamp.intensity += (tgt.lamp - lamp.intensity) * k;
    fireLight.intensity += ((tgt.fireI + Math.sin(t * 17) * 0.15 + Math.sin(t * 9) * 0.1) - fireLight.intensity) * 0.3;
    fireFlame.scale.set(1 + Math.sin(t * 13) * 0.1, 1 + Math.sin(t * 9) * 0.18, 1 + Math.cos(t * 11) * 0.1);
    fireFlame2.scale.y = 1 + Math.sin(t * 15) * 0.2;

    const sleepers = mode !== 'day';
    for (const a of actors.values()) {
      const p = st.players.find(q => q.id === a.id); if (!p) continue;
      const isMe = me && a.id === me.id;
      const asleep = sleepers && p.alive;
      // vị trí mục tiêu
      let dest = asleep ? a.bedPos : a.stand;
      if (!asleep && a.lie > 0.05) dest = a.bedPos;        // dậy trước rồi mới đi
      tmp.copy(dest).sub(a.root.position); tmp.y = 0;
      const dist = tmp.length();
      const spd = 2.6;
      if (dist > 0.04) { const stepv = Math.min(dist, spd * dt); a.root.position.addScaledVector(tmp.normalize(), stepv); a.moving = Math.min(1, a.moving + dt * 6); }
      else a.moving = Math.max(0, a.moving - dt * 6);
      const wantLie = asleep && dist < 0.3 ? 1 : 0;
      a.lie += Math.sign(wantLie - a.lie) * Math.min(Math.abs(wantLie - a.lie), dt * 2.2);
      const u = a.root.userData;
      // xoay mặt theo hướng đi, về hướng giường khi nằm
      const faceTarget = a.lie > 0.01 || dist < 0.05 ? a.th + Math.PI : Math.atan2(tmp.x, tmp.z);
      let d = faceTarget - a.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      a.root.rotation.y += d * Math.min(1, dt * 8);
      // tư thế
      u.body.rotation.x = -a.lie * Math.PI / 2;
      u.body.position.set(0, 0, a.lie * 0.75);
      const bob = a.ghost ? 0.22 + Math.sin(t * 2 + a.ph) * 0.08 : Math.abs(Math.sin(t * 11 + a.ph)) * 0.09 * a.moving + (1 - a.lie) * Math.sin(t * 2 + a.ph) * 0.012;
      a.root.position.y = a.lie * (a.bedTop + 0.28) + bob * (1 - a.lie);
      const sw = Math.sin(t * 11 + a.ph) * 0.7 * a.moving;
      u.legL.rotation.x = sw; u.legR.rotation.x = -sw; u.armL.rotation.x = -sw * 0.8; u.armR.rotation.x = sw * 0.8;
      if (!a.ghost && a.moving < 0.1 && a.lie < 0.05) { u.armL.rotation.z = 0.05 + Math.sin(t * 2 + a.ph) * 0.04; u.armR.rotation.z = -0.05 - Math.sin(t * 2 + a.ph) * 0.04; }
      u.head.rotation.z = a.lie > 0.5 ? 0 : Math.sin(t * 1.6 + a.ph) * 0.04;
      u.eyes.forEach(e => { e.scale.y = a.lie > 0.8 ? 0.12 : (Math.sin(t * 0.9 + a.ph) > 0.985 ? 0.1 : 1); });   // nhắm mắt khi ngủ
      a.z.visible = a.lie > 0.9; if (a.z.visible) { a.z.position.y = 1.5 + Math.sin(t * 2 + a.ph) * 0.15; a.z.position.z = -0.1; }
      // hiện / ẩn theo chế độ nhìn
      let show = true;
      if (mode === 'sleep') show = isMe;
      a.root.visible = show; a.bed.visible = show;
      a.label.visible = !asleep && show;
    }
    // đèn đầu giường của mình
    const mine = me && actors.get(me.id);
    if (mine) lamp.position.set(mine.bedPos.x - Math.sin(mine.th) * 0.0, 1.6, mine.bedPos.z);
    // máy quay
    if (mode === 'sleep' && mine) {
      const ox = Math.sin(mine.th), oz = Math.cos(mine.th);          // hướng ra ngoài (phía đầu giường)
      camT.pos.set(mine.bedPos.x + oz * 2.5 - ox * 0.3, 2.4, mine.bedPos.z - ox * 2.5 - oz * 0.3);   // nhìn từ bên hông
      camT.look.set(mine.bedPos.x + ox * 0.3, 0.7, mine.bedPos.z + oz * 0.3);
    } else {
      const ang = t * 0.12, rad = R + 6.2, hgt = 5.2 + R * 0.35;
      camT.pos.set(Math.sin(ang) * rad, hgt, Math.cos(ang) * rad); camT.look.set(0, 0.9, 0);
    }
    const ck = 1 - Math.pow(0.02, dt);
    cam.pos.lerp(camT.pos, ck); cam.look.lerp(camT.look, ck);
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  function dispose() {
    if (!alive) return; alive = false;
    cancelAnimationFrame(raf); ro && ro.disconnect();
    renderer.dispose(); canvas.remove(); ov.remove();
  }
  return { update, dispose };
}
