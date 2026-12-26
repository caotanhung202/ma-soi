"""Vai trò và bộ bài của Ma Sói: Đêm Huyết Nguyệt."""
import random

TEAMS = {
    'village': 'Phe Dân Làng',
    'wolf': 'Phe Ma Sói',
    'solo': 'Kẻ Đơn Độc',
}

WOLF_ROLES = ('werewolf', 'alpha', 'cub')

# order: thứ tự hiển thị. how: luật chơi. blurb: lời dẫn.
ROLES = {
    'villager': dict(name='Dân Làng', team='village', order=1,
        blurb='Bàn tay chai sạn, đôi mắt mỏi mệt. Bạn chỉ có lòng tin và lá phiếu.',
        how='Không có năng lực đêm. Ban ngày hãy thảo luận, tìm ra Sói và bỏ phiếu treo cổ chúng.'),
    'seer': dict(name='Tiên Tri', team='village', order=2,
        blurb='Quả cầu pha lê thì thầm những sự thật mà không ai dám nghe.',
        how='Mỗi đêm soi một người để biết họ có phải Ma Sói hay không.'),
    'guard': dict(name='Hiệp Sĩ Hộ Vệ', team='village', order=3,
        blurb='Chiếc khiên cũ kỹ đã đỡ biết bao nanh vuốt trong đêm.',
        how='Mỗi đêm bảo vệ một người (kể cả mình) khỏi Sói. Không được bảo vệ một người hai đêm liên tiếp.'),
    'hunter': dict(name='Thợ Săn', team='village', order=4,
        blurb='Cây nỏ trên vai chưa bao giờ bắn trượt kẻ thù.',
        how='Khi chết (bất kể lý do), bạn được bắn hạ một người cùng chết với mình.'),
    'witch': dict(name='Phù Thủy', team='village', order=5,
        blurb='Vạc thuốc sôi sùng sục: một bình cứu mạng, một bình đoạt mạng.',
        how='Có một bình cứu và một bình độc, mỗi loại dùng một lần cả ván. Bạn biết ai bị Sói cắn đêm đó.'),
    'cupid': dict(name='Thần Tình Yêu', team='village', order=6,
        blurb='Mũi tên vàng xuyên qua định mệnh của hai con tim.',
        how='Đêm đầu tiên ghép đôi hai người (có thể gồm cả bạn). Một người chết, người kia chết theo. Nếu cặp đôi thuộc hai phe và chỉ còn hai người, họ cùng thắng.'),
    'littlegirl': dict(name='Cô Bé Khăn Đỏ', team='village', order=7,
        blurb='Tò mò là chiếc khăn đỏ giữa rừng đêm.',
        how='Mỗi đêm có thể lén nhìn qua khe cửa để thấy một Ma Sói. Nhưng có 35% bị phát hiện, và Sói sẽ cắn bạn đêm đó.'),
    'elder': dict(name='Già Làng', team='village', order=8,
        blurb='Đã sống qua ba mùa dịch và bảy cơn đói. Nanh sói khó mà cắn nổi.',
        how='Sống sót qua lần đầu bị Sói cắn. Lần thứ hai sẽ chết như bao người.'),
    'idiot': dict(name='Chú Hề', team='village', order=9,
        blurb='Chiếc mũ lục lạc leng keng giữa nỗi sợ hãi, ai nỡ ra tay?',
        how='Nếu bị làng treo cổ, bạn lộ vai và được tha. Nhưng từ đó mất quyền bỏ phiếu.'),
    'werewolf': dict(name='Ma Sói', team='wolf', order=10,
        blurb='Dưới ánh trăng máu, bạn không còn là người.',
        how='Mỗi đêm cả bầy thống nhất cắn một người. Ban ngày giả làm dân thường. Thắng khi số Sói ≥ số người còn lại.'),
    'alpha': dict(name='Sói Đầu Đàn', team='wolf', order=11,
        blurb='Vết cắn của ngài mang lời nguyền, kẻ bị cắn sẽ trở thành đồng loại.',
        how='Như Ma Sói. Một lần trong ván, thay vì giết có thể biến nạn nhân đêm đó thành Ma Sói.'),
    'cub': dict(name='Sói Con', team='wolf', order=12,
        blurb='Tiếng hú non nớt, nhưng cả bầy sẽ trả thù cho bạn.',
        how='Như Ma Sói. Nếu bạn chết, đêm kế tiếp bầy Sói cắn hai người.'),
    'tanner': dict(name='Kẻ Chán Đời', team='solo', order=13,
        blurb='Cuộc sống vô vị. Cái chết mới là lối thoát duy nhất.',
        how='Bạn thắng một mình nếu bị làng treo cổ. Hãy khiến mọi người nghi ngờ bạn!'),
}

