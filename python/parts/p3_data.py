

# =====================================================================
# SECTION 3: OPENING NAMES, LICHESS OPENING DATABASE, GAME DOWNLOADS
# =====================================================================

OPENINGS_URL = "https://raw.githubusercontent.com/lichess-org/chess-openings/master/{}.tsv"

# Small built-in list so names still work offline (the full Lichess list has ~3,500 names).
BUILTIN_OPENINGS = """\
B00	King's Pawn Game	1. e4
A40	Queen's Pawn Game	1. d4
A10	English Opening	1. c4
A04	Zukertort Opening	1. Nf3
A02	Bird Opening	1. f4
C20	King's Pawn Game	1. e4 e5
C44	King's Knight Opening	1. e4 e5 2. Nf3
C44	King's Knight Opening: Normal Variation	1. e4 e5 2. Nf3 Nc6
C50	Italian Game	1. e4 e5 2. Nf3 Nc6 3. Bc4
C53	Italian Game: Classical Variation	1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5
C51	Italian Game: Evans Gambit	1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4
C55	Italian Game: Two Knights Defense	1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6
C57	Italian Game: Two Knights Defense, Fried Liver Attack	1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7
C50	Italian Game: Hungarian Defense	1. e4 e5 2. Nf3 Nc6 3. Bc4 Be7
C50	Italian Game: Blackburne-Kostic Gambit	1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4
C60	Ruy Lopez	1. e4 e5 2. Nf3 Nc6 3. Bb5
C68	Ruy Lopez: Exchange Variation	1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6
C65	Ruy Lopez: Berlin Defense	1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6
C45	Scotch Game	1. e4 e5 2. Nf3 Nc6 3. d4
C44	Scotch Game: Scotch Gambit	1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Bc4
C46	Four Knights Game	1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6
C46	Three Knights Opening	1. e4 e5 2. Nf3 Nc6 3. Nc3
C42	Petrov's Defense	1. e4 e5 2. Nf3 Nf6
C42	Russian Game: Stafford Gambit	1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nc6
C41	Philidor Defense	1. e4 e5 2. Nf3 d6
C40	Latvian Gambit	1. e4 e5 2. Nf3 f5
C40	Elephant Gambit	1. e4 e5 2. Nf3 d5
C25	Vienna Game	1. e4 e5 2. Nc3
C30	King's Gambit	1. e4 e5 2. f4
C33	King's Gambit Accepted	1. e4 e5 2. f4 exf4
C30	King's Gambit Declined	1. e4 e5 2. f4 Bc5
C23	Bishop's Opening	1. e4 e5 2. Bc4
C21	Center Game	1. e4 e5 2. d4 exd4 3. Qxd4
C21	Danish Gambit	1. e4 e5 2. d4 exd4 3. c3
C20	King's Pawn Game: Wayward Queen Attack	1. e4 e5 2. Qh5
B20	Sicilian Defense	1. e4 c5
B27	Sicilian Defense: Hyperaccelerated Variation	1. e4 c5 2. Nf3 g6
B50	Sicilian Defense: Modern Variations	1. e4 c5 2. Nf3 d6
B90	Sicilian Defense: Najdorf Variation	1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6
B70	Sicilian Defense: Dragon Variation	1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6
B30	Sicilian Defense: Old Sicilian	1. e4 c5 2. Nf3 Nc6
B40	Sicilian Defense: French Variation	1. e4 c5 2. Nf3 e6
B22	Sicilian Defense: Alapin Variation	1. e4 c5 2. c3
B23	Sicilian Defense: Closed	1. e4 c5 2. Nc3
B21	Sicilian Defense: Smith-Morra Gambit	1. e4 c5 2. d4 cxd4 3. c3
B21	Sicilian Defense: Grand Prix Attack	1. e4 c5 2. f4
C00	French Defense	1. e4 e6
C00	French Defense: Normal Variation	1. e4 e6 2. d4 d5
C02	French Defense: Advance Variation	1. e4 e6 2. d4 d5 3. e5
C01	French Defense: Exchange Variation	1. e4 e6 2. d4 d5 3. exd5
C03	French Defense: Tarrasch Variation	1. e4 e6 2. d4 d5 3. Nd2
C10	French Defense: Paulsen Variation	1. e4 e6 2. d4 d5 3. Nc3
B10	Caro-Kann Defense	1. e4 c6
B12	Caro-Kann Defense: Advance Variation	1. e4 c6 2. d4 d5 3. e5
B13	Caro-Kann Defense: Exchange Variation	1. e4 c6 2. d4 d5 3. exd5
B15	Caro-Kann Defense: Main Line	1. e4 c6 2. d4 d5 3. Nc3
B12	Caro-Kann Defense: Maróczy Variation	1. e4 c6 2. d4 d5 3. f3
B01	Scandinavian Defense	1. e4 d5
B01	Scandinavian Defense: Mieses-Kotroc Variation	1. e4 d5 2. exd5 Qxd5
B07	Pirc Defense	1. e4 d6
B06	Modern Defense	1. e4 g6
B02	Alekhine Defense	1. e4 Nf6
B00	Nimzowitsch Defense	1. e4 Nc6
B00	Owen Defense	1. e4 b6
D00	Queen's Pawn Game: Accelerated London System	1. d4 d5 2. Bf4
D02	Queen's Pawn Game: Zukertort Variation	1. d4 d5 2. Nf3
D06	Queen's Gambit	1. d4 d5 2. c4
D30	Queen's Gambit Declined	1. d4 d5 2. c4 e6
D20	Queen's Gambit Accepted	1. d4 d5 2. c4 dxc4
D10	Slav Defense	1. d4 d5 2. c4 c6
D08	Queen's Gambit Declined: Albin Countergambit	1. d4 d5 2. c4 e5
D07	Queen's Gambit Declined: Chigorin Defense	1. d4 d5 2. c4 Nc6
D00	Blackmar-Diemer Gambit	1. d4 d5 2. e4
D00	Queen's Pawn Game: Colle System	1. d4 d5 2. e3
D01	Rapport-Jobava System	1. d4 d5 2. Nc3
A45	Indian Defense	1. d4 Nf6
A46	Indian Defense: London System	1. d4 Nf6 2. Bf4
A45	Trompowsky Attack	1. d4 Nf6 2. Bg5
A50	Indian Defense: Normal Variation	1. d4 Nf6 2. c4
E00	Indian Defense: East Indian Defense	1. d4 Nf6 2. c4 e6
E60	King's Indian Defense	1. d4 Nf6 2. c4 g6
D80	Grünfeld Defense	1. d4 Nf6 2. c4 g6 3. Nc3 d5
E20	Nimzo-Indian Defense	1. d4 Nf6 2. c4 e6 3. Nc3 Bb4
A56	Benoni Defense	1. d4 Nf6 2. c4 c5
A57	Benko Gambit	1. d4 Nf6 2. c4 c5 3. d5 b5
A51	Indian Defense: Budapest Defense	1. d4 Nf6 2. c4 e5
A80	Dutch Defense	1. d4 f5
A40	Englund Gambit	1. d4 e5
A41	Queen's Pawn Game: Modern Defense	1. d4 g6
A40	Horwitz Defense	1. d4 e6
"""


