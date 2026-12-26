"""Kiểm thử engine: mô phỏng hàng nghìn ván toàn bot + kiểm tra luật từng vai.
Chạy:  python test/simulate.py            (GAMES=300 python test/simulate.py để chạy nhanh)
"""
import os
import random
import sys
import collections

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import engine
from engine import Room, GameError, is_wolf
from roles import ROLES, DECKS, build_deck, WOLF_ROLES

T = [1000.0]
engine.clock = lambda: T[0]


def new_room(n, deck='chaos', custom=None):
    r = Room('TEST')
    for _ in range(n):
        r.add_bot()
    if custom is not None:
        r.settings['custom'] = custom
    r.settings['deck'] = deck
    return r


def step(r, dt=0.5):
    T[0] += dt
    r.tick()


def run_until(r, cond, limit=4000):
    for _ in range(limit):
        if cond():
            return True
        step(r)
    return False


def check_leaks(r):
    for me in r.players:
        v = r.view(me.id)
        for d in v['players']:
            if 'role' in d and d['id'] != me.id:
                ok = d['revealed'] or r.phase == 'over' or not me.alive or (is_wolf(me) and is_wolf(next(p for p in r.players if p.id == d['id'])))
                assert ok, 'LỘ VAI: %s thấy vai của %s' % (me.name, d['id'])
        if me.alive and r.phase == 'night':
            assert all(m['ch'] != 'dead' for m in v['chat'])


def sim_games(count):
    stats = collections.Counter()
    phases_seen = collections.Counter()
    for g in range(count):
        n = random.randint(5, 30)
        deck = random.choice([d['id'] for d in DECKS])
        custom = random.sample([r for r in ROLES if r != 'villager'], random.randint(0, 8))
        r = new_room(n, deck, custom)
        r.start()
        assert len(r.deck) == n and sum(1 for p in r.players if is_wolf(p)) >= 1
        steps = 0
        while r.phase != 'over':
            step(r)
            steps += 1
            phases_seen[r.phase] += 1
            if steps % 17 == 0:
                check_leaks(r)
            assert steps < 20000, 'VÁN TREO ở pha %s (đêm %d), còn sống %d' % (r.phase, r.round, len(r.alive()))
        stats[r.winner] += 1
        check_leaks(r)
    return stats, phases_seen


def force_roles(r, mapping):
    """Gán vai theo thứ tự tên bot -> vai (phần còn lại là dân)."""
    order = r.players
    for i, p in enumerate(order):
        p.role = mapping.get(i, 'villager')
    r.deck = sorted([p.role for p in order], key=lambda x: ROLES[x]['order'])


def prepare(n, mapping):
    r = new_room(n, 'classic')
    r.start()
    force_roles(r, mapping)
    for p in r.players:
        p.bot = False       # tắt bot để tự điều khiển
        p.conns = 1
    run_until(r, lambda: r.phase == 'night')
    return r


def finish_night(r):
    run_until(r, lambda: r.phase in ('dawn', 'over'))


def t_guard_and_elder():
    r = prepare(7, {0: 'werewolf', 1: 'guard', 2: 'elder'})
    w, g, e = r.players[0], r.players[1], r.players[2]
    r.act(g, dict(type='guard', target=e.id))
    r.act(w, dict(type='wolf', targets=[e.id]))
    finish_night(r)
    assert e.alive, 'Hộ Vệ phải cứu được'
    # đêm 2: không được bảo vệ cùng một người
    run_until(r, lambda: r.phase == 'night')
    try:
        r.act(g, dict(type='guard', target=e.id))
        assert False, 'phải cấm bảo vệ liên tiếp'
    except GameError:
        pass
    r.act(g, dict(type='guard', target=g.id))
    r.act(w, dict(type='wolf', targets=[e.id]))
    finish_night(r)
    assert e.alive and r.elder_used, 'Già Làng sống sót lần đầu'


def t_witch():
    r = prepare(7, {0: 'werewolf', 1: 'witch', 2: 'seer'})
    w, wi, s = r.players[0], r.players[1], r.players[2]
    r.act(w, dict(type='wolf', targets=[s.id]))
    r.act(s, dict(type='seer', target=w.id))
    assert 'MA SÓI' in s.notes[-1]['t']
    run_until(r, lambda: r.night['stage'] == 'B')
    v = r.view(wi.id)
    assert v['me']['act']['kind'] == 'witch' and v['me']['act']['victims'] == [s.id]
    r.act(wi, dict(type='witch', heal=s.id, poison=None))
    finish_night(r)
    assert s.alive and not r.heal_left
    # đêm 2: độc
    run_until(r, lambda: r.phase == 'night')
    r.act(w, dict(type='wolf', targets=[s.id]))
    run_until(r, lambda: r.night['stage'] == 'B')
    r.act(wi, dict(type='witch', heal=None, poison=w.id))
    finish_night(r)
    dead = {p.id for p in r.players if not p.alive}
    assert w.id in dead and s.id in dead


def t_hunter_and_lovers():
    r = prepare(8, {0: 'werewolf', 1: 'hunter', 2: 'cupid', 3: 'seer'})
    w, h, c, s = r.players[0], r.players[1], r.players[2], r.players[3]
    r.act(c, dict(type='cupid', targets=[h.id, s.id]))
    r.act(w, dict(type='wolf', targets=[h.id]))
    finish_night(r)
    assert not h.alive and not s.alive, 'người yêu chết theo'
    assert r.phase == 'dawn'
    run_until(r, lambda: r.phase in ('hunter', 'over'))
    assert r.phase == 'hunter' and r.hunter_cur == h.id
    target = next(p for p in r.players if p.alive and p is not h and p is not w)
    r.act(h, dict(type='shoot', target=target.id))
    assert not target.alive
    run_until(r, lambda: r.phase in ('day', 'over'))
    assert r.phase == 'day'


