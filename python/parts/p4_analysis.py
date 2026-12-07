

# =====================================================================
# SECTION 4: ANALYSIS HELPERS (scores adjusted for opponent strength)
# =====================================================================

def expected(r, o):
    """Elo expected score (0..1) for a player rated r against o."""
    return 1.0 / (1.0 + 10 ** ((o - r) / 400.0))


class Perf:
    """Running results: points per 100 games, and how that compares with what the ratings predicted."""
    __slots__ = ("n", "w", "d", "l", "pts", "exp")

    def __init__(self):
        self.n = self.w = self.d = self.l = 0
        self.pts = self.exp = 0.0

    def add(self, g):
        self.n += 1
        if g["res"] == "W":
            self.w += 1
            self.pts += 1
        elif g["res"] == "D":
            self.d += 1
            self.pts += 0.5
        else:
            self.l += 1
        if g.get("r") and g.get("or"):
            self.exp += expected(g["r"], g["or"])
        else:
            self.exp += 0.5
        return self

    @property
    def score(self):
        return 100.0 * self.pts / self.n if self.n else None

    @property
    def vs_rating(self):
        """Extra points per 100 games compared with what the two ratings predicted."""
        return 100.0 * (self.pts - self.exp) / self.n if self.n else None

    def pct(self, k):
        return 100.0 * getattr(self, k) / self.n if self.n else 0.0


def perf_of(games):
    p = Perf()
    for g in games:
        p.add(g)
    return p


def personal_verdict(p, min_games=8):
    if p.n < min_games:
        return f"{C.GRAY}few games{C.RST}"
    v = p.vs_rating
    if abs(v) < max(2.0, 0.8 * luck_margin(p.n)):
        return f"{C.YELLOW}normal{C.RST}"
    return f"{C.GREEN}strong{C.RST}" if v > 0 else f"{C.RED}weak spot{C.RST}"


def perf_cells(label, p, show_verdict=True):
    cells = [label, f"{p.n}", f"{p.pct('w'):.0f}%", f"{p.pct('d'):.0f}%", f"{p.pct('l'):.0f}%",
             good_bad(p.score, 55, 45) if p.n else "-", signed(p.vs_rating)]
    if show_verdict:
        cells.append(personal_verdict(p))
    return cells


PERF_HEAD = ["", "Games", "Win", "Draw", "Loss", "Score", "vs rating"]
PERF_LEGEND = ("Score = points per 100 games (win 1, draw 1/2).  vs rating = extra points per 100 games "
               "compared with what your and your opponents' ratings predicted (+ is good).")


def fmt_date(ts):
    try:
        return datetime.fromtimestamp(ts).strftime("%d %b %Y")
    except (OSError, OverflowError, ValueError, TypeError):
        return "?"


def side_games(games, color):
    return [g for g in games if g["color"] == color]


def first_moves(g, k):
    return tuple(clean_san(s) for s in g["moves"][:k])


def line_text(sans):
    return numbered(list(sans)) if sans else "(start position)"


def split_sessions(games, gap=1800):
    sess, cur, last = [], [], None
    for g in games:
        if last is not None and g["t"] - last > gap:
            sess.append(cur)
            cur = []
        cur.append(g)
        last = g["t"]
    if cur:
        sess.append(cur)
    return sess


# =====================================================================
# SECTION 5: PLAYING STYLE
# =====================================================================

ARCHETYPES = {
    "Gambiteer": ("You give material early for speed and attack.",
                  "Opponents who don't know the theory get crushed quickly.",
                  "Calm defenders who simply keep the pawn; endgames a pawn down.",
                  {"gambit", "sharp", "aggressive", "open"}),
    "Attacker": ("You go for the king: checks, sacrifices, opposite-side castling.",
                 "You win fast when the attack lands.",
                 "Over-pressing in balanced positions; leaving your own king loose.",
                 {"aggressive", "sharp", "open", "gambit"}),
    "Solid builder": ("You castle early, keep pawns healthy and avoid wild positions.",
                      "Few quick losses; steady results against weaker players.",
                      "Can drift into passive positions; sometimes too few winning chances.",
                      {"solid", "positional", "low_theory"}),
    "Endgame grinder": ("You do best in long games and simplified positions.",
                        "You squeeze points out of 'equal' endgames.",
                        "Sharp opening theory and early tactics against you.",
                        {"solid", "positional"}),
    "Counter-puncher": ("You let the opponent come forward, then hit back.",
                        "Punishing over-aggressive opponents.",
                        "Getting squeezed slowly by patient players.",
                        {"counterattack", "sharp", "flexible"}),
    "Clock fighter": ("Many of your games are decided by the clock.",
                      "You keep opponents under time pressure.",
                      "Losing good positions on time - your openings should be quick to play.",
                      {"low_theory", "solid", "flexible"}),
    "All-rounder": ("No single habit dominates - you play many kinds of positions.",
                    "Flexible; hard to prepare against.",
                    "Pick a repertoire on purpose so your openings work together.",
                    {"flexible", "solid", "open"}),
}