def norm_name(text):
    """'King's Gambit' / 'kings-gambit' / 'Grünfeld' -> comparable plain words."""
    t = (text or "").lower().replace("'", "").replace("\u2019", "").replace("-", " ")
    t = t.replace("\u00fc", "u").replace("\u00e9", "e").replace("\u00f3", "o")
    return re.sub(r"[^a-z0-9 ]", " ", t)


def family(name):
    return (name or "Unknown").split(":")[0].strip()


def variation(name):
    name = name or "Unknown"
    fam, _, rest = name.partition(":")
    if not rest.strip():
        return fam.strip()
    return f"{fam.strip()}: {rest.split(',')[0].strip()}"


def is_gambit_name(name):
    n = (name or "").lower()
    for phrase in ("queen's gambit declined", "queen's gambit accepted", "queen's gambit refused", "queen's gambit"):
        n = n.replace(phrase, "")
    return "gambit" in n


class OpeningBook:
    """Names positions the way Lichess does: the deepest named position reached (handles move-order tricks)."""

    def __init__(self, refresh=False):
        self.lines = []                 # (eco, name, sans)
        self.index = {}                 # epd -> (eco, name, ply)
        self._load(refresh)

    def _load(self, refresh):
        path = app_path("openings.tsv")
        text = None
        fresh = path.exists() and time.time() - path.stat().st_mtime < 60 * 86400
        if fresh and not refresh:
            text = path.read_text(encoding="utf-8")
        else:
            try:
                note("Getting the list of opening names from Lichess (about once every 2 months)...")
                chunks = []
                for vol in "abcde":
                    chunks.append(http_get(OPENINGS_URL.format(vol), timeout=30).decode("utf-8"))
                text = "\n".join(chunks)
                path.write_text(text, encoding="utf-8")
            except NetError:
                text = path.read_text(encoding="utf-8") if path.exists() else None
        if not text:
            text = BUILTIN_OPENINGS
        for line in text.splitlines():
            parts = line.split("\t")
            if len(parts) < 3 or parts[0] == "eco":
                continue
            eco, name, pgn = parts[0], parts[1], parts[2]
            sans = pgn_moves_to_sans(pgn)
            bd = Board()
            try:
                for s in sans:
                    bd.push_san(s)
            except IllegalMove:
                continue
            self.lines.append((eco, name, sans))
            key = bd.epd()
            if key not in self.index or len(sans) < self.index[key][2]:
                self.index[key] = (eco, name, len(sans))

    def find(self, query):
        """Best opening for a typed name: exact match first, else every word present; shortest line wins."""
        q = " ".join(norm_name(query).split())
        words = q.split()

        def norm(n):
            return " ".join(norm_name(n).split())
        exact = [l for l in self.lines if norm(l[1]) == q]
        matches = exact or [l for l in self.lines if all(w in norm(l[1]) for w in words)]
        if not matches:
            return None, []
        matches.sort(key=lambda l: (len(l[2]), l[1]))
        others = []
        for _, name, _ in matches[1:]:
            if name != matches[0][1] and name not in others:
                others.append(name)
        return matches[0], others[:6]


