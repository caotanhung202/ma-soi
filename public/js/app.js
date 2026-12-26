import { roleCanvas, playerCanvas, icon, torchFrames } from './sprites.js';
import { startScene, setMood, setRain, lightning, howl } from './scene.js';
import * as A from './audio.js';
import { initFx, bloodRain, confetti, sparkle, shake, flash } from './fx.js';
import { createVillage, BED_NAMES } from './village3d.js';

// ============================================================ tiện ích
const $ = (s, r = document) => r.querySelector(s);
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const hueOf = id => parseInt(String(id).slice(0, 4), 16) % 360;
const pick = a => a[Math.floor(Math.random() * a.length)];
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* bỏ qua */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* bỏ qua */ } },
};
function toast(msg, kind = 'err') {
  const t = h('div', { class: 'toast ' + (kind === 'info' ? 'info' : ''), text: msg });
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 3500);
  if (kind !== 'info') A.sfx('error');
}

// ============================================================ trạng thái toàn cục
const S = {
  cat: null, st: null, ses: null, off: 0, es: null, screen: null, lastEv: null, lastMsg: Date.now(),
  ui: { sel: [], heal: null, tab: 'village', actKey: '', busy: false, revealFor: null, ovTimers: {} },
  home: null, lobby: null, game: null, tickSec: -1,
};
const roleOf = id => (S.cat && S.cat.roles[id]) || { name: '?', team: 'village', blurb: '', how: '' };
const teamOfRole = id => roleOf(id).team;
const isWolfRole = id => teamOfRole(id) === 'wolf';

async function loadCatalog() {
  const r = await fetch('/api/roles');
  S.cat = await r.json();
}

async function api(op, extra = {}) {
  const body = { op, ...extra };
  if (S.ses && op !== 'create') { body.code = body.code || S.ses.code; body.pid = S.ses.pid; body.token = S.ses.token; }
  let res;
  try {
    const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    res = await r.json();
  } catch (e) {
    toast('Mất kết nối tới máy chủ.');
    throw e;
  }
  if (res.error) { toast(res.error); throw new Error(res.error); }
  return res;
}

// ============================================================ lớp phủ, biểu ngữ
const ovRoot = $('#overlay');
const overlays = {};
function closeOv(key) {
  const o = overlays[key];
  if (!o) return;
  clearTimeout(S.ui.ovTimers[key]);
  o.remove(); delete overlays[key];
}
function closeAllOv(except = []) { Object.keys(overlays).forEach(k => { if (!except.includes(k)) closeOv(k); }); }
function openOv(key, card, { pass = false, auto = 0, dismiss = true } = {}) {
  closeOv(key);
  const ov = h('div', { class: 'ov' + (pass ? ' pass' : '') }, card);
  if (dismiss) ov.addEventListener('pointerdown', e => { if (e.target === ov) closeOv(key); });
  ovRoot.append(ov); overlays[key] = ov;
  if (auto) S.ui.ovTimers[key] = setTimeout(() => closeOv(key), auto);
  return ov;
}
function banner(title, sub, kind = '') {
  const b = $('#banner');
  b.replaceChildren(h('div', { class: 'bn ' + kind }, h('h1', { text: title }), sub ? h('p', { text: sub }) : null));
  clearTimeout(banner.t); banner.t = setTimeout(() => b.replaceChildren(), 3300);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') Object.keys(overlays).forEach(closeOv); });

// ============================================================ mạng
function saveSession(s) { S.ses = s; store.set('ms_ses', JSON.stringify(s)); }
function clearSession() { S.ses = null; store.del('ms_ses'); }

function connect() {
  if (S.es) S.es.close();
  const { code, pid, token } = S.ses;
  const es = new EventSource(`/api/stream?code=${encodeURIComponent(code)}&pid=${pid}&token=${token}`);
  S.es = es;
  es.addEventListener('state', e => { setConn(true); S.lastMsg = Date.now(); onState(JSON.parse(e.data)); });
  es.addEventListener('gone', () => { toast('Phòng đã đóng.'); goHome(); });
  es.onopen = () => setConn(true);
  es.onerror = () => {
    setConn(false);
    if (es.readyState === EventSource.CLOSED) checkSession();
  };
}
function setConn(ok) {
  let c = $('.conn');
  if (ok) { if (c) c.remove(); S.connLost = 0; return; }
  clearTimeout(S.connT);
  S.connT = setTimeout(() => { if (!$('.conn') && S.es && S.es.readyState !== EventSource.OPEN) document.body.append(h('div', { class: 'conn', text: 'Đang nối lại...' })); }, 1800);
}
async function checkSession() {
  try { const r = await api('state'); if (r.state) { onState(r.state); setTimeout(connect, 1500); } }
  catch (e) { goHome(); }
}
setInterval(() => {   // phòng khi SSE bị chặn bởi proxy: quay về hỏi lại
  if (S.ses && S.st && Date.now() - S.lastMsg > 12000) {
    S.lastMsg = Date.now() - 6000;
    api('state').then(r => r.state && onState(r.state)).catch(() => {});
  }
}, 4000);

function goHome() {
  if (S.es) S.es.close();
  S.es = null; S.st = null; S.lastEv = null; S.screen = null; S.lobby = null; S.game = null;
  closeAllOv(); clearSession(); setConn(true);
  history.replaceState(null, '', '/');
  document.body.classList.remove('low-time');
  buildHome();
  applyMood('lobby', 'lobby');
}

// ============================================================ vào / tạo phòng
async function enter(op, name, code) {
  if (!name.trim()) { toast('Hãy nhập tên của bạn.'); return; }
  store.set('ms_name', name.trim());
  A.unlock();
  const res = await api(op, op === 'join' ? { name, code } : { name });
  saveSession({ code: res.code, pid: res.pid, token: res.token });
  history.replaceState(null, '', '/' + res.code);
  connect();
}

// ============================================================ MÀN HÌNH CHỦ
function buildHome() {
  S.screen = 'home';
  const urlCode = (location.pathname.match(/^\/([A-Za-z]{4})$/) || [])[1] || '';
  const name = h('input', { class: 'input', placeholder: 'Tên của bạn...', maxlength: 16, value: store.get('ms_name') || '', 'aria-label': 'Tên của bạn', autocomplete: 'off' });
  const code = h('input', { class: 'input code', placeholder: 'ABCD', maxlength: 4, value: urlCode.toUpperCase(), 'aria-label': 'Mã phòng', autocomplete: 'off', spellcheck: 'false' });
  code.addEventListener('input', () => { code.value = code.value.replace(/[^a-zA-Z]/g, '').toUpperCase(); });
  const create = h('button', { class: 'btn gold big', text: 'Lập Làng Mới', onclick: () => { A.sfx('confirm'); enter('create', name.value).catch(() => {}); } });
  const join = h('button', { class: 'btn big', text: 'Vào Làng', onclick: () => { A.sfx('confirm'); enter('join', name.value, code.value).catch(() => {}); } });
  [name, code].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') (code.value.length === 4 ? join : create).click(); }));
  const wolf = roleCanvas('werewolf'); wolf.classList.add('wolf-ico');
  const root = h('div', { class: 'home' },
    h('div', { class: 'hero' },
      wolf,
      h('h1', { text: 'Ma Sói' }),
      h('div', { class: 'drip' }, h('i'), h('i'), h('i')),
      h('h2', { text: 'ĐÊM HUYẾT NGUYỆT' })),
    h('div', { class: 'panel homecard glow' },
      h('h2', { text: 'Bước vào làng' }),
      name,
      create,
      h('div', { class: 'or', text: '— hoặc —' }),
      code,
      join),
    h('div', { class: 'foot' },
      h('button', { class: 'btn sm ghost', text: 'Sách Vai Trò & Luật Chơi', onclick: () => { A.sfx('click'); openCodex(); } })),
    h('p', { class: 'note', text: 'Từ 5 đến 30 người. Chia sẻ mã 4 chữ cái cho bạn bè ở bất cứ đâu. Muốn chơi thử một mình? Hãy lập làng rồi thêm Bot.' }));
  app.replaceChildren(root);
  S.home = { name, code };
  if (urlCode && !name.value) name.focus(); else if (urlCode) code.focus();
}

function chatVisible() {
  const narrow = matchMedia('(max-width: 960px)').matches;
  return narrow ? S.ui.tab === 'chat' : S.ui.tab !== 'notes';
}

// ============================================================ BÀI CHAT dùng chung
function makeChat() {
  const log = h('div', { class: 'log', role: 'log', 'aria-live': 'polite' });
  const label = h('div', { class: 'chanlabel' });
  const input = h('input', { class: 'input', maxlength: 240, placeholder: 'Nói gì đó...', autocomplete: 'off', 'aria-label': 'Tin nhắn' });
  const send = h('button', { class: 'btn sm gold', text: 'Gửi' });
  const go = async () => {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    try { await api('chat', { text }); } catch (e) { input.value = text; }
  };
  send.addEventListener('click', go);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  const el = h('div', { class: 'pane pane-chat col' }, log, label, h('div', { class: 'chatform' }, input, send));
  const c = { el, log, label, input, send, last: 0, unread: 0 };
  c.update = st => {
    const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 90;
    let added = 0;
    const players = Object.fromEntries(st.players.map(p => [p.id, p]));
    for (const m of st.chat) {
      if (m.id <= c.last) continue;
      c.last = m.id; added++;
      const kids = [];
      if (m.ch === 'wolf') kids.push(h('span', { class: 'ch', text: 'Sói' }));
      if (m.ch === 'dead') kids.push(h('span', { class: 'ch', text: 'Hồn' }));
      if (m.ch === 'sys') kids.push(h('span', { text: m.text }));
      else {
        const p = players[m.frm];
        kids.push(h('b', { text: (m.name || '?') + ':', style: p ? `--hue:hsl(${hueOf(p.id)},65%,68%)` : '' }), h('span', { text: m.text }));
        if (m.frm !== st.me.id && S.screen === 'game' && !chatVisible()) c.unread++;
      }
      log.append(h('div', { class: 'msg ' + m.ch }, kids));
      while (log.children.length > 200) log.firstChild.remove();
      if (m.ch !== 'sys' && m.frm !== st.me.id) A.sfx('msg');
    }
    if (added && (nearBottom || log.children.length === added)) log.scrollTop = log.scrollHeight;
    const ch = st.me.chan;
    input.disabled = send.disabled = !ch;
    input.placeholder = ch ? 'Nói gì đó...' : 'Bạn đang ngủ say...';
    label.className = 'chanlabel ' + (ch || '');
    label.textContent = st.me.gm ? 'Loa của Quản Trò (cả làng đều nghe)' : ch === 'wolf' ? 'Thì thầm với bầy Sói (chỉ Sói nghe thấy)' : ch === 'dead' ? 'Kênh người chết (chỉ người chết nghe thấy)' : ch === 'all' ? 'Nói với cả làng' : 'Đêm khuya, ai nấy đều ngủ say';
  };
  return c;
}

// ============================================================ PHÒNG CHỜ
function buildLobby() {
  S.screen = 'lobby';
  const chat = makeChat();
  const roster = h('div', { class: 'roster' });
  const settings = h('div');
  const vhost = h('div', { class: 'v3d' });
  const v3d = createVillage(vhost);
  const bedBox = h('div', { class: 'bedpick' });
  const codeEl = h('div', { class: 'code', title: 'Bấm để sao chép', onclick: copyInvite });
  const root = h('div', { class: 'lobby' },
    h('div', { class: 'lobby-head' },
      h('h1', { text: 'Phòng Chờ' }),
      h('div', { class: 'roomcode' }, codeEl,
        h('button', { class: 'btn sm gold', text: 'Sao chép link mời', onclick: copyInvite }),
        h('button', { class: 'btn sm ghost', text: 'Rời làng', onclick: leave }))),
    h('div', { class: 'lobby-grid' },
      h('div', {},
        v3d ? h('div', { class: 'panel v3d-panel' }, h('div', { class: 'ptitle', text: 'Ngôi làng của bạn' }), vhost, h('div', { class: 'hint', text: 'Chọn loại giường để nằm ngủ:' }), bedBox) : null,
        h('div', { class: 'panel' }, h('div', { class: 'ptitle' }, 'Dân làng ', h('small', { class: 'cnt' })), roster),
        h('div', { class: 'panel', style: 'height:300px;display:flex;flex-direction:column' }, h('div', { class: 'ptitle', text: 'Quán rượu' }), chat.el)),
      h('div', { class: 'panel glow' }, settings)));
  app.replaceChildren(root);
  S.lobby = { root, roster, settings, chat, codeEl, v3d, bedBox, bedSig: '', rosterSig: '', setSig: '', known: new Set(), cnt: $('.cnt', root) };
}

function copyInvite() {
  const url = location.origin + '/' + S.st.code;
  const done = () => { toast('Đã sao chép link mời!', 'info'); A.sfx('confirm'); };
  if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, () => prompt('Sao chép link này:', url));
  else prompt('Sao chép link này:', url);
}
async function leave() {
  if (!confirm('Rời khỏi làng?')) return;
  try { await api('leave'); } catch (e) { /* bỏ qua */ }
  goHome();
}