def clamp(x, lo=0.0, hi=100.0):
    return max(lo, min(hi, x))


def style_profile(games):
    """Turns habits from the games into 0-100 style scores and a plain-language archetype."""
    gs = [g for g in games if g.get("f", {}).get("plies", 0) >= 10]
    n = len(gs)
    if n < 20:
        return None
    fs = [g["f"] for g in gs]
    wins = [g for g in gs if g["res"] == "W"]
    losses = [g for g in gs if g["res"] == "L"]
    ev = {}
    ev["checks"] = sum(f["checks"] for f in fs) / n
    both_castled = [f for f in fs if f["castle_side"] and f["opp_castle_side"]]
    ev["opp_castle"] = 100.0 * sum(1 for f in both_castled if f["castle_side"] != f["opp_castle_side"]) / max(1, len(both_castled))
    ev["gambits"] = 100.0 * sum(1 for f in fs if f["gambit"] == "me") / n
    ev["fast_wins"] = 100.0 * sum(1 for g in wins if g["f"]["plies"] <= 60) / max(1, len(wins))
    ev["castle_early"] = 100.0 * sum(1 for f in fs if f["castle"] and f["castle"] <= 20) / n
    ev["never_castle"] = 100.0 * sum(1 for f in fs if not f["castle"] and f["plies"] >= 40) / n
    ev["queens_early"] = 100.0 * sum(1 for f in fs if f["queens_off"] and f["queens_off"] <= 40) / n
    ev["early_queen"] = 100.0 * sum(1 for f in fs if f["early_queen"]) / n
    ev["draws"] = 100.0 * sum(1 for g in gs if g["res"] == "D") / n
    ev["avg_moves"] = sum(f["plies"] for f in fs) / n / 2
    eg = [g for g in gs if g["f"]["endgame"]]
    ev["endgame_share"] = 100.0 * len(eg) / n
    p_all, p_eg = perf_of(gs), perf_of(eg)
    ev["endgame_vs"] = (p_eg.vs_rating - p_all.vs_rating) if len(eg) >= 15 else None
    ev["time_losses"] = 100.0 * sum(1 for g in losses if g["how"] == "time") / max(1, len(losses))
    ev["time_wins"] = 100.0 * sum(1 for g in wins if g["how"] == "time") / max(1, len(wins))
    lows = [f for f in fs if "low_clock" in f]
    ev["low_clock"] = 100.0 * sum(1 for f in lows if f["low_clock"]) / len(lows) if lows else None
    opens = [f["open_time"] for f in fs if "open_time" in f]
    ev["open_time"] = 100.0 * sum(opens) / len(opens) if opens else None
    ev["mate_wins"] = 100.0 * sum(1 for g in wins if g["how"] == "checkmate") / max(1, len(wins))
    ev["mate_losses"] = 100.0 * sum(1 for g in losses if g["how"] == "checkmate") / max(1, len(losses))
    accs = [g["acc"] for g in gs if g.get("acc")]
    ev["accuracy"] = sum(accs) / len(accs) if accs else None
    ev["acc_games"] = len(accs)

    axes = {}
    axes["Attack"] = clamp(0.30 * clamp((ev["checks"] - 1.5) / 5 * 100) + 0.20 * clamp(ev["opp_castle"] / 30 * 100)
                           + 0.25 * clamp(ev["gambits"] / 12 * 100) + 0.25 * clamp((ev["fast_wins"] - 15) / 45 * 100))
    axes["Solidity"] = clamp(0.40 * clamp((ev["castle_early"] - 25) / 55 * 100) + 0.20 * clamp(ev["draws"] / 12 * 100)
                             + 0.20 * (100 - clamp(ev["early_queen"] / 35 * 100)) + 0.20 * (100 - clamp(ev["never_castle"] / 25 * 100)))
    axes["Gambit appetite"] = clamp(ev["gambits"] / 12 * 100)
    axes["Endgame skill"] = clamp(50 + 4 * ev["endgame_vs"]) if ev["endgame_vs"] is not None else None
    axes["Clock control"] = clamp(100 - ev["time_losses"] * 2.2 - (ev["low_clock"] or 0) * 0.5)
    axes["Tactical finish"] = clamp((ev["mate_wins"] - 5) / 35 * 100)

    if axes["Gambit appetite"] >= 60:
        arch = "Gambiteer"
    elif ev["time_losses"] >= 30:
        arch = "Clock fighter"
    elif axes["Attack"] >= 62:
        arch = "Attacker"
    elif axes["Endgame skill"] is not None and axes["Endgame skill"] >= 68:
        arch = "Endgame grinder"
    elif axes["Solidity"] >= 62 and axes["Attack"] < 50:
        arch = "Solid builder"
    elif ev["mate_losses"] < 20 and axes["Attack"] < 45 and ev["fast_wins"] >= 35:
        arch = "Counter-puncher"
    else:
        arch = "All-rounder"
    return {"axes": axes, "evidence": ev, "archetype": arch, "tags": set(ARCHETYPES[arch][3]), "games": n}