# ------------------------------------------------------------ Lichess opening database (explorer)

EXPLORER_URL = "https://explorer.lichess.ovh/lichess"
LOW = "low"
GROUPS = [LOW, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500]
EXPLORER_SPEED = {"bullet": "bullet", "blitz": "blitz", "rapid": "rapid", "classical": "classical",
                  "daily": "correspondence", "ultrabullet": "ultraBullet", "correspondence": "correspondence"}


def group_label(g):
    if g == LOW:
        return "under 1000"
    i = GROUPS.index(g) + 1
    return f"{g}+" if i == len(GROUPS) else f"{g}-{GROUPS[i] - 1}"


def group_for(rating):
    return LOW if rating < 1000 else max(x for x in GROUPS[1:] if x <= rating)


def to_lichess_rating(rating, site, speed):
    """Rough Chess.com -> Lichess conversion (forum/ChessGoals data: gaps of ~100-400 points
    at club level, shrinking to ~0 near 2200). Lichess ratings pass through unchanged."""
    if site == "lichess" or not rating:
        return rating
    if speed == "rapid":
        est = 0.55 * rating + 990
    elif speed == "daily":
        est = 0.60 * rating + 880
    else:
        est = 0.65 * rating + 770
    return int(max(400, round(est)))


class Explorer:
    """Lichess opening database: results of millions of rated games, split by rating group and speed."""

    def __init__(self, token, refresh=False):
        self.token = token
        self.refresh = refresh
        self.low_value = None
        self.calls = 0

    def _fetch(self, params):
        url = EXPLORER_URL + "?" + urllib.parse.urlencode(params, safe=",", quote_via=urllib.parse.quote)
        self.calls += 1
        return cached_json(url, {"Authorization": f"Bearer {self.token}", "Accept": "application/json"},
                           max_age_days=7, refresh=self.refresh)

    def position(self, ucis, speed=None, group=None, moves=12):
        """Stats for the position after the UCI moves. speed/group None = every speed/rating."""
        params = {"variant": "standard", "fen": START_FEN, "moves": moves, "topGames": 0, "recentGames": 0}
        if ucis:
            params["play"] = ",".join(ucis)
        if speed:
            params["speeds"] = EXPLORER_SPEED.get(speed, speed)
        if group is None:
            return self._fetch(params)
        if group != LOW:
            params["ratings"] = str(group)
            return self._fetch(params)
        for value in [self.low_value] if self.low_value else ["0", "400"]:
            try:
                params["ratings"] = value
                data = self._fetch(params)
                self.low_value = value
                return data
            except BadRequest:
                continue
        return {"white": 0, "draws": 0, "black": 0, "moves": []}

    def at_level(self, ucis, speed, group, min_games=300):
        """Stats at the player's rating group; widens to neighbouring groups if the line is rare there."""
        data = self.position(ucis, speed, group)
        n = data.get("white", 0) + data.get("draws", 0) + data.get("black", 0)
        if n >= min_games or group is None:
            return data, [group]
        i = GROUPS.index(group)
        used = [group]
        merged = {"white": data.get("white", 0), "draws": data.get("draws", 0), "black": data.get("black", 0),
                  "moves": [dict(m) for m in data.get("moves", [])], "opening": data.get("opening")}
        for j in (i - 1, i + 1):
            if 0 <= j < len(GROUPS):
                extra = self.position(ucis, speed, GROUPS[j])
                used.append(GROUPS[j])
                for k in ("white", "draws", "black"):
                    merged[k] += extra.get(k, 0)
                by_uci = {m["uci"]: m for m in merged["moves"]}
                for m in extra.get("moves", []):
                    if m["uci"] in by_uci:
                        for k in ("white", "draws", "black"):
                            by_uci[m["uci"]][k] = by_uci[m["uci"]].get(k, 0) + m.get(k, 0)
                    else:
                        merged["moves"].append(dict(m))
        merged["moves"].sort(key=lambda m: -(m.get("white", 0) + m.get("draws", 0) + m.get("black", 0)))
        return merged, used


