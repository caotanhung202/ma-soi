"""Luật chơi Ma Sói. Toàn bộ trạng thái nằm ở máy chủ; trình duyệt chỉ nhận bản `view` đã giấu thông tin."""
import random
import secrets
import time

from roles import ROLES, WOLF_ROLES, build_deck, DECK_BY_ID

clock = time.time  # có thể thay bằng đồng hồ giả khi mô phỏng

MIN_PLAYERS = 5
MAX_PLAYERS = 30
NIGHT_MIN = 10          # đêm không bao giờ kết thúc sớm hơn (giấu việc ai đã chết/vắng)
REVEAL_SEC = 14
DAWN_SEC = 8
LYNCH_SEC = 8
WITCH_SEC = 25
HUNTER_SEC = 25

DEFAULTS = dict(
    deck='magic', custom=['seer', 'witch', 'hunter', 'cupid', 'guard'],
    night_sec=45, day_sec=120, vote_sec=45,
    reveal_roles=True, public_votes=True, gm=False,
)
LIMITS = dict(night_sec=(20, 120), day_sec=(20, 400), vote_sec=(15, 120))

BOT_NAMES = ['Aldric', 'Brunhilde', 'Cedric', 'Dagna', 'Edmund', 'Freya', 'Godric', 'Hilda', 'Isolde', 'Jorund',
             'Kael', 'Lenora', 'Morgan', 'Nimue', 'Osric', 'Petra', 'Quentin', 'Rowena', 'Sigurd', 'Thorne',
             'Ulric', 'Vesper', 'Wulfric', 'Ysolde', 'Zephyr', 'Gareth', 'Elspeth', 'Merrick', 'Sybil', 'Tristan']
BOT_LINES = [
    'Tôi thấy {n} đáng ngờ lắm...', 'Đêm qua tôi nghe tiếng hú ngay sau nhà.', 'Tiên Tri đâu? Lộ diện đi!',
    'Tôi chỉ là dân thường thôi, thề có Chúa.', '{n}, sao bạn im lặng từ nãy giờ?', 'Đừng vội, hãy suy nghĩ kỹ đã.',
    'Tôi bỏ phiếu cho {n}. Ai đồng ý?', 'Ánh mắt của {n} cứ lảng tránh...', 'Chúng ta không thể tha cho bất kỳ ai nữa.',
    'Cẩn thận, Sói đang ở giữa chúng ta.', 'Hmm... {n} nói chuyện nghe rất giống Sói.',
]


class GameError(Exception):
    pass


def is_wolf(p):
    return p.role in WOLF_ROLES


class Player:
    def __init__(self, name, bot=False):
        self.id = secrets.token_hex(4)
        self.token = secrets.token_hex(12)
        self.name = name
        self.bot = bot
        self.conns = 0
        self.seen = clock()
        self.last_chat = 0.0
        self.next_at = 0.0
        self.bed = 0               # loại giường: 0 rơm, 1 gỗ, 2 hoàng gia, 3 võng
        self.reset()

    def reset(self):
        self.alive = True
        self.role = None
        self.revealed = False
        self.lover = None
        self.ready = False
        self.vote = None          # None | 'skip' | player id
        self.can_vote = True
        self.notes = []
        self.known_wolves = set()  # trí nhớ của bot
        self.known_safe = set()

    @property
    def connected(self):
        return self.bot or self.conns > 0