def show_style(st, who="You"):
    section("Playing style", "Worked out from habits in your games - a rough guide, not a verdict.")
    if not st:
        note("Not enough games yet (need about 20+ finished games).")
        return
    arch = st["archetype"]
    desc, strength, watch, _ = ARCHETYPES[arch]
    print(f"  {C.MAGENTA}{C.BOLD}{who}: {arch}{C.RST}  -  {desc}")
    print(f"  {C.GREEN}Strength:{C.RST} {strength}")
    print(f"  {C.ORANGE}Watch out for:{C.RST} {watch}\n")
    for name, val in st["axes"].items():
        if val is None:
            print(f"  {name:<16} {C.GRAY}not enough games{C.RST}")
        else:
            print(f"  {name:<16} {meter(val)} {val:3.0f}")
    ev = st["evidence"]
    print(f"\n  {C.GRAY}Evidence:{C.RST} {ev['checks']:.1f} checks per game | castled by move 10 in {ev['castle_early']:.0f}% | "
          f"opposite-side castling {ev['opp_castle']:.0f}% | gambits {ev['gambits']:.1f}% of games")
    print(f"            wins in under 30 moves {ev['fast_wins']:.0f}% | average game {ev['avg_moves']:.0f} moves | "
          f"draws {ev['draws']:.0f}% | endgames reached {ev['endgame_share']:.0f}%")
    extra = f"            losses on time {ev['time_losses']:.0f}% of losses"
    if ev["low_clock"] is not None:
        extra += f" | under 10% of your clock in {ev['low_clock']:.0f}% of games"
    if ev["open_time"] is not None:
        extra += f" | first 10 moves use {ev['open_time']:.0f}% of your time"
    print(extra)
    if ev["accuracy"] is not None:
        print(f"            average accuracy {ev['accuracy']:.1f}% (from {ev['acc_games']} analysed games)")


# =====================================================================
# SECTION 6: PROFILE REPORT
# =====================================================================

def show_ratings(p):
    section("Ratings")
    rows = []
    for speed in ("bullet", "blitz", "rapid", "classical", "daily", "ultrabullet"):
        d = p.ratings.get(speed)
        if not d:
            continue
        rec = d.get("record")
        rec_txt = f"{C.GREEN}{rec[0]}W{C.RST} {C.RED}{rec[1]}L{C.RST} {C.GRAY}{rec[2]}D{C.RST}" if rec else f"{d.get('games', 0)} games"
        lich = ""
        if p.site == "chesscom" and d.get("rating"):
            lich = f"~{to_lichess_rating(d['rating'], 'chesscom', speed)}"
        rows.append([speed.capitalize(), f"{C.CYAN}{d.get('rating') or '-'}{C.RST}" + ("?" if d.get("provisional") else ""),
                     f"{C.YELLOW}{d.get('best') or '-'}{C.RST}", rec_txt] + ([lich] if p.site == "chesscom" else []))
    head = ["Format", "Now", "Best", "Record"] + (["Lichess equiv."] if p.site == "chesscom" else [])
    if rows:
        table(head, rows)
    if p.extra.get("puzzles"):
        print(f"  Puzzles: {p.extra['puzzles']}" + (f"   Puzzle Rush best: {p.extra['puzzle_rush']}" if p.extra.get("puzzle_rush") else ""))
    if p.site == "chesscom":
        note("  Lichess equiv. is a rough conversion used to pick your level in Lichess's database.")