function updateLobby(st) {
  const L = S.lobby, me = st.players.find(p => p.id === st.me.id), isHost = st.me.host;
  L.codeEl.textContent = st.code;
  L.cnt.textContent = `${st.players.length}/${st.max}`;
  if (L.v3d) L.v3d.update(st);
  const mine = st.players.find(p => p.id === st.me.id);
  const bsig = String(mine ? mine.bed : -1);
  if (L.v3d && bsig !== L.bedSig) {
    L.bedSig = bsig;
    L.bedBox.replaceChildren(...BED_NAMES.map((n, i) => h('button', { class: 'btn sm' + (mine && mine.bed === i ? ' gold' : ''), text: n, 'aria-pressed': String(!!mine && mine.bed === i),
      onclick: () => { A.sfx('select'); api('bed', { bed: i }).catch(() => {}); } })));
  }
  const rsig = JSON.stringify(st.players.map(p => [p.id, p.name, p.connected, p.host, p.bot])) + isHost;
  if (rsig !== L.rosterSig) {
    L.rosterSig = rsig;
    L.roster.replaceChildren(...st.players.map(p => {
      const isNew = L.known.size && !L.known.has(p.id);
      L.known.add(p.id);
      const c = h('div', { class: 'pcard' + (p.id === st.me.id ? ' me' : '') + (p.connected ? '' : ' off') + (isNew ? ' join' : '') },
        playerCanvas(hueOf(p.id), false),
        h('div', { class: 'pname', text: p.name }),
        h('div', { class: 'sub' }, p.host ? h('span', { class: 'tag host', text: st.settings.gm ? 'Quản Trò' : 'Chủ làng' }) : p.bot ? h('span', { class: 'tag bot', text: 'Bot' }) : p.connected ? '' : 'mất kết nối'));
      if (p.host) c.append(Object.assign(icon('crown', 3), { className: 'icon crown' }));
      if (isHost && p.id !== st.me.id) c.append(h('button', { class: 'btn sm blood kick', text: '×', title: 'Mời ra khỏi làng', onclick: () => { A.sfx('click'); api('kick', { target: p.id }).catch(() => {}); } }));
      if (isNew) A.sfx('select');
      return c;
    }));
  }
  const ssig = JSON.stringify([st.settings, st.deck, isHost, st.players.length]);
  if (ssig !== L.setSig) { L.setSig = ssig; renderSettings(st, isHost); }
  L.chat.update(st);
}

