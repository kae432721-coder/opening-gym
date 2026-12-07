

# =====================================================================
# SECTION 12c: GAME ANALYSIS REPORT, PRACTICE PLAN AND PUZZLES
# =====================================================================

LICHESS_TRAIN = "https://lichess.org/training/"
LICHESS_PRACTICE = "https://lichess.org/practice"

# key: (what you missed, Lichess puzzle theme, tip)
MISSED_INFO = {
    "hangingPiece": ("Free pieces you didn't take", "hangingPiece", "After every opponent move ask: did they leave something unprotected?"),
    "fork": ("Forks", "fork", "Look for a square where one of your pieces hits two targets (king, queen, rook, loose pieces)."),
    "pin": ("Pins", "pin", "A piece that can't move because something bigger stands behind it is a target: attack it again."),
    "skewer": ("Skewers", "skewer", "Line up your rook, bishop or queen on a big piece with another one behind it."),
    "discoveredAttack": ("Discovered attacks", "discoveredAttack", "When one of your pieces blocks your own rook, bishop or queen, moving it can attack twice."),
    "doubleCheck": ("Double checks", "doubleCheck", "A double check forces the king to move; look for it when two of your pieces line up."),
    "capturingDefender": ("Removing the defender", "capturingDefender", "Take the piece that guards a target, then take the target."),
    "sacrifice": ("Sacrifices", "sacrifice", "Count what you get back: a sacrifice that forces mate or wins more material is not a loss."),
    "promotion": ("Pawn promotion", "promotion", "Passed pawns on the 6th and 7th rank: look for ways to force them through."),
    "quietMove": ("Quiet winning moves", "quietMove", "Not every win starts with a check or capture: look for moves that trap pieces or create two threats."),
    "advantage": ("Winning material in other ways", "advantage", "Checks, captures, threats - in that order - when your opponent has just slipped."),
    "mate": ("Checkmates", "mate", "Always look at every check you have; many mates are only two or three moves long."),
    "backRankMate": ("Back-rank mates", "backRankMate", "A king stuck behind its own pawns can be mated by a rook or queen on the back rank."),
    "smotheredMate": ("Smothered mates", "smotheredMate", "A king surrounded by its own pieces can be mated by a single knight."),
}
# key: (what happened to you, tip)
SLIP_INFO = {
    "hangingPiece": ("Left material unprotected (or gave it away)", "Before you let go of a piece: can it be taken for free? Check every capture your opponent has."),
    "ignoredThreat": ("Missed what the opponent's move threatened", "Start every move by asking: what does my opponent's last move attack?"),
    "allowedMate": ("Allowed a checkmate", "Look at every check your opponent could give after your move - especially on your back rank."),
    "fork": ("Walked into a fork", "Watch the squares where one enemy piece (often a knight) could hit two of yours."),
    "pin": ("Got pinned", "Don't line up your king or queen with an enemy bishop, rook or queen."),
    "skewer": ("Got skewered", "Keep your king and queen off open lines your opponent's long-range pieces control."),
    "discoveredAttack": ("Missed a discovered attack", "When an enemy piece stands in front of their own rook, bishop or queen, expect it to move with a threat."),
    "doubleCheck": ("Allowed a double check", "Two enemy pieces aiming at your king through one blocker is a warning sign."),
    "capturingDefender": ("Lost the defender of a piece", "If one piece guards two things, it can be taken or chased away."),
    "backRankMate": ("Back-rank weakness", "Give your king an escape square (a pawn move like h3) once the queens are still on."),
    "smotheredMate": ("Smothered mate", "Keep an escape square next to your king when enemy knights are close."),
    "tactic": ("Lost material to a combination", "Look one move deeper: after your move, what are your opponent's checks, captures and threats?"),
    "positional": ("Weaker plan or move (no immediate tactic)", "Compare two or three candidate moves instead of playing the first one you see."),
}
EG_INFO = {
    "pawn": ("King and pawn endgames", "pawnEndgame", "Opposition, key squares and counting pawn races decide these."),
    "rook": ("Rook endgames", "rookEndgame", "Keep your rook active and behind passed pawns; learn the Lucena and Philidor positions."),
    "bishop": ("Bishop endgames", "bishopEndgame", "Put your pawns on the other colour from your bishop; opposite-coloured bishops are often drawn."),
    "knight": ("Knight endgames", "knightEndgame", "Knights are slow: centralise your king, and beware of passed pawns on the rook files."),
    "minor": ("Bishop against knight", "endgame", "Bishops like open boards with pawns on both wings; knights like closed, one-wing positions."),
    "rookminor": ("Rook + minor piece endgames", "endgame", "When ahead, trade pieces (not pawns) into an endgame you know; when behind, keep pieces on."),
    "queen": ("Queen endgames", "queenEndgame", "Keep your king safe from checks; a passed pawn supported by the queen wins."),
    "other": ("Endgames with several heavy pieces", "endgame", "Bring your king in once the queens are gone; trade pieces when ahead."),
}
PHASES = ("opening", "middlegame", "endgame")
SPEED_ORDER = {s: i for i, s in enumerate(("all",) + SPEEDS + ("ultrabullet", "other"))}


def motif_group(key):
    return "mate" if key.startswith("mateIn") or key == "mate" else key


def train_url(theme):
    return LICHESS_TRAIN + theme


def move_label(k):
    return f"{k // 2 + 1}{'.' if k % 2 == 0 else '...'}"


def game_ref(F, k=None):
    when = fmt_date(F["t"]) if F.get("t") else ""
    mv = f", move {move_label(k)}" if k is not None else ""
    return f"vs {F['opp']} ({F['speed']}, {when}{mv})" + (f" {F['url']}" if F.get("url") else "")


# ------------------------------------------------------------ console + HTML in one go

