"""Tests for the full game analysis: scoring, tactic motifs, engines, facts, report, puzzles, menu and command line.
Uses tests/bin/stockfish (Stockfish run through node) when it works, else only the built-in checker."""
import sys, importlib.util, tempfile, pathlib, builtins, io, contextlib, json, time, shutil, os
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
spec = importlib.util.spec_from_file_location("scoutv8", str(HERE.parent / "scoutv8.py"))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
S.APP_DIR = pathlib.Path(tempfile.mkdtemp())
S.setup_console(no_color=True)
# a real Stockfish if there is one (STOCKFISH_PATH, or wherever Chess Scout finds it), else only the built-in checker
SF = None
for cand in (os.environ.get("STOCKFISH_PATH"), S.find_stockfish({}), str(HERE / "bin" / "stockfish")):
    if cand and pathlib.Path(cand).exists():
        try:
            print("engine:", S.test_engine(cand))
            SF = cand
            break
        except Exception as e:
            print("(engine at", cand, "didn't work:", e, ")")

# --- scores and accuracy
assert abs(S.win_pct(0) - 50) < 1e-9 and S.win_pct(S.MATE - 3) == 100 and S.win_pct(-(S.MATE - 1), False) == 100
assert round(S.win_pct(300), 1) == 75.1, S.win_pct(300)
assert S.move_accuracy(60, 60) == 100 and 35 < S.move_accuracy(60, 40) < 45
assert S.score_code("cp", 50, False) == -50 and S.score_code("mate", 2, True) == S.MATE - 2 and S.score_code("mate", -1, False) == S.MATE - 1
assert S.parse_info("info depth 12 seldepth 20 multipv 2 score cp -31 upperbound nodes 5 pv e2e4") is None
d = S.parse_info("info depth 12 seldepth 20 multipv 2 score mate 3 nodes 5 nps 1 pv e2e4 e7e5")
assert d["mpv"] == 2 and d["kind"] == "mate" and d["val"] == 3 and d["pv"] == ["e2e4", "e7e5"]
assert S.eval_text(S.MATE - 2) == "M2" and S.eval_text(-150) == "-1.5"
print("scores ok")

# --- tactic motifs on hand-made positions
def motif(fen, pv, mate=None):
    return S.line_motif(S.Board(fen), pv, mate)
cases = [
    ("r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1", ["b5c7", "e8d7", "c7a8"], None, "fork"),
    ("q7/8/8/k7/8/7K/8/7R w - - 0 1", ["h1a1", "a5b5", "a1a8"], None, "skewer"),
    ("4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1", ["d1d5"], None, "hangingPiece"),
    ("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", ["a1a8"], 1, "backRankMate"),
    ("7k/4q3/8/8/3N4/8/8/B6K w - - 0 1", ["d4f5", "h8g8", "f5e7"], None, "discoveredAttack"),
    ("6rk/6pp/8/6N1/8/8/8/4K3 w - - 0 1", ["g5f7"], 1, "smotheredMate"),
]
for fen, pv, mate, want in cases:
    got = motif(fen, pv, mate)
    assert got == want, (fen, got, want)
assert S.eg_type(S.Board("8/5k2/8/3r4/8/8/2R5/4K3 w - - 0 1")) == "rook"
assert S.eg_type(S.Board("8/5k2/8/8/8/8/4P3/4K3 w - - 0 1")) == "pawn"
assert S.phase_of(S.Board(), 0) == "opening"
print("motifs ok")

# --- the built-in checker finds a mate in two and scores the move played
OPERA = "e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#".split()
u = S.game_ucis({"moves": OPERA})
py = S.PyEngine()
ev = S.analyse_game(py, u, 3, 0, 26, True)
assert ev[30][1][0] == "b3b8" and S.mate_in(ev[30][0], True) == 2, ev[30]
assert ev[30][4] == ev[30][0] and all(e is None for e in ev[:26]) and all(ev[k] is None for k in range(27, 34, 2))
print("built-in checker ok")

# --- real games (human-like Stockfish games) through the whole pipeline
GAMES = json.load(open(HERE / "sf_games.json"))
p = S.Player("chesscom", "TestUser")
p.games = GAMES
book = S.OpeningBook()
eng = SF or None
t0 = time.time()
cache = S.run_analysis(p, GAMES[:12], book, eng, "fast" if eng else "standard", workers=2, out=lambda *a, **k: None)
print(f"analysed 12 games in {time.time() - t0:.0f}s with {'Stockfish' if eng else 'the built-in checker'}")
assert len(cache["games"]) == 12
again = S.run_analysis(p, GAMES[:12], book, eng, "fast" if eng else "standard", out=lambda *a, **k: None)
assert again["games"].keys() == cache["games"].keys()                      # nothing analysed twice
for g in GAMES:
    S.game_features(g, book)