function renderSettings(st, isHost) {
  const L = S.lobby, s = st.settings, set = patch => { A.sfx('click'); api('settings', { settings: patch }).catch(() => {}); };
  const deck = S.cat.decks.find(d => d.id === s.deck) || S.cat.decks[0];
  const counts = {};
  st.deck.forEach(r => counts[r] = (counts[r] || 0) + 1);
  const chipFor = (r, n) => {
    const t = roleOf(r).team;
    return h('div', { class: 'chip ' + t, title: roleOf(r).name + ': ' + roleOf(r).how }, roleCanvas(r), h('span', { text: roleOf(r).name }), n > 1 ? h('i', { class: 'cnt', text: '×' + n }) : null);
  };
  const stepper = (key, label, step, lo, hi) => h('div', { class: 'setrow' }, h('span', { text: label }),
    h('div', { class: 'stepper' },
      h('button', { class: 'btn sm', text: '−', disabled: !isHost || s[key] <= lo, onclick: () => set({ [key]: Math.max(lo, s[key] - step) }) }),
      h('span', { class: 'val', text: s[key] + ' giây' }),
      h('button', { class: 'btn sm', text: '+', disabled: !isHost || s[key] >= hi, onclick: () => set({ [key]: Math.min(hi, s[key] + step) }) })));
  const toggle = (key, label) => h('div', { class: 'setrow' }, h('span', { text: label }),
    h('button', { class: 'switch' + (s[key] ? ' on' : ''), role: 'switch', 'aria-checked': String(!!s[key]), 'aria-label': label, disabled: !isHost, onclick: () => set({ [key]: !s[key] }) }));
  const need = st.min - (st.players.length - (s.gm ? 1 : 0));
  const children = [
    h('div', { class: 'ptitle', text: 'Bộ bài' }),
    h('div', { class: 'decks' }, S.cat.decks.map(d => h('button', { class: 'deckcard' + (d.id === s.deck ? ' on' : ''), disabled: !isHost, onclick: () => set({ deck: d.id }) },
      h('b', {}, icon(d.icon, 2), d.name), h('span', { text: d.desc.length > 62 ? d.desc.slice(0, 60) + '…' : d.desc })))),
    h('div', { class: 'deckdesc', text: deck.desc }),
  ];
  if (s.deck === 'custom') {
    const roles = Object.values(S.cat.roles).filter(r => r.id !== 'villager');
    children.push(h('div', { class: 'ptitle' }, 'Chọn vai ', h('small', { text: isHost ? '(bấm để bật/tắt)' : '' })),
      h('div', { class: 'preview' }, roles.map(r => {
        const on = s.custom.includes(r.id);
        const b = h('button', { class: 'chip pick ' + r.team + (on ? ' on' : ''), disabled: !isHost, title: r.how,
          onclick: () => set({ custom: on ? s.custom.filter(x => x !== r.id) : [...s.custom, r.id] }) }, roleCanvas(r.id), h('span', { text: r.name }));
        return b;
      })));
  }
  children.push(
    h('div', { class: 'ptitle' }, 'Vai trong ván ', h('small', { text: `cho ${Math.max(st.min, st.players.length)} người` })),
    h('div', { class: 'preview' }, Object.keys(counts).sort((a, b) => roleOf(a).order - roleOf(b).order).map(r => chipFor(r, counts[r]))),
    h('div', { class: 'sep' }),
    stepper('night_sec', 'Thời gian ban đêm', 5, 20, 120),
    stepper('day_sec', 'Thời gian thảo luận', 10, 20, 400),
    stepper('vote_sec', 'Thời gian bỏ phiếu', 5, 15, 120),
    toggle('reveal_roles', 'Lộ vai khi chết'),
    toggle('public_votes', 'Phiếu bầu công khai'),
    toggle('gm', 'Chế độ Quản Trò (chủ làng điều khiển tay)'),
    s.gm ? h('div', { class: 'hint', text: 'Chủ làng không chơi mà làm Quản Trò: thấy mọi vai, tự bấm chuyển từng bước, giết, hồi sinh, đổi vai bất cứ lúc nào, giống chơi ngoài đời.' }) : null,
    h('div', { class: 'sep' }),
    h('div', { class: 'startbar' },
      isHost ? [
        h('button', { class: 'btn sm', text: '+ Bot', onclick: () => { A.sfx('click'); api('bot', { count: 1 }).catch(() => {}); } }),
        h('button', { class: 'btn sm', text: 'Đủ 10 người', onclick: () => { A.sfx('click'); api('bot', { count: Math.max(1, 10 - st.players.length) }).catch(() => {}); } }),
        h('button', { class: 'btn gold big pulse', text: need > 0 ? `Cần thêm ${need} người` : 'Bắt đầu!', disabled: need > 0,
          onclick: () => { A.sfx('confirm'); api('start').catch(() => {}); } }),
      ] : h('div', { class: 'hint', text: 'Đang chờ Chủ Làng bắt đầu ván chơi...' })),
    isHost && need > 0 ? h('div', { class: 'hint', text: 'Bấm "+ Bot" để chơi thử khi chưa đủ người.' }) : null,
    h('div', { class: 'startbar' }, h('button', { class: 'btn sm ghost', text: 'Sách vai trò', onclick: () => openCodex() })));
  L.settings.replaceChildren(...children.filter(Boolean));
}

// ============================================================ VÁN CHƠI
function phaseInfo(st) {
  const r = st.round;
  switch (st.phase) {
    case 'reveal': return ['Nhận Vai', 'Ghi nhớ vai trò bí mật của bạn', 'crown'];
    case 'night': return [`Đêm ${r}`, st.stage === 'B' ? 'Phù Thủy đang pha thuốc...' : 'Bóng tối bao trùm ngôi làng', 'moon'];
    case 'dawn': return ['Bình Minh', 'Ai đã không thấy được mặt trời?', 'sun'];
    case 'shot': return ['Mũi Tên Định Mệnh', 'Máu đã đổ...', 'skull'];
    case 'hunter': return ['Thợ Săn Ngắm Bắn', 'Phát bắn cuối cùng', 'skull'];
    case 'day': return [`Ngày ${r}`, 'Thảo luận: ai là Ma Sói?', 'sun'];
    case 'vote': return ['Bỏ Phiếu', 'Chọn kẻ bị treo cổ', 'vote'];
    case 'lynch': return ['Phán Xử', 'Số phận đã được định đoạt', 'rope'];
    case 'over': return ['Kết Thúc', 'Ván chơi đã khép lại', 'crown'];
    default: return ['', '', 'moon'];
  }
}

function buildGame() {
  S.screen = 'game';
  const chat = makeChat();
  const g = {};
  g.phase = h('div', { class: 'phase' });
  g.pico = h('span');
  g.secs = h('div', { class: 'secs' });
  g.bar = h('span');
  g.hud = h('div', { class: 'hud panel glow' },
    h('div', { class: 'phase-ico' }, g.pico, g.phase),
    h('div', { class: 'timerbox' }, g.secs, h('div', { class: 'bar' }, g.bar)),
    h('div', { class: 'tools' },
      g.roleBtn = h('button', { class: 'btn sm', text: 'Vai của tôi', onclick: () => { A.sfx('click'); showRoleCard(S.st, false); } }),
      h('button', { class: 'btn sm ghost', text: 'Sách vai', onclick: () => { A.sfx('click'); openCodex(); } }),
      h('button', { class: 'btn sm ghost', text: 'Rời', onclick: leaveGame })));
  g.strip = h('div', { class: 'strip panel' });
  g.plaza = h('div', { class: 'plaza' });
  g.plazaTitle = h('small');
  g.action = h('div', { class: 'panel actionbox' });
  g.notes = h('div', { class: 'pane pane-notes notes' });
  g.tabChat = h('button', { class: 't-chat on', text: 'Trò chuyện', onclick: () => setTab('chat') });
  g.tabNotes = h('button', { class: 't-notes', text: 'Sổ tay', onclick: () => setTab('notes') });
  g.dot = h('span', { class: 'dot hide' });
  g.tabChat.append(g.dot);
  g.side = h('div', { class: 'side panel' }, h('div', { class: 'tabs' }, g.tabChat, g.tabNotes), chat.el, g.notes);
  g.mob = h('div', { class: 'mobtabs' },
    h('button', { class: 'btn', 'data-t': 'village', text: 'Làng', onclick: () => setTab('village') }),
    h('button', { class: 'btn', 'data-t': 'chat', text: 'Chat', onclick: () => setTab('chat') }),
    h('button', { class: 'btn', 'data-t': 'notes', text: 'Sổ tay', onclick: () => setTab('notes') }));
  const vhost = h('div', { class: 'v3d' });
  g.v3d = createVillage(vhost);
  g.main = h('div', { class: 'main' },
    g.v3d ? h('div', { class: 'panel v3d-panel' }, h('div', { class: 'ptitle', text: 'Ngôi làng' }), vhost) : null,
    h('div', { class: 'panel' }, h('div', { class: 'ptitle' }, 'Quảng trường ', g.plazaTitle), g.plaza),
    g.action);
  g.root = h('div', { class: 'game', 'data-tab': S.ui.tab },
    g.hud, g.strip, h('div', { class: 'stage' }, g.main, g.side), g.mob);
  g.cards = new Map(); g.chat = chat; g.stripSig = ''; g.actSig = ''; g.noteSig = '';
  app.replaceChildren(g.root);
  S.game = g;
  setTab(S.ui.tab);
}

