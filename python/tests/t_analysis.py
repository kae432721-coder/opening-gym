import sys, time, importlib.util, tempfile, pathlib, io, contextlib
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
spec = importlib.util.spec_from_file_location("scoutv8", str(HERE.parent / "scoutv8.py"))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
S.APP_DIR = pathlib.Path(tempfile.mkdtemp()); S.TOKEN_FILES = [S.APP_DIR / "token.txt"]
(S.APP_DIR / "token.txt").write_text("lip_fake")
import fixtures as F
F.S = S
web = F.FakeWeb("TestUser", n=400, seed=7)
F.install(S, web)
S.setup_console(no_color="--color" not in sys.argv)
book = S.OpeningBook(); S.OpeningBook._shared = book

# every decision line must be legal
for color, title, parent, opts in S.DECISIONS:
    for label, cont, tags in opts:
        S.moves_to_uci((parent + " " + cont).split())
print("all", sum(len(d[3]) for d in S.DECISIONS), "recommendation lines are legal")

p = S.load_player("chesscom", "TestUser", limit=400)
ex = S.Explorer("lip_fake")
which = sys.argv[1] if len(sys.argv) > 1 else "all"
t = time.time()
if which in ("all", "profile"):
    st = S.report_profile(p, book, {})
if which in ("all", "leaks"):
    S.report_leaks(p, book, ex)
if which in ("all", "rec"):
    S.report_recommend(p, book, ex)
if which in ("all", "check"):
    S.report_check(book, ex, "Stafford Gambit", 1350, "blitz", player=p)
    S.report_check(book, ex, "e4 e5 f4", 1650, "rapid")
if which in ("all", "dossier"):
    S.report_dossier(p, book, "caro kann")
    S.report_dossier(p, book, "e4 e5 f4")
if which in ("all", "scout"):
    q = S.load_player("lichess", "TestUser", limit=300)
    S.report_scout(q, book)
print(f"\n[done in {time.time()-t:.1f}s, explorer calls {ex.calls}]")