def show_results(p, games):
    section("Results overview", PERF_LEGEND)
    rows = [perf_cells("All games", perf_of(games)),
            perf_cells("As White", perf_of(side_games(games, "w"))),
            perf_cells("As Black", perf_of(side_games(games, "b")))]
    for speed in ("bullet", "blitz", "rapid", "classical", "daily"):
        sg = [g for g in games if g["speed"] == speed]
        if sg:
            rows.append(perf_cells(speed.capitalize(), perf_of(sg)))
    table(PERF_HEAD + ["Verdict"], rows)


def show_endings(games):
    section("How your games end")
    for res, title, col in (("W", "Your wins", C.GREEN), ("L", "Your losses", C.RED), ("D", "Draws", C.YELLOW)):
        sub = [g for g in games if g["res"] == res]
        if not sub:
            continue
        cnt = Counter(g["how"] for g in sub)
        parts = [f"{how} {100.0 * c / len(sub):.0f}%" for how, c in cnt.most_common(4)]
        print(f"  {col}{title:<12}{C.RST} ({len(sub)}): " + " | ".join(parts))
    losses = [g for g in games if g["res"] == "L"]
    if losses:
        t = 100.0 * sum(1 for g in losses if g["how"] == "time") / len(losses)
        m = 100.0 * sum(1 for g in losses if g["how"] == "checkmate") / len(losses)
        tips = []
        if t >= 25:
            tips.append(f"{t:.0f}% of your losses are on time - play your openings faster or choose a slower format.")
        if m >= 35:
            tips.append(f"{m:.0f}% of your losses end in checkmate - check your king's safety every few moves.")
        if not tips:
            tips.append("Most losses come from being outplayed on the board (resignations), not from the clock.")
        for tip in tips:
            print(f"  {C.CYAN}Tip:{C.RST} {tip}")


def show_heatmap(games):
    section("Activity (last year)")
    daily = Counter(datetime.fromtimestamp(g["t"]).strftime("%Y-%m-%d") for g in games)
    cols = max(20, min(52, term_width() - 10))
    today = datetime.today().date()
    last = datetime.fromtimestamp(games[-1]["t"]).date() if games else today
    if (today - last).days > 30:
        today = last
        print(f"  {C.GRAY}(no recent games - showing the year up to {fmt_date(games[-1]['t'])}){C.RST}")
    start = today - timedelta(days=cols * 7 - 1)
    start -= timedelta(days=(start.weekday() + 1) % 7)            # start on a Sunday
    labels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    for row in range(7):
        line = f"  {C.GRAY}{labels[row] if row in (1, 3, 5) else '   '} {C.RST}"
        for col in range(cols + 1):
            d = start + timedelta(days=col * 7 + row)
            if d > today:
                line += " "
                continue
            v = daily.get(d.strftime("%Y-%m-%d"), 0)
            ch = C.H0 if v == 0 else C.H1 if v <= 2 else C.H2 if v <= 5 else C.H3 if v <= 9 else C.H4
            line += f"{ch}#{C.RST}"
        print(line)
    active = sum(1 for k in daily if k >= start.strftime("%Y-%m-%d"))
    print(f"  {C.GRAY}# = a day; brighter = more games (1-2, 3-5, 6-9, 10+). Active on {active} days in this period.{C.RST}")