function setTab(t) {
  S.ui.tab = t;
  const g = S.game; if (!g) return;
  g.root.dataset.tab = t;
  g.tabChat.classList.toggle('on', t !== 'notes');
  g.tabNotes.classList.toggle('on', t === 'notes');
  g.mob.querySelectorAll('button').forEach(b => b.classList.toggle('gold', b.dataset.t === t));
  if (t === 'chat') { g.chat.unread = 0; g.chat.log.scrollTop = g.chat.log.scrollHeight; updateDots(); }
  A.sfx('click');
}
function updateDots() {
  const g = S.game; if (!g) return;
  const n = g.chat.unread;
  g.dot.textContent = n > 9 ? '9+' : n; g.dot.classList.toggle('hide', !n || chatVisible());
  const mb = g.mob.querySelector('[data-t=chat]');
  mb.textContent = n && !chatVisible() ? `Chat (${n > 9 ? '9+' : n})` : 'Chat';
}
async function leaveGame() {
  if (!confirm('Rời khỏi ván? Bạn sẽ không thể quay lại ván này.')) return;
  goHome();
}

// ---------- cập nhật từng khu vực ----------
function updateGame(st) {
  const g = S.game, me = st.me;
  g.roleBtn.classList.toggle('hide', !!me.gm);
  g.main.classList.toggle('gm', !!me.gm);       // Quản Trò: bảng điều khiển lên trên cùng
  const [title, sub, ico] = phaseInfo(st);
  g.phase.replaceChildren(title, h('small', { text: sub }));
  if (g.pico.dataset.k !== ico) { g.pico.replaceChildren(icon(ico, 5)); g.pico.dataset.k = ico; }
  if (g.v3d) g.v3d.update(st);
  updateStrip(st);
  updatePlaza(st);
  updateAction(st);
  updateNotes(st);
  g.chat.update(st);
  updateDots();
  g.plazaTitle.textContent = `(${st.players.filter(p => p.alive).length}/${st.players.length} còn sống)`;
  g.side.classList.toggle('hide', false);
}

function updateStrip(st) {
  const g = S.game, sig = st.deck.join(',');
  if (sig === g.stripSig) return;
  g.stripSig = sig;
  const counts = {};
  st.deck.forEach(r => counts[r] = (counts[r] || 0) + 1);
  g.strip.replaceChildren(h('span', { class: 'muted', text: 'Trong làng:' }), ...Object.keys(counts).sort((a, b) => roleOf(a).order - roleOf(b).order).map(r =>
    h('span', { class: 'si ' + roleOf(r).team, title: roleOf(r).name + ': ' + roleOf(r).how }, roleCanvas(r), h('b', { text: '×' + counts[r] }), h('span', { text: roleOf(r).name }))));
}

function lockedKind(k) { return ['seer', 'guard', 'cupid', 'witch', 'peek'].includes(k); }

function updatePlaza(st) {
  const g = S.game, me = st.me, act = me.act;
  const targets = act && act.targets ? new Set(act.targets) : new Set();
  const locked = act && lockedKind(act.kind) && act.done;
  const votes = {};
  st.players.forEach(p => { if (p.vote && p.vote !== 'skip') (votes[p.vote] = votes[p.vote] || []).push(p.name); });
  const wolfVotes = {};
  if (me.wolfVotes) Object.entries(me.wolfVotes).forEach(([w, ts]) => ts.forEach(t => (wolfVotes[t] = wolfVotes[t] || []).push(w)));
  const seen = new Set();
  let prev = null;
  for (const p of st.players) {
    seen.add(p.id);
    let c = g.cards.get(p.id);
    if (!c) {
      c = { el: h('button', { class: 'pcard', type: 'button' }), key: '' };
      c.el.addEventListener('click', () => onCard(p.id));
      g.cards.set(p.id, c);
    }
    const known = p.role || null;
    const key = (known || '?') + (p.alive ? 'a' : 'd');
    const el = c.el;
    if (key !== c.key) {
      const fresh = c.key && c.key[0] === '?' && known;
      c.key = key;
      const sp = known ? roleCanvas(known) : playerCanvas(hueOf(p.id), !p.alive);
      if (fresh) sp.classList.add('flip');
      const old = el.querySelector('.sprite');
      if (old) old.replaceWith(sp); else el.prepend(sp);
      let sk = el.querySelector('.skull'); if (sk) sk.remove();
      if (!p.alive) el.append(Object.assign(icon('skull', 4), { className: 'icon skull' }));
    }
    const pickable = me.gm ? p.id !== me.id : (!!act && targets.has(p.id) && !locked);
    el.className = 'pcard' + (p.id === me.id ? ' me' : '') + (p.alive ? '' : ' dead') + (pickable ? ' pick' : '') +
      (S.ui.sel.includes(p.id) ? ' sel' : '') + (p.connected ? '' : ' off');
    el.tabIndex = pickable ? 0 : -1;
    el.setAttribute('aria-label', p.name + (p.alive ? '' : ' (đã chết)'));
    // tên + vai
    let nm = el.querySelector('.pname');
    if (!nm) { nm = h('div', { class: 'pname' }); el.append(nm); }
    nm.textContent = p.name;
    let sb = el.querySelector('.sub');
    if (!sb) { sb = h('div', { class: 'sub' }); el.append(sb); }
    const rt = known && (me.gm || p.revealed || st.phase === 'over' || p.id === me.id || !me.alive || isWolfRole(known)) ? h('span', { class: 'role-tag ' + teamOfRole(known), text: roleOf(known).name }) : null;
    sb.replaceChildren(...[p.host ? h('span', { class: 'tag host', text: 'Chủ' }) : null, p.bot ? h('span', { class: 'tag bot', text: 'Bot' }) : null, rt, !p.connected && !p.bot ? 'mất kết nối' : null].filter(Boolean));
    if (p.id === me.id && !rt) sb.replaceChildren(h('span', { class: 'tag', text: 'Bạn' }));
    // huy hiệu
    let bd = el.querySelector('.badges'); if (bd) bd.remove();
    const badges = [];
    const vc = votes[p.id];
    if (vc) badges.push(h('span', { class: 'badge red', title: vc.join(', ') }, icon('sword', 2), vc.length));
    else if (st.phase === 'lynch' && false) { /* placeholder */ }
    const wv = wolfVotes[p.id];
    if (wv) badges.push(h('span', { class: 'badge red', title: 'Bầy Sói nhắm' }, icon('fang', 2), wv.length));
    if (p.lover) badges.push(h('span', { class: 'badge pink', title: 'Người yêu của bạn' }, icon('heart', 2)));
    if (st.phase === 'day' && p.alive && p.ready) badges.push(h('span', { class: 'badge green', title: 'Sẵn sàng bỏ phiếu' }, icon('check', 2)));
    if (st.phase === 'vote' && p.voted) badges.push(h('span', { class: 'badge green', title: 'Đã bỏ phiếu' }, icon('check', 2)));
    if (st.phase === 'vote' && p.vote === 'skip') badges.push(h('span', { class: 'badge gold', title: 'Bỏ qua' }, '—'));
    if (!p.canVote && p.alive) badges.push(h('span', { class: 'badge gold', title: 'Chú Hề: mất quyền bỏ phiếu' }, icon('cross', 2)));
    if (st.hunter === p.id) badges.push(h('span', { class: 'badge red', title: 'Đang ngắm bắn' }, icon('sword', 2)));
    if (badges.length) el.append(h('div', { class: 'badges' }, badges));
    // sắp xếp DOM
    if (el.parentNode !== g.plaza || (prev ? el.previousSibling !== prev.el : el !== g.plaza.firstChild)) {
      if (prev) prev.el.after(el); else g.plaza.prepend(el);
    }
    prev = c;
  }
  for (const [id, c] of g.cards) if (!seen.has(id)) { c.el.remove(); g.cards.delete(id); }
}

