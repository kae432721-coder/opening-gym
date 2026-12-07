import sys, importlib.util, tempfile, pathlib, builtins, io, contextlib, time
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
spec = importlib.util.spec_from_file_location("scoutv8", str(HERE.parent / "scoutv8.py"))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
S.APP_DIR = pathlib.Path(tempfile.mkdtemp()); S.TOKEN_FILES = [S.APP_DIR / "token.txt"]
(S.APP_DIR / "token.txt").write_text("lip_fake")
import fixtures as F
F.S = S
web = F.FakeWeb("TestUser", n=400, seed=7); F.install(S, web)
S.OpeningBook._shared = S.OpeningBook()

def run(argv, inputs=()):
    it = iter(inputs)
    builtins.input = lambda prompt="": next(it)
    buf = io.StringIO()
    t = time.time()
    with contextlib.redirect_stdout(buf):
        try:
            S.main(argv)
        except SystemExit as e:
            print("SYSTEMEXIT:", e)
    out = buf.getvalue()
    return out, time.time() - t

checks = [
    (["--no-color", "profile", "TestUser"], ["PLAYING STYLE", "YOUR OPENING REPERTOIRE"]),
    (["--no-color", "profile", "lichess:TestUser", "--speed", "blitz"], ["blitz only", "RATINGS"]),
    (["--no-color", "leaks", "TestUser", "--deck"], ["YOUR BIGGEST OPENING LEAKS", "Added"]),
    (["--no-color", "recommend", "TestUser"], ["GAMBITS AT YOUR LEVEL", "Best for you"]),
    (["--no-color", "check", "Stafford Gambit", "--rating", "1200", "--chesscom"], ["ACROSS ALL RATING LEVELS"]),
    (["--no-color", "check", "e4 e5 Nf3 Nf6 Nxe5 Nc6", "--rating", "1300"], ["Stafford"]),
    (["--no-color", "dossier", "TestUser", "kings gambit"], ["BY COLOUR AND FORMAT"]),
    (["--no-color", "scout", "lichess:TestUser"], ["GAME PLAN AGAINST THEM"]),
    (["--no-color", "learn", "Caro-Kann Defense", "--color", "black", "--rating", "1400"], ["new cards"]),
    (["--no-color", "learn-repertoire", "TestUser"], ["new cards"]),
    (["--no-color", "prep", "lichess:TestUser", "--color", "white", "--rating", "1500"], ["Prep vs"]),
    (["--no-color", "decks"], ["YOUR DECKS"]),
    (["--no-color", "me", "lichess:TestUser"], ["Saved: TestUser on Lichess"]),
    (["--no-color", "check", "Bongcloud Nonsense", "--rating", "1300"], ["No opening called"]),
    (["--no-color", "profile", "nobody"], ["no player called"]),
    (["--no-color", "dossier", "TestUser", "zzz"], ["No games found"]),
]
for argv, needles in checks:
    out, dt = run(argv)
    ok = all(n.lower() in out.lower() for n in needles)
    print(f"{'OK ' if ok else 'BAD'} {dt:5.1f}s  {' '.join(argv[1:])}")
    if not ok or "Traceback" in out:
        print(out[-3000:]); raise SystemExit(1)

# the interactive menu, scripted like a person in Spyder
S.save_settings({})
menu_inputs = [
    "1", "chess.com", "TestUser",          # profile (asks for account first)
    "4", "y",                              # leaks + add to deck
    "5",                                   # recommendations
    "6", "King's Gambit",                  # check opening at my level
    "7", "caro",                           # dossier
    "8", "lichess", "TestUser", "n",       # scout, no prep deck
    "10", "1", "Italian Game", "white",    # build deck: learn an opening
    "10", "5",                             # show decks
    "11", "4", "5", "0",                   # settings: new cards per day = 5
    "9", "q",                              # train, quit immediately
    "0",
]
out, dt = run([], menu_inputs)
assert "Good luck in your games" in out and "Traceback" not in out, out[-3000:]
for needle in ["MAIN MENU", "PLAYING STYLE", "YOUR BIGGEST OPENING LEAKS", "GAMBITS AT YOUR LEVEL", "ACROSS ALL RATING LEVELS",
               "BY COLOUR AND FORMAT", "GAME PLAN AGAINST THEM", "Deck 'Italian Game (White)'", "YOUR DECKS", "TRAINING SESSION"]:
    assert needle.lower() in out.lower(), needle
print(f"OK  {dt:5.1f}s  interactive menu walk-through")
print("ALL CLI TESTS PASSED")