def wdl(data):
    return data.get("white", 0), data.get("draws", 0), data.get("black", 0)


def score_for(white, draws, black, color_white):
    """-> (games, points per 100 games for the given colour, win%, draw%, loss%)"""
    n = white + draws + black
    if not n:
        return 0, None, None, None, None
    w, l = (white, black) if color_white else (black, white)
    return n, 100.0 * (w + draws / 2) / n, 100.0 * w / n, 100.0 * draws / n, 100.0 * l / n


def luck_margin(n):
    """How much luck alone could move a score (in points per 100 games), roughly 2 standard errors."""
    return 100.0 / math.sqrt(n) if n else 999.0


def verdict(diff, n, min_games=200):
    if n < min_games or diff is None:
        return "Not enough games"
    if abs(diff) < max(1.0, luck_margin(n)):
        return "About average"
    if diff >= 3:
        return "Works well"
    if diff > 0:
        return "Slightly better"
    if diff <= -3:
        return "Struggles"
    return "Slightly worse"


def verdict_color(v):
    return {"Works well": C.GREEN, "Slightly better": C.GREEN, "Struggles": C.RED,
            "Slightly worse": C.ORANGE, "About average": C.YELLOW}.get(v, C.GRAY) + v + C.RST


# ------------------------------------------------------------ game downloads