function onCard(id) {
  const st = S.st, act = st.me.act;
  if (st.me.gm) {
    let sel = S.ui.sel.includes(id) ? S.ui.sel.filter(x => x !== id) : [...S.ui.sel, id].slice(-2);
    S.ui.sel = sel; A.sfx('select'); updatePlaza(st); updateAction(st, true); return;
  }
  if (!act || !act.targets || !act.targets.includes(id) || (lockedKind(act.kind) && act.done)) return;
  const need = act.need || 1;
  let sel = S.ui.sel.slice();
  if (sel.includes(id)) sel = sel.filter(x => x !== id);
  else { sel.push(id); while (sel.length > need) sel.shift(); }
  S.ui.sel = sel;
  A.sfx('select');
  updatePlaza(st); updateAction(st, true);
}

// ---------- bảng điều khiển Quản Trò ----------
async function doGm(action, sound = 'confirm') {
  if (S.ui.busy) return;
  S.ui.busy = true;
  try { await api('gm', { action }); A.sfx(sound); } catch (e) { /* đã báo lỗi */ } finally { S.ui.busy = false; }
}
function buildGm(st) {
  const gm = st.gm, sel = S.ui.sel, one = sel.length === 1 ? sel[0] : null;
  const wins = { village: 'Dân Làng', wolf: 'Ma Sói', lovers: 'Cặp đôi', tanner: 'Kẻ Chán Đời', draw: 'Hòa' };
  const btn = (text, cls, action, enabled = true, snd) => h('button', { class: 'btn sm ' + cls, text, disabled: !enabled, onclick: () => doGm(action, snd) });
  const roleSel = h('select', { class: 'input', style: 'width:auto;display:inline-block;min-height:34px;font-size:20px;padding:2px 8px' },
    Object.values(S.cat.roles).sort((a, b) => a.order - b.order).map(r => h('option', { value: r.id, text: r.name })));
  const kids = [
    h('h3', { text: 'Bảng điều khiển Quản Trò' }),
    h('p', { class: 'muted', text: 'Bấm vào người chơi bên trên để chọn mục tiêu (tối đa 2). Người chơi vẫn có thể tự thao tác trên máy; bạn quyết định khi nào chuyển bước.' }),
    ...gm.lines.map(l => h('div', { class: 'note', text: l })),
    h('div', { class: 'btns' },
      gm.next ? h('button', { class: 'btn gold big pulse', text: gm.next, onclick: () => doGm({ type: 'next' }) }) : null),
    h('div', { class: 'btns' }, h('span', { class: 'muted', text: 'Nhảy tới:' }),
      btn('Đêm mới', 'ghost', { type: 'goto', to: 'night' }, true, 'click'), btn('Ngày thảo luận', 'ghost', { type: 'goto', to: 'day' }, true, 'click'), btn('Bỏ phiếu', 'ghost', { type: 'goto', to: 'vote' }, true, 'click'),
      h('span', { class: 'muted', text: 'Đồng hồ:' }),
      btn('60s', 'ghost', { type: 'timer', sec: 60 }, true, 'tick'), btn('120s', 'ghost', { type: 'timer', sec: 120 }, true, 'tick'), btn('Tắt', 'ghost', { type: 'timer', sec: 0 }, true, 'tick')),
    h('div', { class: 'sep' }),
    h('div', { class: 'muted', text: 'Người được chọn:' }), chips(sel),
    h('div', { class: 'btns' },
      btn('Sói cắn', 'blood', { type: 'kill', target: one, cause: 'wolf' }, !!one, 'death'),
      btn('Đầu độc', 'blood', { type: 'kill', target: one, cause: 'poison' }, !!one, 'poison'),
      btn('Treo cổ', 'blood', { type: 'lynch', target: one }, !!one, 'gavel'),
      btn('Giết', 'blood', { type: 'kill', target: one, cause: 'gm' }, !!one, 'death'),
      btn('Hồi sinh', 'green', { type: 'revive', target: one }, !!one, 'heal'),
      btn('Thợ Săn bắn', 'ghost', { type: 'shoot', target: one }, !!one && st.phase === 'hunter', 'shoot'),
      btn('Ghép cặp đôi', 'ghost', { type: 'lovers', a: sel[0], b: sel[1] }, sel.length === 2, 'love')),
    h('div', { class: 'btns' }, roleSel,
      h('button', { class: 'btn sm', text: 'Đổi vai', disabled: !one, onclick: () => doGm({ type: 'setrole', target: one, role: roleSel.value }) })),
  ];
  if (gm.win) kids.push(h('div', { class: 'sep' }), h('p', { text: `Gợi ý: phe ${wins[gm.win]} đã đủ điều kiện thắng.` }));
  kids.push(h('div', { class: 'btns' }, h('span', { class: 'muted', text: 'Kết thúc ván, phe thắng:' }),
    ['village', 'wolf', 'lovers', 'tanner'].map(w => btn(wins[w], gm.win === w ? 'gold' : 'ghost', { type: 'win', winner: w }, true, 'click'))));
  return kids;
}

// ---------- hộp hành động ----------
const SLEEP_LINES = [
  'Bạn nhắm mắt. Ngoài kia, gió hú qua những mái nhà...', 'Tiếng bước chân lạ vang lên giữa đêm. Bạn kéo chăn trùm kín đầu.',
  'Trăng đỏ như máu. Bạn cầu nguyện rồi thiếp đi.', 'Một tiếng hú xa xăm. Tim bạn đập thình thịch...'];
const sleepLine = {};

function names(ids) { return ids.map(i => (S.st.players.find(p => p.id === i) || {}).name || '?'); }
function chips(ids) { return h('div', { class: 'chosen' }, ids.length ? names(ids).map(n => h('span', { class: 'tag', text: n })) : h('span', { class: 'muted', text: '(chưa chọn ai: bấm vào người chơi bên trên)' })); }

async function doAct(action, sound = 'confirm') {
  if (S.ui.busy) return;
  S.ui.busy = true;
  try { await api('act', { action }); A.sfx(sound); } catch (e) { /* đã báo lỗi */ } finally { S.ui.busy = false; }
}

function updateAction(st, force) {
  const g = S.game, me = st.me, act = me.act;
  const key = [st.phase, st.round, st.stage, act && act.kind].join('|');
  if (key !== S.ui.actKey) {
    S.ui.actKey = key; S.ui.heal = null;
    S.ui.sel = act && act.chosen ? act.chosen.slice() : [];
  } else if (act && act.chosen && act.done && !S.ui.sel.length) S.ui.sel = act.chosen.slice();
  const sig = JSON.stringify([st.phase, st.stage, act, S.ui.sel, S.ui.heal, me.alive, st.hunter, st.winner, st.gm, st.players.map(p => [p.id, p.alive, p.role])]);
  if (sig === g.actSig && !force) return;
  g.actSig = sig;
  g.action.replaceChildren(...buildAction(st).filter(Boolean));
}

function pickUI(title, desc, st, act, label, payload, extra = []) {
  const need = act.need || 1;
  const ok = S.ui.sel.length === need;
  return [
    h('h3', { text: title }),
    h('p', { text: desc }),
    chips(S.ui.sel),
    ...extra,
    h('div', { class: 'btns' },
      h('button', { class: 'btn gold', text: act.done && !lockedKind(act.kind) ? 'Đổi lựa chọn' : label, disabled: !ok || (act.done && lockedKind(act.kind)), onclick: () => doAct(payload(S.ui.sel)) })),
    act.done ? h('p', { class: 'muted', text: lockedKind(act.kind) ? 'Bạn đã quyết định xong. Hãy chờ.' : 'Đã ghi nhận. Bạn vẫn có thể đổi ý trước khi hết giờ.' }) : null,
  ];
}

