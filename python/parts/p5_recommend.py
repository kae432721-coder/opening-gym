

# =====================================================================
# SECTION 8: OPENING RECOMMENDATIONS (best openings and gambits for you)
# Each "decision" is a position where you choose; options are compared at
# your rating level against the average result from that same position.
# Tags: aggressive, sharp, gambit, open, solid, positional, flexible,
#       counterattack, low_theory, high_theory
# =====================================================================

DECISIONS = [
    ("w", "Your first move as White", "", [
        ("1.e4 (King's pawn)", "e4", {"open", "aggressive"}),
        ("1.d4 (Queen's pawn)", "d4", {"solid", "positional"}),
        ("1.c4 (English)", "c4", {"positional", "flexible"}),
        ("1.Nf3 (Reti / Zukertort)", "Nf3", {"flexible", "solid"})]),
    ("w", "After 1.e4 e5", "e4 e5", [
        ("2.Nf3 (main line)", "Nf3", {"open", "solid"}),
        ("2.Nc3 Vienna Game", "Nc3", {"flexible", "aggressive", "low_theory"}),
        ("2.f4 King's Gambit", "f4", {"gambit", "sharp", "aggressive"}),
        ("2.Bc4 Bishop's Opening", "Bc4", {"solid", "low_theory"}),
        ("2.d4 exd4 3.c3 Danish Gambit", "d4 exd4 c3", {"gambit", "sharp", "aggressive"})]),
    ("w", "After 1.e4 e5 2.Nf3 Nc6", "e4 e5 Nf3 Nc6", [
        ("3.Bc4 Italian Game", "Bc4", {"open", "aggressive", "low_theory"}),
        ("3.Bb5 Ruy Lopez", "Bb5", {"positional", "high_theory"}),
        ("3.d4 Scotch Game", "d4", {"open", "aggressive"}),
        ("3.Nc3 Three/Four Knights", "Nc3", {"solid", "low_theory"}),
        ("3.d4 exd4 4.Bc4 Scotch Gambit", "d4 exd4 Bc4", {"gambit", "sharp", "aggressive"})]),
    ("w", "Italian: after 3...Bc5", "e4 e5 Nf3 Nc6 Bc4 Bc5", [
        ("4.c3 (classical centre)", "c3", {"positional", "solid"}),
        ("4.d3 (Giuoco Pianissimo)", "d3", {"solid", "low_theory"}),
        ("4.O-O (castle first)", "O-O", {"flexible", "low_theory"}),
        ("4.b4 Evans Gambit", "b4", {"gambit", "sharp", "aggressive"})]),
    ("w", "Italian: after 3...Nf6 (Two Knights)", "e4 e5 Nf3 Nc6 Bc4 Nf6", [
        ("4.Ng5 (attack f7)", "Ng5", {"sharp", "aggressive"}),
        ("4.d3 (quiet)", "d3", {"solid", "low_theory"}),
        ("4.d4 (open it up)", "d4", {"open", "sharp"}),
        ("4.Nc3 (Four Knights style)", "Nc3", {"solid"})]),
    ("w", "Against the Sicilian (1.e4 c5)", "e4 c5", [
        ("2.Nf3 + 3.d4 Open Sicilian", "Nf3", {"sharp", "high_theory", "open"}),
        ("2.Nc3 Closed Sicilian", "Nc3", {"solid", "positional"}),
        ("2.c3 Alapin", "c3", {"solid", "low_theory"}),
        ("2.d4 cxd4 3.c3 Smith-Morra Gambit", "d4 cxd4 c3", {"gambit", "sharp", "aggressive"}),
        ("2.f4 Grand Prix Attack", "f4", {"aggressive", "low_theory"})]),
    ("w", "Against the French (1.e4 e6 2.d4 d5)", "e4 e6 d4 d5", [
        ("3.e5 Advance", "e5", {"aggressive", "low_theory"}),
        ("3.Nc3 main line", "Nc3", {"sharp", "high_theory"}),
        ("3.Nd2 Tarrasch", "Nd2", {"solid", "positional"}),
        ("3.exd5 Exchange", "exd5", {"solid", "low_theory"})]),
    ("w", "Against the Caro-Kann (1.e4 c6 2.d4 d5)", "e4 c6 d4 d5", [
        ("3.e5 Advance", "e5", {"aggressive"}),
        ("3.Nc3 main line", "Nc3", {"solid", "positional"}),
        ("3.exd5 Exchange", "exd5", {"solid", "low_theory"}),
        ("3.f3 Fantasy Variation", "f3", {"sharp", "aggressive"})]),
    ("w", "Against the Scandinavian (1.e4 d5)", "e4 d5", [
        ("2.exd5 (main)", "exd5", {"solid", "open"}),
        ("2.e5 (space)", "e5", {"positional"}),
        ("2.Nc3 (sidestep)", "Nc3", {"flexible"})]),
    ("w", "After 1.d4 d5", "d4 d5", [
        ("2.c4 Queen's Gambit", "c4", {"positional", "solid"}),
        ("2.Bf4 London System", "Bf4", {"solid", "low_theory"}),
        ("2.Nf3 (flexible)", "Nf3", {"flexible"}),
        ("2.e3 Colle System", "e3", {"solid", "low_theory"}),
        ("2.e4 Blackmar-Diemer Gambit", "e4", {"gambit", "sharp", "aggressive"}),
        ("2.Nc3 Jobava / Veresov", "Nc3", {"aggressive", "flexible"})]),
    ("w", "After 1.d4 Nf6", "d4 Nf6", [
        ("2.c4 (main lines)", "c4", {"positional", "high_theory"}),
        ("2.Bf4 London System", "Bf4", {"solid", "low_theory"}),
        ("2.Nf3 (flexible)", "Nf3", {"flexible"}),
        ("2.Bg5 Trompowsky", "Bg5", {"aggressive", "low_theory"}),
        ("2.Nc3 Jobava London", "Nc3", {"aggressive"})]),
    ("b", "Against 1.e4", "e4", [
        ("1...e5 (classical)", "e5", {"open", "solid"}),
        ("1...c5 Sicilian", "c5", {"sharp", "counterattack", "high_theory"}),
        ("1...e6 French", "e6", {"solid", "counterattack"}),
        ("1...c6 Caro-Kann", "c6", {"solid", "positional", "low_theory"}),
        ("1...d5 Scandinavian", "d5", {"open", "low_theory"}),
        ("1...d6 Pirc", "d6", {"counterattack", "flexible"}),
        ("1...Nf6 Alekhine", "Nf6", {"counterattack", "sharp"}),
        ("1...g6 Modern", "g6", {"flexible", "counterattack"})]),
    ("b", "After 1.e4 e5 2.Nf3", "e4 e5 Nf3", [
        ("2...Nc6 (main)", "Nc6", {"solid", "open"}),
        ("2...Nf6 Petrov", "Nf6", {"solid", "low_theory"}),
        ("2...d6 Philidor", "d6", {"solid", "positional"}),
        ("2...f5 Latvian Gambit", "f5", {"gambit", "sharp", "aggressive"}),
        ("2...d5 Elephant Gambit", "d5", {"gambit", "sharp"})]),
    ("b", "After 1.e4 e5 2.Nf3 Nf6 3.Nxe5", "e4 e5 Nf3 Nf6 Nxe5", [
        ("3...d6 (main Petrov)", "d6", {"solid"}),
        ("3...Nc6 Stafford Gambit", "Nc6", {"gambit", "sharp", "aggressive"}),
        ("3...Nxe4 (copycat)", "Nxe4", {"open"})]),
    ("b", "Italian: after 1.e4 e5 2.Nf3 Nc6 3.Bc4", "e4 e5 Nf3 Nc6 Bc4", [
        ("3...Bc5 Giuoco Piano", "Bc5", {"solid", "open"}),
        ("3...Nf6 Two Knights", "Nf6", {"sharp", "counterattack"}),
        ("3...Be7 Hungarian", "Be7", {"solid", "low_theory"}),
        ("3...Nd4 Blackburne-Kostic Gambit", "Nd4", {"gambit", "sharp"})]),
    ("b", "Against 1.d4", "d4", [
        ("1...d5 (classical)", "d5", {"solid", "positional"}),
        ("1...Nf6 (Indian defences)", "Nf6", {"flexible", "counterattack"}),
        ("1...e6 (flexible)", "e6", {"flexible", "solid"}),
        ("1...f5 Dutch", "f5", {"aggressive", "sharp"}),
        ("1...g6 Modern", "g6", {"flexible", "counterattack"}),
        ("1...e5 Englund Gambit", "e5", {"gambit", "sharp"})]),
    ("b", "Against the Queen's Gambit (1.d4 d5 2.c4)", "d4 d5 c4", [
        ("2...e6 Queen's Gambit Declined", "e6", {"solid", "positional"}),
        ("2...c6 Slav", "c6", {"solid", "positional"}),
        ("2...dxc4 Queen's Gambit Accepted", "dxc4", {"open"}),
        ("2...e5 Albin Countergambit", "e5", {"gambit", "sharp", "aggressive"}),
        ("2...Nc6 Chigorin", "Nc6", {"counterattack", "low_theory"})]),
    ("b", "Against 1.d4 Nf6 2.c4", "d4 Nf6 c4", [
        ("2...e6 (Nimzo/QID/QGD)", "e6", {"solid", "positional"}),
        ("2...g6 King's Indian / Grunfeld", "g6", {"sharp", "counterattack", "high_theory"}),
        ("2...c5 Benoni", "c5", {"sharp", "counterattack"}),
        ("2...e5 Budapest Gambit", "e5", {"gambit", "sharp"}),
        ("2...d6 Old Indian", "d6", {"solid", "low_theory"})]),
    ("b", "Benoni structure (1.d4 Nf6 2.c4 c5 3.d5)", "d4 Nf6 c4 c5 d5", [
        ("3...b5 Benko Gambit", "b5", {"gambit", "positional"}),
        ("3...e6 Modern Benoni", "e6", {"sharp", "counterattack"}),
        ("3...e5 Czech Benoni", "e5", {"solid"}),
        ("3...d6 (flexible)", "d6", {"flexible"})]),
    ("b", "Against the London (1.d4 d5 2.Bf4)", "d4 d5 Bf4", [
        ("2...Nf6 (main)", "Nf6", {"solid"}),
        ("2...c5 (hit the centre)", "c5", {"aggressive", "counterattack"}),
        ("2...e6 (solid)", "e6", {"solid"}),
        ("2...Bf5 (mirror)", "Bf5", {"solid", "low_theory"})]),
    ("b", "Against 1.c4 (English)", "c4", [
        ("1...e5 (reversed Sicilian)", "e5", {"open", "counterattack"}),
        ("1...Nf6 (flexible)", "Nf6", {"flexible"}),
        ("1...c5 Symmetrical", "c5", {"solid"}),
        ("1...e6 (towards QGD)", "e6", {"solid"}),
        ("1...c6 (towards Slav)", "c6", {"solid", "low_theory"})]),
]