class Report:
    """Prints sections to the console and keeps the same content for an HTML file."""
    TONES = {"good": "GREEN", "bad": "RED", "warn": "ORANGE", "mute": "GRAY", "accent": "CYAN", "bold": "BOLD"}

    def __init__(self, title, subtitle=""):
        self.title, self.subtitle = title, subtitle
        self.parts = []
        self.top = []
        banner(title, subtitle)

    def _c(self, tone):
        return getattr(C, self.TONES.get(tone or "", ""), "") if tone else ""

    @staticmethod
    def _h(text):
        t = html.escape(str(text))
        return re.sub(r"(https?://[^\s<]+)", r'<a href="\1" target="_blank" rel="noopener">\1</a>', t)

    def h(self, title, hint=""):
        section(title, hint)
        self.parts.append(f"<h2>{html.escape(title)}</h2>" + (f"<p class='hint'>{html.escape(hint)}</p>" if hint else ""))

    def p(self, text, tone=None, html_only=False):
        if not html_only:
            print("  " + self._c(tone) + text + (C.RST if tone else ""))
        self.parts.append(f"<p class='{tone or ''}'>{self._h(text)}</p>")

    def cell(self, c):
        return (c, None) if not isinstance(c, tuple) else c

    def table(self, head, rows, aligns=None):
        if not rows:
            return
        con = [[self._c(t) + str(x) + (C.RST if t else "") for x, t in map(self.cell, r)] for r in rows]
        table(head, con, aligns)
        h = "<table><thead><tr>" + "".join(f"<th>{html.escape(str(x))}</th>" for x in head) + "</tr></thead><tbody>"
        for r in rows:
            h += "<tr>" + "".join(f"<td class='{t or ''}'>{self._h(x)}</td>" for x, t in map(self.cell, r)) + "</tr>"
        self.parts.append(h + "</tbody></table>")

    def items(self, rows, numbered=False):
        for i, r in enumerate(rows, 1):
            text, tone = self.cell(r)
            print("  " + (f"{i}. " if numbered else "- ") + self._c(tone) + str(text).replace("\n", "\n     ") + (C.RST if tone else ""))
        tag = "ol" if numbered else "ul"
        self.parts.append(f"<{tag}>" + "".join(f"<li class='{self.cell(r)[1] or ''}'>{self._h(self.cell(r)[0]).replace(chr(10), '<br>')}</li>" for r in rows) + f"</{tag}>")

    def chart(self, title, series, lo=0, hi=100, fmt="{:.0f}"):
        """HTML-only line chart. series = [(label, value)]."""
        if len(series) < 2:
            return
        w, hgt, pad = 640, 180, 30
        xs = [pad + i * (w - 2 * pad) / (len(series) - 1) for i in range(len(series))]
        ys = [hgt - pad - (v - lo) / max(1e-9, hi - lo) * (hgt - 2 * pad) for _, v in series]
        pts = " ".join(f"{x:.1f},{y:.1f}" for x, y in zip(xs, ys))
        dots = "".join(f"<circle cx='{x:.1f}' cy='{y:.1f}' r='4'><title>{html.escape(lab)}: {fmt.format(v)}</title></circle>"
                       for (lab, v), x, y in zip(series, xs, ys))
        labels = "".join(f"<text x='{x:.1f}' y='{hgt - 8}' text-anchor='middle'>{html.escape(lab)}</text>"
                         for i, ((lab, _), x) in enumerate(zip(series, xs)) if len(series) <= 12 or i % max(1, len(series) // 8) == 0)
        grid = "".join(f"<line x1='{pad}' x2='{w - pad}' y1='{hgt - pad - f * (hgt - 2 * pad):.1f}' y2='{hgt - pad - f * (hgt - 2 * pad):.1f}' class='g'/>"
                       f"<text x='4' y='{hgt - pad - f * (hgt - 2 * pad) + 4:.1f}'>{fmt.format(lo + f * (hi - lo))}</text>" for f in (0, 0.5, 1))
        self.parts.append(f"<figure><figcaption>{html.escape(title)}</figcaption><svg viewBox='0 0 {w} {hgt}' role='img' "
                          f"aria-label='{html.escape(title)}'>{grid}<polyline points='{pts}'/>{dots}{labels}</svg></figure>")

    def save(self, path):
        css = ("body{font:16px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:1000px;margin:0 auto;padding:24px;color:#1d2420;background:#f7f6f1}"
               "h1{margin:0 0 4px}h2{margin-top:34px;padding-top:12px;border-top:2px solid #dcd8cc}.sub,.hint{color:#6b726d}.hint{font-size:14px;margin-top:-6px}"
               "table{border-collapse:collapse;width:100%;margin:8px 0 16px;font-size:14.5px;background:#fff}th,td{padding:6px 9px;border-bottom:1px solid #e6e3da;text-align:left;vertical-align:top}"
               "th{background:#efede6;font-weight:700}td.good{color:#1f7a45;font-weight:700}td.bad{color:#b3261e;font-weight:700}td.warn{color:#a15c00}td.mute{color:#6b726d}"
               "p.good,li.good{color:#1f7a45}p.bad,li.bad{color:#b3261e}p.warn,li.warn{color:#a15c00}p.mute,li.mute{color:#6b726d}p.accent,li.accent{color:#1d5fa8}"
               "a{color:#1d5fa8;word-break:break-all}.plan{background:#fff;border:2px solid #2f6b4f;border-radius:12px;padding:6px 20px 14px}.plan li{margin:8px 0}"
               "figure{margin:10px 0 18px;background:#fff;padding:10px;border-radius:10px}figcaption{font-weight:700;font-size:14px}svg{width:100%;height:auto}"
               "svg polyline{fill:none;stroke:#2f6b4f;stroke-width:2.5}svg circle{fill:#2f6b4f}svg text{font-size:11px;fill:#6b726d}svg .g{stroke:#e6e3da}"
               "@media(prefers-color-scheme:dark){body{background:#141816;color:#e8ece9}table,figure,.plan{background:#1d2320}th{background:#242b27}th,td{border-color:#2f3833}"
               "td.good,p.good,li.good{color:#6fd39b}td.bad,p.bad,li.bad{color:#ff8a80}a,p.accent,li.accent{color:#8ab4f8}svg polyline{stroke:#6fd39b}svg circle{fill:#6fd39b}}")
        doc = (f"<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
               f"<title>{html.escape(self.title)}</title><style>{css}</style></head><body><h1>{html.escape(self.title)}</h1>"
               f"<p class='sub'>{html.escape(self.subtitle)}</p>{''.join(self.top)}{''.join(self.parts)}"
               f"<p class='hint'>Made by Chess Scout {VERSION}. Accuracy and winning chances use the same formulas as Lichess.</p></body></html>")
        Path(path).write_text(doc, encoding="utf-8")
        return path


# ------------------------------------------------------------ numbers for a group of games

def pct(a, b):
    return 100.0 * a / b if b else 0.0


def avg(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def acc_cell(a):
    if a is None:
        return ("-", "mute")
    return (f"{a:.0f}%", "good" if a >= 85 else "bad" if a < 70 else None)


def group_stats(fs):
    n = len(fs)
    st = {"n": n, "perf": perf_of(fs)}
    st["acc"] = avg([F["acc"] for F in fs])
    for c in ("blunder", "mistake", "inaccuracy", "miss"):
        st[c] = sum(F["counts"].get(c, 0) for F in fs) / max(1, n)
    st["missed"] = sum(len(F["missed"]) for F in fs) / max(1, n)
    wins = [F for F in fs if F["max_w"] is not None and F["max_w"] >= 80]
    st["had_win"], st["converted"] = len(wins), sum(1 for F in wins if F["res"] == "W")
    lost = [F for F in fs if F["min_w"] is not None and F["min_w"] <= 20]
    st["had_loss"], st["saved"] = len(lost), sum(1 for F in lost if F["res"] != "L")
    fe = [F["first_err"] for F in fs if F["first_err"] is not None]
    st["first_err"] = avg([k // 2 + 1 for k in fe])
    st["phase"] = {}
    for ph in PHASES:
        tot = sum(F["phase_acc"][ph][0] * F["phase_acc"][ph][1] for F in fs if ph in F["phase_acc"])
        cnt = sum(F["phase_acc"][ph][1] for F in fs if ph in F["phase_acc"])
        errs = sum(1 for F in fs for r in F["moves"] if r["ph"] == ph and r["loss"] >= 10)
        st["phase"][ph] = (tot / cnt if cnt else None, cnt, errs)
    return st


def categories(facts, mode_speeds=None):
    """[(name, facts)]: all games first, then one per time control with 3+ games."""
    out = [("all", facts)]
    by = defaultdict(list)
    for F in facts:
        by[F["speed"]].append(F)
    for sp in sorted(by, key=lambda s: SPEED_ORDER.get(s, 99)):
        if len(by[sp]) >= 3 and len(by) > 1:
            out.append((sp, by[sp]))
    return out


def cat_name(c):
    return "All games" if c == "all" else c.capitalize()


# ------------------------------------------------------------ the sections

def sec_overview(R, cats):
    R.h("Summary by time control", "Accuracy uses the Lichess formula. Missed wins = moments your opponent slipped "
                                   "and you had a tactic or mate but played something else.")
    rows = []
    for c, fs in cats:
        st = group_stats(fs)
        pf = st["perf"]
        rows.append([cat_name(c), str(st["n"]), (f"{pf.score:.0f}", "good" if pf.score >= 55 else "bad" if pf.score < 45 else None),
                     acc_cell(st["acc"]), (f"{st['blunder']:.1f}", "bad" if st["blunder"] >= 1.5 else None),
                     f"{st['mistake']:.1f}", (f"{st['missed']:.1f}", "bad" if st["missed"] >= 1 else None),
                     (f"{st['converted']}/{st['had_win']}" if st["had_win"] else "-"),
                     f"{st['first_err']:.0f}" if st["first_err"] else "-"])
    R.table(["", "Games", "Score", "Accuracy", "Blunders/game", "Mistakes/game", "Missed wins/game", "Won from winning", "1st mistake (move)"], rows)
    if len(cats) > 2:
        sc = [(c, group_stats(fs)) for c, fs in cats[1:] if len(fs) >= 5]
        if len(sc) >= 2:
            best = max(sc, key=lambda x: x[1]["acc"] or 0)
            worst = min(sc, key=lambda x: x[1]["acc"] or 100)
            if (best[1]["acc"] or 0) - (worst[1]["acc"] or 0) >= 4:
                R.p(f"You play most accurately in {best[0]} ({best[1]['acc']:.0f}%) and least in {worst[0]} ({worst[1]['acc']:.0f}%).", "accent")


def sec_phases(R, cats):
    R.h("Opening, middlegame and endgame", "Average accuracy of your moves in each phase (book moves left out), "
                                          "and mistakes (10%+ of your winning chances) per 10 moves.")
    rows = []
    for c, fs in cats:
        st = group_stats(fs)
        cells = [cat_name(c)]
        weakest, wv = None, 999
        for ph in PHASES:
            a, cnt, errs = st["phase"][ph]
            if a is None or cnt < 8:
                cells.append(("-", "mute"))
                continue
            cells.append((f"{a:.0f}%  ({10 * errs / cnt:.1f} mistakes/10)", "good" if a >= 85 else "bad" if a < 70 else None))
            if a < wv:
                weakest, wv = ph, a
        cells.append(weakest or "-")
        rows.append(cells)
    R.table(["", "Opening", "Middlegame", "Endgame", "Weakest"], rows)


def sec_missed(R, cats, facts):
    R.h("Tactics you missed", "Moments where you had a winning tactic (or mate) and played something else. "
                              "Train each idea with Lichess puzzles of the same theme - and your own positions (Puzzles from my games).")
    cnt = Counter(motif_group(m["motif"]) for F in facts for m in F["missed"])
    if not cnt:
        R.p("No missed tactics found - nicely done.", "good")
        return []
    head = ["Idea", "Times"] + [cat_name(c) for c, _ in cats[1:]] + ["Per 10 games", "Lichess puzzles"]
    rows = []
    n = len(facts)
    for key, k in cnt.most_common():
        info = MISSED_INFO.get(key, (key, "advantage", ""))
        per = [str(sum(1 for F in fs for m in F["missed"] if motif_group(m["motif"]) == key)) for c, fs in cats[1:]]
        rows.append([info[0], (str(k), "bad" if k >= max(3, n * 0.1) else None)] + per + [f"{10 * k / n:.1f}", train_url(info[1])])
    R.table(head, rows)
    mates = Counter(m["motif"] for F in facts for m in F["missed"] if motif_group(m["motif"]) == "mate")
    if mates:
        R.p("Mates missed: " + ", ".join(f"{k.replace('mateIn', 'mate in ')} x{v}" for k, v in mates.most_common()), "mute")
    ex = []
    for key, _ in cnt.most_common(3):
        hits = sorted([(F, m) for F in facts for m in F["missed"] if motif_group(m["motif"]) == key], key=lambda fm: -fm[1]["wb"])
        F, m = hits[0]
        ex.append(f"{MISSED_INFO.get(key, (key,))[0]}: {move_label(m['k'])} {m['best']} instead of {m['played']} {game_ref(F)}")
    R.p("Examples from your games:")
    R.items(ex)
    return cnt.most_common()


def sec_slips(R, cats, facts):
    R.h("How your mistakes happen", "Your mistakes and blunders (moves that cost 10%+ of your winning chances), "
                                     "grouped by what the engine's best reply does to you.")
    sl = [s for F in facts for s in F["slips"]]
    if not sl:
        R.p("No mistakes found.", "good")
        return []
    cnt = Counter(s["motif"] for s in sl)
    rows = []
    for key, k in cnt.most_common():
        sub = [s for s in sl if s["motif"] == key]
        ph = Counter(s["ph"] for s in sub).most_common(1)[0][0]
        low = sum(1 for s in sub if s["low"])
        rows.append([SLIP_INFO.get(key, (key,))[0], str(k), f"{pct(k, len(sl)):.0f}%",
                     f"{sum(1 for s in sub if s['cls'] == 'blunder')}", ph, f"{pct(low, k):.0f}%" if any(F['timed'] for F in facts) else "-"])
    R.table(["What happened", "Times", "Share", "Blunders", "Mostly in", "Low on time"], rows)
    by_piece = Counter(s["piece"] for s in sl if s["motif"] in ("hangingPiece", "ignoredThreat"))
    if sum(by_piece.values()) >= 4:
        R.p("Pieces you moved when you left material hanging: " + ", ".join(
            f"{ {'p': 'pawn', 'n': 'knight', 'b': 'bishop', 'r': 'rook', 'q': 'queen', 'k': 'king'}[p]} {v}" for p, v in by_piece.most_common(4)), "mute")
    return cnt.most_common()


def eg_stats(fs):
    out = {}
    for t in EG_INFO:
        sub = [F for F in fs if t in F["eg"]]
        if not sub:
            continue
        moves = sum(F["eg"][t]["moves"] for F in sub)
        errs = sum(F["eg"][t]["errors"] for F in sub)
        win_in = [F for F in sub if F["eg"][t]["w"] >= 75]
        lose_in = [F for F in sub if F["eg"][t]["w"] <= 25]
        out[t] = {"n": len(sub), "perf": perf_of(sub), "moves": moves, "errs": errs, "rate": 10 * errs / max(1, moves),
                  "win_in": len(win_in), "won": sum(1 for F in win_in if F["res"] == "W"),
                  "lose_in": len(lose_in), "held": sum(1 for F in lose_in if F["res"] != "L"),
                  "acc": avg([F["eg"][t]["w"] for F in sub])}
    return out


def sec_endgames(R, cats, facts):
    R.h("Endgames", "Each kind of endgame you reached: how you stood when it started (winning = 75%+ chances), "
                    "how it ended, and your mistakes per 10 endgame moves.")
    es = eg_stats(facts)
    if not es:
        R.p("None of these games reached an endgame.", "mute")
        return []
    rows = []
    for t, d in sorted(es.items(), key=lambda kv: -kv[1]["n"]):
        conv = (f"{d['won']}/{d['win_in']}", "bad" if d["win_in"] >= 2 and d["won"] / d["win_in"] < 0.6 else "good" if d["win_in"] >= 2 and d["won"] == d["win_in"] else None) if d["win_in"] else ("-", "mute")
        hold = (f"{d['held']}/{d['lose_in']}", "good" if d["lose_in"] >= 2 and d["held"] / d["lose_in"] >= 0.4 else None) if d["lose_in"] else ("-", "mute")
        rows.append([EG_INFO[t][0], str(d["n"]), f"{d['perf'].score:.0f}", conv, hold,
                     (f"{d['rate']:.1f}", "bad" if d["rate"] >= 1.5 and d["moves"] >= 10 else None)])
    R.table(["Endgame", "Games", "Score", "Won when winning", "Saved when losing", "Mistakes/10 moves"], rows)
    eg_games = [F for F in facts if F["eg"]]
    for c, fs in cats[1:]:
        sub = [F for F in fs if F["eg"]]
        st = group_stats(fs)
        a = st["phase"]["endgame"][0]
        if sub and a is not None:
            R.p(f"{cat_name(c)}: {len(sub)} of {len(fs)} games reached an endgame; endgame accuracy {a:.0f}%.", "mute")
    weak = []
    for t, d in es.items():
        bad = 0.0
        if d["win_in"] >= 2:
            bad += (1 - d["won"] / d["win_in"]) * 3
        if d["moves"] >= 10:
            bad += max(0.0, d["rate"] - 0.8)
        if d["n"] >= 2 and bad > 0.9:
            weak.append((bad * math.sqrt(d["n"]), t, d))
    weak.sort(reverse=True)
    if weak:
        R.p("Endgames to work on:", "bold")
        R.items([f"{EG_INFO[t][0]}: {EG_INFO[t][2]}\nPuzzles: {train_url(EG_INFO[t][1])}  |  Lessons: {LICHESS_PRACTICE}" for _, t, d in weak[:3]])
    elif eg_games:
        R.p("No endgame type stands out as a weak spot.", "good")
    return weak


def time_stats(fs):
    timed = [F for F in fs if F["timed"]]
    if not timed:
        return None
    mv = [r for F in timed for r in F["moves"] if r.get("spent") is not None and r["cls"] not in ("book",)]
    out = {"n": len(timed)}
    for ph in PHASES:
        xs = [r["spent"] for r in mv if r["ph"] == ph]
        out[ph] = sum(xs) / len(xs) if xs else None
    low = [r for r in mv if r.get("low")]
    norm = [r for r in mv if not r.get("low")]
    out["low_games"] = sum(1 for F in timed if any(r.get("low") for r in F["moves"]))
    out["bl_low"] = pct(sum(1 for r in low if r["loss"] >= 20), len(low)) if len(low) >= 10 else None
    out["bl_norm"] = pct(sum(1 for r in norm if r["loss"] >= 20), len(norm)) if norm else None
    out["fast_bl"] = sum(1 for F in timed for r in F["moves"] if r.get("spent") is not None and not r.get("low") and r["loss"] >= 20
                         and r["spent"] < max(1.0, 0.012 * F["base"]))
    out["blunders"] = sum(1 for r in mv if r["loss"] >= 20)
    out["flag_ok"] = sum(1 for F in timed if F["res"] == "L" and F["how"] == "time" and (F["final_w"] or 0) >= 40)
    out["flag"] = sum(1 for F in timed if F["res"] == "L" and F["how"] == "time")
    return out


def sec_time(R, cats):
    R.h("Your clock", "Average seconds per move by phase, how often you get low on time (under 10% of the clock), "
                      "and how much more you blunder when you do.")
    rows = []
    notes = []
    for c, fs in cats:
        ts = time_stats(fs)
        if not ts:
            continue
        ratio = (ts["bl_low"] / ts["bl_norm"]) if ts["bl_low"] is not None and ts["bl_norm"] else None
        rows.append([cat_name(c), str(ts["n"])] + [f"{ts[ph]:.1f}s" if ts[ph] is not None else "-" for ph in PHASES] +
                    [f"{pct(ts['low_games'], ts['n']):.0f}%",
                     f"{ts['bl_norm']:.1f}%" if ts["bl_norm"] is not None else "-",
                     (f"{ts['bl_low']:.1f}%", "bad" if ratio and ratio >= 2 else None) if ts["bl_low"] is not None else ("-", "mute"),
                     (str(ts["fast_bl"]), "bad" if ts["blunders"] and ts["fast_bl"] >= max(3, 0.3 * ts["blunders"]) else None),
                     (f"{ts['flag_ok']}/{ts['flag']}", "bad" if ts["flag_ok"] >= 2 else None) if ts["flag"] else "-"])
        if c != "all":
            if ratio and ratio >= 2:
                notes.append(f"{cat_name(c)}: you blunder {ratio:.1f}x as often when low on time - spend less time in the opening.")
            if ts["fast_bl"] >= max(3, 0.3 * max(1, ts["blunders"])):
                notes.append(f"{cat_name(c)}: {ts['fast_bl']} blunders were played almost instantly - in sharp positions, take a few seconds.")
            if ts["flag_ok"] >= 2:
                notes.append(f"{cat_name(c)}: {ts['flag_ok']} games lost on time in positions that were fine or better.")
    if not rows:
        R.p("No clock data in these games.", "mute")
        return []
    R.table(["", "Games", "Opening", "Middlegame", "Endgame", "Got low", "Blunders/move", "...when low", "Instant blunders", "Lost on time (OK pos.)"], rows)
    for t in notes:
        R.p(t, "warn")
    return notes


def sec_conversion(R, cats, facts):
    R.h("Winning won games, saving lost ones", "Winning = 80%+ winning chances at some point; losing = 20% or less.")
    rows = []
    for c, fs in cats:
        st = group_stats(fs)
        rows.append([cat_name(c),
                     (f"{st['converted']}/{st['had_win']} ({pct(st['converted'], st['had_win']):.0f}%)", "bad" if st["had_win"] >= 3 and st["converted"] / st["had_win"] < 0.7 else None) if st["had_win"] else "-",
                     (f"{st['saved']}/{st['had_loss']} ({pct(st['saved'], st['had_loss']):.0f}%)", "good" if st["had_loss"] >= 3 and st["saved"] / st["had_loss"] >= 0.3 else None) if st["had_loss"] else "-"])
    R.table(["", "Won from a winning position", "Saved from a losing position"], rows)
    blown = sorted([F for F in facts if F["max_w"] is not None and F["max_w"] >= 85 and F["res"] != "W"], key=lambda F: -F["max_w"])
    if blown:
        R.p("Biggest chances that got away:")
        R.items([f"{'Lost' if F['res'] == 'L' else 'Drew'} after reaching {F['max_w']:.0f}% {game_ref(F, F.get('blown_at'))}" for F in blown[:5]])
    return blown


def sec_openings(R, facts):
    R.h("Openings", "Winning chances when the opening is over (after about move 11), your accuracy in the opening, "
                    "and where your first mistake usually comes.")
    study = []
    for color, title in (("w", "As White"), ("b", "As Black")):
        groups = defaultdict(list)
        for F in facts:
            if F["color"] == color:
                groups[family(F["op"])].append(F)
        rows = []
        for name, fs in sorted(groups.items(), key=lambda kv: -len(kv[1])):
            if len(fs) < 3:
                continue
            pf = perf_of(fs)
            wo = avg([F["w_open"] for F in fs])
            oa = avg([F["phase_acc"]["opening"][0] for F in fs if "opening" in F["phase_acc"]])
            fe = avg([F["first_err"] // 2 + 1 for F in fs if F["first_err"] is not None and F["first_err"] < 30])
            rows.append([name[:40], str(len(fs)), f"{pf.score:.0f}", f"{pf.vs_rating:+.0f}",
                         (f"{wo:.0f}%", "bad" if wo is not None and wo < 42 else "good" if wo is not None and wo > 58 else None) if wo is not None else "-",
                         acc_cell(oa), f"{fe:.0f}" if fe else "-"])
            deficit = (max(0.0, 50 - wo) / 10 if wo is not None else 0) + max(0.0, -pf.vs_rating) / 15 + (max(0.0, 85 - oa) / 10 if oa else 0)
            if deficit > 0.8:
                study.append((deficit * math.sqrt(len(fs)), title, name, len(fs), wo, pf, oa))
        if rows:
            R.p(title, "bold")
            R.table(["Opening", "Games", "Score", "vs rating", "Chances after opening", "Opening accuracy", "1st mistake (move)"], rows)
        elif any(F["color"] == color for F in facts):
            R.p(f"{title}: no opening was played 3+ times in these games - analyse more games for this table.", "mute")
    rep = defaultdict(list)
    for F in facts:
        for m in F["open_mistakes"]:
            rep[m["key"]].append((F, m))
    repeats = sorted([v for v in rep.values() if len(v) >= 2], key=lambda v: -len(v) * avg([m["loss"] for _, m in v]))
    if repeats:
        R.p("Opening mistakes you repeat (same position, same move):", "bold")
        R.items([f"After {line_text(v[0][1]['line'])}: you played {v[0][1]['played']} {len(v)} times "
                 f"(costs about {avg([m['loss'] for _, m in v]):.0f}% each); better is {v[0][1]['best']}" for v in repeats[:6]])
    study.sort(reverse=True)
    if study:
        R.p("Openings to study first:", "bold")
        R.items([f"{t} - {name} ({n} games): you leave the opening with {wo:.0f}% chances on average, "
                 f"score {pf.vs_rating:+.0f} vs your rating" + (f", opening accuracy {oa:.0f}%" if oa else "") + "."
                 for _, t, name, n, wo, pf, oa in study[:4] if wo is not None])
        R.p("For better lines at your level, run 'My opening leaks' and 'Best openings and gambits for me' from the main menu.", "mute")
    return study, repeats


def sec_other(R, cats, facts):
    R.h("More patterns")
    lines = []
    w = [F["acc"] for F in facts if F["color"] == "w" and F["acc"] is not None]
    b = [F["acc"] for F in facts if F["color"] == "b" and F["acc"] is not None]
    if len(w) >= 3 and len(b) >= 3:
        lines.append(f"Accuracy as White {avg(w):.0f}%, as Black {avg(b):.0f}%.")
    groups = {"weaker (-100 or more)": [], "similar": [], "stronger (+100 or more)": []}
    for F in facts:
        if F["r"] and F["or"] and F["acc"] is not None:
            d = F["or"] - F["r"]
            groups["weaker (-100 or more)" if d <= -100 else "stronger (+100 or more)" if d >= 100 else "similar"].append(F)
    parts = [f"{k}: {avg([F['acc'] for F in v]):.0f}% in {len(v)} games ({perf_of(v).score:.0f} score)" for k, v in groups.items() if len(v) >= 3]
    if parts:
        lines.append("Against opponents rated " + "; ".join(parts) + ".")
    ca = [(F["acc"], F["cacc"]) for F in facts if F.get("cacc") and F["acc"] is not None]
    if len(ca) >= 3:
        lines.append(f"In {len(ca)} games you also reviewed on Chess.com: Chess Scout {avg([a for a, _ in ca]):.0f}%, Chess.com {avg([c for _, c in ca]):.0f}% "
                     f"(the formulas differ a little).")
    good_open = [F for F in facts if F["w_open"] is not None and F["w_open"] >= 60]
    if len(good_open) >= 4:
        lines.append(f"When you come out of the opening better (60%+), you score {perf_of(good_open).score:.0f} in {len(good_open)} games.")
    best = sorted([F for F in facts if F["res"] == "W" and F["acc"] is not None and F["plies"] >= 30], key=lambda F: -F["acc"])[:3]
    if best:
        lines.append("Your best games: " + "; ".join(f"{F['acc']:.0f}% {game_ref(F)}" for F in best))
    for t in lines:
        R.p(t)
    months = defaultdict(list)
    for F in facts:
        if F["acc"] is not None and F["t"]:
            months[datetime.fromtimestamp(F["t"]).strftime("%Y-%m")].append(F["acc"])
    series = [(k, sum(v) / len(v)) for k, v in sorted(months.items()) if len(v) >= 3]
    if len(series) >= 2:
        R.chart("Your average accuracy by month", series, 50, 100, "{:.0f}%")
        R.p("Accuracy by month: " + ", ".join(f"{k} {v:.0f}%" for k, v in series[-6:]), "mute")
    return lines


def practice_plan(R, facts, missed, slips, weak_eg, time_notes, study, repeats, blown, n_puzzles):
    """Turns the findings into a short, ordered to-do list."""
    n = max(1, len(facts))
    items = []
    if missed:
        top = missed[:3]
        names = ", ".join(f"{MISSED_INFO.get(k, (k,))[0].lower()} ({v})" for k, v in top)
        urls = "  ".join(train_url(MISSED_INFO.get(k, ("", "advantage"))[1]) for k, _ in top)
        sev = sum(v for _, v in top) / n * 10
        items.append((sev, f"Tactics: you missed {sum(v for _, v in missed)} winning chances in {len(facts)} games. Most often: {names}.\n"
                           f"Do 10-15 Lichess puzzles of these themes a day: {urls}"))
    if slips:
        k, v = slips[0]
        if k != "positional" or len(slips) == 1:
            items.append((v / n * 10 + 1, f"Blunder check: your most common mistake is '{SLIP_INFO.get(k, (k, ''))[0].lower()}' ({v} times). {SLIP_INFO.get(k, ('', ''))[1]}"))
        elif len(slips) > 1:
            k2, v2 = slips[1]
            items.append((v2 / n * 10 + 1, f"Blunder check: after quiet slips, your most common mistake is '{SLIP_INFO.get(k2, (k2, ''))[0].lower()}' ({v2} times). {SLIP_INFO.get(k2, ('', ''))[1]}"))
    if weak_eg:
        _, t, d = weak_eg[0]
        items.append((2.5 + d["rate"], f"Endgames: {EG_INFO[t][0].lower()} - you won {d['won']} of {d['win_in']} that started winning and make {d['rate']:.1f} mistakes per 10 moves. "
                                       f"{EG_INFO[t][2]}\nLessons: {LICHESS_PRACTICE}  Puzzles: {train_url(EG_INFO[t][1])}"))
    if study:
        _, t, name, cnt, wo, pf, oa = study[0]
        items.append((2.0 + (50 - (wo or 50)) / 10, f"Openings: study {name} ({t.lower()}, {cnt} games) - you come out of it with {wo:.0f}% chances on average. "
                                                     "Run 'My opening leaks' for the exact moves to change." if wo is not None else f"Openings: study {name}."))
    if repeats:
        v = repeats[0]
        items.append((1.5 + len(v) / 2, f"Fix a repeated opening mistake: after {line_text(v[0][1]['line'])} play {v[0][1]['best']}, not {v[0][1]['played']} "
                                         f"(you lost ground this way {len(v)} times)."))
    if time_notes:
        items.append((2.2, "Clock: " + time_notes[0]))
    if blown and len(blown) >= max(2, 0.08 * n):
        items.append((2.0, f"Converting: {len(blown)} winning positions slipped away. When you are winning, trade pieces, "
                           "look at your opponent's checks and threats first, and don't rush."))
    items.sort(key=lambda x: -x[0])
    out = [t for _, t in items[:6]]
    if n_puzzles:
        out.append(f"Your own puzzles: {n_puzzles} positions from these games are saved - train them with 'Puzzles from my games' "
                   "(the same ideas you missed, from your own games).")
    R.h("Your practice plan", "What would help your results most, from the biggest problem down.")
    R.items(out, numbered=True)
    R.top.append("<div class='plan'><h2 style='border:0;margin-top:10px'>Your practice plan</h2><ol>" +
                 "".join(f"<li>{Report._h(t).replace(chr(10), '<br>')}</li>" for t in out) + "</ol></div>")
    return out


def report_games(p, facts, scope="", html_path=None):
    """The full analysis report: printed, and saved as an HTML file. Returns (report, html path)."""
    if not facts:
        warn("No analysed games to report on.")
        return None, None
    span = f"{fmt_date(min(F['t'] for F in facts))} to {fmt_date(max(F['t'] for F in facts))}"
    R = Report(f"Game analysis: {p.label}", f"{len(facts)} analysed games ({span}){'  |  ' + scope if scope else ''}")
    cats = categories(facts)
    sec_overview(R, cats)
    sec_phases(R, cats)
    missed = sec_missed(R, cats, facts)
    slips = sec_slips(R, cats, facts)
    weak = sec_endgames(R, cats, facts)
    tnotes = sec_time(R, cats)
    blown = sec_conversion(R, cats, facts)
    study, repeats = sec_openings(R, facts)
    sec_other(R, cats, facts)
    n_puz = sum(len(F["puzzles"]) for F in facts)
    practice_plan(R, facts, missed, slips, weak, tnotes, study, repeats, blown, n_puz)
    path = Path(html_path) if html_path else Path.cwd() / f"chess_scout_analysis_{p.name}.html"
    try:
        R.save(path)
    except OSError:
        path = app_path("reports", f"analysis_{p.site}_{p.user}.html")
        R.save(path)
    return R, path


# ------------------------------------------------------------ puzzles from your own games

def puzzles_path():
    return app_path("puzzles.json")


def load_puzzles():
    data = load_json(puzzles_path(), None)
    if not data:
        data = {"puzzles": {}, "days": {}}
    return data


def save_puzzles(data):
    save_json(puzzles_path(), data)


def store_puzzles(p, facts):
    """Adds the puzzles found in these games (keeps progress on ones already there). Returns how many are new."""
    data = load_puzzles()
    new = 0
    for F in facts:
        for z in F["puzzles"]:
            pid = f"{p.site}:{p.user}:{z['id']}"
            if pid in data["puzzles"]:
                continue
            data["puzzles"][pid] = dict(z, id=pid, owner=f"{p.site}:{p.user}", url=F["url"], opp=F["opp"], speed=F["speed"],
                                        date=fmt_date(F["t"]) if F["t"] else "", ef=2.5, reps=0, interval=0, due=today_str(),
                                        new=True, lapses=0, seen=0, created=today_str())
            new += 1
    save_puzzles(data)
    return new


def puzzle_name(z):
    if z["kind"] == "blunder":
        return SLIP_INFO.get(z["theme"], (z["theme"],))[0]
    return MISSED_INFO.get(motif_group(z["theme"]), (z["theme"],))[0]


def drill_puzzle(z, use_unicode=False, inp=None, out=None):
    """One puzzle on the terminal board. Returns quality (1, 3, 4, 5) or None to quit."""
    inp = inp or input
    out = out or print
    bd = Board(z["fen"])
    side = "White" if bd.white else "Black"
    out("")
    if z["kind"] == "blunder":
        task = "You blundered here in your game. Find a move that keeps your position."
    elif z.get("mate"):
        task = f"Your opponent had just slipped. Find the checkmate (mate in {z['mate']})."
    else:
        task = "Your opponent had just slipped. Find the move that wins material."
    out(f"{C.GRAY}[{z.get('speed', '')} vs {z.get('opp', '?')}, {z.get('date', '')}]{C.RST}  {C.BOLD}{side} to play{C.RST}"
        + (f"   {C.MAGENTA}NEW{C.RST}" if z.get("new") else ""))
    out(render_board(bd, bd.white, None, use_unicode))
    out(f"  {task}")
    sol = z["sol"]
    step, tries, hints, t0 = 0, 0, 0, time.time()
    while step < len(sol):
        want = move_from_uci(bd, sol[step])
        if want is None:
            return 3
        ok_moves = {want}
        if step == 0:
            for a in z.get("alts", []):
                m = move_from_uci(bd, a)
                if m:
                    ok_moves.add(m)
        t = inp(f"  Your move ({C.GRAY}? = hint, s = show, q = quit{C.RST}): ").strip()
        if t.lower() in ("q", "quit", "exit"):
            return None
        if t in ("?", "h", "hint"):
            hints += 1
            if hints == 1:
                out(f"  Idea: {puzzle_name(z)}.")
            else:
                out(f"  Move the {RVW_PIECE.get(bd.b[want[0]].lower(), 'piece')} on {sq_name(want[0])}.")
            continue
        if t.lower() in ("s", "show"):
            sans = play_line(bd, sol[step:], 9)[0]
            out(f"  Solution: {C.GREEN}{numbered(sans, (bd.fullmove - 1) * 2 + (0 if bd.white else 1))}{C.RST}")
            if z.get("url"):
                out(f"  {C.GRAY}Game: {z['url']}{C.RST}")
            return 1
        try:
            m = bd.parse_move(t)
        except IllegalMove as e:
            out(f"  {C.ORANGE}{e}{C.RST} - try again (e.g. Nf3, exd5, O-O or g1f3).")
            continue
        last = step == len(sol) - 1
        nb = bd.copy()
        nb.push(m)
        mates = nb.in_check() and not nb.legal_moves()
        if m in ok_moves or (last and z.get("mate") and mates):
            bd = nb
            step += 1
            if step < len(sol):
                reply = move_from_uci(bd, sol[step])
                if reply is None:
                    break
                rs = bd.san(reply)
                bd.push(reply)
                step += 1
                out(f"  {C.GREEN}Yes!{C.RST} Your opponent replies {rs}. Keep going.")
                out(render_board(bd, z["fen"].split()[1] == "w", (reply[0], reply[1]), use_unicode))
            continue
        tries += 1
        if tries >= 2:
            sans = play_line(bd, sol[step:], 9)[0]
            out(f"  {C.RED}Not quite.{C.RST} The solution: {C.GREEN}{numbered(sans, (bd.fullmove - 1) * 2 + (0 if bd.white else 1))}{C.RST}")
            return 1
        out(f"  {C.RED}Not that one{C.RST} - one more try.")
    secs = time.time() - t0
    out(f"  {C.GREEN}Solved!{C.RST}" + (f"  {C.GRAY}({z['url']}){C.RST}" if z.get("url") else ""))
    return 5 if tries == 0 and hints == 0 and secs < 20 else 4 if tries == 0 and hints == 0 else 3


RVW_PIECE = {"p": "pawn", "n": "knight", "b": "bishop", "r": "rook", "q": "queen", "k": "king"}


def train_puzzles(owner=None, theme=None, new_limit=15, use_unicode=False, inp=None, out=None, max_reviews=100):
    inp = inp or input
    out = out or print
    data = load_puzzles()
    pool = [z for z in data["puzzles"].values() if (owner is None or z.get("owner") == owner)
            and (theme is None or motif_group(z["theme"]) == theme or z["theme"] == theme)]
    if not pool:
        out(f"{C.ORANGE}No puzzles yet.{C.RST} Run 'Analyse my games' first: your missed tactics and blunders become puzzles.")
        return
    today = today_str()
    day = data["days"].setdefault(today, {"new": 0, "reviews": 0, "correct": 0})
    due = sorted([z for z in pool if not z.get("new") and z["due"] <= today], key=lambda z: z["due"])
    fresh = [z for z in pool if z.get("new")]
    fresh.sort(key=lambda z: (z["kind"] != "missed", z.get("created", "")))
    fresh = fresh[:max(0, new_limit - day["new"])]
    queue_ = due + fresh
    if not queue_:
        nxt = min((z["due"] for z in pool if not z.get("new")), default=None)
        out(f"{C.GREEN}Nothing due today.{C.RST}" + (f" Next puzzle is due {nxt}." if nxt else ""))
        return
    out(f"\n{C.CYAN}{len(due)} puzzle(s) to repeat and {len(fresh)} new ones from your games.{C.RST} "
        f"{C.GRAY}Type moves like Nf3, exd5 or e2e4.{C.RST}")
    retry, done, right = [], 0, 0
    i = 0
    while i < len(queue_) and done < max_reviews:
        z = queue_[i]
        i += 1
        q = drill_puzzle(z, use_unicode, inp, out)
        if q is None:
            break
        was_new = z.get("new")
        schedule(z, q)
        done += 1
        if q >= 3:
            right += 1
        else:
            if z not in retry:
                retry.append(z)
                queue_.append(z)
        if was_new:
            day["new"] += 1
        day["reviews"] += 1
        day["correct"] += 1 if q >= 3 else 0
        save_puzzles(data)
    out(f"\n{C.BOLD}Session over:{C.RST} {right} of {done} solved." + (" Missed ones come back tomorrow." if done > right else ""))


def puzzle_summary(owner=None):
    data = load_puzzles()
    pool = [z for z in data["puzzles"].values() if owner is None or z.get("owner") == owner]
    today = today_str()
    by = Counter(puzzle_name(z) for z in pool)
    due = sum(1 for z in pool if not z.get("new") and z["due"] <= today)
    return len(pool), due, sum(1 for z in pool if z.get("new")), by


def export_puzzles_pgn(owner=None, path=None):
    """All your puzzles as one PGN file (one chapter each when imported into a Lichess Study)."""
    data = load_puzzles()
    pool = [z for z in data["puzzles"].values() if owner is None or z.get("owner") == owner]
    pool.sort(key=lambda z: (z["kind"], puzzle_name(z)))
    chunks = []
    for z in pool:
        bd = Board(z["fen"])
        sans = play_line(bd, z["sol"], 9)[0]
        start = (bd.fullmove - 1) * 2 + (0 if bd.white else 1)
        what = "Find a safe move (you blundered here)" if z["kind"] == "blunder" else "Find the win you missed"
        chunks.append(
            f'[Event "{puzzle_name(z)}"]\n[Site "{z.get("url", "")}"]\n[Date "{z.get("date", "")}"]\n'
            f'[White "{"You" if bd.white else z.get("opp", "?")}"]\n[Black "{z.get("opp", "?") if bd.white else "You"}"]\n'
            f'[Result "*"]\n[SetUp "1"]\n[FEN "{z["fen"]}"]\n[Annotator "Chess Scout"]\n\n'
            f'{{ {what}: {puzzle_name(z)}. {z.get("speed", "")} game vs {z.get("opp", "?")}. }} {numbered(sans, start)} *\n')
    path = Path(path) if path else Path.cwd() / "chess_scout_puzzles.pgn"
    path.write_text("\n".join(chunks), encoding="utf-8")
    return path, len(pool)
