

# =====================================================================
# SECTION 13: MENU (for Spyder / double-click) AND COMMAND LINE
# =====================================================================

SITE_NAMES = {"chesscom": "Chess.com", "lichess": "Lichess"}


def parse_site(text):
    t = (text or "").strip().lower().replace(".", "").replace(" ", "")
    if t in ("lichess", "li", "l", "lichessorg"):
        return "lichess"
    if t in ("chesscom", "chess", "cc", "c", "chesscom"):
        return "chesscom"
    return None


def split_user(text, default_site="chesscom"):
    """'lichess:magnus' or 'magnus' -> (site, user)."""
    if ":" in text:
        a, b = text.split(":", 1)
        site = parse_site(a)
        if site:
            return site, b.strip()
    return default_site, text.strip()


class App:
    def __init__(self, args=None, interactive=True):
        self.args = args
        self.interactive = interactive
        s = settings()
        self.s = s
        self.limit = getattr(args, "games", None) or s.get("games", 3000)
        self.unicode = bool(getattr(args, "unicode", False) or s.get("unicode", False))
        self.refresh_db = bool(getattr(args, "refresh", False))
        self.offline = bool(getattr(args, "offline", False))
        self._book = None
        self._players = {}

    @property
    def book(self):
        if self._book is None:
            self._book = OpeningBook()
        return self._book

    def player(self, site, user):
        key = (site, user.lower())
        if key not in self._players:
            note(f"Loading {user} from {SITE_NAMES[site]} (new games are downloaded, older ones come from the cache)...")
            p = load_player(site, user, self.limit, refresh=not self.offline)
            if not p.games:
                warn("No finished standard chess games found for this account.")
            self._players[key] = p
        return self._players[key]

    def explorer(self, interactive=True):
        tok = lichess_token(required=interactive)
        if not tok:
            warn("This part needs a free Lichess token (Settings -> Lichess token, or run: python scoutv8.py token).")
            return None
        return Explorer(tok, refresh=self.refresh_db)

    # ------------------------------------------------------------ menu helpers
    def my_account(self, ask_if_missing=True):
        me = self.s.get("me")
        if me:
            return me["site"], me["user"]
        if not ask_if_missing:
            return None
        print(f"\n{C.CYAN}First, which account is yours?{C.RST}")
        site = None
        while not site:
            site = parse_site(ask("Site (chess.com / lichess)", "chess.com"))
        user = ask("Username")
        while not user:
            user = ask("Username")
        self.s["me"] = {"site": site, "user": user}
        save_settings(self.s)
        print(f"{C.GREEN}Saved.{C.RST} Change it any time in Settings.")
        return site, user

    def ask_other(self, what="Opponent"):
        site = None
        default = SITE_NAMES[self.s.get("me", {}).get("site", "chesscom")]
        while not site:
            site = parse_site(ask(f"{what}'s site (chess.com / lichess)", default))
        user = ask(f"{what}'s username")
        return site, user

    def my_level(self):
        acct = self.my_account()
        p = self.player(*acct)
        speed = p.main_speed()
        r = p.rating_for(speed)
        return p, speed, r, to_lichess_rating(r, p.site, speed)

    # ------------------------------------------------------------ actions
    def do_profile(self, site=None, user=None, speed=None):
        if not user:
            site, user = self.my_account()
        p = self.player(site, user)
        report_profile(p, self.book, {"speed": speed, "rated_only": getattr(self.args, "rated", False)})
        print(f"\n{C.CYAN}Next steps:{C.RST} check every move of your games (option 2), your opening leaks (option 4), "
              f"best openings for you (option 5), then train them (option 9).")

    def do_leaks(self, site=None, user=None, speed=None, make_deck=None):
        if not user:
            site, user = self.my_account()
        ex = self.explorer()
        if not ex:
            return
        p = self.player(site, user)
        leaks = report_leaks(p, self.book, ex, speed)
        if leaks:
            if make_deck is None and self.interactive:
                make_deck = ask("\nAdd these fixes to your training deck? (y/n)", "y", ["y", "n", "yes", "no"]).startswith("y")
            if make_deck:
                deck, n = build_leak_deck(leaks)
                print(f"{C.GREEN}Added {n} new cards to '{deck}'.{C.RST} Train them with option 9.")

    def do_recommend(self, site=None, user=None, speed=None, show_all=False):
        if not user:
            site, user = self.my_account()
        ex = self.explorer()
        if not ex:
            return
        p = self.player(site, user)
        report_recommend(p, self.book, ex, speed, show_all)

    def do_check(self, text=None, rating=None, speed=None, color=None, use_me=True):
        ex = self.explorer()
        if not ex:
            return
        p = None
        if use_me and self.s.get("me") and rating is None:
            p, sp, r, lr = self.my_level()
            speed = speed or sp
            rating = lr
            note(f"Using your level: {sp} {r}" + (f" (~{lr} on Lichess)" if p.site == "chesscom" else ""))
        if text is None:
            text = ask("Opening name or moves (e.g. 'Stafford Gambit' or 'e4 e5 f4')")
        if rating is None:
            rating = ask_int("Your Lichess rating (Chess.com players: add ~150-300)", 1500, 400, 3300)
        report_check(self.book, ex, text, rating, speed or "blitz", color, p)

    def do_dossier(self, site=None, user=None, query=None):
        if not user:
            site, user = self.my_account()
        if not query:
            query = ask("Opening to look up (name like 'caro kann' or moves like 'e4 c6')")
        report_dossier(self.player(site, user), self.book, query)

    def do_scout(self, site=None, user=None, speed=None):
        if not user:
            site, user = self.ask_other()
        report_scout(self.player(site, user), self.book, None, speed)
        if self.interactive:
            if ask("\nBuild a preparation deck against them? (y/n)", "n", ["y", "n", "yes", "no"]).startswith("y"):
                self.do_prep(site, user)

    # ------------------------------------------------------------ full game analysis
    def engine_path(self, interactive=True):
        """Stockfish's path, or None for the built-in checker. Asks how to get Stockfish if it isn't found.
        Returns False if the person cancels."""
        path = getattr(self.args, "engine", None) or find_stockfish(self.s)
        if path or getattr(self.args, "quick", False):
            return path or None
        if not interactive:
            warn("Stockfish wasn't found, so the built-in quick checker is used (slow; finds short tactics only).")
            print(STOCKFISH_HELP)
            return None
        print(f"\n{C.ORANGE}Stockfish (the free chess engine that checks your moves) isn't on this computer yet.{C.RST}")
        print("  1. Download it for me now (official release from GitHub, about 50-100 MB, takes a minute)")
        print("  2. I have it - let me type where it is")
        print("  3. Use the built-in quick checker instead (much slower, only finds short tactics)")
        print("  0. Cancel")
        ch = ask("Choose", "1", ["0", "1", "2", "3"])
        if ch == "1":
            path = download_stockfish()
            if path:
                self.s["stockfish"] = path
                save_settings(self.s)
                return path
            print(STOCKFISH_HELP)
            return False
        if ch == "2":
            return self.set_engine_path()
        if ch == "3":
            return None
        return False

    def set_engine_path(self):
        raw = ask("Full path to the Stockfish program (e.g. C:\\Users\\you\\Downloads\\stockfish\\stockfish-windows-x86-64-avx2.exe)")
        raw = raw.strip().strip('"').strip("'")
        if not raw:
            return False
        path = Path(raw).expanduser()
        if path.is_dir():
            hits = sorted((q for q in path.rglob("stockfish*") if q.is_file() and (q.suffix.lower() == ".exe" or os.name != "nt")),
                          key=lambda q: -q.stat().st_size)
            path = hits[0] if hits else path
        try:
            name = test_engine(path)
        except EngineError as e:
            warn(f"That didn't work: {e}")
            return False
        self.s["stockfish"] = str(path)
        save_settings(self.s)
        print(f"{C.GREEN}Using {name}.{C.RST}")
        return str(path)

    def pick_games(self, p, n=None, mode=None, speed=None):
        """Which games to analyse: the last n of every kind, the last n of each time control, or one time control."""
        games = [g for g in p.games if g.get("moves") and len(g["moves"]) >= 10]
        cnt = Counter(g["speed"] for g in games)
        if not games:
            return [], ""
        if self.interactive and n is None:
            print(f"\n  You have {len(games)} games downloaded: " +
                  ", ".join(f"{sp} {cnt[sp]}" for sp in sorted(cnt, key=lambda s: SPEED_ORDER.get(s, 99))) + ".")
            n = ask_int("How many of your most recent games should I analyse?", min(100, len(games)), 1, len(games))
            if mode is None:
                print("  How should I pick them?")
                print(f"    1. The last {n} games of any kind (the report is split by bullet, blitz, rapid...)")
                print(f"    2. The last {n} games in EACH time control")
                print("    3. One time control only")
                mode = {"1": "all", "2": "each", "3": "one"}[ask("Choose", "1", ["1", "2", "3"])]
            if mode == "one" and not speed:
                opts = [sp for sp in sorted(cnt, key=lambda s: SPEED_ORDER.get(s, 99))]
                speed = ask(f"Which one? ({' / '.join(opts)})", max(cnt, key=cnt.get), opts)
        n = n or 100
        mode = mode or ("one" if speed else "all")
        if mode == "one":
            pick = [g for g in games if g["speed"] == speed][-n:]
            scope = f"last {len(pick)} {speed} games"
        elif mode == "each":
            pick = []
            for sp in cnt:
                pick += [g for g in games if g["speed"] == sp][-n:]
            pick.sort(key=lambda g: g["t"])
            scope = f"last {n} games of each time control"
        else:
            pick = games[-n:]
            scope = f"last {len(pick)} games, every time control"
        return pick, scope

    def do_analyse(self, site=None, user=None, n=None, mode=None, speed=None, strength=None, open_report=None):
        if not user:
            site, user = self.my_account()
        p = self.player(site, user)
        section("Full game analysis", "Every move you played is checked by a chess engine. Games analysed before are "
                                      "remembered, so running this again only checks new games.")
        path = self.engine_path(self.interactive)
        if path is False:
            return
        picked, scope = self.pick_games(p, n, mode, speed)
        if not picked:
            warn("No games to analyse.")
            return
        if path and strength is None:
            strength = self.s.get("strength", "standard")
            if self.interactive:
                print("  How deep should the engine look?")
                for i, key in enumerate(("fast", "standard", "deep"), 1):
                    print(f"    {i}. {STRENGTHS[key]['label']:<9} {STRENGTHS[key]['about']}")
                strength = {"1": "fast", "2": "standard", "3": "deep"}[ask("Choose", {"fast": "1", "standard": "2", "deep": "3"}[strength], ["1", "2", "3"])]
                self.s["strength"] = strength
                save_settings(self.s)
        if not path and len(picked) > 40 and self.interactive:
            if ask(f"The built-in checker takes about 10-20 seconds per game ({len(picked)} games). Only do the last 30? (y/n)", "y",
                   ["y", "n", "yes", "no"]).startswith("y"):
                picked = picked[-30:]
                scope += " (last 30 checked)"
        workers = self.s.get("engines") or None
        todo = [g for g in picked if g["id"] not in load_analysis(p)["games"]]
        if self.interactive and len(todo) > 150:
            per = {"fast": 2.5, "standard": 6.0, "deep": 15.0}[strength or "standard"] if path else 15.0
            k = (workers or max(1, min(4, (os.cpu_count() or 2) - 1))) if path else 1
            mins = len(todo) * per / k / 60
            if not ask(f"That's {len(todo)} new games to check - roughly {mins:.0f} minutes on a typical laptop "
                       f"(you can stop any time with Ctrl+C and continue later). Start? (y/n)", "y", ["y", "n", "yes", "no"]).startswith("y"):
                return
        cache = run_analysis(p, picked, self.book, path, strength or "standard", workers)
        for g in picked:
            game_features(g, self.book)
        facts = collect_facts(picked, cache)
        if not facts:
            warn("No games could be analysed.")
            return
        if len(facts) < len(picked):
            note(f"  Report on the {len(facts)} games analysed so far ({len(picked) - len(facts)} not done yet - run this again to finish them).")
        R, html_path = report_games(p, facts, scope)
        new = store_puzzles(p, facts)
        print(f"\n{C.GREEN}Full report saved:{C.RST} {html_path}")
        if new:
            print(f"{C.GREEN}{new} new puzzle(s) from your games{C.RST} - train them with 'Puzzles from my games' (main menu 3).")
        if open_report is None and self.interactive:
            open_report = ask("Open the full report in your browser? (y/n)", "y", ["y", "n", "yes", "no"]).startswith("y")
        if open_report:
            try:
                webbrowser.open(Path(html_path).resolve().as_uri())
            except Exception:
                pass
        if self.interactive and new and ask("Train the new puzzles now? (y/n)", "n", ["y", "n", "yes", "no"]).startswith("y"):
            self.do_puzzles(train_now=True)

    def do_puzzles(self, train_now=False, theme=None, new=None, pgn=False):
        me = self.s.get("me")
        owner = f"{me['site']}:{me['user'].lower()}" if me else None
        total, due, fresh, by = puzzle_summary(owner)
        if total == 0:
            owner = None
            total, due, fresh, by = puzzle_summary(None)
        if pgn:
            path, k = export_puzzles_pgn(owner)
            print(f"{C.GREEN}Saved {k} puzzles to {path}{C.RST}")
            print("  Lichess: Study -> + -> Import PGN puts each puzzle in its own chapter.")
            return
        if train_now or not self.interactive:
            train_puzzles(owner, theme, new if new is not None else self.s.get("puzzles_per_day", 15), self.unicode)
            return
        while True:
            total, due, fresh, by = puzzle_summary(owner)
            section("Puzzles from your games", f"{total} puzzles: {due} due today, {fresh} new. They come from your own "
                                               "missed tactics and blunders, and repeat until you know them.")
            if not total:
                print("  None yet - run 'Analyse my games' first.")
                return
            for name, k in by.most_common(8):
                print(f"    {k:>3}  {name}")
            print("  1. Train now (due ones first, then new ones)")
            print("  2. Train one idea only")
            print("  3. Save them as a PGN file (to import into a Lichess Study)")
            print("  0. Back")
            ch = ask("Choose", "1" if due or fresh else "0")
            if ch == "1":
                train_puzzles(owner, None, self.s.get("puzzles_per_day", 15), self.unicode)
            elif ch == "2":
                keys = {}
                data = load_puzzles()
                for z in data["puzzles"].values():
                    if owner is None or z.get("owner") == owner:
                        keys.setdefault(puzzle_name(z), motif_group(z["theme"]))
                names = sorted(keys)
                for i, nm in enumerate(names, 1):
                    print(f"    {i}. {nm}")
                k = ask_int("Which one?", 1, 1, len(names))
                train_puzzles(owner, keys[names[k - 1]], 999, self.unicode)
            elif ch == "3":
                self.do_puzzles(pgn=True)
            else:
                return

    def do_train(self, deck=None, new=None):
        train(deck, new if new is not None else self.s.get("new_per_day", NEW_PER_DAY), self.unicode)

    def do_learn(self, text=None, color=None, rating=None, speed=None, depth=6):
        ex = self.explorer()
        if not ex:
            return
        if rating is None and self.s.get("me"):
            _, sp, r, lr = self.my_level()
            rating, speed = lr, speed or sp
        if text is None:
            text = ask("Opening to learn (name or moves)")
        if color is None and self.interactive:
            c = ask("Your side: white / black / auto (the side that plays the opening)", "auto",
                    ["white", "black", "auto", "w", "b", "a"])
            color = None if c.startswith("a") else c[0]
        if rating is None:
            rating = ask_int("Your Lichess rating", 1500, 400, 3300)
        deck, n = build_opening_deck(self.book, ex, text, color, rating, speed or "blitz", depth)
        print(f"{C.GREEN}Deck '{deck}': {n} new cards.{C.RST} Start with option 9 (Train openings).")

    def do_learn_repertoire(self, site=None, user=None):
        if not user:
            site, user = self.my_account()
        p = self.player(site, user)
        leaks = None
        ex = self.explorer(interactive=False)
        if ex:
            leaks, _ = find_leaks(p, self.book, ex)
        deck, n = build_repertoire_deck(p, self.book, leaks)
        print(f"{C.GREEN}Deck '{deck}': {n} new cards{C.RST}" + (" (leaks swapped for better moves)." if leaks else "."))

    def do_prep(self, site=None, user=None, color=None, rating=None, speed=None):
        if not user:
            site, user = self.ask_other()
        opp = self.player(site, user)
        if color is None:
            c = ask(f"Which side will YOU have against {opp.name}? (white/black)", "white", ["white", "black", "w", "b"])
            color = c[0]
        ex = self.explorer(interactive=False)
        if rating is None:
            if self.s.get("me"):
                _, sp, r, lr = self.my_level()
                rating, speed = lr, speed or sp
            else:
                rating = 1500
        deck, n = build_prep_deck(opp, self.book, color, ex, rating, speed or opp.main_speed())
        print(f"{C.GREEN}Deck '{deck}': {n} new cards.{C.RST}" if n else
              f"{C.ORANGE}Not enough repeated lines in their games to build a deck.{C.RST}")

    def do_export(self, site=None, user=None, use_db=True):
        if not user:
            site, user = self.my_account()
        p = self.player(site, user)
        ex = self.explorer(interactive=False) if use_db else None
        if use_db and not ex:
            note("No Lichess token: exporting without opening leaks.")
        path, out = export_web(p, self.book, ex)
        print(f"{C.GREEN}Saved {path}{C.RST}")
        print(f"  {len(out['decks'])} deck(s), {len(out['leaks'])} leak(s), {out['player']['games']} games summarised.")
        print("  Open Opening Gym -> My games and drop this file in to train it in your browser.")

    def settings_menu(self):
        while True:
            me = self.s.get("me")
            section("Settings")
            print(f"  1. My account: {me['user'] + ' on ' + SITE_NAMES[me['site']] if me else 'not set'}")
            print(f"  2. Lichess token: {'set' if lichess_token() else 'not set'}")
            print(f"  3. Games to analyse per player: {self.limit}")
            print(f"  4. New training cards per day: {self.s.get('new_per_day', NEW_PER_DAY)}")
            print(f"  5. Chess piece symbols on boards: {'on' if self.unicode else 'off (letters)'}")
            print(f"  6. Colours: {'off' if self.s.get('no_color') else 'on'} (turn off if you see odd symbols like [38;5;...)")
            print("  7. Export my analysis and decks for the Opening Gym web app")
            sf = find_stockfish(self.s)
            print(f"  8. Chess engine: {sf or 'Stockfish not found (built-in quick checker)'}")
            print(f"  9. Engines running at once during analysis: {self.s.get('engines') or 'automatic'}")
            print(f" 10. New puzzles per day: {self.s.get('puzzles_per_day', 15)}")
            print("  0. Back")
            ch = ask("Choose", "0")
            if ch == "1":
                self.s.pop("me", None)
                self.my_account()
            elif ch == "2":
                setup_token()
            elif ch == "3":
                self.limit = ask_int("Games per player (more = slower first download)", self.limit, 50, 20000)
                self.s["games"] = self.limit
            elif ch == "4":
                self.s["new_per_day"] = ask_int("New cards per day", self.s.get("new_per_day", NEW_PER_DAY), 0, 200)
            elif ch == "5":
                self.unicode = not self.unicode
                self.s["unicode"] = self.unicode
            elif ch == "6":
                self.s["no_color"] = not self.s.get("no_color", False)
                print("Saved - restart the program for this to take effect.")
            elif ch == "7":
                self.do_export()
            elif ch == "8":
                print("    1. Download Stockfish for me   2. Type its location   3. Forget the saved location")
                c2 = ask("Choose", "1", ["1", "2", "3"])
                if c2 == "1":
                    got = download_stockfish()
                    if got:
                        self.s["stockfish"] = got
                elif c2 == "2":
                    self.set_engine_path()
                else:
                    self.s.pop("stockfish", None)
            elif ch == "9":
                cores = os.cpu_count() or 2
                v = ask_int(f"How many engines at once (this computer has {cores} cores; 0 = automatic)", 0, 0, max(1, cores))
                self.s["engines"] = v or None
            elif ch == "10":
                self.s["puzzles_per_day"] = ask_int("New puzzles per day", self.s.get("puzzles_per_day", 15), 0, 200)
            else:
                save_settings(self.s)
                return
            save_settings(self.s)

    def build_menu(self):
        section("Build a training deck")
        print("  1. Learn an opening (from millions of games at your level)")
        print("  2. Fix my opening leaks")
        print("  3. Lock in my own repertoire (from my games)")
        print("  4. Prepare against an opponent")
        print("  5. Show my decks")
        print("  6. Delete a deck")
        print("  0. Back")
        ch = ask("Choose", "1")
        if ch == "1":
            self.do_learn()
        elif ch == "2":
            self.do_leaks(make_deck=True)
        elif ch == "3":
            self.do_learn_repertoire()
        elif ch == "4":
            self.do_prep()
        elif ch == "5":
            show_decks()
        elif ch == "6":
            data = show_decks()
            name = ask("Deck name to delete (exactly as shown, Enter to cancel)", "")
            if name and name in data["decks"]:
                print(f"Deleted {delete_deck(name)} cards.")

    def menu(self):
        banner("Opening Lab", "Profile, full game analysis, puzzles, leaks, best openings, opponent scouting, spaced repetition")
        while True:
            me = self.s.get("me")
            due = due_count()
            owner = f"{me['site']}:{me['user'].lower()}" if me else None
            ptotal, pdue, pnew, _ = puzzle_summary(owner)
            print(f"\n{C.BOLD}MAIN MENU{C.RST}" + (f"   {C.GRAY}account: {me['user']} ({SITE_NAMES[me['site']]}){C.RST}" if me else ""))
            print("  1. My profile and playing style")
            print("  2. Analyse my games with Stockfish     (mistakes, missed tactics, endgames, clock, openings)")
            print("  3. Puzzles from my games" + (f"              {C.ORANGE}{pdue} due{C.RST}" if pdue else
                                                  f"              {C.GRAY}{pnew} new{C.RST}" if pnew else ""))
            print("  4. My opening leaks                     (Lichess token)")
            print("  5. Best openings and gambits for me     (Lichess token)")
            print("  6. Check an opening or gambit at my level (Lichess token)")
            print("  7. Dossier: one opening in my games")
            print("  8. Scout an opponent")
            print(f"  9. Train openings (spaced repetition)" + (f"   {C.ORANGE}{due} due{C.RST}" if due else ""))
            print(" 10. Build a training deck")
            print(" 11. Settings")
            print("  0. Exit")
            ch = ask("Choose", "9" if due else "3" if pdue else "1")
            try:
                if ch == "1":
                    self.do_profile()
                elif ch == "2":
                    self.do_analyse()
                elif ch == "3":
                    self.do_puzzles()
                elif ch == "4":
                    self.do_leaks()
                elif ch == "5":
                    self.do_recommend()
                elif ch == "6":
                    self.do_check()
                elif ch == "7":
                    self.do_dossier()
                elif ch == "8":
                    self.do_scout()
                elif ch == "9":
                    self.do_train()
                elif ch == "10":
                    self.build_menu()
                elif ch == "11":
                    self.settings_menu()
                elif ch in ("0", "q", "exit", "quit"):
                    print("Good luck in your games!")
                    return
            except SystemExit as e:
                if e.code not in (None, 0):
                    print(e.code if isinstance(e.code, str) else "")
            except NetError as e:
                warn(f"Network problem: {e}. Check your internet connection and try again.")
            except EngineError as e:
                warn(f"Chess engine problem: {e}")
            except KeyboardInterrupt:
                print("\n(stopped)")