def player_prefs(style, lichess_rating):
    prefs = set(style["tags"]) if style else {"flexible", "solid", "open"}
    if lichess_rating and lichess_rating < 1500:
        prefs.add("low_theory")
    return prefs


def style_fit(tags, prefs, lichess_rating):
    fit = len(tags & prefs)
    if "high_theory" in tags and (lichess_rating or 1500) < 1600:
        fit -= 1
    return max(-1, min(2, fit))


def decision_relevance(decision, games):
    """How often you met this decision point (with the right colour) in your games."""
    color, _, parent, _ = decision
    pre = tuple(parent.split()) if parent else ()
    mine = side_games(games, color)
    if not pre:
        return len(mine), mine
    hit = [g for g in mine if first_moves(g, len(pre)) == pre]
    return len(hit), hit


def evaluate_decision(decision, explorer, speed, grp, games, prefs, lrating):
    color, title, parent, options = decision
    pre = parent.split() if parent else []
    pre_uci = moves_to_uci(pre)
    base, _ = explorer.at_level(pre_uci, speed, grp)
    bn, bscore, *_ = score_for(*wdl(base), color == "w")
    rows = []
    for label, cont, tags in options:
        line = pre + cont.split()
        try:
            ucis = moves_to_uci(line)
        except IllegalMove:
            continue
        data, used = explorer.at_level(ucis, speed, grp)
        n, score, w, d, l = score_for(*wdl(data), color == "w")
        diff = (score - bscore) if (score is not None and bscore is not None) else None
        mine = [g for g in games if g["color"] == color and first_moves(g, len(line)) == tuple(clean_san(x) for x in line)]
        pf = perf_of(mine)
        fit = style_fit(tags, prefs, lrating)
        personal = 0.0
        if pf.n >= 8:
            personal = max(-3.0, min(3.0, pf.vs_rating / 5.0)) * min(1.0, pf.n / 30.0)
        v = verdict(diff, n, 150)
        rank = (diff if diff is not None else -5) + 1.0 * fit + personal
        if v in ("Struggles", "Slightly worse"):
            rank -= 2.0                      # never put a line that clearly scores worse on top just for style
        if n < 150:
            rank -= 10
        rows.append({"label": label, "line": line, "tags": tags, "n": n, "score": score, "diff": diff, "win": w,
                     "draw": d, "loss": l, "fit": fit, "perf": pf, "rank": rank, "widened": len(used) > 1,
                     "verdict": v})
    rows.sort(key=lambda r: -r["rank"])
    return {"color": color, "title": title, "parent": pre, "base_n": bn, "base_score": bscore, "rows": rows}