function buildAction(st) {
  const me = st.me, act = me.act, ph = st.phase;
  const role = me.role;
  if (ph === 'over') return buildEndPanel(st);
  if (me.gm) return buildGm(st);
  if (ph === 'reveal') {
    return [h('h3', { text: 'Bóng tối sắp buông xuống' }), h('p', { text: 'Hãy ghi nhớ vai trò của bạn. Khi mọi người sẵn sàng, đêm đầu tiên sẽ bắt đầu.' }),
      h('div', { class: 'btns' },
        h('button', { class: 'btn', text: 'Xem lại thẻ vai', onclick: () => showRoleCard(st, false) }),
        h('button', { class: 'btn gold', text: act && act.done ? 'Đã sẵn sàng ✓' : 'Sẵn sàng', disabled: act && act.done, onclick: () => doAct({ type: 'ready' }) }))];
  }
  if (!me.alive && !(act && act.kind === 'shoot')) {
    return [h('h3', { text: 'Bạn đã chết' }), h('p', { text: 'Linh hồn bạn lơ lửng khắp ngôi làng, thấy mọi bí mật. Bạn chỉ có thể trò chuyện với người chết. Đừng tiết lộ gì cho người sống!' })];
  }
  if (act) {
    switch (act.kind) {
      case 'wolf': {
        const mates = st.players.filter(p => p.id !== me.id && p.role && isWolfRole(p.role) && p.alive).map(p => p.name);
        const extra = [];
        if (act.canInfect) extra.push(h('div', { class: 'btns' }, h('button', { class: 'btn sm ' + (act.infect ? 'blood' : 'ghost'), text: act.infect ? 'Lời nguyền: BẬT (nạn nhân hóa Sói)' : 'Lời nguyền: tắt', onclick: () => doAct({ type: 'infect', on: !act.infect }, 'click') })));
        return pickUI(act.need > 1 ? `Săn mồi (chọn ${act.need} người)` : 'Săn mồi', `Cả bầy cùng chọn. Đồng bọn: ${mates.length ? mates.join(', ') : 'không còn ai'}. Chat ở bên phải để bàn kế.`, st, act, 'Cắn!', sel => ({ type: 'wolf', targets: sel }), extra);
      }
      case 'seer': return pickUI('Quả cầu pha lê', 'Chọn một người để biết họ có phải Ma Sói hay không.', st, act, 'Soi!', sel => ({ type: 'seer', target: sel[0] }));
      case 'guard': return pickUI('Hiệp sĩ hộ vệ', 'Chọn người được bảo vệ đêm nay (kể cả bạn). Không thể chọn người đã bảo vệ đêm trước.', st, act, 'Bảo vệ', sel => ({ type: 'guard', target: sel[0] }));
      case 'cupid': return pickUI('Mũi tên Thần Tình Yêu', 'Chọn hai người trở thành cặp đôi. Một người chết, người kia chết theo.', st, act, 'Bắn tên!', sel => ({ type: 'cupid', targets: sel }));
      case 'shoot': return pickUI('Phát bắn cuối cùng', 'Bạn sắp ngã xuống. Hãy chọn một người đi cùng bạn!', st, act, 'Bắn!', sel => ({ type: 'shoot', target: sel[0] }));
      case 'vote': {
        const r = pickUI('Lá phiếu của bạn', 'Chọn người bạn nghi là Ma Sói. Người nhiều phiếu nhất (và hơn số phiếu bỏ qua) sẽ bị treo cổ.', st, act, 'Bỏ phiếu', sel => ({ type: 'vote', target: sel[0] }));
        r.splice(r.length - 1, 0, h('div', { class: 'btns' }, h('button', { class: 'btn sm ghost' + (act.skip ? ' gold' : ''), text: act.skip ? 'Đã chọn: bỏ qua' : 'Bỏ qua lượt này', onclick: () => { S.ui.sel = []; doAct({ type: 'vote', target: 'skip' }, 'click'); } })));
        return r;
      }
      case 'peek': return [h('h3', { text: 'Khe cửa' }), h('p', { text: 'Bạn có thể hé cửa nhìn trộm bọn Sói. Biết được một tên Sói, nhưng có 35% bị phát hiện và bị cắn đêm nay!' }),
        h('div', { class: 'btns' }, h('button', { class: 'btn blood', text: act.done ? 'Bạn đã nhìn rồi' : 'Nhìn trộm', disabled: act.done, onclick: () => doAct({ type: 'peek' }, 'tick') })),
        h('p', { class: 'muted', text: act.done ? 'Xem kết quả trong Sổ tay.' : 'Hoặc cứ ngủ yên cho an toàn.' })];
      case 'witch': return buildWitch(st, act);
      case 'ready': {
        if (ph === 'day') return [h('h3', { text: 'Thảo luận' }), h('p', { text: 'Hãy tranh luận, tố cáo và bào chữa. Khi hơn nửa số người sống sẵn sàng, cuộc bỏ phiếu sẽ bắt đầu sớm.' }),
          h('div', { class: 'btns' }, h('button', { class: 'btn ' + (act.done ? 'green' : 'gold'), text: act.done ? `Sẵn sàng ✓ (${act.count}/${act.need})` : `Sẵn sàng bỏ phiếu (${act.count}/${act.need})`, onclick: () => doAct({ type: 'ready', on: !act.done }, 'click') }))];
        break;
      }
    }
  }
  if (ph === 'night') {
    const k = st.round + '' + me.id;
    sleepLine[k] = sleepLine[k] || pick(SLEEP_LINES);
    const doneMsg = act && act.done ? 'Bạn đã hành động xong. Giờ hãy chờ trời sáng...' : sleepLine[k];
    return [h('div', { class: 'sleep' }, h('div', { class: 'zz', text: 'Z z z' }), h('p', { text: doneMsg }))];
  }
  if (ph === 'hunter') return [h('h3', { text: 'Thợ săn đang ngắm bắn!' }), h('p', { text: 'Cả làng nín thở...' })];
  if (ph === 'vote') return [h('h3', { text: 'Bỏ phiếu' }), h('p', { text: me.role === 'idiot' ? 'Bạn đã mất quyền bỏ phiếu.' : 'Hãy chờ kết quả.' })];
  if (ph === 'day') return [h('h3', { text: 'Thảo luận' }), h('p', { text: 'Hãy lắng nghe và quan sát.' })];
  if (ph === 'dawn' || ph === 'shot') return [h('h3', { text: 'Bình minh' }), h('p', { text: 'Làng thức giấc. Có ai đã không bao giờ tỉnh dậy?' })];
  if (ph === 'lynch') return [h('h3', { text: 'Phán xử' }), h('p', { text: 'Sợi dây thừng đã siết lại...' })];
  return [h('p', { text: '...' })];
}

function buildWitch(st, act) {
  const victims = act.victims || [];
  const healOk = act.heal && victims.length;
  const sel = S.ui.sel[0];
  const kids = [h('h3', { text: 'Vạc thuốc' })];
  if (act.done) { kids.push(h('p', { text: 'Bạn đã pha xong. Hãy chờ trời sáng...' })); return kids; }
  kids.push(h('p', { text: victims.length ? 'Đêm nay Sói đã cắn:' : 'Đêm nay Sói không có nạn nhân nào cần cứu.' }));
  kids.push(h('div', { class: 'victims' }, victims.map(v => {
    const p = st.players.find(x => x.id === v);
    return h('button', { class: 'victim' + (S.ui.heal === v ? ' on' : ''), type: 'button', disabled: !act.heal, onclick: () => { S.ui.heal = S.ui.heal === v ? null : v; A.sfx('select'); updateAction(st, true); } },
      playerCanvas(hueOf(v), false), h('span', { text: p ? p.name : '?' }), h('b', { text: S.ui.heal === v ? 'SẼ CỨU' : act.heal ? 'bấm để cứu' : 'hết thuốc cứu' }));
  })));
  kids.push(h('p', { text: act.poison ? 'Bình độc: chọn một người trên quảng trường (hoặc bỏ trống).' : 'Bạn đã dùng hết bình độc.' }));
  if (act.poison) kids.push(chips(S.ui.sel));
  kids.push(h('div', { class: 'btns' },
    h('button', { class: 'btn gold', text: S.ui.heal || sel ? 'Dùng phép' : 'Không làm gì', onclick: () => doAct({ type: 'witch', heal: S.ui.heal || null, poison: sel || null }, S.ui.heal ? 'heal' : sel ? 'poison' : 'click') })));
  return kids;
}

function buildEndPanel(st) {
  const win = st.winners || [];
  const title = { village: 'Dân Làng chiến thắng!', wolf: 'Ma Sói chiến thắng!', lovers: 'Cặp đôi chiến thắng!', tanner: 'Kẻ Chán Đời chiến thắng!', draw: 'Không ai sống sót' }[st.winner] || 'Kết thúc';
  const sorted = st.players.slice().sort((a, b) => roleOf(a.role).order - roleOf(b.role).order);
  return [
    h('div', { class: 'endcard' },
      h('h1', { class: st.winner, text: title }),
      h('div', { class: 'sub', text: win.includes(st.me.id) ? 'Bạn đã chiến thắng!' : 'Lần sau bạn sẽ may mắn hơn...' }),
      h('div', { class: 'results' }, sorted.map(p => h('div', { class: 'rcell' + (win.includes(p.id) ? ' win' : '') + (p.alive ? '' : ' dead') },
        roleCanvas(p.role), h('div', { class: 'nm', text: p.name }), h('div', { class: 'rl ' + teamOfRole(p.role), text: roleOf(p.role).name }),
        win.includes(p.id) ? Object.assign(icon('crown', 3), { className: 'icon crown' }) : null))),
      h('div', { class: 'startbar' },
        st.me.host ? h('button', { class: 'btn gold big', text: 'Chơi ván mới', onclick: () => { A.sfx('confirm'); api('again').catch(() => {}); } }) : h('div', { class: 'hint', text: 'Chờ Chủ Làng mở ván mới...' }),
        h('button', { class: 'btn ghost', text: 'Rời làng', onclick: goHome })))];
}