def t_idiot_tanner_vote():
    r = prepare(7, {0: 'werewolf', 1: 'idiot', 2: 'tanner'})
    w, i, t = r.players[0], r.players[1], r.players[2]
    r.act(w, dict(type='wolf', targets=[r.players[3].id]))
    run_until(r, lambda: r.phase == 'day')
    r.begin_vote()
    for p in r.alive():
        r.act(p, dict(type='vote', target=i.id if p is not i else t.id))
    run_until(r, lambda: r.phase == 'lynch')
    assert i.alive and i.revealed and not i.can_vote, 'Chú Hề được tha'
    run_until(r, lambda: r.phase == 'night')
    r.act(w, dict(type='wolf', targets=[r.players[4].id]))
    run_until(r, lambda: r.phase == 'day')
    r.begin_vote()
    for p in r.alive():
        if p.can_vote:
            r.act(p, dict(type='vote', target=t.id if p is not t else w.id))
    run_until(r, lambda: r.phase == 'over')
    assert r.winner == 'tanner', r.winner


def t_alpha_and_cub():
    r = prepare(9, {0: 'alpha', 1: 'cub', 2: 'seer'})
    a, c, s = r.players[0], r.players[1], r.players[2]
    victim = r.players[4]
    r.act(a, dict(type='infect', on=True))
    r.act(a, dict(type='wolf', targets=[victim.id]))
    r.act(c, dict(type='wolf', targets=[victim.id]))
    finish_night(r)
    assert victim.alive and victim.role == 'werewolf' and r.alpha_used, 'bị biến thành sói'
    # Sói Con chết -> đêm sau cắn 2
    out = []
    r.kill(c, 'vote', out)
    run_until(r, lambda: r.phase == 'night')
    assert r.night['kills'] == 2
    v = r.view(a.id)
    assert v['me']['act']['need'] == 2


def t_win_conditions():
    r = prepare(5, {0: 'werewolf'})
    w = r.players[0]
    for p in r.players[1:4]:
        out = []
        r.kill(p, 'wolf', out)
    assert r.check_win() == 'wolf'
    r2 = prepare(5, {0: 'werewolf'})
    out = []
    r2.kill(r2.players[0], 'vote', out)
    assert r2.check_win() == 'village'


def t_leaks_and_chat():
    r = prepare(6, {0: 'werewolf', 1: 'werewolf'})
    w1, w2, v = r.players[0], r.players[1], r.players[2]
    r.chat_post(w1, 'tối nay cắn ai')
    assert any(m['text'] == 'tối nay cắn ai' for m in r.view(w2.id)['chat'])
    assert not any(m['text'] == 'tối nay cắn ai' for m in r.view(v.id)['chat'])
    try:
        r.chat_post(v, 'ngủ mà nói')
        assert False
    except GameError:
        pass


def t_gm_mode():
    r = Room('GMTT')
    host = r.add_player('Quan Tro')
    for _ in range(7):
        r.add_bot()
    r.settings['gm'] = True
    r.start()
    assert r.gm is host and host not in r.players and len(r.players) == 7
    for q in r.players:
        q.bot = False      # người thật: không tự hành động
    v = r.view(host.id)
    assert v['gm'] and all('role' in d for d in v['players']), 'GM thấy mọi vai'
    assert r.view(r.players[0].id).get('gm') is None
    # tiến thủ công: không tự chạy theo giờ
    for _ in range(200):
        step(r)
    assert r.phase == 'reveal'
    r.gm_op(host, dict(type='next'))
    assert r.phase == 'night' and r.phase_end == 0
    for _ in range(300):
        step(r)
    assert r.phase == 'night', 'GM mode không tự chuyển pha'
    # đổi vai giữa ván, giết, hồi sinh
    a, b = r.players[0], r.players[1]
    r.gm_op(host, dict(type='setrole', target=a.id, role='hunter'))
    assert a.role == 'hunter'
    r.gm_op(host, dict(type='next'))      # hết lượt đêm (có thể sang Phù Thủy)
    while r.phase == 'night':
        r.gm_op(host, dict(type='next'))
    assert r.phase == 'dawn' and all(q.alive for q in r.players), 'Sói chưa chọn thì không ai chết'
    r.gm_op(host, dict(type='next'))
    assert r.phase == 'day'
    r.gm_op(host, dict(type='kill', target=a.id))    # Thợ Săn chết giữa ngày -> bắn rồi quay lại
    assert r.phase == 'hunter'
    victim = next(q for q in r.players if q.alive and q is not a)
    r.gm_op(host, dict(type='shoot', target=victim.id))
    r.gm_op(host, dict(type='next'))
    assert r.phase == 'day' and not victim.alive
    r.gm_op(host, dict(type='revive', target=victim.id))
    assert victim.alive
    r.gm_op(host, dict(type='lynch', target=b.id))
    assert r.phase == 'lynch' and not b.alive
    r.gm_op(host, dict(type='next'))
    assert r.phase == 'night' and r.round == 2
    r.gm_op(host, dict(type='win', winner='village'))
    assert r.phase == 'over'
    r.reset_game()
    assert r.gm is None and host in r.players

if __name__ == '__main__':
    for name, fn in list(globals().items()):
        if name.startswith('t_') and callable(fn):
            fn()
            print('  ok  ', name)
    games = int(os.environ.get('GAMES', '1500'))
    stats, phases = sim_games(games)
    print('  %d ván mô phỏng, không treo, không lộ vai.' % games)
    print('  Kết quả:', dict(stats))