def show_decision(res):
    who = "White" if res["color"] == "w" else "Black"
    print(f"\n  {C.WHITE}{C.BOLD}{res['title']}{C.RST} {C.GRAY}(you are {who}; a normal {who} game from here scores "
          f"{res['base_score']:.0f} at your level){C.RST}" if res["base_score"] is not None else
          f"\n  {C.WHITE}{C.BOLD}{res['title']}{C.RST}")
    trows = []
    for i, r in enumerate(res["rows"]):
        star = f"{C.GREEN}* {C.RST}" if i == 0 and r["n"] >= 150 else "  "
        fit = {2: f"{C.GREEN}great{C.RST}", 1: f"{C.GREEN}good{C.RST}", 0: f"{C.GRAY}neutral{C.RST}",
               -1: f"{C.ORANGE}poor{C.RST}"}[r["fit"]]
        mine = f"{r['perf'].n} ({signed(r['perf'].vs_rating)})" if r["perf"].n else "-"
        trows.append([star + r["label"], f"{r['n']:,}", f"{r['score']:.0f}" if r["score"] is not None else "-",
                      signed(r["diff"]), verdict_color(r["verdict"]), fit, mine])
    table(["Option", "Games", "Score", "vs normal", "At your level", "Style fit", "You (vs rating)"], trows)
    top = res["rows"][0] if res["rows"] else None
    if top and top["n"] >= 150:
        why = []
        if top["diff"] is not None and top["diff"] >= 1:
            why.append(f"scores {top['diff']:+.0f} at your level")
        if top["fit"] >= 1:
            why.append("suits your style")
        if top["perf"].n >= 8 and top["perf"].vs_rating > 2:
            why.append("you already do well with it")
        if "low_theory" in top["tags"]:
            why.append("little theory to learn")
        print(f"  {C.GREEN}Best for you:{C.RST} {top['label']}" + (f"  ({', '.join(why)})" if why else ""))


