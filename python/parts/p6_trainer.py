

# =====================================================================
# SECTION 12: SPACED-REPETITION TRAINER
# Cards = "in this position, what do you play?". Scheduling follows SM-2
# (SuperMemo 2: intervals grow by an 'ease' factor, a miss sends the card
# back to the start) with two Anki-style tweaks: misses are re-asked later
# in the same session, and repeated misses don't sink the ease too far.
# =====================================================================

NEW_PER_DAY = 10


def today_str(offset=0):
    return (date.today() + timedelta(days=offset)).isoformat()


def load_decks():
    data = load_json(app_path("decks.json"), None)
    if not data:
        data = {"cards": {}, "decks": {}, "days": {}}
    return data


def save_decks(data):
    save_json(app_path("decks.json"), data)


def card_id(deck, line, answer):
    return hashlib.sha1(f"{deck}|{' '.join(line)}|{answer}".encode()).hexdigest()[:12]


def add_card(data, deck, color, line, answer, note="", alts=()):
    """Adds a card unless the same position is already in this deck. Returns True if new."""
    line = [clean_san(s) for s in line]
    answer = clean_san(answer)
    for c in data["cards"].values():
        if c["deck"] == deck and c["line"] == line:
            return False
    cid = card_id(deck, line, answer)
    data["cards"][cid] = {"id": cid, "deck": deck, "color": color, "line": line, "answer": answer,
                          "alts": [clean_san(a) for a in alts if clean_san(a) != answer], "note": note,
                          "ef": 2.5, "reps": 0, "interval": 0, "due": today_str(), "new": True,
                          "lapses": 0, "seen": 0, "created": today_str()}
    return True


def register_deck(data, deck, color, source):
    d = data["decks"].setdefault(deck, {"created": today_str(), "color": color, "source": source})
    d["source"] = source
    return d


