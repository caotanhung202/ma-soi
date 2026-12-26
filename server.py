#!/usr/bin/env python3
"""Máy chủ Ma Sói: Đêm Huyết Nguyệt. Chỉ dùng thư viện chuẩn của Python 3.9+.

Chạy:  python server.py            (mặc định cổng 3000, đổi bằng biến PORT)
Trạng thái đẩy tới trình duyệt theo thời gian thực bằng Server-Sent Events.
"""
import json
import mimetypes
import os
import random
import re
import socket
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

import engine
from engine import Room, GameError, MIN_PLAYERS
from roles import public_catalog

ROOT = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(ROOT, 'public')
LOCK = threading.RLock()
ROOMS = {}
SUBS = {}          # code -> list[Sub]
CREATE_LOG = {}    # ip -> [timestamps]
CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

mimetypes.add_type('font/woff2', '.woff2')
mimetypes.add_type('text/javascript', '.js')


class Sub:
    def __init__(self, pid):
        self.pid = pid
        self.event = threading.Event()


def clean_name(s):
    s = re.sub(r'[\x00-\x1f\x7f<>]', '', str(s or '')).strip()
    s = ' '.join(s.split())[:16]
    if not s:
        raise GameError('Hãy nhập tên của bạn.')
    return s


def new_code():
    for _ in range(200):
        c = ''.join(random.choice(CODE_CHARS) for _ in range(4))
        if c not in ROOMS:
            return c
    raise GameError('Máy chủ đang quá tải, thử lại sau.')


def notify(room):
    for sub in SUBS.get(room.code, []):
        sub.event.set()


def auth(body):
    code = str(body.get('code', '')).upper().strip()
    room = ROOMS.get(code)
    if not room:
        raise GameError('Không tìm thấy làng này. Có thể phòng đã bị xóa.')
    p = room.get(body.get('pid'))
    if not p or p.token != body.get('token'):
        raise GameError('Phiên của bạn không hợp lệ. Hãy vào lại phòng.')
    p.seen = time.time()
    return room, p


def handle(body, ip='?'):
    op = body.get('op')
    with LOCK:
        if op == 'create':
            now = time.time()
            log = [t for t in CREATE_LOG.get(ip, []) if now - t < 60]
            if len(log) >= 8:
                raise GameError('Bạn tạo phòng quá nhanh, hãy đợi một chút.')
            log.append(now)
            CREATE_LOG[ip] = log
            room = Room(new_code())
            ROOMS[room.code] = room
            p = room.add_player(clean_name(body.get('name')))
            return dict(code=room.code, pid=p.id, token=p.token)
        if op == 'join':
            code = str(body.get('code', '')).upper().strip()
            room = ROOMS.get(code)
            if not room:
                raise GameError('Không tìm thấy làng "%s". Kiểm tra lại mã phòng.' % code)
            old = room.get(body.get('pid'))
            if old and old.token == body.get('token'):
                old.seen = time.time()
                return dict(code=room.code, pid=old.id, token=old.token)
            p = room.add_player(clean_name(body.get('name')))
            notify(room)
            return dict(code=room.code, pid=p.id, token=p.token)

        room, p = auth(body)
        res = dict(ok=True)
        if op == 'state':
            res = dict(state=room.view(p.id))
        elif op == 'leave':
            if room.phase == 'lobby':
                room.remove_player(p.id)
        elif op == 'chat':
            room.chat_post(p, body.get('text', ''))
        elif op == 'bed':
            try:
                b = int(body.get('bed'))
            except (TypeError, ValueError):
                raise GameError('Loại giường không hợp lệ.')
            if not 0 <= b <= 3:
                raise GameError('Loại giường không hợp lệ.')
            if room.phase not in ('lobby', 'over'):
                raise GameError('Chỉ đổi giường được ở phòng chờ.')
            p.bed = b
        elif op == 'gm':
            room.gm_op(p, body.get('action') or {})
        elif op == 'act':
            a = body.get('action')
            if not isinstance(a, dict):
                raise GameError('Yêu cầu không hợp lệ.')
            room.act(p, a)
        else:
            if room.host != p.id:
                raise GameError('Chỉ Chủ Làng mới làm được việc này.')
            if op == 'settings':
                if room.phase != 'lobby':
                    raise GameError('Không thể đổi cài đặt khi đang chơi.')
                room.configure(body.get('settings') or {})
            elif op == 'bot':
                try:
                    count = max(1, min(30, int(body.get('count') or 1)))
                except (TypeError, ValueError):
                    count = 1
                added = 0
                for _ in range(count):
                    try:
                        room.add_bot()
                        added += 1
                    except GameError:
                        if not added:
                            raise
                        break
            elif op == 'kick':
                t = room.get(body.get('target'))
                if room.phase != 'lobby' or not t or t.id == p.id:
                    raise GameError('Không thể loại người này.')
                room.remove_player(t.id)
            elif op == 'start':
                room.start()
            elif op == 'again':
                if room.phase != 'over':
                    raise GameError('Ván chưa kết thúc.')
                room.reset_game()
                for q in list(room.players):
                    if not q.bot and not q.connected:
                        room.remove_player(q.id)
                room.say('sys', 'Cả làng tụ họp lại cho một ván mới.')
            else:
                raise GameError('Lệnh không tồn tại.')
        room.touch()
        notify(room)
        return res