def report_recommend(p, book, explorer, speed=None, show_all=False):
    games = p.games
    for g in games:
        game_features(g, book)
    speed, r, lr, grp = player_level(p, speed)
    st = style_profile(games)
    prefs = player_prefs(st, lr)
    banner(p.label, "Best openings and gambits for you")
    print(f"  Level: {speed}, rating {r}" + (f" (~{lr} on Lichess)" if p.site == "chesscom" else "")
          + f"  ->  comparing millions of Lichess games rated {group_label(grp)}")
    if st:
        print(f"  Style: {C.MAGENTA}{st['archetype']}{C.RST}  ->  favouring: {', '.join(sorted(prefs))}")
    print(f"  {C.GRAY}Score = points per 100 games for your side. vs normal = compared with an average game "
          f"from the same position at your level.{C.RST}")
    chosen = []
    for dec in DECISIONS:
        cnt, _ = decision_relevance(dec, games)
        color_total = len(side_games(games, dec[0])) or 1
        if show_all or not dec[2] or dec[2] in ("e4", "d4") or cnt >= max(5, 0.04 * color_total):
            chosen.append((cnt, dec))
    results = {}
    done = 0
    for cnt, dec in chosen:
        done += 1
        print(f"\r{C.GRAY}  Asking Lichess about the positions you face: {done}/{len(chosen)}   {C.RST}", end="", flush=True)
        results[dec[1]] = (cnt, evaluate_decision(dec, explorer, speed, grp, games, prefs, lr))
    print()
    for color, title in (("w", "AS WHITE"), ("b", "AS BLACK")):
        section(f"Recommendations {title}")
        items = [(cnt, res) for cnt, res in results.values() if res["color"] == color]
        items.sort(key=lambda x: -x[0])
        for cnt, res in items:
            show_decision(res)
            if cnt:
                note(f"    (you reached this decision in {cnt} of your games)")
    # gambits at your level, both colours
    section("Gambits at your level", "Every gambit in the list, ranked by how it scores at your rating (both colours).")
    grows = []
    for dec in DECISIONS:
        for label, cont, tags in dec[3]:
            if "gambit" not in tags:
                continue
            res = results.get(dec[1])
            if res is None:
                res = (0, evaluate_decision(dec, explorer, speed, grp, games, prefs, lr))
                results[dec[1]] = res
            row = next((x for x in res[1]["rows"] if x["label"] == label), None)
            if row:
                grows.append((dec[0], row))
    grows.sort(key=lambda x: -(x[1]["diff"] if x[1]["diff"] is not None else -99))
    table(["Gambit", "For", "Games", "Score", "vs normal", "At your level"],
          [[r["label"], "White" if c == "w" else "Black", f"{r['n']:,}", f"{r['score']:.0f}" if r["score"] is not None else "-",
            signed(r["diff"]), verdict_color(r["verdict"])] for c, r in grows])
    good = [r for c, r in grows if r["verdict"] in ("Works well", "Slightly better")]
    if good:
        print(f"  {C.GREEN}Gambits that pay off at your level:{C.RST} " + ", ".join(r["label"].split(" ", 1)[-1] for r in good[:4]))
    print(f"\n  {C.CYAN}Next:{C.RST} menu 6 (Check an opening) shows any line across every rating level; "
          f"menu 10 -> 1 (Learn an opening) builds a flashcard deck for it.")
    return results