def build_parser():
    ap = argparse.ArgumentParser(
        prog="scoutv8.py", formatter_class=argparse.RawDescriptionHelpFormatter,
        description="Chess Scout 8 - opening lab for Chess.com and Lichess. Run with no command for the menu.",
        epilog="""Examples:
  python scoutv8.py                                   (menu)
  python scoutv8.py profile hikaru                    (Chess.com is the default site)
  python scoutv8.py profile lichess:DrNykterstein --speed blitz
  python scoutv8.py leaks anshulyadav10
  python scoutv8.py recommend anshulyadav10
  python scoutv8.py check "Stafford Gambit" --rating 1350
  python scoutv8.py dossier anshulyadav10 "caro kann"
  python scoutv8.py scout someopponent --speed rapid
  python scoutv8.py learn "Italian Game" --color white --rating 1500
  python scoutv8.py prep someopponent --color black
  python scoutv8.py train
  python scoutv8.py export anshulyadav10            (JSON for the Opening Gym web app)
  python scoutv8.py analyse anshulyadav10 --last 100            (Stockfish checks every move; report by time control)
  python scoutv8.py analyse anshulyadav10 --last 50 --each      (the last 50 of EACH time control)
  python scoutv8.py analyse anshulyadav10 --last 200 --speed blitz --strength fast
  python scoutv8.py puzzles                                     (train the puzzles from your games)
  python scoutv8.py engine --download                           (get Stockfish)
Usernames can start with 'lichess:' or 'chesscom:' to pick the site (or use --site).""")
    ap.add_argument("--no-color", action="store_true", help="plain text output")
    ap.add_argument("--unicode", action="store_true", help="chess symbols on training boards")
    ap.add_argument("--games", type=int, help="how many recent games to analyse (default 3000)")
    ap.add_argument("--refresh", action="store_true", help="ignore saved Lichess database answers")
    ap.add_argument("--offline", action="store_true", help="use saved games only, don't download")
    sub = ap.add_subparsers(dest="cmd")

    def user_cmd(name, help_text):
        sp = sub.add_parser(name, help=help_text)
        sp.add_argument("user", help="username (prefix lichess: or chesscom: to pick the site)")
        sp.add_argument("--site", choices=["chesscom", "lichess"])
        sp.add_argument("--speed", choices=["bullet", "blitz", "rapid", "classical", "daily"])
        return sp

    sp = user_cmd("profile", "full profile, style and repertoire")
    sp.add_argument("--rated", action="store_true", help="rated games only")
    user_cmd("leaks", "opening leaks vs the best popular move at your level").add_argument(
        "--deck", action="store_true", help="add the fixes to the training deck")
    user_cmd("recommend", "best openings and gambits for you").add_argument(
        "--all", action="store_true", help="show every decision point, not just the ones you meet")
    sp = user_cmd("dossier", "one opening across your games")
    sp.add_argument("query", help="opening name or moves")
    user_cmd("scout", "scouting report on an opponent")
    sp = sub.add_parser("check", help="does an opening/gambit work at a rating?")
    sp.add_argument("opening", help="name or moves")
    sp.add_argument("--rating", type=int, required=True, help="Lichess rating (or use --chesscom)")
    sp.add_argument("--chesscom", action="store_true", help="the rating given is a Chess.com rating")
    sp.add_argument("--speed", default="blitz", choices=["bullet", "blitz", "rapid", "classical", "daily"])
    sp.add_argument("--color", choices=["white", "black"])
    sp = sub.add_parser("learn", help="build a flashcard deck for an opening")
    sp.add_argument("opening")
    sp.add_argument("--color", choices=["white", "black"])
    sp.add_argument("--rating", type=int, default=1500, help="Lichess rating")
    sp.add_argument("--speed", default="blitz", choices=["bullet", "blitz", "rapid", "classical", "daily"])
    sp.add_argument("--depth", type=int, default=6, help="how many of your moves past the opening")
    user_cmd("learn-repertoire", "flashcards from your own most-played lines")
    sp = user_cmd("prep", "flashcards to prepare against an opponent")
    sp.add_argument("--color", choices=["white", "black"], required=True, help="the side YOU will have")
    sp.add_argument("--rating", type=int, help="your Lichess rating (default: from your saved account)")
    sp = sub.add_parser("train", help="spaced-repetition session")
    sp.add_argument("--deck")
    sp.add_argument("--new", type=int, help="max new cards today")
    sp = sub.add_parser("decks", help="list decks")
    sp.add_argument("--delete")
    sp = user_cmd("export", "save profile, leaks and decks as JSON for the Opening Gym web app")
    sp.add_argument("--no-leaks", action="store_true", help="skip the Lichess database check")
    sp = user_cmd("analyse", "check every move of your recent games with Stockfish: mistakes, tactics, endgames, clock, openings")
    sp.add_argument("--last", type=int, default=100, help="how many recent games to analyse (default 100)")
    sp.add_argument("--each", action="store_true", help="the last N games of EACH time control")
    sp.add_argument("--strength", choices=["fast", "standard", "deep"], default="standard")
    sp.add_argument("--engine", help="path to the Stockfish program")
    sp.add_argument("--quick", action="store_true", help="use the built-in checker even if Stockfish is installed")
    sp.add_argument("--open", action="store_true", help="open the HTML report in the browser")
    sp = sub.add_parser("puzzles", help="train the puzzles made from your own games")
    sp.add_argument("--theme", help="only one idea, e.g. fork, pin, hangingPiece, mate")
    sp.add_argument("--new", type=int, help="max new puzzles today")
    sp.add_argument("--pgn", action="store_true", help="save all puzzles as a PGN file instead")
    sp = sub.add_parser("engine", help="find, download or set the Stockfish chess engine")
    sp.add_argument("--download", action="store_true", help="download the latest Stockfish from GitHub")
    sp.add_argument("--path", help="use the Stockfish program at this path")
    sub.add_parser("token", help="set up the Lichess token")
    sp = sub.add_parser("me", help="save your account for the menu")
    sp.add_argument("user")
    sp.add_argument("--site", choices=["chesscom", "lichess"])
    return ap


