"""Fake Chess.com / Lichess / explorer servers built from random-but-legal games in the real formats."""
import hashlib
import json
import random
import re
import urllib.parse

S = None          # the scoutv8 module, set by install()

WHITE_LINES = [["e4", "e5", "Nf3", "Nc6", "Bc4"], ["e4", "e5", "f4"], ["e4", "c5", "Nf3", "d6", "d4"],
               ["e4", "c6", "d4", "d5", "e5"], ["e4", "e6", "d4", "d5", "e5"], ["e4", "e5", "Nf3", "Nf6", "Nxe5", "Nc6"]]
BLACK_LINES = [["e4", "c6", "d4", "d5"], ["e4", "c6", "Nc3", "d5"], ["d4", "d5", "c4", "e6"],
               ["d4", "d5", "Bf4", "Nf6"], ["e4", "c6", "d4", "d5", "Nc3", "dxe4"], ["c4", "e5"]]


def random_game(rng, prefix, plies):
    bd = S.Board()
    sans = []
    for s in prefix:
        m = bd.parse_move(s)
        sans.append(bd.san(m))
        bd.push(m)
    while len(sans) < plies:
        ms = bd.legal_moves()
        if not ms:
            break
        # prefer captures and checks a little so games look like games
        m = rng.choice(ms)
        sans.append(bd.san(m))
        bd.push(m)
    return sans


def make_games(user, n=400, seed=7, start_ts=1_700_000_000):
    import os
    import tempfile
    path = os.path.join(tempfile.gettempdir(), f"fixture_games_{n}_{seed}.json")
    if os.path.exists(path):
        return json.load(open(path))
    out = _make_games(user, n, seed, start_ts)
    json.dump(out, open(path, "w"))
    return out


def _make_games(user, n, seed, start_ts):
    rng = random.Random(seed)
    out = []
    t = start_ts
    for i in range(n):
        color = "w" if i % 2 == 0 else "b"
        line = rng.choice(WHITE_LINES if color == "w" else BLACK_LINES)
        sans = random_game(rng, line, rng.randint(len(line) + 10, 90))
        speed = rng.choice(["blitz", "blitz", "blitz", "rapid", "bullet"])
        my_r = 1300 + rng.randint(-60, 60)
        opp_r = my_r + rng.randint(-150, 150)
        res = rng.choices(["W", "L", "D"], [0.48, 0.45, 0.07])[0]
        if line[:3] == ["e4", "e5", "f4"] and res == "L":
            res = rng.choice(["W", "L"])
        how = rng.choice(["resignation", "checkmate", "time"]) if res != "D" else rng.choice(["agreement", "repetition", "stalemate"])
        # sessions: bursts of games with short gaps, sometimes long breaks
        t += rng.choice([300, 400, 600, 90, 3600 * 5, 3600 * 20])
        base = {"bullet": 60, "blitz": 180, "rapid": 600}[speed]
        clocks = []
        left = [base, base]
        for k in range(len(sans)):
            left[k % 2] = max(0.5, left[k % 2] - rng.uniform(0.5, base / 40))
            clocks.append(round(left[k % 2], 1))
        out.append(dict(i=i, color=color, sans=sans, speed=speed, my_r=my_r, opp_r=opp_r, res=res, how=how,
                        t=t, base=base, clocks=clocks, opp=f"opp{rng.randint(1, 60)}", acc=rng.choice([None, 71.5, 83.2])))
    return out


def clk(sec):
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{int(h)}:{int(m):02d}:{s:04.1f}"