# =====================================================================
# SECTION 9: CHECK ANY OPENING ("does it work at my rating?")
# =====================================================================

def resolve_line(book, text):
    """Opening name or moves -> (title, SAN list)."""
    text = text.strip()
    try:
        sans = pgn_moves_to_sans(text)
        moves_to_uci(sans)
        if sans and all(re.match(r"^[NBRQKOa-h0-9x=+#\-]+$", s) for s in sans):
            hit = None
            bd = Board()
            for s in sans:
                bd.push_san(s)
            hit = book.index.get(bd.epd())
            return (hit[1] if hit else "Your line"), sans
    except IllegalMove:
        pass
    found, others = book.find(text)
    if not found:
        return None, None
    if others:
        note("  Other matches: " + "; ".join(others[:4]))
    return found[1], list(found[2])


def report_check(book, explorer, text, rating, speed="blitz", color=None, player=None):
    title, sans = resolve_line(book, text)
    if not sans:
        warn(f"No opening called '{text}'. Try fewer words, or type the moves (e.g. e4 e5 f4).")
        return
    color = color or ("w" if len(sans) % 2 == 1 else "b")
    who = "White" if color == "w" else "Black"
    ucis = moves_to_uci(sans)
    mine = group_for(rating)
    banner(title, f"{line_text(sans)}  |  you play {who}, {speed}, Lichess rating {rating}")
    rows, at_mine = [], None
    print(f"{C.GRAY}  Asking Lichess about {len(GROUPS)} rating levels...{C.RST}")
    for gr in GROUPS:
        line = explorer.position(ucis, speed, gr)
        usual = explorer.position(ucis[:-1] if ucis else [], speed, gr)
        n, score, w, d, l = score_for(*wdl(line), color == "w")
        un, uscore, *_ = score_for(*wdl(usual), color == "w")
        if not n:
            continue
        diff = score - uscore if uscore is not None else None
        v = verdict(diff, n)
        if gr == mine:
            at_mine = (n, score, w, d, l, uscore, diff, v, line)
        rows.append([group_label(gr) + ("  <- you" if gr == mine else ""), f"{n:,}", f"{w:.0f}%", f"{d:.0f}%", f"{l:.0f}%",
                     f"{score:.0f}", signed(diff), verdict_color(v)])
    if at_mine:
        n, score, w, d, l, uscore, diff, v, raw = at_mine
        section("At your level")
        print(f"  Out of 100 games, {who} wins {w:.0f}, draws {d:.0f} and loses {l:.0f}  ->  {score:.0f} points.")
        if uscore is not None:
            print(f"  From the position one move earlier, {who} normally scores {uscore:.0f}. Verdict: {verdict_color(v)}"
                  + (f" ({diff:+.0f})" if diff is not None else ""))
    section("Across all rating levels", "vs normal = compared with the position one move earlier at the same level.")
    table(["Rating", "Games", "Win", "Draw", "Loss", "Score", "vs normal", "Verdict"], rows)
    if at_mine:
        their_turn = (len(sans) % 2 == 0) != (color == "w")
        section("What your opponent usually plays next" if their_turn else "Your most common next moves",
                "At your level. Results are for YOU.")
        raw_moves = at_mine[8].get("moves", [])
        total = sum(sum(wdl(x)) for x in raw_moves) or 1
        trows = []
        for mv in raw_moves[:6]:
            n_, s_, w_, d_, l_ = score_for(*wdl(mv), color == "w")
            if not n_ or 100.0 * n_ / total < 2:
                continue
            m = {"san": mv.get("san", "?"), "share": 100.0 * n_ / total}
            gap = s_ - at_mine[1]
            tip = (f"{C.GREEN}good for you{C.RST}" if gap >= 5 else
                   (f"{C.RED}tricky - study it{C.RST}" if their_turn else f"{C.RED}avoid{C.RST}") if gap <= -5 else "")
            trows.append([numbered([m["san"]], len(sans)), f"{m['share']:.0f}%", f"{w_:.0f}%", f"{d_:.0f}%", f"{l_:.0f}%", tip])
        table(["Move", "Played", "You win", "Draw", "You lose", ""], trows)
    good = [r[0].replace("  <- you", "") for r in rows if "Works well" in strip_ansi(r[7]) or "Slightly better" in strip_ansi(r[7])]
    bad = [r[0].replace("  <- you", "") for r in rows if "Struggles" in strip_ansi(r[7]) or "Slightly worse" in strip_ansi(r[7])]
    section("Bottom line")
    if good:
        print(f"  {C.GREEN}Better than normal at:{C.RST} {', '.join(good)}")
    if bad:
        print(f"  {C.RED}Worse than normal at:{C.RST} {', '.join(bad)}")
    if not good and not bad:
        print("  Scores about the same as normal at every level with enough games.")
    if player:
        mine_games = [g for g in player.games if g["color"] == color and first_moves(g, len(sans)) == tuple(clean_san(x) for x in sans)]
        if mine_games:
            pf = perf_of(mine_games)
            print(f"  {C.CYAN}Your own games with it:{C.RST} {pf.n} games, {pf.w}W {pf.l}L {pf.d}D "
                  f"({signed(pf.vs_rating)} vs rating)")