DRAW_CODES = {"agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"}
HOW_CHESSCOM = {"checkmated": "checkmate", "resigned": "resignation", "timeout": "time",
                "abandoned": "abandoned", "agreed": "agreement", "repetition": "repetition",
                "stalemate": "stalemate", "insufficient": "insufficient material",
                "timevsinsufficient": "insufficient material", "50move": "50-move rule", "lose": "other"}
HOW_LICHESS = {"mate": "checkmate", "resign": "resignation", "outoftime": "time", "timeout": "abandoned",
               "draw": "agreement/repetition", "stalemate": "stalemate", "cheat": "fair-play ban",
               "insufficientMaterialClaim": "insufficient material", "variantEnd": "other"}
CLK_RE = re.compile(r"\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]")


def _time_control(tc):
    tc = tc or ""
    if "/" in tc:
        return 0, 0
    base, _, inc = tc.partition("+")
    try:
        return int(float(base)), int(float(inc or 0))
    except ValueError:
        return 0, 0


def norm_chesscom(g, user):
    if g.get("rules", "chess") != "chess" or not g.get("pgn"):
        return None
    setup = g.get("initial_setup")
    if (setup and not setup.startswith(START_FEN.split(" ")[0])) or '[SetUp "1"]' in g["pgn"]:
        return None                                   # games started from a custom position
    w, b = g.get("white", {}), g.get("black", {})
    if w.get("username", "").lower() == user:
        me, opp, color = w, b, "w"
    elif b.get("username", "").lower() == user:
        me, opp, color = b, w, "b"
    else:
        return None
    code = me.get("result", "")
    if code == "win":
        res, how = "W", HOW_CHESSCOM.get(opp.get("result", ""), "other")
    elif code in DRAW_CODES:
        res, how = "D", HOW_CHESSCOM.get(code, "draw")
    else:
        res, how = "L", HOW_CHESSCOM.get(code, "other")
    pgn = g["pgn"]
    movetext = re.sub(r"^\[.*\]\s*$", "", pgn, flags=re.M)
    sans = pgn_moves_to_sans(movetext)
    clocks = [int(h) * 3600 + int(m) * 60 + float(s) for h, m, s in CLK_RE.findall(movetext)]
    base, inc = _time_control(g.get("time_control"))
    acc = g.get("accuracies") or {}
    return {
        "id": g.get("uuid") or g.get("url"), "site": "chesscom", "url": g.get("url", ""),
        "t": int(g.get("end_time", 0)), "speed": g.get("time_class", "other"), "rated": bool(g.get("rated", True)),
        "color": color, "opp": opp.get("username", "?"), "r": me.get("rating"), "or": opp.get("rating"),
        "res": res, "how": how, "moves": sans,
        "clk": [round(c, 1) for c in clocks[(0 if color == "w" else 1)::2]] if len(clocks) >= len(sans) - 1 else [],
        "base": base, "inc": inc,
        "acc": acc.get("white" if color == "w" else "black"), "oacc": acc.get("black" if color == "w" else "white"),
    }


