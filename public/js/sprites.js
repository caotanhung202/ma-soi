// Toàn bộ hình ảnh pixel được vẽ bằng code: không cần tệp ảnh nào.
// Mỗi chân dung là lưới 16x16, tự động thêm viền đen và bóng đổ cho giống pixel art cổ điển.

const cache = new Map();

class Pix {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.d = new Array(w * h).fill(null);
  }
  p(x, y, c) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; return this; }
  g(x, y) { return (x >= 0 && y >= 0 && x < this.w && y < this.h) ? this.d[y * this.w + x] : null; }
  r(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.p(x + i, y + j, c); return this; }
  row(y, x0, x1, c) { for (let x = x0; x <= x1; x++) this.p(x, y, c); return this; }
  // vẽ từ chuỗi: '.' trong suốt, ký tự khác tra bảng màu
  s(x, y, rows, pal) {
    rows.forEach((line, j) => [...line].forEach((ch, i) => { if (ch !== '.' && ch !== ' ') this.p(x + i, y + j, pal[ch] || ch); }));
    return this;
  }
  // thêm viền + bóng (shade bên phải-dưới)
  finish(outline = '#0b0710') {
    const o = new Pix(this.w, this.h);
    o.d = this.d.slice();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.g(x, y)) continue;
      if (this.g(x - 1, y) || this.g(x + 1, y) || this.g(x, y - 1) || this.g(x, y + 1)) o.p(x, y, outline);
    }
    return o;
  }
  canvas(scale = 1) {
    const c = document.createElement('canvas');
    c.width = this.w * scale; c.height = this.h * scale;
    const x = c.getContext('2d');
    this.d.forEach((col, i) => {
      if (!col) return;
      x.fillStyle = col;
      x.fillRect((i % this.w) * scale, ((i / this.w) | 0) * scale, scale, scale);
    });
    return c;
  }
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = v => Math.max(0, Math.min(255, Math.round(v * f)));
  const r = ch(n >> 16), g = ch((n >> 8) & 255), b = ch(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

// ------------------------------------------------------------ chân dung vai trò
const SKIN = '#e8b98a', SKIN_D = '#b9835c', EYE = '#150d12', WHITE = '#efe6d2';

function bust(P, cloak, opts = {}) {
  const skin = opts.skin || SKIN, skinD = shade(skin, 0.78);
  const cd = shade(cloak, 0.7), cl = shade(cloak, 1.25);
  // vai và áo choàng
  P.r(2, 11, 12, 5, cloak);
  P.r(1, 13, 14, 3, cloak);
  P.r(2, 11, 1, 5, cl); P.r(3, 11, 1, 1, cl);
  P.r(12, 12, 2, 4, cd); P.r(11, 14, 3, 2, cd);
  P.row(11, 6, 9, cd);
  // cổ
  P.r(7, 10, 2, 1, skinD);
  // đầu
  P.r(5, 4, 6, 6, skin);
  P.r(4, 5, 1, 4, skin); P.r(11, 5, 1, 4, skin);
  P.r(10, 5, 1, 5, skinD); P.r(11, 6, 1, 3, skinD);
  P.row(9, 5, 10, skinD);
  if (!opts.noFace) {
    P.p(6, 6, opts.eye || EYE); P.p(9, 6, opts.eye || EYE);
    P.p(7, 8, skinD); P.p(8, 8, skinD);
  }
}

function hood(P, c, open = true) {
  const d = shade(c, 0.65), l = shade(c, 1.3);
  P.row(2, 6, 9, c); P.row(3, 5, 10, c); P.row(4, 4, 11, c);
  P.p(5, 2, d); P.p(10, 2, d);
  P.r(3, 5, 2, 7, c); P.r(11, 5, 2, 7, c);
  P.r(3, 5, 1, 6, l); P.r(12, 6, 1, 5, d);
  P.row(4, 5, 10, d);
  P.row(3, 6, 8, l);
  if (!open) P.r(5, 4, 6, 6, c);
}

const draw = {
  villager(P) {
    // dân làng hiền lành: má hồng, mắt to long lanh, nụ cười dịu, vầng sáng nhỏ trên đầu
    bust(P, '#9a7650', { skin: '#f6d2ac', noFace: true });
    P.row(11, 6, 9, '#f4ecd8'); P.row(12, 7, 8, '#f4ecd8');            // cổ áo trắng
    // tóc mái
    P.row(5, 4, 11, '#6a4428'); P.p(4, 6, '#6a4428'); P.p(11, 6, '#6a4428');
    P.p(7, 5, '#8a5c38'); P.p(8, 5, '#8a5c38');
    // mũ cói nhỏ
    P.row(4, 3, 12, '#b88a38'); P.row(3, 4, 11, '#e5c370'); P.row(2, 5, 10, '#f0d484'); P.row(1, 6, 9, '#e5c370');
    P.p(10, 3, '#ff8fb0'); P.p(11, 3, '#fff2f6'); P.p(11, 2, '#ff8fb0'); // bông hoa trên mũ
    // đôi mắt to có điểm sáng
    P.p(5, 6, '#fff'); P.p(6, 6, EYE); P.p(5, 7, EYE); P.p(6, 7, EYE);
    P.p(9, 6, '#fff'); P.p(10, 6, EYE); P.p(9, 7, EYE); P.p(10, 7, EYE);
    // má hồng và nụ cười
    P.p(4, 8, '#ff9aa8'); P.p(11, 8, '#ff9aa8'); P.p(5, 8, '#f9b4b0'); P.p(10, 8, '#f9b4b0');
    P.p(7, 8, '#c25a5a'); P.p(8, 8, '#c25a5a');
    // bó lúa mì
    P.r(1, 7, 1, 8, '#8a6a3a');
    P.p(1, 3, '#ffd24a'); P.p(0, 4, '#ffd24a'); P.p(2, 4, '#ffd24a'); P.p(1, 5, '#ffd24a'); P.p(0, 6, '#f0b830'); P.p(2, 6, '#f0b830');
    // vầng sáng
    P.row(0, 6, 9, '#ffe58a'); P.p(5, 1, '#ffe58a'); P.p(10, 1, '#ffe58a');
    P.row(1, 6, 9, '#e5c370');
  },
  seer(P) {
    bust(P, '#4b2a7a');
    hood(P, '#5d3699');
    // mắt thứ ba phát sáng
    P.p(7, 4, '#ffe27a'); P.p(8, 4, '#ffe27a'); P.p(7, 3, '#fff6c8'); P.p(8, 3, '#fff6c8');
    P.p(6, 6, '#8cf'); P.p(9, 6, '#8cf');
    // quả cầu
    P.r(11, 11, 4, 4, '#6fd6ff'); P.r(12, 11, 2, 1, '#cff4ff'); P.p(11, 12, '#cff4ff');
    P.r(10, 14, 6, 2, '#3a2a1a'); P.p(14, 13, '#2a8cc0'); P.p(13, 14, '#2a8cc0');
  },
  guard(P) {
    bust(P, '#6d7480');
    // mũ sắt
    P.row(2, 6, 9, '#aeb6c2'); P.row(3, 4, 11, '#aeb6c2'); P.row(4, 4, 11, '#8892a0');
    P.r(4, 5, 1, 3, '#8892a0'); P.r(11, 5, 1, 3, '#6a7380');
    P.p(7, 1, '#c33'); P.p(8, 1, '#c33'); P.p(7, 0, '#e55'); P.p(8, 0, '#a22');
    P.r(7, 3, 2, 3, '#c9d0da');
    // khiên
    P.r(0, 9, 5, 5, '#8a2a2a'); P.r(1, 14, 3, 1, '#8a2a2a'); P.r(2, 15, 1, 1, '#8a2a2a');
    P.r(2, 9, 1, 6, '#e0c060'); P.r(0, 11, 5, 1, '#e0c060');
    P.r(0, 9, 5, 1, '#c9d0da'); P.r(0, 9, 1, 5, '#c9d0da');
  },
  hunter(P) {
    bust(P, '#3d6a3a');
    // mũ nhọn xanh + lông vũ
    P.row(3, 4, 11, '#2f5a2e'); P.row(4, 4, 11, '#244a24'); P.row(2, 5, 10, '#3d7a3a'); P.row(1, 6, 9, '#3d7a3a');
    P.r(10, 0, 1, 3, '#d33'); P.r(11, 1, 1, 2, '#e55'); P.p(12, 2, '#d33');
    P.r(4, 5, 1, 2, '#244a24'); P.r(11, 5, 1, 2, '#244a24');
    // nỏ
    P.r(10, 12, 6, 1, '#6b4a2a'); P.r(13, 10, 1, 5, '#8a6a3a'); P.p(12, 10, '#ccc'); P.p(12, 14, '#ccc');
    P.p(14, 12, '#ccc'); P.p(15, 12, '#ddd');
    P.r(1, 11, 2, 5, '#4a3020'); P.p(1, 10, '#e6d8a8'); P.p(2, 10, '#e6d8a8');
  },
  witch(P) {
    bust(P, '#2d4a3a', { skin: '#8fc78a', eye: '#ffe27a' });
    // mũ phù thủy
    P.row(3, 2, 13, '#2a1a40'); P.row(4, 3, 12, '#3b2760');
    P.row(2, 5, 10, '#3b2760'); P.row(1, 6, 9, '#3b2760'); P.row(0, 7, 8, '#2a1a40'); P.p(9, 0, '#2a1a40'); P.p(10, 1, '#2a1a40');
    P.row(3, 5, 10, '#d9a52e');
    P.row(4, 5, 10, '#2a1a40');
    // tóc
    P.r(3, 5, 2, 5, '#1f2a1f'); P.r(11, 5, 2, 5, '#1f2a1f');
    // bình thuốc
    P.r(12, 10, 3, 4, '#b04ad0'); P.r(12, 14, 3, 1, '#b04ad0'); P.r(13, 9, 1, 1, '#caa'); P.p(13, 8, '#6b4a2a');
    P.p(12, 10, '#e9a4ff'); P.p(12, 11, '#e9a4ff'); P.p(14, 12, '#7a2a95');
    P.p(13, 7, '#9f9'); P.p(14, 6, '#cfc');
  },
  cupid(P) {
    bust(P, '#d9889a');
    // tóc vàng xoăn + vòng hào quang
    P.r(4, 3, 8, 2, '#f1d36a'); P.r(3, 4, 2, 6, '#f1d36a'); P.r(11, 4, 2, 6, '#e0b84a');
    P.row(2, 6, 9, '#f1d36a'); P.row(5, 5, 10, '#e8c458');
    P.row(0, 5, 10, '#fff1a0'); P.p(4, 1, '#fff1a0'); P.p(11, 1, '#fff1a0');
    // cánh
    P.r(0, 8, 3, 3, '#f4f0ff'); P.r(0, 10, 2, 2, '#d6d0ee'); P.r(13, 8, 3, 3, '#f4f0ff'); P.r(14, 10, 2, 2, '#d6d0ee');
    // cung tên tim
    P.r(12, 12, 1, 4, '#8a5a2a'); P.p(13, 13, '#e33'); P.p(14, 13, '#e33'); P.p(13, 12, '#f66'); P.p(14, 14, '#c22');
  },
  littlegirl(P) {
    bust(P, '#c0282d');
    hood(P, '#d83a3a');
    P.r(4, 8, 1, 2, '#5a3a22'); P.r(11, 8, 1, 2, '#5a3a22');
    P.p(6, 6, '#2a6'); P.p(9, 6, '#2a6');
    P.p(5, 8, '#f0908a'); P.p(10, 8, '#f0908a');
    // giỏ bánh
    P.r(11, 11, 5, 4, '#9a6a34'); P.r(11, 11, 5, 1, '#c8914a'); P.p(12, 10, '#e8c070'); P.p(14, 10, '#e8c070'); P.p(13, 9, '#e8c070');
    P.p(12, 12, '#7a4a20'); P.p(14, 13, '#7a4a20');
  },
  elder(P) {
    bust(P, '#8a8478', { skin: '#dcb08a' });
    // tóc râu bạc
    P.r(4, 3, 8, 2, '#eeeeee'); P.r(3, 4, 2, 7, '#eeeeee'); P.r(11, 4, 2, 7, '#cfcfcf'); P.row(2, 6, 9, '#eeeeee');
    P.r(5, 8, 6, 3, '#f2f2f2'); P.r(6, 11, 4, 2, '#e0e0e0'); P.r(7, 13, 2, 1, '#cfcfcf');
    P.p(7, 8, '#dcb08a'); P.p(8, 8, '#dcb08a');
    P.p(6, 5, '#ddd'); P.p(9, 5, '#ddd');
    // gậy
    P.r(14, 7, 1, 9, '#6b4a2a'); P.r(13, 6, 3, 1, '#8a6a3a'); P.p(15, 7, '#8a6a3a');
  },
  idiot(P) {
    bust(P, '#d6a02c');
    // mũ hề hai sừng có chuông
    P.row(4, 4, 11, '#2c6bd6'); P.row(3, 4, 11, '#d63a3a');
    P.r(3, 2, 2, 2, '#2c6bd6'); P.r(2, 1, 2, 2, '#2c6bd6'); P.r(1, 0, 2, 2, '#2c6bd6'); P.p(0, 0, '#ffe27a');
    P.r(11, 2, 2, 2, '#d63a3a'); P.r(12, 1, 2, 2, '#d63a3a'); P.r(13, 0, 2, 2, '#d63a3a'); P.p(15, 0, '#ffe27a');
    P.r(6, 2, 4, 2, '#d63a3a'); P.p(7, 1, '#2c6bd6'); P.p(8, 1, '#2c6bd6');
    // cười
    P.r(6, 8, 4, 1, '#c33'); P.p(5, 7, '#c33'); P.p(10, 7, '#c33');
    P.p(5, 6, '#f08080'); P.p(10, 6, '#f08080');
    // áo hai màu
    P.r(8, 12, 6, 4, '#2c6bd6'); P.p(8, 11, '#2c6bd6');
  },
  werewolf(P) {
    const f = '#7c7c88', fd = '#55555f', fl = '#a4a4b2';
    P.r(2, 11, 12, 5, '#3b2a2a'); P.r(1, 13, 14, 3, '#3b2a2a'); P.r(2, 11, 1, 5, '#5a4040');
    P.r(12, 12, 2, 4, '#241818');
    P.r(4, 11, 8, 2, fd);
    // đầu sói
    P.r(4, 4, 8, 7, f); P.r(3, 5, 1, 4, f); P.r(12, 5, 1, 4, fd);
    // tai
    P.r(3, 1, 2, 4, f); P.r(4, 0, 1, 2, f); P.r(11, 1, 2, 4, fd); P.r(11, 0, 1, 2, fd);
    P.p(4, 2, '#d68a9a'); P.p(4, 3, '#d68a9a'); P.p(11, 2, '#8a5560'); P.p(11, 3, '#8a5560');
    // mõm
    P.r(5, 8, 6, 3, fl); P.r(6, 10, 4, 1, fl);
    P.p(7, 8, '#150d12'); P.p(8, 8, '#150d12');
    // mắt đỏ sáng
    P.r(5, 6, 2, 1, '#ff2a2a'); P.r(9, 6, 2, 1, '#ff2a2a'); P.p(6, 6, '#ffd0d0'); P.p(9, 6, '#ffd0d0');
    P.r(5, 5, 2, 1, fd); P.r(9, 5, 2, 1, fd);
    // nanh
    P.p(6, 11, WHITE); P.p(9, 11, WHITE); P.p(6, 12, WHITE); P.p(9, 12, WHITE);
    P.r(7, 11, 2, 1, '#8a1a2a');
  },
  alpha(P) {
    const f = '#2e2a38', fd = '#1a1822', fl = '#575266';
    P.r(2, 11, 12, 5, '#5a1a1a'); P.r(1, 13, 14, 3, '#5a1a1a'); P.r(2, 11, 1, 5, '#8a2a2a');
    P.r(12, 12, 2, 4, '#3a0e0e');
    // gai cổ
    P.p(3, 11, '#c9c9d4'); P.p(5, 10, '#c9c9d4'); P.p(10, 10, '#c9c9d4'); P.p(12, 11, '#c9c9d4');
    P.r(4, 11, 8, 2, fd);
    P.r(4, 4, 8, 7, f); P.r(3, 5, 1, 4, f); P.r(12, 5, 1, 4, fd);
    P.r(3, 0, 2, 5, f); P.r(4, 0, 1, 1, fd); P.r(11, 0, 2, 5, fd); P.r(11, 0, 1, 1, f);
    P.p(4, 2, '#a02a3a'); P.p(4, 3, '#a02a3a');
    P.r(5, 8, 6, 3, fl); P.r(6, 10, 4, 1, fl);
    P.p(7, 8, '#000'); P.p(8, 8, '#000');
    P.r(5, 6, 2, 1, '#ffb02a'); P.r(9, 6, 2, 1, '#ffb02a'); P.p(6, 6, '#fff3c0'); P.p(9, 6, '#fff3c0');
    P.r(5, 5, 2, 1, fd); P.r(9, 5, 2, 1, fd);
    // vết sẹo
    P.p(10, 4, '#a02a3a'); P.p(10, 5, '#d44'); P.p(9, 6, '#a02a3a'); P.p(10, 7, '#a02a3a');
    P.p(6, 11, WHITE); P.p(9, 11, WHITE); P.p(6, 12, WHITE); P.p(9, 12, WHITE); P.r(7, 11, 2, 1, '#8a1a2a');
    // vương miện gai
    P.p(6, 3, '#e0b030'); P.p(8, 3, '#e0b030'); P.p(7, 2, '#ffd860');
  },
  cub(P) {
    const f = '#b6a28a', fd = '#8a7660', fl = '#d8c8b0';
    P.r(3, 12, 10, 4, '#7a5a3a'); P.r(2, 14, 12, 2, '#7a5a3a'); P.r(3, 12, 1, 4, '#9a7a52');
    P.r(4, 6, 8, 6, f); P.r(3, 7, 1, 3, f); P.r(12, 7, 1, 3, fd);
    P.r(3, 3, 3, 4, f); P.r(4, 2, 1, 2, f); P.r(10, 3, 3, 4, fd); P.r(11, 2, 1, 2, fd);
    P.p(4, 4, '#e8a0b0'); P.p(4, 5, '#e8a0b0'); P.p(11, 4, '#b07080'); P.p(11, 5, '#b07080');
    P.r(5, 9, 6, 3, fl);
    P.p(7, 9, '#150d12'); P.p(8, 9, '#150d12');
    P.r(5, 7, 2, 2, '#150d12'); P.r(9, 7, 2, 2, '#150d12'); P.p(5, 7, '#fff'); P.p(9, 7, '#fff'); P.p(6, 8, '#ff5a5a'); P.p(10, 8, '#ff5a5a');
    P.p(6, 12, WHITE); P.p(9, 12, WHITE);
    P.p(4, 9, '#f0a0a0'); P.p(11, 9, '#f0a0a0');
  },
  tanner(P) {
    bust(P, '#54504c', { skin: '#a8b0a0', eye: '#50ff90' });
    hood(P, '#3a3836');
    P.p(6, 6, '#50ff90'); P.p(9, 6, '#50ff90');
    P.r(6, 8, 4, 1, '#1a1a1a'); P.p(5, 9, '#1a1a1a'); P.p(10, 9, '#1a1a1a');
    // thòng lọng
    P.r(7, 10, 2, 5, '#c9a96a'); P.r(6, 12, 4, 1, '#c9a96a'); P.r(6, 13, 1, 2, '#a98a4a'); P.r(9, 13, 1, 2, '#a98a4a');
    P.p(7, 11, '#a98a4a'); P.p(8, 12, '#a98a4a');
    P.p(2, 3, '#50ff90'); P.p(13, 5, '#50ff90');
  },
  unknown(P, col = '#4a4a5c') {
    bust(P, col, { noFace: true });
    hood(P, col, false);
    P.r(5, 5, 6, 5, '#0b0710'); P.r(4, 6, 1, 3, '#0b0710'); P.r(11, 6, 1, 3, '#0b0710');
    P.r(5, 6, 2, 1, '#ffe27a'); P.r(9, 6, 2, 1, '#ffe27a');
  },
};

// Đứa trẻ làng ngây thơ: mỗi người một kiểu tóc và màu áo riêng (theo hue)
const HAIRS = ['#6a4428', '#c9822e', '#2e2a3a', '#a85a32', '#e0b04a', '#4a3a5a'];
function kid(P, hue, dead) {
  const style = Math.floor(hue / 7) % 3;
  const hair = dead ? '#9a98a6' : HAIRS[Math.floor(hue / 11) % HAIRS.length];
  const cloth = dead ? '#8a8896' : hsl(hue, 48, 52);
  const skin = dead ? '#e4dcd8' : '#f6d2ac';
  bust(P, cloth, { skin, noFace: true });
  P.row(11, 6, 9, '#f4ecd8'); P.row(12, 7, 8, '#f4ecd8');
  const hl = shade(hair, 1.3);
  P.row(3, 5, 10, hair); P.row(4, 4, 11, hair); P.row(5, 4, 11, hair);
  P.p(5, 3, hl); P.p(6, 3, hl);
  P.p(7, 5, skin); P.p(8, 5, skin);
  P.p(4, 6, hair); P.p(11, 6, hair); P.p(4, 7, hair); P.p(11, 7, hair);
  if (style === 1) {
    P.r(2, 6, 2, 4, hair); P.r(12, 6, 2, 4, hair); P.p(2, 10, hl); P.p(13, 10, hl);
    P.p(3, 5, dead ? '#ccc' : '#ff8fb0'); P.p(12, 5, dead ? '#ccc' : '#ff8fb0');
  } else if (style === 2) {
    P.r(6, 1, 4, 2, hair); P.p(6, 1, hl); P.p(7, 1, hl);
    P.p(10, 2, dead ? '#ccc' : '#ff8fb0'); P.p(11, 2, dead ? '#ccc' : '#ff8fb0');
  } else {
    P.p(4, 3, hair); P.p(11, 3, hair); P.p(8, 2, hair); P.p(7, 2, hair);
  }
  if (dead) {
    P.row(6, 5, 6, EYE); P.row(6, 9, 10, EYE);
    P.row(0, 5, 10, '#ffe58a');
    P.p(7, 8, '#c28a8a'); P.p(8, 8, '#c28a8a');
  } else {
    P.p(5, 6, '#fff'); P.p(6, 6, EYE); P.p(5, 7, EYE); P.p(6, 7, EYE);
    P.p(9, 6, '#fff'); P.p(10, 6, EYE); P.p(9, 7, EYE); P.p(10, 7, EYE);
    P.p(4, 8, '#ff9aa8'); P.p(11, 8, '#ff9aa8'); P.p(5, 8, '#f9b4b0'); P.p(10, 8, '#f9b4b0');
    P.p(7, 8, '#c25a5a'); P.p(8, 8, '#c25a5a');
  }
}

// Bản vẽ người chơi chưa lộ vai: trẻ làng dễ thương với màu riêng mỗi người
export function playerSprite(hue, dead = false) {
  const key = 'p:' + hue + ':' + dead;
  if (cache.has(key)) return cache.get(key);
  const P = new Pix(18, 18);
  const inner = new Pix(16, 16);
  kid(inner, hue, dead);
  blit(P, inner.finish());
  const c = P.canvas(1);
  cache.set(key, c);
  return c;
}

function hsl(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const x = v => Math.round(v * 255).toString(16).padStart(2, '0');
  return '#' + x(f(0)) + x(f(8)) + x(f(4));
}

function blit(P, src, ox = 1, oy = 1) {
  src.d.forEach((c, i) => { if (c) P.p(ox + (i % src.w), oy + ((i / src.w) | 0), c); });
}

export function roleSprite(role) {
  const key = 'r:' + role;
  if (cache.has(key)) return cache.get(key);
  const inner = new Pix(16, 16);
  (draw[role] || draw.unknown)(inner);
  const P = new Pix(18, 18);
  blit(P, inner.finish());
  cache.set(key, P);
  return P;
}

// ------------------------------------------------------------ biểu tượng nhỏ 8x8
const ICONS = {
  skull: ['..WWWW..', '.WWWWWW.', 'WWWWWWWW', 'WKKWWKKW', 'WKKWWKKW', '.WWKKWW.', '..WWWW..', '..W.W.W.'],
  heart: ['.RR..RR.', 'RRRRRRRR', 'RHRRRRRR', 'RRRRRRRR', '.RRRRRR.', '..RRRR..', '...RR...', '........'],
  moon: ['...YYY..', '..YY....', '.YY.....', '.YY.....', '.YY.....', '..YY....', '...YYY..', '........'],
  sun: ['Y..Y..Y.', '.Y.YY.Y.', '..YYYY..', 'YYYYYYYY', '..YYYY..', '.Y.YY.Y.', 'Y..Y..Y.', '........'],
  potion: ['..BB....', '...C....', '..CCC...', '.CGGGC..', 'CGGGGGC.', 'CGGGGGC.', '.CCCCC..', '........'],
  fang: ['WW....WW', 'WWW..WWW', '.WW..WW.', '.WW..WW.', '..W..W..', '..W..W..', '........', '........'],
  shield: ['CCCCCCCC', 'CWWRRWWC', 'CWWRRWWC', 'CRRRRRRC', '.CRRRRC.', '.CCRRCC.', '..CCCC..', '........'],
  crown: ['Y..YY..Y', 'YY.YY.YY', 'YYYYYYYY', 'YRYYYYRY', 'YYYYYYYY', '.YYYYYY.', '........', '........'],
  eye: ['........', '..WWWW..', '.WWBBWW.', 'WWBKKBWW', '.WWBBWW.', '..WWWW..', '........', '........'],
  paw: ['.W.WW.W.', '.W.WW.W.', '..W..W..', '.WWWWWW.', 'WWWWWWWW', 'WWWWWWWW', '.WW..WW.', '........'],
  vote: ['..WWWW..', '.W....W.', '.W.RR.W.', '.W.RR.W.', '.W....W.', 'WWWWWWWW', 'W......W', 'WWWWWWWW'],
  bell: ['...YY...', '..YYYY..', '.YYYYYY.', '.YYYYYY.', 'YYYYYYYY', 'YYYYYYYY', '........', '...KK...'],
  star: ['...YY...', '...YY...', 'YYYYYYYY', '.YYYYYY.', '..YYYY..', '.YY..YY.', '........', '........'],
  chat: ['WWWWWWWW', 'W......W', 'W.W.W..W', 'W......W', 'WWWWWWWW', '..WW....', '...W....', '........'],
  flame: ['...O....', '..OO....', '..OOO...', '.OOYOO..', '.OYYYO..', '.OYYYO..', '..OYO...', '........'],
  scroll: ['.WWWWWW.', 'WW....WW', '.W.WW.W.', '.W....W.', '.W.WW.W.', 'WW....WW', '.WWWWWW.', '........'],
  check: ['........', '......GG', '.....GG.', 'GG..GG..', '.GGGG...', '..GG....', '........', '........'],
  cross: ['RR....RR', '.RR..RR.', '..RRRR..', '...RR...', '..RRRR..', '.RR..RR.', 'RR....RR', '........'],
  sword: ['......WW', '.....WW.', '....WW..', 'Y..WW...', '.YWW....', '..YY....', '.B.Y....', 'B.......'],
  rope: ['..BBBB..', '..B..B..', '..BBBB..', '...BB...', '..B..B..', '..BBBB..', '...BB...', '........'],
};
const ICON_PAL = { W: '#efe6d2', K: '#0b0710', R: '#d83a4a', H: '#ffa0a8', Y: '#ffd24a', B: '#9a6a34', C: '#8a93a0', G: '#6ad46a', O: '#e8641e' };

export function icon(name, scale = 2, pal = {}) {
  const key = 'i:' + name + ':' + scale + ':' + JSON.stringify(pal);
  if (!cache.has(key)) {
    const P = new Pix(8, 8);
    P.s(0, 0, ICONS[name] || ICONS.skull, { ...ICON_PAL, ...pal });
    cache.set(key, P.canvas(scale));
  }
  const c = copyCanvas(cache.get(key));   // cloneNode không sao chép nội dung canvas
  c.className = 'icon';
  return c;
}

function copyCanvas(src) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

// Trả về <canvas> pixel-art sẵn dùng (kích thước 18x18, phóng bằng CSS)
export function roleCanvas(role) {
  const c = roleSprite(role).canvas(1);
  c.classList.add('sprite');
  return c;
}
export function playerCanvas(hue, dead) {
  const c = copyCanvas(playerSprite(hue, dead));
  c.classList.add('sprite');
  return c;
}

// Cây đuốc, nến, vv... cho trang trí giao diện
export function torchFrames() {
  const frames = [];
  for (let f = 0; f < 3; f++) {
    const P = new Pix(8, 16);
    P.r(3, 8, 2, 8, '#5a3a22'); P.r(2, 7, 4, 2, '#8a8a96'); P.p(2, 7, '#c9c9d4');
    const flame = [
      ['...OO...', '..OYYO..', '.OYYYYO.', '.OYWWYO.', '..OYYO..', '...OO...'],
      ['..O.O...', '..OYYO..', '.OYYYYO.', '.OYWWYO.', '..OYYO..', '...OO...'],
      ['....O...', '..OOYO..', '.OYYYYO.', '.OYWWYO.', '..OYYO..', '...OO...'],
    ][f];
    P.s(0, 1, flame, { O: '#e8641e', Y: '#ffd24a', W: '#fff6d0' });
    frames.push(P.finish().canvas(1));
  }
  return frames;
}

export const ROLE_IDS = Object.keys(draw).filter(k => k !== 'unknown');