# =====================================================================
# SECTION 10: OPENING DOSSIER (one opening across your games)
# =====================================================================

def report_dossier(p, book, query, explorer=None):
    for g in p.games:
        game_features(g, book)
    q = query.strip().lower()
    sans_q = None
    try:
        s = pgn_moves_to_sans(query)
        moves_to_uci(s)
        if s and all(re.match(r"^[NBRQKOa-h0-9x=+#\-]+$", x) for x in s):
            sans_q = tuple(clean_san(x) for x in s)
    except IllegalMove:
        pass
    words = norm_name(q).split()

    def match(g):
        if sans_q:
            return first_moves(g, len(sans_q)) == sans_q
        name = norm_name(g["f"]["op"])
        return all(w in name for w in words)
    games = [g for g in p.games if match(g)]
    banner(p.label, f"Opening dossier: {query}")
    if not games:
        warn("No games found with that opening. Try a shorter name (e.g. 'caro') or moves (e.g. 'e4 c6').")
        return
    print(f"  {len(games)} games found.  " + PERF_LEGEND)
    section("By colour and format")
    rows = [perf_cells("All", perf_of(games))]
    for color, t in (("w", "As White"), ("b", "As Black")):
        sg = side_games(games, color)
        if sg:
            rows.append(perf_cells(t, perf_of(sg)))
    for speed in ("bullet", "blitz", "rapid", "classical", "daily"):
        sg = [g for g in games if g["speed"] == speed]
        if sg:
            rows.append(perf_cells(speed.capitalize(), perf_of(sg)))
    table(PERF_HEAD + ["Verdict"], rows)
    section("Variations")
    by_name = sorted(_group_by(games, lambda g: g["f"]["op"]).items(), key=lambda kv: -len(kv[1]))
    vrows = [perf_cells(name[:46], perf_of(gs)) for name, gs in by_name[:12] if len(gs) >= 2]
    table(PERF_HEAD + ["Verdict"], vrows) if vrows else note("  Each variation has only one game so far.")
    section("How the games end")
    show_endings_short(games)
    section("Most common lines", "The longest move orders that repeat in your games.")
    common = common_lines(games, top=6)
    if not common:
        note("  No line repeats yet.")
    for seq, c in common:
        sub = [g for g in games if first_moves(g, len(seq)) == seq]
        pf = perf_of(sub)
        print(f"  {c:>3}x  {line_text(seq)}  {C.GRAY}->{C.RST} score {good_bad(pf.score)} ({signed(pf.vs_rating)} vs rating)")
    for color in ("w", "b"):
        if len(side_games(games, color)) >= 6:
            section(f"Replies that hurt you here ({'as White' if color == 'w' else 'as Black'})")
            if not show_trouble_replies(games, color, min_games=3):
                note("  Nothing stands out.")
    losses = [g for g in games if g["res"] == "L"]
    if losses:
        section("Shortest losses (worth replaying)")
        for g in sorted(losses, key=lambda g: len(g["moves"]))[:3]:
            print(f"  {len(g['moves']) // 2 + 1:>3} moves vs {g['opp']} ({g['or']}) - {g['how']}  {C.BLUE}{g['url']}{C.RST}")