def main(argv=None):
    ap = build_parser()
    args = ap.parse_args(argv)
    setup_console(args.no_color or settings().get("no_color", False))
    app = App(args, interactive=not args.cmd)
    if not args.cmd:
        try:
            app.menu()
        except KeyboardInterrupt:
            print("\nBye!")
        return

    def who():
        site, user = split_user(args.user, args.site or "chesscom")
        if args.site:
            site = args.site
        return site, user

    c = args.cmd
    if c == "profile":
        app.do_profile(*who(), speed=args.speed)
    elif c == "leaks":
        app.do_leaks(*who(), speed=args.speed, make_deck=args.deck)
    elif c == "recommend":
        app.do_recommend(*who(), speed=args.speed, show_all=args.all)
    elif c == "dossier":
        app.do_dossier(*who(), query=args.query)
    elif c == "scout":
        app.do_scout(*who(), speed=args.speed)
    elif c == "check":
        rating = to_lichess_rating(args.rating, "chesscom", args.speed) if args.chesscom else args.rating
        app.do_check(args.opening, rating, args.speed, args.color[0] if args.color else None, use_me=False)
    elif c == "learn":
        app.do_learn(args.opening, args.color[0] if args.color else None, args.rating, args.speed, args.depth)
    elif c == "learn-repertoire":
        app.do_learn_repertoire(*who())
    elif c == "prep":
        app.do_prep(*who(), color=args.color[0], rating=args.rating, speed=args.speed)
    elif c == "train":
        app.do_train(args.deck, args.new)
    elif c == "decks":
        if args.delete:
            print(f"Deleted {delete_deck(args.delete)} cards.")
        show_decks()
    elif c == "export":
        app.do_export(*who(), use_db=not args.no_leaks)
    elif c == "analyse":
        if args.engine:
            app.args.engine = args.engine
        app.do_analyse(*who(), n=args.last, mode="each" if args.each else ("one" if args.speed else "all"),
                       speed=args.speed, strength=args.strength, open_report=args.open)
    elif c == "puzzles":
        app.do_puzzles(train_now=not args.pgn, theme=args.theme, new=args.new, pgn=args.pgn)
    elif c == "engine":
        s = settings()
        if args.download:
            got = download_stockfish()
            if got:
                s["stockfish"] = got
                save_settings(s)
        elif args.path:
            try:
                print(f"Works: {test_engine(args.path)}")
                s["stockfish"] = args.path
                save_settings(s)
            except EngineError as e:
                print(f"{C.RED}{e}{C.RST}")
        found = find_stockfish(s)
        print(f"Chess engine: {found}" if found else "Stockfish not found.\n" + STOCKFISH_HELP)
    elif c == "token":
        setup_token()
    elif c == "me":
        site, user = split_user(args.user, args.site or "chesscom")
        s = settings()
        s["me"] = {"site": args.site or site, "user": user}
        save_settings(s)
        print(f"Saved: {user} on {SITE_NAMES[s['me']['site']]}")


if __name__ == "__main__":
    main()