def to_chesscom(user, g):
    lose = {"resignation": "resigned", "checkmate": "checkmated", "time": "timeout"}
    if g["res"] == "W":
        me_code, opp_code = "win", lose[g["how"]]
    elif g["res"] == "L":
        me_code, opp_code = lose[g["how"]], "win"
    else:
        me_code = opp_code = rg_draw(g["how"])
    moves = []
    for k, s in enumerate(g["sans"]):
        num = f"{k // 2 + 1}. " if k % 2 == 0 else f"{k // 2 + 1}... "
        moves.append(f"{num}{s} {{[%clk {clk(g['clocks'][k])}]}}")
    result = {"W": "1-0" if g["color"] == "w" else "0-1", "L": "0-1" if g["color"] == "w" else "1-0", "D": "1/2-1/2"}[g["res"]]
    pgn = (f'[Event "Live Chess"]\n[Site "Chess.com"]\n[White "{user if g["color"] == "w" else g["opp"]}"]\n'
           f'[Black "{g["opp"] if g["color"] == "w" else user}"]\n[Result "{result}"]\n[ECO "C50"]\n\n' + " ".join(moves) + f" {result}\n")
    me = {"rating": g["my_r"], "result": me_code, "username": user, "@id": "x"}
    op = {"rating": g["opp_r"], "result": opp_code, "username": g["opp"], "@id": "y"}
    return {"url": f"https://www.chess.com/game/live/{1000 + g['i']}", "pgn": pgn, "time_control": f"{g['base']}+0",
            "end_time": g["t"], "rated": True, "uuid": f"uuid-{g['i']}", "time_class": g["speed"], "rules": "chess",
            "accuracies": {"white": g["acc"], "black": 75.0} if g["acc"] else None,
            "white": me if g["color"] == "w" else op, "black": op if g["color"] == "w" else me,
            "eco": "https://www.chess.com/openings/Italian-Game"}


def rg_draw(how):
    return {"agreement": "agreed", "repetition": "repetition", "stalemate": "stalemate"}[how]


def to_lichess(user, g):
    winner = None
    if g["res"] == "W":
        winner = "white" if g["color"] == "w" else "black"
    elif g["res"] == "L":
        winner = "black" if g["color"] == "w" else "white"
    status = {"resignation": "resign", "checkmate": "mate", "time": "outoftime"}.get(g["how"], "draw" if g["how"] != "stalemate" else "stalemate")
    me = {"user": {"name": user, "id": user.lower()}, "rating": g["my_r"] + 250}
    op = {"user": {"name": g["opp"], "id": g["opp"]}, "rating": g["opp_r"] + 250}
    if g["acc"]:
        me["analysis"] = {"accuracy": int(g["acc"])}
    d = {"id": f"lg{g['i']:06d}", "rated": True, "variant": "standard", "speed": g["speed"], "perf": g["speed"],
         "createdAt": g["t"] * 1000 - 300000, "lastMoveAt": g["t"] * 1000, "status": status,
         "players": {"white": me if g["color"] == "w" else op, "black": op if g["color"] == "w" else me},
         "moves": " ".join(g["sans"]), "clocks": [int(c * 100) for c in g["clocks"]],
         "clock": {"initial": g["base"], "increment": 0, "totalTime": g["base"]}}
    if winner:
        d["winner"] = winner
    return d