def norm_lichess(g, user):
    if g.get("variant", "standard") != "standard":
        return None
    status = g.get("status", "")
    if status in ("aborted", "noStart", "created", "started", "unknownFinish"):
        return None
    pw, pb = g.get("players", {}).get("white", {}), g.get("players", {}).get("black", {})
    wname = (pw.get("user") or {}).get("name", "")
    bname = (pb.get("user") or {}).get("name", "")
    if wname.lower() == user:
        me, opp, color, oname = pw, pb, "w", bname
    elif bname.lower() == user:
        me, opp, color, oname = pb, pw, "b", wname
    else:
        return None
    if "aiLevel" in opp:
        return None                                  # skip games against the computer
    winner = g.get("winner")
    if winner:
        res = "W" if winner[0] == color else "L"
    else:
        res = "D"
    how = HOW_LICHESS.get(status, status or "other")
    if res == "D" and status == "outoftime":
        how = "insufficient material"
    sans = (g.get("moves") or "").split()
    clocks = g.get("clocks") or []
    clock = g.get("clock") or {}
    speed = g.get("speed", "other")
    speed = {"ultraBullet": "ultrabullet", "correspondence": "daily"}.get(speed, speed)
    return {
        "id": g.get("id"), "site": "lichess", "url": "https://lichess.org/" + str(g.get("id", "")),
        "t": int((g.get("lastMoveAt") or g.get("createdAt") or 0) / 1000), "speed": speed,
        "rated": bool(g.get("rated", False)), "color": color, "opp": oname or "?",
        "r": me.get("rating"), "or": opp.get("rating"), "res": res, "how": how, "moves": sans,
        "clk": [round(c / 100.0, 1) for c in clocks[(0 if color == "w" else 1)::2]],
        "base": int(clock.get("initial", 0)), "inc": int(clock.get("increment", 0)),
        "acc": (me.get("analysis") or {}).get("accuracy"), "oacc": (opp.get("analysis") or {}).get("accuracy"),
    }


class Player:
    def __init__(self, site, user):
        self.site, self.user = site, user.lower()
        self.name = user
        self.ratings = {}          # speed -> {"rating", "best", "games", "record"}
        self.extra = {}            # title, country, joined, puzzles ...
        self.games = []            # normalized, oldest first

    @property
    def label(self):
        return f"{self.name} ({'Chess.com' if self.site == 'chesscom' else 'Lichess'})"

    def main_speed(self):
        cnt = Counter(g["speed"] for g in self.games if g["speed"] in ("bullet", "blitz", "rapid", "classical", "daily"))
        return cnt.most_common(1)[0][0] if cnt else "blitz"

    def rating_for(self, speed):
        r = (self.ratings.get(speed) or {}).get("rating")
        if r:
            return r
        recent = [g["r"] for g in self.games if g["speed"] == speed and g.get("r")]
        return recent[-1] if recent else 1500


def load_player(site, user, limit=3000, refresh=True):
    user = user.strip()
    if site == "chesscom":
        return _load_chesscom(user, limit, refresh)
    return _load_lichess(user, limit, refresh)


def _load_chesscom(user, limit, refresh):
    u = user.lower()
    base = f"https://api.chess.com/pub/player/{urllib.parse.quote(u)}"
    p = Player("chesscom", user)
    cache_path = app_path("games", f"chesscom_{u}.json.gz")
    cache = load_json(cache_path, {"v": 1, "months": {}, "games": {}, "profile": {}, "stats": {}})
    try:
        profile = http_json(base)
        stats = http_json(base + "/stats")
        archives = http_json(base + "/games/archives").get("archives", [])
        cache["profile"], cache["stats"] = profile, stats
    except NotFound:
        raise SystemExit(f"{C.RED}Chess.com has no player called '{user}'.{C.RST}")
    except NetError as e:
        if not cache["games"]:
            raise SystemExit(f"{C.RED}Couldn't reach Chess.com ({e}).{C.RST}")
        warn("Couldn't reach Chess.com - using the games saved last time.")
        profile, stats, archives, refresh = cache["profile"], cache["stats"], [], False
    p.name = profile.get("username", user)
    p.extra = {"title": profile.get("title"), "joined": profile.get("joined"),
               "country": (profile.get("country") or "").rsplit("/", 1)[-1],
               "followers": profile.get("followers"), "url": profile.get("url")}
    for speed, key in (("bullet", "chess_bullet"), ("blitz", "chess_blitz"), ("rapid", "chess_rapid"),
                       ("daily", "chess_daily")):
        d = stats.get(key)
        if d:
            rec = d.get("record", {})
            p.ratings[speed] = {"rating": (d.get("last") or {}).get("rating"), "best": (d.get("best") or {}).get("rating"),
                                "games": rec.get("win", 0) + rec.get("loss", 0) + rec.get("draw", 0),
                                "record": (rec.get("win", 0), rec.get("loss", 0), rec.get("draw", 0))}
    p.extra["puzzles"] = (stats.get("tactics") or {}).get("highest", {}).get("rating")
    p.extra["puzzle_rush"] = (stats.get("puzzle_rush") or {}).get("best", {}).get("score")

    if refresh and archives:
        now = datetime.now(timezone.utc)
        current = f"{now.year:04d}/{now.month:02d}"
        have, fetched = 0, 0
        for url in reversed(archives):                       # newest month first
            month = "/".join(url.rstrip("/").split("/")[-2:])
            info = cache["months"].get(url)
            if not (info and info.get("complete")):
                print(f"\r{C.GRAY}  Downloading Chess.com games: {month}  (games so far: {have})   {C.RST}",
                      end="", flush=True)
                try:
                    data = http_json(url)
                except NetError:
                    continue
                n = 0
                for g in data.get("games", []):
                    ng = norm_chesscom(g, u)
                    if ng:
                        cache["games"][ng["id"]] = ng
                        n += 1
                info = cache["months"][url] = {"complete": month < current, "n": n}
                fetched += 1
                if fetched % 6 == 0:
                    save_json(cache_path, cache)
            have += info.get("n", 0)
            if have >= limit:
                break
        if fetched:
            print()
        save_json(cache_path, cache)
    games = sorted(cache["games"].values(), key=lambda g: g["t"])
    p.games = games[-limit:] if limit else games
    return p


