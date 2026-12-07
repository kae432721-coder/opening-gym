import sys, time, importlib.util, tempfile, pathlib
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
spec = importlib.util.spec_from_file_location("scoutv8", str(HERE.parent / "scoutv8.py"))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
S.APP_DIR = pathlib.Path(tempfile.mkdtemp())
S.TOKEN_FILES = [S.APP_DIR / "token.txt"]
import fixtures as F
F.S = S
web = F.FakeWeb("TestUser", n=400, seed=7)
F.install(S, web)

# builtin opening list: every line must be legal
n_lines = len([l for l in S.BUILTIN_OPENINGS.splitlines() if l.strip()])
book = S.OpeningBook()
assert len(book.lines) == n_lines, (len(book.lines), n_lines)
S.OpeningBook._shared = book
print("builtin openings OK:", n_lines)
print(book.find("stafford")[0][1], "|", book.find("kings gambit")[0][1], "|", book.find("caro kann advance")[0][1])
assert book.find("stafford")[0][1] == "Russian Game: Stafford Gambit"
assert book.find("King's Gambit")[0][1] == "King's Gambit"
assert S.is_gambit_name("Queen's Gambit Declined: Albin Countergambit") and not S.is_gambit_name("Queen's Gambit Declined")
# naming by position handles transpositions: 1.Nf3 d5 2.d4 -> Queen's Pawn Game: Zukertort
bd = S.Board(); [bd.push_san(x) for x in ["Nf3", "d5", "d4"]]
print("transposition:", book.index.get(bd.epd()))
assert book.index.get(bd.epd())[1] == "Queen's Pawn Game: Zukertort Variation"

t = time.time()
p = S.load_player("chesscom", "TestUser", limit=300)
print(f"chess.com: {len(p.games)} games in {time.time()-t:.1f}s; ratings {p.ratings['blitz']}; extra {p.extra}")
g = p.games[-1]
print({k: g[k] for k in ("id", "speed", "color", "r", "or", "res", "how", "base")}, "moves:", len(g["moves"]), "clk:", len(g["clk"]))
assert len(p.games) >= 300 - 40 and all(x["moves"] for x in p.games)
# incremental: second load should only re-fetch the current/incomplete month(s)
web.calls.clear()
p2 = S.load_player("chesscom", "TestUser", limit=300)
import re; months_fetched = [c for c in web.calls if re.search(r"/games/\d{4}/\d{2}$", c)]
print("second load re-fetched months:", len(months_fetched), "(should be small)")
assert len(months_fetched) <= 2 and len(p2.games) == len(p.games)

t = time.time()
q = S.load_player("lichess", "TestUser", limit=250)
print(f"lichess: {len(q.games)} games in {time.time()-t:.1f}s; ratings {q.ratings.get('blitz')}")
assert len(q.games) == 250
q2 = S.load_player("lichess", "TestUser", limit=400)
print("lichess after raising limit:", len(q2.games))
assert len(q2.games) == 400
lg = q2.games[0]
assert lg["clk"] and lg["res"] in "WLD"
try:
    S.load_player("chesscom", "nobody_here")
except SystemExit as e:
    print("not found message:", S.strip_ansi(str(e)))

# features
t = time.time()
for g in p.games + q2.games:
    S.game_features(g, book)
print(f"features for {len(p.games)+len(q2.games)} games in {time.time()-t:.2f}s")
fs = [g["f"] for g in p.games]
from collections import Counter
print("openings:", Counter(f["op"] for f in fs).most_common(6))
print("gambits:", Counter(f["gambit"] for f in fs), "castled:", sum(1 for f in fs if f["castle"]), "endgame:", sum(1 for f in fs if f["endgame"]))
print("open_time sample:", [f.get("open_time") for f in fs[:5]], "low_clock:", sum(1 for f in fs if f.get("low_clock")))
assert all(f["ok"] for f in fs)
print("ALL DATA TESTS PASSED")