def ticker():
    while True:
        time.sleep(0.25)
        with LOCK:
            now = time.time()
            for code in list(ROOMS):
                room = ROOMS[code]
                try:
                    room.tick()
                except Exception:  # một phòng lỗi không được làm sập cả máy chủ
                    import traceback
                    traceback.print_exc()
                if room.dirty:
                    room.dirty = False
                    notify(room)
                online = sum(p.conns for p in room.players)
                idle = now - room.activity
                if (online == 0 and idle > 1800) or idle > 6 * 3600:
                    ROOMS.pop(code, None)
                    SUBS.pop(code, None)


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    server_version = 'MaSoi/2'

    def log_message(self, fmt, *args):
        pass

    # --- tiện ích
    def send_json(self, obj, status=200):
        data = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(data)

    def client_ip(self):
        fwd = self.headers.get('X-Forwarded-For')
        return fwd.split(',')[0].strip() if fwd else self.client_address[0]

    # --- POST /api
    def do_POST(self):
        if urlparse(self.path).path != '/api':
            return self.send_json(dict(error='Không tìm thấy.'), 404)
        try:
            n = int(self.headers.get('Content-Length') or 0)
            if n > 20000:
                return self.send_json(dict(error='Yêu cầu quá lớn.'), 413)
            body = json.loads(self.rfile.read(n) or b'{}')
            if not isinstance(body, dict):
                raise ValueError
        except (ValueError, json.JSONDecodeError):
            return self.send_json(dict(error='Yêu cầu không hợp lệ.'), 400)
        try:
            self.send_json(handle(body, self.client_ip()))
        except GameError as e:
            self.send_json(dict(error=str(e)), 400)
        except Exception:
            import traceback
            traceback.print_exc()
            self.send_json(dict(error='Lỗi máy chủ.'), 500)

    # --- GET
    def do_GET(self):
        u = urlparse(self.path)
        if u.path == '/api/stream':
            return self.stream(parse_qs(u.query))
        if u.path == '/api/roles':
            return self.send_json(public_catalog())
        if u.path == '/api/ping':
            return self.send_json(dict(ok=True, now=int(time.time() * 1000)))
        self.static(u.path)

    def static(self, path):
        path = '/index.html' if path in ('/', '') else path
        rel = os.path.normpath(path.lstrip('/')).replace('\\', '/')
        full = os.path.abspath(os.path.join(PUBLIC, rel))
        if not full.startswith(PUBLIC + os.sep) or not os.path.isfile(full):
            # đường dẫn dạng /ABCD mở thẳng phòng
            if re.fullmatch(r'/[A-Za-z]{4}', path):
                full = os.path.join(PUBLIC, 'index.html')
            else:
                return self.send_json(dict(error='Không tìm thấy.'), 404)
        ctype = mimetypes.guess_type(full)[0] or 'application/octet-stream'
        if ctype.startswith('text/') or ctype in ('application/javascript', 'application/json'):
            ctype += '; charset=utf-8'
        with open(full, 'rb') as f:
            data = f.read()
        self.send_response(200)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(data)))
        long_cache = path.endswith('.woff2')
        self.send_header('Cache-Control', 'public, max-age=86400' if long_cache else 'no-cache')
        self.end_headers()
        self.wfile.write(data)

    # --- SSE
    def stream(self, q):
        body = dict(code=(q.get('code') or [''])[0], pid=(q.get('pid') or [''])[0], token=(q.get('token') or [''])[0])
        sub = None
        room = None
        try:
            with LOCK:
                room, p = auth(body)
                sub = Sub(p.id)
                SUBS.setdefault(room.code, []).append(sub)
                p.conns += 1
                room.touch()
        except GameError as e:
            return self.send_json(dict(error=str(e)), 403)
        self.close_connection = True
        try:
            self.send_response(200)
            self.send_header('Content-Type', 'text/event-stream; charset=utf-8')
            self.send_header('Cache-Control', 'no-cache, no-transform')
            self.send_header('Connection', 'keep-alive')
            self.send_header('X-Accel-Buffering', 'no')
            self.end_headers()
            self.wfile.write(b'retry: 1500\n\n')
            sub.event.set()
            while True:
                fired = sub.event.wait(15)
                if fired:
                    sub.event.clear()
                    with LOCK:
                        view = room.view(sub.pid) if room.code in ROOMS else None
                    if view is None:
                        self.wfile.write(b'event: gone\ndata: {}\n\n')
                        self.wfile.flush()
                        break
                    data = json.dumps(view, ensure_ascii=False, separators=(',', ':'))
                    self.wfile.write(('event: state\ndata: %s\n\n' % data).encode('utf-8'))
                else:
                    self.wfile.write(b': ping\n\n')
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            pass
        finally:
            with LOCK:
                try:
                    SUBS.get(room.code, []).remove(sub)
                except ValueError:
                    pass
                pl = room.get(sub.pid)
                if pl:
                    pl.conns = max(0, pl.conns - 1)
                    pl.seen = time.time()
                room.touch()


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 128


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('10.255.255.255', 1))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return '127.0.0.1'


def main():
    port = int(os.environ.get('PORT', '3000'))
    threading.Thread(target=ticker, daemon=True).start()
    srv = Server(('0.0.0.0', port), Handler)
    print('\n  MA SÓI: ĐÊM HUYẾT NGUYỆT đã sẵn sàng')
    print('  Máy này      : http://localhost:%d' % port)
    print('  Cùng mạng LAN: http://%s:%d' % (lan_ip(), port))
    print('  (Nhấn Ctrl+C để dừng)\n')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print('\nĐã dừng.')


if __name__ == '__main__':
    main()
