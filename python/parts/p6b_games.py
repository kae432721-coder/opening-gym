

# =====================================================================
# SECTION 12b: GAME ANALYSIS WITH A CHESS ENGINE
# Every position of your games is checked by Stockfish (a free chess engine
# that runs on your computer). Without Stockfish a small built-in searcher
# is used instead: much slower, and it only sees short tactics.
# From the engine's numbers come accuracy, blunders, missed tactics, how
# your endgames go, clock habits, opening problems and puzzles.
# =====================================================================

ANALYSIS_V = 1
MATE = 100000                      # score code for "mate" (White's view); mate in n = +/-(MATE - n)
STRENGTHS = {
    "fast": {"depth": 10, "ms": 1500, "label": "Fast", "about": "depth 10, good enough to find blunders"},
    "standard": {"depth": 13, "ms": 4000, "label": "Standard", "about": "depth 13, recommended"},
    "deep": {"depth": 16, "ms": 10000, "label": "Deep", "about": "depth 16, slower, closer to a full review"},
}
PY_STRENGTH = {"depth": 3, "ms": 0, "label": "Quick check", "about": "built-in, finds short tactics only"}
SPEEDS = ("bullet", "blitz", "rapid", "classical", "daily")


class EngineError(Exception):
    pass


# ------------------------------------------------------------ win chances and accuracy (same as Lichess)

def win_pct(code, white=True):
    """Winning chances (0-100) for White, or for Black if white=False, from a score code in White's view."""
    if code is None:
        return 50.0
    if abs(code) >= MATE - 1000:
        w = 100.0 if code > 0 else 0.0
    else:
        cp = max(-1000, min(1000, code))
        w = 50 + 50 * (2 / (1 + math.exp(-0.00368208 * cp)) - 1)
    return w if white else 100.0 - w


def move_accuracy(before, after):
    """Accuracy (0-100) of one move from the mover's winning chances before (best play) and after."""
    if after >= before:
        return 100.0
    return max(0.0, min(100.0, 103.1668100711649 * math.exp(-0.04354415386753951 * (before - after)) - 3.166924740191411 + 1))