def schedule(card, quality):
    """SM-2 update. quality: 1 = missed, 3 = hard (needed help), 4 = good, 5 = easy."""
    card["seen"] = card.get("seen", 0) + 1
    card["new"] = False
    if quality < 3:
        card["reps"] = 0
        card["interval"] = 0
        card["lapses"] = card.get("lapses", 0) + 1
        card["ef"] = max(1.3, card["ef"] - 0.15)
        card["due"] = today_str()
        return
    if card["reps"] == 0:
        interval = 1
    elif card["reps"] == 1:
        interval = 3 if quality < 5 else 4
    else:
        interval = card["interval"] * card["ef"]
        if quality == 3:
            interval *= 0.8
        elif quality == 5:
            interval *= 1.2
    card["ef"] = max(1.3, card["ef"] + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
    card["interval"] = max(1, int(round(interval)))
    card["reps"] += 1
    card["new"] = False
    card["due"] = today_str(card["interval"])


def card_status(c):
    if c.get("new"):
        return "new"
    if c["due"] <= today_str():
        return "due"
    return "learned" if c["interval"] >= 21 else "learning"


def deck_summary(data):
    out = defaultdict(Counter)
    for c in data["cards"].values():
        out[c["deck"]][card_status(c)] += 1
    return out


def due_count(data=None):
    data = data or load_decks()
    return sum(1 for c in data["cards"].values() if not c.get("new") and c["due"] <= today_str())


# ------------------------------------------------------------ board drawing

UNICODE_PIECES = {"K": "♔", "Q": "♕", "R": "♖", "B": "♗", "N": "♘", "P": "♙",
                  "k": "♚", "q": "♛", "r": "♜", "b": "♝", "n": "♞", "p": "♟"}


def render_board(bd, white_bottom=True, last=None, use_unicode=False):
    ranks = range(7, -1, -1) if white_bottom else range(8)
    files = range(8) if white_bottom else range(7, -1, -1)
    hl = set(last or ())
    colored = bool(C.RST)
    lines = []
    for r in ranks:
        row = f"  {C.GRAY}{r + 1}{C.RST} "
        for f in files:
            sq = r * 8 + f
            p = bd.b[sq]
            ch = (UNICODE_PIECES[p] if use_unicode else p) if p else " "
            if colored:
                bg = C.HL_SQ if sq in hl else (C.LIGHT_SQ if (r + f) % 2 else C.DARK_SQ)
                fg = C.W_PIECE if p and p.isupper() else C.B_PIECE
                row += f"{bg}{fg} {ch} {C.RST}"
            else:
                ch = ch if p else ("." if (r + f) % 2 == 0 else ":")
                row += f" {ch}" + ("*" if sq in hl else " ")
        lines.append(row)
    lines.append("    " + "".join(f" {FILES[f]} " for f in files))
    return "\n".join(lines)


# ------------------------------------------------------------ drills

def _board_after(line):
    bd = Board()
    last = None
    for s in line:
        m = bd.push_san(s)
        last = (m[0], m[1])
    return bd, last


def _hint(bd, move, level):
    piece = bd.b[move[0]].upper()
    names = {"P": "a pawn", "N": "a knight", "B": "a bishop", "R": "a rook", "Q": "the queen", "K": "the king"}
    if level == 1:
        return f"Hint: move {names[piece]}."
    return f"Hint: the piece on {sq_name(move[0])} moves."


def drill_card(card, use_unicode=False, inp=None, out=None):
    """Shows one card and asks for the move. Returns quality (1, 3, 4, 5) or None if the user quits."""
    inp = inp or input
    out = out or print
    bd, last = _board_after(card["line"])
    answer = bd.parse_move(card["answer"])
    alts = []
    for a in card.get("alts", []):
        try:
            alts.append(bd.parse_move(a))
        except IllegalMove:
            pass
    you = "White" if card["color"] == "w" else "Black"
    out("")
    out(f"{C.GRAY}[{card['deck']}]{C.RST}  You are {C.BOLD}{you}{C.RST}"
        + (f"   {C.MAGENTA}NEW CARD{C.RST}" if card.get("new") else ""))
    out(render_board(bd, card["color"] == "w", last, use_unicode))
    out(f"  Moves: {line_text(card['line'])}")
    if card.get("new") and not card.get("_shown"):
        out(f"  {C.CYAN}Learn this:{C.RST} play {C.GREEN}{C.BOLD}{numbered([card['answer']], len(card['line']))}{C.RST}"
            + (f"  {C.GRAY}({card['note']}){C.RST}" if card.get("note") else ""))
        card["_shown"] = True
        while True:
            t = inp(f"  Type it to lock it in (or Enter to continue): ").strip()
            if not t:
                return 0
            if t.lower() in ("q", "quit"):
                return None
            try:
                if bd.parse_move(t) == answer:
                    out(f"  {C.GREEN}Good.{C.RST} It will come back as a quiz at the end of this session.")
                    return 0
            except IllegalMove:
                pass
            out(f"  That's not it - the move is {card['answer']}.")
    tries, hints, start = 0, 0, time.time()
    while True:
        t = inp(f"  Your move ({C.GRAY}? = hint, s = show, q = quit{C.RST}): ").strip()
        if t.lower() in ("q", "quit", "exit"):
            return None
        if t in ("?", "h", "hint"):
            hints += 1
            out("  " + _hint(bd, answer, hints))
            continue
        if t.lower() in ("s", "show"):
            out(f"  The move is {C.GREEN}{numbered([card['answer']], len(card['line']))}{C.RST}"
                + (f"  {C.GRAY}({card['note']}){C.RST}" if card.get("note") else ""))
            return 1
        try:
            m = bd.parse_move(t)
        except IllegalMove as e:
            out(f"  {C.ORANGE}{e}{C.RST} - try again (e.g. Nf3, exd5, O-O or g1f3).")
            continue
        if m == answer:
            secs = time.time() - start
            q = 5 if (tries == 0 and hints == 0 and secs < 8) else 4 if (tries == 0 and hints == 0) else 3
            out(f"  {C.GREEN}Correct!{C.RST}" + (f"  {C.GRAY}{card['note']}{C.RST}" if card.get("note") else ""))
            return q
        if m in alts:
            out(f"  {C.YELLOW}Also playable{C.RST}, but this deck's move is {card['answer']}. Try it.")
            tries += 1
            continue
        tries += 1
        if tries >= 2:
            out(f"  {C.RED}Not quite.{C.RST} The move is {C.GREEN}{numbered([card['answer']], len(card['line']))}{C.RST}"
                + (f"  {C.GRAY}({card['note']}){C.RST}" if card.get("note") else ""))
            return 1
        out(f"  {C.RED}Not that one{C.RST} - one more try.")


def train(deck=None, new_limit=NEW_PER_DAY, use_unicode=False, inp=None, out=None, max_reviews=200):
    inp = inp or input
    out = out or print
    data = load_decks()
    cards = [c for c in data["cards"].values() if deck in (None, "", c["deck"])]
    if not cards:
        out(f"{C.ORANGE}No cards yet.{C.RST} Build a deck first (learn an opening, fix your leaks, or prepare vs an opponent).")
        return
    today = today_str()
    day = data["days"].setdefault(today, {"new": 0, "reviews": 0, "correct": 0})
    due = sorted([c for c in cards if not c.get("new") and c["due"] <= today], key=lambda c: (c["due"], len(c["line"])))
    room = max(0, new_limit - day["new"])
    new = sorted([c for c in cards if c.get("new")], key=lambda c: (c["deck"], len(c["line"]), c["created"]))[:room]
    queue = due[:max_reviews] + new
    section("Training session",
            f"{len(due)} reviews due, {len(new)} new cards. Type moves like Nf3, exd5, O-O (or g1f3). q = stop any time.")
    if not queue:
        nxt = min((c["due"] for c in cards if not c.get("new")), default=None)
        out(f"  {C.GREEN}Nothing due today.{C.RST}" + (f" Next review: {nxt}." if nxt else "")
            + (" New cards for today are used up." if room == 0 and any(c.get("new") for c in cards) else ""))
        return
    done = correct = 0
    retry = []
    i = 0
    while i < len(queue) or retry:
        if i >= len(queue):
            queue.extend(retry)
            retry = []
        card = queue[i]
        i += 1
        q = drill_card(card, use_unicode, inp, out)
        if q is None:
            break
        if q == 0:                                   # new card just shown: quiz it at the end
            day["new"] += 1
            retry.append(card)
            continue
        card.pop("_shown", None)
        done += 1
        day["reviews"] += 1
        if q >= 3:
            correct += 1
            day["correct"] += 1
        if q < 3:
            card["_missed_today"] = True
            card["_tries"] = card.get("_tries", 0) + 1
            if card["_tries"] < 3:
                retry.append(card)                   # ask again later in this session
            schedule(card, q)
        else:
            if card.pop("_missed_today", False):
                q = 3                                # got it after a miss: count as hard
            schedule(card, q)
        save_decks(data)
    for c in data["cards"].values():
        for k in ("_shown", "_missed_today", "_tries"):
            c.pop(k, None)
    save_decks(data)
    section("Session summary")
    out(f"  Answered {done} cards, {correct} correct ({100.0 * correct / max(1, done):.0f}%).")
    upcoming = Counter(c["due"] for c in data["cards"].values() if not c.get("new"))
    tomorrow = sum(v for k, v in upcoming.items() if k <= today_str(1))
    week = sum(v for k, v in upcoming.items() if k <= today_str(7))
    out(f"  Due tomorrow: {tomorrow}   Due within a week: {week}")
    streak = 0
    d = date.today()
    while data["days"].get(d.isoformat(), {}).get("reviews"):
        streak += 1
        d -= timedelta(days=1)
    if streak:
        out(f"  Training streak: {C.GREEN}{streak} day{'s' if streak != 1 else ''}{C.RST}")


def show_decks(out=print):
    data = load_decks()
    summ = deck_summary(data)
    section("Your decks")
    if not summ:
        out("  No decks yet.")
        return data
    rows = []
    for name, cnt in sorted(summ.items()):
        info = data["decks"].get(name, {})
        rows.append([name, "White" if info.get("color") == "w" else "Black" if info.get("color") == "b" else "-",
                     str(sum(cnt.values())), str(cnt["new"]), f"{C.ORANGE}{cnt['due']}{C.RST}" if cnt["due"] else "0",
                     str(cnt["learning"]), f"{C.GREEN}{cnt['learned']}{C.RST}", info.get("source", "")])
    table(["Deck", "Side", "Cards", "New", "Due", "Learning", "Learned", "Made from"], rows)
    out(f"  {C.GRAY}Learned = remembered for 3+ weeks. New cards are introduced {NEW_PER_DAY} per day.{C.RST}")
    return data


def delete_deck(name):
    data = load_decks()
    before = len(data["cards"])
    data["cards"] = {k: c for k, c in data["cards"].items() if c["deck"] != name}
    data["decks"].pop(name, None)
    save_decks(data)
    return before - len(data["cards"])


# ------------------------------------------------------------ deck builders

def build_opening_deck(book, explorer, text, color, rating, speed="blitz", depth=6, branch=3, min_share=12.0,
                       max_cards=40, deck=None, progress=True):
    """Learn an opening: the opening's own moves, then the best move at your level against the
    opponent's most common replies (up to `depth` of your moves deeper)."""
    title, sans = resolve_line(book, text)
    if not sans:
        raise SystemExit(f"No opening called '{text}'.")
    color = color or ("w" if len(sans) % 2 == 1 else "b")
    deck = deck or f"{title} ({'White' if color == 'w' else 'Black'})"
    grp = group_for(rating)
    data = load_decks()
    register_deck(data, deck, color, f"opening, Lichess {group_label(grp)} {speed}")
    added = 0
    my_turn = (lambda k: k % 2 == 0) if color == "w" else (lambda k: k % 2 == 1)
    for k in range(len(sans)):
        if my_turn(k):
            added += add_card(data, deck, color, sans[:k], sans[k], note=f"part of {title}")
    queue = [(list(sans), 0)]
    calls = 0
    while queue and added < max_cards and calls < 120:
        line, mine_added = queue.pop(0)
        calls += 1
        if progress:
            print(f"\r{C.GRAY}  Building deck from Lichess's database: {added} cards   {C.RST}", end="", flush=True)
        data_at, _ = explorer.at_level(moves_to_uci(line), speed, grp, min_games=200)
        n = sum(wdl(data_at))
        if n < 150:
            continue
        k = len(line)
        if my_turn(k):
            stats = move_stats(data_at, color == "w")
            best = best_move(stats)
            if not best:
                continue
            alts = [m["san"] for m in stats if m is not best and m["share"] >= 15 and m["adj"] >= best["adj"] - 1.0]
            note_txt = f"scores {best['score']:.0f} at your level in {best['n']:,} games"
            added += add_card(data, deck, color, line, best["san"], note_txt, alts)
            if mine_added + 1 < depth:
                queue.append((line + [clean_san(best["san"])], mine_added + 1))
        else:
            stats = move_stats(data_at, k % 2 == 0)
            replies = [m for m in sorted(stats, key=lambda m: -m["n"]) if m["share"] >= min_share][:branch]
            for m in replies:
                queue.append((line + [clean_san(m["san"])], mine_added))
    if progress:
        print()
    save_decks(data)
    return deck, added


def build_leak_deck(leaks, deck="Fix my leaks"):
    data = load_decks()
    register_deck(data, deck, "", "your opening leaks")
    added = 0
    for L in leaks:
        b = L["best"]
        mine = L["mine"]
        note_txt = (f"instead of {mine} ({L['mine_stats']['score']:.0f})" if L.get("mine_stats") else f"instead of {mine}") \
            + f" -> {b['san']} scores {b['score']:.0f} at your level"
        added += add_card(data, deck, L["color"], list(L["key"]), b["san"], note_txt)
    save_decks(data)
    return deck, added


def build_repertoire_deck(p, book, leaks=None, deck=None, min_visits=4, max_cards=60):
    """Locks in your own repertoire: the move you usually play in positions you reach often
    (swapped for the better move where a leak was found)."""
    for g in p.games:
        game_features(g, book)
    deck = deck or f"My repertoire ({p.name})"
    fixes = {(L["color"], tuple(L["key"])): L["best"]["san"] for L in (leaks or [])}
    data = load_decks()
    register_deck(data, deck, "", "your own games")
    added = 0
    for color in ("w", "b"):
        tree = build_tree(side_games(p.games, color), 16)
        nodes = []
        for key, node in tree.items():
            k = len(key)
            my_turn = (k % 2 == 0) if color == "w" else (k % 2 == 1)
            if my_turn and node["n"] >= min_visits and node["next"]:
                nodes.append((node["n"], key, node))
        nodes.sort(key=lambda x: (-x[0], len(x[1])))
        for n, key, node in nodes[: max_cards // 2]:
            move, cnt = node["next"].most_common(1)[0]
            fix = fixes.get((color, key))
            if fix:
                note_txt = f"better than your usual {move} (leak fix)"
                move = fix
            else:
                note_txt = f"your usual move here ({cnt} of {node['n']} games)"
            added += add_card(data, deck, color, list(key), move, note_txt)
    save_decks(data)
    return deck, added


def build_prep_deck(opp, book, my_color, explorer=None, my_rating=1500, speed="blitz", depth=7, max_cards=35,
                    deck=None, progress=True):
    """Prepare against one opponent: follow THEIR usual moves, learn a good answer to each."""
    for g in opp.games:
        game_features(g, book)
    their_color = "b" if my_color == "w" else "w"
    games = side_games(opp.games, their_color)
    tree = build_tree(games, depth * 2 + 1)
    deck = deck or f"Prep vs {opp.name} ({'White' if my_color == 'w' else 'Black'})"
    grp = group_for(my_rating)
    data = load_decks()
    register_deck(data, deck, my_color, f"opponent {opp.name}")
    added = 0
    my_turn = (lambda k: k % 2 == 0) if my_color == "w" else (lambda k: k % 2 == 1)
    queue = [()]
    steps = 0
    while queue and added < max_cards and steps < 150:
        key = queue.pop(0)
        steps += 1
        k = len(key)
        if k > depth * 2:
            continue
        if my_turn(k):
            node = tree.get(key)
            choice, note_txt = None, ""
            # prefer replies that real opponents already tried against them, ranked by how badly they did
            cands = []
            for mv in (node["next"] if node else {}):
                sub = tree.get(key + (mv,))
                if sub and sub["n"] >= 2:
                    their = 100.0 * (sub["perf"].pts + 1.5) / (sub["n"] + 3)      # shrunk toward 50
                    cands.append((their, -sub["n"], mv, sub))
            if cands:
                their, negn, choice, sub = min(cands)
                note_txt = f"they score {sub['perf'].score:.0f} against it ({sub['n']} games)"
            elif explorer:
                try:
                    data_at, _ = explorer.at_level(moves_to_uci(list(key)), speed, grp, min_games=150)
                    best = best_move(move_stats(data_at, my_color == "w"))
                    if best:
                        choice = clean_san(best["san"])
                        note_txt = f"scores {best['score']:.0f} at your level"
                except (NetError, IllegalMove):
                    pass
            if not choice:
                continue
            if progress:
                print(f"\r{C.GRAY}  Building prep deck: {added} cards   {C.RST}", end="", flush=True)
            added += add_card(data, deck, my_color, list(key), choice, note_txt)
            queue.append(key + (choice,))
        else:
            node = tree.get(key)
            if not node or node["n"] < 2:
                continue
            for mv, c in node["next"].most_common(3):
                if c >= 2 and c >= 0.2 * node["n"]:
                    queue.append(key + (mv,))
    if progress:
        print()
    save_decks(data)
    return deck, added


# ------------------------------------------------------------ export for the Opening Gym web app

def export_web(p, book, explorer=None, path=None, progress=True):
    """Writes a JSON file the Opening Gym web app can import: profile, style, repertoire, leaks and decks."""
    games = p.games
    for g in games:
        game_features(g, book)
    st = style_profile(games)
    rep = {}
    for color, key in (("w", "white"), ("b", "black")):
        groups = defaultdict(list)
        for g in side_games(games, color):
            groups[variation(g["f"]["op"])].append(g)
        rows = []
        for name, gs in sorted(groups.items(), key=lambda kv: -len(kv[1]))[:15]:
            pf = perf_of(gs)
            rows.append({"name": name, "games": pf.n, "score": round(pf.score, 1), "vs": round(pf.vs_rating, 1)})
        rep[key] = rows
    leaks_out, leak_deck = [], None
    if explorer:
        leaks, _ = find_leaks(p, book, explorer, progress=progress)
        for L in leaks:
            leaks_out.append({"color": L["color"], "line": list(L["key"]), "mine": L["mine"], "better": clean_san(L["best"]["san"]),
                              "gain": round(L["gap"], 1) if L["gap"] else None, "visits": L["visits"]})
        if leaks:
            leak_deck = {"name": f"Fix my leaks ({p.name})", "color": "", "cards": [
                {"line": list(L["key"]), "answer": clean_san(L["best"]["san"]), "color": L["color"],
                 "note": f"instead of {L['mine']}: {clean_san(L['best']['san'])} scores {L['best']['score']:.0f} at your level"} for L in leaks]}
    data = load_decks()
    decks = defaultdict(list)
    for c in data["cards"].values():
        decks[c["deck"]].append({"line": c["line"], "answer": c["answer"], "color": c["color"], "note": c.get("note", "")})
    deck_list = [{"name": name, "color": (data["decks"].get(name) or {}).get("color", ""), "cards": cards}
                 for name, cards in decks.items()]
    if leak_deck and not any(d["name"] == leak_deck["name"] for d in deck_list):
        deck_list.insert(0, leak_deck)
    out = {
        "app": "chess-scout", "version": 1, "exported": datetime.now().isoformat(timespec="seconds"),
        "player": {"site": "Chess.com" if p.site == "chesscom" else "Lichess", "name": p.name, "games": len(games),
                   "ratings": {k: v.get("rating") for k, v in p.ratings.items()},
                   "style": {"archetype": st["archetype"], "axes": {k: (round(v) if v is not None else None) for k, v in st["axes"].items()}} if st else None},
        "repertoire": rep, "leaks": leaks_out, "decks": deck_list,
    }
    path = Path(path) if path else Path.cwd() / f"chess_scout_{p.name}.json"
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1)
    return path, out