facts = S.collect_facts(GAMES[:12], cache)
assert len(facts) == 12
for F in facts:
    assert F["acc"] is None or 0 <= F["acc"] <= 100
    for r in F["moves"]:
        assert r["cls"] in ("book", "forced", "good", "inaccuracy", "mistake", "miss", "blunder"), r
    for z in F["puzzles"]:                                                   # every puzzle is a legal position + line
        bd = S.Board(z["fen"])
        for m in z["sol"]:
            mv = S.move_from_uci(bd, m)
            assert mv is not None, z
            bd.push(mv)
assert sum(F["counts"].get("blunder", 0) + F["counts"].get("mistake", 0) for F in facts) > 0
print("facts ok:", sum(len(F["missed"]) for F in facts), "missed tactics,", sum(len(F["slips"]) for F in facts), "mistakes,",
      sum(len(F["puzzles"]) for F in facts), "puzzles")

# --- report (console + HTML)
os.chdir(S.APP_DIR)
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    R, path = S.report_games(p, facts, "test")
out = buf.getvalue()
for needle in ["SUMMARY BY TIME CONTROL", "OPENING, MIDDLEGAME AND ENDGAME", "HOW YOUR MISTAKES HAPPEN", "ENDGAMES", "YOUR CLOCK",
               "WINNING WON GAMES", "OPENINGS", "YOUR PRACTICE PLAN"]:
    assert needle in out, needle
doc = pathlib.Path(path).read_text()
assert doc.startswith("<!DOCTYPE html>") and "Your practice plan" in doc and "<table>" in doc
print("report ok:", path.name, len(doc) // 1024, "KB")

# --- puzzles: store, drill (solve one, miss one), PGN
n_new = S.store_puzzles(p, facts)
assert n_new == sum(len(F["puzzles"]) for F in facts) and S.store_puzzles(p, facts) == 0
data = S.load_puzzles()
z = next(iter(data["puzzles"].values()))
bd = S.Board(z["fen"])
answers = []
for i, m in enumerate(z["sol"]):
    mv = S.move_from_uci(bd, m)
    if i % 2 == 0:
        answers.append(bd.san(mv))
    bd.push(mv)
lines = []
it1 = iter(answers)
q = S.drill_puzzle(z, inp=lambda prompt='': next(it1), out=lines.append)
assert q in (4, 5) and any("Solved" in l for l in lines), lines[-3:]
wrong = [m for m in S.Board(z["fen"]).legal_moves() if S.uci(m) not in [z["sol"][0]] + z.get("alts", [])][0]
it2 = iter([S.Board(z["fen"]).san(wrong)] * 2)
q = S.drill_puzzle(z, inp=lambda prompt='': next(it2), out=lines.append)
assert q == 1
pgn_path, k = S.export_puzzles_pgn(path=S.APP_DIR / "p.pgn")
txt = pgn_path.read_text()
assert k == n_new and txt.count("[FEN ") == k and txt.count('[SetUp "1"]') == k
print("puzzles ok:", k)

# --- menu and command line, scripted
S.load_player = lambda site, user, limit=3000, refresh=True: p
def run(argv, inputs=()):
    it = iter(inputs)
    builtins.input = lambda prompt="": next(it)
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        try:
            S.main(argv)
        except SystemExit as e:
            print("SYSTEMEXIT:", e)
    return buf.getvalue()
S.save_settings({"me": {"site": "chesscom", "user": "TestUser"}, "stockfish": SF} if SF else {"me": {"site": "chesscom", "user": "TestUser"}})
S.webbrowser.open = lambda *a, **k: True
inputs = ["2"]
if not SF:
    inputs += ["3"]                                    # no Stockfish: use the built-in checker
inputs += ["14", "1"]                                  # 14 games, any kind
if SF:
    inputs += ["1"]                                    # fast
inputs += ["n", "n",                                   # don't open, don't train now
           "3", "3", "0",                              # puzzles menu: save PGN, back
           "0"]
out = run(["--no-color"], inputs)
assert "Traceback" not in out and "YOUR PRACTICE PLAN" in out and "Full report saved" in out and "Good luck" in out, out[-2500:]
assert "PUZZLES FROM YOUR GAMES" in out and "Saved" in out
print("menu ok")
out = run(["--no-color", "analyse", "TestUser", "--last", "4", "--speed", "blitz", "--quick"])
assert "Traceback" not in out and "YOUR PRACTICE PLAN" in out, out[-2000:]
out = run(["--no-color", "engine"])
assert ("Chess engine:" in out) if SF else ("Stockfish not found" in out), out
print("command line ok")
print("ALL GAME ANALYSIS TESTS PASSED")