class FakeWeb:
    def __init__(self, user="TestUser", n=400, seed=7, explorer_effects=True):
        self.user = user
        self.games = make_games(user, n, seed)
        self.calls = []
        self.explorer_effects = explorer_effects

    # ---- chess.com
    def months(self):
        byk = {}
        for g in self.games:
            from datetime import datetime, timezone
            d = datetime.fromtimestamp(g["t"], timezone.utc)
            byk.setdefault(f"{d.year:04d}/{d.month:02d}", []).append(g)
        return byk

    def http_json(self, url, headers=None, **kw):
        self.calls.append(url)
        u = self.user.lower()
        if url.startswith("https://api.chess.com/pub/player/"):
            name = url.split("/pub/player/")[1].split("/")[0]
            if name != u:
                raise S.NotFound(url)
            if url.endswith(f"/player/{u}"):
                return {"username": self.user, "joined": 1500000000, "country": "https://api.chess.com/pub/country/IN",
                        "followers": 12, "url": "https://www.chess.com/member/" + u}
            if url.endswith("/stats"):
                return {"chess_blitz": {"last": {"rating": 1310}, "best": {"rating": 1402}, "record": {"win": 500, "loss": 480, "draw": 40}},
                        "chess_rapid": {"last": {"rating": 1450}, "best": {"rating": 1500}, "record": {"win": 90, "loss": 80, "draw": 9}},
                        "chess_bullet": {"last": {"rating": 1100}, "best": {"rating": 1200}, "record": {"win": 50, "loss": 60, "draw": 2}},
                        "tactics": {"highest": {"rating": 1800}}, "puzzle_rush": {"best": {"score": 22}}}
            if url.endswith("/games/archives"):
                return {"archives": [f"https://api.chess.com/pub/player/{u}/games/{m}" for m in sorted(self.months())]}
            m = re.search(r"/games/(\d{4}/\d{2})$", url)
            if m:
                return {"games": [to_chesscom(self.user, g) for g in self.months()[m.group(1)]]}
        if url.startswith("https://lichess.org/api/user/"):
            name = url.rsplit("/", 1)[1]
            if name != u:
                raise S.NotFound(url)
            return {"username": self.user, "createdAt": 1500000000000, "perfs": {
                "blitz": {"games": 900, "rating": 1560, "prov": False}, "rapid": {"games": 100, "rating": 1700},
                "bullet": {"games": 60, "rating": 1350}, "puzzle": {"games": 400, "rating": 1900}}}
        raise S.NetError("unexpected url " + url)

    def http_ndjson(self, url, headers=None, timeout=60):
        self.calls.append(url)
        q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(url).query))
        games = [to_lichess(self.user, g) for g in self.games]
        games.sort(key=lambda d: -d["createdAt"])
        if "since" in q:
            games = [d for d in games if d["createdAt"] >= int(q["since"])]
        if "until" in q:
            games = [d for d in games if d["createdAt"] <= int(q["until"])]
        if "max" in q:
            games = games[: int(q["max"])]
        for d in games:
            yield d

    def http_get(self, url, headers=None, **kw):
        self.calls.append(url)
        raise S.NetError("offline in tests")

    # ---- explorer: deterministic fake stats, with gambits working at low ratings only
    def cached_json(self, url, headers=None, max_age_days=7, refresh=False):
        self.calls.append(url)
        if not url.startswith(S.EXPLORER_URL):
            raise S.NetError("unexpected")
        assert headers and headers.get("Authorization", "").startswith("Bearer ")
        q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(url).query))
        play = [x for x in q.get("play", "").split(",") if x]
        group = q.get("ratings")
        if group == "0":
            raise S.BadRequest(url)
        lvl = 1500 if group is None else (400 if group == "400" else int(group))
        bd = S.Board()
        sans = []
        for u_ in play:
            m = bd.parse_move(u_)
            sans.append(bd.san(m))
            bd.push(m)
        name_hit = S.OpeningBook._shared.index.get(bd.epd()) if getattr(S.OpeningBook, "_shared", None) else None
        return self.stats_for(bd, sans, lvl, name_hit, int(q.get("moves", 12)))

    def stats_for(self, bd, sans, lvl, name_hit, nmoves):
        h = int(hashlib.md5((" ".join(sans)).encode()).hexdigest()[:8], 16)
        total = max(0, 400_000 // (2 ** min(len(sans), 12)) + (h % 5000))
        if lvl >= 2500:
            total //= 20
        white_edge = 4 + (h % 7) - 3                   # -? .. +?
        line = " ".join(sans)
        if self.explorer_effects:
            gambits = {"e4 e5 f4": +1, "e4 e5 Nf3 Nf6 Nxe5 Nc6": -1, "e4 c5 d4 cxd4 c3": +1, "d4 d5 e4": +1,
                       "d4 Nf6 c4 e5": -1, "d4 e5": -1, "e4 e5 Nf3 Nc6 Bc4 Bc5 b4": +1}
            for g_line, side in gambits.items():
                if line.startswith(g_line):
                    bonus = 8 if lvl < 1400 else (0 if lvl < 1800 else -7)
                    white_edge += bonus * side
        wpct = min(80, max(20, 48 + white_edge))
        dpct = 4 + lvl // 400
        bpct = 100 - wpct - dpct
        res = {"white": total * wpct // 100, "draws": total * dpct // 100, "black": total * bpct // 100, "moves": []}
        if name_hit:
            res["opening"] = {"eco": name_hit[0], "name": name_hit[1]}
        legal = bd.legal_moves()
        rng = random.Random(h)
        rng.shuffle(legal)
        share_left = total
        for k, m in enumerate(legal[: min(nmoves, 6)]):
            n = share_left // 2 if k < 5 else share_left
            share_left -= n
            s = bd.san(m)
            e = (h >> k) % 9 - 4
            w = min(85, max(15, wpct + e))
            res["moves"].append({"uci": S.uci(m), "san": s, "white": n * w // 100, "draws": n * dpct // 100,
                                 "black": n * (100 - w - dpct) // 100, "averageRating": lvl + 100})
        return res


def install(module, web):
    """Point the module's network functions at the fake web."""
    global S
    S = module
    module.http_json = web.http_json
    module.http_ndjson = web.http_ndjson
    module.http_get = web.http_get
    module.cached_json = web.cached_json