class Room:
    def __init__(self, code):
        self.code = code
        self.players = []
        self.host = None
        self.settings = dict(DEFAULTS)
        self.created = clock()
        self.activity = clock()
        self.dirty = True
        self.chat = []
        self.chat_seq = 0
        self.events = []
        self.event_seq = 0
        self.gm = None
        self.reset_game()

    # ------------------------------------------------------------------ tiện ích
    def reset_game(self):
        if self.gm:
            self.players.insert(0, self.gm)
            self.gm = None
        self.resume = None
        self.phase = 'lobby'
        self.phase_start = clock()
        self.phase_end = 0
        self.round = 0
        self.deck = []
        self.winner = None
        self.forced_winner = None
        self.night = None
        self.hunters = []
        self.hunter_cur = None
        self.hunter_after = 'day'
        self.heal_left = True
        self.poison_left = True
        self.elder_used = False
        self.alpha_used = False
        self.cub_revenge = False
        self.last_guard = None
        self.last_votes = {}
        for p in self.players:
            p.reset()

    def get(self, pid):
        for p in self.players:
            if p.id == pid:
                return p
        if self.gm and self.gm.id == pid:
            return self.gm
        return None

    def alive(self):
        return [p for p in self.players if p.alive]

    def humans(self):
        return [p for p in self.players if not p.bot]

    def touch(self):
        self.dirty = True
        self.activity = clock()

    def say(self, ch, text, frm=None):
        self.chat_seq += 1
        p = self.get(frm) if frm else None
        self.chat.append(dict(id=self.chat_seq, ts=int(clock() * 1000), ch=ch,
                              frm=frm, name=p.name if p else None, text=text))
        if len(self.chat) > 400:
            self.chat = self.chat[-300:]
        self.touch()

    def event(self, type_, **kw):
        self.event_seq += 1
        self.events.append(dict(id=self.event_seq, type=type_, round=self.round, **kw))
        self.events = self.events[-24:]
        self.touch()

    def note(self, p, text):
        p.notes.append(dict(r=self.round, t=text))
        self.touch()

    def set_phase(self, name, secs):
        if self.gm:
            secs = 0
        self.phase = name
        self.phase_start = clock()
        self.phase_end = clock() + secs if secs else 0
        for p in self.players:
            p.ready = False
            if name in ('night', 'day', 'vote', 'hunter'):
                p.next_at = clock() + random.uniform(1.5, max(3.0, secs * 0.55))
        self.touch()

    # ------------------------------------------------------------------ phòng chờ
    def add_player(self, name, bot=False):
        if self.phase != 'lobby':
            raise GameError('Ván đã bắt đầu, không thể vào thêm.')
        if len(self.players) >= MAX_PLAYERS:
            raise GameError('Làng đã đầy (tối đa %d người).' % MAX_PLAYERS)
        base, k = name, 2
        while any(p.name.lower() == name.lower() for p in self.players):
            name = '%s %d' % (base, k)
            k += 1
        p = Player(name, bot)
        if bot:
            p.bed = random.randint(0, 3)
        self.players.append(p)
        if self.host is None and not bot:
            self.host = p.id
        self.touch()
        return p

    def remove_player(self, pid):
        p = self.get(pid)
        if not p:
            return
        self.players.remove(p)
        if self.host == pid:
            nxt = next((q for q in self.players if not q.bot and q.connected), None) or \
                next((q for q in self.players if not q.bot), None)
            self.host = nxt.id if nxt else None
        self.touch()

    def add_bot(self):
        used = {p.name for p in self.players}
        free = [n for n in BOT_NAMES if n not in used]
        name = random.choice(free) if free else 'Bot%d' % random.randint(10, 99)
        return self.add_player(name, bot=True)

    def configure(self, data):
        s = self.settings
        if 'deck' in data and data['deck'] in DECK_BY_ID:
            s['deck'] = data['deck']
        if 'custom' in data and isinstance(data['custom'], list):
            s['custom'] = [r for r in data['custom'] if r in ROLES and r != 'villager'][:20]
        for k, (lo, hi) in LIMITS.items():
            if k in data:
                try:
                    s[k] = max(lo, min(hi, int(data[k])))
                except (TypeError, ValueError):
                    pass
        for k in ('reveal_roles', 'public_votes', 'gm'):
            if k in data:
                s[k] = bool(data[k])
        self.touch()

    # ------------------------------------------------------------------ bắt đầu
    def start(self):
        if self.phase != 'lobby':
            raise GameError('Ván đang diễn ra.')
        gm_mode = bool(self.settings.get('gm'))
        n = len(self.players) - (1 if gm_mode else 0)
        if n < MIN_PLAYERS:
            raise GameError('Cần ít nhất %d người chơi%s (hãy thêm bot nếu thiếu).' % (MIN_PLAYERS, ' không tính Quản Trò' if gm_mode else ''))
        deck = build_deck(self.settings['deck'], n, self.settings['custom'])
        random.shuffle(deck)
        self.reset_game()
        if gm_mode:
            host_p = self.get(self.host)
            self.players.remove(host_p)
            self.gm = host_p
        self.deck = sorted(deck, key=lambda r: ROLES[r]['order'])
        order = self.players[:]
        random.shuffle(order)
        self.players = order
        for p, r in zip(self.players, deck):
            p.role = r
        wolves = [p for p in self.players if is_wolf(p)]
        for w in wolves:
            others = [o.name for o in wolves if o is not w]
            self.note(w, 'Đồng bọn của bạn: ' + (', '.join(others) if others else 'không ai, bạn đơn độc.'))
        self.say('sys', 'Làng bắt đầu một ván mới với %d người%s. Hãy xem vai trò của bạn...' % (n, ', do Quản Trò dẫn dắt' if self.gm else ''))
        self.set_phase('reveal', REVEAL_SEC)
        self.event('start')

    # ------------------------------------------------------------------ ĐÊM
    def kills_tonight(self):
        non = [p for p in self.alive() if not is_wolf(p)]
        return 2 if self.cub_revenge and len(non) >= 3 else 1

    def begin_night(self):
        self.round += 1
        self.night = dict(stage='A', start=clock(), wolf_votes={}, infect=False, guard=None,
                          seer_done=False, cupid_done=False, peek_done=False, caught=False,
                          kills=self.kills_tonight(), targets=[], infected=None, victims=[],
                          heal=None, poison=None, witch_done=False)
        self.cub_revenge = False
        self.say('sys', 'Đêm thứ %d buông xuống. Cả làng chìm vào giấc ngủ...' % self.round)
        self.set_phase('night', self.settings['night_sec'])
        self.event('night')

    def night_pending(self):
        n = self.night
        pend = []
        for p in self.alive():
            if is_wolf(p) and p.id not in n['wolf_votes']:
                pend.append(p)
            elif p.role == 'seer' and not n['seer_done']:
                pend.append(p)
            elif p.role == 'guard' and n['guard'] is None:
                pend.append(p)
            elif p.role == 'cupid' and self.round == 1 and not n['cupid_done']:
                pend.append(p)
        return pend

    def night_check(self):
        n = self.night
        now = clock()
        if n['stage'] == 'A':
            done = not self.night_pending()
            waited = now - n['start'] >= min(NIGHT_MIN, self.settings['night_sec'])
            if (done and waited) or now >= self.phase_end:
                self.finish_a()
        else:
            if (n['witch_done'] and now - n['b_start'] >= 4) or now >= self.phase_end:
                self.resolve_night()

    def finish_a(self):
        n = self.night
        alive = self.alive()
        non_wolves = [p for p in alive if not is_wolf(p)]
        # Cupid bỏ lỡ: chọn ngẫu nhiên
        if self.round == 1 and not n['cupid_done'] and not self.gm:
            cup = next((p for p in alive if p.role == 'cupid'), None)
            if cup and len(alive) >= 2:
                a, b = random.sample(alive, 2)
                self.make_lovers(a, b)
                n['cupid_done'] = True
        # Mục tiêu của Sói
        k = min(n['kills'], len(non_wolves))
        tally = {}
        for votes in n['wolf_votes'].values():
            for t in votes:
                tally[t] = tally.get(t, 0) + 1
        pool = [p.id for p in non_wolves]
        random.shuffle(pool)
        ranked = sorted(pool, key=lambda i: -tally.get(i, 0))
        targets = [i for i in ranked if tally.get(i, 0) > 0][:k]
        for i in ranked:
            if self.gm or len(targets) >= k:
                break
            if i not in targets:
                targets.append(i)
        if n['caught']:
            girl = next((p for p in non_wolves if p.role == 'littlegirl'), None)
            if girl and girl.id not in targets:
                if targets:
                    targets[0] = girl.id
                else:
                    targets.append(girl.id)
        n['targets'] = targets
        # Sói Đầu Đàn biến đổi
        guarded = n['guard']
        if n['infect'] and not self.alpha_used and targets and targets[0] != guarded:
            n['infected'] = targets[0]
        n['victims'] = [t for t in targets if t != n['infected']]
        witch = next((p for p in alive if p.role == 'witch'), None)
        if witch and (self.heal_left or self.poison_left):
            n['stage'] = 'B'
            n['b_start'] = clock()
            self.phase_end = 0 if self.gm else clock() + WITCH_SEC
            self.phase_start = clock()
            for p in self.players:
                p.next_at = clock() + random.uniform(1.5, 8)
            self.touch()
        else:
            self.resolve_night()

    def resolve_night(self):
        n = self.night
        deaths = []
        guarded = n['guard']
        if n['guard']:
            self.last_guard = n['guard']
        else:
            self.last_guard = None
        if n['infected']:
            p = self.get(n['infected'])
            if p and p.alive:
                p.role = 'werewolf'
                self.alpha_used = True
                self.note(p, 'Bạn bị Sói Đầu Đàn cắn và đã biến thành MA SÓI! Giờ bạn thuộc về bầy.')
                for w in self.players:
                    if is_wolf(w) and w is not p:
                        self.note(w, '%s đã bị biến đổi và gia nhập bầy Sói.' % p.name)
                self.note(p, 'Đồng bọn của bạn: ' + ', '.join(w.name for w in self.players if is_wolf(w) and w is not p))
        for t in n['victims']:
            p = self.get(t)
            if not p or not p.alive:
                continue
            if t == guarded:
                g = next((x for x in self.players if x.role == 'guard' and x.alive), None)
                if g:
                    self.note(g, 'Đêm qua bạn đã đỡ một nhát cắn của Sói cho %s!' % p.name)
                continue
            if p.role == 'elder' and not self.elder_used:
                self.elder_used = True
                self.note(p, 'Sói đã tấn công bạn đêm qua nhưng sức sống của Già Làng đã cứu bạn. Chỉ một lần thôi!')
                continue
            if n['heal'] == t:
                continue
            deaths.append((p, 'wolf'))
        if n['poison']:
            p = self.get(n['poison'])
            if p and p.alive and all(p is not d for d, _ in deaths):
                deaths.append((p, 'poison'))
        out = []
        for p, cause in deaths:
            self.kill(p, cause, out)
        self.begin_dawn(out)

    def make_lovers(self, a, b):
        a.lover, b.lover = b.id, a.id
        self.note(a, 'Mũi tên Thần Tình Yêu đã bắn trúng bạn! Người bạn yêu là %s. Hai người sống chết có nhau.' % b.name)
        self.note(b, 'Mũi tên Thần Tình Yêu đã bắn trúng bạn! Người bạn yêu là %s. Hai người sống chết có nhau.' % a.name)

    def kill(self, p, cause, out):
        if not p.alive:
            return
        p.alive = False
        p.ready = False
        if self.settings['reveal_roles']:
            p.revealed = True
        out.append(dict(id=p.id, name=p.name, cause=cause,
                        role=p.role if self.settings['reveal_roles'] else None))
        if p.role == 'hunter':
            self.hunters.append(p.id)
        if p.role == 'cub':
            self.cub_revenge = True
        if p.lover:
            l = self.get(p.lover)
            if l and l.alive:
                self.kill(l, 'love', out)

    def describe_deaths(self, out):
        causes = {'wolf': 'bị Sói xé xác', 'poison': 'bị đầu độc', 'vote': 'bị treo cổ',
                  'hunter': 'bị Thợ Săn bắn', 'love': 'chết vì đau khổ', 'gm': 'bị Quản Trò phán quyết'}
        lines = []
        for d in out:
            r = ' (%s)' % ROLES[d['role']]['name'] if d['role'] else ''
            lines.append('%s%s %s' % (d['name'], r, causes.get(d['cause'], 'đã chết')))
        return lines

    def begin_dawn(self, out):
        self.set_phase('dawn', DAWN_SEC + 1.5 * len(out))
        if out:
            self.say('sys', 'Bình minh ló dạng. Đêm qua: ' + '; '.join(self.describe_deaths(out)) + '.')
        else:
            self.say('sys', 'Bình minh ló dạng. Một đêm yên bình, không ai thiệt mạng.')
        self.event('dawn', deaths=out)

    # ------------------------------------------------------------------ chuyển cảnh
    def proceed(self, after):
        w = self.check_win()
        if w and not self.gm:
            return self.end_game(w)
        if self.hunters:
            return self.start_hunter(after)
        if after == 'resume':
            return self.restore()
        if after == 'day':
            self.begin_day()
        else:
            self.begin_night()

    def check_win(self):
        if self.forced_winner:
            return self.forced_winner
        alive = self.alive()
        if not alive:
            return 'draw'
        wolves = [p for p in alive if is_wolf(p)]
        if len(alive) == 2 and alive[0].lover == alive[1].id and (len(wolves) == 1):
            return 'lovers'
        if not wolves:
            return 'village'
        if len(wolves) >= len(alive) - len(wolves):
            return 'wolf'
        return None

    def end_game(self, winner):
        self.winner = winner
        for p in self.players:
            p.revealed = True
        names = {'village': 'DÂN LÀNG chiến thắng! Bóng tối đã bị đẩy lùi.',
                 'wolf': 'MA SÓI chiến thắng! Ngôi làng chìm trong máu.',
                 'lovers': 'CẶP ĐÔI TÌNH YÊU chiến thắng! Tình yêu mạnh hơn cả cái chết.',
                 'tanner': 'KẺ CHÁN ĐỜI chiến thắng! Hắn đã có cái chết mong muốn.',
                 'draw': 'Không còn ai sống sót. Ngôi làng hoang tàn.'}
        self.say('sys', names.get(winner, 'Ván đấu kết thúc.'))
        self.set_phase('over', 0)
        self.event('win', winner=winner, winners=self.winner_ids(winner))

    def winner_ids(self, winner):
        if winner == 'village':
            return [p.id for p in self.players if ROLES[p.role]['team'] == 'village']
        if winner == 'wolf':
            return [p.id for p in self.players if is_wolf(p)]
        if winner == 'lovers':
            return [p.id for p in self.players if p.alive]
        if winner == 'tanner':
            return [p.id for p in self.players if p.role == 'tanner']
        return []

    # ------------------------------------------------------------------ THỢ SĂN
    def restore(self):
        if self.resume:
            self.phase, self.phase_start, self.phase_end = self.resume
            self.resume = None
        self.hunter_cur = None
        self.touch()

    def start_hunter(self, after):
        if after == 'resume' and self.phase not in ('hunter', 'shot') and not self.resume:
            self.resume = (self.phase, self.phase_start, self.phase_end)
        self.hunter_cur = self.hunters.pop(0)
        self.hunter_after = after
        h = self.get(self.hunter_cur)
        self.say('sys', '%s là Thợ Săn! Trước khi gục xuống, hắn giương nỏ lên...' % h.name)
        self.set_phase('hunter', HUNTER_SEC)
        self.event('hunter', who=h.id)

    def shoot(self, h, target):
        out = []
        self.kill(target, 'hunter', out)
        self.say('sys', 'Mũi tên của %s xuyên qua: %s.' % (h.name, '; '.join(self.describe_deaths(out))))
        self.event('shoot', by=h.id, deaths=out)
        self.hunter_cur = None
        self.set_phase('shot', 5)   # pha ngắn để hiển thị hiệu ứng

    # ------------------------------------------------------------------ NGÀY
    def begin_day(self):
        self.say('sys', 'Ngày thứ %d. Hãy thảo luận: ai là Ma Sói?' % self.round)
        self.set_phase('day', self.settings['day_sec'])
        self.event('day')

    def begin_vote(self):
        for p in self.players:
            p.vote = None
        self.say('sys', 'Đã đến lúc bỏ phiếu. Ai sẽ bị treo cổ?')
        self.set_phase('vote', self.settings['vote_sec'])
        self.event('vote')

    def resolve_vote(self):
        tally, skip = {}, 0
        votes = {}
        for p in self.alive():
            if not p.can_vote:
                continue
            if p.vote in (None, 'skip'):
                skip += 1
                votes[p.id] = p.vote or 'skip'
            else:
                tally[p.vote] = tally.get(p.vote, 0) + 1
                votes[p.id] = p.vote
        self.last_votes = votes
        top = max(tally.values()) if tally else 0
        leaders = [k for k, v in tally.items() if v == top]
        target = self.get(leaders[0]) if top > 0 and len(leaders) == 1 and top > skip else None
        self.set_phase('lynch', LYNCH_SEC)
        if not target:
            self.say('sys', 'Làng không thống nhất được. Không ai bị treo cổ hôm nay.')
            self.event('nolynch', votes=votes, tally=tally)
            return
        if target.role == 'idiot' and not target.revealed:
            target.revealed = True
            target.can_vote = False
            self.say('sys', '%s bị treo lên giá... nhưng đó là CHÚ HỀ! Làng tha cho hắn, song hắn mất quyền bỏ phiếu.' % target.name)
            self.event('idiot', who=target.id, votes=votes, tally=tally)
            return
        out = []
        self.kill(target, 'vote', out)
        if target.role == 'tanner':
            self.forced_winner = 'tanner'
        self.say('sys', 'Làng đã treo cổ: ' + '; '.join(self.describe_deaths(out)) + '.')
        self.event('lynch', deaths=out, votes=votes, tally=tally)

    # ------------------------------------------------------------------ HÀNH ĐỘNG
    def alive_ids(self, exclude=None):
        return [p.id for p in self.alive() if p.id != exclude]

    def act(self, p, a):
        t = a.get('type')
        ph = self.phase
        if t == 'ready':
            if ph not in ('reveal', 'day'):
                raise GameError('Chưa phải lúc.')
            if ph == 'day' and not p.alive:
                raise GameError('Người chết không có quyền này.')
            p.ready = bool(a.get('on', True))
            self.touch()
            return
        if not p.alive and ph != 'hunter':
            raise GameError('Bạn đã chết.')
        if ph == 'night':
            return self.act_night(p, t, a)
        if ph == 'hunter':
            if self.hunter_cur != p.id or t != 'shoot':
                raise GameError('Chưa đến lượt bạn.')
            target = self.get(a.get('target'))
            if not target or not target.alive or target is p:
                raise GameError('Mục tiêu không hợp lệ.')
            return self.shoot(p, target)
        if ph == 'vote' and t == 'vote':
            if not p.can_vote:
                raise GameError('Bạn đã mất quyền bỏ phiếu.')
            tg = a.get('target')
            if tg in (None, 'skip'):
                p.vote = 'skip'
            else:
                target = self.get(tg)
                if not target or not target.alive or target is p:
                    raise GameError('Mục tiêu không hợp lệ.')
                p.vote = target.id
            self.touch()
            return
        raise GameError('Hành động không hợp lệ lúc này.')

    def act_night(self, p, t, a):
        n = self.night
        alive_ids = self.alive_ids()
        if n['stage'] == 'B':
            if t != 'witch' or p.role != 'witch':
                raise GameError('Hãy chờ đến lượt bạn.')
            heal, poison = a.get('heal'), a.get('poison')
            if n['witch_done']:
                raise GameError('Bạn đã dùng phép rồi.')
            if heal:
                if not self.heal_left or heal not in n['victims']:
                    raise GameError('Không thể cứu người này.')
            if poison:
                if not self.poison_left or poison not in alive_ids or poison == p.id:
                    raise GameError('Không thể đầu độc người này.')
            if heal:
                n['heal'] = heal
                self.heal_left = False
                self.note(p, 'Bạn đã cứu %s khỏi nanh sói.' % self.get(heal).name)
            if poison:
                n['poison'] = poison
                self.poison_left = False
                self.note(p, 'Bạn đã đầu độc %s.' % self.get(poison).name)
            n['witch_done'] = True
            self.touch()
            return
        # Giai đoạn A
        if t == 'wolf':
            if not is_wolf(p):
                raise GameError('Bạn không phải Sói.')
            tg = a.get('targets') or ([a['target']] if a.get('target') else [])
            tg = list(dict.fromkeys(tg))[:n['kills']]
            valid = [x for x in tg if x in alive_ids and not is_wolf(self.get(x))]
            if not valid:
                raise GameError('Hãy chọn nạn nhân.')
            n['wolf_votes'][p.id] = valid
            self.touch()
        elif t == 'infect':
            if p.role != 'alpha' or self.alpha_used:
                raise GameError('Bạn không thể làm vậy.')
            n['infect'] = bool(a.get('on'))
            self.touch()
        elif t == 'seer':
            if p.role != 'seer' or n['seer_done']:
                raise GameError('Bạn đã soi rồi.')
            target = self.get(a.get('target'))
            if not target or not target.alive or target is p:
                raise GameError('Mục tiêu không hợp lệ.')
            n['seer_done'] = True
            wolf = is_wolf(target)
            self.note(p, 'Quả cầu hé lộ: %s %s.' % (target.name, 'là MA SÓI!' if wolf else 'KHÔNG phải Ma Sói.'))
            (p.known_wolves if wolf else p.known_safe).add(target.id)
            self.touch()
        elif t == 'guard':
            if p.role != 'guard' or n['guard'] is not None:
                raise GameError('Bạn đã chọn rồi.')
            tg = a.get('target')
            if tg not in alive_ids:
                raise GameError('Mục tiêu không hợp lệ.')
            if tg == self.last_guard:
                raise GameError('Không thể bảo vệ cùng một người hai đêm liên tiếp.')
            n['guard'] = tg
            self.note(p, 'Đêm nay bạn bảo vệ %s.' % self.get(tg).name)
        elif t == 'cupid':
            if p.role != 'cupid' or self.round != 1 or n['cupid_done']:
                raise GameError('Bạn không thể làm vậy.')
            tg = list(dict.fromkeys(a.get('targets') or []))
            if len(tg) != 2 or any(x not in alive_ids for x in tg):
                raise GameError('Hãy chọn đúng hai người.')
            self.make_lovers(self.get(tg[0]), self.get(tg[1]))
            n['cupid_done'] = True
            self.touch()
        elif t == 'peek':
            if p.role != 'littlegirl' or n['peek_done']:
                raise GameError('Bạn không thể làm vậy.')
            n['peek_done'] = True
            wolves = [w for w in self.alive() if is_wolf(w)]
            if wolves:
                w = random.choice(wolves)
                self.note(p, 'Qua khe cửa bạn thấy một bóng đen... đó là %s, một Ma Sói!' % w.name)
                p.known_wolves.add(w.id)
            if random.random() < 0.35:
                n['caught'] = True
                self.note(p, 'Chết rồi! Đôi mắt vàng của bọn Sói đã nhìn thấy bạn!')
                for w in wolves:
                    self.note(w, 'Có kẻ nhìn trộm ngoài cửa sổ! Đó là %s (Cô Bé Khăn Đỏ)!' % p.name)
            self.touch()
        else:
            raise GameError('Hành động không hợp lệ.')

    # ------------------------------------------------------------------ CHAT
    def chan_for(self, p):
        ph = self.phase
        if ph in ('lobby', 'over', 'reveal'):
            return 'all'
        if not p.alive:
            return 'dead'
        if ph == 'night':
            return 'wolf' if is_wolf(p) else None
        return 'all'

    def chat_post(self, p, text):
        text = ' '.join(str(text).split())[:240]
        if not text:
            return
        if p is self.gm:
            self.say('sys', 'Quản Trò: ' + text)
            return
        now = clock()
        if not p.bot and now - p.last_chat < 0.6:
            raise GameError('Bạn nói nhanh quá.')
        ch = self.chan_for(p)
        if ch is None:
            raise GameError('Đêm khuya, bạn đang ngủ say.')
        p.last_chat = now
        self.say(ch, text, p.id)

    def visible_chat(self, me):
        spectator = (not me.alive and self.phase != 'lobby') or me is self.gm
        out = []
        for m in self.chat[-150:]:
            ch = m['ch']
            if ch in ('all', 'sys') or spectator or me.id == m['frm']:
                out.append(m)
            elif ch == 'wolf' and is_wolf(me) and self.phase != 'lobby':
                out.append(m)
        return out[-90:]

    # ------------------------------------------------------------------ TICK
    def tick(self):
        now = clock()
        ph = self.phase
        if ph == 'lobby':
            for p in list(self.players):
                if not p.bot and p.conns == 0 and now - p.seen > 45:
                    self.remove_player(p.id)
            return
        if ph == 'over':
            return
        self.run_bots(now)
        if self.gm:
            return
        if ph == 'reveal':
            hum = self.humans()
            all_ready = hum and all(p.ready or not p.connected for p in hum)
            if now >= self.phase_end or (all_ready and now - self.phase_start >= 4):
                self.begin_night()
        elif ph == 'night':
            self.night_check()
        elif ph == 'dawn':
            if now >= self.phase_end:
                self.proceed('day')
        elif ph == 'shot':
            if now >= self.phase_end:
                self.proceed(self.hunter_after)
        elif ph == 'hunter':
            if now >= self.phase_end:
                h = self.get(self.hunter_cur)
                cand = [p for p in self.alive() if p is not h]
                if cand:
                    self.shoot(h, random.choice(cand))
                else:
                    self.hunter_cur = None
                    self.proceed(self.hunter_after)
        elif ph == 'day':
            alive = self.alive()
            ready = sum(1 for p in alive if p.ready)
            if now >= self.phase_end or (alive and ready * 2 > len(alive)):
                self.begin_vote()
        elif ph == 'vote':
            voters = [p for p in self.alive() if p.can_vote]
            if now >= self.phase_end or all(p.vote is not None for p in voters):
                if now - self.phase_start >= 3 or now >= self.phase_end:
                    self.resolve_vote()
        elif ph == 'lynch':
            if now >= self.phase_end:
                self.proceed('night')

    # ------------------------------------------------------------------ BOT
    def run_bots(self, now):
        if self.phase in ('lobby', 'reveal'):
            return
        for p in list(self.players):
            if not p.bot or now < p.next_at:
                continue
            try:
                self.bot_step(p, now)
            except GameError:
                pass

    def bot_step(self, p, now):
        ph = self.phase
        p.next_at = now + random.uniform(2.0, 7.0)
        alive = self.alive()
        if ph == 'night' and p.alive:
            n = self.night
            others = [x for x in alive if x is not p]
            if n['stage'] == 'A':
                if is_wolf(p) and p.id not in n['wolf_votes']:
                    cands = [x.id for x in alive if not is_wolf(x)]
                    if cands:
                        if p.role == 'alpha' and not self.alpha_used and random.random() < 0.25:
                            self.act(p, dict(type='infect', on=True))
                        self.act(p, dict(type='wolf', targets=random.sample(cands, min(len(cands), n['kills']))))
                elif p.role == 'seer' and not n['seer_done']:
                    cands = [x.id for x in others if x.id not in p.known_wolves and x.id not in p.known_safe]
                    if cands:
                        self.act(p, dict(type='seer', target=random.choice(cands)))
                elif p.role == 'guard' and n['guard'] is None:
                    cands = [x.id for x in alive if x.id != self.last_guard]
                    if cands:
                        self.act(p, dict(type='guard', target=random.choice(cands)))
                elif p.role == 'cupid' and self.round == 1 and not n['cupid_done'] and len(alive) >= 2:
                    pair = random.sample(alive, 2)
                    self.act(p, dict(type='cupid', targets=[x.id for x in pair]))
                elif p.role == 'littlegirl' and not n['peek_done'] and random.random() < 0.4:
                    self.act(p, dict(type='peek'))
            elif p.role == 'witch' and not n['witch_done']:
                heal = poison = None
                if self.heal_left and n['victims'] and random.random() < 0.5:
                    heal = random.choice(n['victims'])
                if self.poison_left and others and random.random() < 0.25:
                    poison = random.choice([x.id for x in others])
                self.act(p, dict(type='witch', heal=heal, poison=poison))
        elif ph == 'hunter' and self.hunter_cur == p.id:
            cands = [x for x in alive if x is not p]
            wolves = [x for x in cands if x.id in p.known_wolves]
            if cands:
                self.act(p, dict(type='shoot', target=(wolves[0] if wolves else random.choice(cands)).id))
        elif ph == 'day' and p.alive:
            if random.random() < 0.3:
                others = [x for x in alive if x is not p]
                if others:
                    line = random.choice(BOT_LINES).format(n=random.choice(others).name)
                    self.chat_post(p, line)
            elif not p.ready and self.clock_frac() > 0.5:
                self.act(p, dict(type='ready'))
        elif ph == 'vote' and p.alive and p.can_vote and p.vote is None:
            cands = [x for x in alive if x is not p]
            if not cands:
                return
            pick = None
            if is_wolf(p):
                safe = [x for x in cands if not is_wolf(x)]
                pick = random.choice(safe or cands)
            else:
                known = [x for x in cands if x.id in p.known_wolves]
                if known:
                    pick = known[0]
                else:
                    cands = [x for x in cands if x.id not in p.known_safe] or cands
                    tally = {}
                    for q in alive:
                        if q.vote and q.vote != 'skip':
                            tally[q.vote] = tally.get(q.vote, 0) + 1
                    lead = [x for x in cands if tally.get(x.id)]
                    pick = max(lead, key=lambda x: tally[x.id]) if lead and random.random() < 0.5 else random.choice(cands)
            self.act(p, dict(type='vote', target=pick.id))

    def clock_frac(self):
        total = self.phase_end - self.phase_start
        return (clock() - self.phase_start) / total if total > 0 else 1

    # ------------------------------------------------------------------ VIEW
    def act_for(self, me):
        ph = self.phase
        if me is self.gm:
            return None
        if ph == 'reveal':
            return dict(kind='ready', done=me.ready)
        if ph == 'hunter' and self.hunter_cur == me.id:
            return dict(kind='shoot', need=1, targets=self.alive_ids(me.id), chosen=[], done=False)
        if not me.alive:
            return None
        if ph == 'night':
            n = self.night
            if n['stage'] == 'A':
                if is_wolf(me):
                    return dict(kind='wolf', need=min(n['kills'], max(1, len([p for p in self.alive() if not is_wolf(p)]))),
                                targets=[p.id for p in self.alive() if not is_wolf(p)],
                                chosen=n['wolf_votes'].get(me.id, []), done=me.id in n['wolf_votes'],
                                canInfect=(me.role == 'alpha' and not self.alpha_used), infect=n['infect'])
                if me.role == 'seer':
                    return dict(kind='seer', need=1, targets=self.alive_ids(me.id), chosen=[], done=n['seer_done'])
                if me.role == 'guard':
                    return dict(kind='guard', need=1, targets=[i for i in self.alive_ids() if i != self.last_guard],
                                chosen=[n['guard']] if n['guard'] else [], done=n['guard'] is not None)
                if me.role == 'cupid' and self.round == 1:
                    return dict(kind='cupid', need=2, targets=self.alive_ids(), chosen=[], done=n['cupid_done'])
                if me.role == 'littlegirl':
                    return dict(kind='peek', done=n['peek_done'])
            elif me.role == 'witch':
                return dict(kind='witch', victims=n['victims'], heal=self.heal_left, poison=self.poison_left,
                            targets=self.alive_ids(me.id), done=n['witch_done'])
        elif ph == 'day':
            alive = self.alive()
            return dict(kind='ready', done=me.ready, count=sum(1 for p in alive if p.ready), need=len(alive) // 2 + 1)
        elif ph == 'vote' and me.can_vote:
            return dict(kind='vote', need=1, targets=self.alive_ids(me.id),
                        chosen=[me.vote] if me.vote and me.vote != 'skip' else [],
                        skip=me.vote == 'skip', done=me.vote is not None)
        return None

    def view(self, pid):
        me = self.get(pid)
        if not me:
            return None
        ph = self.phase
        n_players = max(MIN_PLAYERS, len(self.players) - (1 if self.settings.get('gm') and not self.gm else 0))
        spectator = (not me.alive and ph != 'lobby') or me is self.gm
        show_votes = ph in ('lynch', 'over') or (ph == 'vote' and self.settings['public_votes'])
        players = []
        for i, p in enumerate(self.players):
            d = dict(id=p.id, name=p.name, seat=i, alive=p.alive, bot=p.bot, connected=p.connected, bed=p.bed,
                     host=(p.id == self.host), ready=p.ready, revealed=p.revealed, canVote=p.can_vote)
            if ph != 'lobby' and (p.id == me.id or p.revealed or spectator or (is_wolf(me) and is_wolf(p))):
                d['role'] = p.role
            if me.lover == p.id:
                d['lover'] = True
            if ph == 'vote' or ph == 'lynch':
                if show_votes:
                    d['vote'] = p.vote if ph == 'vote' else self.last_votes.get(p.id)
                else:
                    d['voted'] = p.vote is not None
            players.append(d)
        deck = self.deck if self.deck else build_deck(self.settings['deck'], n_players, self.settings['custom'])
        meinfo = dict(gm=(me is self.gm), id=me.id, role=me.role if ph != 'lobby' else None, alive=me.alive,
                      lover=me.lover, notes=me.notes[-40:], chan=self.chan_for(me),
                      act=self.act_for(me) if ph != 'lobby' else None, host=(self.host == me.id))
        if me.role and is_wolf(me) and ph == 'night' and self.night:
            meinfo['wolfVotes'] = self.night['wolf_votes']
        v = dict(code=self.code, now=int(clock() * 1000), phase=ph, start=int(self.phase_start * 1000),
                 end=int(self.phase_end * 1000) if self.phase_end else 0, round=self.round,
                 settings=self.settings, min=MIN_PLAYERS, max=MAX_PLAYERS, deck=deck, me=meinfo,
                 players=players, chat=self.visible_chat(me), events=self.events[-10:], winner=self.winner,
                 stage=self.night['stage'] if self.night and ph == 'night' else None,
                 hunter=self.hunter_cur)
        if self.gm:
            v['gmName'] = self.gm.name
        if me is self.gm:
            v['gm'] = self.gm_view()
        if ph == 'over':
            v['winners'] = self.winner_ids(self.winner)
        return v


    # ------------------------------------------------------------------ QUẢN TRÒ
    GM_NEXT = {
        'reveal': 'Bắt đầu đêm đầu tiên', 'night': 'Kết thúc lượt đêm (Sói, Tiên Tri...)', 'dawn': 'Bắt đầu thảo luận',
        'day': 'Chuyển sang bỏ phiếu', 'vote': 'Kiểm phiếu', 'lynch': 'Bắt đầu đêm tiếp theo',
        'hunter': 'Bỏ qua phát bắn', 'shot': 'Tiếp tục',
    }

    def gm_view(self):
        n, ph = self.night, self.phase
        names = lambda ids: ', '.join(self.get(i).name for i in ids if self.get(i)) or '(không ai)'
        lines = []
        if ph == 'night' and n:
            if n['wolf_votes']:
                for w, ts in n['wolf_votes'].items():
                    lines.append('Sói %s nhắm: %s' % (self.get(w).name, names(ts)))
            else:
                lines.append('Bầy Sói chưa chọn ai (Quản Trò có thể tự giết bằng nút "Giết").')
            lines.append('Hộ Vệ bảo vệ: ' + (names([n['guard']]) if n['guard'] else 'chưa chọn'))
            if n['infect']:
                lines.append('Sói Đầu Đàn muốn biến đổi nạn nhân đêm nay.')
            if n['stage'] == 'B':
                lines.append('Nạn nhân chờ Phù Thủy quyết định: ' + names(n['victims']))
        lines.append('Phù Thủy: bình cứu %s, bình độc %s.' % ('còn' if self.heal_left else 'hết', 'còn' if self.poison_left else 'hết'))
        sw = self.check_win()
        return dict(lines=lines, next=self.GM_NEXT.get(ph), win=sw, hunter=self.hunter_cur,
                    stage=n['stage'] if n and ph == 'night' else None)

    def gm_next(self):
        ph = self.phase
        if ph == 'reveal':
            self.begin_night()
        elif ph == 'night':
            if self.night['stage'] == 'A':
                self.finish_a()
            else:
                self.resolve_night()
        elif ph == 'dawn':
            self.proceed('day')
        elif ph == 'shot':
            self.proceed(self.hunter_after)
        elif ph == 'hunter':
            self.hunter_cur = None
            self.proceed(self.hunter_after)
        elif ph == 'day':
            self.begin_vote()
        elif ph == 'vote':
            self.resolve_vote()
        elif ph == 'lynch':
            self.proceed('night')
        else:
            raise GameError('Không thể chuyển tiếp lúc này.')

    def gm_op(self, p, a):
        if p is not self.gm:
            raise GameError('Chỉ Quản Trò mới làm được việc này.')
        t = a.get('type')
        ph = self.phase
        target = self.get(a.get('target')) if a.get('target') else None
        if t in ('kill', 'revive', 'setrole', 'lynch', 'shoot', 'actas') and (not target or target is self.gm):
            raise GameError('Hãy chọn một người chơi.')
        if t == 'next':
            self.gm_next()
        elif t == 'goto':
            to = a.get('to')
            if to == 'night':
                self.begin_night()
            elif to == 'day':
                self.begin_day()
            elif to == 'vote':
                self.begin_vote()
            else:
                raise GameError('Pha không hợp lệ.')
        elif t == 'kill':
            if not target.alive:
                raise GameError('Người này đã chết.')
            cause = a.get('cause') if a.get('cause') in ('wolf', 'poison', 'vote', 'hunter', 'love', 'gm') else 'gm'
            out = []
            self.kill(target, cause, out)
            self.say('sys', 'Quản Trò tuyên bố: ' + '; '.join(self.describe_deaths(out)) + '.')
            self.event('gmdeath', deaths=out)
            if self.hunters and ph not in ('hunter', 'shot'):
                self.start_hunter('resume')
        elif t == 'revive':
            if target.alive:
                raise GameError('Người này vẫn đang sống.')
            target.alive = True
            target.revealed = False
            if target.id in self.hunters:
                self.hunters.remove(target.id)
            self.say('sys', '%s đã được Quản Trò hồi sinh!' % target.name)
        elif t == 'setrole':
            role = a.get('role')
            if role not in ROLES:
                raise GameError('Vai không hợp lệ.')
            if ph == 'lobby':
                raise GameError('Chưa bắt đầu ván.')
            target.role = role
            self.deck = sorted([q.role for q in self.players if q.role], key=lambda r: ROLES[r]['order'])
            self.note(target, 'Quản Trò đã đổi vai của bạn thành %s.' % ROLES[role]['name'])
        elif t == 'lynch':
            if not target.alive:
                raise GameError('Người này đã chết.')
            out = []
            self.kill(target, 'vote', out)
            self.last_votes = {}
            self.say('sys', 'Làng đã treo cổ: ' + '; '.join(self.describe_deaths(out)) + '.')
            self.set_phase('lynch', 0)
            self.event('lynch', deaths=out, votes={}, tally={})
        elif t == 'shoot':
            h = self.get(self.hunter_cur)
            if ph != 'hunter' or not h:
                raise GameError('Không có Thợ Săn đang ngắm bắn.')
            self.shoot(h, target)
        elif t == 'actas':
            self.act(target, a.get('action') or {})
        elif t == 'say':
            text = str(a.get('text', '')).strip()[:240]
            if text:
                self.say('sys', 'Quản Trò: ' + text)
        elif t == 'timer':
            sec = int(a.get('sec') or 0)
            self.phase_start = clock()
            self.phase_end = clock() + sec if sec > 0 else 0
            self.touch()
        elif t == 'lovers':
            x, y = self.get(a.get('a')), self.get(a.get('b'))
            if not x or not y or x is y or x is self.gm or y is self.gm:
                raise GameError('Hãy chọn hai người khác nhau.')
            for q in self.players:
                q.lover = None
            self.make_lovers(x, y)
        elif t == 'win':
            if a.get('winner') not in ('village', 'wolf', 'lovers', 'tanner', 'draw'):
                raise GameError('Phe không hợp lệ.')
            self.end_game(a['winner'])
        else:
            raise GameError('Lệnh Quản Trò không hợp lệ.')
        self.touch()