function updateNotes(st) {
  const g = S.game, me = st.me;
  const sig = JSON.stringify([me.notes, st.deck, me.role, me.lover]);
  if (sig === g.noteSig) return;
  g.noteSig = sig;
  const lover = me.lover && st.players.find(p => p.id === me.lover);
  g.notes.replaceChildren(
    h('div', { class: 'ptitle', text: 'Bí mật của bạn' }),
    me.role ? h('div', { class: 'note' }, h('b', { text: roleOf(me.role).name + ': ' }), roleOf(me.role).how) : null,
    lover ? h('div', { class: 'note' }, 'Người yêu của bạn là ', h('b', { text: lover.name }), '.') : null,
    ...(me.notes.length ? me.notes.slice().reverse().map(n => h('div', { class: 'note' }, h('small', { text: n.r ? `Đêm ${n.r}: ` : '' }), n.t)) : [h('div', { class: 'note muted', text: 'Chưa có thông tin riêng nào. Kết quả soi, tin nhắn bí mật... sẽ hiện ở đây.' })]));
}

// ============================================================ THẺ VAI TRÒ / SÁCH VAI TRÒ
function showRoleCard(st, first) {
  const me = st.me; if (!me.role) return;
  const r = roleOf(me.role);
  const mates = st.players.filter(p => p.id !== me.id && p.role && isWolfRole(p.role) && isWolfRole(me.role));
  const lover = me.lover && st.players.find(p => p.id === me.lover);
  const sp = roleCanvas(me.role); sp.classList.add('big');
  const card = h('div', { class: 'ov-card rolecard ' + r.team }, h('div', { class: 'inner' },
    h('div', { class: 'team ' + r.team, text: S.cat.teams[r.team] }),
    sp,
    h('div', { class: 'rname', text: r.name }),
    h('p', { class: 'blurb', text: r.blurb }),
    h('div', { class: 'how', text: r.how }),
    mates.length ? h('div', { class: 'pack', text: 'Đồng bọn của bạn: ' + mates.map(p => p.name + ' (' + roleOf(p.role).name + ')').join(', ') }) : null,
    lover ? h('div', { class: 'pack', text: 'Người yêu của bạn: ' + lover.name }) : null,
    h('button', { class: 'btn gold big', text: first ? 'Tôi đã rõ' : 'Đóng', onclick: () => { closeOv('role'); A.sfx('confirm'); if (first && st.phase === 'reveal') api('act', { action: { type: 'ready' } }).catch(() => {}); } })));
  openOv('role', card, { dismiss: !first });
  if (first) { A.sfx('flip'); setTimeout(() => A.sfx('reveal'), 450); }
  else A.sfx('flip');
}

function openCodex() {
  const roles = Object.values(S.cat.roles).sort((a, b) => a.order - b.order);
  const card = h('div', { class: 'ov-card codex' },
    h('h2', { class: 'calm', text: 'Sách Vai Trò' }),
    h('ul', { class: 'rules' },
      h('li', { text: 'Mỗi người nhận một vai bí mật. Dân Làng muốn diệt hết Ma Sói; Ma Sói muốn số Sói bằng hoặc hơn số người còn lại.' }),
      h('li', { text: 'Ban đêm: các vai đặc biệt hành động bí mật, bầy Sói chọn nạn nhân. Ban ngày: cả làng thảo luận rồi bỏ phiếu treo cổ một người.' }),
      h('li', { text: 'Người chết không được nói chuyện với người sống, nhưng được xem tất cả (và trò chuyện với nhau ở kênh riêng).' })),
    h('div', { class: 'roles' }, roles.map(r => h('div', { class: 'rbook' }, roleCanvas(r.id), h('div', {}, h('b', { class: r.team, text: r.name }), h('span', { class: 'tag ' + r.team, text: S.cat.teams[r.team] }), h('p', { text: r.how }))))),
    h('div', { class: 'center' }, h('button', { class: 'btn gold', text: 'Đóng', onclick: () => closeOv('codex') })));
  openOv('codex', card);
}

// ============================================================ SỰ KIỆN HIỆU ỨNG
function deathCards(deaths, st) {
  const why = { wolf: 'Bị Sói xé xác', poison: 'Bị đầu độc', vote: 'Bị treo cổ', hunter: 'Bị Thợ Săn bắn', love: 'Chết vì đau khổ', gm: 'Quản Trò phán quyết' };
  return h('div', { class: 'deathlist' }, deaths.map(d => {
    const p = st.players.find(x => x.id === d.id);
    const sp = d.role ? roleCanvas(d.role) : playerCanvas(hueOf(d.id), true);
    return h('div', { class: 'dcard' + (d.role ? '' : ' gone') }, Object.assign(icon('skull', 4), { className: 'icon skull' }), sp,
      h('div', { class: 'nm', text: d.name }), d.role ? h('div', { class: 'rl ' + teamOfRole(d.role), text: roleOf(d.role).name }) : null,
      h('div', { class: 'why', text: why[d.cause] || 'Đã chết' }));
  }));
}