def _group_by(items, key):
    d = defaultdict(list)
    for it in items:
        d[key(it)].append(it)
    return d


def show_endings_short(games):
    for res, title, col in (("W", "Wins", C.GREEN), ("L", "Losses", C.RED), ("D", "Draws", C.YELLOW)):
        sub = [g for g in games if g["res"] == res]
        if sub:
            cnt = Counter(g["how"] for g in sub)
            print(f"  {col}{title:<7}{C.RST} ({len(sub)}): " + " | ".join(f"{h} {100.0 * c / len(sub):.0f}%" for h, c in cnt.most_common(4)))


# =====================================================================
# SECTION 11: SCOUT AN OPPONENT (what they play, where they struggle)
# =====================================================================

def common_lines(games, top=5, min_count=2):
    """The longest move sequences that repeat across games (tries 14 plies, then shorter)."""
    for depth in (14, 12, 10, 8, 6, 4):
        seqs = Counter(tuple(clean_san(s) for s in g["moves"][:depth]) for g in games if len(g["moves"]) >= depth)
        common = [(seq, c) for seq, c in seqs.most_common(top) if c >= min_count]
        if len(common) >= min(3, top) or depth == 4:
            return common
    return []


def opponent_lines(games, color, depth=None, top=5):
    return common_lines(side_games(games, color), top)