def show_time_patterns(games):
    section("When you play best", "Only time slots with at least 15 games are judged.")
    slots = defaultdict(Perf)
    days = defaultdict(Perf)
    for g in games:
        dt = datetime.fromtimestamp(g["t"])
        slots[dt.hour // 3].add(g)
        days[dt.strftime("%a")].add(g)
    rows = []
    for k in sorted(slots):
        p = slots[k]
        rows.append([f"{k * 3:02d}:00-{k * 3 + 3:02d}:00", str(p.n), good_bad(p.score) if p.n else "-", signed(p.vs_rating),
                     personal_verdict(p, 15)])
    table(["Time of day", "Games", "Score", "vs rating", ""], rows)
    judged = [(k, p) for k, p in slots.items() if p.n >= 15]
    if len(judged) >= 2:
        best = max(judged, key=lambda kp: kp[1].vs_rating)
        worst = min(judged, key=lambda kp: kp[1].vs_rating)
        if best[1].vs_rating - worst[1].vs_rating >= 4:
            print(f"  {C.GREEN}Best:{C.RST} {best[0] * 3:02d}:00-{best[0] * 3 + 3:02d}:00   "
                  f"{C.RED}Worst:{C.RST} {worst[0] * 3:02d}:00-{worst[0] * 3 + 3:02d}:00  "
                  f"(a {best[1].vs_rating - worst[1].vs_rating:.0f}-point gap per 100 games)")
    dd = [f"{d} {good_bad(days[d].score, text=f'{days[d].score:.0f}')}" for d in
          ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun") if days[d].n >= 10]
    if dd:
        print("  By weekday (score): " + "  ".join(dd))


def show_tilt(games):
    section("Sessions and tilt", "A session = games with less than 30 minutes between them.")
    sess = split_sessions(games)
    by_pos = {"1st game": Perf(), "2nd-3rd": Perf(), "4th-6th": Perf(), "7th+": Perf()}
    after = {"after a win": Perf(), "after a loss": Perf(), "after a draw": Perf()}
    requeue = 0
    streak = {"W": 0, "L": 0}
    best = {"W": 0, "L": 0}
    for s in sess:
        for i, g in enumerate(s):
            key = "1st game" if i == 0 else "2nd-3rd" if i < 3 else "4th-6th" if i < 6 else "7th+"
            by_pos[key].add(g)
            if i > 0:
                prev = s[i - 1]
                after[{"W": "after a win", "L": "after a loss", "D": "after a draw"}[prev["res"]]].add(g)
                if prev["res"] == "L" and g["t"] - prev["t"] <= 120 + (g.get("base") or 0) * 2:
                    requeue += 1
    for g in games:
        for r in ("W", "L"):
            streak[r] = streak[r] + 1 if g["res"] == r else 0
            best[r] = max(best[r], streak[r])
    table(["", "Games", "Score", "vs rating", ""],
          [[k, str(p.n), good_bad(p.score) if p.n else "-", signed(p.vs_rating), personal_verdict(p, 15)]
           for k, p in list(by_pos.items()) + list(after.items()) if p.n])
    lens = [len(s) for s in sess]
    print(f"  Sessions: {len(sess)}  |  average {sum(lens) / max(1, len(lens)):.1f} games  |  "
          f"longest win streak {C.GREEN}{best['W']}{C.RST}  |  longest losing streak {C.RED}{best['L']}{C.RST}  |  "
          f"instant re-queues after a loss: {requeue}")
    al, aw = after["after a loss"], after["after a win"]
    if al.n >= 15 and aw.n >= 15 and aw.vs_rating - al.vs_rating >= 4:
        print(f"  {C.CYAN}Tip:{C.RST} after a loss you score {aw.vs_rating - al.vs_rating:.0f} points per 100 games worse than "
              f"after a win. A short break after losing would likely save rating.")
    late = by_pos["7th+"]
    if late.n >= 15 and late.vs_rating <= by_pos["1st game"].vs_rating - 5:
        print(f"  {C.CYAN}Tip:{C.RST} you play worse after 6+ games in a row - shorter sessions may help.")


def repertoire_table(games, color, depth_label="family", min_games=4, limit=10):
    groups = defaultdict(list)
    for g in games:
        f = g.get("f", {})
        name = family(f.get("op")) if depth_label == "family" else variation(f.get("op"))
        groups[name].append(g)
    rows = []
    for name, gs in sorted(groups.items(), key=lambda kv: -len(kv[1]))[:limit]:
        if len(gs) < min_games:
            continue
        p = perf_of(gs)
        rows.append(perf_cells(name[:48], p))
    return rows


def show_repertoire(p, games):
    section("Your opening repertoire", PERF_LEGEND)
    w = side_games(games, "w")
    b = side_games(games, "b")
    if w:
        fm = defaultdict(list)
        for g in w:
            if g["moves"]:
                fm["1. " + clean_san(g["moves"][0])].append(g)
        print(f"\n  {C.WHITE}{C.BOLD}As White - first move{C.RST}")
        table(PERF_HEAD + ["Verdict"], [perf_cells(k, perf_of(v)) for k, v in sorted(fm.items(), key=lambda kv: -len(kv[1]))[:5]])
        print(f"\n  {C.WHITE}{C.BOLD}As White - openings{C.RST}")
        rows = repertoire_table(w, "w", "variation")
        table(PERF_HEAD + ["Verdict"], rows) if rows else note("  Not enough games per opening yet.")
    for first, title in (("e4", "against 1.e4"), ("d4", "against 1.d4"), (None, "against other first moves")):
        sub = [g for g in b if g["moves"] and ((clean_san(g["moves"][0]) == first) if first else
                                               clean_san(g["moves"][0]) not in ("e4", "d4"))]
        if len(sub) < 4:
            continue
        print(f"\n  {C.WHITE}{C.BOLD}As Black {title}{C.RST} ({len(sub)} games)")
        rows = repertoire_table(sub, "b", "variation")
        table(PERF_HEAD + ["Verdict"], rows) if rows else note("  Not enough games per opening yet.")


def show_best_worst(games):
    groups = defaultdict(list)
    for g in games:
        groups[(g["color"], variation(g.get("f", {}).get("op")))].append(g)
    scored = [(k, perf_of(v)) for k, v in groups.items() if len(v) >= 10]
    if len(scored) < 3:
        return
    scored.sort(key=lambda kp: kp[1].vs_rating)
    section("Best and worst openings for you", "Openings with 10+ games, ranked by score vs rating.")
    for title, items, col in (("Best", scored[::-1][:3], C.GREEN), ("Worst", scored[:3], C.RED)):
        for (color, name), pf in items:
            print(f"  {col}{title:<6}{C.RST} {'White' if color == 'w' else 'Black'}: {name[:48]:<48} "
                  f"{pf.n:>4} games  {signed(pf.vs_rating)} vs rating")


def build_tree(games, max_ply=16):
    """Position tree keyed by move sequence (clean SAN): visits, results and moves played next."""
    tree = defaultdict(lambda: {"n": 0, "perf": Perf(), "next": Counter(), "uci": None})
    for g in games:
        sans = [clean_san(s) for s in g["moves"][:max_ply + 1]]
        ucis = g.get("f", {}).get("uci", [])
        for k in range(min(max_ply, len(sans)) + 1):
            node = tree[tuple(sans[:k])]
            node["n"] += 1
            node["perf"].add(g)
            if node["uci"] is None and len(ucis) >= k:
                node["uci"] = tuple(ucis[:k])
            if k < len(sans):
                node["next"][sans[k]] += 1
    return tree


def show_trouble_replies(games, color, min_games=5):
    """Opponent replies after which you score badly (from your own games, no database needed)."""
    tree = build_tree(side_games(games, color), 12)
    overall = perf_of(side_games(games, color))
    bad = []
    for key, node in tree.items():
        k = len(key)
        opp_moved_last = k > 0 and ((k % 2 == 0) if color == "w" else (k % 2 == 1))
        if not opp_moved_last or node["n"] < min_games:
            continue
        pf = node["perf"]
        if pf.vs_rating <= overall.vs_rating - 12 and pf.score <= 42:
            parent = tree[key[:-1]]
            if node["n"] >= 0.15 * parent["n"] or node["n"] >= 8:
                bad.append((pf.vs_rating - overall.vs_rating, key, pf))
    bad.sort()
    shown, seen = 0, []
    for diff, key, pf in bad:
        if any(key[:len(s)] == s for s in seen):
            continue                                   # skip children of a line already shown
        seen.append(key)
        print(f"  {C.RED}x{C.RST} {line_text(key):<56} {pf.n:>3} games, you score {pf.score:.0f} ({signed(diff)} vs your usual)")
        shown += 1
        if shown >= 6:
            break
    return shown


def show_drift(games):
    if len(games) < 60:
        return
    cut = int(len(games) * 0.75)
    old, new = games[:cut], games[cut:]
    section("Repertoire changes", f"Your latest {len(new)} games compared with the {len(old)} before them.")
    for color, title in (("w", "White"), ("b", "Black")):
        o = Counter(variation(g["f"]["op"]) for g in old if g["color"] == color)
        nw = Counter(variation(g["f"]["op"]) for g in new if g["color"] == color)
        to, tn = sum(o.values()) or 1, sum(nw.values()) or 1
        changes = []
        for name in set(o) | set(nw):
            d = 100.0 * nw[name] / tn - 100.0 * o[name] / to
            if abs(d) >= 5 and (nw[name] >= 3 or o[name] >= 6):
                changes.append((d, name))
        changes.sort(reverse=True)
        if changes:
            ups = [f"{C.GREEN}+{d:.0f}%{C.RST} {nm}" for d, nm in changes if d > 0][:3]
            downs = [f"{C.RED}{d:.0f}%{C.RST} {nm}" for d, nm in changes if d < 0][-3:]
            print(f"  {title}: " + "; ".join(ups + downs))
        else:
            print(f"  {title}: no big changes.")


def report_profile(p, book, opts):
    games = [g for g in p.games if not opts.get("rated_only") or g["rated"]]
    if opts.get("speed"):
        games = [g for g in games if g["speed"] == opts["speed"]]
    for g in games:
        game_features(g, book)
    banner(p.label, f"{len(games)} games from {fmt_date(games[0]['t']) if games else '-'} to "
                    f"{fmt_date(games[-1]['t']) if games else '-'}" + (f"  |  {opts['speed']} only" if opts.get("speed") else ""))
    extra = []
    if p.extra.get("title"):
        extra.append(f"Title: {p.extra['title']}")
    if p.extra.get("country"):
        extra.append(f"Country: {p.extra['country']}")
    if p.extra.get("joined"):
        extra.append(f"Joined: {fmt_date(p.extra['joined'])}")
    if extra:
        print("  " + "   ".join(extra))
    show_ratings(p)
    if not games:
        warn("No finished standard games found.")
        return None
    show_results(p, games)
    show_endings(games)
    show_heatmap(games)
    show_time_patterns(games)
    show_tilt(games)
    st = style_profile(games)
    show_style(st)
    show_repertoire(p, games)
    show_best_worst(games)
    for color, title in (("w", "as White"), ("b", "as Black")):
        section(f"Opponent replies that hurt you {title}", "Positions after the opponent's move where your score drops a lot.")
        if not show_trouble_replies(games, color):
            note("  Nothing stands out - no reply hurts you much more than average.")
    show_drift(games)
    return st


# =====================================================================
# SECTION 7: OPENING LEAKS (your moves vs the best popular move at your level)
# =====================================================================

def player_level(p, speed=None):
    speed = speed or p.main_speed()
    r = p.rating_for(speed)
    lr = to_lichess_rating(r, p.site, speed)
    return speed, r, lr, group_for(lr)


def move_stats(data, color_white):
    """Explorer moves -> list of dicts with games, share and score for the side to move."""
    moves = data.get("moves", [])
    total = sum(m.get("white", 0) + m.get("draws", 0) + m.get("black", 0) for m in moves) or 1
    out = []
    for m in moves:
        n, score, w, d, l = score_for(m.get("white", 0), m.get("draws", 0), m.get("black", 0), color_white)
        if not n:
            continue
        out.append({"san": m.get("san"), "uci": m.get("uci"), "n": n, "share": 100.0 * n / total,
                    "score": score, "win": w, "draw": d, "loss": l,
                    "adj": (score * n + 50.0 * 150) / (n + 150)})      # shrunk toward 50 for small samples
    return out


def best_move(stats, min_share=4.0, min_games=80):
    pool = [m for m in stats if m["share"] >= min_share and m["n"] >= min_games]
    if not pool:
        pool = sorted(stats, key=lambda m: -m["n"])[:1]
    return max(pool, key=lambda m: (m["adj"], m["n"])) if pool else None


def find_leaks(p, book, explorer, speed=None, max_positions=25, min_visits=4, progress=True):
    games = [g for g in p.games]
    for g in games:
        game_features(g, book)
    speed, r, lr, grp = player_level(p, speed)
    leaks, checked = [], 0
    for color in ("w", "b"):
        tree = build_tree(side_games(games, color), 14)
        cands = []
        for key, node in tree.items():
            k = len(key)
            my_turn = (k % 2 == 0) if color == "w" else (k % 2 == 1)
            if my_turn and node["n"] >= min_visits and node["next"] and node["uci"] is not None and len(node["uci"]) == k:
                cands.append((node["n"], key, node))
        cands.sort(key=lambda c: -c[0])
        for visits, key, node in cands[:max_positions]:
            checked += 1
            if progress:
                print(f"\r{C.GRAY}  Checking your positions against Lichess's database: {checked}   {C.RST}", end="", flush=True)
            data, _ = explorer.at_level(list(node["uci"]), speed, grp)
            stats = move_stats(data, color == "w")
            if not stats:
                continue
            mine_san, mine_n = node["next"].most_common(1)[0]
            mine = next((m for m in stats if clean_san(m["san"]) == mine_san), None)
            best = best_move(stats)
            if not best or clean_san(best["san"]) == mine_san:
                continue
            my_games = [g for g in side_games(games, color) if first_moves(g, len(key) + 1) == key + (mine_san,)]
            pf = perf_of(my_games)
            if mine is None or mine["n"] < 50:
                gap = None
                if mine is None or mine["n"] < 20:
                    if pf.n >= 4 and pf.vs_rating < -5:
                        leaks.append({"color": color, "key": key, "uci": node["uci"], "visits": visits, "mine": mine_san,
                                      "mine_stats": mine, "best": best, "gap": None, "perf": pf, "rare": True})
                continue
            gap = best["adj"] - mine["adj"]
            if gap >= 2.5:
                leaks.append({"color": color, "key": key, "uci": node["uci"], "visits": visits, "mine": mine_san,
                              "mine_stats": mine, "best": best, "gap": gap, "perf": pf, "rare": False})
    if progress and checked:
        print()
    leaks.sort(key=lambda L: -((L["gap"] or 4) * L["visits"]))
    return leaks, (speed, r, lr, grp)


def report_leaks(p, book, explorer, speed=None, limit=10):
    banner(p.label, "Opening leaks: where your usual move scores worse than another popular move")
    leaks, (speed, r, lr, grp) = find_leaks(p, book, explorer, speed)
    print(f"  Level used: {speed}, rating {r}" + (f" (~{lr} on Lichess)" if p.site == "chesscom" else "")
          + f"  ->  Lichess games rated {group_label(grp)}")
    section("Your biggest opening leaks", "Ranked by points lost x how often you reach the position.")
    if not leaks:
        print(f"  {C.GREEN}No clear leaks found{C.RST} - your usual moves score as well as the alternatives at your level.")
        return leaks
    for i, L in enumerate(leaks[:limit], 1):
        who = "White" if L["color"] == "w" else "Black"
        mv_num = numbered([L["mine"]], len(L["key"]))
        best_num = numbered([L["best"]["san"]], len(L["key"]))
        print(f"\n  {C.BOLD}{i}. {line_text(L['key'])}{C.RST}  {C.GRAY}(you, {who}, reached this {L['visits']} times){C.RST}")
        if L["rare"]:
            print(f"     You usually play {C.ORANGE}{mv_num}{C.RST} - rarely played at your level, and you score "
                  f"{signed(L['perf'].vs_rating)} vs rating with it ({L['perf'].n} games).")
        else:
            ms = L["mine_stats"]
            print(f"     You usually play {C.ORANGE}{mv_num}{C.RST}: scores {ms['score']:.0f} at your level ({ms['n']:,} games).")
        b = L["best"]
        print(f"     Better: {C.GREEN}{best_num}{C.RST}: scores {b['score']:.0f} ({b['n']:,} games, played {b['share']:.0f}% of the time)"
              + (f"  ->  {C.GREEN}+{L['gap']:.1f}{C.RST} points per 100 games" if L["gap"] else ""))
        if L["perf"].n:
            pf = L["perf"]
            print(f"     Your own results after {mv_num}: {pf.w}W {pf.l}L {pf.d}D ({signed(pf.vs_rating)} vs rating)")
    print(f"\n  {C.CYAN}Next:{C.RST} add these to your training deck so the better move becomes automatic "
          f"(menu: 8 Build a training deck -> 2 Fix my opening leaks).")
    return leaks