def game_accuracy(w_white, recs):
    """Lichess game accuracy: average of a volatility-weighted mean and a harmonic mean of move accuracies.
    w_white = White's winning chances after each ply (index 0 = start); recs = [(color, acc)] per ply."""
    n = len(recs)
    out = {"w": None, "b": None}
    if not n:
        return out
    ws = max(2, min(8, n // 10))
    windows = []
    for _ in range(max(0, min(ws, len(w_white)) - 2)):
        windows.append(w_white[:ws])
    for i in range(0, len(w_white) - ws + 1):
        windows.append(w_white[i:i + ws])

    def sd(a):
        m = sum(a) / len(a)
        return math.sqrt(sum((x - m) ** 2 for x in a) / len(a))
    weights = [max(0.5, min(12.0, sd(windows[i]))) if i < len(windows) else 1.0 for i in range(n)]
    for c in ("w", "b"):
        idx = [i for i, r in enumerate(recs) if r[0] == c]
        if not idx:
            continue
        accs = [recs[i][1] for i in idx]
        wts = [weights[i] for i in idx]
        weighted = sum(a * w for a, w in zip(accs, wts)) / sum(wts)
        harmonic = len(accs) / sum(1.0 / max(1.0, a) for a in accs)
        out[c] = (weighted + harmonic) / 2
    return out


def score_code(kind, val, white_to_move):
    """UCI score (from the side to move) -> score code in White's view."""
    if kind == "mate":
        code = (MATE - abs(val)) * (1 if val > 0 else -1)
    else:
        code = max(-MATE + 2000, min(MATE - 2000, val))
    return code if white_to_move else -code


def mate_in(code, white):
    """Moves to mate for `white`'s side if it is mating, else None."""
    if code is None or abs(code) < MATE - 1000:
        return None
    if (code > 0) != white:
        return None
    return MATE - abs(code)


def eval_text(code):
    """Score code -> '+1.4', '-0.3', 'M3', '-M2' (White's view)."""
    if code is None:
        return "?"
    if abs(code) >= MATE - 1000:
        n = MATE - abs(code)
        return ("M" if code > 0 else "-M") + str(n)
    return f"{code / 100:+.1f}"


# ------------------------------------------------------------ talking to Stockfish (UCI protocol)

def parse_info(line):
    """'info depth 13 ... multipv 1 score cp 25 ... pv e2e4 e7e5' -> dict, or None for partial lines."""
    t = line.split()
    d = {"mpv": 1, "depth": 0}
    i = 0
    try:
        while i < len(t):
            k = t[i]
            if k == "depth":
                d["depth"] = int(t[i + 1])
                i += 2
            elif k == "multipv":
                d["mpv"] = int(t[i + 1])
                i += 2
            elif k == "score":
                if t[i + 1] in ("cp", "mate"):
                    d["kind"], d["val"] = t[i + 1], int(t[i + 2])
                i += 3
                if i < len(t) and t[i] in ("lowerbound", "upperbound"):
                    return None
            elif k == "pv":
                d["pv"] = t[i + 1:]
                break
            else:
                i += 1
    except (ValueError, IndexError):
        return None
    return d if "kind" in d and d.get("pv") else None


class UciEngine:
    """Runs a UCI chess engine (Stockfish) as a separate program and asks it about positions."""

    def __init__(self, path, threads=1, hash_mb=32):
        self.path = str(path)
        kw = {}
        if os.name == "nt":
            kw["creationflags"] = 0x08000000                     # CREATE_NO_WINDOW: no black console popping up
        folder = Path(self.path).parent
        try:
            self.proc = subprocess.Popen([self.path], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                         stderr=subprocess.DEVNULL, universal_newlines=True, bufsize=1,
                                         cwd=str(folder) if folder.is_dir() else None, **kw)
        except OSError as e:
            raise EngineError(f"couldn't start {self.path} ({e})")
        self.q = queue.Queue()
        threading.Thread(target=self._reader, daemon=True).start()
        self.name = Path(self.path).stem
        self.kind = "sf"
        self._mpv = 1
        try:
            self.send("uci")
            for line in self._until("uciok", 20):
                if line.startswith("id name "):
                    self.name = line[8:].strip()
            self.send(f"setoption name Threads value {int(threads)}")
            self.send(f"setoption name Hash value {int(hash_mb)}")
            self.ready()
        except EngineError:
            self.kill()
            raise

    def _reader(self):
        try:
            for line in self.proc.stdout:
                self.q.put(line.rstrip("\r\n"))
        except (OSError, ValueError):
            pass
        self.q.put(None)

    def send(self, cmd):
        try:
            self.proc.stdin.write(cmd + "\n")
            self.proc.stdin.flush()
        except (OSError, ValueError) as e:
            raise EngineError(f"the engine stopped ({e})")

    def _until(self, token, timeout):
        end = time.time() + timeout
        while True:
            left = end - time.time()
            if left <= 0:
                raise EngineError(f"the engine didn't answer in time (waiting for '{token}')")
            try:
                line = self.q.get(timeout=min(left, 1.0))
            except queue.Empty:
                continue
            if line is None:
                raise EngineError("the engine closed unexpectedly")
            yield line
            if line.startswith(token):
                return

    def ready(self, timeout=30):
        self.send("isready")
        for _ in self._until("readyok", timeout):
            pass

    def new_game(self):
        self.send("ucinewgame")
        self.ready()

    def analyse(self, moves, depth=13, ms=4000, multipv=2, fen=None, searchmoves=None):
        """Best lines for the position after `moves` (UCI). Returns [{'kind','val','pv','depth'}] best first.
        searchmoves=[uci] scores just that move (same depth), for comparing the move played with the best one."""
        if searchmoves:
            multipv = 1
        if multipv != self._mpv:
            self.send(f"setoption name MultiPV value {multipv}")
            self._mpv = multipv
        pos = f"position fen {fen}" if fen else "position startpos"
        if moves:
            pos += " moves " + " ".join(moves)
        self.send(pos)
        go = f"go depth {int(depth)}" + (f" movetime {int(ms)}" if ms else "")
        self.send(go + (" searchmoves " + " ".join(searchmoves) if searchmoves else ""))
        lines = {}
        for line in self._until("bestmove", (ms or 30000) / 1000.0 + 60):
            if line.startswith("info ") and " pv " in line:
                d = parse_info(line)
                if d:
                    lines[d["mpv"]] = d                      # later lines are deeper
        return [lines[k] for k in sorted(lines)]

    def close(self):
        try:
            self.send("quit")
        except EngineError:
            pass
        try:
            self.proc.wait(timeout=3)
        except Exception:
            pass
        self.kill()

    def kill(self):
        try:
            self.proc.kill()
        except Exception:
            pass
        for f in (self.proc.stdin, self.proc.stdout):          # close the pipes quietly (no 'Broken pipe' noise)
            try:
                f.close()
            except Exception:
                pass


# ------------------------------------------------------------ a small built-in searcher (when there is no Stockfish)

PY_VAL = {"p": 100, "n": 320, "b": 330, "r": 500, "q": 900, "k": 0}
PY_MATE = 30000


def _pst():
    t = {k: [0] * 64 for k in "pnbrqk"}
    for sq in range(64):
        r, f = sq >> 3, sq & 7
        center = 3.5 - max(abs(3.5 - r), abs(3.5 - f))           # 0 at the edge, 3 in the middle
        t["p"][sq] = (r - 1) * 6 + (8 if 2 <= f <= 5 and 3 <= r <= 4 else 0)
        t["n"][sq] = int(center * 10) - 10
        t["b"][sq] = int(center * 5)
        t["r"][sq] = 12 if r == 6 else 0
        t["k"][sq] = 15 if r == 0 and f in (1, 2, 6) else 0
    return t


PST = _pst()


def py_eval(bd):
    s = 0
    for sq, p in enumerate(bd.b):
        if p:
            t = p.lower()
            if p.isupper():
                s += PY_VAL[t] + PST[t][sq]
            else:
                s -= PY_VAL[t] + PST[t][sq ^ 56]
    return s if bd.white else -s


def move_from_uci(bd, u):
    """'e7e8q' -> legal move tuple on bd, or None."""
    if not u or len(u) < 4:
        return None
    try:
        m = (sq_index(u[:2]), sq_index(u[2:4]), u[4:5])
    except (ValueError, IndexError):
        return None
    for lm in bd.legal_moves():
        if lm == m:
            return lm
    return None


class PyEngine:
    """Alpha-beta search 2 moves deep plus captures. Sees hanging pieces, forks and mates in one; nothing deep."""
    kind = "py"
    name = "built-in quick checker"

    def new_game(self):
        pass

    def close(self):
        pass

    def kill(self):
        pass

    def _order(self, bd, m):
        t = bd.b[m[1]]
        return (PY_VAL[t.lower()] * 10 - PY_VAL[bd.b[m[0]].lower()] // 10 if t else 0) + (800 if m[2] else 0)

    def _q(self, bd, alpha, beta, qd):
        stand = py_eval(bd)
        if stand >= beta:
            return beta
        if stand > alpha:
            alpha = stand
        if qd >= 5:
            return alpha
        caps = [m for m in bd.pseudo_moves() if bd.b[m[1]] or m[2]]
        caps.sort(key=lambda m: -self._order(bd, m))
        for m in caps:
            t = bd.b[m[1]]
            if t and stand + PY_VAL[t.lower()] + 200 < alpha and not m[2]:
                continue
            if not bd.is_legal_pseudo(m):
                continue
            nb = bd.copy()
            nb.push(m)
            sc = -self._q(nb, -beta, -alpha, qd + 1)
            if sc >= beta:
                return beta
            if sc > alpha:
                alpha = sc
        return alpha

    def _search(self, bd, depth, alpha, beta, ply):
        moves = bd.legal_moves()
        if not moves:
            return (-(PY_MATE - ply) if bd.in_check() else 0), []
        if depth <= 0:
            return self._q(bd, alpha, beta, 0), []
        moves.sort(key=lambda m: -self._order(bd, m))
        best_pv = []
        for m in moves:
            nb = bd.copy()
            nb.push(m)
            sc, pv = self._search(nb, depth - 1, -beta, -alpha, ply + 1)
            sc = -sc
            if sc > alpha:
                alpha, best_pv = sc, [m] + pv
                if alpha >= beta:
                    break
        return alpha, best_pv

    def analyse(self, moves, depth=3, ms=0, multipv=2, fen=None, searchmoves=None):
        bd = Board(fen) if fen else Board()
        for u in moves:
            m = move_from_uci(bd, u)
            if m is None:
                return []
            bd.push(m)
        legal = bd.legal_moves()
        if searchmoves:
            legal = [m for m in legal if uci(m) in searchmoves]
            multipv = 1
        if not legal:
            return []
        legal.sort(key=lambda m: -self._order(bd, m))
        top = []                                         # (score, pv) of the best two, exact
        inf = PY_MATE + 1
        for m in legal:
            nb = bd.copy()
            nb.push(m)
            floor = top[-1][0] if len(top) >= multipv else -inf
            if floor == -inf:
                sc, pv = self._search(nb, depth - 1, -inf, inf, 1)
            else:                                        # null window: is it better than the second best?
                sc, pv = self._search(nb, depth - 1, -(floor + 1), -floor, 1)
            sc = -sc
            if len(top) < multipv or sc > floor:
                if floor > -inf:                         # it beat the window: get the exact score
                    sc, pv = self._search(nb, depth - 1, -inf, inf, 1)
                    sc = -sc
                top.append((sc, [m] + pv))
                top.sort(key=lambda x: -x[0])
                top = top[:multipv]
        out = []
        for i, (sc, pv) in enumerate(top):
            if abs(sc) > PY_MATE - 100:
                plies = PY_MATE - abs(sc)
                kind, val = "mate", (plies + 1) // 2 * (1 if sc > 0 else -1)
            else:
                kind, val = "cp", sc
            out.append({"mpv": i + 1, "depth": depth, "kind": kind, "val": val, "pv": [uci(x) for x in pv]})
        return out


# ------------------------------------------------------------ finding (or downloading) Stockfish

def _exe_ok(p):
    try:
        p = Path(p)
        return p.is_file() and (os.name == "nt" or os.access(str(p), os.X_OK))
    except OSError:
        return False


def find_stockfish(s=None):
    """Path to a Stockfish program: Settings, STOCKFISH_PATH, PATH, Chess Scout's folder, Downloads, usual places."""
    s = s if s is not None else settings()
    cands = [s.get("stockfish"), os.environ.get("STOCKFISH_PATH"), os.environ.get("STOCKFISH"),
             shutil.which("stockfish"), shutil.which("stockfish.exe")]
    home = Path.home()
    pats = []
    for base in (APP_DIR / "stockfish", home / "Downloads", home / "Desktop", home / "Documents", home):
        pats += [base.glob("stockfish*"), base.glob("stockfish*/stockfish*"), base.glob("stockfish*/*/stockfish*")]
    if os.name == "nt":
        for env in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
            if os.environ.get(env):
                b = Path(os.environ[env])
                pats += [b.glob("Stockfish*/stockfish*.exe"), b.glob("Stockfish*/*/stockfish*.exe")]
    else:
        cands += ["/opt/homebrew/bin/stockfish", "/usr/local/bin/stockfish", "/usr/games/stockfish", "/usr/bin/stockfish"]
    for c in cands:
        if c and _exe_ok(c):
            return str(c)
    for pat in pats:
        try:
            hits = sorted((h for h in pat if h.is_file() and (h.suffix.lower() == ".exe" if os.name == "nt" else h.suffix == "")
                           and "stockfish" in h.name.lower()), key=lambda h: -h.stat().st_size)
        except OSError:
            continue
        for h in hits:
            if _exe_ok(h):
                return str(h)
    return None


def test_engine(path):
    """Starts the engine and runs a tiny search. Returns its name, or raises EngineError."""
    eng = UciEngine(path, 1, 16)
    try:
        lines = eng.analyse(["e2e4"], depth=6, ms=3000)
        if not lines:
            raise EngineError("it didn't return any analysis")
        return eng.name
    finally:
        eng.close()


SF_RELEASES = "https://api.github.com/repos/official-stockfish/Stockfish/releases/latest"


def _sf_asset_order(assets):
    """Release files for this computer, most suitable first."""
    sysname, mach = platform.system().lower(), platform.machine().lower()
    if sysname == "windows":
        os_keys = ("windows",)
    elif sysname == "darwin":
        os_keys = ("macos", "mac")
    else:
        os_keys = ("ubuntu", "linux")
    arm = mach in ("arm64", "aarch64") or mach.startswith("armv8")
    prefs = (["apple-silicon", "m1", "armv8-dotprod", "armv8"] if arm else
             ["x86-64-universal", "universal", "x86-64-avx2", "x86-64-sse41-popcnt", "x86-64"])
    mine = [a for a in assets if any(k in a["name"].lower() for k in os_keys)]
    out = []
    for key in prefs:
        for a in mine:
            n = a["name"].lower()
            if a not in out and (n.endswith(key + ".zip") or n.endswith(key + ".tar") or n.endswith(key + ".exe")
                                 or n.endswith(key + ".tar.gz") or (key + ".") in n):
                out.append(a)
    return out


def download_stockfish(log=print):
    """Downloads the latest official Stockfish for this computer from GitHub into Chess Scout's folder.
    Tries the fastest build first and falls back if this processor can't run it. Returns the path or None."""
    try:
        rel = json.loads(http_get(SF_RELEASES, timeout=30).decode("utf-8"))
    except (NetError, ValueError) as e:
        log(f"{C.RED}Couldn't reach GitHub ({e}).{C.RST}")
        return None
    order = _sf_asset_order(rel.get("assets", []))
    if not order:
        log(f"{C.ORANGE}No Stockfish build for this computer in the latest release.{C.RST}")
        return None
    dest = APP_DIR / "stockfish"
    dest.mkdir(parents=True, exist_ok=True)
    for a in order[:4]:
        name = a["name"]
        log(f"  Downloading {name} ({a.get('size', 0) / 1e6:.0f} MB) from the official Stockfish release {rel.get('tag_name', '')}...")
        try:
            data = http_get(a["browser_download_url"], timeout=180, quiet=True)
        except NetError as e:
            log(f"  {C.ORANGE}Download failed ({e}).{C.RST}")
            continue
        folder = dest / Path(name).stem.replace(".tar", "")
        folder.mkdir(parents=True, exist_ok=True)
        arc = folder / name
        arc.write_bytes(data)
        try:
            if name.endswith(".zip"):
                with zipfile.ZipFile(arc) as z:
                    for member in z.namelist():                       # stay inside the folder
                        if member.startswith("/") or ".." in Path(member).parts:
                            continue
                        z.extract(member, folder)
            elif ".tar" in name:
                with tarfile.open(arc) as t:
                    safe = [m for m in t.getmembers() if not m.name.startswith("/") and ".." not in Path(m.name).parts
                            and (m.isfile() or m.isdir())]
                    t.extractall(folder, members=safe)
        except (zipfile.BadZipFile, tarfile.TarError, OSError) as e:
            log(f"  {C.ORANGE}Couldn't unpack it ({e}).{C.RST}")
            continue
        exes = [p for p in folder.rglob("*") if p.is_file() and "stockfish" in p.name.lower()
                and (p.suffix.lower() == ".exe" if os.name == "nt" else p.suffix == "")]
        exes.sort(key=lambda p: -p.stat().st_size)
        for exe in exes[:2]:
            if os.name != "nt":
                exe.chmod(exe.stat().st_mode | 0o111)
            try:
                nm = test_engine(exe)
                log(f"  {C.GREEN}{nm} works on this computer.{C.RST}")
                return str(exe)
            except EngineError as e:
                log(f"  {C.GRAY}{exe.name} doesn't run here ({e}); trying a more compatible build.{C.RST}")
    log(f"{C.RED}None of the downloaded builds ran on this computer.{C.RST}")
    return None


STOCKFISH_HELP = """  Stockfish is free. To get it yourself:
    1. Open https://stockfishchess.org/download/ and download the version for your computer
       (Windows: "AVX2"; if that one won't run, use the plain "x86-64" one).
    2. Unzip it anywhere, for example in your Downloads folder.
    3. Chess Scout looks in Downloads automatically, or set the path in Settings -> Chess engine."""


# ------------------------------------------------------------ analysing games (several engines at once)

def analysis_path(p):
    return app_path("analysis", f"{p.site}_{p.user}.json.gz")


def load_analysis(p):
    data = load_json(analysis_path(p), None)
    if not data or data.get("v") != ANALYSIS_V:
        data = {"v": ANALYSIS_V, "games": {}}
    return data


def game_ucis(g):
    """UCI moves of a game, or None if a move doesn't make sense."""
    bd = Board()
    out = []
    for s in g["moves"]:
        try:
            out.append(uci(bd.push_san(s)))
        except IllegalMove:
            return None
    return out


def book_plies(g, book):
    """How many opening moves were 'book' (named opening positions), counted from the start."""
    bd = Board()
    k = 0
    for i, s in enumerate(g["moves"][:30]):
        try:
            bd.push_san(s)
        except IllegalMove:
            break
        if bd.epd() in book.index:
            k = i + 1
        elif i - k >= 1:
            break
    return k


def analyse_game(engine, ucis, depth, ms, skip=0, me_white=True):
    """Engine analysis of the positions where it is YOUR move (from ply `skip`, i.e. after the opening book).
    ev[k] for those plies = [best code, best line, 2nd code, 2nd line, played code, played line] (codes in
    White's view); other plies are None. The move you played is scored in a search of its own at the same
    depth, so it can be compared fairly with the best move. Your opponent's mistakes show up as jumps
    between your consecutive positions."""
    engine.new_game()
    n = len(ucis)
    ev = [None] * (n + 1)
    bd = Board()
    for k in range(n):
        if k > 0:
            m = move_from_uci(bd, ucis[k - 1])
            if m is None:
                break
            bd.push(m)
        if k < skip or (k % 2 == 0) != me_white:
            continue
        legal = bd.legal_moves()
        if not legal:
            break
        lines = engine.analyse(ucis[:k], depth, ms, 2 if len(legal) > 1 else 1)
        if not lines:
            continue
        a = lines[0]
        b = lines[1] if len(lines) > 1 else None
        e = [score_code(a["kind"], a["val"], bd.white), a["pv"][:10],
             score_code(b["kind"], b["val"], bd.white) if b else None, b["pv"][:10] if b else None, None, None]
        played = ucis[k]
        if a["pv"][:1] == [played]:
            e[4], e[5] = e[0], e[1]
        elif b and b["pv"][:1] == [played]:
            e[4], e[5] = e[2], e[3]
        else:
            pl = engine.analyse(ucis[:k], depth, ms, 1, searchmoves=[played])
            if pl:
                e[4], e[5] = score_code(pl[0]["kind"], pl[0]["val"], bd.white), pl[0]["pv"][:10]
        ev[k] = e
    return ev


def make_engines(path, n):
    """n engine processes (or one built-in checker when path is None)."""
    if not path:
        return [PyEngine()]
    out = []
    for _ in range(max(1, n)):
        try:
            out.append(UciEngine(path, 1, 32))
        except EngineError:
            if not out:
                raise
            break
    return out


def run_analysis(p, games, book, engine_path, strength="standard", workers=None, out=print):
    """Analyses the games that aren't analysed yet (or only less deeply). Ctrl+C stops; finished games are kept.
    Returns the cache {'games': {id: {...}}}."""
    cache = load_analysis(p)
    lim = STRENGTHS[strength] if engine_path else PY_STRENGTH
    kind = "sf" if engine_path else "py"

    def good_enough(a):
        return a and (a.get("kind") == "sf" or kind == "py") and (a.get("kind") != kind or a.get("depth", 0) >= lim["depth"])
    todo = [g for g in games if not good_enough(cache["games"].get(g["id"]))]
    if not todo:
        out(f"  {C.GREEN}All {len(games)} games are already analysed.{C.RST}")
        return cache
    jobs = []
    for g in todo:
        u = game_ucis(g)
        if u is not None and len(u) >= 2:
            jobs.append((g, u, book_plies(g, book)))
    if workers is None:
        workers = max(1, min(4, (os.cpu_count() or 2) - 1))
    try:
        engines = make_engines(engine_path, workers if engine_path else 1)
    except EngineError as e:
        out(f"{C.RED}Couldn't start the chess engine: {e}{C.RST}")
        return cache
    name = engines[0].name
    out(f"  Analysing {len(jobs)} game(s) with {name}, {len(engines)} at a time ({lim['label']}: {lim['about']}).")
    out(f"  {C.GRAY}You can stop with Ctrl+C at any time: finished games are kept and the report uses them.{C.RST}")
    free = queue.Queue()
    for e in engines:
        free.put(e)
    done, plies_done, t0, last_save = 0, 0, time.time(), time.time()
    total_plies = sum(max(0, len(u) - sk) // 2 for _, u, sk in jobs) or 1
    stop = threading.Event()

    def job(item):
        g, u, sk = item
        if stop.is_set():
            return g, None, 0
        eng = free.get()
        try:
            return g, analyse_game(eng, u, lim["depth"], lim["ms"], sk, g["color"] == "w"), (len(u) - sk) // 2
        finally:
            free.put(eng)
    ex = concurrent.futures.ThreadPoolExecutor(max_workers=len(engines))
    futs = [ex.submit(job, j) for j in jobs]
    try:
        for fut in concurrent.futures.as_completed(futs):
            try:
                g, ev, n = fut.result()
            except EngineError as e:
                out(f"\n  {C.ORANGE}One game failed: {e}{C.RST}")
                continue
            if ev is None:
                continue
            cache["games"][g["id"]] = {"kind": kind, "depth": lim["depth"], "eng": name, "ev": ev, "at": int(time.time())}
            done += 1
            plies_done += n
            el = time.time() - t0
            eta = el / plies_done * (total_plies - plies_done) if plies_done else 0
            if out is print:
                print(f"\r  {C.GRAY}Analysed {done}/{len(jobs)} games  |  {int(el)}s so far, about "
                      f"{int(eta // 60)}m {int(eta % 60):02d}s left   {C.RST}", end="", flush=True)
            if time.time() - last_save > 20:
                save_json(analysis_path(p), cache)
                last_save = time.time()
    except KeyboardInterrupt:
        stop.set()
        for f in futs:
            f.cancel()
        for e in engines:
            e.kill()
        out(f"\n  {C.ORANGE}Stopped. {done} game(s) were finished and are saved.{C.RST}")
    finally:
        ex.shutdown(wait=True)
        for e in engines:
            e.close()
        save_json(analysis_path(p), cache)
    if out is print and done:
        print()
    return cache


# ------------------------------------------------------------ tactics: what a line of moves is about

def balance(bd, white):
    t = 0
    for p in bd.b:
        if p:
            t += PIECE_VALUE[p.lower()] if p.isupper() == white else -PIECE_VALUE[p.lower()]
    return t


def captured_on(bd, m):
    t = bd.b[m[1]]
    if t:
        return t
    p = bd.b[m[0]]
    if p in "Pp" and p and m[1] == bd.ep and (m[0] & 7) != (m[1] & 7):
        return "p"
    return ""


def see_gain(bd, sq):
    """Best material the side to move wins by capturing on sq (with recaptures; it may stop any time)."""
    tgt = bd.b[sq]
    if not tgt:
        return 0
    best, bo = None, 999
    for m in bd.legal_moves():
        if m[1] == sq:
            o = PIECE_VALUE[bd.b[m[0]].lower()] if bd.b[m[0]] not in "Kk" else 100
            if o < bo:
                bo, best = o, m
    if best is None:
        return 0
    c = bd.copy()
    c.push(best)
    return max(0, PIECE_VALUE[tgt.lower()] + (PIECE_VALUE[best[2]] - 1 if best[2] else 0) - see_gain(c, sq))


def capture_gain(bd, m):
    tgt = captured_on(bd, m)
    if not tgt:
        return 0
    c = bd.copy()
    c.push(m)
    return PIECE_VALUE[tgt.lower()] + (PIECE_VALUE[m[2]] - 1 if m[2] else 0) - see_gain(c, m[1])


def best_capture(bd):
    """(gain, move) of the side to move's best single capture, counting the exchanges that follow."""
    gain, mv = 0, None
    for m in bd.legal_moves():
        if captured_on(bd, m):
            g = capture_gain(bd, m)
            if g > gain:
                gain, mv = g, m
    return gain, mv


def threat_gain(bd):
    """What the opponent could win right now if it were their move."""
    if bd.in_check():
        return 0
    n = bd.copy()
    n.white = not n.white
    n.ep = -1
    if n.in_check():
        return 0
    return best_capture(n)[0]


def play_line(bd, ucis, max_n=99):
    """Plays UCI moves from bd while they are legal. Returns (sans, boards incl. start, moves)."""
    c = bd.copy()
    sans, boards, mvs = [], [c.copy()], []
    for u in (ucis or [])[:max_n]:
        m = move_from_uci(c, u)
        if m is None:
            break
        sans.append(c.san(m))
        c.push(m)
        mvs.append(m)
        boards.append(c.copy())
    return sans, boards, mvs


SEVERITY = {"inaccuracy": 1, "miss": 2, "mistake": 2, "blunder": 3}


def cp_for(code, white):
    """Score code -> centipawns for `white`'s side, mates counted as 5000."""
    if code is None:
        return None
    v = code if white else -code
    if abs(code) >= MATE - 1000:
        return 5000 if v > 0 else -5000
    return max(-5000, min(5000, v))


def material_verdict(b0, e, me_white, mv):
    """'blunder'/'mistake' if the move throws away material the engine confirms is lost (even while still
    winning), 'miss' if it lets a forced mate in 4 or fewer go, else None."""
    cb, cpp = cp_for(e[0], me_white), cp_for(e[4], me_white)
    if cb is None or cpp is None:
        return None
    mb, mp = mate_in(e[0], me_white), mate_in(e[4], me_white)
    lost_mate = mb is not None and mb <= 4 and mp is None
    if cb - cpp < 250 and not lost_mate:
        return None
    _, bb, bm = play_line(b0, e[1], 8)
    _, pb, pm = play_line(b0, e[5] or [uci(mv)], 8)
    lost = settled(bb, bm, me_white) - settled(pb, pm, me_white)
    wa = win_pct(e[4], me_white)
    # only where win chances are pinned near 0% or 100% and can't show it
    if cb - cpp >= 250 and lost >= 2.5 and (wa >= 85 or wa <= 15):
        return "blunder" if lost >= 4.5 else "mistake"
    return "miss" if lost_mate else None


def mate_verdict(e, me_white):
    """Lichess's rule for forced mates. Walking into one is judged on how lost you already were (worse than
    -10 inaccuracy, worse than -7 mistake, else blunder); letting one go on what is left (+7 to +10 mistake,
    below that blunder). Long mates let go with +10 still on the board are left alone."""
    cb, cpp = cp_for(e[0], me_white), cp_for(e[4], me_white)
    if cb is None or cpp is None:
        return None
    if mate_in(e[4], not me_white) is not None and mate_in(e[0], not me_white) is None:
        return "inaccuracy" if cb < -999 else "mistake" if cb < -700 else "blunder"
    if mate_in(e[0], me_white) is not None and mate_in(e[4], me_white) is None:
        return None if cpp > 999 else "mistake" if cpp > 700 else "blunder"
    return None


def settled(boards, mvs, white):
    """Material for `white` at the end of a line, letting the side to move finish a pending exchange."""
    end = boards[-1]
    bal = balance(end, white)
    if mvs:
        g = see_gain(end, mvs[-1][1])
        bal += g if end.white == white else -g
    return bal


def attack_targets(bd, sq):
    """Enemy pieces worth 3+ (or the king) that the piece on sq attacks."""
    p = bd.b[sq]
    if not p:
        return []
    c = bd.copy()
    c.white = p.isupper()
    c.ep = -1
    out = []
    for m in c.pseudo_moves():
        if m[0] != sq:
            continue
        t = c.b[m[1]]
        if t and t.isupper() != p.isupper() and (t in "Kk" or PIECE_VALUE[t.lower()] >= 3) and m[1] not in out:
            out.append(m[1])
    return out


def _val(p):
    return 100 if p in "Kk" else PIECE_VALUE[p.lower()]


def _slider_dirs(p):
    t = p.lower()
    return ROOK_DIRS if t == "r" else BISHOP_DIRS if t == "b" else (ROOK_DIRS + BISHOP_DIRS) if t == "q" else ()


def _line_pair(bd, sq, d):
    """First two pieces (squares) along direction d from sq."""
    seen = []
    for s in RAYS[sq][d]:
        if bd.b[s]:
            seen.append(s)
            if len(seen) == 2:
                break
    return seen


def pinned_squares(bd, white):
    """Enemy (of `white`) pieces pinned by `white`'s sliders to a more valuable piece or the king."""
    out = set()
    for sq, p in enumerate(bd.b):
        if not p or p.isupper() != white:
            continue
        for d in _slider_dirs(p):
            pair = _line_pair(bd, sq, d)
            if len(pair) == 2:
                x, y = bd.b[pair[0]], bd.b[pair[1]]
                if x.isupper() != white and y.isupper() != white and _val(y) > _val(x):
                    out.add(pair[0])
    return out


def discovered(bd, m):
    """Enemy targets (king or worth 3+) that one of our sliders attacks once the moving piece gets out of its way."""
    white, frm, to = bd.white, m[0], m[1]
    out = []
    for sq, p in enumerate(bd.b):
        if not p or sq == frm or p.isupper() != white:
            continue
        for d in _slider_dirs(p):
            ray = RAYS[sq][d]
            if frm not in ray or to in ray:
                continue
            i = ray.index(frm)
            if any(bd.b[x] for x in ray[:i]):
                continue
            for x in ray[i + 1:]:
                t = bd.b[x]
                if t:
                    if t.isupper() != white and (t in "Kk" or PIECE_VALUE[t.lower()] >= 3):
                        out.append(x)
                    break
    return out


def mate_pattern(end, last):
    """Named mate patterns for a final (mated) position."""
    if not end.in_check() or end.legal_moves():
        return None
    ks = end.kings[end.white]
    piece = end.b[last[1]].lower() if end.b[last[1]] else ""
    if piece == "n" and all(end.b[s] and end.b[s].isupper() == end.white for s in KING_TARGETS[ks]):
        return "smotheredMate"
    back = 0 if end.white else 7
    if (ks >> 3) == back and piece in "rq" and (last[1] >> 3) == back:
        return "backRankMate"
    return None


def line_motif(bd, pv, mate=None):
    """The main idea of a strong line for the side to move, as a Lichess puzzle theme key
    (fork, pin, skewer, discoveredAttack, hangingPiece, mateIn2, backRankMate, ...)."""
    white = bd.white
    sans, boards, mvs = play_line(bd, pv, 9)
    if not mvs:
        return "advantage"
    m0, a = mvs[0], boards[1]
    if mate:
        n = 2 * mate - 1
        if len(mvs) >= n:
            pat = mate_pattern(boards[n], mvs[n - 1])
            if pat:
                return pat
        return f"mateIn{mate}" if mate <= 4 else "mate"
    later_caps = [mvs[i][1] for i in (2, 4) if i < len(mvs) and captured_on(boards[i], mvs[i])]
    if captured_on(bd, m0) and capture_gain(bd, m0) >= 2:
        return "hangingPiece"
    if any(mvs[i][2] for i in range(0, min(len(mvs), 5), 2)):
        return "promotion"
    disc = discovered(bd, m0)
    checks = a.in_check()
    if checks and disc and a.kings[a.white] in disc:
        direct = a.kings[a.white] in attack_targets(a, m0[1])
        if direct:
            return "doubleCheck"
    if disc and (a.kings[a.white] in disc and later_caps or any(s in disc for s in later_caps)):
        return "discoveredAttack"
    targets = attack_targets(a, m0[1])
    if len(targets) >= 2 and any(s in targets for s in later_caps):
        return "fork"
    if a.b[m0[1]] and a.b[m0[1]].lower() in "brq":
        for d in _slider_dirs(a.b[m0[1]]):
            pair = _line_pair(a, m0[1], d)
            if len(pair) == 2:
                x, y = a.b[pair[0]], a.b[pair[1]]
                if x.isupper() != white and y.isupper() != white:
                    if _val(y) > _val(x) and pair[0] in later_caps:
                        return "pin"
                    if _val(x) > _val(y) and _val(x) >= 5 and pair[1] in later_caps:
                        return "skewer"
    pins = pinned_squares(a, white)
    if any(s in pins for s in later_caps):
        return "pin"
    b1 = a.copy()
    if b1.legal_moves():
        lost = best_capture(b1)[0]
        if lost >= 2 and not captured_on(bd, m0):
            return "sacrifice"
    if captured_on(bd, m0) and later_caps:
        x = bd.b[m0[1]]
        if x:                                          # the captured piece was guarding what we take next
            c = bd.copy()
            c.white = x.isupper()
            c.ep = -1
            guarded = {mm[1] for mm in c.pseudo_moves() if mm[0] == m0[1]}
            if any(s in guarded for s in later_caps):
                return "capturingDefender"
    if not captured_on(bd, m0) and not checks and not m0[2]:
        return "quietMove"
    return "advantage"


def winning_line(bd, pv, mate=None):
    """The forcing part of a winning line: an odd number of plies starting with the solver's move."""
    white = bd.white
    sans, boards, mvs = play_line(bd, pv, 9)
    ucis = [uci(m) for m in mvs]
    if not ucis:
        return [], 0
    if mate and mate <= 4 and len(mvs) >= 2 * mate - 1:
        return ucis[:2 * mate - 1], None
    b0 = balance(bd, white)
    for n in (1, 3, 5):
        if len(mvs) < n:
            break
        gain = settled(boards[:n + 1], mvs[:n], white) - b0
        if gain >= 2:
            return ucis[:n], gain
    return ucis[:1], 0


def slip_motif(bd, m, e):
    """Why your move went wrong, judged from the engine's best reply to it:
    allowedMate, hangingPiece, ignoredThreat, fork, pin, skewer, discoveredAttack, ..., tactic, positional."""
    white = bd.white
    if mate_in(e[4], not white):
        return "allowedMate"
    line = e[5] or [uci(m)]
    sans, boards, mvs = play_line(bd, line, 7)
    if len(mvs) < 2:
        return "positional"
    b0 = balance(bd, white)
    after, reply = boards[1], mvs[1]
    lost_now = b0 - settled(boards[:3], mvs[:2], white)           # material gone once the reply's exchange is over
    if captured_on(after, reply) and lost_now >= 2:
        sq = reply[1]
        if sq != m[1] and bd.b[sq] and bd.b[sq] == after.b[sq]:
            t = bd.copy()                                         # could they already take it before your move?
            t.white = not t.white
            t.ep = -1
            if not t.in_check():
                pre = [x for x in t.legal_moves() if x[1] == sq]
                if pre and max(capture_gain(t, x) for x in pre) >= 2:
                    return "ignoredThreat"
        return "hangingPiece"
    mot = line_motif(after, line[1:])
    if mot in ("fork", "pin", "skewer", "discoveredAttack", "doubleCheck", "capturingDefender", "backRankMate", "smotheredMate"):
        return mot
    if len(mvs) >= 4 and b0 - settled(boards, mvs, white) >= 2:
        return "tactic"
    return "positional"


# ------------------------------------------------------------ phases, endgame types

def phase_of(bd, ply):
    np = q = 0
    for p in bd.b:
        if p and p not in "PpKk":
            np += PIECE_VALUE[p.lower()]
            if p in "Qq":
                q += 1
    if np <= 20 or (q == 0 and np <= 26):
        return "endgame"
    return "opening" if ply < 24 else "middlegame"


def eg_type(bd):
    cnt = Counter(p.lower() for p in bd.b if p and p not in "KkPp")
    if not cnt:
        return "pawn"
    q, r, n, b = cnt["q"], cnt["r"], cnt["n"], cnt["b"]
    if q and not r and not n and not b:
        return "queen"
    if r and not q and not n and not b:
        return "rook"
    if (n or b) and not q and not r:
        return "bishop" if not n else "knight" if not b else "minor"
    if r and (n or b) and not q:
        return "rookminor"
    return "other"


# ------------------------------------------------------------ everything about one analysed game

def game_facts(g, entry):
    """Turns the engine numbers for one game into facts about YOUR play: labels, accuracy, phases,
    missed tactics, what went wrong, endgames, clock use, opening exit and puzzles."""
    ev = entry["ev"]
    me_white = g["color"] == "w"
    bd = Board()
    boards, mvs = [bd.copy()], []
    for s in g["moves"]:
        try:
            mvs.append(bd.push_san(s))
        except IllegalMove:
            break
        boards.append(bd.copy())
    n = len(mvs)
    ev = list(ev) + [None] * max(0, n + 1 - len(ev))
    clk, base, inc = g.get("clk") or [], g.get("base") or 0, g.get("inc") or 0
    timed = base > 0 and g.get("speed") != "daily" and len(clk) >= 1
    F = {"id": g["id"], "speed": g.get("speed", "other"), "color": g["color"], "res": g["res"], "how": g.get("how", ""),
         "t": g.get("t", 0), "r": g.get("r"), "or": g.get("or"), "opp": g.get("opp", "?"), "url": g.get("url", ""),
         "op": (g.get("f") or {}).get("op", "Unknown"), "plies": n, "moves": [], "missed": [], "slips": [],
         "eg": {}, "puzzles": [], "open_mistakes": [], "timed": timed, "base": base, "cacc": g.get("acc")}
    w_white = [50.0] * (n + 1)
    acc_recs = [("-", 100.0)] * n
    prev_wa = None
    j = -1
    for k in range(n):
        mine = (k % 2 == 0) == me_white
        if not mine:
            continue
        j += 1
        e = ev[k]
        left = clk[j] if timed and j < len(clk) else None
        spent = None
        if left is not None:
            before = base if j == 0 else (clk[j - 1] if j - 1 < len(clk) else None)
            if before is not None:
                spent = max(0.0, before + (inc if j > 0 else 0) - left)
        b0 = boards[k]
        ph = phase_of(b0, k)
        if e is None:
            F["moves"].append({"k": k, "cls": "book", "ph": ph, "loss": 0, "spent": spent, "left": left})
            continue
        wb = win_pct(e[0], me_white)
        wa = win_pct(e[4], me_white) if e[4] is not None else wb
        after = boards[k + 1]
        if after.in_check() and not after.legal_moves():
            wa = 100.0
        top = (e[1] or [None])[0]
        played = uci(mvs[k])
        loss = 0.0 if played == top else max(0.0, wb - wa)
        nlegal = len(b0.legal_moves())
        opp_gave = (wb - prev_wa) if prev_wa is not None else 0.0     # how much the opponent's last move gave you
        if nlegal == 1:
            cls = "forced"
        elif loss >= 20:
            cls = "blunder"
        elif loss >= 10:
            cls = "mistake"
        elif loss >= 5:
            cls = "inaccuracy"
        else:
            cls = "good"
        if cls in ("inaccuracy", "mistake", "blunder") and opp_gave >= 10 and wb >= 55 and loss >= 10 and wa >= prev_wa - 5:
            cls = "miss"                                   # the opponent slipped and you let it go
        acc = 100.0 if cls == "forced" else move_accuracy(wb, wa)
        # Win chances hardly move when you are far ahead: giving away the queen at +18 still leaves 99%.
        # Such moves are judged on the material they really give away, and a short mate let go is a miss.
        if cls != "forced" and played != top:
            up = material_verdict(b0, e, me_white, mvs[k])
            if up and SEVERITY[up] > SEVERITY.get(cls, 0):
                cls = up
                loss = max(loss, 20.0 if up == "blunder" else 10.0)
                acc = min(acc, {"blunder": 25.0, "mistake": 45.0, "miss": 60.0}[up])
            mt = mate_verdict(e, me_white)
            if mt and SEVERITY[mt] > SEVERITY.get(cls, 0):
                cls = mt
                loss = max(loss, {"blunder": 20.0, "mistake": 10.0, "inaccuracy": 5.0}[mt])
                acc = min(acc, {"blunder": 25.0, "mistake": 45.0, "inaccuracy": 75.0}[mt])
        rec = {"k": k, "cls": cls, "ph": ph, "loss": round(loss, 1), "wb": round(wb, 1), "wa": round(wa, 1),
               "acc": round(acc, 1), "spent": spent, "left": left, "low": bool(left is not None and base and left < 0.1 * base)}
        F["moves"].append(rec)
        if cls != "forced":
            acc_recs[k] = (g["color"], acc)
        w_white[k] = wb if me_white else 100 - wb
        if k + 1 <= n:
            w_white[k + 1] = wa if me_white else 100 - wa
        # endgames: which kinds you reach, how you stand when you get there, how you play them
        if ph == "endgame":
            t = eg_type(b0)
            d = F["eg"].setdefault(t, {"k": k, "w": round(wb, 1), "moves": 0, "errors": 0, "loss": 0.0})
            d["moves"] += 1
            d["loss"] += loss
            if loss >= 10:
                d["errors"] += 1
        # a chance you missed (you had something strong) and/or what your move allowed
        missed = None
        if loss >= 10 and wb >= 55:
            mt = mate_in(e[0], me_white)
            sol, gain = winning_line(b0, e[1], mt)
            if sol and (mt or (gain or 0) >= 2):
                missed = {"k": k, "motif": line_motif(b0, e[1], mt), "mate": mt, "gain": gain, "wb": round(wb), "wa": round(wa),
                          "ph": ph, "best": b0.san(move_from_uci(b0, sol[0])), "played": g["moves"][k]}
                F["missed"].append(missed)
                F["puzzles"].append({"id": f"{g['id']}:{k}", "fen": b0.fen(), "sol": sol, "alts": [], "kind": "missed",
                                     "theme": missed["motif"], "mate": mt, "ph": ph})
        if loss >= 10 and not (missed and prev_wa is not None and wa >= prev_wa - 5):
            mot = slip_motif(b0, mvs[k], e)
            F["slips"].append({"k": k, "motif": mot, "loss": round(loss), "cls": cls, "ph": ph, "low": rec["low"],
                               "spent": spent, "played": g["moves"][k], "best": b0.san(move_from_uci(b0, top)) if top else "?",
                               "piece": b0.b[mvs[k][0]].lower()})
            if cls == "blunder" and wb >= 35 and not missed and top:
                alts = []
                if e[3] and e[2] is not None and win_pct(e[2], me_white) >= wb - 5:
                    alts.append(e[3][0])
                F["puzzles"].append({"id": f"{g['id']}:{k}", "fen": b0.fen(), "sol": [top], "alts": alts, "kind": "blunder",
                                     "theme": mot, "mate": None, "ph": ph})
        if ph == "opening" and loss >= 10:
            F["open_mistakes"].append({"key": b0.epd() + "|" + played, "fen": b0.fen(), "line": [clean_san(x) for x in g["moves"][:k]],
                                       "played": g["moves"][k], "best": b0.san(move_from_uci(b0, top)) if top else "?",
                                       "loss": round(loss)})
        prev_wa = wa
    # fill gaps in the curve (book moves and the opponent's moves we didn't search) with the last known value
    last = 50.0
    have = set()
    for r in F["moves"]:
        if r.get("wb") is not None:
            have.add(r["k"])
            have.add(r["k"] + 1)
    for i in range(n + 1):
        if i in have:
            last = w_white[i]
        else:
            w_white[i] = last
    acc = game_accuracy(w_white, acc_recs)
    F["acc"] = acc[g["color"]]
    mine = [r for r in F["moves"] if r["cls"] not in ("book", "forced")]
    F["phase_acc"] = {}
    for ph in ("opening", "middlegame", "endgame"):
        xs = [r["acc"] for r in mine if r["ph"] == ph]
        if xs:
            F["phase_acc"][ph] = (sum(xs) / len(xs), len(xs))
    F["counts"] = Counter(r["cls"] for r in F["moves"])
    ws = [r["wb"] for r in F["moves"] if r.get("wb") is not None]
    F["max_w"] = max(ws) if ws else None
    F["min_w"] = min(ws) if ws else None
    after_open = [r for r in F["moves"] if r.get("wb") is not None and r["k"] >= 20]
    F["w_open"] = after_open[0]["wb"] if after_open and after_open[0]["k"] <= 26 else None
    F["first_err"] = next((r["k"] for r in F["moves"] if r["loss"] >= 10), None)
    F["final_w"] = F["moves"][-1]["wa"] if F["moves"] and F["moves"][-1].get("wa") is not None else None
    # the moment a winning position started slipping away (for "blown" games)
    if F["max_w"] is not None and F["max_w"] >= 80 and g["res"] != "W":
        peak = max((r for r in F["moves"] if r.get("wb") is not None), key=lambda r: r["wb"])
        drop = next((r for r in F["moves"] if r["k"] >= peak["k"] and r["loss"] >= 10), None)
        F["blown_at"] = drop["k"] if drop else None
    return F


def collect_facts(games, cache):
    out = []
    for g in games:
        a = cache["games"].get(g["id"])
        if not a:
            continue
        try:
            out.append(game_facts(g, a))
        except (IllegalMove, IndexError, KeyError, TypeError, ValueError):
            continue
    return out