def _load_lichess(user, limit, refresh):
    u = user.lower()
    p = Player("lichess", user)
    cache_path = app_path("games", f"lichess_{u}.json.gz")
    cache = load_json(cache_path, {"v": 1, "games": {}, "profile": {}, "newest": 0, "oldest": 0, "exhausted": False})
    token = lichess_token()
    auth = {"Authorization": f"Bearer {token}"} if token else {}
    try:
        profile = http_json(f"https://lichess.org/api/user/{urllib.parse.quote(u)}", auth)
        cache["profile"] = profile
    except NotFound:
        raise SystemExit(f"{C.RED}Lichess has no player called '{user}'.{C.RST}")
    except NetError as e:
        if not cache["games"]:
            raise SystemExit(f"{C.RED}Couldn't reach Lichess ({e}).{C.RST}")
        warn("Couldn't reach Lichess - using the games saved last time.")
        profile, refresh = cache["profile"], False
    p.name = profile.get("username", user)
    p.extra = {"title": profile.get("title"), "joined": int(profile.get("createdAt", 0) / 1000) or None,
               "country": (profile.get("profile") or {}).get("flag") or (profile.get("profile") or {}).get("country"),
               "url": profile.get("url")}
    for speed, key in (("bullet", "bullet"), ("blitz", "blitz"), ("rapid", "rapid"), ("classical", "classical"),
                       ("daily", "correspondence"), ("ultrabullet", "ultraBullet")):
        d = (profile.get("perfs") or {}).get(key)
        if d and d.get("games"):
            p.ratings[speed] = {"rating": d.get("rating"), "best": None, "games": d.get("games"),
                                "record": None, "provisional": d.get("prov", False)}
    p.extra["puzzles"] = ((profile.get("perfs") or {}).get("puzzle") or {}).get("rating")

    if refresh:
        params = "moves=true&opening=true&clocks=true&accuracy=true&finished=true&pgnInJson=false"
        base = f"https://lichess.org/api/games/user/{urllib.parse.quote(u)}?{params}"
        jobs = []
        if cache["games"]:
            jobs.append(base + f"&since={cache['newest'] + 1}")
            if len(cache["games"]) < limit and not cache.get("exhausted"):
                jobs.append(base + f"&until={cache['oldest'] - 1}&max={limit - len(cache['games'])}")
        else:
            jobs.append(base + f"&max={limit}")
        for url in jobs:
            got = 0
            older = "until=" in url
            asked = int(re.search(r"max=(\d+)", url).group(1)) if "max=" in url else None
            try:
                for raw in http_ndjson(url, auth):
                    got += 1
                    ts = int(raw.get("createdAt", 0))
                    cache["newest"] = max(cache["newest"], ts)
                    cache["oldest"] = ts if not cache["oldest"] else min(cache["oldest"], ts)
                    ng = norm_lichess(raw, u)
                    if ng:
                        cache["games"][ng["id"]] = ng
                    if got % 50 == 0:
                        print(f"\r{C.GRAY}  Downloading Lichess games: {got}   {C.RST}", end="", flush=True)
            except NetError as e:
                warn(f"Lichess download stopped early ({e}).")
            if got >= 50:
                print()
            if asked is not None and got < asked:
                cache["exhausted"] = True                 # Lichess has no older games to give
        save_json(cache_path, cache)
    games = sorted(cache["games"].values(), key=lambda g: g["t"])
    p.games = games[-limit:] if limit else games
    return p