def report_scout(p, book, explorer=None, speed=None):
    games = [g for g in p.games if not speed or g["speed"] == speed]
    for g in games:
        game_features(g, book)
    banner(f"Scouting report: {p.label}", f"{len(games)} games" + (f" ({speed})" if speed else ""))
    if not games:
        warn("No games to analyse.")
        return
    show_ratings(p)
    show_results(p, games)
    st = style_profile(games)
    show_style(st, who="They")
    show_endings(games)
    show_time_patterns(games)
    section("Their repertoire", "Score = their points per 100 games; vs rating = compared with their rating.")
    for color, title in (("w", "When THEY have White (you are Black)"), ("b", "When THEY have Black (you are White)")):
        sg = side_games(games, color)
        if not sg:
            continue
        print(f"\n  {C.WHITE}{C.BOLD}{title}{C.RST}")
        tree = build_tree(sg, 6)
        if color == "w":
            first = tree[()]["next"]
            print("  Their first move: " + ", ".join(f"1.{m} {100.0 * c / len(sg):.0f}%" for m, c in first.most_common(4)))
        else:
            for fm in ("e4", "d4", "c4", "Nf3"):
                node = tree.get((fm,))
                if node and node["n"] >= 3:
                    tot = node["n"]
                    rep = ", ".join(f"1...{m} {100.0 * c / tot:.0f}%" for m, c in node["next"].most_common(3))
                    print(f"  Against 1.{fm}: {rep}")
        rows = repertoire_table(sg, color, "variation", min_games=3, limit=8)
        if rows:
            table(PERF_HEAD + ["Verdict"], rows)
        print(f"  {C.GRAY}Their most common lines:{C.RST}")
        lines = opponent_lines(games, color, top=4)
        if not lines:
            print(f"    {C.GRAY}no line repeats yet{C.RST}")
        for seq, c in lines:
            print(f"    {c:>3}x  {line_text(seq)}")
    section("Game plan against them", "Openings where they score worst compared with their rating (3+ games).")
    for color, you in (("w", "You are Black"), ("b", "You are White")):
        groups = _group_by(side_games(games, color), lambda g: variation(g["f"]["op"]))
        scored = sorted(((k, perf_of(v)) for k, v in groups.items() if len(v) >= 5), key=lambda kp: kp[1].vs_rating)
        if not scored:
            continue
        worst, best = scored[0], scored[-1]
        print(f"\n  {C.CYAN}{C.BOLD}{you}:{C.RST}")
        print(f"    {C.GREEN}Aim for:{C.RST} {worst[0]}  - they score {worst[1].score:.0f} ({signed(worst[1].vs_rating)} vs their rating, "
              f"{worst[1].n} games)")
        if best[0] != worst[0] and best[1].vs_rating > 0:
            print(f"    {C.RED}Steer away from:{C.RST} {best[0]}  - they score {best[1].score:.0f} ({signed(best[1].vs_rating)}, {best[1].n} games)")
        trouble = []
        tree = build_tree(side_games(games, color), 10)
        ovr = perf_of(side_games(games, color))
        for key, node in tree.items():
            k = len(key)
            your_move = (k % 2 == 1) if color == "w" else (k % 2 == 0 and k > 0)
            if k and your_move and node["n"] >= 3 and node["perf"].vs_rating <= ovr.vs_rating - 15:
                trouble.append((node["perf"].vs_rating, key, node))
        trouble.sort()
        for _, key, node in trouble[:3]:
            print(f"    {C.YELLOW}They struggle after:{C.RST} {line_text(key)}  ({node['n']} games, they score {node['perf'].score:.0f})")
    if st:
        tips = {"Gambiteer": "Accept their gambits calmly and give the material back at the right moment; aim for endgames.",
                "Attacker": "Keep your king safe and trade pieces - attackers dislike quiet positions.",
                "Solid builder": "Take them out of book early with something sharp; they prefer slow positions.",
                "Endgame grinder": "Look for early tactics and keep queens on; avoid long equal endgames.",
                "Counter-puncher": "Don't over-press - build slowly and let them run out of useful moves.",
                "Clock fighter": "Play practical, quick moves and keep the position complicated when they are short of time.",
                "All-rounder": "No obvious weakness - use the openings above where they score worst."}
        print(f"\n  {C.CYAN}Style tip:{C.RST} {tips[st['archetype']]}")
    print(f"\n  {C.CYAN}Next:{C.RST} menu 10 -> 4 (Prepare against an opponent) turns their main lines into a flashcard deck.")