function playEvent(e, st) {
  const mine = st.me.id;
  switch (e.type) {
    case 'start': A.sfx('bell'); break;
    case 'night':
      closeAllOv(['role']); setRain(S.rainRound = Math.random() < 0.35);
      banner(`Đêm ${e.round}`, 'Cả làng chìm vào giấc ngủ...', 'moon'); A.sfx('night');
      if (Math.random() < 0.7) setTimeout(() => { A.sfx(Math.random() < 0.4 ? 'howl2' : 'howl'); howl(); }, 900);
      if (S.rainRound || Math.random() < 0.3) setTimeout(() => { lightning(); A.sfx('thunder'); flash(); }, 2500 + Math.random() * 6000);
      break;
    case 'dawn': {
      setRain(false); A.sfx('bell');
      banner('Bình minh', e.deaths.length ? `${e.deaths.length} người đã không thấy ánh mặt trời` : 'Một đêm yên bình', 'sun');
      setTimeout(() => {
        if (e.deaths.length) {
          const card = h('div', { class: 'ov-card' }, h('h2', { text: e.deaths.length > 1 ? 'Đêm qua có người đã chết!' : 'Đêm qua có người đã chết!' }), deathCards(e.deaths, st), h('button', { class: 'btn sm', text: 'Tiếp tục', onclick: () => closeOv('deaths') }));
          openOv('deaths', card, { pass: true, auto: 7500 });
          bloodRain(); shake(); flash('red'); A.sfx('death');
          if (e.deaths.some(d => d.id === mine)) setTimeout(() => A.sfx('lose'), 800);
        } else {
          openOv('deaths', h('div', { class: 'ov-card' }, h('h2', { class: 'calm', text: 'Một đêm yên bình' }), h('p', { text: 'Không ai thiệt mạng. Hoặc Sói đã bị chặn lại... hoặc chúng chưa đói.' }), icon('sun', 8)), { pass: true, auto: 4500 });
          sparkle(); A.sfx('heal');
        }
      }, 1300);
      break;
    }
    case 'day': closeOv('deaths'); banner(`Ngày ${e.round}`, 'Hãy thảo luận: ai là Ma Sói?', 'sun'); break;
    case 'vote': banner('Bỏ phiếu', 'Ai sẽ bị treo cổ?', 'blood'); A.sfx('gavel'); break;
    case 'lynch': {
      shake(); flash('red'); A.sfx('gavel'); setTimeout(() => A.sfx('death'), 350); bloodRain();
      const tally = Object.entries(e.tally || {}).sort((a, b) => b[1] - a[1]).map(([id, n]) => h('span', { class: 'tag' }, (st.players.find(p => p.id === id) || {}).name || '?', ' ', h('b', { text: n })));
      openOv('lynch', h('div', { class: 'ov-card' }, h('h2', { text: 'Làng đã phán xử!' }), deathCards(e.deaths, st), h('div', { class: 'tally' }, tally), h('button', { class: 'btn sm', text: 'Tiếp tục', onclick: () => closeOv('lynch') })), { pass: true, auto: 7000 });
      if (e.deaths.some(d => d.id === mine)) setTimeout(() => A.sfx('lose'), 900);
      break;
    }
    case 'nolynch': A.sfx('thud'); openOv('lynch', h('div', { class: 'ov-card' }, h('h2', { class: 'calm', text: 'Không ai bị treo cổ' }), h('p', { text: 'Làng không thống nhất được. Kẻ ác vẫn ẩn mình trong bóng tối.' })), { pass: true, auto: 5000 }); break;
    case 'idiot': {
      const p = st.players.find(x => x.id === e.who) || {};
      A.sfx('flip'); flash();
      openOv('lynch', h('div', { class: 'ov-card' }, h('h2', { class: 'calm', text: 'Đó là Chú Hề!' }), roleCanvas('idiot'), h('p', { text: `${p.name} bị treo lên giá nhưng làng tha cho hắn. Từ giờ hắn không còn quyền bỏ phiếu.` })), { pass: true, auto: 6500 });
      break;
    }
    case 'hunter': banner('Thợ Săn', 'giương nỏ trong hơi thở cuối cùng...', 'blood'); A.sfx('heartbeat'); break;
    case 'gmdeath': {
      A.sfx('death'); shake(); flash('red'); bloodRain();
      openOv('deaths', h('div', { class: 'ov-card' }, h('h2', { text: 'Quản Trò phán quyết!' }), deathCards(e.deaths, st)), { pass: true, auto: 5000 });
      break;
    }
    case 'shoot': {
      A.sfx('shoot'); setTimeout(() => A.sfx('death'), 250); shake(); flash('red'); bloodRain();
      openOv('deaths', h('div', { class: 'ov-card' }, h('h2', { text: 'Mũi tên định mệnh!' }), deathCards(e.deaths, st)), { pass: true, auto: 5000 });
      break;
    }
    case 'win': {
      setRain(false); closeAllOv(['role']);
      const won = e.winners.includes(mine);
      banner(({ village: 'Dân Làng thắng!', wolf: 'Ma Sói thắng!', lovers: 'Tình yêu thắng!', tanner: 'Kẻ Chán Đời thắng!', draw: 'Hoang tàn' })[e.winner] || 'Kết thúc', won ? 'Bạn đã chiến thắng!' : 'Ván chơi đã khép lại', e.winner === 'wolf' ? 'blood' : 'sun');
      A.sfx(won ? 'win' : 'lose'); if (e.winner === 'wolf') { howl(); setTimeout(() => A.sfx('howl2'), 600); }
      confetti(e.winner === 'wolf' ? ['#e04558', '#8a1020', '#ffb0b8'] : ['#ffd24a', '#f0a050', '#fff2c0', '#7ec8a0']);
      break;
    }
  }
}

function handleEvents(st) {
  const evs = st.events;
  if (S.lastEv === null) { S.lastEv = evs.length ? evs[evs.length - 1].id : 0; return; }
  for (const e of evs) if (e.id > S.lastEv) { S.lastEv = e.id; if (S.screen === 'game' || e.type === 'start') { try { playEvent(e, st); } catch (err) { console.error(err); } } }
}

// ============================================================ MÀU TRỜI / NHẠC theo pha
function moodFor(st) {
  switch (st.phase) {
    case 'lobby': case 'reveal': return ['lobby', 'lobby'];
    case 'night': return ['night', 'night'];
    case 'dawn': case 'shot': return ['dawn', 'day'];
    case 'day': return ['day', 'day'];
    case 'vote': case 'lynch': case 'hunter': return ['vote', 'vote'];
    case 'over': return [st.winner === 'village' ? 'village' : st.winner === 'wolf' ? 'wolf' : 'dawn', (st.winners || []).includes(st.me.id) ? 'win' : 'lose'];
    default: return ['lobby', 'lobby'];
  }
}
function applyMood(m, music) {
  document.body.className = document.body.className.replace(/mood-\S+/g, '').trim() + ' mood-' + m;
  setMood(m); A.setMusic(music);
}

// ============================================================ ĐỒNG HỒ
function timerLoop() {
  const st = S.st, g = S.game;
  if (st && g && S.screen === 'game') {
    if (st.end) {
      const now = Date.now() + S.off;
      const left = Math.max(0, st.end - now), total = Math.max(1, st.end - st.start);
      const secs = Math.ceil(left / 1000);
      g.secs.textContent = secs;
      g.bar.style.width = Math.min(100, (left / total) * 100) + '%';
      const low = secs <= 10 && ['night', 'day', 'vote', 'hunter'].includes(st.phase);
      g.hud.classList.toggle('low', low);
      document.body.classList.toggle('low-time', low && secs <= 5);
      if (low && secs !== S.tickSec && secs <= 5 && secs > 0) A.sfx('tick');
      S.tickSec = secs;
    } else { g.secs.textContent = st.phase === 'over' ? '☠' : '∞'; g.bar.style.width = st.phase === 'over' ? '0%' : '100%'; g.hud.classList.remove('low'); document.body.classList.remove('low-time'); }
  }
}
setInterval(timerLoop, 200);

// ============================================================ VÒNG ĐỜI TRẠNG THÁI
function onState(st) {
  S.off = st.now - Date.now();
  const prevPhase = S.st && S.st.phase;
  S.st = st;
  const want = st.phase === 'lobby' ? 'lobby' : 'game';
  if (S.screen !== want) {
    if (want === 'game') { closeAllOv(); buildGame(); } else { closeAllOv(); S.lobby = null; buildLobby(); S.game = null; }
    scrollTo(0, 0);
  }
  if (want === 'lobby') updateLobby(st); else updateGame(st);
  const [mood, music] = moodFor(st);
  applyMood(mood, music);
  handleEvents(st);
  // thẻ vai khi bắt đầu ván
  if (st.phase === 'reveal' && st.me.role) {
    const startEv = st.events.filter(e => e.type === 'start').pop();
    const id = startEv ? startEv.id : 'x';
    if (S.ui.revealFor !== id) { S.ui.revealFor = id; showRoleCard(st, true); }
  }
  if (st.phase === 'lobby') S.ui.revealFor = null;
}

// ============================================================ KHỞI ĐỘNG
function setupSound() {
  const b = $('#soundBtn');
  const paint = () => b.replaceChildren(icon(A.isMuted() ? 'cross' : 'bell', 3));
  paint();
  b.addEventListener('click', () => { A.unlock(); A.toggleMute(); paint(); if (!A.isMuted()) A.sfx('click'); });
  const unlock = () => { A.unlock(); removeEventListener('pointerdown', unlock); removeEventListener('keydown', unlock); };
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
}

function setupTorches() {
  const frames = torchFrames();
  const cs = ['#torchL', '#torchR'].map(s => { const c = $(s); c.width = 8; c.height = 16; return c.getContext('2d'); });
  let i = 0;
  setInterval(() => { i = (i + 1 + (Math.random() < 0.4 ? 1 : 0)) % frames.length; cs.forEach((x, k) => { x.clearRect(0, 0, 8, 16); x.drawImage(frames[(i + k) % frames.length], 0, 0); }); }, 150);
}

const app = $('#app');
async function boot() {
  startScene($('#scene'));
  initFx($('#fx'), $('#flash'), $('#app'));
  setupSound(); setupTorches();
  await loadCatalog();
  const raw = store.get('ms_ses');
  if (raw) {
    try {
      const ses = JSON.parse(raw);
      S.ses = ses;
      const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'state', ...ses }) }).then(x => x.json());
      if (r.state) {
        history.replaceState(null, '', '/' + ses.code);
        connect();
        return;
      }
    } catch (e) { /* rơi xuống trang chủ */ }
    clearSession();
  }
  buildHome();
  applyMood('lobby', 'lobby');
}
boot().catch(err => { console.error(err); app.replaceChildren(h('div', { class: 'home' }, h('div', { class: 'panel' }, h('h2', { text: 'Không tải được trò chơi' }), h('p', { text: String(err) })))); });