# ------------------------------------------------------------ per-game features (computed once, cached)

FEATURE_V = 1


def game_features(g, book):
    """Walks the game once: opening name, first moves (UCI), material swings, castling, endgame, clocks."""
    f = g.get("f")
    if f and f.get("v") == FEATURE_V:
        return f
    sans = g["moves"]
    me_white = g["color"] == "w"
    bd = Board()
    f = {"v": FEATURE_V, "op": "Unknown", "eco": "", "op_ply": 0, "uci": [], "md": [], "plies": 0,
         "castle": None, "castle_side": None, "opp_castle_side": None, "queens_off": None, "endgame": None,
         "checks": 0, "caps": 0, "early_queen": False, "gambit": None, "ok": True}
    for i, s in enumerate(sans):
        mine = (i % 2 == 0) == me_white
        try:
            m = bd.push_san(s)
        except IllegalMove:
            f["ok"] = False
            break
        f["plies"] = i + 1
        if i < 24:
            f["uci"].append(uci(m))
        if i < 40:
            hit = book.index.get(bd.epd())
            if hit:
                f["eco"], f["op"], f["op_ply"] = hit[0], hit[1], i + 1
        if i < 30:
            f["md"].append(bd.material(me_white) - bd.material(not me_white))
        if mine:
            if "+" in s or "#" in s:
                f["checks"] += 1
            if "x" in s:
                f["caps"] += 1
            if s.startswith("O-O") and f["castle"] is None:
                f["castle"] = i + 1
                f["castle_side"] = "Q" if s.startswith("O-O-O") else "K"
            if s.startswith("Q") and i < 10:
                f["early_queen"] = True
        elif s.startswith("O-O") and f["opp_castle_side"] is None:
            f["opp_castle_side"] = "Q" if s.startswith("O-O-O") else "K"
        if f["queens_off"] is None and not bd.has_queens():
            f["queens_off"] = i + 1
        if f["endgame"] is None and bd.non_pawn_material() <= 26:
            f["endgame"] = i + 1
    # gambit: an opening with "Gambit" in its name, and someone really was a pawn or more down just after it
    if is_gambit_name(f["op"]) and f["md"]:
        window = f["md"][f["op_ply"]: f["op_ply"] + 6] or f["md"][-3:]
        if any(x <= -1 for x in window):
            f["gambit"] = "me"
        elif any(x >= 1 for x in window):
            f["gambit"] = "opp"
    # clock use
    clk, base = g.get("clk") or [], g.get("base") or 0
    if clk and base:
        first = clk[: min(10, len(clk))]
        used = base + g.get("inc", 0) * len(first) - first[-1] if first else 0
        f["open_time"] = round(max(0.0, used) / base, 3)
        f["low_clock"] = min(clk) < 0.1 * base
    g["f"] = f
    return f