DECKS = [
    dict(id='classic', name='Cổ Điển', icon='shield',
         desc='Ma Sói truyền thống. Tiên Tri, Thợ Săn, Hộ Vệ cùng đám dân làng.',
         specials=['seer', 'hunter', 'guard'], wolf_specials=[], bonus=0),
    dict(id='magic', name='Đêm Phép Thuật', icon='potion',
         desc='Thêm Phù Thủy, Thần Tình Yêu và Già Làng. Nhiều phép mầu, nhiều bi kịch.',
         specials=['seer', 'witch', 'cupid', 'hunter', 'guard', 'elder'], wolf_specials=[], bonus=0),
    dict(id='chaos', name='Hỗn Mang', icon='skull',
         desc='Tất cả vai trò xuất hiện, kể cả Kẻ Chán Đời và đội Sói biến dị. Rất khó đoán.',
         specials=['seer', 'witch', 'tanner', 'cupid', 'hunter', 'idiot', 'littlegirl', 'guard', 'elder'],
         wolf_specials=['alpha', 'cub'], bonus=0),
    dict(id='pack', name='Bầy Sói Đói', icon='fang',
         desc='Thêm một Sói, có Sói Đầu Đàn và Sói Con. Làng phải đoàn kết hoặc diệt vong.',
         specials=['seer', 'witch', 'guard', 'hunter', 'cupid'], wolf_specials=['alpha', 'cub'], bonus=1),
    dict(id='peace', name='Làng Yên Bình', icon='sun',
         desc='Không phù thủy, không tình yêu. Dành cho người mới: ít vai, dễ hiểu.',
         specials=['seer', 'guard', 'elder', 'idiot', 'littlegirl', 'hunter'], wolf_specials=[], bonus=0),
    dict(id='custom', name='Tuỳ Chọn', icon='crown',
         desc='Chủ làng tự chọn vai đặc biệt. Số Sói tự co giãn theo số người.',
         specials=[], wolf_specials=[], bonus=0),
]
DECK_BY_ID = {d['id']: d for d in DECKS}


def wolf_count(n, bonus=0):
    w = max(1, round(n * 0.24)) + bonus
    return max(1, min(w, (n - 1) // 2))


def build_deck(deck_id, n, custom=None):
    """Trả về danh sách n vai (đã sắp xếp theo thứ tự hiển thị)."""
    deck = DECK_BY_ID.get(deck_id) or DECK_BY_ID['classic']
    wolves = wolf_count(n, deck['bonus'])
    if deck['id'] == 'custom':
        chosen = [r for r in (custom or []) if r in ROLES]
        wolf_spec = [r for r in chosen if r in ('alpha', 'cub')]
        specials = [r for r in chosen if r not in WOLF_ROLES]
    else:
        wolf_spec = list(deck['wolf_specials'])
        specials = list(deck['specials'])

    roles = []
    # Sói: Đầu Đàn khi >=2 sói, Sói Con khi >=3 sói
    for i in range(wolves):
        r = 'werewolf'
        if i == 1 and 'alpha' in wolf_spec:
            r = 'alpha'
        elif i == 2 and 'cub' in wolf_spec:
            r = 'cub'
        roles.append(r)
    if deck['id'] == 'custom':
        # cho phép tùy chọn Sói đặc biệt dù ít sói: đổi thay cho Ma Sói thường
        for want in ('alpha', 'cub'):
            if want in wolf_spec and want not in roles and wolves >= 2:
                for i in range(wolves - 1, -1, -1):
                    if roles[i] == 'werewolf':
                        roles[i] = want
                        break

    slots = n - wolves
    cap = max(0, slots - max(1, n // 6))
    for r in specials:
        if len([x for x in roles if x not in WOLF_ROLES]) >= cap:
            break
        roles.append(r)
    while len(roles) < n:
        roles.append('villager')
    roles.sort(key=lambda r: ROLES[r]['order'])
    return roles


def public_catalog():
    return {
        'teams': TEAMS,
        'roles': {k: dict(id=k, **v) for k, v in ROLES.items()},
        'decks': DECKS,
    }
